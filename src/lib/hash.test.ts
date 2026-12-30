import { describe, expect, it } from 'vitest'
import { parseHash } from './hash'

const SLUGS = { 100: 'indice', 199: 'celestiale' }

describe('parseHash', () => {
  it('riconosce pagine con nome e canali', () => {
    expect(parseHash('#indice', SLUGS)).toEqual({ page: 100, sec: 0 })
    expect(parseHash('#teatro', SLUGS)).toEqual({ id: 'teatro', page: 0, sec: 1 })
    expect(parseHash('#teatro/scheda', SLUGS)).toEqual({ id: 'teatro', page: 0, sec: 2 })
    expect(parseHash('#teatro/vedi', SLUGS)).toEqual({ id: 'teatro', page: 0, sec: 3 })
  })

  it('decodifica il frammento', () => {
    expect(parseHash('#tv%2Dregistrata', SLUGS)).toEqual({ id: 'tv-registrata', page: 0, sec: 1 })
  })

  it('con un frammento mal codificato non lancia e torna in onda', () => {
    for (const bad of ['#%E0', '#%', '#teatro%ZZ/scheda']) {
      expect(parseHash(bad, SLUGS)).toEqual({ page: 0, sec: 1 })
    }
  })
})
