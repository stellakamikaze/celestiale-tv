// Pagine statiche per chi legge senza JavaScript (crawler, motori AI): le pagine 190-195 e un foglio per canale.
// Gira dopo vite build (npm run build): legge about.ts, canali.ts e dist/channels, scrive dist/<slug>/, dist/canali/<id>/,
// 404.html, sitemap.xml, robots.txt, llms.txt, llms-full.txt, e la versione testuale della home dentro <div id="app"> di dist/index.html.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { ABOUT, MIRROR_PAGE } from '../src/content/about.ts'
import { CANALI } from '../src/content/canali.ts'

const SITE = 'https://celestiale.org'
const DIST = new URL('../dist/', import.meta.url)
const read = (p) => JSON.parse(readFileSync(new URL(p, DIST), 'utf8'))
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
// Come num in src/pages/build.ts: il punto delle migliaia, che toLocaleString('it-IT') omette sotto 10.000.
const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const hrs = (h) => num(Math.round(h))
// Una meta description entro 155 caratteri, tagliata a fine parola.
const clip = (s, n = 155) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[,:;.]$/, '') + '…'
const NL = String.fromCharCode(10)
// Come safeHref in src/lib/teletext.ts: un `page` del catalogo che non è http(s) o mailto resta testo.
const link = (href, text) => /^(https?:|mailto:)/i.test(String(href)) ? `<a href="${esc(href)}">${esc(text)}</a>` : esc(text)
// Lo stile delle pagine statiche viene da DESIGN.md: Bedstead, fondo nero, otto colori pieni. Titolo in giallo come la
// testata, etichette in ciano e in maiuscolo, contenuto in bianco, numeri di pagina in verde, link sottolineati.
const CSS = (root) => `@font-face{font-family:Bedstead;src:url(/fonts/bedstead.woff2) format("woff2");font-display:block}
html{background:#000}${root}{background:#000;color:#fff;font:18px/1.5 Bedstead,monospace;max-width:72ch;margin:0 auto;padding:16px}
${root} a{color:#fff;text-decoration:underline;text-underline-offset:.2em;text-decoration-thickness:.08em}
${root} a:hover{background:#fff;color:#000}${root} a:focus-visible{outline:none;background:#ff0;color:#000}
${root} h1{color:#ff0;font-size:1em;font-weight:400}${root} h2,${root} h3{color:#0ff;font-size:1em;font-weight:400;text-transform:uppercase}
${root} ul{list-style:none;padding:0}${root} .n{color:#0f0}${root} nav{color:#0ff}::selection{background:#ff0;color:#000}
${root} label{display:block;color:#0ff;text-transform:uppercase;margin-top:1.5em}${root} .hint{display:block;color:#fff}
${root} textarea,${root} input{display:block;width:100%;box-sizing:border-box;margin-top:.4em;padding:.5em;border:0;border-radius:0;background:#00f;color:#fff;font:inherit}
${root} textarea:focus,${root} input:focus{outline:none;background:#ff0;color:#000}
${root} button{margin-top:1.5em;padding:.5em 1em;border:0;border-radius:0;background:#f00;color:#fff;font:inherit;text-transform:uppercase;cursor:pointer}
${root} button:hover{background:#fff;color:#000}${root} button:focus-visible{outline:none;background:#ff0;color:#000}
${root} .punti li{margin-bottom:.6em;padding-left:2ch;text-indent:-2ch}${root} .punti li::before{content:"■ ";color:#0ff}
${root} .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}${root} .y{color:#ff0}`
const index = read('channels/index.json')
const mirror = read('mirror.json')
// I gruppi del mirror sono i tag delle copie su archive.org: qui il nome da leggere (come GROUP_NAMES in build.ts).
const GROUP_NAMES = { 'tv locali e vhs': 'TV locali e VHS', ubuweb: 'UbuWeb' }
const groupName = (g) => GROUP_NAMES[g] ?? g.charAt(0).toUpperCase() + g.slice(1)
// mirror.json conta i video da copiare insieme a quelli già copiati: non è quanto conserva.
const MIRROR_INTRO = "Celestiale copia su archive.org i video più a rischio, una notte dopo l'altra. Ogni copia porta la fonte e il link all'originale. Se l'originale sparisce, va in onda la copia."
const mirrorFact = `Al ${mirror.aggiornato} il mirror conta ${num(mirror.totale.video)} video, ${hrs(mirror.totale.ore)} ore: quelli già copiati su archive.org e quelli ancora da copiare.`
// Per ogni canale: video in onda e anni (min-max) dal catalogo, per la riga d'apertura e per llms-full.txt.
const channels = index.map((c, i) => {
  const items = read(`channels/${c.id}.json`).items
  const years = items.map((v) => v.year).filter(Boolean)
  const n = 101 + i
  const span = years.length ? `, dal ${Math.min(...years)} al ${Math.max(...years)}` : ''
  const answer = `${c.name} è il canale ${n} di Celestiale, la televisione sempre accesa fatta di media italiani che rischiano di sparire. In onda ci sono ${num(c.count)} video, ${hrs(c.hours)} ore${span}.`
  return { ...c, n, items, answer, intro: CANALI[c.id] ?? '' }
})
const tot = { video: index.reduce((s, c) => s + c.count, 0), ore: index.reduce((s, c) => s + c.hours, 0) }
const onAirFact = `In onda oggi: ${index.length} canali, ${num(tot.video)} video, ${hrs(tot.ore)} ore.`

