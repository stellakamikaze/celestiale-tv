"""Genera public/channels/*.json dalle sorgenti. Uso: python3 catalog/build.py [id_canale ...]"""

from __future__ import annotations

import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import research_channels as R
import sources as S

HERE = Path(__file__).parent
OUT = S.PUBLIC / "channels"
EPOCH_MS = int(datetime(2026, 10, 1, tzinfo=timezone.utc).timestamp() * 1000)
MAX_ITEMS = 1500
MIN_CYCLE_H = 24

# Convegni e lezioni registrati: materiale prezioso ma non da palinsesto.
TALKS = re.compile(r"^(SpazioCinema|Media Mutation)|convegno|seminario|lezione|presentazione", re.I)
JUNK = re.compile(r"trailer|teaser|intervista|interview|backstage|promo|#shorts|anteprima|spot tv", re.I)
# Per le fonti delle ricerche le interviste sono materiale prezioso (Biagi con Pasolini, Bene a Mixer).
PROMO = re.compile(r"\btrailer\b|\bteaser\b|#shorts|\bpromo\b", re.I)


def keep(items, min_s=30, max_s=3 * 3600, year_max=None, year_min=None, need_year=False, junk=JUNK):
    out = []
    for it in items:
        if not it or junk.search(it["title"]) or not (min_s <= it["durS"] <= max_s):
            continue
        y = it.get("year")
        if need_year and not y:
            continue
        if y and ((year_max and y > year_max) or (year_min and y < year_min)):
            continue
        out.append(it)
    return out


def luce():
    return [S.yt_item(e, "Archivio Luce") for e in S.yt_dump("https://www.youtube.com/@istitutoluce/videos", "yt-istitutoluce.json")]


CHANNELS = {
    "cinegiornale": ("Cinegiornale", lambda: keep(luce(), min_s=20, year_min=1930, year_max=1969)),
    "lavoro": ("Italia al lavoro", lambda: keep(
        [S.yt_item(e, "Archivio Nazionale Cinema d'Impresa") for e in
         S.yt_dump("https://www.youtube.com/@cinemaimpresatv/videos", "yt-cinemaimpresatv.json")], min_s=60)
        + keep(R.channel(R.LAVORO_EXTRA), min_s=60, junk=PROMO)),
    "carosello": ("Carosello", lambda: keep(
        [S.yt_item(e, "Archivio Nazionale Cinema d'Impresa") for e in
         S.yt_dump("https://www.youtube.com/playlist?list=PL15B-32H5GlJYbxwwib7mFeXkZjUQC1ez", "yt-carosello.json")],
        min_s=20)),
    "controstoria": ("Controstoria", lambda: keep(
        [S.yt_item(e, "AAMOD") for e in S.yt_dump("https://www.youtube.com/@AAMODAAMOD/videos", "yt-AAMODAAMOD.json")],
        min_s=60, max_s=4 * 3600)),
    "avanguardia": ("Avanguardia", lambda: keep(
        S.ubuweb() + [it for it in S.ia_collection("artiunibo-collection", "DAR Università di Bologna (Internet Archive)")
                      if not TALKS.search(it["title"])],
        min_s=60, max_s=4 * 3600) + keep(R.channel(R.AVANGUARDIA_EXTRA), min_s=60, max_s=5 * 3600, junk=PROMO)),
    "muto": ("Muto", lambda: keep(
        S.commons_tree("Silent_films_of_Italy") + keep(luce(), year_max=1929, need_year=True),
        min_s=20, max_s=4 * 3600)),
    # Canali dalle ricerche del 15-16/10/2026: fonti in catalog/research/, misure in catalog/candidati.json.
    "teatro": ("Teatro", lambda: keep(R.channel(R.TEATRO), min_s=60, max_s=6 * 3600, junk=PROMO)),
    "movimenti": ("Movimenti", lambda: keep(R.channel(R.MOVIMENTI), min_s=45, max_s=5 * 3600, year_max=2010, junk=PROMO)
                  + keep(S.ia_collection("archivio68", "Archivio 68 (Internet Archive)"), min_s=60, max_s=4 * 3600)),
    # I canali di band e archivisti caricano anche concerti recenti: il canale si ferma al 2005.
    "posse-punk": ("Posse e punk", lambda: keep(R.channel(R.POSSE_PUNK), min_s=60, max_s=4 * 3600, year_max=2005, junk=PROMO)),
    "tv-registrata": ("TV registrata", lambda: keep(R.channel(R.TV_REGISTRATA), min_s=30, max_s=4 * 3600, junk=PROMO)),
    "cultura": ("Cultura Rai", lambda: keep(R.channel(R.CULTURA), min_s=60, max_s=5 * 3600, junk=PROMO)),
    "sceneggiati": ("Sceneggiati", lambda: keep(R.channel(R.SCENEGGIATI), min_s=600, max_s=4 * 3600, junk=PROMO)),
    "blob": ("Blob", lambda: keep(R.channel(R.BLOB), min_s=60, max_s=2 * 3600, junk=PROMO)),
    "controcultura": ("Controcultura", lambda: keep(R.channel(R.CONTROCULTURA), min_s=60, max_s=4 * 3600, junk=PROMO)),
    # Dalla ricerca del 17/10/2026 (catalog/research/ottobre-*.json).
    "elettronica": ("Elettronica", lambda: keep(R.channel(R.ELETTRONICA), min_s=60, max_s=4 * 3600, junk=PROMO)),
    "notte": ("Notte", lambda: keep(R.channel(R.NOTTE), min_s=60, max_s=6 * 3600, junk=PROMO)),
    "hip-hop": ("Hip hop", lambda: keep(R.channel(R.HIP_HOP), min_s=60, max_s=4 * 3600, year_max=2005, junk=PROMO)),
    "canto-sociale": ("Canto sociale", lambda: keep(R.channel(R.CANTO_SOCIALE), min_s=60, max_s=4 * 3600, junk=PROMO)),
}

