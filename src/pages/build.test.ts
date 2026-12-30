import { describe, expect, it, vi } from 'vitest'
import { aboutLines, mirrorLines, parseMirrorLive, progressLine, type MirrorQueue } from './build'
import { subpages } from '../lib/teletext'

const text = (l: { segs: { t: string }[] }) => l.segs.map((s) => s.t).join('')

describe('home (190)', () => {
  it('il tasto VAI IN ONDA è una riga doppia su rosso, nella prima sottopagina, e chiama goLive', () => {
    const go = vi.fn()
    const lines = aboutLines(190, 40, go)
    const i = lines.findIndex((l) => l.act)
    expect(i).toBeGreaterThan(0)
    expect(i).toBeLessThan(12)
    expect(lines[i]).toMatchObject({ bg: 'red', dh: true })
    expect(text(lines[i])).toContain('VAI IN ONDA')
    expect([...text(lines[i])].length).toBe(40)
    // La riga sotto è vuota: la riga doppia ci si allunga sopra.
    expect(text(lines[i + 1]).trim()).toBe('')
    lines[i].act!()
    expect(go).toHaveBeenCalledOnce()
  })

  it('il tasto cade nella prima sottopagina anche con 6 righe sotto il cielo (1440x900: 66 colonne, paragrafo su 4 righe)', () => {
    const first = (lines: ReturnType<typeof aboutLines>, h: number) => subpages(lines, h)[0]
    // Con spazio: la riga vuota fra paragrafo e tasto resta.
    const roomy = aboutLines(190, 69, () => {}, 6)
    const r = roomy.findIndex((l) => l.act)
    expect(text(roomy[r - 1]).trim()).toBe('')
    expect(first(roomy, 6)).toContain(roomy[r])
    // Stretto: la riga vuota sopra si toglie, il paragrafo resta intero.
    const tight = aboutLines(190, 66, () => {}, 6)
    const t = tight.findIndex((l) => l.act)
    expect(t).toBe(4)
    expect(first(tight, 6)).toContain(tight[t])
    expect(tight.slice(0, t).map(text).join(' ')).toContain('video dei movimenti.')
  })

  it('le altre pagine del progetto non hanno il tasto', () => {
    for (const p of [191, 192, 193, 195]) expect(aboutLines(p, 40, () => {}).some((l) => l.act)).toBe(false)
  })
})

describe('mirror (194)', () => {
  const queue: MirrorQueue = {
    aggiornato: '16/10/2026',
    totale: { video: 200, ore: 50 },
    gruppi: [{ nome: 'concerti', video: 150, ore: 40 }, { nome: 'ubuweb', video: 50, ore: 10 }],
  }
  const docs = [
    { identifier: 'youtube-a', title: 'Lou X a Telenorba', subject: 'celestiale;concerti;italia', addeddate: '2026-10-16T10:00:00Z' },
    { identifier: 'youtube-b', title: 'Secondo', subject: ['celestiale', 'concerti', 'italia'], addeddate: '2026-10-17T02:00:00Z' },
    { identifier: 'celestiale-ubuweb-x', title: 'Stricnina - da UbuWeb', subject: 'celestiale;ubuweb;avanguardia;italia', addeddate: '2026-10-17T03:00:00Z' },
  ]

  it('conta per gruppo, mette in testa l\'ultimo copiato e scrive la percentuale', () => {
    const live = parseMirrorLive(docs, ['concerti', 'ubuweb'], 0)
    expect(live.copiati).toBe(3)
    expect(live.perGruppo).toEqual({ concerti: 2, ubuweb: 1 })
    expect(live.ultimi[0].id).toBe('celestiale-ubuweb-x')
    const lines = mirrorLines(queue, live, 40).map(text)
    expect(lines.some((l) => l.includes('3 di 200 video copiati') && l.includes('1,5%'))).toBe(true)
    expect(lines.some((l) => l.startsWith('Concerti') && l.endsWith('2/150'))).toBe(true)
    expect(lines.some((l) => l.startsWith('UbuWeb') && l.endsWith('1/50'))).toBe(true)
    // Sul telefono (26 celle) la percentuale va a capo invece di uscire dalla riga.
    const narrow = mirrorLines({ ...queue, totale: { video: 1762, ore: 491.7 } }, live, 26).map(text)
    for (const l of narrow) expect([...l].length).toBeLessThanOrEqual(26)
    expect(narrow).toContain('0,1%')
  })

  it('senza archive.org restano i totali della coda', () => {
    const lines = mirrorLines(queue, 'errore', 40).map(text)
    expect(lines.some((l) => l.includes('200 video da copiare'))).toBe(true)
    expect(mirrorLines({ ...queue, totale: { video: 1762, ore: 491.7 } }, 'errore', 40).map(text).some((l) => l.includes('1.762 video da copiare, 492 ore'))).toBe(true)
    expect(lines.join(' ')).toContain('archive.org non risponde')
  })

  it('la riga di avanzamento è a celle intere e lunga quanto la pagina', () => {
    const l = progressLine(3, 200, 40)
    expect(l.segs.map((s) => s.t.length)).toEqual([1, 39])
    expect(progressLine(1, 2000, 40).segs[0].t.length).toBe(1)
    expect(progressLine(0, 0, 10).segs.map((s) => s.t.length)).toEqual([0, 10])
  })
})