function write(path, html) {
  const dir = new URL(`.${path}`, DIST)
  mkdirSync(dir, { recursive: true })
  writeFileSync(new URL('index.html', dir), html)
}

function page(path, title, desc, body, ld) {
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta property="og:type" content="website"><meta property="og:site_name" content="Celestiale"><meta property="og:locale" content="it_IT">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}/og.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...ld })}</script>
<style>${CSS("body")}</style>
</head>
<body>
<nav><a href="/">Inizio</a> · ${ABOUT.map((a) => `<a href="/${a.slug}/">${esc(a.title)}</a>`).join(' · ')} · <a href="/segnala/">Segnala una fonte</a></nav>
<main>
${body}
</main>
<nav><h2>Canali</h2><ul>${index.map((c, i) => `<li><span class="n">${101 + i}</span> <a href="/canali/${c.id}/">${esc(c.name)}</a></li>`).join('')}</ul></nav>
<footer><p>Celestiale è un progetto di <a href="https://stellakamikaze.org">Federico Nejrotti</a>. Contatti e rimozioni: <a href="mailto:celestiale@stellakamikaze.org">celestiale@stellakamikaze.org</a>.</p><p><a href="/privacy/">Privacy e cookie</a> · <a href="https://github.com/stellakamikaze/celestiale-tv">Il codice</a></p></footer>
</body>
</html>
`
}

const onAir = `<p><a href="/#${index[0].id}">VAI IN ONDA</a></p>`

for (const a of ABOUT) {
  const path = `/${a.slug}/`
  let body = `<h1>${esc(a.title)}</h1>\n` + a.blocks.map((b) =>
    b.h ? `<h2>${esc(b.h)}</h2>` : b.p ? `<p>${esc(b.p)}</p>` : b.link ? `<p>${link(b.link.href, b.link.t)}</p>` : onAir).join('\n')
  if (a.page === MIRROR_PAGE) {
    body += `<p>${esc(MIRROR_INTRO)}</p>\n<p>${esc(mirrorFact)}</p>\n<ul>${mirror.gruppi.map((g) => `<li>${esc(groupName(g.nome))}: ${num(g.video)} video, ${hrs(g.ore)} ore</li>`).join('')}</ul>`
  }
  const desc = a.page === MIRROR_PAGE
    ? `Celestiale copia su archive.org i video italiani più a rischio. Al ${mirror.aggiornato} il mirror conta ${num(mirror.totale.video)} video, ${hrs(mirror.totale.ore)} ore, fra già copiati e da copiare.`
    : clip(a.blocks.find((b) => b.p)?.p ?? a.title)
  write(path, page(path, a.seo ?? `${a.title} · Celestiale`, desc, body, { '@type': 'WebPage', name: a.title, url: SITE + path, inLanguage: 'it', isPartOf: { '@id': `${SITE}/#website` } }))
}

const sourcesOf = (c) => {
  const bySource = new Map()
  for (const it of c.items) bySource.set(it.archive, [...(bySource.get(it.archive) ?? []), it])
  return [...bySource].sort((a, b) => b[1].length - a[1].length).map(([src, its]) => {
    const years = its.map((v) => v.year).filter(Boolean)
    return { src, its, span: years.length ? `, ${Math.min(...years)}-${Math.max(...years)}` : '' }
  })
}