# Fuori onda: archivi istituzionali o materiale che chi ha i
# diritti già conserva. Le definizioni restano qui: per riaccendere un canale lo si toglie da questo insieme.
OFF_AIR = {"cinegiornale", "lavoro", "carosello", "controstoria", "muto", "cultura", "sceneggiati", "blob"}
# L'ordine è quello delle pagine: il primo canale è il 101, ed è quello su cui porta VAI IN ONDA.
# Controcultura in testa.
FIRST = ["controcultura"]
ON_AIR = FIRST + [cid for cid in CHANNELS if cid not in OFF_AIR and cid not in FIRST]

# Video tolti a mano dal palinsesto, col motivo. Restano fuori anche quando la fonte si riscarica.
EXCLUDED = {
    "yt:wmUSTPUAClc": "avviso di una diretta di Archivio CB, non materiale d'archivio",
    # Controcultura, revisione dei dati delle schede (17/10/2026)
    "ia:1mai2012-Berlin_414/1mai.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:ballare.-rap-della-carbonifera/Ballare.Rap della carbonifera.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:BruttiSporchiECattivi34_734/34_brutti_sporchi_e_cattivi.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:CommemorazioneVittorioArrigoni_110/15mag11_commemorazione_vik_web.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:Psiche-AnimeConfuse/ho_visto_regia.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:LaNuovaUmanit/ngv_bo_it_20050701_la_nuova_umanit__512kb.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:OnTheMoveLaRabbia/la_rabbia_ac.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:QuelliCheIlParty_311/quellicheilparty_512kb.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:QuelliCheIlParty_56/quellicheilparty_512kb.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:ne-eroi-ne-codardi_202105/NeEroiNeCodardi.ia.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:orfeos-birth/01-ORFEO's BIRTH.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:CandidatvPuntata3/candida_3_512kb.mp4": "doppione dello stesso file caricato due volte (17/10/2026)",
    "ia:boblog26102019/BobLog_TC_26-10-2019.mp4": "seconda versione (TC) dello stesso concerto (17/10/2026)",
    "ia:merkelmarket23/MerkelMarket_TC_23-11-2019.mp4": "seconda versione (TC) dello stesso concerto (17/10/2026)",
    "ia:tojezivot/ToJeZivot_TC_23-11-2019.mp4": "seconda versione (TC) dello stesso concerto (17/10/2026)",
    "ia:ParoNacional/paro_nacional_eng_512kb.mp4": "stesso video in un'altra lingua: resta la versione italiana o originale (17/10/2026)",
    "ia:ParoNacional/paro_nacional_esp_512kb.mp4": "stesso video in un'altra lingua: resta la versione italiana o originale (17/10/2026)",
    "ia:PorLaDefensaDeLaEducacionPublica/universidad_eng_512kb.mp4": "stesso video in un'altra lingua: resta la versione italiana o originale (17/10/2026)",
    "ia:PorLaDefensaDeLaEducacionPublica/universidad_esp_512kb.mp4": "stesso video in un'altra lingua: resta la versione italiana o originale (17/10/2026)",
    "ia:PatioBonito-English_espanol/patio_bonito_english_512kb.mp4": "stesso video in un'altra lingua: resta la versione italiana o originale (17/10/2026)",
    "yt:yu-ldtrmMzg": "tutorial su Google Form per la didattica a distanza: fuori tema (17/10/2026)",
    "ia:sdfsdfasdfasdfasdfasdfasdfasdfasfgsdfhdf/ho_visto_.mp4": "titolo e descrizione illeggibili, nessun dato da accreditare (17/10/2026)",
    "ia:lalineainmovimento/02_Ode To Joy   Muppet Music Video   The Muppets.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:lalineainmovimento/03_Muppet Show - Mahna Mahna...m HD 720p bacco... Original!.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:lalineainmovimento/04_Bohemian Rhapsody   Muppet Music Video   The Muppets.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:lalineainmovimento/05_Line Rider - Bohemian Rhapsody   SYNCED   LR Vanilla.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:lalineainmovimento/06_Line Riders - Beethoven's 5th.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:lalineainmovimento/10_What's Opera Doc Animation Principles.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:lalineainmovimento/11_In The Jungle - Hippo and Dog.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:untuffonelpassato-cartonianimatidunavolta/Braccio di ferro - A gonfie vele.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:untuffonelpassato-cartonianimatidunavolta/Braccio di ferro - Il tesoro di dracula.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:untuffonelpassato-cartonianimatidunavolta/Braccio di ferro - Sonnambulo.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:untuffonelpassato-cartonianimatidunavolta/Frankestein JR e gli Impossibili (1966).mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:untuffonelpassato-cartonianimatidunavolta/La Pantera Rosa - Incordio Rosa....mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:untuffonelpassato-cartonianimatidunavolta/Looney Tunes - Momenti di caccia.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
    "ia:untuffonelpassato-cartonianimatidunavolta/Mototopo & Autogatto - Le mie nove vite.mp4": "cartone o clip commerciale straniero proiettato al Cox18: non è media italiano a rischio (17/10/2026)",
}

