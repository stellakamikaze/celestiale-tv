// La pagina di Celestiale è una pagina di teletext: ogni elemento occupa celle intere di una griglia.
// Qui stanno le funzioni pure che preparano le righe; App.vue le dispone.

export type Colour = 'black' | 'red' | 'green' | 'yellow' | 'blue' | 'magenta' | 'cyan' | 'white'

/** Rapporto larghezza/altezza della cella di Bedstead: avanzamento 600 su un em di 1000. */
const CELL_RATIO = 0.6

export interface Grid {
  cols: number
  rows: number
  /** Lato della cella in px. */
  cw: number
  ch: number
  /** Desktop: video a sinistra e palinsesto a destra. Ripiegata: tutto in colonna, come su un telefono. */
  folded: boolean
}

/**
 * Sceglie la griglia per lo schermo: 25 righe come il teletext su uno schermo largo, colonne strette su uno alto.
 * Le celle hanno lati interi (altezza multipla di 5, larghezza 3/5 dell'altezza): con lati frazionari i blocchi
 * del mosaico lasciano righe sottili fra una cella e l'altra.
 */
export function gridFor(width: number, height: number): Grid {
  const ch = Math.max(Math.floor(height / 25 / 5) * 5, 10)
  const cw = ch * CELL_RATIO
  const cols = Math.floor(width / cw)
  if (width > height && cols >= 56) return { cols, rows: 25, cw, ch, folded: false }
  // Sul telefono la pagina può scorrere: almeno 44 righe, così il palinsesto ci sta sempre.
  const unit = width < 520 ? 5 : 6
  const fcw = unit * 3
  const fch = unit * 5
  return { cols: Math.floor(width / fcw), rows: Math.max(Math.floor(height / fch), 44), cw: fcw, ch: fch, folded: true }
}

/** Taglia a n caratteri con «…» se non ci sta. */
export function clip(text: string, n: number): string {
  const chars = [...text]
  return chars.length <= n ? text : chars.slice(0, Math.max(n - 1, 0)).join('') + '…'
}

/** Taglia o completa con spazi fino a n caratteri. */
export function pad(text: string, n: number): string {
  const chars = [...text]
  return chars.length >= n ? chars.slice(0, n).join('') : text + ' '.repeat(n - chars.length)
}

/**
 * Riga della barra, larga w celle: il nome con uno spazio a sinistra, il numero di pagina (`right`) in fondo.
 * Il contatore delle sottopagine (`sub`, una cella per lato) sta cinque celle prima del bordo destro e il titolo
 * si taglia con "…" prima di lui. Il tasto di pausa sta sopra il contatore, sulla riga alta della barra, nelle
 * stesse celle: non toglie spazio al titolo.
 */
export function barLine(name: string, right: string, sub: string, w: number): string {
  const reserve = [...right].length + (sub ? [...sub].length + 2 : 0)
  return pad(clip(` ${name}`, w - reserve - 1), w - [...right].length) + right
}

/** Va a capo per parole entro n caratteri, al massimo `max` righe; l'ultima riga tagliata finisce con «…».
 *  Una parola più lunga della riga (una data, un indirizzo) si taglia con "…" come in `clip`. */
