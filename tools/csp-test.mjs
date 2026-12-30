// Prova degli header di sicurezza (public/_headers) con Chrome headless: un canale YouTube e uno di file
// vanno in onda senza violazioni della CSP, e la pagina del mirror interroga archive.org. Prima, i codici delle risposte.
// Uso: npm run build && npx wrangler dev --port 8799 --local-protocol https
//      poi NODE_TLS_REJECT_UNAUTHORIZED=0 node tools/csp-test.mjs https://127.0.0.1:8799
// In locale serve https: wrangler dev passa al Worker l'host della route (celestiale.org), e su http il Worker
// risponde col redirect a https.
// Vimeo non si prova qui: in headless Cloudflare mette una verifica anti-bot nel player.
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'https://127.0.0.1:8799'
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`)
  if (!ok) failed++
}

// Risposte: il routing è a hash, quindi un percorso che non esiste è 404 (not_found_handling "404-page"),
// mentre la home e i JSON veri restano 200.
for (const [path, status, type] of [['/', 200, 'text/html'], ['/channels/index.json', 200, 'application/json'],
  ['/channels/teatro.json', 200, 'application/json'], ['/qualcosa', 404, ''],
  ['/teatro/scheda', 404, ''], ['/channels/inesistente.json', 404, ''], ['/_headers', 404, '']]) {
  const res = await fetch(base + path)
  const got = res.headers.get('content-type') ?? ''
  check(res.status === status && got.includes(type), `GET ${path}: ${res.status} ${got || '-'} (atteso ${status} ${type || '-'})`)
}

// Un video vero per tipo: YouTube dal canale teatro, il file è la copia di Celestiale su archive.org (non UbuWeb).
const YT = { key: 'yt:s038fxc3qRs', src: 'youtube', ref: 's038fxc3qRs', page: 'https://www.youtube.com/watch?v=s038fxc3qRs', title: 'prova YouTube', archive: 'test', durS: 600 }
const FILE = {
  key: 'ia:youtube-y3ZtpfQH_Yo', src: 'file', ref: 'https://archive.org/download/youtube-y3ZtpfQH_Yo/y3ZtpfQH_Yo.ia.mp4',
  page: 'https://archive.org/details/youtube-y3ZtpfQH_Yo', title: 'prova file', archive: 'test', durS: 837,
}

async function open(hash, items) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 1100 }, ignoreHTTPSErrors: true })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => /Content Security Policy|Refused to/.test(m.text()) && errors.push(m.text().slice(0, 200)))
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`))
  // securitypolicyviolation arriva anche per le violazioni che la console non stampa.
  await page.addInitScript(() => {
    window.__csp = []
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.effectiveDirective} ${e.blockedURI}`))
  })
  if (items) {
    const id = hash
    await page.route('**/channels/index.json', (r) => r.fulfill({ json: [{ id, name: id, count: items.length, hours: 1 }] }))
    await page.route(`**/channels/${id}.json`, (r) => r.fulfill({ json: { id, name: id, epochMs: Date.now() - 1000, items } }))
  }
  const res = await page.goto(`${base}/?debug#${hash}`)
  // La CSP è effettiva dal 19/11/2026 (public/_headers). Il ripiego legge anche una CSP rimessa in Report-Only.
  const h = res.headers()
  return { page, errors, csp: h['content-security-policy'] ?? h['content-security-policy-report-only'] ?? '' }
}

async function waitPlaying(page, ms = 60000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const s = await page.evaluate(() => window.__celestiale ?? null)
    if (s && s.playerTime != null && s.playerTime > 0.5) return s
    await sleep(500)
  }
  console.log('    stato:', JSON.stringify(await page.evaluate(() => window.__celestiale ?? null)).slice(0, 300))
  return null
}

for (const [name, item] of [['youtube', YT], ['file', FILE]]) {
  const { page, errors, csp } = await open(`prova-${name}`, [item])
  check(csp.includes("default-src 'self'"), `${name}: la pagina arriva con la CSP`)
  const s = await waitPlaying(page)
  await sleep(3000)
  const violations = [...(await page.evaluate(() => window.__csp)), ...errors]
  const where = name === 'youtube'
    ? await page.evaluate(() => document.querySelector('iframe')?.src.split('?')[0] ?? '')
    : await page.evaluate(() => document.querySelector('video')?.currentSrc ?? '')
  check(!!s && s.key === item.key, `${name}: in onda ${s?.key ?? 'niente'} a ${s?.playerTime?.toFixed(1) ?? '-'} s (${where})`)
  check(violations.length === 0, `${name}: violazioni CSP ${violations.length}${violations.length ? ' «' + violations.join(' | ').slice(0, 400) + '»' : ''}`)
  check(await page.evaluate(() => document.fonts.check('16px Bedstead') || [...document.fonts].some((f) => f.status === 'loaded')), `${name}: il font si carica`)
  await page.context().close()
}

// Un canale vero, così com'è in public/channels, e la pagina del mirror (fetch su archive.org).
for (const hash of ['teatro', 'mirror']) {
  const { page, errors } = await open(hash)
  const s = await waitPlaying(page)
  if (hash === 'mirror') await sleep(6000)
  const violations = [...(await page.evaluate(() => window.__csp)), ...errors]
  const text = hash === 'mirror' ? await page.evaluate(() => document.body.innerText) : ''
  check(!!s, `${hash}: in onda ${s?.key ?? 'niente'}`)
  if (hash === 'mirror') check(/\d+\s*cop|copi/i.test(text), `mirror: la pagina mostra le copie contate da archive.org`)
  check(violations.length === 0, `${hash}: violazioni CSP ${violations.length}${violations.length ? ' «' + violations.join(' | ').slice(0, 400) + '»' : ''}`)
  await page.context().close()
}

await browser.close()
console.log(failed ? `${failed} FAIL` : 'tutto verde')
process.exit(failed ? 1 : 0)
