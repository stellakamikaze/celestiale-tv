import { describe, expect, it } from 'vitest'
import { createFaults, FAULT_TTL_MS, retryable } from './faults'

const T0 = Date.UTC(2026, 9, 17, 20)

describe('createFaults', () => {
  it('conta i guasti dello stesso video nella finestra', () => {
    const f = createFaults()
    expect(f.fail('a', T0)).toBe(1)
    expect(f.fail('a', T0 + 6000)).toBe(2)
    expect(f.fail('b', T0 + 6000)).toBe(1)
  })

  it('dimentica i tentativi vecchi: dopo la finestra si riparte da uno', () => {
    const f = createFaults()
    f.fail('a', T0)
    expect(f.fail('a', T0 + FAULT_TTL_MS)).toBe(1)
  })

  it('un video saltato torna in palinsesto quando il salto scade', () => {
    const f = createFaults()
    f.fail('a', T0)
    f.fail('a', T0 + 6000)
    f.skip('a', T0 + 6000)
    expect([...f.skipped(T0 + 6000)]).toEqual(['a'])
    expect([...f.skipped(T0 + 6000 + FAULT_TTL_MS - 1)]).toEqual(['a'])
    expect(f.skipped(T0 + 6000 + FAULT_TTL_MS).size).toBe(0)
    // Scaduto il salto, il video ha di nuovo diritto al secondo tentativo.
    expect(f.fail('a', T0 + 6000 + FAULT_TTL_MS)).toBe(1)
  })

  it('la finestra si può accorciare', () => {
    const f = createFaults(1000)
    f.skip('a', T0)
    expect(f.skipped(T0 + 999).has('a')).toBe(true)
    expect(f.skipped(T0 + 1000).has('a')).toBe(false)
  })
})

describe('retryable', () => {
  it('al primo guasto passeggero si riprova, al secondo no', () => {
    expect(retryable('non parte', 1)).toBe(true)
    expect(retryable('media error 2', 1)).toBe(true)
    expect(retryable('non parte', 2)).toBe(false)
  })

  it('embed vietato, video rimosso o privato non si riprovano', () => {
    expect(retryable('embed non consentito', 1)).toBe(false)
    expect(retryable('video rimosso o privato', 1)).toBe(false)
  })
})
