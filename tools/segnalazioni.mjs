// Legge le segnalazioni arrivate da celestiale.org/segnala/ (KV SEGNALAZIONI, worker/segnala.js).
// Uso: npm run segnalazioni [-- --dal 2026-10-17]  · stampa le più recenti per prime.
import { execFileSync } from 'node:child_process'

const dal = process.argv.includes('--dal') ? process.argv[process.argv.indexOf('--dal') + 1] : ''
const wrangler = (...args) => execFileSync('npx', ['wrangler', 'kv', ...args, '--binding', 'SEGNALAZIONI', '--remote'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] })

const keys = JSON.parse(wrangler('key', 'list', '--prefix', `s:${dal}`)).map((k) => k.name).sort().reverse()
console.log(`${keys.length} segnalazioni${dal ? ` dal ${dal}` : ''}\n`)
for (const k of keys) {
  const s = JSON.parse(wrangler('key', 'get', `"${k}"`))
  const ora = new Date(s.quando).toLocaleString('it-IT', { timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'short' })
  console.log(`${ora}${s.paese ? ` · ${s.paese}` : ''}${s.contatto ? ` · contatto: ${s.contatto}` : ''}`)
  console.log(`  cosa:   ${s.cosa}`)
  if (s.perche) console.log(`  perché: ${s.perche}`)
  if (s.altri) console.log(`  altri:  ${s.altri}`)
  console.log('')
}
