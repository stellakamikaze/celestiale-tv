// Le righe di ogni pagina, come funzioni pure: ricevono i dati e la larghezza in celle, restituiscono righe.
import { ABOUT } from '../content/about'
import { blank, clip, duration, guideTime, pad, pageOf, para, wrap, type Colour, type Line, type Seg } from '../lib/teletext'
import type { Item, Slot } from '../lib/types'

export interface ChannelInfo { id: string; name: string; count: number; hours: number }
export interface Livery { bg: Colour; fg: Colour; band: Colour }
/** Un consigliato: arriva da public/related/<canale>.json. */
export interface Related { key: string; ch: string; title: string; year?: number; archive: string }
/** Prossima messa in onda di un consigliato, calcolata dal palinsesto. */
export interface Airing { page: number; name: string; startMs: number }

const head = (t: string): Line => ({ segs: [{ t, fg: 'cyan' }], heading: true })

/** Elenco dei canali cliccabile, col canale corrente nella sua livrea. */
export function channelList(index: ChannelInfo[], current: number, livery: Livery, w: number, go: (i: number) => void, title = 'CANALI'): Line[] {
  return [
    head(title),
    ...index.map((c, i) => {
      const on = i === current
      return {
        segs: [{ t: `${pageOf(i)} `, fg: on ? livery.fg : 'green' }, { t: pad(c.name, w - 4), fg: on ? livery.fg : 'white' }] as Seg[],
        bg: on ? livery.bg : undefined,
        current: on,
        act: () => go(i),
      }
    }),
  ]
}

/** Palinsesto: il video in onda su blu e quelli dopo, finché ci stanno in `room` righe. */
export function guideLines(now: Slot | null, next: Slot[], w: number, room: number): Line[] {
  const out: Line[] = []
  if (room < 3) return out
  out.push(head('PALINSESTO'))
  const rows = [...(now ? [{ s: now, on: true }] : []), ...next.map((s) => ({ s, on: false }))]
  for (const { s, on } of rows) {
    const t = wrap(s.item.title, w - 6, Math.min(2, room - out.length))
    if (!t.length || out.length + t.length > room) break
    t.forEach((l, k) => out.push({
      segs: [{ t: k === 0 ? guideTime(s.startMs) + ' ' : '      ', fg: 'yellow' }, { t: pad(l, w - 6), fg: 'white' }],
      bg: on ? 'blue' : undefined,
    }))
    if (out.length < room) out.push(blank())
  }
  return out
}

/** Le due (o quattro, ripiegata) righe della scheda breve sotto il video. */
export function captionLines(it: Item | undefined, w: number, h: number, error: string, delayed: boolean): Line[] {
  if (!it) return [{ segs: [{ t: ' FUORI ONDA', fg: 'red' }] }]
  const tag = delayed ? ' DIFFERITA ' : ' IN ONDA '
  const year = it.year ? ` ${it.year} ` : ''
  const titleW = w - tag.length - [...year].length - 1
  const title = wrap(it.title, titleW, h >= 3 ? 2 : 1)
  const lines: Line[] = [{ segs: [{ t: tag, fg: delayed ? 'yellow' : 'red' }, { t: pad(title[0] ?? '', titleW + 1), fg: 'white' }, { t: year, fg: 'yellow' }] }]
  if (title[1]) lines.push({ segs: [{ t: ' '.repeat(tag.length) + title[1], fg: 'white' }] })
  if (error) {
    lines.push({ segs: [{ t: ` ${clip(error, w - 2)}`, fg: 'red' }] })
    return lines.slice(0, h)
  }
  const label = ' Fonte: '
  const by: Seg[] = it.author ? [{ t: ` ${it.author}`, fg: 'white' }] : []
  if (h >= 3) {
    if (by.length && lines.length < h - 1) lines.push({ segs: by })
    wrap(it.archive, w - label.length, h - lines.length).forEach((l, k) =>
      lines.push({ segs: [{ t: k === 0 ? label : ' '.repeat(label.length), fg: 'cyan' }, { t: l, fg: 'white', href: it.page }] }))
  } else {
    const lead: Seg[] = by.length ? [...by, { t: ' ·', fg: 'white' }] : []
    const fit = w - [...lead, { t: label }].reduce((n, x) => n + [...x.t].length, 0) - 1
    lines.push({ segs: [...lead, { t: label, fg: 'cyan' }, { t: clip(it.archive, fit), fg: 'white', href: it.page }] })
  }
  return lines.slice(0, h)
}

