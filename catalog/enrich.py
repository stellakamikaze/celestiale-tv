"""Aggiunge ai canali in onda la descrizione originale (desc) e la scheda di Celestiale (scheda).

Uso: python catalog/enrich.py [canale ...]
Legge public/channels/*.json (solo i canali nominati, se ce ne sono) e scrive gli stessi file. Si può rilanciare: il risultato non cambia.
- desc: YouTube da catalog/cache/yt-meta/<id>.json (fetch_meta.py), archive.org dalla cache dei metadati.
- scheda: catalog/schede/<canale>.json, scritte sui soli dati della fonte (vedi schede_input.py).
"""

from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

from sources import PUBLIC, atomic, fix_mojibake

HERE = Path(__file__).parent
CHANNELS = PUBLIC / "channels"
CACHE = HERE / "cache"
SCHEDE = HERE / "schede"
MAX_DESC = 600

URL = re.compile(r"https?://\S+|www\.\S+")
# Email, anche scritte per esteso: nella pagina pubblica non compaiono.
EMAIL = re.compile(r"\S+@\S+|\S+\s*[\(\[]\s*at\s*[\)\]]\s*\S+(\s*[\(\[]\s*dot\s*[\)\]]\s*\S+)*", re.I)
TAG = re.compile(r"<[^>]+>")
HASHTAGS = re.compile(r"^(#\S+\s*)+$")


def clean(text: str | None) -> str:
    """Testo leggibile: niente HTML, niente link, niente righe di soli hashtag, spazi compattati."""
    if not text:
        return ""
    t = fix_mojibake(html.unescape(TAG.sub(" ", str(text)))) or ""
    lines = []
    for line in t.splitlines():
        line = EMAIL.sub("", URL.sub("", line)).strip(" -–—•*|")
        if line and not HASHTAGS.match(line):
            lines.append(line)
    return " ".join(" ".join(lines).split())


def clip(text: str, n: int = MAX_DESC) -> str:
    if len(text) <= n:
        return text
    cut = text[:n].rsplit(" ", 1)[0]
    return cut.rstrip(",;:") + "…"


def _who(name) -> str | None:
    """Chi ha caricato, solo se è un nome: archive.org a volte dà l'email, che non si mostra né si passa avanti."""
    if not name or "@" in str(name):
        return None
    return str(name)


def original(item: dict) -> dict:
    """Metadati originali di una voce: descrizione, tag, canale di chi l'ha caricato."""
    if item["src"] == "youtube":
        fp = CACHE / "yt-meta" / f"{item['ref']}.json"
        if fp.exists():
            m = json.loads(fp.read_text(encoding="utf-8"))
            return {"desc": m.get("description"), "tags": m.get("tags") or [], "uploader": _who(m.get("uploader") or m.get("channel"))}
        return {}
    if item["src"] == "vimeo":
        fp = CACHE / "vimeo" / f"{item['ref']}.json"
        if fp.exists():
            m = json.loads(fp.read_text(encoding="utf-8"))
            return {"desc": m.get("description"), "tags": [], "uploader": _who(m.get("author_name"))}
        return {}
    if item["key"].startswith("ia:"):
        ident = item["key"][3:].split("/", 1)[0]
        fp = CACHE / "ia" / f"{ident}.json"
        if fp.exists():
            m = json.loads(fp.read_text(encoding="utf-8")).get("metadata", {})
            subj = m.get("subject") or []
            tags = subj if isinstance(subj, list) else str(subj).split(";")
            desc = m.get("description")
            desc = " ".join(desc) if isinstance(desc, list) else desc
            return {"desc": desc, "tags": [t.strip() for t in tags if t.strip()], "uploader": _who(m.get("uploader"))}
    return {}


def schede(channel: str) -> dict[str, str]:
    fp = SCHEDE / f"{channel}.json"
    if not fp.exists():
        return {}
    return {k: v["scheda"] for k, v in json.loads(fp.read_text(encoding="utf-8")).items() if v.get("scheda")}


def main(only: list[str]) -> None:
    for c in json.loads((CHANNELS / "index.json").read_text(encoding="utf-8")):
        if only and c["id"] not in only:
            continue
        fp = CHANNELS / f"{c['id']}.json"
        data = json.loads(fp.read_text(encoding="utf-8"))
        written = schede(c["id"])
        n_desc = n_scheda = 0
        for it in data["items"]:
            it.pop("desc", None)
            it.pop("scheda", None)
            desc = clip(clean(original(it).get("desc")))
            # Una descrizione che ripete il titolo non aggiunge niente.
            if desc and desc.lower() != it["title"].lower():
                it["desc"] = desc
                n_desc += 1
            if it["key"] in written:
                it["scheda"] = written[it["key"]]
                n_scheda += 1
        atomic(fp).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        print(f"{c['id']:14} {len(data['items']):5} voci · desc {n_desc:5} · schede {n_scheda:5}")


if __name__ == "__main__":
    main(sys.argv[1:])
