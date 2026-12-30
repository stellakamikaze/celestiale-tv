// Verifica end-to-end con Chrome headless.
// Uso: node --experimental-strip-types tools/sync-test.mjs <url-base> <canale> [<canale> ...] [--shots <cartella>]
//   sincronia: due pagine aperte a 5 s di distanza mostrano lo stesso video, scarto < 2 s
//   salto: un canale finto con tre video inesistenti e uno vero: il riempitivo arriva al video vero
//   copia: un video YouTube inesistente con la copia su archive.org: lo slot resta suo e va in onda la copia
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { cycleOrder } from '../src/lib/schedule.ts'

const args = process.argv.slice(2)
const shotsAt = args.indexOf('--shots')
const shots = shotsAt >= 0 ? args.splice(shotsAt, 2)[1] : null
const [base, ...channels] = args
if (shots) mkdirSync(shots, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const state = (page) => page.evaluate(() => window.__celestiale ?? null)

async function open(hash, setup) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 1100 } })
  const page = await ctx.newPage()
  page.on('console', (m) => m.text().startsWith('[celestiale]') && console.log('   ', m.text()))
  if (setup) await setup(page)
  await page.goto(`${base}/?debug#${hash}`)
  return page
}

async function waitPlaying(page, ms = 45000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const s = await state(page)
    if (s && s.playerTime != null) return s
    await sleep(500)
  }
  throw new Error(`non parte entro ${ms / 1000} s: ${JSON.stringify(await state(page))}`)
}

