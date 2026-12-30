"""Consigliati: per ogni video in onda, i sei più vicini in tutti i canali, per TF-IDF su testo e fonte.

Uso: python catalog/recommend.py   (dopo enrich.py)
Scrive public/related/<canale>.json: {chiave: [[chiave, canale], ...]}. Titoli e date li prende la pagina
dai canali, che carica comunque per calcolare la prossima messa in onda.
Al massimo due consigliati dalla stessa fonte e quattro dallo stesso canale.
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict

from enrich import original
from sources import PUBLIC, atomic

CHANNELS = PUBLIC / "channels"
OUT = PUBLIC / "related"
N = 6
PER_SOURCE = 2
# Almeno due consigliati da un altro canale, quando ci sono: si consiglia anche di cambiare canale.
PER_CHANNEL = 4

STOP = set("""
a ad al alla alle allo agli ai anche avere che chi ci con da dal dalla dalle dai degli dei del della delle dello di
e ed è gli i il in la le lo ma mi ne nel nella nelle negli nei non o per più quando quello questa questo se si sono
su sul sulla tra tu un una uno vi the of and to in on at by for with from is are was live video parte part
full hd hq official ufficiale completo integrale versione youtube canale archivio rai tv anni
gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre
lunedì martedì mercoledì giovedì venerdì sabato domenica parte puntata episodio
""".split())
WORD = re.compile(r"[a-zàèéìòóù0-9']{3,}", re.I)


def tokens(text: str) -> list[str]:
    return [w for w in (m.group(0).lower().strip("'") for m in WORD.finditer(text)) if w not in STOP and not w.isdigit()]


def doc(it: dict) -> Counter:
    meta = original(it)
    # Il titolo pesa il doppio: è il dato più affidabile che abbiamo.
    text = " ".join([it["title"], it["title"], it.get("desc", ""), it.get("scheda", ""), " ".join(meta.get("tags") or [])])
    c = Counter(tokens(text))
    # L'autore e l'anno (per decennio) avvicinano video della stessa scena.
    if it.get("author"):
        c[f"autore:{it['author'].lower()}"] += 2
    if it.get("year"):
        c[f"decennio:{it['year'] // 10}"] += 1
    return c


def main() -> None:
    items: list[tuple[str, dict]] = []
    for c in json.loads((CHANNELS / "index.json").read_text(encoding="utf-8")):
        data = json.loads((CHANNELS / f"{c['id']}.json").read_text(encoding="utf-8"))
        items += [(c["id"], it) for it in data["items"]]
    docs = [doc(it) for _, it in items]
    df = Counter(t for d in docs for t in d)
    n = len(docs)
    idf = {t: math.log(n / (1 + f)) for t, f in df.items()}
    vecs: list[dict[str, float]] = []
    for d in docs:
        v = {t: (1 + math.log(f)) * idf[t] for t, f in d.items() if idf[t] > 0}
        norm = math.sqrt(sum(x * x for x in v.values())) or 1.0
        vecs.append({t: x / norm for t, x in v.items()})
    # Indice inverso: il coseno si calcola solo fra documenti che hanno una parola in comune.
    inv: dict[str, list[tuple[int, float]]] = defaultdict(list)
    for i, v in enumerate(vecs):
        for t, x in v.items():
            inv[t].append((i, x))
    out: dict[str, dict[str, list[list[str]]]] = defaultdict(dict)
    for i, (ch, it) in enumerate(items):
        score: dict[int, float] = defaultdict(float)
        for t, x in vecs[i].items():
            if len(inv[t]) > 400:  # parole troppo comuni: rumore, e lente
                continue
            for j, y in inv[t]:
                if j != i:
                    score[j] += x * y
        picked: list[list[str]] = []
        per_source: Counter = Counter()
        per_channel: Counter = Counter()
        seen_titles = {it["title"].lower()}
        for j, s in sorted(score.items(), key=lambda kv: -kv[1]):
            ch2, other = items[j]
            title = other["title"].lower()
            if s < 0.05 or title in seen_titles or per_source[other["archive"]] >= PER_SOURCE or per_channel[ch2] >= PER_CHANNEL:
                continue
            picked.append([other["key"], ch2])
            per_source[other["archive"]] += 1
            per_channel[ch2] += 1
            seen_titles.add(title)
            if len(picked) == N:
                break
        out[ch][it["key"]] = picked
    OUT.mkdir(parents=True, exist_ok=True)
    for ch, recs in out.items():
        atomic(OUT / f"{ch}.json").write_text(json.dumps(recs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        filled = sum(1 for r in recs.values() if r)
        print(f"{ch:14} {len(recs):5} voci · con consigliati {filled:5} · media {sum(len(r) for r in recs.values()) / max(len(recs), 1):.1f}")


if __name__ == "__main__":
    main()
