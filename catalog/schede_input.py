"""Prepara i lotti per scrivere le schede di un canale e unisce quelle scritte.

Uso:
  python catalog/schede_input.py prepara <canale> [--lotto 60]   -> catalog/schede/lotti/<canale>-NN.json
  python catalog/schede_input.py unisci <canale>                 <- catalog/schede/lotti/<canale>-NN.out.json
L'unione scrive catalog/schede/<canale>.json: {chiave: {scheda, fonti, data}}. Poi enrich.py le porta nei canali.

Ogni voce del lotto contiene solo dati veri della fonte: titolo, anno, autore, fonte, canale di chi ha caricato,
descrizione originale (fino a 1.500 caratteri) e tag. La scheda deve stare dentro questi dati.
"""

from __future__ import annotations

import argparse
import json
from datetime import date
from pathlib import Path

from enrich import clean, original

HERE = Path(__file__).parent
CHANNELS = HERE.parent / "public" / "channels"
SCHEDE = HERE / "schede"
LOTTI = SCHEDE / "lotti"


def prepara(channel: str, size: int) -> None:
    data = json.loads((CHANNELS / f"{channel}.json").read_text(encoding="utf-8"))
    done = json.loads((SCHEDE / f"{channel}.json").read_text(encoding="utf-8")) if (SCHEDE / f"{channel}.json").exists() else {}
    rows = []
    for it in data["items"]:
        if it["key"] in done:
            continue
        m = original(it)
        rows.append({
            "key": it["key"], "titolo": it["title"], "anno": it.get("year"), "autore": it.get("author"),
            "fonte": it["archive"], "caricato_da": m.get("uploader"), "canale_celestiale": data["name"],
            "durata_min": round(it["durS"] / 60), "descrizione_originale": clean(m.get("desc"))[:1500] or None,
            "tag": (m.get("tags") or [])[:15],
        })
    LOTTI.mkdir(parents=True, exist_ok=True)
    for n in range(0, len(rows), size):
        fp = LOTTI / f"{channel}-{n // size + 1:02d}.json"
        fp.write_text(json.dumps(rows[n:n + size], ensure_ascii=False, indent=1), encoding="utf-8")
        print(fp)
    print(f"{len(rows)} voci da scrivere in {(len(rows) + size - 1) // size} lotti")


def unisci(channel: str) -> None:
    fp = SCHEDE / f"{channel}.json"
    out = json.loads(fp.read_text(encoding="utf-8")) if fp.exists() else {}
    inputs = {r["key"]: r for f in sorted(LOTTI.glob(f"{channel}-[0-9][0-9].json")) for r in json.loads(f.read_text(encoding="utf-8"))}
    added = 0
    for f in sorted(LOTTI.glob(f"{channel}-*.out.json")):
        for key, scheda in json.loads(f.read_text(encoding="utf-8")).items():
            if key not in inputs or not str(scheda).strip():
                continue
            src = inputs[key]
            fonti = ["titolo"] + [k for k in ("anno", "autore", "fonte", "caricato_da", "descrizione_originale", "tag") if src.get(k)]
            out[key] = {"scheda": " ".join(str(scheda).split()), "fonti": fonti, "data": date.today().isoformat()}
            added += 1
    fp.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{channel}: {added} schede unite, {len(out)} in tutto")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("azione", choices=["prepara", "unisci"])
    ap.add_argument("canale")
    ap.add_argument("--lotto", type=int, default=60)
    a = ap.parse_args()
    prepara(a.canale, a.lotto) if a.azione == "prepara" else unisci(a.canale)