let failed = 0
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`)
  if (!ok) failed++
}

for (const ch of channels) {
  try {
    const a = await open(ch)
    await waitPlaying(a)
    await sleep(5000)
    const b = await open(ch)
    await waitPlaying(b)
    await sleep(8000) // oltre la finestra di grazia del correttore di deriva
    const [sa, sb] = await Promise.all([state(a), state(b)])
    const gap = Math.abs(sa.playerTime - sb.playerTime)
    check(sa.key === sb.key, `${ch}: stesso video (${sa.key})`)
    check(gap < 2, `${ch}: scarto ${gap.toFixed(2)} s tra le due pagine`)
    check(Math.abs(sa.playerTime - sa.offsetS) < 2, `${ch}: player a ${sa.playerTime.toFixed(1)} s, palinsesto a ${sa.offsetS.toFixed(1)} s`)
    if (shots) await a.screenshot({ path: `${shots}/${ch}.png` })
    await a.context().close()
    await b.context().close()
  } catch (e) {
    check(false, `${ch}: ${e.message}`)
  }
}

// Salto: tre ID YouTube inesistenti e un file vero. Il file è la copia di Celestiale su archive.org
// (Lou X a Telenorba): niente banda di UbuWeb per i test.
const LOUX = 'https://archive.org/download/youtube-y3ZtpfQH_Yo/y3ZtpfQH_Yo.ia.mp4'
const real = {
  key: 'ia:youtube-y3ZtpfQH_Yo', src: 'file', ref: LOUX,
  page: 'https://archive.org/details/youtube-y3ZtpfQH_Yo', title: 'Lou X a Telenorba', archive: 'test', durS: 837,
}
const fake = (n) => ({ key: `yt:fake${n}`, src: 'youtube', ref: `AAAAAAAAAA${n}`, page: '', title: `finto ${n}`, archive: 'test', durS: 420 })
const fintoItems = [fake(1), fake(2), fake(3), real]
// Scelgo un id di canale per cui il video vero è l'ultimo del ciclo: i tre finti vanno in onda prima.
const fintoId = Array.from({ length: 200 }, (_, i) => `finto${i}`)
  .find((id) => cycleOrder(id, fintoItems, 0).at(-1).key === real.key)
const finto = { id: fintoId, name: 'Finto', epochMs: Date.now() - 1000, items: fintoItems }
try {
  const p = await open(fintoId, async (page) => {
    await page.route('**/channels/index.json', (r) => r.fulfill({ json: [{ id: fintoId, name: 'Finto', count: 4, hours: 0.5 }] }))
    await page.route(`**/channels/${fintoId}.json`, (r) => r.fulfill({ json: finto }))
  })
  const s = await waitPlaying(p, 60000)
  // Il primo slot è finto: deve finire scartato e coperto dal riempitivo, che alla fine è il video vero.
  check(s.key === real.key && s.skipped.length >= 1, `salto: arriva al video vero dopo ${s.skipped.length} finti (${s.skipped.join(', ') || 'nessuno in onda'})`)
  if (shots) await p.screenshot({ path: `${shots}/salto.png` })
} catch (e) {
  check(false, `salto: ${e.message}`)
}

// Copia: l'originale YouTube non esiste, la copia su archive.org sì.
const orphan = {
  key: 'yt:orfano', src: 'youtube', ref: 'AAAAAAAAAA9', page: '', title: 'originale sparito', archive: 'test', durS: 837,
  mirror: { ref: LOUX, page: 'https://archive.org/details/youtube-y3ZtpfQH_Yo' },
}
const copia = { id: 'copia', name: 'Copia', epochMs: Date.now() - 1000, items: [orphan] }
try {
  const p = await open('copia', async (page) => {
    await page.route('**/channels/index.json', (r) => r.fulfill({ json: [{ id: 'copia', name: 'Copia', count: 1, hours: 0.2 }] }))
    await page.route('**/channels/copia.json', (r) => r.fulfill({ json: copia }))
  })
  const s = await waitPlaying(p, 60000)
  const src = await p.evaluate(() => document.querySelector('video')?.currentSrc ?? '')
  check(s.key === orphan.key && s.copy && s.skipped.length === 0 && src === LOUX,
    `copia: lo slot resta a ${s.key}, in onda la copia (${src.split('/').pop()}), saltati ${s.skipped.length}`)
  check(Math.abs(s.playerTime - s.offsetS) < 3, `copia: player a ${s.playerTime.toFixed(1)} s, palinsesto a ${s.offsetS.toFixed(1)} s`)
  if (shots) await p.screenshot({ path: `${shots}/copia.png` })
} catch (e) {
  check(false, `copia: ${e.message}`)
}

// Guasti del file: un mirror che risponde 500 (archive.org, 18/10/2026) e uno che non risponde mai.
// In tutti e due i casi il player riprova una volta e poi lo slot passa al riempitivo, il video vero.
for (const [nome, guasto] of [
  ['500', (r) => r.fulfill({ status: 500, body: 'errore' })],
  ['stallo', () => {}],
]) {
  const rotto = { key: `ia:rotto-${nome}`, src: 'file', ref: `https://archive.org/download/rotto-${nome}/rotto.mp4`, page: '', title: `rotto ${nome}`, archive: 'test', durS: 900 }
  const items = [rotto, real]
  const id = Array.from({ length: 200 }, (_, i) => `guasto${nome}${i}`).find((c) => cycleOrder(c, items, 0)[0].key === rotto.key)
  const ch = { id, name: 'Guasto', epochMs: Date.now() - 1000, items }
  try {
    const p = await open(id, async (page) => {
      await page.route('**/channels/index.json', (r) => r.fulfill({ json: [{ id, name: 'Guasto', count: 2, hours: 0.5 }] }))
      await page.route(`**/channels/${id}.json`, (r) => r.fulfill({ json: ch }))
      await page.route(`**/rotto-${nome}/**`, guasto)
    })
    const s = await waitPlaying(p, 150000) // stallo: due attese da STALL_FILE_MS più la pausa prima del secondo tentativo
    check(s.key === real.key && s.skipped.includes(rotto.key), `${nome}: dopo il file rotto va in onda ${s.key} (saltati ${s.skipped.join(', ') || 'nessuno'})`)
    await p.context().close()
  } catch (e) {
    check(false, `${nome}: ${e.message}`)
  }
}

await browser.close()
console.log(failed ? `${failed} FAIL` : 'tutto verde')
process.exit(failed ? 1 : 0)
