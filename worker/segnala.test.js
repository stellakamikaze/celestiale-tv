import { describe, expect, it } from 'vitest'
import { LIMITS, parse, segnala } from './segnala.js'

const fd = (o) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}

// KV finto in memoria, come il binding SEGNALAZIONI.
const kv = () => {
  const m = new Map()
  return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) }
}
const post = (o, ip = '1.2.3.4') => new Request('https://celestiale.org/api/segnala', { method: 'POST', body: fd(o), headers: { 'cf-connecting-ip': ip } })
const saved = (env) => [...env.SEGNALAZIONI.m.keys()].filter((k) => k.startsWith('s:'))

describe('segnalazioni', () => {
  it('parse vuole almeno cosa salvare e rispetta i limiti', () => {
    expect(parse(fd({ cosa: 'https://youtube.com/@bazproject' })).errors).toEqual([])
    expect(parse(fd({ cosa: '  ' })).errors).toEqual(['cosa'])
    expect(parse(fd({ cosa: 'ok ok', perche: 'x'.repeat(LIMITS.perche + 1) })).errors).toEqual(['perche'])
    expect(parse(fd({ cosa: 'ok ok', sito: 'spam' })).trappola).toBe(true)
  })

  it('una segnalazione buona si salva e porta alla pagina di grazie', async () => {
    const env = { SEGNALAZIONI: kv() }
    const r = await segnala(post({ cosa: 'https://youtube.com/@radiocittadelcapo', perche: 'la radio non esiste più' }), env)
    expect(r.status).toBe(303)
    expect(r.headers.get('location')).toBe('https://celestiale.org/segnala/grazie/')
    const keys = saved(env)
    expect(keys).toHaveLength(1)
    const rec = JSON.parse(env.SEGNALAZIONI.m.get(keys[0]))
    expect(rec.cosa).toBe('https://youtube.com/@radiocittadelcapo')
    expect(JSON.stringify(rec)).not.toContain('1.2.3.4')
  })

  it('il campo trappola non salva niente ma risponde come a una persona', async () => {
    const env = { SEGNALAZIONI: kv() }
    const r = await segnala(post({ cosa: 'https://spam.example', sito: 'http://x' }), env)
    expect(r.headers.get('location')).toBe('https://celestiale.org/segnala/grazie/')
    expect(saved(env)).toHaveLength(0)
  })

  it('campo obbligatorio vuoto, metodo sbagliato e troppe segnalazioni', async () => {
    const env = { SEGNALAZIONI: kv() }
    expect((await segnala(post({ cosa: '' }), env)).headers.get('location')).toBe('https://celestiale.org/segnala/errore/')
    expect((await segnala(new Request('https://celestiale.org/api/segnala'), env)).status).toBe(405)
    for (let i = 0; i < 20; i++) await segnala(post({ cosa: `video ${i}` }, '9.9.9.9'), env)
    expect((await segnala(post({ cosa: 'ventunesima' }, '9.9.9.9'), env)).headers.get('location')).toBe('https://celestiale.org/segnala/errore/')
    expect(saved(env)).toHaveLength(20)
  })
})
