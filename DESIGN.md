---
name: Celestiale
description: Una TV d'archivio italiana sempre accesa, impaginata come un Televideo a pagine numerate.
colors:
  black: "#000000"
  white: "#ffffff"
  yellow: "#ffff00"
  cyan: "#00ffff"
  green: "#00ff00"
  magenta: "#ff00ff"
  red: "#ff0000"
  blue: "#0000ff"
typography:
  display:
    fontFamily: "Bedstead, monospace"
    fontSize: "var(--ch)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "normal"
  body:
    fontFamily: "Bedstead, monospace"
    fontSize: "var(--ch)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "normal"
    fontFeature: "tnum"
rounded:
  none: "0px"
spacing:
  cell-w-narrow: "15px"
  cell-h-narrow: "25px"
  cell-w-folded: "18px"
  cell-h-folded: "30px"
components:
  header-line:
    backgroundColor: "{colors.black}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "var(--ch)"
  channel-bar:
    typography: "{typography.display}"
    rounded: "{rounded.none}"
    height: "calc(var(--ch) * 2)"
  scheda-title:
    textColor: "{colors.white}"
    typography: "{typography.display}"
    height: "calc(var(--ch) * 2)"
  guide-row-now:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
  label-generated:
    textColor: "{colors.green}"
    typography: "{typography.body}"
  row-hover:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
  row-focus:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.black}"
  fast-key-red:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "var(--ch)"
    padding: "0 0 0 var(--cw)"
  fast-key-green:
    backgroundColor: "{colors.green}"
    textColor: "{colors.black}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "var(--ch)"
    padding: "0 0 0 var(--cw)"
  fast-key-yellow:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.black}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "var(--ch)"
    padding: "0 0 0 var(--cw)"
  fast-key-cyan:
    backgroundColor: "{colors.cyan}"
    textColor: "{colors.black}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "var(--ch)"
    padding: "0 0 0 var(--cw)"
  overlay-time:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    height: "var(--ch)"
  overlay-track:
    backgroundColor: "{colors.blue}"
  overlay-fill:
    backgroundColor: "{colors.yellow}"
  overlay-key:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.yellow}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "var(--ch)"
    padding: "0 var(--cw)"
  overlay-key-live-delayed:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "var(--ch)"
    padding: "0 var(--cw)"
  notice-audio:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.black}"
    typography: "{typography.body}"
---

# Design System: Celestiale

## Overview

**Creative North Star: "La pagina di Televideo"**

Celestiale si presenta come un Televideo. Il video in onda è l'immagine dentro la pagina. Il palinsesto, la scheda del video e i comandi stanno nelle righe a colori intorno. Chi apre il sito vede una TV già accesa su un canale, legge cosa va in onda e da dove viene, e cambia pagina come col telecomando: digita un numero, preme un tasto colorato.

Le pagine sono numerate come sul Televideo. 100 è l'indice con la testata CELESTIALE a mosaico. 101-110 sono i canali, con Controcultura in testa. 201-210 sono la scheda di ciò che va in onda su quel canale, 301-310 i consigliati con la prossima messa in onda. 190-195 raccontano il progetto, e la 190 è la home: si entra da lì, col tasto VAI IN ONDA. La 194 mostra dal vivo l'avanzamento del mirror. Una pagina che non sta nella sua regione si divide in sottopagine che ruotano da sole, col contatore «1/2».

Fuori dal Televideo ci sono le pagine statiche di `tools/prerender.mjs`: le 190-195, un foglio per canale e il modulo `/segnala/`. Sono HTML semplice, senza JavaScript, nello stesso mondo: Bedstead, fondo nero, titolo in giallo, etichette in ciano e in maiuscolo, numeri di pagina in verde, link sottolineati.

Il mondo ha regole strette e le rispetta tutte. Fondo nero totale. Otto colori pieni e nessun'altra tinta. Un solo carattere a celle, Bedstead, su una griglia vera: ogni elemento occupa celle intere. Ogni immagine della pagina, fuori dal video, è un mosaico teletext. Densità alta e ordinata, come una pagina di servizio pubblico. La voce è quella di un archivista sobrio: dice chi, dove, quando e da dove arriva il materiale.

