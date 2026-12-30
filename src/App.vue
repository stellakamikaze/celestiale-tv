<script setup lang="ts">
// Celestiale è un Televideo: pagine numerate su una griglia di celle (src/lib/teletext.ts).
//   100 indice · 101-1xx canali · 201-2xx scheda di ciò che va in onda · 301-3xx consigliati · 190-195 About
//   (190 è la home: si entra lì, col tasto VAI IN ONDA; 194 è l'avanzamento del mirror, letto dal vivo da archive.org)
// Il motore del palinsesto non cambia. La differita sposta solo l'ora a cui la pagina lo interroga.
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import Lines from './components/Lines.vue'
import MosaicArt from './components/MosaicArt.vue'
import PlayerOverlay from './components/PlayerOverlay.vue'
import { ABOUT, MIRROR_PAGE } from './content/about'
import {
  aboutLines, captionLines, channelList, guideLines, indexLines, mirrorLines, parseMirrorLive, relatedLines, schedaLines,
  type Airing, type ChannelInfo, type Livery, type MirrorLive, type MirrorQueue, type Related,
} from './pages/build'
import { now, syncClock } from './lib/clock'
import { createFaults, retryable } from './lib/faults'
import { parseHash, type HashTarget } from './lib/hash'
import { nextAiring, nextStart, onAir, prevStart, slotAt, startAt, upcoming, type Ended } from './lib/schedule'
import {
  barLine, duration, gridFor, headerClock, masthead, mosaicBits, mosaicRects, pageOf, subpages, type Colour, type Line, type Mosaic, type Seg,
} from './lib/teletext'
// Il cielo della pagina 190: illustrazione generata con ChatGPT (art/cielo-chatgpt.png) e portata a mosaico
// teletext da tools/mosaic.py, in due tagli: largo per lo schermo, stretto per il telefono.
import skyWide from './content/mosaics/cielo-largo.json'
import skyNarrow from './content/mosaics/cielo-stretto.json'
import type { Channel, Item, Slot } from './lib/types'
import { createFilePlayer } from './players/filePlayer'
import { createVimeoPlayer } from './players/vimeoPlayer'
import { createYouTubePlayer } from './players/youtubePlayer'
import type { Player } from './players/player'

interface Box { c: number; r: number; w: number; h: number }
type OverlayAct = 'prev' | 'back' | 'fwd' | 'next' | 'live' | 'mix'

const DRIFT_S = 2
const GRACE_MS = 6000
const SUBPAGE_MS = 15000
const OVERLAY_MS = 4000
// Un video che dopo tanto non ha ancora un fotogramma (API che non arriva, verifica anti-bot di Vimeo) è un guasto.
const STALL_MS = 20000
// I file danno i loro errori da soli, e archive.org a volte parte lento: per loro il limite è più largo.
const STALL_FILE_MS = 45000
// Il secondo tentativo aspetta: con la rete che va e viene, riprovare subito fa una raffica di errori.
const RETRY_MS = 6000
// Un video finito prima della durata in catalogo, a meno di tanto dal confine, lascia il nero invece del riempitivo.
const TAIL_MS = 30000
// Chi tiene la scheda aperta da ore rilegge l'indice: dopo un deploy il palinsesto cambia.
const INDEX_REFRESH_MS = 15 * 60 * 1000
const FETCH_TIMEOUT_MS = 15000
// I canali lunghi hanno un ciclo di oltre due settimane: tre settimane li coprono tutti.
const HORIZON_MS = 21 * 24 * 3600 * 1000

// Il colore di ogni canale: fondo della barra, testo, fascia a mosaico. Solo gli otto del teletext.
const LIVERY: Record<string, Livery> = {
  controcultura: { bg: 'yellow', fg: 'black', band: 'red' },
  avanguardia: { bg: 'magenta', fg: 'black', band: 'cyan' },
  teatro: { bg: 'blue', fg: 'yellow', band: 'cyan' },
  movimenti: { bg: 'red', fg: 'white', band: 'yellow' },
  'posse-punk': { bg: 'green', fg: 'black', band: 'magenta' },
  'tv-registrata': { bg: 'cyan', fg: 'black', band: 'yellow' },
  // I quattro canali della ricerca del 17/10/2026.
  elettronica: { bg: 'magenta', fg: 'yellow', band: 'green' },
  notte: { bg: 'blue', fg: 'white', band: 'magenta' },
  'hip-hop': { bg: 'yellow', fg: 'black', band: 'magenta' },
  'canto-sociale': { bg: 'red', fg: 'yellow', band: 'cyan' },
}
const SPARE: Livery[] = [
  { bg: 'yellow', fg: 'black', band: 'red' }, { bg: 'blue', fg: 'white', band: 'green' }, { bg: 'magenta', fg: 'black', band: 'green' },
]
// La fascia dell'indice non è gialla: si confonderebbe con la testata CELESTIALE.
const INDEX_LIVERY: Livery = { bg: 'blue', fg: 'white', band: 'cyan' }
const ABOUT_LIVERY: Livery = { bg: 'yellow', fg: 'black', band: 'cyan' }
// Il frammento dell'URL per le pagine che non sono un canale.
const SLUG: Record<number, string> = { 100: 'indice', ...Object.fromEntries(ABOUT.map((a) => [a.page, a.slug])) }
const HOME = ABOUT[0].page
// Le copie dell'account Celestiale su archive.org: la pagina del mirror le conta dal vivo (il CORS è aperto).
const MIRROR_SEARCH = 'https://archive.org/advancedsearch.php?' + new URLSearchParams([
  ['q', 'uploader:"celestiale@stellakamikaze.org"'], ['fl[]', 'identifier'], ['fl[]', 'title'], ['fl[]', 'subject'], ['fl[]', 'addeddate'],
  ['rows', '10000'], ['output', 'json'],
]).toString()
const MIRROR_REFRESH_MS = 5 * 60 * 1000

const index = ref<ChannelInfo[]>([])
const channel = shallowRef<Channel | null>(null)
const page = ref(100)
const slot = shallowRef<Slot | null>(null)
const guide = shallowRef<Slot[]>([])
const muted = ref(true)
const blocked = ref(false)
const lastError = ref('')
// Nessun canale si apre: la barra dice FUORI ONDA invece di restare su «Sintonizzazione».
const offAir = ref(false)
const mix = ref(false)
const playing = ref(false)
const clock = ref(Date.now())
const shiftMs = ref(0)
const size = ref({ w: window.innerWidth, h: window.innerHeight })
const entry = ref('')
const searching = ref<number | null>(null)
const notice = ref('')
const arrival = ref(0)
const subpage = ref(0)
const overlay = ref(false)
// Consigliati compatti: [chiave, canale]. Titoli e date arrivano dai canali in cache.
const related = shallowRef<Record<string, [string, string][]> | null>(null)
const relatedFor = ref('')
const mirrorQueue = shallowRef<MirrorQueue | null>(null)
const mirrorLive = shallowRef<MirrorLive | 'errore' | null>(null)
let mirrorTimer = 0
// Tentativi falliti e video saltati, con scadenza (src/lib/faults.ts).
const faults = createFaults()
// Video il cui originale non si vede più: si trasmette la copia su archive.org.
const onCopy = reactive(new Set<string>())

