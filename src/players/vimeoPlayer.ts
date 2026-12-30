import type { Item } from '../lib/types'
import type { Player, PlayerEvents } from './player'

// Embed ufficiale Vimeo via Player SDK (player.vimeo.com/api/player.js). Come per YouTube,
// le informazioni stanno fuori dal riquadro. L'SDK risponde con promesse: il tempo corrente
// si tiene dall'evento timeupdate, così currentTime() resta sincrono come negli altri player.

interface VimeoPlayer {
  loadVideo(id: number): Promise<unknown>
  setCurrentTime(s: number): Promise<number>
  setMuted(m: boolean): Promise<boolean>
  play(): Promise<void>
  pause(): Promise<void>
  unload(): Promise<void>
  on(event: string, cb: (data: { seconds?: number; message?: string; name?: string }) => void): void
}

interface VimeoNamespace {
  Player: new (el: HTMLElement, opts: Record<string, string | number | boolean>) => VimeoPlayer
}

declare global {
  interface Window {
    Vimeo?: VimeoNamespace
  }
}

let apiPromise: Promise<VimeoNamespace> | null = null
function loadApi(): Promise<VimeoNamespace> {
  if (apiPromise) return apiPromise
  apiPromise = new Promise((resolve, reject) => {
    if (window.Vimeo?.Player) return resolve(window.Vimeo)
    const s = document.createElement('script')
    s.src = 'https://player.vimeo.com/api/player.js'
    s.onload = () => (window.Vimeo ? resolve(window.Vimeo) : reject(new Error('SDK Vimeo assente')))
    s.onerror = () => reject(new Error('SDK Vimeo non raggiungibile'))
    document.head.appendChild(s)
  })
  return apiPromise
}

export function createVimeoPlayer(host: HTMLElement, ev: PlayerEvents): Player {
  let vp: VimeoPlayer | null = null
  let booting: Promise<void> | null = null
  let loadedId = 0
  let muted = true
  let current: Item | null = null
  let target = 0
  let loadAt = 0
  let time: number | null = null
  let timeAt = 0
  // Ogni load ha un numero: un guasto conta solo per il load in corso, e una volta sola
  // (loadVideo che rifiuta e l'evento error dell'SDK arrivano per lo stesso caricamento).
  let seq = 0
  let failedSeq = -1

  const fail = (n: number, item: Item | null, reason: string) => {
    if (!item || n !== seq || item !== current || failedSeq === n) return
    failedSeq = n
    ev.onError(item, reason)
  }

  const start = () => {
    if (!vp || !current) return
    // Il tempo passato a caricare si recupera qui, come negli altri player.
    const want = target + (performance.now() - loadAt) / 1000
    void vp.setCurrentTime(want).catch(() => undefined)
    void vp.setMuted(muted)
    vp.play().catch((err: unknown) => {
      if (err instanceof Error && err.name === 'NotAllowedError') ev.onBlocked()
    })
  }

  const boot = async (id: number) => {
    const Vimeo = await loadApi()
    const el = document.createElement('div')
    el.style.width = '100%'
    el.style.height = '100%'
    host.replaceChildren(el)
    vp = new Vimeo.Player(el, {
      id, autoplay: false, muted: true, controls: false, dnt: true, playsinline: true,
      title: false, byline: false, portrait: false, responsive: false,
    })
    loadedId = id
    vp.on('timeupdate', (d) => {
      time = d.seconds ?? null
      timeAt = performance.now()
    })
    vp.on('pause', () => (time = null))
    vp.on('ended', () => {
      time = null
      if (current) ev.onEnded()
    })
    // Privacy, embed vietato o video rimosso: il palinsesto lo copre col riempitivo.
    vp.on('error', (d) => fail(seq, current, `vimeo: ${d.name ?? d.message ?? 'errore'}`))
  }

  return {
    load(item, offsetS) {
      current = item
      target = offsetS
      loadAt = performance.now()
      time = null
      const n = ++seq
      const id = Number(item.ref)
      // Il player nasce una volta sola, col primo video; i successivi si caricano nello stesso.
      booting ??= boot(id)
      booting
        .then(() => (vp && loadedId !== id ? vp.loadVideo(id).then(() => (loadedId = id)) : undefined))
        .then(() => current === item && start())
        .catch((err: unknown) => {
          // SDK non arrivato: al prossimo video si riprova da capo.
          if (!vp) booting = null
          fail(n, item, err instanceof Error ? err.message : 'embed non consentito')
        })
    },
    currentTime() {
      return current && time != null ? time + (performance.now() - timeAt) / 1000 : null
    },
    seek(s) {
      void vp?.setCurrentTime(s).catch(() => undefined)
    },
    setMuted(m) {
      muted = m
      if (!vp) return
      void vp.setMuted(m)
      if (!m) vp.play().catch(() => undefined)
    },
    stop() {
      current = null
      time = null
      void vp?.pause().catch(() => undefined)
    },
  }
}
