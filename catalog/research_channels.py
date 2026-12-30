"""Canali costruiti dalle fonti trovate dalle ricerche del 15-16/10/2026 (catalog/research/*.json).
Ogni canale elenca le etichette delle fonti. Una fonte grande non può superare MAX_PER_SOURCE
video nello stesso canale, così un archivista da 2.000 video non copre tutto il resto."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

import sources as S

RESEARCH = Path(__file__).parent / "research"
MAX_PER_SOURCE = 250


def sources() -> dict[str, dict]:
    out = {}
    for fp in sorted(RESEARCH.glob("*.json")):
        for src in json.loads(fp.read_text(encoding="utf-8")):
            out[src["label"]] = src
    return out


def _slug(ref: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]", "", ref)[:60]


def _credit(label: str) -> str:
    # «IA: Carmelo Bene (lorenzo.borzelli e altri)» → «Carmelo Bene (lorenzo.borzelli e altri), Internet Archive»
    if label.startswith("IA: "):
        return f"{label[4:]} · Internet Archive"
    return label


def items_from(src: dict) -> list[dict]:
    kind, ref, credit = src["kind"], src["ref"], _credit(src["label"])
    if "INDIRIZZO-TOLTO" in str(ref):
        # Nel repo pubblico manca l'indirizzo di chi ha caricato: la fonte si salta (README, "Cosa non c'è").
        print(f"    {src['label'][:60]:60} saltata: indirizzo tolto")
        return []
    if kind == "yt-channel":
        entries = S.yt_dump(f"https://www.youtube.com/{ref}/videos", f"yt-{_slug(ref)}.json")
        return [S.yt_item(e, credit) for e in entries]
    if kind == "yt-playlist":
        entries = S.yt_dump(f"https://www.youtube.com/playlist?list={ref}", f"yt-{_slug(ref)}.json")
        return [S.yt_item(e, credit) for e in entries]
    if kind == "yt-videos":
        name = hashlib.sha1("".join(ref).encode()).hexdigest()[:12]
        return [S.yt_item(v, credit) for v in S.yt_videos(ref, f"yt-v-{name}.json")]
    if kind == "ia":
        return S.ia_items(ref, credit)
    if kind == "ia-query":
        return S.ia_search(ref, credit, limit=600)
    if kind == "vimeo-user":
        return S.vimeo_user(ref, credit)
    return []


def channel(labels: list[str]) -> list[dict]:
    srcs = sources()
    missing = [l for l in labels if l not in srcs]
    if missing:
        raise KeyError(f"fonti sconosciute: {missing}")
    out = []
    for label in labels:
        items = [it for it in items_from(srcs[label]) if it]
        # «must» e «not»: regex sul titolo, per le fonti che mescolano il tema con altro materiale.
        if srcs[label].get("must"):
            must = re.compile(srcs[label]["must"], re.I)
            items = [it for it in items if must.search(it["title"])]
        if srcs[label].get("not"):
            drop = re.compile(srcs[label]["not"], re.I)
            items = [it for it in items if not drop.search(it["title"])]
        if len(items) > MAX_PER_SOURCE:
            items = sorted(items, key=lambda it: hashlib.sha1(it["key"].encode()).hexdigest())[:MAX_PER_SOURCE]
        print(f"    {label[:60]:60} {len(items):5}")
        out += items
    return out


TEATRO = [
    "Carmelo Bene. Tracce", "Archivio CB (Carmelo Bene in TV)", "Carmelo Bene, caricamenti singoli",
    "Carmelo Bene, playlist KitschFilm", "IA: Carmelo Bene (lorenzo.borzelli e altri)",
    "Giuliano Scabia", "Leo de Berardinis, terzi", "kinema (Quartucci, videoarte Rai)", "Quartucci, terzi",
    "Magazzini Criminali / Falso Movimento", "Societas Raffaello Sanzio, Tragedia Endogonidia",
    "Living Theatre in Italia", "Strehler e Dario Fo, integrali", "Dario Fo, playlist Riccardo Mini",
    "IA: Dario Fo e Franca Rame, tutto il teatro",
]
MOVIMENTI = [
    "NGV New Global Vision (archivio video dei movimenti)", "Hackmeeting", "G8 Genova 2001 (Radio GAP, Supervideo)",
    "Archivio Primo Moroni", "Radical Archives", "IA: '77, Movimento Studentesco, Pazienza, Decoder, femminismo",
    "kuliscioff ('77, radio libere, Bologna)", "gommatv (ShaKe Edizioni)", "Videoteppisti Krew (Leoncavallo 1989-94)",
    "Fluid Video Crew (Roma 1995-2008)", "BOLOGNA90 (Livello 57, Street Rave Parade)", "Andrea Pazienza",
    "Pazienza, interviste di terzi", "indynessuno (Indymedia G8)", "DocumentaFilm, Genova G8 2001",
    "Mario Mieli e FUORI!, terzi", "Graffiti Italia (playlist)", "Mutoid Waste Co. Santarcangelo", "Teknival e rave",
    "Rave New World", "Telestreet (OrfeoTV, insu^tv)", "'77 playlist karloff68", "'77 playlist Navigantiattivi",
    "Femminismo: Processo per stupro, Collettivo femminista cinema", "Decoder cyberpunk videozine",
    "Fondazione ISEC (memoria del lavoro)",
    # Ricerca del 16/10/2026 sulle piste di «Prima quelli italiani» (catalog/research/controcultura.json).
    "Movimento studentesco 1990: la Pantera", "Solo Limoni, G8 2001 (Giacomo Verde e Lello Voce)",
]
POSSE_PUNK = [
    "Lou X a Telenorba, Videomusic e live", "Hip Hop Italian Museum", "Posse: Isola Posse, Onda Rossa, 99 Posse, Assalti Frontali",
    "99 Posse, tour Incredibile Opposizione 1994", "Kina - Blu Bus - Circus", "LE DINAMICHE (CCCP live, Faust'O, Ciampi)",
    "CCCP a DOC, terzi", "Hardcore anni '80: Negazione, Wretched, Raw Power, F.O.A.D.", "pinkopallinopinko (Litfiba live 1983-90)",
    "Litfiba Video Archive", "Firenze new wave, Diaframma", "Skiantos in TV", "Skiantos, singoli", "Parco Lambro e Re Nudo",
    "Rave: Ombrellaro, Teknival 1996, playlist", "IA: collezione Mincuzzi Nicoletti (Telenorba 1987, Eido Lab Bari)",
    "IA: Italian Extreme Underground (video veri)", "IA: NGV punk e centri sociali (Virus 1982, Slittamento di banda, Leoncavallo 1994)",
    # Ricerca del 16/10/2026 (catalog/research/controcultura.json e tv-hacker.json).
    "Leleprox (Onda Rossa Posse 1990, Punx 1984, Militant Rap 1994)",
    "Documentari hip hop italiano, playlist (Militant Rap 1994, Danno e Ice One 1997, Semiautomatico 1999)",
    "Sangue Misto 1994: Match Music «Rappresenta» e live al lago Ampollino", "Posse e rap anni '90 in TV (Metropolis)",
    "Bolo Bellheimer Zero, documentari (Leoncavallo 1989, Laida Bologna)", "PunK@BOChannel (punkumentario su Bologna)",
    "Isola nel Kantiere Bologna 1990-92", "Punk live in spazi occupati (El Paso Torino 1988-96, Indigesti 1987)",
    "Torino Hardcore (doc. Spinelli) e demo punk sardi anni '90", "Re Nudo Pop Festival, Zerbo 1972 e 1973",
]
TV_REGISTRATA = [
    "Marco Soverini (archivio VHS 1984-94)", "Archivisti VHS: mDeplo (spot e blocchi)", "Archivisti VHS: TVAVapore",
    "Archivisti VHS: sequenze TV locali (Telenorba, Antenna 3, TMC, Videomusic)", "Mister Fantasy (dixielandfantasy)",
    "Video Music 80", "DOC Rai 1987-89 (Ettore Frangipane)", "Night Express (Italia 1)",
    "IA: Segnali di Fumo, Forte Prenestino, TMC, Videomusic, Antenna 3, MTV Rete A",
    # Ricerca del 16/10/2026 (catalog/research/tv-hacker.json e controcultura.json).
    "Segnali di Fumo (Videomusic 1994-96), band italiane",
    "Segnali di Fumo, playlist VIDEOMUSICfansite (Rats, Kè, Niù Tennici, Politburo, Mumble Rumble)",
    "Acoustica (Videomusic 1994), C.S.I. unplugged, terzi",
    "Videomusic: interviste e storia (VJ Griffiths e Hutton, Diaframma, Videomusic Story)",
    "IA: Clara & The Black Cars da Videomusic (1990)",
    "Padova Stories (cassette di TG locali anni '80-'90)", "MILANO VINTAGE TV (Punx Milano 1984, Milano d'archivio)",
]
CULTURA = [
    "RSI Archivi (playlist ufficiale)", "Rai Teche, molto più di quanto ricordi", "RaiCultura",
    "Indimenticabile TV (Rai 1954-, prosa, inchieste)",
    "Archivio Filmico (Viaggio nel Sud, Comizi d'amore)", "logos e pathos (Philosophia, Rai Educational)",
    "Playlist PHILOSOPHIA", "BiennaleChannel (ASAC)", "IA: serie RaiPlay-* (axeldt, Rai Storia e Cultura)",
    "IA: La notte della Repubblica (Zavoli)",
    "IA: Ronconi, Mixer Faccia a faccia, Pivano, Pasolini, Primo Levi, Quark, Antonioni, La linea",
    "Superottimisti",
]
SCENEGGIATI = [
    "Sceneggiati Rai, playlist Marco Bin", "Sceneggiati di letteratura, Lucietta Sciarrino",
    "Sceneggiati, vittorio la spina", "PAMF e il Tubo Catodico",
]
BLOB = ["IA: Blob (Rai 3)"]
AVANGUARDIA_EXTRA = [
    "Associazione Grifi", "Videoteppisti, playlist Grifi", "IA: Grifi, Dinni e la normalina", "Paolo Gioli, terzi",
    "Totiusquotius (Bacigalupo)", "Bacigalupo, terzi", "Fondazione Baruchello", "Schegge di utopia (Brunatto, Rai)",
    "Ugo La Pietra", "Studio Azzurro", "Superstudio e Sottsass, terzi", "Archivio Voce dei Poeti",
    "Museo Uomo-Ambiente (Vicinelli, Spatola, Costa)", "Poesia: Lora-Totino, Spatola, Sanguineti, Vicinelli, Pignotti",
    "Area e Stratos in TV", "Cramps 50 anni", "Schifano e Mauri, terzi", "Pistoletto, Il tempo di Pistoletto",
    "IA: underground e Battiato", "IA: poesia visiva, Balestrini, Pietro Grossi, Chiari",
    # Da Cultura Rai, che non va in onda.
    "Out of Sync (Fuori Orario, Ghezzi)", "Archivio Home Movies (YouTube)",
    # Ricerca del 16/10/2026: videoarte e computer art (catalog/research/controcultura.json e tv-hacker.json).
    "Giacomo Verde, canale personale (videoarte, tecnoteatro)", "I_PAD Archivio Giacomo Verde (VHS, Hi8, Betacam restaurati)",
    "Giovanotti Mondani Meccanici (computer art Firenze 1984-93)", "GMM, caricamenti di Antonio Glessi",
    "Correnti Magnetiche (Canali e Sinigaglia, dal 1985)", "IA: Psicofredy, Afasia (1995, Luther Blissett)",
    "IA: Mariano Equizzi, cyberpunk siciliano 1992-2002 (Syrena, Agentz, Ballardiana)",
    # Su Vimeo, col player dedicato (dal 16/10/2026): Fluxus, poesia sonora e visiva, videoarte.
    "Fondazione Bonotto (Vimeo)", "Careof (Vimeo)",
]
# Canale proposto il 16/10/2026 dalle piste di «Prima quelli italiani»: cultura hacker e cyberpunk,
# telestreet e mediattivismo, centri sociali.
CONTROCULTURA = [
    "Candida TV, puntate (telestreet Roma)", "Teleimmagini e RobaVideo (telestreet XM24 Bologna)",
    "InsuTV Napoli (Una montagna di balle, Wasting Naples)", "OrfeoTV, la nascita (Bologna 2002) e Transmediale 2004",
    "Telestreet, documentari di Tim Parish (2004-2005, con Bifo)", "Telestreet su YouTube (Spegnila TV, Teleimmagini, InsuTV)",
    "ironriot (mediattivismo bolognese: XM24, TPO, Grifi, Sexyshock)",
    "Tommaso Tozzi (Hacker Art BBS 1990, Strano Network)", "Hacker Art BBS e Tozzi, video singoli (Ex Emerson 1993, BBS 1990)",
    "Freaknet Medialab Catania (Antenna Sicilia 2001, VJKar 2005)", "Torazine, video (2000 circa)",
    "IA: Decoder Cyberpunk Videozine 2 (1994)",
    "Cox18 / Calusca (Primo Moroni, Mutoid 1991, T.A.Z. 1997, concerti)", "Damage Control Video / Medialab Forte Prenestino",
    "Forte Prenestino, video singoli (Jello Biafra 2010, IoStoQueer 2008)",
    "Echaurren su Telemarket 2004 e Lavorare con lentezza (Radio Alice)",
    "Marco Philopat (L'edicola che non c'è)", "Agenzia X, booktrailer con girato d'epoca",
]
LAVORO_EXTRA = ["Archivio Storico Olivetti", "Fondazione Pirelli (playlist Cinema d'Impresa)"]


def from_research(canale: str) -> list[str]:
    """Le fonti che dichiarano il canale nel campo «canale» (ricerca del 17/10/2026, research/ottobre-*.json)."""
    return [label for label, src in sources().items() if src.get("canale") == canale]


# Ricerca del 17/10/2026: le fonti nuove dichiarano il canale da sole.
TEATRO += from_research("teatro")
MOVIMENTI += from_research("movimenti")
POSSE_PUNK += from_research("posse-punk")
TV_REGISTRATA += from_research("tv-registrata")
AVANGUARDIA_EXTRA += from_research("avanguardia")
CONTROCULTURA += from_research("controcultura")
# Canali nuovi della ricerca del 17/10/2026.
ELETTRONICA = from_research("nuovo:elettronica")
NOTTE = from_research("nuovo:notte")
HIP_HOP = from_research("nuovo:hip-hop")
CANTO_SOCIALE = from_research("nuovo:canto-sociale")
