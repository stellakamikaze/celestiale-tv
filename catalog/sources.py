"""Sorgenti del catalogo. Ogni funzione restituisce una lista di item nel formato
di src/lib/types.ts (key, src, ref, page, title, year, author, archive, durS).
Le risposte di rete finiscono in catalog/cache/: un secondo giro non riscarica."""

from __future__ import annotations

import hashlib
import html
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

CACHE = Path(__file__).parent / "cache"
# Wikimedia rifiuta (429) gli User-Agent senza un contatto: https://meta.wikimedia.org/wiki/User-Agent_policy
UA = {"User-Agent": "celestiale/0.1 (https://github.com/stellakamikaze; progetto personale non commerciale)"}

# Dove gli script del catalogo leggono e scrivono canali e consigliati. Di solito public/; catalogo.py lo sposta
# in una cartella di prova (CELESTIALE_PUBLIC) e copia in public/ solo un catalogo che passa i controlli.
PUBLIC = Path(os.environ.get("CELESTIALE_PUBLIC") or Path(__file__).resolve().parent.parent / "public")

Item = dict

# yt-dlp come modulo dell'interprete in uso: su Windows il comando «yt-dlp» può trovare un file che non si esegue.
# Se l'interprete non ha il modulo (sul Mac yt-dlp di Homebrew vive nel suo libexec), si usa il comando.
YTDLP = ([sys.executable, "-m", "yt_dlp"] if importlib.util.find_spec("yt_dlp")
         else [shutil.which("yt-dlp") or "yt-dlp"])

# Risposte di YouTube oEmbed che vogliono dire «non si può trasmettere». 400 arriva per gli ID che non esistono più.
OEMBED_DEAD = {400: "rimosso", 401: "embed vietato", 403: "embed vietato", 404: "rimosso"}


def fetch_json(url: str, timeout: float = 60):
    """GET di un JSON con lo User-Agent di Celestiale. Su 429 aspetta e riprova, fino a cinque volte."""
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 4:
                raise
            time.sleep(float(e.headers.get("Retry-After") or 5 * (attempt + 1)))
    raise AssertionError("non raggiungibile")


def _get_json(url: str, cache_name: str | None = None):
    if cache_name:
        f = CACHE / cache_name
        if f.exists():
            return json.loads(f.read_text(encoding="utf-8"))
    data = fetch_json(url)
    if cache_name:
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(data), encoding="utf-8")
    return data


def year_in(text: str) -> int | None:
    m = re.search(r"\b(1[89]\d\d|20[0-2]\d)\b", text or "")
    return int(m.group(1)) if m else None


# --- YouTube (yt-dlp, nessuna chiave API) -------------------------------------

def yt_dump(url: str, cache_name: str) -> list[dict]:
    """Elenco piatto di un canale o di una playlist: id, titolo, durata."""
    f = CACHE / cache_name
    if not f.exists():
        out = subprocess.run(
            [*YTDLP, "--flat-playlist", "-J", "--extractor-args", "youtube:lang=it", url],
            capture_output=True, text=True, check=True,
        ).stdout
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(out, encoding="utf-8")
    return json.loads(f.read_text(encoding="utf-8")).get("entries") or []


def yt_videos(ids: list[str], cache_name: str) -> list[dict]:
    """Metadati completi di video singoli, compreso il permesso di embed."""
    f = CACHE / cache_name
    if not f.exists():
        tmpl = "%(id)s\t%(duration)s\t%(playable_in_embed)s\t%(title)s"
        out = subprocess.run(
            [*YTDLP, "--skip-download", "--ignore-errors", "--extractor-args", "youtube:lang=it",
             "--print", tmpl, *[f"https://www.youtube.com/watch?v={i}" for i in ids]],
            capture_output=True, text=True,
        ).stdout
        rows = []
        for line in out.splitlines():
            vid, dur, emb, title = line.split("\t", 3)
            rows.append({"id": vid, "duration": float(dur) if dur not in ("NA", "None") else None,
                         "embed": emb != "False", "title": title})
        f.write_text(json.dumps(rows), encoding="utf-8")
    return json.loads(f.read_text(encoding="utf-8"))