# Anni sbagliati nei metadati della fonte (spesso l'anno di caricamento o del tema): vale la data della
# descrizione originale. None toglie un anno che non regge (17/10/2026).
YEAR_FIX = {
    "ia:ScioperoFameRom/sciopero fame rom.mp4": 2006,
    "ia:Xm24Varie14.09.2006/xm24 varie 14.09.2006.mp4": 2006,
    "ia:bombe-sangue-capitale/BombeSangueCapitale.mp4": 2006,
    "ia:palestina-danmark-samme-kamp/Palestina_Danmark_Samme_Kamp.ia.mp4": 1972,
    "ia:scenes-from-under-occupation-in-gaza-mustafa-abu-ali/Scenes From Under Occupation In Gaza_Mustafa Abu Ali.ia.mp4": 1973,
    "ia:video-1-la-percussione...il-tocco-dell-anima/VIDEO1-La percussione...il tocco dell anima.mp4": 1998,
    "yt:Ilwzp-_296M": 2011,
    "ia:Controinformazone/Controinformazone__12-11-2018.mp4": 2005,
    "yt:Hnhj64KUPPQ": None,
}
# I file di UbuWeb non vanno in onda finché non sono copiati su archive.org,
# perché ogni spettatore ne consumerebbe la banda donata.
NOT_ON_AIR_HOSTS = ("ubu.com",)


