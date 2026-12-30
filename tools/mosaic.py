"""Converte un'immagine in mosaico teletext vero: otto colori, celle di 2x3 sottoblocchi, due colori per cella.

Uso: python tools/mosaic.py <immagine> <colonne> <righe> <uscita.json> [x0 x1]
x0 e x1 (frazioni della larghezza) ritagliano l'immagine prima: per un taglio stretto si ricompone la scena
attorno al soggetto, invece di schiacciarla.
L'uscita è {w, h, rects} in sottocelle (w = colonne*2, h = righe*3), lo stesso formato di `Mosaic` in
src/lib/teletext.ts: la pagina la disegna come SVG di rettangoli pieni.
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

from PIL import Image

PALETTE = {
    "black": (0, 0, 0), "red": (255, 0, 0), "green": (0, 255, 0), "yellow": (255, 255, 0),
    "blue": (0, 0, 255), "magenta": (255, 0, 255), "cyan": (0, 255, 255), "white": (255, 255, 255),
}
# Un sottoblocco più scuro di così è fondo: nel teletext il nero è il vuoto, non un colore da disegnare.
DARK = 70


def nearest(rgb: tuple[int, int, int]) -> str:
    if max(rgb) < DARK:
        return "black"
    return min(PALETTE, key=lambda n: sum((a - b) ** 2 for a, b in zip(PALETTE[n], rgb)))


def convert(path: Path, cols: int, rows: int, x0: float = 0.0, x1: float = 1.0) -> dict:
    w, h = cols * 2, rows * 3
    img = Image.open(path).convert("RGB")
    img = img.crop((round(img.width * x0), 0, round(img.width * x1), img.height)).resize((w, h), Image.Resampling.BOX)
    sub = [[nearest(img.getpixel((x, y))) for x in range(w)] for y in range(h)]
    # Regola del teletext: in una cella ci sono al massimo due colori, il primo piano e il fondo.
    # Restano i due più presenti (il nero conta); gli altri sottoblocchi vanno al più vicino dei due.
    for cy in range(rows):
        for cx in range(cols):
            cells = [(x, y) for y in range(cy * 3, cy * 3 + 3) for x in range(cx * 2, cx * 2 + 2)]
            keep = [c for c, _ in Counter(sub[y][x] for x, y in cells).most_common(2)]
            for x, y in cells:
                if sub[y][x] not in keep:
                    sub[y][x] = min(keep, key=lambda k: sum((a - b) ** 2 for a, b in zip(PALETTE[k], PALETTE[sub[y][x]])))
    rects = []
    for y in range(h):
        x = 0
        while x < w:
            c = sub[y][x]
            run = x
            while run < w and sub[y][run] == c:
                run += 1
            if c != "black":
                rects.append({"x": x, "y": y, "w": run - x, "h": 1, "c": c})
            x = run
    return {"w": w, "h": h, "rects": rects}


if __name__ == "__main__":
    src, cols, rows, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    cut = [float(v) for v in sys.argv[5:7]] or [0.0, 1.0]
    data = convert(Path(src), cols, rows, *cut)
    Path(out).write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    used = Counter(r["c"] for r in data["rects"])
    print(f"{out}: {len(data['rects'])} rettangoli, colori {dict(used)}")