Due rifiuti sono confermati nel contratto della direzione. Il player da streaming scuro con la lista dei canali a lato. Il retro-CRT con scanline, curvatura e bagliore di Spelunkr. Celestiale cita il teletext come sistema grafico, non come schermo vecchio.

**Key Characteristics:**
- Pagina a griglia di celle: 25 righe sullo schermo largo, colonna scorrevole sul telefono.
- Pagine numerate a tre cifre, con sottopagine a rotazione quando il testo non ci sta.
- Otto colori pieni su nero, nessun grigio, nessuna sfumatura, nessuna trasparenza.
- Un solo carattere (Bedstead) a un solo peso, alto quanto la cella.
- Enfasi con la doppia altezza, mai con un corpo più grande o col grassetto.
- Immagini solo a mosaico: celle di 2 × 3 blocchi, due colori per cella.
- Ogni canale ha una livrea a tre colori: fondo della barra, testo, fascia a mosaico.
- Movimento a scatti, come in ricezione: niente dissolvenze e niente easing.

## Colors

Gli otto colori del teletext, tutti a saturazione piena, su un nero assoluto. I valori stanno nel frontmatter e come variabili CSS su `:root` (`--black`, `--red`, `--green`, `--yellow`, `--blue`, `--magenta`, `--cyan`, `--white`).

### Primary
- **Bianco pieno** (white): il testo del contenuto. Titoli (anche quello a doppia altezza della scheda), nomi dei canali, autore, archivio di provenienza, paragrafi delle pagine 19x. È anche il fondo dell'hover.
- **Giallo pieno** (yellow): il tempo e le testate. Orologio, orari del palinsesto, anno, ore di materiale per canale, data della prossima messa in onda, scarto della differita. La testata: la parola CELESTIALE, a mosaico e nell'intestazione. Segna la differita: «DIFFERITA» nell'intestazione e nella scheda breve. È il fondo del focus da tastiera, dell'avviso audio, del pieno della barra di avanzamento e del testo selezionato.

### Secondary
- **Ciano pieno** (cyan): le etichette. PALINSESTO, CANALI, VEDI ANCHE, COME SI USA, DESCRIZIONE ORIGINALE, SCHEDA DI CELESTIALE, «Fonte:», «Durata», «In onda da», la data dell'intestazione. È anche la fascia dell'indice e delle pagine 19x.
- **Verde pieno** (green): i numeri di pagina (101-110, 190-195, il canale della prossima messa in onda) e il contatore di ricerca mentre gira. Segna anche il testo generato: l'etichetta «generata sui soli dati della fonte» sotto SCHEDA DI CELESTIALE.
- **Rosso pieno** (red): lo stato della diretta e i guasti. IN ONDA, FUORI ONDA, «Segnale perso». In differita il tasto DIRETTA del player passa al fondo rosso: dice che non si è in diretta.

### Tertiary
- **Magenta pieno** (magenta): solo come fondo di livrea, colore di fascia e colore dei mosaici.
- **Blu pieno** (blue): solo come fondo. La riga del palinsesto in onda adesso, la livrea di Teatro e dell'indice, il fondo del player in sovrimpressione (tempi, tasti, traccia della barra).

### Neutral
- **Nero totale** (black): il fondo di tutta la pagina e dello schermo video, e il vuoto dei mosaici. In modo MIX fa da riquadro dietro le righe di testo.

### Le livree

Ogni canale ha fondo della barra, testo della barra e colore della fascia. La fascia ha sempre un colore diverso dalla barra, così le due righe non si fondono. La forma della fascia è quella del canale sintonizzato, anche sulle pagine 100 e 19x.

| Pagine | Fondo barra | Testo | Fascia |
|---|---|---|---|
| Controcultura (101, 201, 301) | yellow | black | red |
| Avanguardia (102, 202, 302) | magenta | black | cyan |
| Teatro (103, 203, 303) | blue | yellow | cyan |
| Movimenti (104, 204, 304) | red | white | yellow |
| Posse e punk (105, 205, 305) | green | black | magenta |
| TV registrata (106, 206, 306) | cyan | black | yellow |
| Elettronica (107, 207, 307) | magenta | yellow | green |
| Notte (108, 208, 308) | blue | white | magenta |
| Hip hop (109, 209, 309) | yellow | black | magenta |
| Canto sociale (110, 210, 310) | red | yellow | cyan |
| Indice (100) | blue | white | cyan |
| Celestiale (190-195) | yellow | black | cyan |

