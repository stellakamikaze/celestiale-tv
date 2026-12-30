export type ItemSource = 'youtube' | 'vimeo' | 'file'

export interface Item {
  /** Chiave stabile, unica nel canale (es. "yt:abc123", "ia:identificatore/file.mp4"). */
  key: string
  src: ItemSource
  /** ID YouTube, ID Vimeo oppure URL del file video. */
  ref: string
  /** Pagina originale da citare nei crediti. */
  page: string
  title: string
  year?: number
  author?: string
  /** Archivio di provenienza, per i crediti (es. "Archivio Luce", "UbuWeb"). */
  archive: string
  durS: number
  /** Descrizione originale della fonte, ripulita e tagliata (catalog/enrich.py). */
  desc?: string
  /** Scheda scritta da Celestiale sui soli dati della fonte (catalog/schede/, aggiunta da catalog/enrich.py). */
  scheda?: string
  /** Copia su archive.org (catalog/copie.json): il player la trasmette se l'originale non si vede più. */
  mirror?: { ref: string; page: string }
}

export interface Channel {
  id: string
  name: string
  epochMs: number
  items: Item[]
}

export interface Slot {
  item: Item
  /** Istante di inizio del video, in ms epoch. */
  startMs: number
  /** Secondi già trascorsi del video all'istante richiesto. */
  offsetS: number
}