def yt_item(e: dict, archive: str, author: str | None = None, year: int | None = None) -> Item | None:
    dur = e.get("duration")
    if not dur or e.get("embed") is False:
        return None
    title = " ".join((e.get("title") or "").split())
    return {
        "key": f"yt:{e['id']}", "src": "youtube", "ref": e["id"],
        "page": f"https://www.youtube.com/watch?v={e['id']}",
        "title": title, "year": year or year_in(title), "author": author,
        "archive": archive, "durS": float(dur),
    }


class atomic:
    """Scrive un file per intero o per niente: prima un .tmp accanto, poi os.replace.
    Un'interruzione a metà (Ctrl-C, timeout, errore di stampa) non lascia JSON troncati in public/.
    Uso: atomic(path).write_text(testo, encoding="utf-8")."""

    def __init__(self, path):
        self.path = Path(path)

    def write_text(self, text: str, encoding: str = "utf-8") -> None:
        tmp = self.path.with_name(self.path.name + ".tmp")
        tmp.write_text(text, encoding=encoding)
        os.replace(tmp, self.path)


# --- Internet Archive ---------------------------------------------------------

def ia_length(v) -> float:
    if v is None:
        return 0.0
    s = str(v)
    if ":" in s:
        sec = 0.0
        for part in s.split(":"):
            sec = sec * 60 + float(part)
        return sec
    try:
        return float(s)
    except ValueError:
        return 0.0


# .ogv (Theora) non c'è: Safari e iPhone non lo riproducono, e archive.org lo affianca sempre a un mp4.
BROWSER_VIDEO = (".mp4", ".m4v", ".webm")


def ia_stem(name: str) -> str:
    """Il video di cui un file è una codifica: «X.mp4», «X.ia.mp4» e «X_512kb.mp4» sono lo stesso video.
    Senza questo il canale li contava come voci diverse (Controcultura: 171 doppioni, 17/10/2026)."""
    stem = name.lower().rsplit(".", 1)[0].removesuffix(".ia")
    return stem.removesuffix("_512kb")


# UTF-8 letto come Latin-1 o cp1252 da chi ha caricato: «Ã¨» al posto di «è», «â€™» al posto di «’».
# Spesso i byte 0x80-0x9f sono andati persi per strada e resta la sola «â»: la si legge dal contesto.
_MOJI_RUN = re.compile("[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e"
                       "\u0192\u02c6\u02dc\u2013-\u203a\u20ac\u2122]{1,3}")
_LOST_QUOTE = (
    (re.compile(r"(?i)\b(l|d|un|all|dall|dell|nell|sull|coll|quell|c|s|m|t|v|n|po)\u00e2(?=\w)"), "\\1\u2019"),
    (re.compile(r"(?<=\w)\u00e2(?=(s|t|ll|re|ve|d)\b)"), "\u2019"),  # Filippo's, don't
    (re.compile(r"\u00e2\u00a6"), "\u2026"),
    (re.compile(r"\u00e2\u00a2"), "\u2022"),
    (re.compile(r"(?<=\s)\u00e2(?=\s|\u2026|$)"), "\u2013"),
    (re.compile(r"(^|(?<=[\s(\[:]))\u00e2(?=\w)"), "\u201c"),
    (re.compile(r"(?<=[\w!?.])\u00e2(?=[\s.,;:!?)\]]|$)"), "\u201d"),
)


def _moji_run(m: re.Match) -> str:
    run = m.group(0)
    # La corsa può prendere anche il carattere dopo («Ã¬…»): si prova dalla più lunga alla più corta.
    for end in range(len(run), 1, -1):
        for codec in ("cp1252", "latin-1"):
            try:
                return run[:end].encode(codec).decode("utf-8") + run[end:]
            except (UnicodeEncodeError, UnicodeDecodeError):
                continue
    return run


def fix_mojibake(text: str | None) -> str | None:
    """Ripara il testo con la codifica rotta. Il testo buono (è, ã, ç, â francese) non si tocca."""
    if not text or not any(c in text for c in "\u00c3\u00c2\u00e2"):
        return text
    text = re.sub("\u00c3\u00c2(?=[\u0080-\u00bf])", "\u00c3", text)  # doppia codifica coi byte persi: ÃÂ¨
    prev = None
    while text != prev:
        prev = text
        text = _MOJI_RUN.sub(_moji_run, text)
    text = re.sub(r"\u00c3(?=\s|$)", "\u00e0", text)  # «Ã » era «à»: il byte A0 è diventato uno spazio
    for rx, to in _LOST_QUOTE:
        text = rx.sub(to, text)
    return text


