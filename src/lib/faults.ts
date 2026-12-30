// I guasti dei video visti da questa pagina: tentativi falliti e video saltati.
// Scadono: un guasto passeggero (rete, limite di YouTube) non toglie un video per tutta la vita della scheda.

export const FAULT_TTL_MS = 10 * 60 * 1000

export interface Faults {
  /** Conta un guasto di `key` all'istante `atMs` e restituisce quanti ne ha nella finestra. */
  fail(key: string, atMs: number): number
  /** Segna `key` come saltato fino a `atMs` + la durata della finestra. */
  skip(key: string, atMs: number): void
  /** I video ancora saltati all'istante `atMs`. Quelli scaduti si dimenticano, tentativi compresi. */
  skipped(atMs: number): Set<string>
}

export function createFaults(ttlMs = FAULT_TTL_MS): Faults {
  const failures = new Map<string, { n: number; at: number }>()
  const skips = new Map<string, number>()
  return {
    fail(key, atMs) {
      const prev = failures.get(key)
      const n = prev && atMs - prev.at < ttlMs ? prev.n + 1 : 1
      failures.set(key, { n, at: atMs })
      return n
    },
    skip(key, atMs) {
      skips.set(key, atMs + ttlMs)
    },
    skipped(atMs) {
      for (const [key, until] of skips) {
        if (atMs >= until) {
          skips.delete(key)
          failures.delete(key)
        }
      }
      for (const [key, f] of failures) if (atMs - f.at >= ttlMs) failures.delete(key)
      return new Set(skips.keys())
    },
  }
}

/** Al primo guasto si riprova, salvo i guasti che non passano da soli (embed vietato, video rimosso o privato). */
export function retryable(reason: string, n: number): boolean {
  return n === 1 && !/embed|rimosso|privato/.test(reason)
}
