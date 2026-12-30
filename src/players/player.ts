import type { Item } from '../lib/types'

export interface PlayerEvents {
  onEnded: () => void
  onError: (item: Item, reason: string) => void
  /** Il browser ha rifiutato la riproduzione con audio: serve un gesto dell'utente. */
  onBlocked: () => void
}

export interface Player {
  load(item: Item, offsetS: number): void
  /** Secondi correnti del video, oppure null se non sta ancora riproducendo. */
  currentTime(): number | null
  seek(s: number): void
  setMuted(muted: boolean): void
  stop(): void
}