export function wrap(text: string, n: number, max = Infinity): string[] {
  if (max <= 0 || n <= 0) return []
  const lines: string[] = []
  let cur = ''
  for (const word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    const w = clip(word, n)
    if (!cur) cur = w
    else if ([...cur].length + 1 + [...w].length <= n) cur += ' ' + w
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  if (lines.length > max) {
    const kept = lines.slice(0, max)
    const last = [...kept[max - 1]]
    kept[max - 1] = (last.length >= n ? last.slice(0, n - 1).join('') : last.join('')) + '…'
    return kept
  }
  return lines
}

const DAYS = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab']
const MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
const two = (n: number) => String(n).padStart(2, '0')

/** «Ven 16 Ott» e «21:43:07», nell'ora locale di chi guarda. */
export function headerClock(ms: number): { date: string; time: string } {
  const d = new Date(ms)
  return {
    date: `${DAYS[d.getDay()]} ${two(d.getDate())} ${MONTHS[d.getMonth()]}`,
    time: `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`,
  }
}

/** Ora del palinsesto alla maniera della guida TV: «21.12». */
export const guideTime = (ms: number) => {
  const d = new Date(ms)
  return `${two(d.getHours())}.${two(d.getMinutes())}`
}

/**
 * Fascia a mosaico deterministica per canale: una linea d'orizzonte a gradini che poggia sul fondo della riga.
 * Restituisce per ogni cella i bit del sestante teletext: 1 alto-sx, 2 alto-dx, 4 centro-sx, 8 centro-dx,
 * 16 basso-sx, 32 basso-dx.
 */
export function mosaicBits(seed: string, n: number): number[] {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const rnd = () => (h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0)
  // Altezza per cella: -1 vuota, 0 un terzo, 1 due terzi, 2 piena, a corsi di 2-5 celle. Domina il basso, così il nero respira.
  const PICK = [-1, -1, 0, 0, 0, 1, 1, 2]
  const level: number[] = []
  while (level.length < n) {
    const l = PICK[rnd() % PICK.length]
    for (let k = 2 + (rnd() % 4); k > 0 && level.length < n; k--) level.push(l)
  }
  const LEFT = [0, 16, 20, 21]
  const RIGHT = [0, 32, 40, 42]
  // Al cambio di corso la cella fa da gradino: metà sinistra all'altezza di prima, metà destra a quella dopo.
  return level.map((l, i) => LEFT[l + 1] | RIGHT[(i + 1 < n && level[i + 1] !== l ? level[i + 1] : l) + 1])
}

/**
 * La fascia come rettangoli pieni in una griglia di 2n x 3 sottocelle. I glifi a sestante, affiancati, lasciano
 * una frangia d'antialiasing a ogni bordo di cella; i rettangoli in un solo SVG no.
 */
export function mosaicRects(bits: number[]): { x: number; y: number; w: number }[] {
  const out: { x: number; y: number; w: number }[] = []
  for (let y = 0; y < 3; y++) {
    let start = -1
    for (let x = 0; x <= bits.length * 2; x++) {
      const on = x < bits.length * 2 && (bits[x >> 1] & (1 << (y * 2 + (x & 1)))) !== 0
      if (on && start < 0) start = x
      if (!on && start >= 0) {
        out.push({ x: start, y, w: x - start })
        start = -1
      }
    }
  }
  return out
}

/** Pagina del canale: 101, 102, … nell'ordine dell'indice. */
export const pageOf = (i: number) => 101 + i

// ---- Righe di pagina ----

export interface Seg { t: string; fg?: Colour; bg?: Colour; href?: string; flash?: boolean }
/** dh: doppia altezza, la riga occupa anche quella sotto (che il costruttore lascia vuota).
 *  current: il canale in onda (aria-current). heading: etichetta in ciano, un titolo per i lettori di schermo.
 *  alias: riga di seguito di una voce cliccabile, che si annuncia e si raggiunge col tab dalla prima riga. */
export interface Line {
  segs: Seg[]; bg?: Colour; act?: () => void; label?: string; dh?: boolean
  current?: boolean; heading?: boolean; alias?: boolean
}

/** Solo link http(s) e mailto: un `page` del catalogo con `javascript:` o `data:` non diventa un link. */
export function safeHref(href: string | undefined): string | undefined {
  if (!href) return undefined
  try {
    return ['https:', 'http:', 'mailto:'].includes(new URL(href).protocol) ? href : undefined
  } catch {
    return undefined
  }
}

export const blank = (): Line => ({ segs: [{ t: ' ' }] })

/** Un paragrafo che va a capo entro n caratteri, con un rientro. */
export function para(text: string, n: number, fg: Colour = 'white', indent = 0): Line[] {
  return wrap(text, n - indent).map((l) => ({ segs: [{ t: ' '.repeat(indent) + l, fg }] }))
}

const isEmpty = (l: Line) => l.segs.every((s) => !s.t.trim())

/** Divide le righe in sottopagine di h righe; una sottopagina non comincia con una riga vuota.
 *  Una voce (righe fra due righe vuote) non si spezza fra due sottopagine, salvo se è più alta di h. */
export function subpages(lines: Line[], h: number): Line[][] {
  if (h <= 0) return [[]]
  const groups: Line[][] = [[]]
  for (const l of lines) {
    groups[groups.length - 1].push(l)
    if (isEmpty(l)) groups.push([])
  }
  const pages: Line[][] = []
  let cur: Line[] = []
  for (const g of groups) {
    // La riga vuota in coda separa le voci, salvo dopo una riga doppia, che ci si allunga sopra.
    const tail = g.length > 1 && isEmpty(g[g.length - 1]) && !g[g.length - 2].dh ? 1 : 0
    const body = g.length - tail
    if (cur.length && body <= h && cur.length + body > h) {
      pages.push(cur)
      cur = []
    }
    for (const l of g) {
      if (!cur.length && isEmpty(l)) continue
      cur.push(l)
      if (cur.length === h) {
        pages.push(cur)
        cur = []
      }
    }
  }
  if (cur.length || !pages.length) pages.push(cur)
  return pages
}

/** «1:58:03» o «12:31». */
export function duration(s: number): string {
  const t = Math.max(0, Math.floor(s))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const sec = t % 60
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}

// ---- Mosaici grandi: rettangoli su una griglia di sottocelle (2 per cella in larghezza, 3 in altezza) ----

export interface Rect { x: number; y: number; w: number; h: number; c: Colour }
export interface Mosaic { w: number; h: number; rects: Rect[] }

// Carattere 5x7 per le scritte a blocchi, come le testate del Televideo.
const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
}