/** Pagina 2xx: la scheda di ciò che va in onda. */
export function schedaLines(slot: Slot | null, w: number): Line[] {
  if (!slot) return para('Il canale è fuori onda.', w)
  const it = slot.item
  // Il titolo in doppia altezza, come le testate del Televideo: la barra dice già che è la scheda.
  const out: Line[] = wrap(it.title, w, 2).flatMap((l): Line[] => [{ segs: [{ t: l, fg: 'white' }], dh: true }, blank()])
  const meta: Seg[] = []
  if (it.year) meta.push({ t: `${it.year}`, fg: 'yellow' })
  if (it.author) meta.push({ t: `${meta.length ? ' · ' : ''}${it.author}`, fg: 'white' })
  if (meta.length) out.push({ segs: meta })
  out.push({ segs: [{ t: 'Durata ', fg: 'cyan' }, { t: duration(it.durS), fg: 'white' }] })
  out.push({ segs: [{ t: 'In onda da ', fg: 'cyan' }, { t: duration(slot.offsetS), fg: 'white' }] })
  out.push({ segs: [{ t: 'Fonte ', fg: 'cyan' }, { t: clip(it.archive, w - 6), fg: 'white', href: it.page }] })
  if (it.mirror) out.push({ segs: [{ t: 'Copia ', fg: 'cyan' }, { t: clip('archive.org', w - 6), fg: 'white', href: it.mirror.page }] })
  if (it.desc) {
    out.push(blank(), head('DESCRIZIONE ORIGINALE'), ...para(`«${it.desc}»`, w))
  }
  if (it.scheda) {
    out.push(blank(), head('SCHEDA DI CELESTIALE'), ...para('generata sui soli dati della fonte', w, 'green'), ...para(it.scheda, w))
  }
  if (!it.desc && !it.scheda) out.push(blank(), ...para('La fonte non dà una descrizione di questo video.', w, 'white'))
  return out
}

/** «alle 23.40» oggi, altrimenti «ven 17 alle 09.12». */
function whenText(ms: number, nowMs: number): string {
  const d = new Date(ms)
  const same = new Date(nowMs).toDateString() === d.toDateString()
  const day = d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' }).replace('.', '')
  return same ? `alle ${guideTime(ms)}` : `${day} alle ${guideTime(ms)}`
}

/** Pagina 3xx: i consigliati, con la prossima messa in onda. Il clic porta lì in differita. */
export function relatedLines(recs: Related[] | null, airing: (r: Related) => Airing | null, nowMs: number, w: number, watch: (r: Related, a: Airing) => void): Line[] {
  const out: Line[] = [head('VEDI ANCHE')]
  if (recs === null) return [...out, ...para('Carico i consigliati…', w)]
  if (!recs.length) return [...out, ...para('Per questo video non ci sono ancora consigliati.', w)]
  for (const r of recs) {
    const a = airing(r)
    const t = wrap(`${r.title}${r.year ? ` (${r.year})` : ''}`, w, 2)
    const when: Seg[] = a
      ? [{ t: `${a.page} `, fg: 'green' }, { t: clip(whenText(a.startMs, nowMs), w - 4), fg: 'yellow' }]
      : [{ t: clip('per ora fuori palinsesto', w), fg: 'white' }]
    const act = a ? () => watch(r, a) : undefined
    // Una voce, un pulsante per il lettore di schermo: la prima riga dice tutto, le altre sono alias.
    const said = a ? `${r.title}${r.year ? ` (${r.year})` : ''}, pagina ${a.page}, ${whenText(a.startMs, nowMs)}: guarda in differita` : undefined
    t.forEach((l, k) => out.push({ segs: [{ t: pad(l, w), fg: 'white' }], act, label: k === 0 ? said : undefined, alias: k > 0 && !!act }))
    out.push({ segs: when, act, alias: !!act })
    out.push(blank())
  }
  return out
}