def _ia_pick(files: list[dict]) -> list[tuple[dict, float]]:
    """Un file per video: archive.org tiene lo stesso video in più codifiche.
    Preferisce il derivato h.264 (sempre riproducibile nel browser), poi l'mp4 originale."""
    groups: dict[str, list[dict]] = {}
    for f in files:
        if f["name"].lower().endswith(BROWSER_VIDEO):
            groups.setdefault(ia_stem(f["name"]), []).append(f)

    def rank(f: dict) -> int:
        fmt = str(f.get("format", "")).lower()
        if "h.264" in fmt:
            return 0
        if f["name"].lower().endswith(".mp4"):
            return 2 if f["name"].lower().removesuffix(".mp4").endswith("_512kb") else 1  # il 512kb è il più povero
        return 2 if f["name"].lower().endswith((".webm", ".m4v")) else 3

    out = []
    for group in groups.values():
        length = max(ia_length(f.get("length")) for f in group)
        if length > 0:
            out.append((min(group, key=rank), length))
    return sorted(out, key=lambda x: x[0]["name"])


def ia_items(ids: list[str], archive: str) -> list[Item]:
    def one(ident: str) -> list[Item]:
        try:
            md = _get_json(f"https://archive.org/metadata/{ident}", f"ia/{ident}.json")
        except Exception as exc:  # noqa: BLE001 - un item rotto non ferma il canale
            print(f"  ia {ident}: {exc}")
            return []
        meta = md.get("metadata", {})
        picked = _ia_pick(md.get("files", []))
        creator = meta.get("creator")
        out = []
        for f, length in picked:
            title = " ".join(str(fix_mojibake(meta.get("title")) or ident).split())
            if len(picked) > 1:
                # Item con più video (una serie, un cofanetto): il nome del file dice quale.
                title = " ".join(Path(f["name"]).stem.removesuffix(".ia").replace("_", " ").split())
            out.append({
                "key": f"ia:{ident}/{f['name']}", "src": "file",
                "ref": f"https://archive.org/download/{ident}/{urllib.parse.quote(f['name'])}",
                "page": f"https://archive.org/details/{ident}",
                "title": title, "year": year_in(str(meta.get("date") or meta.get("year") or "")) or year_in(title),
                "author": creator if isinstance(creator, str) else None,
                "archive": archive, "durS": length,
            })
        return out

    with ThreadPoolExecutor(8) as pool:
        return [it for chunk in pool.map(one, ids) for it in chunk]


def ia_search(query: str, archive: str, limit: int | None = None) -> list[Item]:
    """Item video di una ricerca archive.org. Con `limit` legge solo un campione stabile."""
    q = urllib.parse.urlencode({"q": f"({query}) AND mediatype:movies", "fl[]": "identifier",
                                "rows": "10000", "output": "json"})
    name = hashlib.sha1(query.encode()).hexdigest()[:16]
    ids = [d["identifier"] for d in
           _get_json(f"https://archive.org/advancedsearch.php?{q}", f"ia/_q-{name}.json")["response"]["docs"]]
    if limit and len(ids) > limit:
        ids = sorted(ids, key=lambda i: hashlib.sha1(i.encode()).hexdigest())[:limit]
    return ia_items(ids, archive)


def ia_collection(collection: str, archive: str) -> list[Item]:
    return ia_search(f"collection:{collection}", archive)


# --- Wikimedia Commons --------------------------------------------------------

def commons_category(category: str, archive: str = "Wikimedia Commons") -> list[Item]:
    q = urllib.parse.urlencode({
        "action": "query", "generator": "categorymembers", "gcmtitle": f"Category:{category}",
        "gcmtype": "file", "gcmlimit": "500", "prop": "videoinfo|imageinfo",
        "viprop": "url|mime|size|extmetadata", "format": "json",
    })
    data = _get_json(f"https://commons.wikimedia.org/w/api.php?{q}", f"commons/{category}.json")
    out = []
    for page in data.get("query", {}).get("pages", {}).values():
        vi = (page.get("videoinfo") or [{}])[0]
        if not str(vi.get("mime", "")).startswith("video/") or not vi.get("duration"):
            continue
        ext = vi.get("extmetadata", {})
        lic = ext.get("LicenseShortName", {}).get("value", "")
        if not re.search(r"public domain|PD|CC0|CC BY", lic, re.I):
            continue
        name = page["title"].removeprefix("File:")
        title = re.sub(r"\.(webm|ogv|ogg|mp4)$", "", name, flags=re.I).strip()
        out.append({
            "key": f"wc:{name}", "src": "file", "ref": vi["url"].split("?")[0],
            "page": vi.get("descriptionurl") or f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(page['title'])}",
            "title": title, "year": year_in(title), "author": None,
            "archive": archive, "durS": float(vi["duration"]),
        })
    return out