const videoEl = ref<HTMLVideoElement | null>(null)
const ytHost = ref<HTMLDivElement | null>(null)
const vimeoHost = ref<HTMLDivElement | null>(null)
let filePlayer: Player
let ytPlayer: Player
let vimeoPlayer: Player
let active: Player | null = null
let playingKey = ''
let loadedAt = 0
// Per il guasto «non parte»: da quando si aspetta il primo fotogramma, e se è arrivato.
let stallFrom = 0
let started = false
// Il secondo tentativo di un video guasto, non prima di `at`.
let retry: { key: string; at: number } | null = null
// I video finiti prima della durata in catalogo nello slot in onda: non si ricaricano oltre la fine.
let ended: Ended | null = null
let indexTimer = 0
let indexText = ''
let checking = false
// Indice nuovo in attesa del confine: `from` è l'inizio del video in onda quando è arrivato.
let fresh: { list: ChannelInfo[]; channel: Channel | null; from: number | undefined } | null = null
let timer = 0
let errorTimer = 0
let noticeTimer = 0
let searchTimer = 0
let overlayTimer = 0
let subpageAt = 0
const holdSub = new Set<string>()
const hold = (why: string, on: boolean) => (on ? holdSub.add(why) : holdSub.delete(why))
// Rotazione fermata da chi guarda col tasto accanto al contatore (WCAG 2.2.2): resta ferma finché non la riprende.
const subStopped = ref(false)
const leaveFocus = (e: FocusEvent) => {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) hold('focus', false)
}

const cache = new Map<string, Channel>()
const byKey = new Map<string, Map<string, Item>>()
const channelIdx = computed(() => index.value.findIndex((c) => c.id === channel.value?.id))
// 1 canale, 2 scheda, 3 consigliati; 0 per le pagine che non sono di un canale (100, 190-195).
const section = computed(() => {
  const sec = Math.floor(page.value / 100)
  const i = (page.value % 100) - 1
  return sec >= 1 && sec <= 3 && i >= 0 && i < index.value.length ? sec : 0
})
const fullPage = computed(() => section.value === 0)
const delayed = computed(() => Math.abs(shiftMs.value) >= 1000)
const livery = computed<Livery>(() => {
  if (page.value === 100) return INDEX_LIVERY
  if (page.value >= 190 && page.value <= 199) return ABOUT_LIVERY
  return LIVERY[channel.value?.id ?? ''] ?? SPARE[Math.max(channelIdx.value, 0) % SPARE.length]
})

/** Legge un file del sito. Una risposta d'errore, o la pagina HTML al posto del JSON, è un guasto e non un dato. */
async function getText(url: string, init: RequestInit = {}): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), ...init })
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`)
  if (!(r.headers.get('content-type') ?? '').includes('json')) throw new Error(`${url}: non è JSON`)
  return r.text()
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  return JSON.parse(await getText(url, init)) as T
}

function parseIndex(text: string): ChannelInfo[] {
  const list: unknown = JSON.parse(text)
  if (!Array.isArray(list) || !list.length) throw new Error('indice vuoto')
  return list as ChannelInfo[]
}

async function readChannel(id: string, init?: RequestInit): Promise<Channel> {
  const ch = await getJson<Channel>(`/channels/${id}.json`, init)
  if (!Array.isArray(ch?.items)) throw new Error(`canale ${id} senza video`)
  return ch
}

function store(id: string, ch: Channel) {
  cache.set(id, ch)
  byKey.set(id, new Map(ch.items.map((it) => [it.key, it])))
}

async function fetchChannel(id: string): Promise<Channel> {
  const hit = cache.get(id)
  if (hit) return hit
  const ch = await readChannel(id)
  store(id, ch)
  return ch
}

async function loadChannel(id: string, section = 1, shift = 0, tried = new Set<string>()): Promise<void> {
  if (fresh) applyFresh()
  let ch: Channel
  try {
    ch = await fetchChannel(id)
  } catch (err: unknown) {
    console.warn(`[celestiale] canale ${id}: ${err instanceof Error ? err.message : err}`)
    // Un canale che non si apre non ferma la pagina: si passa al successivo.
    tried.add(id)
    const n = index.value.length
    const at = index.value.findIndex((c) => c.id === id)
    for (let k = 1; k <= n; k++) {
      const next = index.value[(at + k + n) % n]
      if (!tried.has(next.id)) return loadChannel(next.id, section, 0, tried)
    }
    // Non se ne apre nessuno: la pagina del canale chiesto mostra FUORI ONDA, il controllo dell'indice riprova.
    offAir.value = true
    const want = index.value.findIndex((c) => c.id === [...tried][0])
    if (!channel.value && want >= 0) goPage(pageOf(want) + (section - 1) * 100)
    return
  }
  offAir.value = false
  const changed = channel.value?.id !== id
  channel.value = ch
  shiftMs.value = shift
  if (changed) {
    ended = null
    retry = null
  }
  if (changed || shift) playingKey = ''
  goPage(pageOf(index.value.findIndex((c) => c.id === id)) + (section - 1) * 100)
  tick()
}

// ---- Indice dopo un deploy ----

/** Rilegge l'indice. Se è cambiato, il canale in onda si prepara subito e passa al nuovo al confine del video. */
async function refreshIndex() {
  if (checking) return
  checking = true
  try {
    const text = await getText('/channels/index.json', { cache: 'no-cache' })
    if (text === indexText) {
      // Indice uguale ma nessun canale aperto (rete giù all'avvio): si riprova a sintonizzare.
      if (!channel.value) await tuneIn()
      return
    }
    const list = parseIndex(text)
    const id = channel.value?.id
    const ch = id && list.some((c) => c.id === id) ? await readChannel(id, { cache: 'no-cache' }) : null
    // Il testo si tiene solo a canale letto: se la lettura fallisce, il prossimo controllo riprova.
    indexText = text
    const cur = channel.value ? slotAt(channel.value, now() + shiftMs.value) : null
    fresh = { list, channel: ch, from: cur?.startMs }
    if (!channel.value) {
      applyFresh()
      await tuneIn()
    }
  } catch (err: unknown) {
    console.warn(`[celestiale] indice: ${err instanceof Error ? err.message : err}`)
  } finally {
    checking = false
  }
}

/** Passa all'indice nuovo: cache dei canali svuotata, canale in onda sostituito, pagina col numero nuovo. */
function applyFresh() {
  const f = fresh
  if (!f) return
  fresh = null
  const sec = section.value
  const id = channel.value?.id
  index.value = f.list
  cache.clear()
  relatedFor.value = ''
  ended = null
  if (f.channel && id) {
    store(id, f.channel)
    channel.value = f.channel
  }
  if (!id) return
  const i = f.list.findIndex((c) => c.id === id)
  // Il canale in onda non c'è più: si passa al primo.
  if (i < 0) void loadChannel(f.list[0].id, sec || 1)
  else if (sec) goPage(pageOf(i) + (sec - 1) * 100)
}

/** Sintonizza un canale senza portare via chi sta leggendo una pagina che non è di un canale. */
async function tuneIn() {
  if (!index.value.length) return
  const p = page.value
  const sec = section.value
  await loadChannel(index.value[sec ? (p % 100) - 1 : 0].id, sec || 1)
  if (!sec) goPage(p)
}

const onVisible = () => {
  if (!document.hidden) void refreshIndex()
}

function goPage(p: number) {
  if (p !== page.value) {
    subpage.value = 0
    subpageAt = Date.now()
    arrival.value++
  }
  page.value = p
  const id = channel.value?.id ?? ''
  const tail = section.value === 2 ? '/scheda' : section.value === 3 ? '/vedi' : ''
  history.replaceState(null, '', `#${SLUG[p] ?? id + tail}`)
}

