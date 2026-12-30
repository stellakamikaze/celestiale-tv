"""Controlla che ogni video dei canali sia raggiungibile.
Uso: python3 catalog/check.py [--prune] [id_canale ...]
  file    → richiesta Range 0-1, attesa 200 o 206
  youtube → oEmbed: 200 incorporabile, 401/403 embed vietato, 404 rimosso
  vimeo   → oEmbed di Vimeo, stesse risposte
Con --prune toglie i video morti dai JSON, aggiorna index.json e li segna in catalog/morti.json, così
build.py non li rimette. Un video morto che ha una copia su archive.org (catalog/copie.json) resta in onda:
il player trasmette la copia.
Uscita: 0 nessun morto (o morti tolti con --prune) · 1 morti trovati senza --prune · 2 controllo non valido:
oltre il 5% dei video senza risposta dalla rete (certificati, sovraccarico), quindi il giro non conta."""

from __future__ import annotations

import json
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from sources import OEMBED_DEAD, PUBLIC, UA, atomic

OUT = PUBLIC / "channels"
DEAD = Path(__file__).parent / "morti.json"
# upload.wikimedia.org risponde 429 a più di una richiesta al secondo: una per volta, con pausa.
SLOW_HOSTS = {"upload.wikimedia.org": threading.Semaphore(1)}


def status(item: dict) -> str | None:
    """None se il video è vivo, altrimenti il motivo."""
    if item["src"] == "youtube":
        url = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(item["page"], safe="")
        req = urllib.request.Request(url, headers=UA)
    elif item["src"] == "vimeo":
        url = "https://vimeo.com/api/oembed.json?url=" + urllib.parse.quote(item["page"], safe="")
        req = urllib.request.Request(url, headers=UA)
    else:
        req = urllib.request.Request(item["ref"], headers={**UA, "Range": "bytes=0-1"})
    gate = SLOW_HOSTS.get(urllib.parse.urlsplit(req.full_url).hostname or "")
    for attempt in range(4):
        try:
            if gate:
                with gate:
                    time.sleep(1)
                    with urllib.request.urlopen(req, timeout=30) as r:
                        code, ranges = r.status, r.headers.get("Accept-Ranges")
            else:
                with urllib.request.urlopen(req, timeout=30) as r:
                    code, ranges = r.status, r.headers.get("Accept-Ranges")
            if item["src"] == "file" and code not in (200, 206):
                return f"HTTP {code}"
            if item["src"] == "file" and code == 200:
                return None if ranges == "bytes" else "niente Range: seek impossibile"
            return None
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503):
                if attempt < 3:
                    time.sleep(2 ** (attempt + 1))
                    continue
                # Sovraccarico del server, non un video morto: non si toglie.
                return f"rete: HTTP {e.code}"
            if item["src"] in ("youtube", "vimeo"):
                return OEMBED_DEAD.get(e.code, f"HTTP {e.code}")
            return {401: "accesso negato", 403: "accesso negato", 404: "rimosso"}.get(e.code, f"HTTP {e.code}")
        except Exception as e:  # noqa: BLE001 - rete instabile: lo segnalo, non lo tolgo
            if attempt < 3:
                continue
            return f"rete: {e}"
    return None


def main(args: list[str]):
    prune = "--prune" in args
    only = [a for a in args if not a.startswith("--")]
    index = json.loads((OUT / "index.json").read_text(encoding="utf-8"))
    graveyard = json.loads(DEAD.read_text(encoding="utf-8")) if DEAD.exists() else {}
    today = time.strftime("%Y-%m-%d")
    dead_total = checked = flaky_total = 0
    causes: dict[str, int] = {}
    for info in index:
        if only and info["id"] not in only:
            continue
        path = OUT / f"{info['id']}.json"
        ch = json.loads(path.read_text(encoding="utf-8"))
        with ThreadPoolExecutor(16) as pool:
            results = list(pool.map(status, ch["items"]))
        broken = [(it, why) for it, why in zip(ch["items"], results) if why and not why.startswith("rete")]
        dead = [(it, why) for it, why in broken if not it.get("mirror")]
        on_copy = [(it, why) for it, why in broken if it.get("mirror")]
        flaky = [(it, why) for it, why in zip(ch["items"], results) if why and why.startswith("rete")]
        dead_total += len(dead)
        checked += len(ch["items"])
        flaky_total += len(flaky)
        for _, why in flaky:
            cause = "certificato non valido" if "CERTIFICATE" in why else why[:60]
            causes[cause] = causes.get(cause, 0) + 1
        print(f"{info['id']:14} {len(ch['items']):5} video · morti {len(dead)} · in onda dalla copia {len(on_copy)}"
              f" · rete instabile {len(flaky)}")
        for it, why in (dead + on_copy + flaky)[:10]:
            print(f"    {why:28} {it['key']}")
        if prune and dead:
            gone = {it["key"] for it, _ in dead}
            graveyard.update({it["key"]: {"motivo": why, "data": today} for it, why in dead})
            ch["items"] = [it for it in ch["items"] if it["key"] not in gone]
            info["count"] = len(ch["items"])
            info["hours"] = round(sum(it["durS"] for it in ch["items"]) / 3600, 1)
            # Dopo ogni canale, in quest'ordine: un'interruzione non lascia canali potati senza registro,
            # che il build dopo rimetterebbe in onda.
            atomic(DEAD).write_text(json.dumps(dict(sorted(graveyard.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            atomic(path).write_text(json.dumps(ch, ensure_ascii=False), encoding="utf-8")
            atomic(OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"totale morti: {dead_total}{' (tolti)' if prune else ''}")
    # Tanti esiti «rete» non fanno un giro verde: il 16/10/2026 un certificato scaduto di archive.org
    # ha fatto passare 1.281 file come controllati.
    if checked and flaky_total / checked > 0.05:
        top = max(causes, key=lambda c: causes[c])
        print(f"CONTROLLO NON VALIDO: {flaky_total} su {checked} senza risposta ({top}: {causes[top]})")
        return 2
    return 1 if dead_total and not prune else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
