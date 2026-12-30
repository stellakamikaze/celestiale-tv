// Il frammento dell'indirizzo: una pagina con nome (#indice, #celestiale…) oppure un canale (#teatro, #teatro/scheda).
export interface HashTarget {
  id?: string
  page: number
  sec: number
}

export function parseHash(raw: string, slugs: Record<number, string>): HashTarget {
  let h: string
  try {
    h = decodeURIComponent(raw.replace(/^#/, ''))
  } catch {
    // #%E0 e simili: decodeURIComponent lancia URIError e la TV non partirebbe. Si va in onda sul primo canale.
    return { page: 0, sec: 1 }
  }
  const named = Object.entries(slugs).find(([, s]) => s === h)
  if (named) return { page: Number(named[0]), sec: 0 }
  const [id, tail] = h.split('/')
  return { id, page: 0, sec: tail === 'scheda' ? 2 : tail === 'vedi' ? 3 : 1 }
}
