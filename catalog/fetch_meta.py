"""Scarica i metadati completi (descrizione, tag, data, canale) dei video YouTube in onda, per le schede.

Uso: python catalog/fetch_meta.py [--pausa 2] [--limit N] [--canale ID]
Scrive catalog/cache/yt-meta/<id>.json; riparte da dove si era fermato.
Uscita 3: YouTube chiede di dimostrare di non essere un bot, o limita la sessione (cinque «non disponibile»
di fila). Ci si ferma e non si aggira il controllo; si riprova un altro giorno.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from yt_dlp import YoutubeDL

ROOT = Path(__file__).resolve().parent.parent
CHANNELS = ROOT / "public" / "channels"
OUT = Path(__file__).parent / "cache" / "yt-meta"
# «Sign in to confirm your age» è un limite d'età, non il muro anti-bot: quel video si segna e si va avanti.
# Il limite di sessione («rate-limited», 16/10/2026) va fermato come il muro: dopo, YouTube risponde
# «Video unavailable» anche per video vivi, e quei falsi errori resterebbero in cache.
BOT_WALL = ("not a bot", "HTTP Error 429", "rate-limited", "try again later")
# «not available» e «Video unavailable» li dà anche il limite di sessione per video vivi (17/10/2026: 87 su 100,
# vivi a oEmbed): non si scrivono in cache, e cinque di fila fermano il giro come il muro anti-bot.
SOFT = ("not available", "Video unavailable")
SOFT_DI_FILA = 5
KEEP = ("id", "title", "description", "tags", "categories", "upload_date", "uploader", "channel", "channel_url")


def on_air_ids(only: str | None = None) -> list[str]:
    ids: list[str] = []
    for c in json.loads((CHANNELS / "index.json").read_text(encoding="utf-8")):
        if only and c["id"] != only:
            continue
        data = json.loads((CHANNELS / f"{c['id']}.json").read_text(encoding="utf-8"))
        ids += [it["ref"] for it in data["items"] if it["src"] == "youtube"]
    return list(dict.fromkeys(ids))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pausa", type=float, default=2.0)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--canale")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    todo = [i for i in on_air_ids(args.canale) if not (OUT / f"{i}.json").exists()]
    if args.limit:
        todo = todo[: args.limit]
    print(f"da scaricare: {len(todo)}", flush=True)
    ydl = YoutubeDL({"quiet": True, "no_warnings": True, "skip_download": True, "noplaylist": True})
    soft = 0
    for n, vid in enumerate(todo, 1):
        try:
            info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False, process=False)
            rec = {k: info.get(k) for k in KEEP}
            soft = 0
        except Exception as e:  # noqa: BLE001 — yt-dlp solleva tipi diversi
            msg = str(e)
            if any(w in msg for w in BOT_WALL):
                print(f"{vid}: YouTube chiede di dimostrare di non essere un bot, mi fermo", flush=True)
                return 3
            if any(w in msg for w in SOFT):
                soft += 1
                if soft >= SOFT_DI_FILA:
                    print(f"{vid}: {soft} video «non disponibili» di fila, è il limite di sessione: mi fermo", flush=True)
                    return 3
                time.sleep(args.pausa)
                continue
            rec = {"id": vid, "error": msg[:300]}
        (OUT / f"{vid}.json").write_text(json.dumps(rec, ensure_ascii=False), encoding="utf-8")
        if n % 50 == 0:
            print(f"{n}/{len(todo)}", flush=True)
        time.sleep(args.pausa)
    print("fine", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
