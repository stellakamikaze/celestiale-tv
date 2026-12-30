// Worker di celestiale.org: i file statici li serve Workers Static Assets (binding ASSETS), con gli header di public/_headers.
// Qui passano solo /api/* (run_worker_first in wrangler.jsonc): pagine e asset li serve ASSETS.
// - HTTP e www: dal 20/11/2026 li portano su https://celestiale.org due Redirect Rules della zona. Il ramo
//   qui sotto resta come riserva per le rotte del Worker, se le regole venissero tolte.
// - /api/e sono le visite su Plausible, servite dal dominio stesso perché gli adblock non le taglino. Niente cookie.
//   Lo script delle visite non sta in questo repo: chi pubblica una copia aggiunge il suo in index.html e in tools/prerender.mjs.
// - /api/segnala riceve il modulo di /segnala/ (worker/segnala.js) e lo salva nel KV SEGNALAZIONI.
// Le due API hanno un limite per IP (binding [[ratelimits]] in wrangler.jsonc): una raffica riceve 429
// invece di consumare le richieste del piano Free verso Plausible e il KV.
// Gli header di _headers non toccano le risposte generate qui: nosniff lo mette il Worker.

import { segnala } from "./segnala.js";

const PLAUSIBLE = "https://plausible.example.org"; // il tuo server Plausible
const DOMAIN = "celestiale.org";
const MAX_BODY = 4000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:" || url.hostname === "www.celestiale.org") {
      url.protocol = "https:";
      url.hostname = "celestiale.org";
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === "/api/e") {
      if (await oltreLimite(env.LIMITE_VISITE, request)) return troppe();
      return plausibleEvent(request);
    }
    if (url.pathname === "/api/segnala") {
      if (await oltreLimite(env.LIMITE_SEGNALA, request)) return troppe();
      return segnala(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};

function reply(status, headers = {}) {
  return new Response(null, { status, headers: { "x-content-type-options": "nosniff", ...headers } });
}

async function oltreLimite(limite, request) {
  if (!limite) return false;
  const { success } = await limite.limit({ key: request.headers.get("cf-connecting-ip") || "senza-ip" });
  return !success;
}

function troppe() {
  return reply(429, { "retry-after": "60" });
}

function plausibleHeaders(request) {
  // L'IP reale va in X-Plausible-IP, che Plausible legge prima degli altri header (dietro il Worker CF-Connecting-IP
  // sarebbe quello di Cloudflare). Plausible lo usa solo per l'hash giornaliero dei visitatori e non lo salva.
  return {
    "user-agent": request.headers.get("user-agent") || "",
    "x-plausible-ip": request.headers.get("cf-connecting-ip") || "",
    "content-type": "application/json",
  };
}

/** L'evento se è un oggetto JSON di celestiale.org (campo d, o domain), altrimenti null. */
export function parseEvent(text) {
  let event;
  try {
    event = JSON.parse(text);
  } catch {
    return null;
  }
  if (!event || typeof event !== "object" || Array.isArray(event)) return null;
  return (event.d ?? event.domain) === DOMAIN ? event : null;
}

async function plausibleEvent(request) {
  if (request.method !== "POST") return reply(405, { allow: "POST" });
  // Il limite si controlla prima di leggere il body: senza content-length (chunked) non si legge niente.
  const declared = Number(request.headers.get("content-length"));
  if (!request.headers.has("content-length") || !Number.isInteger(declared) || declared < 0 || declared > MAX_BODY) {
    return reply(413);
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) return reply(413);
  const event = parseEvent(text);
  if (!event) return reply(400);
  try {
    const response = await fetch(PLAUSIBLE + "/api/event", {
      method: "POST",
      headers: plausibleHeaders(request),
      body: JSON.stringify(event),
    });
    return reply(response.status);
  } catch {
    return reply(202);
  }
}