/** Una scritta a blocchi: ogni punto del carattere diventa s x s sottocelle. */
function bigText(text: string, s: number, c: Colour, at = { x: 0, y: 0 }): Mosaic {
  const rects: Rect[] = []
  let x = at.x
  for (const ch of text.toUpperCase()) {
    const g = FONT[ch]
    if (g) {
      g.forEach((row, gy) => {
        ;[...row].forEach((p, gx) => {
          if (p === '#') rects.push({ x: x + gx * s, y: at.y + gy * s, w: s, h: s, c })
        })
      })
    }
    x += 6 * s
  }
  return { w: x - at.x - s, h: 7 * s, rects }
}

function seeded(seed: string): () => number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => ((h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0) % 10000) / 10000
}

/** Stelle sparse su un campo di w x h sottocelle, fuori dai rettangoli già occupati. */
function stars(seed: string, w: number, h: number, n: number, busy: Rect[] = []): Rect[] {
  const rnd = seeded(seed)
  const out: Rect[] = []
  const hit = (x: number, y: number) => busy.some((r) => x >= r.x - 1 && x < r.x + r.w + 1 && y >= r.y - 1 && y < r.y + r.h + 1)
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const x = Math.floor(rnd() * w)
    const y = Math.floor(rnd() * h)
    if (hit(x, y)) continue
    out.push({ x, y, w: 1, h: 1, c: rnd() < 0.3 ? 'cyan' : rnd() < 0.5 ? 'yellow' : 'white' })
  }
  return out
}

/** La testata CELESTIALE con le stelle, larga al massimo `cols` celle. */
export function masthead(cols: number): Mosaic {
  const s = cols >= 64 ? 2 : 1
  // Su uno schermo stretto la parola va su due righe: CELES / TIALE.
  const rows = cols >= 32 || s === 2 ? ['CELESTIALE'] : ['CELES', 'TIALE']
  const lineH = 7 * s + s * 2
  const texts = rows.map((r, i) => bigText(r, s, 'yellow', { x: 2, y: 1 + i * lineH }))
  const w = cols * 2
  const h = Math.ceil((1 + rows.length * lineH - s * 2 + 1) / 3) * 3
  const letters = texts.flatMap((t) => t.rects).map((r) => ({ ...r, x: r.x + Math.max(0, Math.floor((w - 4 - texts[0].w) / 2)) }))
  // Le stelle stanno fuori dal riquadro delle lettere, con un margine: tra le lettere sembrerebbero punti.
  const xs = letters.map((r) => r.x)
  const ys = letters.map((r) => r.y)
  const box: Rect = { x: Math.min(...xs) - 2, y: Math.min(...ys) - 1, w: Math.max(...xs) - Math.min(...xs) + s + 4, h: Math.max(...ys) - Math.min(...ys) + s + 2, c: 'black' }
  return { w, h, rects: [...letters, ...stars('celestiale', w, h, Math.round(w / 6), [box])] }
}