Controcultura usa la prima livrea di riserva (16/10/2026): il giallo della barra la avvicina alla testata e alle pagine del progetto, la fascia rossa la distingue. Un canale nuovo senza livrea prende a rotazione una delle tre di riserva: yellow/black/red, blue/white/green, magenta/black/green. Sul magenta il testo è nero (17/10/2026): il bianco arriva a 3,1:1 e il giallo a 2,9:1, sotto il 4,5:1 delle righe a un'altezza. La stessa livrea colora la riga del canale corrente nella lista CANALI.

### Named Rules

**La regola degli otto colori.** Esistono solo gli otto colori del frontmatter, sempre pieni. Niente grigi, niente tinte intermedie, niente opacità.

**La regola del blu di fondo.** Il blu si usa solo come fondo, sotto testo bianco o giallo. Blu su nero è illeggibile (2,4:1).

**La regola del colore che dice cosa.** Il colore porta il significato della riga: giallo è tempo, testata e differita, ciano è etichetta, verde è numero di pagina o testo generato, rosso è stato della diretta o guasto, bianco è contenuto.

**La regola della fascia che non è testata.** La fascia sotto la barra non prende mai il colore di un mosaico grande sotto di lei. Per questo la fascia dell'indice è ciano: gialla si fonderebbe con la testata CELESTIALE.

## Typography

**Display Font:** Bedstead (con fallback `monospace`)
**Body Font:** Bedstead (con fallback `monospace`)

Bedstead è il carattere del chip SAA5050 del teletext, ridisegnato da Ben Harris e rilasciato in pubblico dominio (bjh21.me.uk/bedstead). È servito dal sito stesso, in `public/fonts/bedstead.woff2`, con `font-display: block`: la pagina non mostra mai un carattere di ripiego.

Il sistema usa un solo peso, il 400: il bold di Bedstead non è servito.

**Character:** un monospazio a celle, squadrato, con l'avanzamento pari a 0,6 dell'em. Ogni carattere riempie una cella, quindi testo e griglia coincidono.

