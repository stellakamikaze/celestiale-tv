import type { Channel, Item, Slot } from './types'

// Il palinsesto è una funzione pura dell'ora: (ora - epoch) cade in un ciclo k,
// il ciclo k è la lista del canale mescolata col seme (canale, k), e dentro il
// ciclo si scorre fino al video in onda. Chiunque, ovunque, ottiene lo stesso slot.

function hash32(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function durMs(item: Item): number {
  return Math.round(item.durS * 1000)
}

export function cycleOrder(channelId: string, items: Item[], cycle: number): Item[] {
  const sorted = [...items].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const rand = mulberry32(hash32(`${channelId}#${cycle}`))
  for (let i = sorted.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[sorted[i], sorted[j]] = [sorted[j], sorted[i]]
  }
  return sorted
}

function playable(channel: Channel, skip: ReadonlySet<string> = new Set()): Item[] {
  return channel.items.filter((it) => durMs(it) > 0 && !skip.has(it.key))
}

/** Lo slot in onda all'istante `atMs`, oppure null se il canale è vuoto. */
export function slotAt(channel: Channel, atMs: number): Slot | null {
  const items = playable(channel)
  const total = items.reduce((s, it) => s + durMs(it), 0)
  if (total === 0) return null
  const elapsed = atMs - channel.epochMs
  const cycle = Math.floor(elapsed / total)
  let pos = elapsed - cycle * total
  let start = channel.epochMs + cycle * total
  for (const item of cycleOrder(channel.id, items, cycle)) {
    const d = durMs(item)
    if (pos < d) return { item, startMs: start, offsetS: pos / 1000 }
    pos -= d
    start += d
  }
  // Irraggiungibile: pos < total per costruzione.
  return null
}

/**
 * Il riempitivo per uno slot il cui video non si riproduce. Il palinsesto non cambia:
 * il resto della programmazione resta allineato con chi quel video lo vede. La scelta
 * dipende solo dallo slot, quindi chi ha lo stesso guasto vede lo stesso riempitivo.
 */
export function fillerFor(
  channel: Channel,
  slot: Slot,
  atMs: number,
  bad: ReadonlySet<string>,
): Slot | null {
  const pool = playable(channel, bad)
    .filter((it) => it.key !== slot.item.key)
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  if (!pool.length) return null
  const rand = mulberry32(hash32(`${slot.item.key}#${slot.startMs}`))
  const item = pool[Math.floor(rand() * pool.length)]
  const into = (atMs - slot.startMs) / 1000
  return { item, startMs: slot.startMs, offsetS: into % item.durS }
}

/** I video finiti prima della durata in catalogo dentro lo slot che comincia a `startMs`; `atMs` è l'ora dell'ultima fine. */
export interface Ended {
  startMs: number
  keys: ReadonlySet<string>
  atMs: number
}

/**
 * Ciò che si trasmette nello slot in palinsesto: il suo video, oppure il riempitivo se il video
 * è guasto (`bad`) o è già finito (`ended`), così non si ricarica oltre la fine. Un video finito
 * a meno di `tailMs` dal confine non ha riempitivo: resta il nero fino al video dopo (`dark`).
 * Conta l'ora della fine, non quella di adesso: un riempitivo partito resta fino al confine.
 */
export function onAir(
  channel: Channel,
  scheduled: Slot,
  atMs: number,
  bad: ReadonlySet<string>,
  ended: Ended | null,
  tailMs: number,
): { slot: Slot | null; dark: boolean } {
  const here = ended && ended.startMs === scheduled.startMs && ended.keys.size ? ended : null
  const key = scheduled.item.key
  if (!bad.has(key) && !here?.keys.has(key)) return { slot: scheduled, dark: false }
  if (!here) return { slot: fillerFor(channel, scheduled, atMs, bad), dark: false }
  const left = scheduled.startMs + durMs(scheduled.item) - here.atMs
  const filler = left < tailMs ? null : fillerFor(channel, scheduled, atMs, new Set([...bad, ...here.keys]))
  return filler ? { slot: filler, dark: false } : { slot: scheduled, dark: true }
}

/** Lo slot in onda e i `count` successivi, per la guida. */
export function upcoming(
  channel: Channel,
  atMs: number,
  count: number,
): Slot[] {
  const out: Slot[] = []
  let t = atMs
  for (let i = 0; i <= count; i++) {
    const s = slotAt(channel, t)
    if (!s) break
    out.push(i === 0 ? s : { ...s, offsetS: 0 })
    t = s.startMs + durMs(s.item)
  }
  return out
}

/** Inizio del video in onda all'istante `atMs`, o `atMs` se il canale è vuoto. */
export function startAt(channel: Channel, atMs: number): number {
  return slotAt(channel, atMs)?.startMs ?? atMs
}

/** Inizio del video precedente a quello in onda all'istante `atMs`. */
export function prevStart(channel: Channel, atMs: number): number {
  const s = slotAt(channel, atMs)
  if (!s) return atMs
  return slotAt(channel, s.startMs - 1)?.startMs ?? s.startMs
}

/** Inizio del video successivo a quello in onda all'istante `atMs`. */
export function nextStart(channel: Channel, atMs: number): number {
  const s = slotAt(channel, atMs)
  return s ? s.startMs + durMs(s.item) : atMs
}

/**
 * Inizio della prima messa in onda di `key` che non è già finita a `fromMs`, entro `horizonMs`.
 * Scorre il ciclo in cui cade `fromMs` e i successivi, senza scandire uno slot alla volta.
 */
export function nextAiring(channel: Channel, key: string, fromMs: number, horizonMs: number): number | null {
  const items = playable(channel)
  const total = items.reduce((s, it) => s + durMs(it), 0)
  if (total === 0 || !items.some((it) => it.key === key)) return null
  let cycle = Math.floor((fromMs - channel.epochMs) / total)
  for (; channel.epochMs + cycle * total <= fromMs + horizonMs; cycle++) {
    let start = channel.epochMs + cycle * total
    for (const item of cycleOrder(channel.id, items, cycle)) {
      const end = start + durMs(item)
      if (item.key === key) {
        if (end > fromMs) return start <= fromMs + horizonMs ? start : null
        break
      }
      start = end
    }
  }
  return null
}
