import type { Item } from '../lib/types'
import type { Player, PlayerEvents } from './player'

// File diretti (archive.org, UbuWeb, Commons) in un <video>. Il server deve
// accettare le richieste Range, altrimenti currentTime non si sposta.
export function createFilePlayer(video: HTMLVideoElement, ev: PlayerEvents): Player {
  let current: Item | null = null
  let target = 0
  let loadAt = 0

  video.playsInline = true
  video.preload = 'auto'

  const play = () => {
    video.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === 'NotAllowedError') ev.onBlocked()
    })
  }

  video.addEventListener('loadedmetadata', () => {
    if (!current) return
    video.currentTime = target + (performance.now() - loadAt) / 1000
    play()
  })
  video.addEventListener('ended', () => current && ev.onEnded())
  video.addEventListener('error', () => {
    if (current) ev.onError(current, `media error ${video.error?.code ?? '?'}`)
  })

  return {
    load(item, offsetS) {
      current = item
      target = offsetS
      loadAt = performance.now()
      video.src = item.ref
      video.load()
    },
    currentTime() {
      return current && video.readyState >= 2 && !video.paused ? video.currentTime : null
    },
    seek(s) {
      video.currentTime = s
    },
    setMuted(muted) {
      video.muted = muted
      if (current && video.paused) play()
    },
    stop() {
      current = null
      video.pause()
      video.removeAttribute('src')
      video.load()
    },
  }
}
