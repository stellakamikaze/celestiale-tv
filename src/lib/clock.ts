// Orologio condiviso: l'ora del server, non quella del dispositivo. L'offset si
// misura una volta dall'header Date (risoluzione 1 s) a metà del viaggio di andata
// e ritorno. Se la misura fallisce, o non risponde entro 3 s, si resta sull'ora locale.

const CLOCK_TIMEOUT_MS = 3000

let offsetMs = 0

export function estimateOffset(serverDateMs: number, sentMs: number, receivedMs: number): number {
  return serverDateMs + 500 - (sentMs + receivedMs) / 2
}

export async function syncClock(url = '/'): Promise<number> {
  try {
    const sent = Date.now()
    const res = await fetch(`${url}?_clock=${sent}`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(CLOCK_TIMEOUT_MS) })
    const received = Date.now()
    const header = res.headers.get('date')
    const server = header ? Date.parse(header) : NaN
    if (!Number.isNaN(server)) offsetMs = estimateOffset(server, sent, received)
  } catch {
    offsetMs = 0
  }
  return offsetMs
}

export function now(): number {
  return Date.now() + offsetMs
}