def commons_tree(category: str, archive: str = "Wikimedia Commons") -> list[Item]:
    """La categoria e le sue sottocategorie dirette (un film muto = una sottocategoria)."""
    q = urllib.parse.urlencode({
        "action": "query", "list": "categorymembers", "cmtitle": f"Category:{category}",
        "cmtype": "subcat", "cmlimit": "500", "format": "json",
    })
    subs = _get_json(f"https://commons.wikimedia.org/w/api.php?{q}", f"commons/_{category}-subcats.json")
    names = [category] + [m["title"].removeprefix("Category:") for m in subs["query"]["categorymembers"]]
    # Commons risponde 429 alle richieste in parallelo: una alla volta.
    chunks = [commons_category(n.replace(" ", "_"), archive) for n in names]
    # Lo stesso film caricato due volte («Filibus (1915)», «Filibus 1915»): tengo il più lungo.
    best: dict[str, Item] = {}
    for it in (it for chunk in chunks for it in chunk):
        k = re.sub(r"[^a-zà-ù]", "", re.sub(r"\(?\b1[89]\d\d\b\)?", "", it["title"].lower()))
        if k not in best or it["durS"] > best[k]["durS"]:
            best[k] = it
    return list(best.values())


# --- Vimeo (elenco con yt-dlp, durata e permesso di embed da oEmbed) ----------

def vimeo_user(user: str, archive: str) -> list[Item]:
    entries = yt_dump(f"https://vimeo.com/{user}/videos", f"vimeo-{user}.json")

    def one(e: dict) -> Item | None:
        vid = str(e["id"])
        url = f"https://vimeo.com/{vid}"
        try:
            # 403: embed vietato o video privato · 404: rimosso. Non si mette in cache: si riprova al build dopo.
            meta = _get_json("https://vimeo.com/api/oembed.json?" + urllib.parse.urlencode({"url": url}), f"vimeo/{vid}.json")
        except urllib.error.HTTPError:
            return None
        if not meta.get("duration"):
            return None
        title = " ".join(html.unescape(str(meta.get("title") or e.get("title") or vid)).split())
        # L'anno sta solo nel titolo: la data di caricamento su Vimeo non è quella dell'opera.
        return {
            "key": f"vm:{vid}", "src": "vimeo", "ref": vid, "page": url,
            "title": title, "year": year_in(title),
            "author": None, "archive": archive, "durS": float(meta["duration"]),
        }

    # Vimeo regge poche richieste insieme: quattro alla volta.
    with ThreadPoolExecutor(4) as pool:
        return [it for it in pool.map(one, entries) if it]


# --- UbuWeb (lista scritta a mano: il robots.txt chiude il sito ai crawler) ----

def ubuweb() -> list[Item]:
    rows = json.loads((Path(__file__).parent / "ubuweb.json").read_text(encoding="utf-8"))
    f = CACHE / "ubuweb-durations.json"
    durations = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    base = "https://www.ubu.com/media/video/"
    for r in rows:
        if r["file"] not in durations:
            url = base + urllib.parse.quote(r["file"])
            res = subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", url],
                capture_output=True, text=True,
            )
            try:
                durations[r["file"]] = float(res.stdout.strip())
            except ValueError:
                print(f"  ubuweb {r['file']}: ffprobe fallito {res.stderr.strip()[:120]}")
                durations[r["file"]] = 0
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(json.dumps(durations, indent=1), encoding="utf-8")
    return [{
        "key": f"ubu:{r['file']}", "src": "file", "ref": base + urllib.parse.quote(r["file"]),
        "page": r["page"], "title": r["title"], "year": r.get("year"), "author": r.get("author"),
        "archive": "UbuWeb", "durS": float(durations.get(r["file"]) or 0),
    } for r in rows]
