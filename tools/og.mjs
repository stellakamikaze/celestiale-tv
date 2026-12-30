// Immagine di condivisione: la pagina 100 vera, fotografata a 1200x630. Uso: node tools/og.mjs http://localhost:5181
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
const [base] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chrome' })
const p = await (await b.newContext({ viewport: { width: 1200, height: 630 } })).newPage()
await p.goto(`${base}/#indice`)
await p.waitForTimeout(4000)
await p.screenshot({ path: 'public/og.png' })
await b.close()
// La provenienza resta dentro il file (impeccable embed-prompt): è una schermata, non un'immagine generata.
execFileSync('sh', [process.env.IMPECCABLE || 'impeccable',  'embed-prompt', 'public/og.png', '--prompt',
  'Origine: schermata della pagina 100 di Celestiale (indice), 1200x630, generata da tools/og.mjs con Chrome headless. Nessuna generazione di immagini.'], { stdio: 'inherit' })