function zap(step: number) {
  const n = index.value.length
  if (!n) return
  void loadChannel(index.value[(channelIdx.value + step + n) % n].id, section.value || 1)
}

/** Ciò che il player carica davvero: l'originale, oppure la copia su archive.org se l'originale è sparito. */
function source(item: Item): Item {
  return item.mirror && onCopy.has(item.key) ? { ...item, src: 'file', ref: item.mirror.ref } : item
}
const shownSrc = computed(() => (slot.value ? source(slot.value.item).src : null))

function play(s: Slot) {
  const item = source(s.item)
  const next = item.src === 'youtube' ? ytPlayer : item.src === 'vimeo' ? vimeoPlayer : filePlayer
  if (active && active !== next) active.stop()
  active = next
  playingKey = s.item.key
  loadedAt = performance.now()
  stallFrom = loadedAt
  started = false
  playing.value = false
  next.setMuted(muted.value)
  next.load(item, s.offsetS)
}

function tick() {
  clock.value = now()
  // La rotazione si ferma mentre il puntatore o il focus stanno sulla regione: chi legge o sceglie non perde la riga.
  if (holdSub.size || subStopped.value) subpageAt = Date.now()
  else if (Date.now() - subpageAt > SUBPAGE_MS) {
    subpage.value++
    subpageAt = Date.now()
  }
  const ch = channel.value
  if (!ch) return
  const t = clock.value + shiftMs.value
  const scheduled = slotAt(ch, t)
  // Indice cambiato con un deploy: il canale nuovo entra al confine di un video, non a metà.
  if (fresh && scheduled?.startMs !== fresh.from) {
    applyFresh()
    if (channel.value !== ch) tick()
    return
  }
  // Il palinsesto è sempre quello intero: un video guasto, o finito prima, qui non sposta gli altri.
  const bad = faults.skipped(Date.now())
  const air = scheduled ? onAir(ch, scheduled, t, bad, ended, TAIL_MS) : null
  const s = air?.slot ?? null
  slot.value = s
  guide.value = upcoming(ch, t, 8).slice(1)
  if (!s) {
    active?.stop()
    playingKey = ''
    return
  }
  // Nero fino al confine (video finito poco prima), senza rete, o in attesa del secondo tentativo: non si carica niente.
  if (air?.dark || (s.item.key !== playingKey && (!navigator.onLine || (retry?.key === s.item.key && Date.now() < retry.at)))) {
    if (playingKey) {
      active?.stop()
      playingKey = ''
    }
    playing.value = false
    return
  }
  if (s.item.key !== playingKey) return play(s)
  const pos = active?.currentTime()
  playing.value = pos != null
  if (pos != null) started = true
  // Non parte e non dà errore: dopo STALL_MS è un guasto. Il conto si ferma con la scheda nascosta
  // o con l'audio bloccato, che aspettano chi guarda.
  if (document.hidden || blocked.value) stallFrom = performance.now()
  else if (!started && performance.now() - stallFrom > (source(s.item).src === 'file' ? STALL_FILE_MS : STALL_MS)) {
    return onError(source(s.item), 'non parte')
  }
  // Deriva: chi resta indietro (buffering, scheda in background) torna al punto giusto.
  if (pos != null && performance.now() - loadedAt > GRACE_MS && Math.abs(pos - s.offsetS) > DRIFT_S) {
    active?.seek(s.offsetS)
  }
  if (debug) {
    ;(window as unknown as { __celestiale: object }).__celestiale = {
      channel: ch.id, key: s.item.key, offsetS: s.offsetS, playerTime: pos, skipped: [...bad], copy: onCopy.has(s.item.key), shiftMs: shiftMs.value, page: page.value,
    }  }
}

// ---- Differita ----

/** Sposta l'ora del palinsesto. Lo stesso video si riposiziona subito, uno diverso riparte. */
function setShift(v: number) {
  shiftMs.value = Math.abs(v) < 1000 ? 0 : v
  // Tornare indietro sullo stesso video finito prima lo deve far ripartire.
  ended = null
  const ch = channel.value
  if (!ch) return
  const s = slotAt(ch, now() + shiftMs.value)
  if (s && s.item.key === playingKey && active) {
    active.seek(s.offsetS)
    loadedAt = performance.now()
  } else {
    playingKey = ''
  }
  tick()
}

function overlayAct(a: OverlayAct) {
  const ch = channel.value
  const t = now() + shiftMs.value
  if (a === 'mix') mix.value = !mix.value
  else if (a === 'live') setShift(0)
  else if (a === 'back') setShift(shiftMs.value - 30_000)
  else if (a === 'fwd') setShift(shiftMs.value + 30_000)
  else if (ch && a === 'next') setShift(nextStart(ch, t) - now())
  // «Precedente» come su un lettore: oltre i primi 5 secondi torna all'inizio del video, poi a quello prima.
  else if (ch && a === 'prev') setShift((t - startAt(ch, t) > 5000 ? startAt(ch, t) : prevStart(ch, t)) - now())
  wake()
}

function wake() {
  overlay.value = true
  clearTimeout(overlayTimer)
  overlayTimer = window.setTimeout(hideOverlay, OVERLAY_MS)
}

// Col focus da tastiera dentro il player il conto resta sospeso: riparte quando il focus esce.
// Il focus lasciato da un clic col mouse non conta, se no il player resterebbe acceso dopo ogni clic.
function hideOverlay() {
  const a = document.activeElement
  if (a?.closest('.overlay') && a.matches(':focus-visible')) overlayTimer = window.setTimeout(hideOverlay, OVERLAY_MS)
  else overlay.value = false
}
let overlayKeyFocus = false
const overlayFocusIn = (e: FocusEvent) => {
  overlayKeyFocus = (e.target as Element).matches(':focus-visible')
  wake()
}
const overlayFocusOut = (e: FocusEvent) => {
  if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) return
  if (overlayKeyFocus) wake()
  overlayKeyFocus = false
}

// ---- Errori, audio, pagine digitate ----

