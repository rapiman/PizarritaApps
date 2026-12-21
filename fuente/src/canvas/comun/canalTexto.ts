// EL CANAL DEL TEXTO EN VIVO (2026-09-25): los mensajes `texto_*` del socket del tablero,
// repartidos por idea. Lo usa `TextoVivo.tsx`; el servidor está en tiempo-real/textos.js.

export type MensajeTexto = { tipo: string; idea: number } & Record<string, unknown>;

// Por idea y, si es una versión en otro idioma (2026-10-01), por idioma: '12' o '12:EN'.
const oyentes = new Map<string, Set<(m: MensajeTexto) => void>>();
const claveTexto = (idea: number, idioma?: string) => (idioma ? `${idea}:${idioma}` : String(idea));

export function escucharTexto(idea: number, f: (m: MensajeTexto) => void, idioma?: string): () => void {
  const k = claveTexto(idea, idioma);
  let s = oyentes.get(k);
  if (!s) {
    s = new Set();
    oyentes.set(k, s);
  }
  s.add(f);
  return () => {
    const t = oyentes.get(k);
    if (!t) return;
    t.delete(f);
    if (t.size === 0) oyentes.delete(k);
  };
}

/** Lo llama `tiempoReal` con cada mensaje `texto_*` que llega. */
export function recibirTexto(m: Record<string, unknown>): void {
  const idea = Number(m.idea);
  if (!Number.isFinite(idea)) return;
  const s = oyentes.get(claveTexto(idea, typeof m.idioma === 'string' ? m.idioma : ''));
  if (!s) return;
  const msg = { ...m, idea } as MensajeTexto;
  s.forEach((f) => f(msg));
}

// base64 <-> bytes, para las actualizaciones Yjs.
export function aBase64(u: Uint8Array): string {
  let s = '';
  const TROZO = 0x8000;
  for (let i = 0; i < u.length; i += TROZO) s += String.fromCharCode(...u.subarray(i, i + TROZO));
  return btoa(s);
}

export function deBase64(t: string): Uint8Array {
  const s = atob(t);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