for (const c of channels) {
  const path = `/canali/${c.id}/`
  const i = c.n - 101
  const intro = c.intro
  const body = `<h1>${esc(c.name)}, canale ${c.n} di Celestiale</h1>
<p>${esc(c.answer)}</p>
<p>${esc(intro)}</p>
<p><a href="/#${c.id}">Guarda il canale</a>, in onda 24 ore su 24.</p>
<h2>Fonti</h2>
${sourcesOf(c).map(({ src, its, span }) => {
    return `<section><h3>${esc(src)}</h3><p>${its.length} video${span}</p><ul>${its.map((v) => `<li>${v.year ? `${v.year} · ` : ''}${link(v.page, v.title)}</li>`).join('')}</ul></section>`
  }).join('\n')}`
  write(path, page(path, `${c.name} · canale ${101 + i} · Celestiale`, clip(`${c.name}, canale ${c.n} di Celestiale: ${num(c.count)} video, ${hrs(c.hours)} ore in onda 24 ore su 24. ${intro}`), body, {
    '@type': 'CollectionPage', name: c.name, url: SITE + path, inLanguage: 'it', isPartOf: { '@id': `${SITE}/#website` },
    mainEntity: { '@type': 'TelevisionChannel', name: c.name, broadcastChannelId: String(101 + i), description: intro, providesBroadcastService: { '@id': `${SITE}/#tv` } },
  }))
}

// /segnala/: il modulo delle segnalazioni (worker/segnala.js). Funziona senza JavaScript: POST e redirect.
// Le domande vengono dal modulo «Emergency YouTube Safeguard System» di Federico (aprile 2025).
const segnala = `<h1>Segnala una fonte da salvare</h1>
<p>Celestiale trasmette e mette in salvo media italiani che rischiano di sparire. Molto di quello che va in onda l'ha caricato un privato: chi ha registrato una trasmissione, chi ha digitalizzato una cassetta, chi tiene in piedi l'archivio di un gruppo o di un centro sociale. Basta un account chiuso o una policy cambiata, e quel materiale non c'è più.</p>
<p>Se conosci un canale, una playlist, un video o un archivio che dovrebbe andare in onda ed essere copiato su archive.org, segnalalo qui.</p>
<h2>Cosa cerca Celestiale</h2>
<ul class="punti">
<li>Concerti, spettacoli e programmi ripresi dalle televisioni locali e caricati da privati</li>
<li>VHS di assemblee, cortei, centri sociali, telestreet e radio libere</li>
<li>Videoarte, teatro di ricerca, cinema sperimentale e fanzine video italiane</li>
<li>Canali abbandonati, archivi di chi non c'è più, raccolte che nessuno conserva</li>
</ul>
<form method="post" action="/api/segnala">
<label for="cosa">Cosa salvare <span class="y">*</span></label>
<span class="hint" id="cosa-h">Un video, una playlist, un canale o un archivio: il link, oppure una descrizione se il link non c'è.</span>
<textarea id="cosa" name="cosa" rows="3" required minlength="3" maxlength="1000" aria-describedby="cosa-h"></textarea>
<label for="perche">Perché</label>
<span class="hint" id="perche-h">Cos'è, chi l'ha fatto, perché rischia di sparire. Anche due righe bastano.</span>
<textarea id="perche" name="perche" rows="5" maxlength="3000" aria-describedby="perche-h"></textarea>
<label for="altri">Altri link</label>
<span class="hint" id="altri-h">Anche alla rinfusa, magari con il perché della scelta.</span>
<textarea id="altri" name="altri" rows="4" maxlength="3000" aria-describedby="altri-h"></textarea>
<label for="contatto">Contatto (facoltativo)</label>
<span class="hint" id="contatto-h">Un'email o un altro recapito, se vuoi una risposta. Serve solo a questo.</span>
<input id="contatto" name="contatto" type="text" maxlength="200" autocomplete="email" aria-describedby="contatto-h">
<div class="hp" aria-hidden="true"><label for="sito">Lascia vuoto</label><input id="sito" name="sito" type="text" tabindex="-1" autocomplete="off"></div>
<button type="submit">▶ Invia la segnalazione</button>
</form>
<p>Celestiale tiene quello che scrivi in questo modulo, la data e il paese da cui arriva. L'indirizzo IP non si salva: contro gli invii a macchina se ne tiene per due giorni solo un'impronta anonima. Il modulo non usa cookie. I dettagli sono in <a href="/privacy/#segnalazioni">Privacy e cookie</a>. I campi con <span class="y">*</span> sono obbligatori.</p>
<h2>Cosa succede dopo</h2>
<p>Ogni segnalazione la legge una persona. Se il materiale rientra nel criterio di Celestiale (media culturali a rischio, media informali che testimoniano), entra in un canale con il credito a chi l'ha caricato, e la copia su archive.org lo mette al riparo. Per le rimozioni c'è la <a href="/contatti/">pagina dei contatti</a>.</p>`
write('/segnala/', page('/segnala/', 'Segnala una fonte da salvare · Celestiale', 'Conosci un canale, una playlist o un archivio italiano che rischia di sparire? Segnalalo a Celestiale.', segnala, { '@type': 'ContactPage', name: 'Segnala una fonte da salvare', url: `${SITE}/segnala/`, inLanguage: 'it', isPartOf: { '@id': `${SITE}/#website` } }))
write('/segnala/grazie/', page('/segnala/grazie/', 'Segnalazione ricevuta · Celestiale', 'La segnalazione è arrivata.', `<h1>Segnalazione ricevuta</h1>
<p>Grazie. La segnalazione è arrivata e la legge una persona. Se hai lasciato un contatto, la risposta arriva lì.</p>
<p><a href="/segnala/">Segnala un'altra fonte</a> · <a href="/#${index[0].id}">Torna in onda</a></p>`, { '@type': 'WebPage', name: 'Segnalazione ricevuta' }))
write('/segnala/errore/', page('/segnala/errore/', 'Segnalazione non inviata · Celestiale', 'La segnalazione non è partita.', `<h1>Segnalazione non inviata</h1>
<p>La segnalazione non è partita. Il campo "Cosa salvare" era vuoto o troppo lungo, oppure da questa connessione oggi sono già arrivate molte segnalazioni.</p>
<p><a href="/segnala/">Torna al modulo</a>, oppure scrivi a <a href="mailto:celestiale@stellakamikaze.org">celestiale@stellakamikaze.org</a>.</p>`, { '@type': 'WebPage', name: 'Segnalazione non inviata' }))