// Un errore di rete passeggero non basta a scartare un video: al primo si riprova, dopo RETRY_MS.
function onError(item: Item, reason: string) {
  // Senza rete il video non ha colpe: niente tentativi né salti, tick riprende quando la rete torna.
  if (!navigator.onLine) {
    console.warn(`[celestiale] senza rete su ${item.key}: ${reason}`)
    active?.stop()
    playingKey = ''
    tick()
    return
  }
  // L'originale non si vede: se c'è la copia su archive.org lo slot resta suo, cambia solo la sorgente.
  if (item.mirror && !onCopy.has(item.key)) {
    console.warn(`[celestiale] copia per ${item.key}: ${reason}`)
    onCopy.add(item.key)
    say('Originale non disponibile: trasmetto la copia su archive.org')
    playingKey = ''
    tick()
    return
  }
  const n = faults.fail(item.key, Date.now())
  if (retryable(reason, n)) {
    console.warn(`[celestiale] riprovo ${item.key} fra ${RETRY_MS / 1000} s: ${reason}`)
    retry = { key: item.key, at: Date.now() + RETRY_MS }
    active?.stop()
  } else {
    console.warn(`[celestiale] salto ${item.key}: ${reason}`)
    lastError.value = `Segnale perso su «${item.title}» (${reason}): passo al video dopo`
    clearTimeout(errorTimer)
    errorTimer = window.setTimeout(() => (lastError.value = ''), 9000)
    faults.skip(item.key, Date.now())
  }
  playingKey = ''
  tick()
}

/** Il video è finito prima della durata in catalogo: si ricorda per lo slot, così tick non lo ricarica oltre la fine. */
function onEnded() {
  const s = slot.value
  if (s && s.item.key === playingKey) {
    const keys = ended?.startMs === s.startMs ? ended.keys : []
    ended = { startMs: s.startMs, keys: new Set([...keys, s.item.key]), atMs: now() + shiftMs.value }
  }
  active?.stop()
  playingKey = ''
  tick()
}

const onOnline = () => tick()

/** Il tasto VAI IN ONDA: è un gesto di chi guarda, quindi accende anche l'audio, come un televisore. */
function goLive() {
  muted.value = false
  blocked.value = false
  const id = channel.value?.id ?? index.value[0]?.id
  if (id) void loadChannel(id, 1)
}

function toggleAudio() {
  muted.value = !muted.value
  blocked.value = false
}

function say(text: string) {
  notice.value = text
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => (notice.value = ''), 2500)
}

function pageExists(p: number): boolean {
  if (p === 100 || ABOUT.some((a) => a.page === p)) return true
  const i = (p % 100) - 1
  return p >= 101 && p <= 399 && i >= 0 && i < index.value.length
}

function openPage(p: number) {
  const i = (p % 100) - 1
  const sec = Math.floor(p / 100)
  if (p >= 101 && p <= 399 && sec >= 1 && sec <= 3 && index.value[i]) {
    if (index.value[i].id !== channel.value?.id) void loadChannel(index.value[i].id, sec)
    else goPage(p)
  } else goPage(p)
}

// Tre cifre chiamano una pagina. Il contatore dell'intestazione gira finché la pagina non arriva.
function dial(d: string) {
  if (searching.value != null) return
  entry.value = (entry.value + d).slice(0, 3)
  if (entry.value.length < 3) return
  const want = Number(entry.value)
  entry.value = ''
  if (!pageExists(want)) {
    say(`PAGINA ${want} NON IN ONDA`)
    return
  }
  if (want === page.value) return
  // Il contatore parte un po' prima della pagina chiesta, così la ricerca si vede sempre.
  let n = want - 24 < 100 ? want + 876 : want - 24
  searching.value = n
  clearInterval(searchTimer)
  searchTimer = window.setInterval(() => {
    n = n >= 899 ? 100 : n + 1
    searching.value = n
    if (n === want) {
      clearInterval(searchTimer)
      searching.value = null
      openPage(want)
    }
  }, 28)
}

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'ArrowUp') zap(-1)
  else if (e.key === 'ArrowDown') zap(1)
  else if (e.key === 'ArrowLeft') overlayAct(e.shiftKey ? 'prev' : 'back')
  else if (e.key === 'ArrowRight') overlayAct(e.shiftKey ? 'next' : 'fwd')
  else if (e.key === 'l' || e.key === 'L') overlayAct('live')
  else if (e.key === 'm' || e.key === 'M') toggleAudio()
  else if (e.key === 'x' || e.key === 'X') mix.value = !mix.value
  else if (e.key === 'Escape') mix.value = false
  else if (/^[0-9]$/.test(e.key)) dial(e.key)
  else return
  e.preventDefault()
}

// Un link interno o i tasti avanti e indietro del browser cambiano l'ancora: la pagina la segue.
// goPage scrive l'ancora con replaceState, che non solleva hashchange: niente rimbalzi.
function onHash() {
  const h = hashPage()
  if (h.page) openPage(h.page)
  else if (h.id && index.value.some((c) => c.id === h.id)) void loadChannel(h.id, h.sec)
}

const debug = new URLSearchParams(location.search).has('debug')
const onResize = () => (size.value = { w: window.innerWidth, h: window.innerHeight })

watch(muted, (m) => active?.setMuted(m))
watch([page, () => channel.value?.name], ([p, name]) => {
  const about = ABOUT.find((a) => a.page === p)
  document.title = `P${p} ${about?.title ?? (p === 100 ? 'Indice' : name ?? '')} · Celestiale`
})

// I consigliati si caricano solo quando serve la pagina 3xx, e i canali che citano con loro.
// Segue il canale come oggetto: dopo un indice nuovo (applyFresh) lo stesso canale si rilegge.
watch([section, channel], async ([sec, ch]) => {
  const id = ch?.id
  if (sec !== 3 || !id || relatedFor.value === id) return
  related.value = null
  relatedFor.value = id
  try {
    const data = await getJson<Record<string, [string, string][]>>(`/related/${id}.json`)
    await Promise.all([...new Set(Object.values(data).flat().map(([, ch]) => ch))].map(fetchChannel))
    if (relatedFor.value === id) related.value = data
  } catch {
    if (relatedFor.value === id) related.value = {}
  }
})

