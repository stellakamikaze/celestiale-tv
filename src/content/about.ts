// Testi delle pagine 190-195, nella voce da archivista di Celestiale.
// Vengono da «Prima quelli italiani», la presentazione e la scheda di Federico Nejrotti per Italian Tech
// Resistance (2025). Il nome del progetto è Celestiale. Ogni pagina è una lista di blocchi: titoletto in
// ciano, paragrafo in bianco, link, oppure il tasto «go» che porta in onda. La 194 (mirror) ha righe proprie.

export interface Block { h?: string; p?: string; link?: { t: string; href: string }; go?: string }
// `seo`: il <title> della pagina statica, quando il titolo della pagina da solo non dice cosa contiene.
export interface AboutPage { page: number; slug: string; title: string; seo?: string; blocks: Block[] }

export const MIRROR_PAGE = 194

export const ABOUT: AboutPage[] = [
  {
    page: 190,
    slug: 'celestiale',
    title: 'Celestiale',
    seo: "Cos'è Celestiale · TV d'archivio italiana sempre accesa",
    blocks: [
      { p: 'Celestiale è una televisione sempre accesa, fatta di media italiani che rischiano di sparire: concerti ripresi dalle televisioni locali, VHS di assemblee, teatro di ricerca, videoarte, video dei movimenti.' },
      { go: 'VAI IN ONDA' },
      { p: "I canali vanno in onda tutto il giorno. Chi apre lo stesso canale nello stesso momento vede lo stesso video allo stesso secondo. Non c'è un catalogo da sfogliare, non c'è un algoritmo, non ci sono account." },
      { p: 'Quello che è più a rischio, Celestiale lo copia sui suoi dischi. Se il caricamento originale sparisce, la copia va su archive.org e torna in onda.' },
    ],
  },
  {
    page: 191,
    slug: 'prima-quelli-italiani',
    title: 'Prima quelli italiani',
    blocks: [
      { p: "In rete c'è un patrimonio culturale italiano sommerso. Esiste, ma non è catalogato, non è digitalizzato, non è accessibile o non si trova con una ricerca." },
      { p: 'Alcune esibizioni dal vivo di Lou X sono state registrate negli studi di Telenorba e Videomusic, e oggi stanno solo su YouTube. I numeri di Decoder li conserva su archive.org l\'Archivio Grafton 9. I materiali dell\'Archivio Primo Moroni li tiene in rete il collettivo Autistici.' },
      { h: 'PERCHÉ SPARISCE' },
      { p: 'Questi materiali non rientrano nelle categorie ufficiali della cultura. Le biblioteche catalogano gli editori riconosciuti, le piattaforme conservano ciò che rende.' },
      { p: 'Il resto affonda: account chiusi, video rimossi per copyright o per una policy cambiata, server spenti, VHS che si smagnetizzano, centri sociali sgomberati, collezionisti senza eredi.' },
      { h: 'DA DOVE VIENE CELESTIALE' },
      { p: "Da «Prima quelli italiani», la presentazione di Federico Nejrotti per Italian Tech Resistance (2025): un protocollo aperto per salvare e raccontare la controcultura italiana. La televisione è il primo pezzo." },
      { link: { t: 'stellakamikaze.org', href: 'https://stellakamikaze.org' } },
    ],
  },
  {
    page: 192,
    slug: 'protocollo',
    title: 'Il protocollo',
    blocks: [
      { p: 'Celestiale descrive il lavoro in sette verbi.' },
      { h: 'RACCOGLI' },
      { p: 'Lo spazio non manca più: meglio un elemento in più che uno in meno.' },
      { h: 'ARCHIVIA' },
      { p: 'In forma fisica nei luoghi a cui appartiene, in forma digitale per tutti.' },
      { h: 'CATALOGA' },
      { p: 'Con metadati precisi e flessibili, pensati per durare.' },
      { h: 'SALVAGUARDA' },
      { p: "L'archivio resiste solo se è ridondante: una rete di persone, luoghi e computer. Per Celestiale è il mirror su archive.org (pagina 194)." },
      { h: 'INDICIZZA' },
      { p: 'Un archivio serve solo se lo si trova.' },
      { h: 'RACCONTA' },
      { p: 'Il valore sta nella sostanza: si legge il materiale in modo critico e trasversale, come una costellazione e non come una fila di reperti. Celestiale lo racconta col palinsesto e con le schede.' },
      { h: 'LIBERA' },
      { p: 'Quello che si può liberare va in pubblico dominio: così altri lo conservano, lo usano e lo trovano.' },
    ],
  },
  {
    page: 193,
    slug: 'fonti',
    title: 'Da dove vengono i video',
    blocks: [
      { p: 'Celestiale non ospita video. Trasmette quelli che altri hanno messo in rete: su YouTube, su Vimeo, su archive.org, su Wikimedia Commons.' },
      { p: "Molti li ha caricati un privato: chi ha registrato una trasmissione, chi ha digitalizzato una cassetta, chi tiene in piedi l'archivio di un gruppo o di un teatro. Ogni scheda dice chi è, e porta alla pagina originale." },
      { h: 'LE SCHEDE' },
      { p: "La scheda di ogni video riporta la descrizione originale, quando c'è. Il testo sotto «SCHEDA DI CELESTIALE», segnato «generata sui soli dati della fonte», lo scrive Celestiale a partire da quei dati e da nient'altro." },
      { h: 'LA RETE' },
      { p: "Altri fanno questo lavoro da prima di Celestiale: l'Archivio Grafton 9 per la stampa cyberpunk e techno, l'Archivio Primo Moroni per i materiali di movimento, L'edicola che non c'è di Agenzia X e Moicana per la stampa underground milanese, la collezione Echaurren-Salaris, UbuWeb per l'avanguardia, Monoskop, archive.org." },
    ],
  },
  {
    page: MIRROR_PAGE,
    slug: 'mirror',
    title: 'Il mirror',
    blocks: [],
  },
  {
    page: 195,
    slug: 'contatti',
    title: 'Contatti e rimozioni',
    blocks: [
      { p: 'Hai girato, caricato o trasmesso un video che va in onda qui e vuoi che non ci sia? Scrivi a questo indirizzo con il link del video. Il video esce dal canale e, se serve, dal mirror.' },
      { link: { t: 'celestiale@stellakamikaze.org', href: 'mailto:celestiale@stellakamikaze.org' } },
      { h: 'SEGNALAZIONI' },
      { p: 'Conosci un canale, una playlist o un archivio a rischio che dovrebbe andare in onda? Segnalalo con il modulo: cosa salvare, perché, altri link.' },
      { link: { t: 'celestiale.org/segnala', href: 'https://celestiale.org/segnala/' } },
      { p: 'Celestiale è un progetto personale, gratuito e senza pubblicità.' },
      { h: 'IL CODICE' },
      { p: 'Il codice di Celestiale è aperto: si può leggere, usare e migliorare.' },
      { link: { t: 'Il codice su GitHub', href: 'https://github.com/stellakamikaze/celestiale-tv' } },
      { h: 'PRIVACY E COOKIE' },
      { p: 'Come il sito conta le visite, quali cookie usa e cosa fanno i player dei video.' },
      { link: { t: 'celestiale.org/privacy', href: 'https://celestiale.org/privacy/' } },
    ],
  },
]
