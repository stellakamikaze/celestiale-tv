// Segnalazioni di fonti da salvare (pagina /segnala/, generata da tools/prerender.mjs).
// Le domande sono quelle del modulo «Emergency YouTube Safeguard System» di Federico (aprile 2025):
// cosa salvare, perché, altri link. Più un contatto facoltativo, per rispondere.
// Si salva quello che la persona scrive, con data e paese (request.cf.country), nel KV SEGNALAZIONI (chiave
// s:<data>-<caso>). L'IP non si salva: il tetto giornaliero conta un hash di IP e giorno che scade in due giorni.
// Niente cookie. Il testo del modulo in tools/prerender.mjs dice le stesse cose.
// Si leggono con `npm run segnalazioni`.

export const LIMITS = { cosa: 1000, perche: 3000, altri: 3000, contatto: 200 };
const PER_GIORNO = 20; // per indirizzo, contro chi riempie il modulo a macchina

/** I campi del modulo, puliti e controllati. `trappola` è il campo nascosto che solo un programma compila. */
export function parse(form) {
  const get = (k) => String(form.get(k) ?? "").replace(/\r\n/g, "\n").trim();
  const data = { cosa: get("cosa"), perche: get("perche"), altri: get("altri"), contatto: get("contatto") };
  const errors = [];
  if (data.cosa.length < 3) errors.push("cosa");
  for (const [k, max] of Object.entries(LIMITS)) if (data[k].length > max) errors.push(k);
  return { data, errors, trappola: get("sito") !== "" };
}

async function sha(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const back = (url, path) => Response.redirect(new URL(path, url).toString(), 303);

export async function segnala(request, env) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
  if (Number(request.headers.get("content-length") || 0) > 20000) return new Response(null, { status: 413 });
  const url = new URL(request.url);
  let form;
  try {
    form = await request.formData();
  } catch {
    return back(url, "/segnala/errore/");
  }
  const { data, errors, trappola } = parse(form);
  // Un programma che compila il campo nascosto riceve la stessa risposta di una persona, ma non si salva niente.
  if (trappola) return back(url, "/segnala/grazie/");
  if (errors.length) return back(url, "/segnala/errore/");

  // Tetto giornaliero per indirizzo: si conta un hash di IP e giorno, che scade da solo dopo due giorni.
  const day = new Date().toISOString().slice(0, 10);
  const rl = `rl:${await sha(`${request.headers.get("cf-connecting-ip") || ""}|${day}`)}`;
  const count = Number((await env.SEGNALAZIONI.get(rl)) || 0);
  if (count >= PER_GIORNO) return back(url, "/segnala/errore/");
  await env.SEGNALAZIONI.put(rl, String(count + 1), { expirationTtl: 172800 });

  const quando = new Date().toISOString();
  const key = `s:${quando}-${crypto.randomUUID().slice(0, 8)}`;
  await env.SEGNALAZIONI.put(key, JSON.stringify({ ...data, quando, paese: request.cf?.country ?? null }));
  return back(url, "/segnala/grazie/");
}