/** Pagina 100: l'indice. */
export function indexLines(index: ChannelInfo[], w: number, goChannel: (i: number) => void, goPage: (p: number) => void, folded: boolean): Line[] {
  const out: Line[] = [head('CANALI')]
  index.forEach((c, i) => out.push({
    segs: [{ t: `${pageOf(i)} `, fg: 'green' }, { t: pad(clip(c.name, w - 4 - 9), w - 4 - 9), fg: 'white' }, { t: `${String(Math.round(c.hours)).padStart(4)} ore`, fg: 'yellow' }],
    act: () => goChannel(i),
  }))
  out.push(blank(), head('CELESTIALE'))
  for (const a of ABOUT) out.push({ segs: [{ t: `${a.page} `, fg: 'green' }, { t: pad(clip(a.title, w - 4), w - 4), fg: 'white' }], act: () => goPage(a.page) })
  out.push(blank(), head('COME SI USA'))
  const help = folded
    ? ['Tocca un canale o i tasti colorati. Sul video: avanti, indietro, diretta.']
    : ['Digita il numero di pagina.', 'Frecce su e giù: canale. Sinistra e destra: 30 secondi indietro o avanti (differita). L: torna in diretta. M: audio. X: mix.']
  for (const p of help) out.push(...para(p, w))
  return out
}

/** Pagine 190-195. Il blocco «go» è il tasto che porta in onda: doppia altezza su rosso, a tutta riga.
 *  h: righe della prima sottopagina. Il tasto cade sempre lì (DESIGN.md): se la riga vuota sopra lo spingerebbe
 *  alla seconda, la riga vuota si toglie e il tasto sale sotto il paragrafo. */
export function aboutLines(page: number, w: number, goLive: () => void, h = Infinity): Line[] {
  const a = ABOUT.find((x) => x.page === page)
  if (!a) return []
  const out: Line[] = []
  for (const b of a.blocks) {
    if (b.h) {
      if (out.length && out[out.length - 1].segs.some((x) => x.t.trim())) out.push(blank())
      out.push(head(b.h))
    }
    if (b.p) out.push(...para(b.p, w), blank())
    if (b.link) out.push({ segs: [{ t: b.link.t, fg: 'white', href: b.link.href }] }, blank())
    if (b.go) {
      // La riga doppia si allunga sulla riga vuota sotto di lei; un'altra riga vuota la stacca dal testo.
      const last = out[out.length - 1]
      if (last && !last.segs.some((x) => x.t.trim()) && out.length + 2 > h) out.pop()
      out.push({ segs: [{ t: pad(` ▶ ${b.go}`, w), fg: 'white' }], bg: 'red', dh: true, act: goLive, label: "Vai in onda: accende il primo canale con l'audio" })
      out.push(blank(), blank())
    }
  }
  return out
}

/** Totali della coda del mirror: public/mirror.json. */
export interface MirrorQueue { aggiornato: string; totale: { video: number; ore: number }; gruppi: { nome: string; video: number; ore: number }[] }
/** Stato dal vivo letto da archive.org: gli item caricati dall'account Celestiale. */
export interface MirrorLive { copiati: number; perGruppo: Record<string, number>; ultimi: { id: string; titolo: string; ms: number }[]; lettoMs: number }

// Le cifre all'italiana col punto delle migliaia: toLocaleString('it-IT') lo omette sotto 10.000.
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
// I gruppi del mirror sono i tag delle copie su archive.org: qui il nome da leggere.
const GROUP_NAMES: Record<string, string> = { 'tv locali e vhs': 'TV locali e VHS', ubuweb: 'UbuWeb' }
const groupName = (g: string) => GROUP_NAMES[g] ?? g.charAt(0).toUpperCase() + g.slice(1)

const day = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Riga di avanzamento a celle intere: ciano il fatto, blu il resto. */
export function progressLine(done: number, total: number, w: number): Line {
  // Una copia sola accende già una cella: lo zero resta zero, il poco non sparisce.
  const full = total > 0 && done > 0 ? Math.min(w, Math.max(1, Math.round((done / total) * w))) : 0
  return { segs: [{ t: ' '.repeat(full), bg: 'cyan' }, { t: ' '.repeat(w - full), bg: 'blue' }] }
}

