import { describe, expect, it } from 'vitest'
import { cycleOrder, fillerFor, nextAiring, nextStart, onAir, prevStart, slotAt, startAt, upcoming } from './schedule'
import { estimateOffset } from './clock'
import type { Channel, Item } from './types'

const item = (key: string, durS: number): Item => ({
  key, src: 'file', ref: `https://x/${key}.mp4`, page: '', title: key, archive: 'test', durS,
})

const EPOCH = Date.UTC(2026, 0, 1)
const ch: Channel = {
  id: 'prova',
  name: 'Prova',
  epochMs: EPOCH,
  items: [item('a', 10), item('b', 20.5), item('c', 30), item('zero', 0)],
}
const TOTAL = 60_500

describe('slotAt', () => {
  it('è deterministico: stessa ora, stesso slot', () => {
    const t = EPOCH + 123_456_789
    expect(slotAt(ch, t)).toEqual(slotAt({ ...ch, items: [...ch.items].reverse() }, t))
  })

  it('ignora i video di durata zero', () => {
    for (let t = EPOCH; t < EPOCH + 3 * TOTAL; t += 997) {
      expect(slotAt(ch, t)!.item.key).not.toBe('zero')
    }
  })

  it('copre il ciclo senza buchi e con offset coerenti', () => {
    const order = cycleOrder(ch.id, ch.items.filter((i) => i.durS > 0), 0)
    const first = slotAt(ch, EPOCH)!
    expect(first.item.key).toBe(order[0].key)
    expect(first.offsetS).toBe(0)
    const d0 = order[0].durS * 1000
    expect(slotAt(ch, EPOCH + d0 - 1)!.item.key).toBe(order[0].key)
    expect(slotAt(ch, EPOCH + d0)!.item.key).toBe(order[1].key)
    expect(slotAt(ch, EPOCH + d0)!.offsetS).toBe(0)
    expect(slotAt(ch, EPOCH + d0 + 2500)!.offsetS).toBe(2.5)
  })

  it('cambia ordine tra un ciclo e l\'altro ma resta stabile nel ciclo', () => {
    const orders = Array.from({ length: 8 }, (_, k) => cycleOrder(ch.id, ch.items, k).map((i) => i.key).join())
    expect(new Set(orders).size).toBeGreaterThan(1)
    expect(cycleOrder(ch.id, ch.items, 5)).toEqual(cycleOrder(ch.id, ch.items, 5))
  })

  it('funziona prima dell\'epoch', () => {
    const s = slotAt(ch, EPOCH - 1)!
    expect(s.startMs).toBeLessThanOrEqual(EPOCH - 1)
    expect(s.startMs + s.item.durS * 1000).toBe(EPOCH)
  })

  it('canale vuoto → null', () => {
    expect(slotAt({ ...ch, items: [item('zero', 0)] }, EPOCH)).toBeNull()
  })
})

describe('fillerFor', () => {
  it('è deterministico, evita i video guasti e non sposta il palinsesto', () => {
    const t = EPOCH + 5_000
    const slot = slotAt(ch, t)!
    const bad = new Set([slot.item.key])
    const f1 = fillerFor(ch, slot, t, bad)!
    const f2 = fillerFor(ch, slot, t, new Set(bad))!
    expect(f1).toEqual(f2)
    expect(bad.has(f1.item.key)).toBe(false)
    expect(f1.item.key).not.toBe('zero')
    expect(f1.offsetS).toBeLessThan(f1.item.durS)
    // Lo slot successivo resta quello del palinsesto intero.
    const next = slotAt(ch, slot.startMs + slot.item.durS * 1000)!
    expect(next.startMs).toBe(slot.startMs + slot.item.durS * 1000)
  })

  it('senza alternative → null', () => {
    const solo: Channel = { ...ch, items: [item('a', 10)] }
    const s = slotAt(solo, EPOCH)!
    expect(fillerFor(solo, s, EPOCH, new Set(['a']))).toBeNull()
  })
})

