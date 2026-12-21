// LOS CAMBIOS DE UN MONTAJE (2026-12-16, sacado de montajeVivo.ts): qué cambió entre dos montajes y
// cómo se ponen los cambios sobre uno. Lo usan el editor (al guardar y en vivo) y el servidor, que corre
// este mismo código con Node (bin/armar/receta.mjs, UploadController::cambiosVideo). Sin nada del
// navegador: lo del socket quedó en montajeVivo.ts.

import type { Clip, Pista, Proyecto, Subtitulo } from './montajeVideo';

export type Cambios = Record<string, unknown>;

const GLOBALES = ['libre', 'subsGrabar', 'marcas', 'cuadro', 'mixer'] as const;

// JSON con las llaves ordenadas: para comparar sin que el orden de las llaves cuente.
function estable(x: unknown): string {
  return JSON.stringify(x === undefined ? null : x, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v,
  );
}

const sinClips = (p: Pista): Omit<Pista, 'clips'> => {
  const { clips: _c, ...resto } = p;
  return resto;
};

/** Lo que cambió de `a` a `b`. */
export function diferencias(a: Proyecto, b: Proyecto): Cambios {
  const d: Cambios = {};
  const aa = a as unknown as Record<string, unknown>;
  const bb = b as unknown as Record<string, unknown>;
  for (const k of GLOBALES) if (estable(aa[k]) !== estable(bb[k])) d[`g:${k}`] = bb[k] === undefined ? null : bb[k];
  const pa = new Map(a.pistas.map((p) => [p.id, p]));
  const pb = new Map(b.pistas.map((p) => [p.id, p]));
  for (const [id, p] of pb) if (!pa.has(id) || estable(sinClips(pa.get(id)!)) !== estable(sinClips(p))) d[`p:${id}`] = sinClips(p);
  for (const id of pa.keys()) if (!pb.has(id)) d[`p:${id}`] = null;
  if (estable(a.pistas.map((p) => p.id)) !== estable(b.pistas.map((p) => p.id))) d.orden = b.pistas.map((p) => p.id);
  const ca = new Map<string, { p: string; v: Clip }>();
  const cb = new Map<string, { p: string; v: Clip }>();
  for (const p of a.pistas) for (const c of p.clips) ca.set(c.id, { p: p.id, v: c });
  for (const p of b.pistas) for (const c of p.clips) cb.set(c.id, { p: p.id, v: c });
  for (const [id, x] of cb) if (!ca.has(id) || estable(ca.get(id)) !== estable(x)) d[`c:${id}`] = x;
  for (const id of ca.keys()) if (!cb.has(id)) d[`c:${id}`] = null;
  const sa = new Map((a.subtitulos || []).map((s) => [s.id, s]));
  const sb = new Map((b.subtitulos || []).map((s) => [s.id, s]));
  for (const [id, s] of sb) if (!sa.has(id) || estable(sa.get(id)) !== estable(s)) d[`s:${id}`] = s;
  for (const id of sa.keys()) if (!sb.has(id)) d[`s:${id}`] = null;
  return d;
}

export const hayCambios = (c: Cambios): boolean => Object.keys(c).length > 0;

/** `p` con los cambios puestos (el mismo orden que usa el servidor). */
export function aplicarCambios(p: Proyecto, cambios: Cambios): Proyecto {
  if (!hayCambios(cambios)) return p;
  const n = { ...p } as unknown as Record<string, unknown>;
  for (const k of GLOBALES) {
    const llave = `g:${k}`;
    if (!(llave in cambios)) continue;
    if (cambios[llave] === null) delete n[k];
    else n[k] = cambios[llave];
  }
  let pistas: Pista[] = p.pistas.map((q) => ({ ...q, clips: q.clips.slice() }));
  for (const [llave, v] of Object.entries(cambios)) {
    if (!llave.startsWith('p:')) continue;
    const id = llave.slice(2);
    const i = pistas.findIndex((q) => q.id === id);
    if (v === null) {
      if (i >= 0) pistas.splice(i, 1);
    } else if (i >= 0) pistas[i] = { ...(v as Pista), id, clips: pistas[i].clips };
    else pistas.push({ ...(v as Pista), id, clips: [] });
  }
  if (Array.isArray(cambios.orden)) {
    const orden = cambios.orden as string[];
    const pos = (id: string) => {
      const i = orden.indexOf(id);
      return i < 0 ? orden.length : i;
    };
    pistas = pistas
      .map((q, i) => ({ q, i }))
      .sort((x, y) => pos(x.q.id) - pos(y.q.id) || x.i - y.i)
      .map((x) => x.q);
  }
  const tocadas = new Set<Pista>();
  for (const [llave, v] of Object.entries(cambios)) {
    if (!llave.startsWith('c:')) continue;
    const id = llave.slice(2);
    for (const q of pistas) {
      const i = q.clips.findIndex((c) => c.id === id);
      if (i >= 0) q.clips.splice(i, 1);
    }
    if (v === null) continue;
    const x = v as { p: string; v: Clip };
    const q = pistas.find((r) => r.id === x.p);
    if (!q || !x.v) continue;
    q.clips.push({ ...x.v, id });
    tocadas.add(q);
  }
  for (const q of tocadas) q.clips.sort((x, y) => x.en - y.en);
  n.pistas = pistas;
  if (Object.keys(cambios).some((k) => k.startsWith('s:'))) {
    let subs: Subtitulo[] = ((p.subtitulos || []) as Subtitulo[]).slice();
    for (const [llave, v] of Object.entries(cambios)) {
      if (!llave.startsWith('s:')) continue;
      const id = llave.slice(2);
      subs = subs.filter((s) => s.id !== id);
      if (v !== null) subs.push({ ...(v as Subtitulo), id });
    }
    subs.sort((x, y) => x.en - y.en);
    if (subs.length) n.subtitulos = subs;
    else delete n.subtitulos;
  }
  return n as unknown as Proyecto;
}