/** Pagina 194: l'avanzamento del mirror. `live` è null finché archive.org non risponde, 'errore' se non risponde. */
export function mirrorLines(queue: MirrorQueue | null, live: MirrorLive | 'errore' | null, w: number): Line[] {
  const out: Line[] = [
    ...para("Celestiale tiene una copia dei video più a rischio sui suoi dischi, una notte dopo l'altra. Se l'originale sparisce, la copia va su archive.org con la fonte e il link all'originale, e torna in onda. Qui sotto le copie già pubblicate.", w),
    blank(),
  ]
  const copied = live && live !== 'errore' ? live.copiati : null
  const total = queue ? queue.totale.video : null
  out.push(head('AVANZAMENTO'))
  if (total != null && copied != null) {
    const pct = total ? Math.floor((copied / total) * 1000) / 10 : 0
    const count = `${num(copied)} di ${num(total)} video copiati`
    const share = `${String(pct).replace('.', ',')}%`
    // Sul telefono la percentuale non sta sulla stessa riga: va sotto, sempre in giallo.
    if ([...count].length + 2 + share.length <= w) out.push({ segs: [{ t: count, fg: 'white' }, { t: `  ${share}`, fg: 'yellow' }] })
    else out.push({ segs: [{ t: count, fg: 'white' }] }, { segs: [{ t: share, fg: 'yellow' }] })
    out.push(progressLine(copied, total, w))
  } else if (total != null) {
    out.push({ segs: [{ t: `${num(total)} video da copiare, ${num(Math.round(queue!.totale.ore))} ore`, fg: 'white' }] })
  }
  if (queue?.gruppi.length) {
    out.push(blank(), head('PER GRUPPO'))
    for (const g of queue.gruppi) {
      const n = live && live !== 'errore' ? live.perGruppo[g.nome] ?? 0 : null
      const right = n != null ? `${num(n)}/${num(g.video)}` : num(g.video)
      out.push({ segs: [{ t: pad(clip(groupName(g.nome), w - right.length - 1), w - right.length), fg: 'white' }, { t: right, fg: 'yellow' }] })
    }
  }
  if (live && live !== 'errore' && live.ultimi.length) {
    out.push(blank(), head('ULTIMI COPIATI'))
    for (const u of live.ultimi) {
      out.push({ segs: [{ t: `${day(u.ms)} `, fg: 'yellow' }, { t: clip(u.titolo, w - 6), fg: 'white', href: `https://archive.org/details/${u.id}` }] })
    }
  }
  out.push(blank())
  if (live === 'errore') out.push(...para(`archive.org non risponde: restano i totali della coda${queue ? ` del ${queue.aggiornato}` : ''}.`, w, 'cyan'))
  else if (live) out.push(...para(`Dati dal vivo da archive.org, letti alle ${guideTime(live.lettoMs)}. Coda del ${queue?.aggiornato ?? '?'}.`, w, 'cyan'))
  else out.push(...para('Lettura da archive.org…', w, 'cyan'))
  return out
}

/** Lo stato dal vivo dalla risposta di archive.org advancedsearch (campi identifier, title, subject, addeddate). */
export function parseMirrorLive(docs: { identifier: string; title?: string; subject?: string | string[]; addeddate?: string }[], groups: string[], nowMs: number): MirrorLive {
  const perGruppo: Record<string, number> = {}
  for (const d of docs) {
    const subj = (Array.isArray(d.subject) ? d.subject : String(d.subject ?? '').split(';')).map((x) => x.trim().toLowerCase())
    for (const g of groups) if (subj.includes(g.toLowerCase())) perGruppo[g] = (perGruppo[g] ?? 0) + 1
  }
  const ultimi = docs
    .map((d) => ({ id: d.identifier, titolo: d.title ?? d.identifier, ms: Date.parse(d.addeddate ?? '') || 0 }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 8)
  return { copiati: docs.length, perGruppo, ultimi, lettoMs: nowMs }
}
