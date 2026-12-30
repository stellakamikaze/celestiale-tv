"""Rifà il catalogo in una cartella di prova, lo controlla e solo dopo lo copia in public/.

Uso: python3 catalog/catalogo.py [canale ...] [--passi build,check,enrich,recommend] [--calo 0.02]
     python3 catalog/catalogo.py --verifica        controlla public/ così com'è (lo lancia npm run deploy)
I passi girano come sempre, ma con CELESTIALE_PUBLIC sulla cartella di prova (catalog/prova/): un giro
interrotto o andato male non tocca public/. Se un controllo fallisce la prova resta lì da guardare.
Controlli: ogni canale dell'indice ha il suo file, con conti e ore giusti; chiavi uniche, durate positive,
sorgente e indirizzo presenti; i consigliati puntano a video in onda. Rispetto a public/: nessun canale
perde più del 2% (--calo) di video, descrizioni o schede, e nessun canale sparisce.
Uscita: 0 copiato (o --verifica pulita) · 1 un controllo fallito · 2 un passo fallito."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
PUBLIC = HERE.parent / "public"
PROVA = HERE / "prova"
PASSI = ["build", "check", "enrich", "recommend"]
SRC = {"youtube", "vimeo", "file"}


def load(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


def items(d) -> list[dict]:
    return d["items"] if isinstance(d, dict) else d


def conta(root: Path) -> dict[str, dict[str, int]]:
    """Per ogni canale dell'indice: video, descrizioni, schede."""
    out = {}
    for c in load(root / "channels" / "index.json"):
        fp = root / "channels" / f"{c['id']}.json"
        it = items(load(fp)) if fp.exists() else []
        out[c["id"]] = {"video": len(it), "desc": sum(1 for x in it if x.get("desc")),
                        "schede": sum(1 for x in it if x.get("scheda"))}
    return out


def verifica(root: Path) -> list[str]:
    """Gli invarianti di un catalogo, senza confronti: la lista dei problemi, vuota se è sano."""
    problemi = []
    index = load(root / "channels" / "index.json")
    in_onda: set[str] = set()
    for c in index:
        fp = root / "channels" / f"{c['id']}.json"
        if not fp.exists():
            problemi.append(f"{c['id']}: nell'indice ma senza file")
            continue
        it = items(load(fp))
        keys = [x.get("key") for x in it]
        if len(set(keys)) != len(keys):
            problemi.append(f"{c['id']}: {len(keys) - len(set(keys))} chiavi doppie")
        if c.get("count") != len(it):
            problemi.append(f"{c['id']}: l'indice dice {c.get('count')} video, il file ne ha {len(it)}")
        ore = round(sum(x.get("durS") or 0 for x in it) / 3600, 1)
        if abs((c.get("hours") or 0) - ore) > 0.2:
            problemi.append(f"{c['id']}: l'indice dice {c.get('hours')} ore, il file {ore}")
        rotti = [x.get("key") for x in it if not (x.get("durS") or 0) > 0 or x.get("src") not in SRC or not x.get("ref")]
        if rotti:
            problemi.append(f"{c['id']}: {len(rotti)} voci senza durata, sorgente o indirizzo (es. {rotti[0]})")
        if not it:
            problemi.append(f"{c['id']}: canale vuoto")
        in_onda.update(k for k in keys if k)
    for fp in sorted((root / "related").glob("*.json")):
        rel = load(fp)
        fuori = {k for k in rel if k not in in_onda} | {r[0] for lst in rel.values() for r in lst if r[0] not in in_onda}
        if fuori:
            problemi.append(f"consigliati {fp.stem}: {len(fuori)} chiavi che non sono in onda (es. {sorted(fuori)[0]})")
    return problemi


def confronta(prima: dict, dopo: dict, calo: float) -> list[str]:
    """Cosa peggiora passando da public/ alla prova."""
    problemi = [f"{cid}: il canale sparisce dall'indice" for cid in prima if cid not in dopo]
    for cid, p in prima.items():
        d = dopo.get(cid)
        if not d:
            continue
        for campo in ("video", "desc", "schede"):
            if p[campo] and d[campo] < p[campo] * (1 - calo):
                problemi.append(f"{cid}: {campo} da {p[campo]} a {d[campo]}")
    return problemi


def main(args: list[str]) -> int:
    if "--verifica" in args:
        problemi = verifica(PUBLIC)
        for p in problemi:
            print("PROBLEMA", p)
        print("catalogo sano" if not problemi else f"{len(problemi)} problemi")
        return 1 if problemi else 0

    passi, calo, canali = PASSI, 0.02, []
    it = iter(args)
    for a in it:
        if a == "--passi":
            passi = next(it).split(",")
        elif a == "--calo":
            calo = float(next(it))
        else:
            canali.append(a)
    if set(passi) - set(PASSI):
        print(f"passi sconosciuti: {sorted(set(passi) - set(PASSI))}", file=sys.stderr)
        return 2

    shutil.rmtree(PROVA, ignore_errors=True)
    for sub in ("channels", "related"):
        shutil.copytree(PUBLIC / sub, PROVA / sub)
    env = {**os.environ, "CELESTIALE_PUBLIC": str(PROVA)}
    for passo in passi:
        argv = [sys.executable, str(HERE / f"{passo}.py")]
        if passo == "check":
            argv.append("--prune")
        if passo in ("build", "check", "enrich"):
            argv += canali
        print(f"== {passo}", flush=True)
        rc = subprocess.run(argv, env=env).returncode
        if rc:
            print(f"{passo} è uscito con {rc}: public/ non cambia, la prova resta in {PROVA}", file=sys.stderr)
            return 2

    problemi = verifica(PROVA) + confronta(conta(PUBLIC), conta(PROVA), calo)
    if problemi:
        for p in problemi:
            print("PROBLEMA", p)
        print(f"public/ non cambia: la prova resta in {PROVA}")
        return 1
    copiati = 0
    for sub in ("channels", "related"):
        for fp in sorted((PROVA / sub).glob("*.json")):
            dst = PUBLIC / sub / fp.name
            if not dst.exists() or dst.read_bytes() != fp.read_bytes():
                tmp = dst.with_name(dst.name + ".tmp")
                shutil.copyfile(fp, tmp)
                os.replace(tmp, dst)
                copiati += 1
    shutil.rmtree(PROVA, ignore_errors=True)
    print(f"catalogo copiato in public/: {copiati} file cambiati")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
