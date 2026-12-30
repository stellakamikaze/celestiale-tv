import type { Item } from '../lib/types'
import type { Player, PlayerEvents } from './player'

// Embed ufficiale YouTube via IFrame Player API. Il player non va coperto né
// alterato (Developer Policies III.I.6): le informazioni stanno fuori dal riquadro.

interface YTPlayer {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void
  seekTo(s: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getPlayerState(): number
  mute(): void
  unMute(): void
  playVideo(): void
  stopVideo(): void
}

interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      width: string
      height: string
      videoId: string
      playerVars: Record<string, string | number>
      events: {
        onReady: () => void
        onStateChange: (e: { data: number }) => void
        onError: (e: { data: number }) => void
      }
    },
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

const PLAYING = 1
const ENDED = 0

// Lo script dell'API può non arrivare mai (rete, blocco): dopo un errore o il tempo massimo
// la promessa si scarta e il video dopo riprova da capo.
const API_TIMEOUT_MS = 15000
let apiPromise: Promise<YTNamespace> | null = null
function loadApi(): Promise<YTNamespace> {
  if (apiPromise) return apiPromise
  const p = new Promise<YTNamespace>((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT)
    const s = document.createElement('script')
    const fail = (why: string) => {
      clearTimeout(timeout)
      s.remove()
      if (apiPromise === p) apiPromise = null
      reject(new Error(why))
    }
    const timeout = window.setTimeout(() => fail('API YouTube in ritardo'), API_TIMEOUT_MS)
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout)
      resolve(window.YT as YTNamespace)
    }
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => fail('API YouTube non raggiungibile')
    document.head.appendChild(s)
  })
  apiPromise = p
  return p
}

const ERRORS: Record<number, string> = {
  2: 'parametro non valido',
  5: 'non riproducibile in HTML5',
  100: 'video rimosso o privato',
  101: 'embed non consentito',
  150: 'embed non consentito',
  153: 'manca il Referer',
}

export function createYouTubePlayer(host: HTMLElement, ev: PlayerEvents): Player {
  let yt: YTPlayer | null = null
  let ready = false
  let muted = true
  let current: Item | null = null
  let target = 0
  let loadAt = 0
  let pending: (() => void) | null = null
  // Il player nasce una volta sola: i load() che arrivano prima che sia pronto aspettano in `pending`.
  let creating: Promise<void> | null = null

  const ensure = (videoId: string, startSeconds: number) => {
    const el = document.createElement('div')
    host.replaceChildren(el)
    creating = loadApi().then((YT) => {
      yt = new YT.Player(el, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: {
          autoplay: 1, mute: 1, controls: 0, disablekb: 1, rel: 0, playsinline: 1,
          iv_load_policy: 3, start: Math.floor(startSeconds), origin: window.location.origin,
        },
        events: {
          onReady: () => {
            ready = true
            if (!muted) yt?.unMute()
            const p = pending
            pending = null
            // Fermato prima di essere pronto: il video del primo load non deve partire sotto un altro player.
            if (!current) yt?.stopVideo()
            else p?.()
          },
          onStateChange: (e) => {
            if (e.data === ENDED && current) ev.onEnded()
            // Primo fotogramma: riallinea con il tempo passato a caricare.
            if (e.data === PLAYING && current && loadAt) {
              const want = target + (performance.now() - loadAt) / 1000
              loadAt = 0
              if (Math.abs((yt?.getCurrentTime() ?? 0) - want) > 1.5) yt?.seekTo(want, true)
            }
          },
          onError: (e) => current && ev.onError(current, ERRORS[e.data] ?? `errore ${e.data}`),
        },
      })
    }, (err: unknown) => {
      // API non arrivata: il guasto va al video in onda, il prossimo load riprova da capo.
      creating = null
      pending = null
      if (current) ev.onError(current, err instanceof Error ? err.message : 'API YouTube assente')
    })
  }

  return {
    load(item, offsetS) {
      current = item
      target = offsetS
      loadAt = performance.now()
      if (!creating) return ensure(item.ref, offsetS)
      const go = () => yt?.loadVideoById({ videoId: item.ref, startSeconds: offsetS })
      if (ready) go()
      else pending = go
    },
    currentTime() {
      return yt && ready && current && yt.getPlayerState() === PLAYING ? yt.getCurrentTime() : null
    },
    seek(s) {
      yt?.seekTo(s, true)
    },
    setMuted(m) {
      muted = m
      if (!yt || !ready) return
      if (m) yt.mute()
      else {
        yt.unMute()
        yt.playVideo()
      }
    },
    stop() {
      current = null
      if (yt && ready) yt.stopVideo()
    },
  }
}