### Hierarchy
- **Display** (400, alto una cella e scalato a due in verticale, interlinea 1): la doppia altezza. Stessa larghezza di cella del testo, altezza doppia (`transform: scaleY(2)` dall'alto a sinistra). Due usi. La barra della pagina, righe 2-3: nome in maiuscolo a sinistra, numero di pagina a destra. Il titolo della scheda (201-206), in bianco come ogni contenuto, su al massimo due righe doppie: il costruttore lascia vuota la riga sotto ogni riga doppia, e la riga doppia ci si allunga sopra.
- **Body** (400, alto una cella, interlinea 1, cifre tabellari): ogni altra riga. Intestazione, palinsesto, liste, scheda, paragrafi, tasti colorati, player, avvisi.

Le scritte grandi, come la testata CELESTIALE dell'indice, non sono testo: sono mosaici (vedi Shapes).

### Named Rules

**La regola del carattere unico.** Un carattere, un peso (400), un corpo: l'altezza della cella. La gerarchia nasce dal colore, dalla posizione e dalla doppia altezza.

**La regola della doppia altezza.** Per dare peso a una riga la si raddoppia in verticale. Non si ingrandisce il corpo e non si usa il grassetto. Dentro la pagina la riga doppia occupa sempre la riga vuota sotto di lei.

**La regola del maiuscolo di servizio.** Sono in maiuscolo le scritte della pagina: il nome nella barra, CELESTIALE, IN ONDA, DIFFERITA, DIRETTA, MIX, le etichette in ciano, gli avvisi. I titoli e i nomi del materiale restano come li ha scritti chi li ha caricati.

## Layout

La pagina è una griglia CSS di celle uguali (`grid-template-columns: repeat(var(--cols), var(--cw))`, righe `repeat(var(--rows), var(--ch))`). Ogni regione occupa righe e colonne intere. I lati della cella sono pixel interi: con lati frazionari il mosaico lascerebbe righe sottili fra le celle. Il calcolo sta in `gridFor` (`src/lib/teletext.ts`).

**Schermo largo.** Vale se la finestra è più larga che alta e ci stanno almeno 56 colonne. La pagina ha 25 righe, come il teletext. L'altezza della cella è `floor(altezza / 25 / 5) * 5` px, minimo 10 px, e la larghezza è 0,6 dell'altezza. La pagina sta al centro della finestra, in orizzontale e in verticale. Intestazione e barra tengono una cella vuota di margine a sinistra e a destra.

- Riga 1: intestazione. «P104 CELESTIALE» a sinistra, data in ciano e ora in giallo a destra. L'orologio scatta ogni secondo. In differita: «P104 DIFFERITA» a sinistra, a destra lo scarto «-12:34» in giallo e l'ora in bianco, senza data.
- Righe 2-3: barra a doppia altezza, nella livrea.
- Riga 4: fascia a mosaico.
- Da riga 5 a riga 22, pagine del canale (1xx, 2xx, 3xx): video 4:3 a sinistra, alto quanto le righe disponibili, lasciando almeno 20 colonne. Una colonna vuota, poi la colonna della pagina a destra, poi l'ultima colonna di margine. Sulle 1xx la colonna porta palinsesto e canali, sulle 2xx la scheda, sulle 3xx i consigliati. Il player in sovrimpressione occupa le ultime due righe del quadro.
- Da riga 5 a riga 22, pagine di solo testo (100, 190-195): il video è nascosto e l'audio continua, come col Televideo acceso sopra un programma. Il testo prende tutta la larghezza meno una colonna di margine per lato. Un mosaico grande, se c'è, sta in testa con una riga vuota sotto.
- Righe 23-24: scheda breve del video in onda, su tutte le pagine.
- Riga 25: i quattro tasti colorati.

**Pagina ripiegata.** Vale su schermi alti o stretti. La pagina scende in colonna e scorre. Cella di 15 × 25 px sotto i 520 px di larghezza, 18 × 30 px sopra. Almeno 44 righe. Intestazione con la sola ora (o «DIFF», lo scarto e l'ora). I tasti colorati restano incollati al fondo della finestra. Tre disposizioni:

- Pagine del canale: barra, video 4:3 a tutta larghezza col player sulle ultime due righe, fascia sotto il video, scheda breve su quattro righe, una riga vuota, poi la regione della pagina.
- Pagine di solo testo: il video è nascosto. Barra, fascia, scheda breve subito sotto (righe 5-8), una riga vuota, poi il testo.
- Modo MIX: il quadro sale sotto l'intestazione, al posto di barra e fascia. Sotto il quadro una riga vuota e la scheda breve su quattro righe. Il resto resta nero fino ai tasti.

**Colonna del palinsesto (101-110).** In alto PALINSESTO: la voce in onda su fondo blu, poi le prossime. Ogni voce ha l'orario in giallo («10.53», sei celle con lo spazio) e il titolo in bianco su al massimo due righe, con una riga vuota fra le voci. In basso, ancorata al fondo della colonna, la lista CANALI. Il vuoto fra le due parti resta nero.

**Sottopagine.** Le righe di una regione si dividono in blocchi alti quanto la regione (`subpages`). Una sottopagina non comincia con una riga vuota. Ogni 15 secondi la pagina passa alla sottopagina dopo, a scatto, ma non mentre il puntatore o il focus stanno sulla regione. Una voce (le righe fra due righe vuote) non si spezza fra due sottopagine. Il contatore «1/2» sta nella barra, a una riga d'altezza sul fondo della barra, cinque celle prima del bordo destro. È un pulsante: un clic porta alla sottopagina dopo. Sopra di lui, sulla riga alta della barra e nelle stesse celle, il tasto di pausa: "||" ferma la rotazione, "▶" la riprende (WCAG 2.2.2). La rotazione resta ferma anche cambiando pagina, finché chi guarda non la riprende. Contatore e tasto stanno fuori dall'h1 della barra, che contiene solo il titolo. Il titolo della barra si taglia con "…" prima del contatore: il tasto di pausa non gli toglie celle (`barLine`).

**Modo MIX** (tasto MIX del player o X). Il video prende tutta la griglia, sullo schermo largo. Intestazione, scheda breve e tasti restano sopra. Barra, fascia e regione della pagina spariscono. Ogni pezzo di testo ha dietro un riquadro nero grande quanto i suoi caratteri, spazi di riempimento compresi: una riga riempita fino in fondo diventa una fascia nera intera. È il modo «box» dei sottotitoli del teletext.

**Eccezioni nel costruito.** Alcuni elementi oggi non cadono su celle intere. I quattro tasti colorati dividono la riga in quarti uguali, e un quarto può finire a metà cella. Gli avvisi sul video stanno centrati sullo schermo, non sulla griglia. Sullo schermo largo anche il margine sopra la pagina, che la centra in verticale, è in pixel. Sono fatti del costruito, non modelli da copiare.

### Named Rules

**La regola della cella intera.** Nessun elemento occupa mezza cella o un margine in pixel. Spazi, rientri e allineamenti si contano in celle e si fanno con caratteri spazio (`pad`).

**La regola del taglio dichiarato.** Il testo che non ci sta in una riga va a capo per parole o si taglia con «…» (`wrap`, `clip`). Anche una parola più lunga della riga, come una data, si taglia con "…". Non scorre, non si rimpicciolisce e non esce dalla cella.

**La regola della sottopagina.** Una pagina che non ci sta nella sua regione si divide in sottopagine numerate. Non scorre dentro la regione.

## Elevation & Depth

La pagina è piatta. Non ci sono ombre, bagliori, sfocature né livelli tonali. La profondità è solo ordine di sovrapposizione: il video sta sotto (livello 0), le regioni di testo sopra (livello 1). In modo MIX intestazione, scheda breve e tasti salgono a livello 2. Il player in sovrimpressione sta a livello 3 sopra il quadro, e sulla pagina ripiegata anche i tasti stanno a livello 3.

### Named Rules

**La regola della pagina piatta.** Una riga si distingue col colore di fondo pieno, mai con un'ombra o un rilievo.

## Shapes

Tutto è rettangolare e a spigolo vivo (`rounded.none`). Non ci sono bordi né filetti: le regioni si separano col colore di fondo o con righe vuote.

**Il mosaico.** L'unica forma non rettangolare a cella intera è il mosaico a sestanti: ogni cella è divisa in 2 × 3 blocchi. Ogni mosaico si disegna come rettangoli pieni in un solo SVG, con `shape-rendering: crispEdges`: i glifi a sestante affiancati lascerebbero una frangia a ogni bordo di cella. Tre usi:

- **La fascia** (riga 4): una linea d'orizzonte a gradini, propria di ogni canale e calcolata dal suo nome.
- **La testata CELESTIALE** (pagina 100): disegnata nel codice (`masthead`). Lettere a blocchi 5 × 7 in giallo, due blocchi per punto quando la pagina ha almeno 64 colonne. Sotto le 32 colonne la parola va su due righe, CELES e TIALE. Stelle sparse di un blocco in bianco, giallo e ciano, fuori dal riquadro delle lettere con un margine.
- **Il cielo** (pagina 190): un'illustrazione generata con ChatGPT (`art/cielo-chatgpt.png`) e portata a mosaico vero da `tools/mosaic.py`. Lo strumento riduce l'immagine agli otto colori, la divide in celle di 2 × 3 blocchi e tiene al massimo due colori per cella, come il chip del teletext. Il nero è vuoto. Due tagli: largo (64 × 10 celle) per lo schermo, stretto (26 × 8 celle, ritagliato fra il 36% e il 96% della larghezza) per il telefono.

Ogni mosaico da un'immagine porta la sua provenienza nel JSON accanto ai rettangoli (`src/content/mosaics/*.json`, campo `provenienza`): sorgente, generatore e data, prompt, strumento, ritaglio.

I link hanno la sottolineatura, a 0,12 celle dal testo e spessa 0,08 celle. Il teletext non la conosce: è la concessione che serve sul web per riconoscere un link.

## Components

### Intestazione (riga 1)
- **Contenuto:** «P» e numero di pagina in bianco, CELESTIALE in giallo, data in ciano, ora in giallo con i secondi.
- **Differita:** CELESTIALE diventa DIFFERITA (DIFF sul telefono) in giallo. A destra lo scarto dalla diretta in giallo, «-12:34», poi l'ora in bianco.
- **Ricerca di pagina:** si digitano tre cifre. Il numero appare con trattini («10-»), poi il contatore gira in verde da 24 pagine prima di quella chiesta, un passo ogni 28 ms, finché la pagina arriva. Una pagina inesistente mostra «PAGINA 109 NON IN ONDA» nella barra per 2,5 secondi.

### Barra (righe 2-3)
- **Stile:** fondo e testo dalla livrea della pagina, testo a doppia altezza.
- **Contenuto:** nome in maiuscolo con uno spazio a sinistra, numero di pagina allineato a destra. Sulle 2xx e 3xx il nome del canale prende « · SCHEDA» o « · VEDI ANCHE», anche sul telefono. Ospita anche gli avvisi brevi.
- **Contatore delle sottopagine:** «1/2» a una riga d'altezza, nel colore del testo della livrea, sul fondo della barra a sinistra del numero di pagina, col tasto di pausa "||" o "▶" sopra di lui, sulla riga alta. Hover a inversione bianca, pressione e focus come le righe del palinsesto.

### Fascia a mosaico (riga 4)
- **Stile:** colore di fascia dalla livrea su nero, blocchi pieni e netti.
- **Forma:** linea d'orizzonte a gradini, sempre uguale per lo stesso canale. Corsi di 2-5 celle, prevalgono i blocchi bassi, così il nero respira.

### Palinsesto e liste
- **Righe del palinsesto:** orario in giallo, titolo in bianco. La voce in onda ha il fondo blu su tutta la riga.
- **Righe dei canali:** pulsanti alti una riga. Numero di pagina in verde, nome in bianco. Il canale corrente prende fondo e testo della livrea ed è marcato `aria-current="page"`.
- **Indice (100):** sotto la testata, CANALI con numero in verde, nome in bianco e ore di materiale in giallo allineate a destra. Poi CELESTIALE con le pagine 190-195, poi COME SI USA. Ogni voce è un pulsante.
- **Hover:** fondo bianco e testo nero, come un'inversione del teletext.
- **Focus da tastiera:** fondo giallo e testo nero. Su un fondo chiaro (giallo, verde, ciano, magenta: tasti colorati, canale corrente, contatore nella barra) il giallo non si distingue, e il focus inverte: testo giallo su fondo nero, almeno 6,7:1 sul fondo di prima. Su rosso e blu resta il giallo (3,7:1 e 8:1).
- **Pressione:** mentre il tasto è premuto, col mouse o col dito, prende i colori del focus.

### Scheda (201-206)
- **Titolo:** il titolo del video in bianco a doppia altezza, su al massimo due righe doppie. La barra dice già che è la scheda.
- **Dati:** anno in giallo e autore in bianco sulla stessa riga. Poi «Durata», «In onda da» e «Fonte» in ciano, ognuno su una riga, col valore in bianco. La fonte è il link sottolineato alla pagina originale.
- **DESCRIZIONE ORIGINALE:** etichetta in ciano, poi la descrizione della fonte in bianco, tra «».
- **SCHEDA DI CELESTIALE:** etichetta in ciano, poi «generata sui soli dati della fonte» in verde, poi il testo in bianco. Il verde dice al lettore che questo testo non viene dalla fonte.
- **Senza descrizione:** una frase in bianco lo dichiara.

### Vedi anche (301-306)
- **Voce:** titolo e anno in bianco su al massimo due righe. Sotto, il numero di pagina del canale in verde e la prossima messa in onda in giallo («alle 23.40» oggi, «dom 25 alle 12.09» gli altri giorni). Una riga vuota fra le voci.
- **Azione:** tutta la voce è un pulsante. Il clic porta al canale in differita, all'inizio di quella messa in onda.
- **Fuori palinsesto:** «per ora fuori palinsesto» in bianco al posto della data, e la voce non è cliccabile.

### Pagine Celestiale (190-195)
- **Stile:** etichette in ciano, paragrafi in bianco a capo per parole, una riga vuota fra i blocchi. Il link a stellakamikaze.org (191) e l'indirizzo di contatto (195) sono link sottolineati.
- **190, la home:** il cielo a mosaico in testa, un paragrafo, poi il tasto VAI IN ONDA, poi il resto del testo. Il tasto è l'unico pulsante a doppia altezza della pagina: riga intera su fondo rosso, «▶ VAI IN ONDA» in bianco, con la riga vuota sotto su cui si allunga e un'altra riga vuota che lo stacca dal testo. Hover e focus come ogni pulsante. Sta subito dopo il primo paragrafo, così cade sempre nella prima sottopagina. Se sotto il cielo restano poche righe (1440 × 900: sei righe, paragrafo su quattro), la riga vuota fra paragrafo e tasto si toglie e il tasto sale a ridosso del testo. Il clic accende il canale con l'audio.
- **194, il mirror:** AVANZAMENTO con «N di M video copiati» in bianco e la percentuale in giallo, poi una riga di avanzamento a celle intere (ciano il copiato, blu il resto). PER GRUPPO: nome in bianco, «copiati/totale» in giallo a destra. ULTIMI COPIATI: data in giallo, titolo in bianco come link alla copia. In fondo, in ciano, l'ora della lettura da archive.org, oppure l'avviso che archive.org non risponde.

### Scheda breve (righe 23-24)
- **Riga 1:** «IN ONDA» in rosso, titolo in bianco, anno in giallo in un posto fisso a destra. Il titolo si taglia, l'anno resta. In differita «DIFFERITA» in giallo prende il posto di «IN ONDA».
- **Riga 2:** autore in bianco, «Fonte:» in ciano, archivio di provenienza in bianco come link sottolineato alla pagina originale.
- **Guasto:** al posto del credito, «Segnale perso su «titolo» (motivo): passo al video dopo» in rosso, per 9 secondi.
- **Ripiegata:** quattro righe. Il titolo va a capo su al massimo due righe, autore e fonte stanno su righe proprie, la fonte va a capo invece di tagliarsi.

### Tasti colorati (riga 25)
- **Stile:** quattro tasti di larghezza uguale, fondo pieno, testo con una cella di rientro a sinistra. Rosso con testo bianco, verde, giallo e ciano con testo nero.
- **Contestuali:** cambiano con la pagina, come sul Televideo. Il giallo è sempre l'audio («accendi audio» o «togli audio»).

| Pagina | Rosso | Verde | Ciano |
|---|---|---|---|
| 101-110 | scheda | vedi anche | indice |
| 201-206 | canale | vedi anche | indice |
| 301-306 | canale | scheda | indice |
| 100 | canale | cos'è (190) | contatti (195) |
| 190 | vai in onda | pagina dopo (191) | indice |
| 191-195 | canale | pagina dopo (fino a 195, poi 190) | indice |

- **Telefono:** un tasto ha circa sei celle, quindi le etichette si accorciano a cinque caratteri al massimo: «info», «vedi», «tv», «onda», «100», «190», «195», «audio» o «muto».
- **Hover, focus e pressione:** come le righe del palinsesto.
- **Tocco sul telefono:** sulla pagina ripiegata ogni tasto scende anche nella riga vuota sopra di sé, nera. Al tocco è alto due celle (50 px con la cella di 25), il colore resta su una riga.

### Player in sovrimpressione
Due righe teletext sulle ultime due righe del quadro. Compare quando il puntatore si muove o tocca il quadro, e sparisce dopo 4 secondi. Col focus da tastiera dentro il player il conto resta sospeso e riparte quando il focus esce. In differita resta sempre. Sulle pagine di solo testo non c'è, salvo in modo MIX.
- **Riga 1, avanzamento:** tempo trascorso e durata in bianco su blu, con una cella di spazio per lato. Fra i due, la barra a sottocelle, due per cella: la traccia è il terzo centrale della riga in blu, il pieno è giallo a tutta altezza.
- **Riga 2, comandi:** |◀ -30s +30s ▶| DIRETTA MIX, testo giallo su blu, una cella di rientro per lato, una cella di nero fra un tasto e l'altro. In differita DIRETTA passa a testo bianco su rosso. In modo MIX, MIX diventa PAGINA. Sul telefono: -30, +30, DIR, PAG, senza rientro.
- **Hover:** fondo bianco e testo nero. **Focus da tastiera e pressione:** fondo giallo e testo nero.
- **Tastiera:** ← e → 30 secondi indietro o avanti, con Maiuscole video precedente o successivo, L torna in diretta.

### Avvisi sullo schermo
- **Sintonizzazione:** «SINTONIZZAZIONE» o «FUORI ONDA» in bianco, centrato sul video, finché il video non parte.
- **Audio bloccato:** quando il browser blocca l'audio, «PREMI IL TASTO GIALLO PER L'AUDIO» in nero su fondo giallo lampeggia sul video, e il tasto giallo lampeggia con lui. Sulla pagina ripiegata la scritta diventa «TASTO GIALLO: AUDIO».

### Movimento
- **Arrivo della pagina:** a ogni cambio di pagina barra, fascia, mosaico, regione della pagina e scheda breve ricompaiono riga per riga, 22 ms per riga, a scatto (`steps(1)`), come una pagina in ricezione.
- **Sottopagina:** il cambio ogni 15 secondi è un taglio netto.
- **Lampeggio:** un secondo di ciclo, acceso e spento a scatto. Solo per l'audio bloccato.
- **Movimento ridotto:** con `prefers-reduced-motion: reduce` arrivo e lampeggio si spengono.
- **Schermate:** con `?debug` nell'indirizzo la pagina spegne lampeggi e arrivi (classe `still`), così le schermate di revisione mostrano lo stato fermo.

### Named Rules

**La regola della ricezione.** Il movimento è a scatti, come il segnale che arriva. Niente dissolvenze, niente scivolamenti, niente easing.

**La regola del lampeggio raro.** Il lampeggio segnala solo un'azione che serve adesso. Oggi c'è un solo caso: l'audio bloccato.

**La regola del tasto giallo.** Il tasto giallo è sempre l'audio, su ogni pagina. Gli altri tre cambiano con la pagina e portano sempre a un'altra pagina.

### Sviluppi possibili

Le tre strade indicate dal revisore finale prima dell'estensione del 16/10/2026 sono entrate nel costruito e sono descritte sopra: la testata a mosaico (pagina 100), le sottopagine a rotazione col contatore e la doppia altezza fuori dalla barra (titolo della scheda). Oggi non ci sono altre strade aperte registrate.

Un elemento nuovo rispetta le regole sopra: celle intere, otto colori pieni, immagini solo a mosaico, movimento a scatti.

## Do's and Don'ts

### Do:
- **Do** usa solo le otto variabili di colore di `:root`, sempre piene.
- **Do** misura ogni regione in celle intere e allinea il testo con gli spazi.
- **Do** dai a ogni canale nuovo una livrea completa: fondo barra, testo, fascia di un colore diverso dalla barra.
- **Do** colora per significato: giallo il tempo, la testata e la differita, ciano le etichette, verde i numeri di pagina e il testo generato, rosso lo stato della diretta e i guasti, bianco il contenuto.
- **Do** tieni sempre visibile il credito: autore e «Fonte:» con il link alla pagina originale.
- **Do** segna in verde, con «generata sui soli dati della fonte», ogni testo che scrive Celestiale.
- **Do** taglia il testo lungo con «…» o mandalo a capo per parole. Se una pagina non ci sta, dividila in sottopagine.
- **Do** dai a ogni elemento interattivo l'hover a inversione (fondo bianco, testo nero) e il focus giallo (fondo giallo, testo nero).
- **Do** porta ogni immagine a mosaico vero (otto colori, celle di 2 × 3 blocchi, due colori per cella) e scrivi la provenienza nel JSON accanto.
- **Do** lascia vuota la riga sotto una riga a doppia altezza.

### Don't:
- **Don't** usare grigi, tinte intermedie, sfumature o colori con trasparenza.
- **Don't** scrivere testo blu su fondo nero.
- **Don't** aggiungere un secondo carattere, il grassetto o un corpo diverso dall'altezza della cella.
- **Don't** usare arrotondamenti, bordi, ombre o bagliori.
- **Don't** mettere nella pagina un'immagine raster: il video è l'unica immagine che non è un mosaico.
- **Don't** aggiungere scanline, curvatura dello schermo, bagliore o rumore da CRT.
- **Don't** costruire il player da streaming scuro con la lista dei canali a lato.
- **Don't** animare con dissolvenze o transizioni morbide.