// La pagina del mirror: i totali della coda da public/mirror.json, le copie dal vivo da archive.org.
async function readMirror() {
  try {
    mirrorQueue.value ??= await getJson<MirrorQueue>('/mirror.json')
  } catch {
    mirrorQueue.value = null
  }
  try {
    const r = await fetch(MIRROR_SEARCH, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const docs = ((await r.json()) as { response: { docs: Parameters<typeof parseMirrorLive>[0] } }).response.docs
    mirrorLive.value = parseMirrorLive(docs, (mirrorQueue.value?.gruppi ?? []).map((g) => g.nome), Date.now())
  } catch (err: unknown) {
    console.warn(`[celestiale] mirror: ${err instanceof Error ? err.message : err}`)
    if (!mirrorLive.value) mirrorLive.value = 'errore'
  }
}
watch(page, (p) => {
  clearInterval(mirrorTimer)
  if (p !== MIRROR_PAGE) return
  void readMirror()
  mirrorTimer = window.setInterval(() => void readMirror(), MIRROR_REFRESH_MS)
})

// ---- La griglia ----

const grid = computed(() => gridFor(size.value.w, size.value.h))

const layout = computed(() => {
  const g = grid.value
  const full: Box = { c: 1, r: 1, w: g.cols, h: g.rows }
  if (!g.folded) {
    const vh = g.rows - 7
    // Per difetto: il quadro 4:3 riempie la larghezza a celle intere e il player in sovrimpressione coincide col quadro.
    const vw = Math.min(Math.floor((vh * g.ch * 4) / 3 / g.cw), g.cols - 20)
    return {
      header: { c: 1, r: 1, w: g.cols, h: 1 },
      bar: { c: 1, r: 2, w: g.cols, h: 2 },
      band: { c: 1, r: 4, w: g.cols, h: 1 },
      video: mix.value ? full : { c: 1, r: 5, w: vw, h: vh },
      // L'ultima riga della regione resta vuota: stacca il testo dalla scheda breve.
      side: { c: vw + 2, r: 5, w: g.cols - vw - 2, h: vh - 1 },
      body: { c: 2, r: 5, w: g.cols - 2, h: vh - 1 },
      caption: { c: 1, r: g.rows - 2, w: g.cols, h: 2 },
      fast: { c: 1, r: g.rows, w: g.cols, h: 1 },
    }
  }
  // Ripiegata: la pagina scende in colonna, come un settimanale piegato in tasca.
  const vh = Math.round((g.cols * g.cw * 3) / 4 / g.ch)
  const capR = 4 + vh + 1
  // I tasti prendono anche la riga vuota sopra di loro, nera: al tocco sono alti due celle (50 px), almeno i 44 px
  // di un dito, e la parte colorata resta una riga sola.
  const fast: Box = { c: 1, r: g.rows - 1, w: g.cols, h: 2 }
  // Mix sul telefono: il quadro sale sotto l'intestazione, la scheda breve va nel nero sotto il quadro.
  if (mix.value) {
    return {
      header: { c: 1, r: 1, w: g.cols, h: 1 },
      bar: { c: 1, r: 2, w: g.cols, h: 2 },
      band: { c: 1, r: 4, w: g.cols, h: 1 },
      video: { c: 1, r: 2, w: g.cols, h: vh },
      caption: { c: 1, r: 2 + vh + 1, w: g.cols, h: 4 },
      side: { c: 1, r: 2 + vh + 6, w: g.cols, h: 0 },
      body: { c: 1, r: 2 + vh + 6, w: g.cols, h: 0 },
      fast,
    }
  }
  // Pagine di solo testo: il video è nascosto, la scheda breve sale sotto la barra e il testo la segue.
  if (fullPage.value && !mix.value) {
    return {
      header: { c: 1, r: 1, w: g.cols, h: 1 },
      bar: { c: 1, r: 2, w: g.cols, h: 2 },
      band: { c: 1, r: 4, w: g.cols, h: 1 },
      video: { c: 1, r: 4, w: g.cols, h: vh },
      caption: { c: 1, r: 5, w: g.cols, h: 4 },
      side: { c: 1, r: 10, w: g.cols, h: g.rows - 11 },
      body: { c: 1, r: 10, w: g.cols, h: g.rows - 11 },
      fast,
    }
  }
  return {
    header: { c: 1, r: 1, w: g.cols, h: 1 },
    bar: { c: 1, r: 2, w: g.cols, h: 2 },
    band: { c: 1, r: 4 + vh, w: g.cols, h: 1 },
    video: mix.value ? full : { c: 1, r: 4, w: g.cols, h: vh },
    caption: { c: 1, r: capR, w: g.cols, h: 4 },
    side: { c: 1, r: capR + 5, w: g.cols, h: Math.max(g.rows - capR - 6, 0) },
    body: { c: 1, r: 5, w: g.cols, h: g.rows - 6 },
    fast,
  }
})

const place = (b: Box) => ({ gridColumn: `${b.c} / span ${b.w}`, gridRow: `${b.r} / span ${b.h}` })

const headerLine = computed<Seg[]>(() => {
  const w = grid.value.cols
  const pg = searching.value ?? (entry.value ? entry.value.padEnd(3, '-') : page.value)
  const { date, time } = headerClock(clock.value)
  const left: Seg[] = [{ t: `${grid.value.folded ? '' : ' '}P${pg}`, fg: searching.value != null ? 'green' : 'white' }]
  let right: Seg[]
  if (delayed.value) {
    const sign = shiftMs.value < 0 ? '-' : '+'
    const d = duration(Math.abs(shiftMs.value) / 1000)
    left.push({ t: grid.value.folded ? ' DIFF' : ' DIFFERITA', fg: 'yellow' })
    right = [{ t: `${sign}${d} `, fg: 'yellow' }, { t: `${time}${grid.value.folded ? '' : ' '}`, fg: 'white' }]
  } else {
    left.push({ t: ' CELESTIALE', fg: 'yellow' })
    right = grid.value.folded ? [{ t: ` ${time}`, fg: 'yellow' }] : [{ t: date, fg: 'cyan' }, { t: `  ${time} `, fg: 'yellow' }]
  }
  const used = [...left, ...right].reduce((n, s) => n + [...s.t].length, 0)
  return [...left, { t: ' '.repeat(Math.max(w - used, 0)) }, ...right]
})

// Le righe della regione principale, prima di dividerle in sottopagine.
const sideAll = computed<Line[]>(() => {
  const b = fullPage.value ? layout.value.body : layout.value.side
  const w = b.w
  const go = (i: number) => void loadChannel(index.value[i].id, section.value || 1)
  if (page.value === 100) return indexLines(index.value, w, (i) => void loadChannel(index.value[i].id), openPage, grid.value.folded)
  if (page.value === MIRROR_PAGE) return mirrorLines(mirrorQueue.value, mirrorLive.value, w)
  if (fullPage.value) return aboutLines(page.value, w, goLive, b.h - artRows.value)
  if (section.value === 2) return schedaLines(slot.value, w)
  if (section.value === 3) {
    const key = slot.value?.item.key ?? ''
    const recs = related.value
      ? (related.value[key] ?? []).flatMap(([k, ch]): Related[] => {
          const it = byKey.get(ch)?.get(k)
          return it ? [{ key: k, ch, title: it.title, year: it.year, archive: it.archive }] : []
        })
      : null
    const airing = (r: Related): Airing | null => {
      const ch = cache.get(r.ch)
      const i = index.value.findIndex((c) => c.id === r.ch)
      const at = ch ? nextAiring(ch, r.key, now(), HORIZON_MS) : null
      return at == null || i < 0 ? null : { page: pageOf(i), name: index.value[i].name, startMs: at }
    }
    return relatedLines(recs, airing, clock.value, w, (r, a) => void loadChannel(r.ch, 1, a.startMs - now()))
  }
  const chans = channelList(index.value, channelIdx.value, livery.value, w, go)
  const room = b.h - chans.length - 1
  const g = guideLines(slot.value, guide.value, w, room)
  while (g.length < b.h - chans.length) g.push({ segs: [{ t: ' ' }] })
  return [...g, ...chans]
})

// Le pagine con un mosaico grande in testa: 100 la testata, 190 il cielo.
const art = computed(() => {
  const b = layout.value.body
  if (page.value === 100) return masthead(b.w)
  if (page.value === 190) return (grid.value.folded ? skyNarrow : skyWide) as Mosaic
  return null
})
const artRows = computed(() => (art.value ? Math.ceil(art.value.h / 3) + 1 : 0))

const pages = computed(() => {
  const b = fullPage.value ? layout.value.body : layout.value.side
  return subpages(sideAll.value, b.h - artRows.value)
})
const sideLines = computed(() => pages.value[subpage.value % pages.value.length] ?? [])
const subLabel = computed(() => (pages.value.length > 1 ? `${(subpage.value % pages.value.length) + 1}/${pages.value.length}` : ''))

const barText = computed(() => {
  const w = grid.value.cols
  const about = ABOUT.find((a) => a.page === page.value)
  const base = page.value === 100 ? 'Indice' : about ? about.title : channel.value?.name ?? (offAir.value ? 'Fuori onda' : 'Sintonizzazione')
  const sub = section.value === 2 ? ' · scheda' : section.value === 3 ? ' · vedi anche' : ''
  const name = notice.value || (base + sub).toUpperCase()
  const right = notice.value ? '' : `${page.value} `
  return barLine(name, right, subLabel.value, w)
})

const band = computed(() => mosaicRects(mosaicBits(channel.value?.id ?? 'celestiale', grid.value.cols)))

// Testo della regione di stato: l'avviso sullo schermo o nella barra, come lo vede chi guarda.
const statusText = computed(() => {
  if (notice.value) return notice.value
  if (blocked.value) return "Audio bloccato dal browser: premi il tasto giallo per l'audio"
  if (!playing.value) return slot.value ? 'Sintonizzazione' : 'Fuori onda'
  return ''
})

const captionRows = computed(() => captionLines(slot.value?.item, layout.value.caption.w, layout.value.caption.h, lastError.value, delayed.value))

// Tasti colorati: cambiano con la pagina, come sul Televideo.
const fastKeys = computed(() => {
  const f = grid.value.folded
  const i = Math.max(channelIdx.value, 0)
  const chPage = pageOf(i)
  const audio = { bg: 'yellow' as Colour, fg: 'black' as Colour, t: muted.value ? (f ? 'audio' : 'accendi audio') : (f ? 'muto' : 'togli audio'), label: f ? (muted.value ? "audio: accendi l'audio" : "muto: togli l'audio") : undefined, act: toggleAudio }
  // Sul telefono un tasto ha sei celle: le etichette corte stanno in cinque.
  // Il nome accessibile comincia col testo del tasto, poi dice dove porta.
  const named = (shown: string, what: string) => (shown.toLowerCase() === what.toLowerCase() ? undefined : `${shown}: ${what}`)
  const key = (bg: Colour, fg: Colour, t: string, short: string, p: number, label: string) => ({ bg, fg, t: f ? short : t, label: named(f ? short : t, label), act: () => openPage(p) })
  const toChannel = key('red', 'white', 'canale', 'tv', chPage, 'Torna al canale')
  const toIndex = key('cyan', 'black', 'indice', '100', 100, 'Indice')
  if (section.value === 1) return [key('red', 'white', 'scheda', 'info', chPage + 100, 'Scheda di ciò che va in onda'), key('green', 'black', 'vedi anche', 'vedi', chPage + 200, 'Consigliati'), audio, toIndex]
  if (section.value === 2) return [toChannel, key('green', 'black', 'vedi anche', 'vedi', chPage + 200, 'Consigliati'), audio, toIndex]
  if (section.value === 3) return [toChannel, key('green', 'black', 'scheda', 'info', chPage + 100, 'Scheda'), audio, toIndex]
  const contacts = ABOUT[ABOUT.length - 1]
  if (page.value === 100) return [toChannel, key('green', 'black', "cos'è", `${HOME}`, HOME, 'Celestiale'), audio, key('cyan', 'black', 'contatti', `${contacts.page}`, contacts.page, contacts.title)]
  const at = ABOUT.findIndex((a) => a.page === page.value)
  const nextAbout = ABOUT[(at + 1) % ABOUT.length].page
  // Sulla home il tasto rosso porta in onda, come il tasto grande della pagina.
  const red = page.value === HOME ? { bg: 'red' as Colour, fg: 'white' as Colour, t: f ? 'onda' : 'vai in onda', label: f ? 'onda: vai in onda' : undefined, act: goLive } : toChannel
  return [red, key('green', 'black', `pagina ${nextAbout}`, `${nextAbout}`, nextAbout, `Pagina ${nextAbout}`), audio, toIndex]
})

const vars = computed(() => {
  const g = grid.value
  const mt = g.folded ? 0 : Math.floor((size.value.h - g.rows * g.ch) / 2)
  return { '--cw': `${g.cw}px`, '--ch': `${g.ch}px`, '--cols': g.cols, '--rows': g.rows, '--mt': `${mt}px` }
})

const overlayBox = computed<Box>(() => {
  const v = layout.value.video
  return { c: v.c, r: v.r + v.h - 2, w: v.w, h: 2 }
})

function hashPage(): HashTarget {
  return parseHash(location.hash, SLUG)
}

onMounted(async () => {
  const events = { onEnded, onError, onBlocked: () => { blocked.value = true } }
  filePlayer = createFilePlayer(videoEl.value as HTMLVideoElement, events)
  ytPlayer = createYouTubePlayer(ytHost.value as HTMLDivElement, events)
  vimeoPlayer = createVimeoPlayer(vimeoHost.value as HTMLDivElement, events)
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
  window.addEventListener('hashchange', onHash)
  window.addEventListener('online', onOnline)
  // Solo con ?debug: forza l'audio bloccato e la differita, per le schermate di revisione.
  if (debug) document.documentElement.classList.add('still')
  if (debug) Object.assign(window, { __celestialeBlock: () => (blocked.value = true), __celestialeShift: setShift, __celestialeWake: wake })
  timer = window.setInterval(tick, 1000)
  // L'indirizzo si legge prima di sintonizzare: loadChannel lo riscrive col canale.
  const bare = !location.hash.slice(1)
  const h = hashPage()
  // Orologio e indice partono insieme: la scelta del canale non usa l'ora, loadChannel sì e arriva dopo entrambi.
  const [, read] = await Promise.allSettled([syncClock(), getText('/channels/index.json')])
  try {
    if (read.status === 'rejected') throw read.reason
    const text = read.value
    index.value = parseIndex(text)
    indexText = text
  } catch (err: unknown) {
    // Senza indice la pagina non resta appesa: FUORI ONDA, e il controllo dell'indice riprova.
    console.warn(`[celestiale] indice: ${err instanceof Error ? err.message : err}`)
    offAir.value = true
  }
  if (index.value.length) {
    const first = index.value.some((c) => c.id === h.id) ? h.id! : index.value[0].id
    await loadChannel(first, h.sec || 1)
  }
  // Senza indirizzo si entra dalla home: il canale è già sintonizzato sotto, il tasto VAI IN ONDA lo scopre.
  if (h.page || bare || !index.value.length) goPage(h.page || HOME)
  // Il controllo dell'indice parte a sintonizzazione finita, così non si sovrappone alla prima lettura.
  indexTimer = window.setInterval(() => void refreshIndex(), INDEX_REFRESH_MS)
  document.addEventListener('visibilitychange', onVisible)
})

onBeforeUnmount(() => {
  for (const t of [timer, searchTimer, mirrorTimer, indexTimer]) clearInterval(t)
  for (const t of [errorTimer, noticeTimer, overlayTimer]) clearTimeout(t)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('hashchange', onHash)
  window.removeEventListener('online', onOnline)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <main class="page" :class="{ mix, folded: grid.folded, full: fullPage && !mix }" :style="vars">
    <div class="screen" :style="place(layout.video)" @pointermove="wake" @pointerdown="wake">
      <video v-show="shownSrc === 'file'" ref="videoEl" muted playsinline />
      <div v-show="shownSrc === 'youtube'" ref="ytHost" class="yt" />
      <div v-show="shownSrc === 'vimeo'" ref="vimeoHost" class="yt" />
      <!-- Raccoglie mouse e tocco sopra l'iframe di YouTube, che altrimenti li tiene per sé. -->
      <div class="catch" aria-hidden="true" />
      <p v-if="blocked" class="tuning ln" aria-hidden="true"><span class="flash bg-yellow fg-black">{{ grid.folded ? ' TASTO GIALLO: AUDIO ' : " PREMI IL TASTO GIALLO PER L'AUDIO " }}</span></p>
      <p v-else-if="!playing" class="tuning ln" aria-hidden="true"><span class="fg-white">{{ slot ? 'SINTONIZZAZIONE' : 'FUORI ONDA' }}</span></p>
    </div>

    <PlayerOverlay
      v-if="slot && (overlay || delayed) && (!fullPage || mix)"
      class="region"
      :style="place(overlayBox)"
      :offset-s="slot.offsetS"
      :dur-s="slot.item.durS"
      :shift-ms="shiftMs"
      :cols="overlayBox.w"
      :folded="grid.folded"
      :mix="mix"
      @act="overlayAct"
      @pointermove="wake"
      @focusin="overlayFocusIn"
      @focusout="overlayFocusOut"
    />

    <!-- Gli avvisi dello schermo e della barra, per i lettori di schermo: la regione resta, cambia il testo. -->
    <p class="sr" role="status">{{ statusText }}</p>

    <header class="region" :style="place(layout.header)">
      <p class="ln"><span v-for="(s, k) in headerLine" :key="k" :class="`fg-${s.fg ?? 'white'}`">{{ s.t }}</span></p>
    </header>

    <template v-if="!mix">
      <div :key="`bar${arrival}`" class="region bar arrive" :class="[`bg-${livery.bg}`, `fg-${livery.fg}`]" :style="[place(layout.bar), { '--row': 2 }]">
        <h1 class="dh">{{ barText }}</h1>
        <!-- Fuori dall'h1: il titolo della pagina è solo il nome. Il tasto ferma o riprende la rotazione, il contatore sfoglia.
             Il tasto sta sopra il contatore, sulla riga alta della barra: il titolo non perde celle. -->
        <span v-if="subLabel" class="subs">
          <button class="sub pause" :class="`fg-${livery.fg}`" :aria-label="subStopped ? 'Riprendi la rotazione delle sottopagine' : 'Ferma la rotazione delle sottopagine'" @click="subStopped = !subStopped" @focus="hold('focus', true)" @blur="hold('focus', false)">{{ subStopped ? '▶' : '||' }}</button>
          <button class="sub" :class="`fg-${livery.fg}`" :aria-label="`${subLabel}: sottopagina successiva`" @click="subpage++" @focus="hold('focus', true)" @blur="hold('focus', false)">{{ subLabel }}</button>
        </span>
      </div>
      <svg :key="`band${arrival}`" class="region band arrive" :class="`fg-${livery.band}`" :style="[place(layout.band), { '--row': layout.band.r }]" :viewBox="`0 0 ${grid.cols * 2} 3`" preserveAspectRatio="none" aria-hidden="true">
        <rect v-for="(r, k) in band" :key="k" :x="r.x" :y="r.y" :width="r.w" height="1" />
      </svg>

      <section
        :key="`side${arrival}-${page}`" class="region side arrive" :style="place(fullPage ? layout.body : layout.side)" :aria-label="fullPage ? undefined : 'Pagina'"
        @pointerenter="hold('pointer', true)" @pointerleave="hold('pointer', false)" @focusin="hold('focus', true)" @focusout="leaveFocus"
      >
        <div v-if="art" class="art" :style="{ height: `calc(${Math.ceil(art.h / 3)} * var(--ch))` }"><MosaicArt :art="art" /></div>
        <p v-if="art" class="ln" />
        <Lines :lines="sideLines" :row0="(fullPage ? layout.body.r : layout.side.r) + artRows" />
      </section>
    </template>

    <section :key="`cap${arrival}`" class="region caption arrive" :style="place(layout.caption)" aria-live="polite">
      <Lines :lines="captionRows" :row0="layout.caption.r" />
    </section>

    <footer class="region fast" :style="place(layout.fast)">
      <button v-for="k in fastKeys" :key="k.bg" class="ln" :class="[`bg-${k.bg}`, `fg-${k.fg}`, { flash: k.bg === 'yellow' && blocked }]" :aria-label="k.label" @click="k.act">{{ k.t }}</button>
    </footer>
  </main>
</template>

<style>
@font-face {
  font-family: 'Bedstead';
  src: url('/fonts/bedstead.woff2') format('woff2');
  font-weight: 400;
  font-display: block;
}
:root {
  --black: #000; --red: #f00; --green: #0f0; --yellow: #ff0;
  --blue: #00f; --magenta: #f0f; --cyan: #0ff; --white: #fff;
  color-scheme: dark;
}
/* clip e non hidden: hidden fa del body un contenitore di scorrimento e i tasti della pagina ripiegata non restano incollati al fondo. */
html, body { margin: 0; min-height: 100%; background: var(--black); overflow-x: clip; }
::selection { background: var(--yellow); color: var(--black); }

/* Righe e colori del teletext: globali, perché li usano anche i componenti. */
.ln {
  display: block; height: var(--ch); margin: 0; padding: 0; border: 0;
  font: inherit; color: inherit; background: none; text-align: left;
  white-space: pre; overflow: hidden; width: 100%;
}
button.ln { cursor: pointer; }
/* Doppia altezza dentro una pagina: la riga si allunga sulla riga vuota sotto di lei. */
.ln.dhl { transform: scaleY(2); transform-origin: top left; overflow: visible; }
button.ln:focus-visible, a:focus-visible { outline: none; background: var(--yellow); color: var(--black); }
button.ln:focus-visible span { color: var(--black); }
/* Su un fondo chiaro (giallo, verde, ciano, magenta: tasti colorati, canale corrente, barra) il giallo si confonde:
   il focus inverte i colori, testo giallo su nero, almeno 6,7:1 sul fondo di prima. */
button.ln:is(.bg-yellow, .bg-green, .bg-cyan, .bg-magenta):focus-visible,
.bar:is(.bg-yellow, .bg-green, .bg-cyan, .bg-magenta) .sub:focus-visible { background: var(--black); color: var(--yellow); }
button.ln:is(.bg-yellow, .bg-green, .bg-cyan, .bg-magenta):focus-visible span { color: var(--yellow); }
/* Solo per i lettori di schermo. */
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
a { color: inherit; text-decoration: underline; text-underline-offset: calc(var(--ch) * 0.12); text-decoration-thickness: calc(var(--ch) * 0.08); }
a:hover { background: var(--white); color: var(--black); }
/* Hover come il teletext sa fare: testo e fondo si invertono. */
button.ln:hover:not(:focus-visible) { background: var(--white); color: var(--black); }
button.ln:hover:not(:focus-visible) span { color: var(--black); }
/* Pressione: per un attimo il tasto prende i colori del focus, anche col mouse e col dito. */
button.ln.ln:active, a:active { background: var(--yellow); color: var(--black); }
button.ln.ln:active span { color: var(--black); }
button.ln:is(.bg-yellow, .bg-green, .bg-cyan, .bg-magenta):active { background: var(--black); color: var(--yellow); }
button.ln:is(.bg-yellow, .bg-green, .bg-cyan, .bg-magenta):active span { color: var(--yellow); }
.fg-black { color: var(--black); } .fg-red { color: var(--red); } .fg-green { color: var(--green); }
.fg-yellow { color: var(--yellow); } .fg-blue { color: var(--blue); } .fg-magenta { color: var(--magenta); }
.fg-cyan { color: var(--cyan); } .fg-white { color: var(--white); }
.bg-black { background: var(--black); } .bg-red { background: var(--red); } .bg-green { background: var(--green); }
.bg-yellow { background: var(--yellow); } .bg-blue { background: var(--blue); } .bg-magenta { background: var(--magenta); }
.bg-cyan { background: var(--cyan); } .bg-white { background: var(--white); }
/* Il lampeggio del teletext: solo per gli allarmi. */
.flash { animation: flash 1s steps(1) infinite; }
@keyframes flash { 50% { visibility: hidden; } }
@media (prefers-reduced-motion: reduce) { .flash { animation: none; } }
/* Solo con ?debug: niente lampeggi né arrivi, così le schermate di revisione mostrano lo stato fermo. */
html.still *, html.still *::before { animation: none !important; }
</style>

<style scoped>
.page {
  display: grid;
  grid-template-columns: repeat(var(--cols), var(--cw));
  grid-template-rows: repeat(var(--rows), var(--ch));
  width: calc(var(--cols) * var(--cw));
  height: calc(var(--rows) * var(--ch));
  margin: var(--mt, 0) auto 0;
  background: var(--black);
  color: var(--white);
  font: 400 var(--ch) / var(--ch) 'Bedstead', monospace;
  font-variant-numeric: tabular-nums;
  position: relative;
}
.region { margin: 0; font: inherit; min-width: 0; overflow: hidden; position: relative; z-index: 1; }

.screen { position: relative; z-index: 0; background: var(--black); }
.screen video, .screen .yt { position: absolute; inset: 0; width: 100%; height: 100%; }
.screen video { object-fit: contain; }
.catch { position: absolute; inset: 0; z-index: 1; }
.screen :deep(iframe) { width: 100%; height: 100%; border: 0; display: block; }
.tuning { position: absolute; top: 50%; left: 0; margin-top: calc(var(--ch) / -2); text-align: center; z-index: 1; }
/* Le pagine di solo testo coprono il video: l'audio continua, come col Televideo acceso sopra un programma. */
.full .screen { visibility: hidden; }

/* Doppia altezza: stessa larghezza di cella, due righe. */
.bar { display: block; }
.dh { display: block; white-space: pre; transform: scaleY(2); transform-origin: top left; line-height: var(--ch); }
.bar h1 { margin: 0; font: inherit; }
/* Colonna di due righe a una riga d'altezza: tasto di pausa sopra, contatore sotto, larghi uguali. */
.subs { position: absolute; right: calc(5 * var(--cw)); bottom: 0; display: flex; flex-direction: column; }
.sub { height: var(--ch); font: inherit; white-space: pre; background: none; border: 0; padding: 0 var(--cw); cursor: pointer; }
/* "||" e "▶" partono dalla stessa cella del contatore. */
.pause { text-align: left; }
.sub:hover { background: var(--white); color: var(--black); }
.sub:focus-visible { outline: none; background: var(--yellow); color: var(--black); }
.sub:active { background: var(--yellow); color: var(--black); }
.bar:is(.bg-yellow, .bg-green, .bg-cyan, .bg-magenta) .sub:active { background: var(--black); color: var(--yellow); }
.band { width: 100%; height: 100%; display: block; fill: currentColor; shape-rendering: crispEdges; }
.art { width: 100%; }

.fast { display: grid; grid-template-columns: repeat(4, 1fr); align-items: end; }
.fast .ln { padding-left: var(--cw); }
.folded .fast { position: sticky; bottom: 0; z-index: 3; background: var(--black); }
/* Sul telefono il tasto scende nella riga nera sopra di sé: il bordo nero allarga il tocco, il colore resta su una riga.
   Resta border-box: alto due celle col bordo, largo un quarto della riga, senza invadere il tasto dopo. */
.folded .fast .ln { box-sizing: border-box; height: calc(2 * var(--ch)); border-top: var(--ch) solid var(--black); background-clip: padding-box; }

/* Una pagina nuova arriva riga per riga, come in ricezione. */
.arrive :deep(.ln), .arrive .dh, svg.arrive, .arrive .art { animation: arrive 1ms steps(1) both; animation-delay: calc(var(--row, 1) * 22ms); }
.bar.arrive .dh { animation-delay: 44ms; }
@keyframes arrive { from { visibility: hidden; } to { visibility: visible; } }

/* Mix: il video prende la pagina, il testo resta nei riquadri neri come i sottotitoli. */
.mix header, .mix .caption, .mix .fast { z-index: 2; }
.mix header .ln span, .mix .caption :deep(.ln > *) { background: var(--black); }

@media (prefers-reduced-motion: reduce) {
  .arrive :deep(.ln), .arrive .dh, svg.arrive, .arrive .art { animation: none; }
}
</style>