// Privacy e cookie: statistiche, player esterni, segnalazioni. Il sito vero ha anche un banner e le registrazioni delle sessioni,
// che non stanno in questo repo: il testo completo è su https://celestiale.org/privacy/. Chi pubblica una copia scrive il suo.
const privacy = `<h1>Privacy e cookie</h1>
<p>Aggiornata il 17 novembre 2026.</p>
<h2>Chi gestisce il sito</h2>
<p>Celestiale è un progetto personale di Federico Nejrotti, gratuito e senza pubblicità. Per domande o richieste scrivi a <a href="mailto:celestiale@stellakamikaze.org">celestiale@stellakamikaze.org</a>.</p>
<h2 id="statistiche">Statistiche delle visite</h2>
<p>Il sito conta le visite con <a href="https://plausible.io/">Plausible</a>, installato su un server in Italia gestito da Federico Nejrotti. Plausible non usa cookie e non salva niente sul tuo dispositivo: per questo il sito non ti chiede il consenso per le statistiche. Conta le pagine visitate, il sito da cui arrivi, il paese, il browser e il sistema operativo. Il tuo indirizzo IP serve solo a calcolare un codice che cambia ogni giorno, e non viene salvato.</p>
<p>La base giuridica è il legittimo interesse a misurare l'uso del sito (art. 6, par. 1, lett. f GDPR).</p>
<h2 id="player">I video in onda</h2>
<p>I video vanno in onda dentro i player di YouTube e di Vimeo, che si caricano dai loro siti, oppure come file che il tuo browser riceve direttamente da archive.org e da Wikimedia Commons. Tutti e quattro ricevono il tuo indirizzo IP, come ogni sito da cui il browser carica qualcosa. YouTube e Vimeo possono anche salvare cookie o altri dati sul tuo dispositivo, secondo le loro regole: <a href="https://policies.google.com/privacy?hl=it">privacy di Google per YouTube</a> e <a href="https://vimeo.com/privacy">privacy di Vimeo</a>. YouTube e Vimeo non passano a Celestiale nessun dato su chi guarda.</p>
<h2 id="segnalazioni">Segnalazioni</h2>
<p>Il modulo <a href="/segnala/">Segnala una fonte</a> salva in un archivio su Cloudflare quello che scrivi, la data e il paese da cui arriva la segnalazione. Il contatto è facoltativo e serve solo a risponderti. Per fermare i programmi che riempiono il modulo in automatico, il sito conta quante segnalazioni arrivano da ogni connessione: non salva l'indirizzo IP, ma un codice ricavato dall'indirizzo e dalla data, che si cancella da solo dopo due giorni. Le segnalazioni non hanno una scadenza: per cancellarne una scrivi a <a href="mailto:celestiale@stellakamikaze.org">celestiale@stellakamikaze.org</a>.</p>
<h2 id="cookie">Cookie</h2>
<p>Il sito non usa cookie suoi. I cookie dei player li salvano YouTube e Vimeo, come scritto sopra.</p>
<h2 id="dati">Chi vede i dati</h2>
<p>Le statistiche delle visite stanno su un server in Italia, e le vede solo Federico Nejrotti. Il sito passa da Cloudflare. Per esercitare i tuoi diritti (accesso, cancellazione, opposizione, revoca del consenso) scrivi a <a href="mailto:celestiale@stellakamikaze.org">celestiale@stellakamikaze.org</a>. Puoi anche presentare un reclamo al <a href="https://www.garanteprivacy.it/">Garante per la protezione dei dati personali</a>.</p>`
write('/privacy/', page('/privacy/', 'Privacy e cookie · Celestiale', 'Come Celestiale conta le visite, quali cookie usa e cosa fanno i player dei video.', privacy, { '@type': 'WebPage', name: 'Privacy e cookie', url: `${SITE}/privacy/`, inLanguage: 'it', isPartOf: { '@id': `${SITE}/#website` } }))