def _load(name: str) -> dict:
    fp = HERE / name
    return json.loads(fp.read_text(encoding="utf-8")) if fp.exists() else {}


# Copie su archive.org e video trovati morti da check.py --prune.
COPIES = _load("copie.json")
DEAD = _load("morti.json")


def fixed_year(item: dict) -> dict:
    return {**item, "year": YEAR_FIX[item["key"]]} if item["key"] in YEAR_FIX else item


def with_copy(item: dict) -> dict:
    """Aggiunge la copia su archive.org, se c'è: il player la trasmette quando l'originale non si vede più.
    Per UbuWeb la copia è la sorgente fin da subito: la pagina originale resta come credito."""
    copy = COPIES.get(item["key"])
    if not copy:
        return item
    if any(h in item["ref"] for h in NOT_ON_AIR_HOSTS):
        return {**item, "ref": copy["ref"], "mirror": copy}
    return {**item, "mirror": copy}


def on_air(item: dict) -> bool:
    if item["key"] in EXCLUDED:
        return False
    # UbuWeb e i video morti tornano in onda quando hanno una copia: si trasmette quella.
    if item.get("mirror"):
        return True
    return item["key"] not in DEAD and not any(h in item["ref"] for h in NOT_ON_AIR_HOSTS)


def stable_pick(items, n):
    uniq = {it["key"]: it for it in items}
    ranked = sorted(uniq.values(), key=lambda it: hashlib.sha1(it["key"].encode()).hexdigest())
    return sorted(ranked[:n], key=lambda it: it["key"])


def main(only: list[str]):
    OUT.mkdir(parents=True, exist_ok=True)
    index_path = OUT / "index.json"
    index = {c["id"]: c for c in json.loads(index_path.read_text(encoding="utf-8"))} if index_path.exists() else {}
    for cid in ON_AIR:
        name, fn = CHANNELS[cid]
        if only and cid not in only:
            continue
        items = stable_pick([c for it in fn() if it and on_air(c := with_copy(fixed_year(it)))], MAX_ITEMS)
        items = [{k: v for k, v in it.items() if v is not None} for it in items]
        hours = sum(it["durS"] for it in items) / 3600
        S.atomic(OUT / f"{cid}.json").write_text(json.dumps(
            {"id": cid, "name": name, "epochMs": EPOCH_MS, "items": items}, ensure_ascii=False), encoding="utf-8")
        index[cid] = {"id": cid, "name": name, "count": len(items), "hours": round(hours, 1)}
        flag = "" if hours >= MIN_CYCLE_H else f"  ← CORTO (< {MIN_CYCLE_H} h)"
        print(f"{cid:14} {len(items):5} video {hours:7.1f} h{flag}")
    # Un canale spento o tolto esce dall'indice e dalla cartella pubblica, invece di restare orfano.
    for fp in OUT.glob("*.json"):
        if fp.stem not in ON_AIR and fp.name != "index.json":
            fp.unlink()
    S.atomic(index_path).write_text(json.dumps([index[cid] for cid in ON_AIR if cid in index], ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1:])
