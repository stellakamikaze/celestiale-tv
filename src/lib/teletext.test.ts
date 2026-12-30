import { describe, expect, it } from 'vitest'
import { barLine, gridFor, headerClock, mosaicBits, mosaicRects, pad, safeHref, subpages, wrap } from './teletext'

describe('teletext', () => {
  it('subpages non spezza una voce fra due sottopagine', () => {
    const L = (t: string) => ({ segs: [{ t }] })
    const voce = (n: string) => [L(`${n}1`), L(`${n}2`), L(' ')]
    const p = subpages([...voce('a'), ...voce('b'), ...voce('c')], 5)
    expect(p.map((s) => s.map((l) => l.segs[0].t.trim()).filter(Boolean))).toEqual([['a1', 'a2', 'b1', 'b2'], ['c1', 'c2']])
    // Una voce più alta della sottopagina si spezza lo stesso, senza pagine vuote.
    expect(subpages([L('x1'), L('x2'), L('x3'), L('x4')], 3).map((s) => s.length)).toEqual([3, 1])
    // La riga doppia tiene con sé la riga vuota su cui si allunga.
    const dh = [L('t1'), L('t2'), L(' '), { segs: [{ t: 'D' }], dh: true }, L(' ')]
    expect(subpages(dh, 4).map((s) => s.length)).toEqual([3, 2])
  })

  it('safeHref lascia passare solo http(s) e mailto', () => {
    expect(safeHref('https://archive.org/details/x')).toBe('https://archive.org/details/x')
    expect(safeHref('mailto:celestiale@stellakamikaze.org')).toBe('mailto:celestiale@stellakamikaze.org')
    expect(safeHref('javascript:alert(1)')).toBeUndefined()
    expect(safeHref(' JaVaScRiPt:alert(1)')).toBeUndefined()
    expect(safeHref('data:text/html,x')).toBeUndefined()
    expect(safeHref('pagina-relativa')).toBeUndefined()
    expect(safeHref(undefined)).toBeUndefined()
  })

  it('pad taglia e completa a n caratteri', () => {
    expect(pad('Teatro', 8)).toBe('Teatro  ')
    expect(pad('Avanguardia', 4)).toBe('Avan')
    expect([...pad('città', 6)].length).toBe(6)
  })

  it('wrap va a capo per parole e tronca con i puntini', () => {
    expect(wrap('Carmelo Bene, Pinocchio, 1981', 12)).toEqual(['Carmelo', 'Bene,', 'Pinocchio,', '1981'])
    expect(wrap('Dario Fo recita e ripropone Ruzzante', 16, 2)).toEqual(['Dario Fo recita', 'e ripropone…'])
    expect(wrap('niente spazio', 10, 0)).toEqual([])
    for (const l of wrap('una parola lunghissimaaaaaaaaaaaaa qui', 10)) expect([...l].length).toBeLessThanOrEqual(10)
  })

  it('wrap taglia con i puntini una parola più lunga della riga (la data della scheda breve a 375 px)', () => {
    // 375 px: 25 colonne, " IN ONDA " e " 2019 " lasciano 9 caratteri al titolo.
    expect(wrap('BobLog 26-10-2019', 9, 2)).toEqual(['BobLog', '26-10-20…'])
    expect(wrap('26-10-2019', 9)).toEqual(['26-10-20…'])
    expect(wrap('26-10-2019', 10)).toEqual(['26-10-2019'])
  })

  it('barLine: il tasto di pausa non toglie celle al titolo della barra sul telefono', () => {
    // 375 px: 25 colonne; 320 px: 21. Il titolo si ferma prima del contatore, che sta 5 celle prima del bordo.
    expect(barLine('IL PROTOCOLLO', '192 ', '1/2', 25)).toBe(' IL PROTOCOLLO       192 ')
    expect(barLine('CONTROCULTURA · SCHEDA', '201 ', '1/3', 25)).toBe(' CONTROCULTURA…      201 ')
    expect(barLine('CELESTIALE', '190 ', '1/2', 21)).toBe(' CELESTIALE      190 ')
    for (const w of [21, 25, 26, 60]) {
      const line = barLine('TEATRO · SCHEDA E ALTRO ANCORA', '203 ', '10/12', w)
      expect([...line].length).toBe(w)
      // Il contatore "10/12" con una cella per lato occupa le celle da w-12 a w-6: il titolo finisce prima.
      expect([...line.trimEnd().replace(/ *203$/, '')].length).toBeLessThanOrEqual(w - 5 - 7)
    }
    // Senza sottopagine il titolo arriva fino al numero di pagina.
    expect(barLine('IL PROTOCOLLO', '192 ', '', 21)).toBe(' IL PROTOCOLLO   192 ')
  })

  it('mosaicBits è stabile per canale e lunga n celle', () => {
    expect(mosaicBits('teatro', 30)).toEqual(mosaicBits('teatro', 30))
    expect(mosaicBits('teatro', 30).length).toBe(30)
    expect(mosaicBits('teatro', 30)).not.toEqual(mosaicBits('movimenti', 30))
  })

  it('mosaicRects disegna esattamente le sottocelle accese', () => {
    const bits = mosaicBits('posse-punk', 40)
    const area = mosaicRects(bits).reduce((n, r) => n + r.w, 0)
    const lit = bits.reduce((n, b) => n + [...b.toString(2)].filter((c) => c === '1').length, 0)
    expect(area).toBe(lit)
    expect(mosaicRects([63])).toEqual([{ x: 0, y: 0, w: 2 }, { x: 0, y: 1, w: 2 }, { x: 0, y: 2, w: 2 }])
  })

  it("headerClock scrive giorno, data e ora all'italiana", () => {
    const ms = new Date(2026, 9, 16, 21, 43, 7).getTime()
    expect(headerClock(ms)).toEqual({ date: 'Ven 16 Ott', time: '21:43:07' })
  })

  it('gridFor: 25 righe su schermo largo, colonna ripiegata sul telefono', () => {
    const d = gridFor(1440, 900)
    expect(d).toMatchObject({ rows: 25, ch: 35, cw: 21, folded: false })
    expect(d.cols * d.cw).toBeLessThanOrEqual(1440)
    const m = gridFor(390, 844)
    expect(m.folded).toBe(true)
    expect(m).toMatchObject({ cols: 26, cw: 15, ch: 25 })
    expect(m.cols * m.cw).toBeLessThanOrEqual(390)
    expect(m.rows).toBeGreaterThanOrEqual(44)
  })
})
