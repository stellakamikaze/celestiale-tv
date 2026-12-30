// Il proxy delle visite: /api/e accetta solo eventi piccoli e di celestiale.org.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker from './index.js'

const env = { ASSETS: { fetch: vi.fn(async () => new Response('asset')) } }
let upstream

beforeEach(() => {
  upstream = vi.fn(async () => new Response(null, { status: 202 }))
  vi.stubGlobal('fetch', upstream)
})
afterEach(() => vi.unstubAllGlobals())

const event = { n: 'pageview', v: 33, u: 'https://celestiale.org/', d: 'celestiale.org', r: null }

function post(body, headers = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return new Request('https://celestiale.org/api/e', {
    method: 'POST',
    headers: { 'content-type': 'text/plain', 'content-length': String(new TextEncoder().encode(text).length), ...headers },
    body: text,
  })
}

describe('/api/e', () => {
  it('inoltra un evento di celestiale.org, col JSON rimesso in stringa', async () => {
    const res = await worker.fetch(post(` ${JSON.stringify(event)}\n`), env)
    expect(res.status).toBe(202)
    expect(upstream).toHaveBeenCalledTimes(1)
    const [url, init] = upstream.mock.calls[0]
    expect(url).toBe('https://plausible.example.org/api/event')
    expect(init.body).toBe(JSON.stringify(event))
  })

  it('accetta anche il campo domain', async () => {
    const { d: _d, ...rest } = event
    const res = await worker.fetch(post({ ...rest, domain: 'celestiale.org' }), env)
    expect(res.status).toBe(202)
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('senza content-length risponde 413 e non legge il body', async () => {
    const req = post(event)
    req.headers.delete('content-length')
    const text = vi.spyOn(req, 'text')
    const res = await worker.fetch(req, env)
    expect(res.status).toBe(413)
    expect(text).not.toHaveBeenCalled()
    expect(upstream).not.toHaveBeenCalled()
  })

  it('con content-length oltre 4000 risponde 413 e non legge il body', async () => {
    const req = post(event, { 'content-length': '4001' })
    const text = vi.spyOn(req, 'text')
    const res = await worker.fetch(req, env)
    expect(res.status).toBe(413)
    expect(text).not.toHaveBeenCalled()
    expect(upstream).not.toHaveBeenCalled()
  })

  it('un body più lungo del content-length dichiarato non passa', async () => {
    const big = { ...event, u: 'https://celestiale.org/#' + 'x'.repeat(5000) }
    const res = await worker.fetch(post(big, { 'content-length': '100' }), env)
    expect(res.status).toBe(413)
    expect(upstream).not.toHaveBeenCalled()
  })

  it('un evento di un altro dominio risponde 400', async () => {
    for (const body of [{ ...event, d: 'altro.example' }, { n: 'pageview', u: 'https://x/' }, { ...event, d: undefined, domain: 'evil.example' }]) {
      const res = await worker.fetch(post(body), env)
      expect(res.status).toBe(400)
    }
    expect(upstream).not.toHaveBeenCalled()
  })

  it('un body che non è un oggetto JSON risponde 400', async () => {
    for (const body of ['non json', '[1,2]', 'null', '"celestiale.org"']) {
      const res = await worker.fetch(post(body), env)
      expect(res.status).toBe(400)
    }
    expect(upstream).not.toHaveBeenCalled()
  })

  it('solo POST', async () => {
    const res = await worker.fetch(new Request('https://celestiale.org/api/e'), env)
    expect(res.status).toBe(405)
  })

  it('le risposte del Worker portano nosniff', async () => {
    for (const req of [post(event), post({ ...event, d: 'x' }), new Request('https://celestiale.org/api/e')]) {
      const res = await worker.fetch(req, env)
      expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    }
  })
})

describe('le altre pagine', () => {
  it('le serve ASSETS, senza chiamate fuori', async () => {
    const res = await worker.fetch(new Request('https://celestiale.org/guida/'), env)
    expect(await res.text()).toBe('asset')
    expect(upstream).not.toHaveBeenCalled()
  })
})