writeFileSync(new URL('404.html', DIST), page('/404', 'Pagina non trovata · Celestiale', 'Questa pagina non esiste.', `<h1>Pagina non trovata</h1>${onAir}`, { '@type': 'WebPage', name: 'Pagina non trovata' }))

// Home: la versione testuale sta dentro #app, Vue la sostituisce quando monta. Il JSON-LD definisce
// #website e #tv, a cui puntano le pagine dei canali.
const ld = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Celestiale', inLanguage: 'it',
      creator: { '@type': 'Person', name: 'Federico Nejrotti', url: 'https://stellakamikaze.org' } },
    { '@type': 'BroadcastService', '@id': `${SITE}/#tv`, name: 'Celestiale', url: `${SITE}/`, inLanguage: 'it',
      broadcastDisplayName: 'Celestiale', description: ABOUT[0].blocks.find((b) => b.p)?.p ?? '',
      hasBroadcastChannel: index.map((c, i) => ({ '@type': 'BroadcastChannel', name: c.name, broadcastChannelId: String(101 + i), url: `${SITE}/canali/${c.id}/` })) },
  ],
}
const home = `<main class="static">
<h1>Celestiale</h1>
${ABOUT[0].blocks.filter((b) => b.p).slice(0, 3).map((b) => `<p>${esc(b.p)}</p>`).join(String.fromCharCode(10))}
<p><a href="/#${index[0].id}">VAI IN ONDA</a></p>
<h2>Canali</h2>
<p>${esc(onAirFact)}</p>
<ul class="punti">${channels.map((c) => `<li><span class="n">${c.n}</span> <a href="/canali/${c.id}/">${esc(c.name)}</a>: ${num(c.count)} video, ${hrs(c.hours)} ore. ${esc(c.intro)}</li>`).join('')}</ul>
<h2>Il mirror</h2>
<p>${esc(mirrorFact)}</p><p><span class="n">${MIRROR_PAGE}</span> <a href="/mirror/">Avanzamento del mirror</a></p>
<h2>Pagine</h2><ul>${ABOUT.map((a) => `<li><span class="n">${a.page}</span> <a href="/${a.slug}/">${esc(a.title)}</a></li>`).join('')}<li><a href="/segnala/">Segnala una fonte</a></li></ul>
</main>`
const shell = readFileSync(new URL('index.html', DIST), 'utf8')
if (!shell.includes('<div id="app"></div>')) throw new Error('dist/index.html senza <div id="app"></div>: prerender già passato?')
writeFileSync(new URL('index.html', DIST), shell
  .replace('<div id="app"></div>', `<div id="app">${home}</div>`)
  .replace('</head>', `<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>${CSS(".static")}</style>
</head>`))