describe('onAir', () => {
  const NONE = new Set<string>()
  // Uno slot con il video «c» (30 s) e il punto a 10 s dall'inizio: ne mancano 20.
  const at = (key: string) => {
    for (let t = EPOCH; ; t += 500) {
      const s = slotAt(ch, t)!
      if (s.item.key === key && s.offsetS === 0) return { slot: s, t: t + 10_000 }
    }
  }
  const { slot, t } = at('c')
  const scheduled = slotAt(ch, t)!

  it('senza guasti né fine anticipata trasmette lo slot in palinsesto', () => {
    expect(scheduled.startMs).toBe(slot.startMs)
    expect(onAir(ch, scheduled, t, NONE, null, 5000)).toEqual({ slot: scheduled, dark: false })
  })

  it('un video guasto prende il riempitivo, come fillerFor', () => {
    const bad = new Set(['c'])
    expect(onAir(ch, scheduled, t, bad, null, 5000)).toEqual({ slot: fillerFor(ch, scheduled, t, bad), dark: false })
  })

  it('un video finito prima, con tempo davanti, prende il riempitivo e non si ricarica', () => {
    const air = onAir(ch, scheduled, t, NONE, { startMs: scheduled.startMs, keys: new Set(['c']), atMs: t }, 5000)
    expect(air.dark).toBe(false)
    expect(air.slot!.item.key).not.toBe('c')
    expect(air.slot!.startMs).toBe(scheduled.startMs)
  })

  it('il riempitivo partito resta fino al confine, anche dentro gli ultimi secondi', () => {
    const ended = { startMs: scheduled.startMs, keys: new Set(['c']), atMs: t }
    const air = onAir(ch, scheduled, t, NONE, ended, 5000)
    const late = t + 17_000
    expect(onAir(ch, scheduled, late, NONE, ended, 5000)).toEqual({ slot: { ...air.slot!, offsetS: fillerFor(ch, scheduled, late, new Set(['c']))!.offsetS }, dark: false })
  })

  it('un video finito a ridosso del confine lascia il nero fino al video dopo', () => {
    const air = onAir(ch, scheduled, t, NONE, { startMs: scheduled.startMs, keys: new Set(['c']), atMs: t }, 30_000)
    expect(air).toEqual({ slot: scheduled, dark: true })
  })

  it('la fine ricordata vale solo per il suo slot', () => {
    const other = { startMs: scheduled.startMs - 1, keys: new Set(['c']), atMs: t }
    expect(onAir(ch, scheduled, t, NONE, other, 5000)).toEqual({ slot: scheduled, dark: false })
  })

  it('se finisce anche il riempitivo se ne sceglie un altro, mai uno già finito o guasto', () => {
    const bad = new Set(['c'])
    const first = fillerFor(ch, scheduled, t, bad)!
    const air = onAir(ch, scheduled, t, bad, { startMs: scheduled.startMs, keys: new Set([first.item.key]), atMs: t }, 5000)
    expect(air.dark).toBe(false)
    expect(['c', first.item.key, 'zero']).not.toContain(air.slot!.item.key)
  })

  it('senza riempitivo un video finito lascia il nero, non FUORI ONDA', () => {
    const solo: Channel = { ...ch, items: [item('a', 100)] }
    const s = slotAt(solo, EPOCH + 1000)!
    expect(onAir(solo, s, EPOCH + 1000, NONE, { startMs: s.startMs, keys: new Set(['a']), atMs: EPOCH + 1000 }, 5000)).toEqual({ slot: s, dark: true })
  })
})

describe('upcoming', () => {
  it('restituisce slot contigui', () => {
    const list = upcoming(ch, EPOCH + 7_777, 5)
    expect(list).toHaveLength(6)
    for (let i = 1; i < list.length; i++) {
      expect(list[i].startMs).toBe(list[i - 1].startMs + list[i - 1].item.durS * 1000)
      expect(list[i].offsetS).toBe(0)
    }
  })
})

describe('estimateOffset', () => {
  it('centra la misura sul secondo del server', () => {
    // Server avanti di 10 s, viaggio di 200 ms.
    expect(estimateOffset(1_000_010_000, 1_000_000_000, 1_000_000_200)).toBe(10_400)
  })
})

describe('differita', () => {
  const t = EPOCH + 987_654_321
  it('prevStart e nextStart cadono sui confini dei video', () => {
    const s = slotAt(ch, t)!
    const next = nextStart(ch, t)
    expect(next).toBe(s.startMs + s.item.durS * 1000)
    expect(slotAt(ch, next)!.offsetS).toBe(0)
    const prev = prevStart(ch, t)
    expect(slotAt(ch, prev)!.offsetS).toBe(0)
    expect(nextStart(ch, prev)).toBe(s.startMs)
    expect(startAt(ch, t)).toBe(s.startMs)
  })

  it('nextAiring trova una messa in onda vera del video chiesto', () => {
    for (const key of ['a', 'b', 'c']) {
      const at = nextAiring(ch, key, t, 10 * TOTAL)!
      expect(at).not.toBeNull()
      const s = slotAt(ch, at)!
      expect(s.item.key).toBe(key)
      expect(s.offsetS).toBe(0)
      // È la prima: dopo `t` nessuna messa in onda di `key` finisce prima di questa.
      expect(at + s.item.durS * 1000).toBeGreaterThan(t)
      for (let u = t; u < at; u += 500) expect(slotAt(ch, u)!.item.key === key && slotAt(ch, u)!.startMs !== at).toBe(false)
    }
  })

  it('nextAiring dà null fuori orizzonte o per un video che non c’è', () => {
    expect(nextAiring(ch, 'zero', t, 10 * TOTAL)).toBeNull()
    expect(nextAiring(ch, 'nessuno', t, 10 * TOTAL)).toBeNull()
  })
})
