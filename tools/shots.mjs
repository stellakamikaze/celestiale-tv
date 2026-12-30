// Schermate di revisione di tutte le pagine, desktop 1440x900 e telefono 390x844, con gli errori di console.
// Uso: node tools/shots.mjs http://localhost:5181 <canale> <cartella>
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const [base, channel = 'teatro', out = 'schermate'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] })

const PAGES = [
  ['canale', channel],
  ['scheda', `${channel}/scheda`],
  ['vedi', `${channel}/vedi`],
  ['indice', 'indice'],
  ['home', ''],
  ['prima', 'prima-quelli-italiani'],
  ['protocollo', 'protocollo'],
  ['fonti', 'fonti'],
  ['mirror', 'mirror'],
  ['contatti', 'contatti'],
]
const VIEWS = [['desktop', { width: 1440, height: 900 }, false], ['mobile', { width: 390, height: 844 }, true]]
let errors = 0

const shoot = async (name, hash, viewport, mobile, wait, after) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile })
  const page = await ctx.newPage()
  const errs = []
  page.on('pageerror', (e) => errs.push(e.message))
  page.on('console', (m) => /Vue warn|Uncaught/.test(m.text()) && errs.push(m.text().slice(0, 120)))
  await page.goto(hash ? `${base}/?debug#${hash}` : `${base}/?debug`)
  await page.waitForTimeout(wait)
  if (after) await after(page)
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: mobile })
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  if (errs.length || wide) errors++
  console.log(`${name}: errori ${errs.length}${errs[0] ? ' «' + errs[0] + '»' : ''} · scroll orizzontale ${wide}`)
  await ctx.close()
}

for (const [view, vp, mobile] of VIEWS) {
  for (const [name, hash] of PAGES) await shoot(`${view}-${name}`, hash, vp, mobile, 8000)
  await shoot(`${view}-differita`, channel, vp, mobile, 8000, async (p) => {
    await p.evaluate(() => { window.__celestialeShift?.(-754000); window.__celestialeWake?.() })
    await p.waitForTimeout(8000)
    await p.evaluate(() => window.__celestialeWake?.())
  })
}
await shoot('desktop-mix', channel, VIEWS[0][1], false, 8000, async (p) => { await p.keyboard.press('x'); await p.waitForTimeout(800) })
await shoot('mobile-mix', channel, VIEWS[1][1], true, 8000, async (p) => { await p.keyboard.press('x'); await p.waitForTimeout(800) })
await shoot('mobile-blocked', channel, VIEWS[1][1], true, 6000, async (p) => { await p.evaluate(() => window.__celestialeBlock?.()); await p.waitForTimeout(300) })
await browser.close()
console.log(errors ? `PAGINE CON PROBLEMI: ${errors}` : 'tutte le pagine pulite')
process.exit(errors ? 1 : 0)
