"""Misura le fonti candidate trovate dalle ricerche (catalog/research/*.json) e scrive
catalog/candidati.json. Uso: python3 catalog/verify_candidates.py [file.json ...]

Per ogni fonte: numero di video, ore totali, quota di video incorporabili (oEmbed su un
campione), video riproducibili nel browser per archive.org. Le misure finiscono in cache:
rilanciare costa solo le fonti nuove."""

from __future__ import annotations

import hashlib
import json
import random
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from sources import OEMBED_DEAD, UA, YTDLP, fetch_json, ia_length

HERE = Path(__file__).parent
CACHE = HERE / "cache" / "verify"
PLAYABLE = (".mp4", ".webm", ".ogv", ".m4v")


def cached(key: str, fn):
    f = CACHE / (hashlib.sha1(key.encode()).hexdigest() + ".json")
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    val = fn()
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(val), encoding="utf-8")
    return val


def oembed(video_id: str) -> str:
    url = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(
        f"https://www.youtube.com/watch?v={video_id}", safe="")
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20):
            return "ok"
    except urllib.error.HTTPError as e:
        return OEMBED_DEAD.get(e.code, f"HTTP {e.code}")
    except Exception as e:  # noqa: BLE001
        return f"rete: {e}"


def yt_list(url: str) -> list[dict]:
    out = subprocess.run([*YTDLP, "--flat-playlist", "-J", "--extractor-args", "youtube:lang=it", url],
                         capture_output=True, text=True)
    if out.returncode:
        raise RuntimeError(f"yt-dlp {url}: {out.stderr.strip()[-300:]}")
    return [{"id": e.get("id"), "title": " ".join((e.get("title") or "").split()), "duration": e.get("duration")}
            for e in (json.loads(out.stdout).get("entries") or []) if e.get("id")]


def yt_single(ids: list[str]) -> list[dict]:
    out = subprocess.run([*YTDLP, "--skip-download", "--ignore-errors", "--extractor-args", "youtube:lang=it",
                          "--print", "%(id)s\t%(duration)s\t%(title)s",
                          *[f"https://www.youtube.com/watch?v={i}" for i in ids]], capture_output=True, text=True)
    if not out.stdout.strip():
        raise RuntimeError(f"yt-dlp senza risposta su {len(ids)} video: {out.stderr.strip()[-300:]}")
    rows = []
    for line in out.stdout.splitlines():
        vid, dur, title = line.split("\t", 2)
        rows.append({"id": vid, "title": title, "duration": float(dur) if dur not in ("NA", "None") else None})
    return rows


def measure_youtube(entries: list[dict], sample: int = 12) -> dict:
    ids = [e["id"] for e in entries]
    pick = ids if len(ids) <= sample else random.Random(7).sample(ids, sample)
    with ThreadPoolExecutor(8) as pool:
        states = list(pool.map(oembed, pick))
    ok = states.count("ok")
    hours = sum(e["duration"] or 0 for e in entries) / 3600
    return {"videos": len(entries), "hours": round(hours, 1), "embed_ok": f"{ok}/{len(pick)}",
            "embed_states": sorted(set(states)), "esempi": [e["title"][:70] for e in entries[:5]]}


def measure_ia(ids: list[str]) -> dict:
    def one(ident):
        try:
            md = fetch_json(f"https://archive.org/metadata/{ident}", timeout=40)
        except Exception as e:  # noqa: BLE001
            return {"id": ident, "stato": f"errore {e}"}
        if not md.get("files"):
            return {"id": ident, "stato": "inesistente o oscurato"}
        # Lo stesso video può esserci in più codifiche (originale, .ia.mp4, .mp4 derivato): uno per nome base.
        by_stem: dict[str, dict] = {}
        for f in md["files"]:
            n = f["name"].lower()
            if n.endswith(PLAYABLE):
                stem = n.rsplit(".", 1)[0].removesuffix(".ia")
                by_stem.setdefault(stem, f)
        vids = list(by_stem.values())
        secs = sum(ia_length(f.get("length")) for f in vids)
        return {"id": ident, "stato": "ok" if vids else "nessun file riproducibile",
                "file": len(vids), "ore": round(secs / 3600, 2), "titolo": str(md.get("metadata", {}).get("title", ""))[:70]}

    with ThreadPoolExecutor(6) as pool:
        rows = list(pool.map(one, ids))
    ok = [r for r in rows if r["stato"] == "ok"]
    return {"videos": len(ok), "hours": round(sum(r["ore"] for r in ok), 1), "items": rows}