// Crawler AI: ricerca e citazione sì, addestramento no. Il materiale è di chi l'ha caricato.
const TRAINING = ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Meta-ExternalAgent', 'Bytespider', 'cohere-training-data-crawler']
writeFileSync(new URL('robots.txt', DIST), `${TRAINING.map((b) => `User-agent: ${b}`).join(String.fromCharCode(10))}
Disallow: /

User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml
`)

// llms.txt (llmstxt.org): chi è Celestiale e dove leggerlo, per i motori AI.
writeFileSync(new URL('llms.txt', DIST), `# Celestiale

> ${ABOUT[0].blocks.find((b) => b.p)?.p ?? ''}

Progetto di Federico Nejrotti (https://stellakamikaze.org). Contatti e rimozioni: celestiale@stellakamikaze.org.
Il testo completo delle pagine e dei canali: ${SITE}/llms-full.txt

## Pagine

${ABOUT.map((a) => `- [${a.title}](${SITE}/${a.slug}/)`).join(String.fromCharCode(10))}

## Canali

${index.map((c, i) => `- [${101 + i} ${c.name}](${SITE}/canali/${c.id}/): ${(CANALI[c.id] ?? '').slice(0, 200)}`).join(String.fromCharCode(10))}
`)

// llms-full.txt: il testo delle pagine 190-195 e dei canali in un file solo, sul formato di llms.txt.
const aboutText = (a) => {
  const lines = a.blocks.map((b) => b.h ? `#### ${b.h.charAt(0) + b.h.slice(1).toLowerCase()}` : b.p ? b.p : b.link ? `${b.link.t}: ${b.link.href}` : `Vai in onda: ${SITE}/#${index[0].id}`)
  if (a.page === MIRROR_PAGE) lines.push(MIRROR_INTRO, mirrorFact, ...mirror.gruppi.map((g) => `- ${groupName(g.nome)}: ${num(g.video)} video, ${hrs(g.ore)} ore`))
  return lines.join(NL + NL)
}
writeFileSync(new URL('llms-full.txt', DIST), `# Celestiale

> ${ABOUT[0].blocks.find((b) => b.p)?.p ?? ''}

Fatti principali:
- ${onAirFact}
- I canali sono sincronizzati: chi apre lo stesso canale nello stesso momento vede lo stesso video allo stesso secondo. Niente catalogo da sfogliare, niente algoritmo, niente account.
- Celestiale non ospita video: trasmette quelli che altri hanno messo in rete su YouTube, Vimeo, archive.org e Wikimedia Commons, e ogni scheda porta alla pagina originale.
- ${mirrorFact}
- Gratuito e senza pubblicità. Progetto di Federico Nejrotti (https://stellakamikaze.org). Contatti e rimozioni: celestiale@stellakamikaze.org. Segnalazioni di fonti: ${SITE}/segnala/

## Pagine

${ABOUT.map((a) => `### ${a.page} ${a.title}

URL: ${SITE}/${a.slug}/

${aboutText(a)}`).join(NL + NL)}

## Canali

${channels.map((c) => `### ${c.n} ${c.name}

URL: ${SITE}/canali/${c.id}/

${c.answer}

${c.intro}

Fonti (video, anni):
${sourcesOf(c).map(({ src, its, span }) => `- ${src}: ${its.length} video${span}`).join(NL)}`).join(NL + NL)}
`)

const day = new Date().toISOString().slice(0, 10)
const urls = ['/', ...ABOUT.map((a) => `/${a.slug}/`), '/segnala/', '/privacy/', ...index.map((c) => `/canali/${c.id}/`)]
writeFileSync(new URL('sitemap.xml', DIST), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${SITE}${u}</loc><lastmod>${day}</lastmod></url>`).join('\n')}
</urlset>
`)
console.log(`prerender: ${urls.length} pagine, sitemap.xml, robots.txt, llms.txt, llms-full.txt`)
