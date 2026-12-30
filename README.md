# Celestiale

> **In English.** Celestiale is an always-on Italian archive TV: ten channels of concerts taped from local stations, assembly VHS tapes, experimental theatre, video art and activist footage. The clock computes the schedule, so two people who open the same channel see the same video at the same second, with no server deciding what is on. It is a static Vue site with a teletext interface, plus Python scripts that build the channels from public sources. No video lives in this repo or on the site: Celestiale plays what others published on YouTube, Vimeo, archive.org and Wikimedia Commons. Code is MIT. The documentation is in Italian.

**In onda su [celestiale.org](https://celestiale.org).** Un progetto di [Federico Nejrotti](https://stellakamikaze.org) nel [Computer Club](https://computerclub.stellakamikaze.org).

![La pagina 190 di Celestiale: un cielo di notte a mosaico, i tetti, la presentazione e il tasto Vai in onda](docs/schermate/home.webp)

Celestiale è una televisione sempre accesa, fatta di media italiani che rischiano di sparire: concerti ripresi dalle televisioni locali, VHS di assemblee, teatro di ricerca, videoarte, video dei movimenti. Quando un account chiude o una policy cambia, quel materiale spesso non sta da nessun'altra parte.

Accendi un canale e guardi quello che c'è, come con la televisione. Il 30 dicembre 2026 i canali sono dieci, con 6.156 video e circa 2.048 ore.

## Indice

- [Come funziona](#come-funziona)
- [Schermate](#schermate)
- [Provarla sul tuo computer](#provarla-sul-tuo-computer)
- [Il catalogo](#il-catalogo)
- [Aggiungere un canale](#aggiungere-un-canale)
- [Pubblicare una copia tua](#pubblicare-una-copia-tua)
- [Com'è fatto il repo](#comè-fatto-il-repo)
- [Cosa non c'è, e perché](#cosa-non-cè-e-perché)
- [Contribuire e segnalare](#contribuire-e-segnalare)
- [Licenze](#licenze)

## Come funziona

**Il palinsesto è un calcolo.** Ogni canale è una lista di video con la durata. Dall'ora di adesso il browser ricava a che punto del ciclo si trova il canale, e quindi quale video va in onda e da quale secondo. L'ordine cambia a ogni ciclo, con un sorteggio che ha per seme il nome del canale e il numero del ciclo: tutti fanno lo stesso sorteggio e ottengono lo stesso ordine. Il codice sta in [`src/lib/schedule.ts`](src/lib/schedule.ts).

**L'ora è quella del server.** Un computer con l'orologio indietro vedrebbe un altro minuto. All'apertura il sito legge l'intestazione `Date` di una risposta e corregge lo scarto ([`src/lib/clock.ts`](src/lib/clock.ts)).

**Un video che non parte non rompe la sincronia.** Se un video è stato rimosso, il suo posto lo prende un riempitivo, scelto anche lui con un sorteggio che dà a tutti lo stesso risultato. Quando lo slot finisce, il canale riprende allineato con chi quel video lo vedeva. Se del video esiste una copia su archive.org, va in onda la copia.

**I comandi sono quelli del Televideo.** Le pagine hanno un numero: 100 è l'indice, 101-110 sono i canali, 201-210 la scheda di ciò che va in onda, 301-310 i video vicini per tema con l'ora in cui passeranno. I quattro tasti colorati portano alle pagine più usate.

| Tasto | Cosa fa |
|---|---|
| `↑` `↓` | cambia canale |
| `←` `→` | va in differita, indietro e avanti di 30 secondi. Con `Maiusc` salta di un video |
| `L` | torna in diretta |
| `M` | accende e spegne l'audio |
| `X` | toglie la pagina e lascia il video a tutto schermo, `Esc` la riporta |

Colori, caratteri e griglia hanno regole strette: otto colori pieni, un solo carattere, celle intere. Stanno in [`DESIGN.md`](DESIGN.md).

## Schermate

L'indice, con i dieci canali e le ore di ognuno.

![Pagina 100, l'indice: la scritta Celestiale a mosaico e l'elenco dei canali con le ore](docs/schermate/indice.webp)

Un canale in onda. A sinistra il video, a destra il palinsesto con l'ora d'inizio, in basso il titolo e la fonte, che è un link alla pagina originale.

![Canale 101, Controcultura: un concerto al Cox18 e il palinsesto](docs/schermate/canale-controcultura.webp)

![Canale 103, Teatro: uno spettacolo di Dario Fo e il palinsesto](docs/schermate/canale-teatro.webp)

Il video a tutto schermo, col tasto `X`.

![Il canale Controcultura a tutto schermo](docs/schermate/schermo-intero.webp)

La scheda dice che cosa stai guardando, usando solo i dati della fonte. In verde c'è scritto che il testo è generato.

![Pagina 203, la scheda dello spettacolo in onda sul canale Teatro](docs/schermate/scheda.webp)

"Vedi anche" propone altri video e dice quando passeranno.

![Pagina 303, i video vicini a quello in onda, con giorno e ora](docs/schermate/vedi-anche.webp)

La pagina 194 conta, leggendo da archive.org, le copie dei video più a rischio.

![Pagina 194, l'avanzamento delle copie per gruppo](docs/schermate/copie.webp)

Il modulo per segnalare una fonte funziona anche senza JavaScript.

![Il modulo Segnala una fonte da salvare](docs/schermate/segnala.webp)

Sul telefono il video sta in alto e la pagina scorre sotto.

<p>
<img src="docs/schermate/telefono-canale.webp" width="30%" alt="Sul telefono: il canale Teatro col palinsesto">
<img src="docs/schermate/telefono-indice.webp" width="30%" alt="Sul telefono: l'indice dei canali">
<img src="docs/schermate/telefono-scheda.webp" width="30%" alt="Sul telefono: la scheda di un concerto al Cox18">
</p>

I fotogrammi sono dei loro autori, e la fonte di ognuno si legge nella schermata.

## Provarla sul tuo computer

Serve [Node.js](https://nodejs.org) 22.12 o successivo. I dati dei canali sono già nel repo.

```sh
git clone https://github.com/stellakamikaze/celestiale-tv.git
cd celestiale-tv
npm install
npm run dev        # http://localhost:5181
```

I controlli:

```sh
npm test                                              # palinsesto, orologio, guasti, pagine, Worker
npm run typecheck                                     # tipi
python3 -m unittest discover -s catalog -p 'test_*.py'   # catalogo
python3 catalog/catalogo.py --verifica                # i dati in public/ sono sani
npm run build                                         # sito completo in dist/, con le pagine statiche
```

Con Chrome installato e `npm run dev` acceso ci sono anche le prove nel browser. Aprono due finestre e controllano che mostrino lo stesso video con meno di due secondi di scarto:

```sh
node --experimental-strip-types tools/sync-test.mjs http://localhost:5181 teatro
node tools/shots.mjs http://localhost:5181 teatro schermate
```

In Chrome senza finestra i video di YouTube presi a metà a volte restano su "Sintonizzazione". In un Chrome normale partono.

## Il catalogo

Gli script in `catalog/` trasformano un elenco di fonti pubbliche nei file che il sito legge. Servono Python 3.11 o successivo, [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) e `ffprobe`; per il resto basta la libreria standard. Nessuna chiave API.

```
catalog/research/*.json        le fonti: canali, playlist, video singoli, ricerche su archive.org
        │  build.py            elenco dei video, durata, anno, doppioni e fuori tema tolti
        │  check.py --prune    ogni video risponde? i morti finiscono in morti.json
        │  enrich.py           descrizione originale e scheda
        │  recommend.py        i video vicini
        ▼
public/channels/*.json, public/related/*.json
```

Il giro intero è un comando solo:

```sh
python3 catalog/catalogo.py              # tutti i canali
python3 catalog/catalogo.py teatro       # un canale
```

Lavora in una cartella di prova, e copia in `public/` solo se i controlli passano: se un canale perde più del 2% dei video si ferma, perché di solito è la rete o un limite di YouTube.

### Cosa entra

Entra un media che risponde ad almeno una di queste due descrizioni:

- **A.** È un media culturale o artistico che rischia di scomparire: teatro di ricerca, videoarte, cinema indipendente, concerti, performance, documentari autoprodotti.
- **B.** È un media informale che testimonia una cosa importante: un concerto ripreso da una TV locale, la VHS di un'assemblea, la ripresa amatoriale di un corteo.

Non c'è un limite di data. Ogni video deve potersi riprodurre in pubblico, su YouTube, Vimeo, archive.org o Wikimedia Commons, e porta sempre il credito a chi l'ha messo in rete.

## Aggiungere un canale

1. **Scrivi le fonti** in un file nuovo, `catalog/research/nome.json`:

   ```json
   [
     {
       "label": "Nome della fonte, come apparirà sullo schermo",
       "kind": "yt-channel",
       "ref": "@nomedelcanale",
       "tipo": "archivista",
       "criterio": "B",
       "canale": "nuovo:radio",
       "must": "radio libera|antenna"
     }
   ]
   ```

   `kind` può essere `yt-channel`, `yt-playlist`, `yt-videos` (`ref` è una lista di ID), `ia` (una lista di item di archive.org), `ia-query` (una ricerca) o `vimeo-user`. `must` e `not` sono facoltativi: filtrano i titoli con un'espressione regolare, quando la fonte mescola materiali diversi.

2. **Misura le fonti** con `python3 catalog/verify_candidates.py catalog/research/nome.json`: quanti video, quante ore, quanti si possono incorporare. Un canale dovrebbe avere almeno 24 ore, altrimenti si ripete nella stessa giornata.
3. **Dichiara il canale.** In `catalog/research_channels.py` aggiungi `RADIO = from_research("nuovo:radio")`, e in `catalog/build.py` una riga in `CHANNELS`, con il nome e i limiti di durata.
4. **Descrivilo**: una riga in `src/content/canali.ts` e i suoi tre colori in `LIVERY`, dentro `src/App.vue`. Senza colori ne prende tre di riserva.
5. **Costruiscilo**: `python3 catalog/catalogo.py radio`, poi `npm run dev` e guardalo.

Per aggiungere solo una fonte a un canale che c'è già bastano i passi 1, 2 e 5, con il nome del canale nel campo `canale` (per esempio `"teatro"`).

## Pubblicare una copia tua

Il sito gira su Cloudflare Workers, ma `dist/` è fatta di file statici e va bene su qualsiasi server che risponda con l'intestazione `Date`. Il Worker serve solo al modulo delle segnalazioni e al conteggio delle visite.

In testa a [`wrangler.jsonc`](wrangler.jsonc) ci sono i passi per Cloudflare. Gli ID e il dominio nel file sono finti. Prima di pubblicare cambia nome, contatti, dominio e informativa sulla privacy in `tools/prerender.mjs`, `index.html` e `src/content/about.ts`: quelli del repo parlano di celestiale.org.

## Com'è fatto il repo

| Cartella | Cosa contiene |
|---|---|
| `src/lib/` | palinsesto, orologio, gestione dei guasti, disegno a celle del teletext, con le loro prove |
| `src/players/` | un player per YouTube, uno per Vimeo, uno per i file |
| `src/pages/`, `src/content/` | le pagine numerate e i loro testi |
| `src/App.vue` | la televisione: canale, pagine, tasti, audio |
| `catalog/` | fonti, script che costruiscono i canali, schede scritte |
| `public/` | canali e consigliati già pronti, carattere, icone, header di sicurezza |
| `worker/` | le due API: segnalazioni e visite |
| `tools/` | pagine statiche per chi legge senza JavaScript, prove nel browser, immagini a mosaico |
| `sigla/` | la sigla video verticale: codice, carattere e musica sintetizzata |
| `art/` | il disegno di partenza del cielo della pagina 190 |

La sigla ha un `package.json` suo e usa Kinetograph, che disegna i fotogrammi sulla scheda video. Gli spezzoni non stanno nel repo: li scarica `sigla/scarica.py`.

## Cosa non c'è, e perché

- **I video.** Celestiale non li ospita. Nel repo ci sono titoli, durate, link e descrizioni.
- **Gli indirizzi email di chi ha caricato.** Sedici fonti di archive.org si trovano cercando l'email di chi le ha pubblicate. Qui al suo posto c'è `INDIRIZZO-TOLTO`, e quando ricostruisci il canale quelle fonti si saltano. I loro video restano nei canali già pronti in `public/`. Se rifai un canale che ne perde molti, `catalogo.py` si ferma: è previsto, e `--calo` alza la soglia.
- **Contatti e piste.** Le persone e i collettivi da sentire, e le fonti ancora da verificare, restano fuori.
- **Gli script delle copie di sicurezza.** Girano su un server privato. In `catalog/copie.json` c'è l'elenco delle copie già pubbliche su archive.org.
- **Il banner dei cookie e gli strumenti di misura del sito vero.** Questa copia non carica script di statistica e non registra niente.
- **La storia delle modifiche.** Il repo parte da una copia pulita del progetto, che si sviluppa in privato.

## Contribuire e segnalare

- **Conosci un canale, una playlist o una cassetta da salvare?** Usa il modulo su [celestiale.org/segnala](https://celestiale.org/segnala/): non serve un account. Ogni segnalazione la legge una persona.
- **Un video in onda è tuo e non vuoi che ci sia?** Scrivi a [celestiale@stellakamikaze.org](mailto:celestiale@stellakamikaze.org) col link: esce dal canale.
- **Hai trovato un errore o vuoi proporre del codice?** Apri una issue o una pull request. Prima lancia `npm test`, `npm run typecheck` e le prove del catalogo. Le modifiche accettate entrano nella copia di sviluppo e tornano qui con l'aggiornamento dopo.

## Licenze

- **Codice**: [MIT](LICENSE).
- **Testi, schede e grafica di Celestiale**: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.it).
- **Video, fotogrammi, titoli e descrizioni originali**: restano dei loro autori e di chi li ha pubblicati. Le licenze qui sopra non li riguardano.
- **Bedstead**, il carattere del Televideo ridisegnato da Ben Harris, è di [pubblico dominio](https://bjh21.me.uk/bedstead/).