def measure_ia_query(q: str) -> dict:
    """Conta gli item video di una query e misura un campione di 20 per stimare le ore."""
    url = "https://archive.org/advancedsearch.php?" + urllib.parse.urlencode(
        {"q": f"({q}) AND mediatype:movies", "fl[]": "identifier", "rows": "10000", "output": "json"})
    ids = [d["identifier"] for d in fetch_json(url)["response"]["docs"]]
    sample = ids if len(ids) <= 20 else random.Random(7).sample(ids, 20)
    m = measure_ia(sample)
    ok = [x for x in m["items"] if x["stato"] == "ok"]
    ratio = len(ok) / len(sample) if sample else 0
    per_item = (sum(x["ore"] for x in ok) / len(ok)) if ok else 0
    return {"videos": round(len(ids) * ratio), "hours": round(len(ids) * ratio * per_item, 1),
            "item_totali": len(ids), "riproducibili_nel_campione": f"{len(ok)}/{len(sample)}",
            "esempi": [x["titolo"] for x in ok[:5]]}


def measure_vimeo(user: str) -> dict:
    out = subprocess.run([*YTDLP, "--flat-playlist", "-J", f"https://vimeo.com/{user}/videos"],
                         capture_output=True, text=True)
    entries = (json.loads(out.stdout).get("entries") or []) if out.returncode == 0 else []
    return {"videos": len(entries), "hours": None, "nota": "serve un player Vimeo (oggi non c'è)",
            "esempi": [e.get("title") for e in entries[:5]], "errore": out.stderr[-200:] if out.returncode else None}


def measure(src: dict) -> dict:
    kind, ref = src["kind"], src["ref"]
    key = f"{kind}:{json.dumps(ref)}"
    if kind == "yt-channel":
        handle = ref if ref.startswith(("@", "channel/")) else f"channel/{ref}"
        return cached(key, lambda: measure_youtube(yt_list(f"https://www.youtube.com/{handle}/videos")))
    if kind == "yt-playlist":
        return cached(key, lambda: measure_youtube(yt_list(f"https://www.youtube.com/playlist?list={ref}")))
    if kind == "yt-videos":
        return cached(key, lambda: measure_youtube(yt_single(ref), sample=50))
    if kind == "ia":
        return cached(key, lambda: measure_ia(ref))
    if kind == "ia-query":
        return cached(key, lambda: measure_ia_query(ref))
    if kind == "vimeo-user":
        return cached(key, lambda: measure_vimeo(ref))
    return {"errore": f"tipo sconosciuto {kind}"}


def main(files: list[str]):
    files = files or sorted(str(p) for p in (HERE / "research").glob("*.json"))
    out_path = HERE / "candidati.json"
    result = json.loads(out_path.read_text(encoding="utf-8")) if out_path.exists() else {}
    for fp in files:
        for src in json.loads(Path(fp).read_text(encoding="utf-8")):
            try:
                m = measure(src)
            except RuntimeError as exc:  # yt-dlp rotto o YouTube che limita: niente misura, niente cache
                print(f"{src['label'][:52]:52} ERRORE {exc}", file=sys.stderr)
                continue
            result[src["label"]] = {**src, "misura": m, "ricerca": Path(fp).stem}
            print(f"{src['label'][:52]:52} {src['kind']:11} video {m.get('videos', '?'):>5}  ore {m.get('hours', '?')!s:>6}  "
                  f"embed {m.get('embed_ok', '-')}")
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1:])
