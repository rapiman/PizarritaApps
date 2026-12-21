// LOS TRAMOS QUE LA VISTA PREVIA NO PUEDE MOSTRAR BIEN (2026-09-28; JP: «mostremos rojo lo que no se
// puede mostrar sin renderear… mostremos todo, ojalá con algún tip»). Como la barra de render de
// Final Cut: una franja sobre la regla.
//   rojo      el navegador no lo puede mostrar como va a salir (efectos que no se simulan, al revés)
//   amarillo  se puede mostrar, pero son muchos videos a la vez y puede trabarse
// Estos tramos se preparan en el servidor (un video corto, más chico, con su sonido) y, ya
// preparados (verde), la vista previa usa ese video en vez de las capas sueltas.

import { esImagen, finClip, pistaActiva, tomarRango } from './montajeVideo';
import type { Clip, Efecto, Pista, Proyecto, TipoEfecto } from './montajeVideo';

// Lo que no se ve (o no se oye) en la vista previa.
export const SIN_PREVIA_TIPOS: TipoEfecto[] = ['estela', 'ecocuadros', 'estabilizar', 'tonoarriba', 'tonoabajo', 'ruido'];
const NOMBRE_EFECTO: Record<string, string> = {
  estela: 'estela',
  ecocuadros: 'eco de cuadros',
  estabilizar: 'estabilizar',
  tonoarriba: 'tono más agudo',
  tonoabajo: 'tono más grave',
  ruido: 'quitar ruido',
};
// Más de estos videos a la vez, amarillo.
const VIDEOS_A_LA_VEZ = 2;
// Un tramo largo se prepara por pedazos: un cambio vuelve a preparar solo su pedazo.
const PEDAZO = 20;

export type Clase = 'rojo' | 'amarillo' | 'pedido';
export interface Tramo {
  a: number;
  b: number;
  clase: Clase;
  motivo: string;
}

const activo = (e: Efecto, d: number) => d >= (e.desde || 0) - 0.001 && (e.dura === undefined || d < (e.desde || 0) + e.dura);

function queHay(pr: Proyecto, t: number): { clase: Clase | null; motivo: string } {
  const rojos = new Set<string>();
  let videos = 0;
  for (const p of pr.pistas) {
    if (!pistaActiva(pr, p)) continue;
    for (const e of p.efectos || []) if (SIN_PREVIA_TIPOS.includes(e.t) && activo(e, t)) rojos.add(NOMBRE_EFECTO[e.t] || e.t);
    for (const c of p.clips) {
      if (t < c.en || t >= finClip(c)) continue;
      if (c.r && c.f && !esImagen(c.f) && !c.texto) rojos.add(p.tipo === 'video' ? 'al revés' : 'sonido al revés');
      for (const e of c.efectos || []) if (SIN_PREVIA_TIPOS.includes(e.t) && activo(e, t - c.en)) rojos.add(NOMBRE_EFECTO[e.t] || e.t);
      if (p.tipo === 'video' && c.f && !c.texto && !esImagen(c.f)) videos += 1;
    }
  }
  if (rojos.size) return { clase: 'rojo', motivo: `No se ve igual en la vista previa: ${[...rojos].join(', ')}` };
  if (videos > VIDEOS_A_LA_VEZ) return { clase: 'amarillo', motivo: `${videos} videos a la vez: puede trabarse` };
  return { clase: null, motivo: '' };
}

/** Los tramos pesados de la línea, ya partidos en pedazos. */
export function tramosPesados(pr: Proyecto): Tramo[] {
  const bordes = new Set<number>([0]);
  const poner = (x: number) => {
    if (isFinite(x) && x >= 0) bordes.add(Math.round(x * 1000) / 1000);
  };
  for (const p of pr.pistas) {
    for (const e of p.efectos || []) {
      poner(e.desde || 0);
      if (e.dura !== undefined) poner((e.desde || 0) + e.dura);
    }
    for (const c of p.clips) {
      poner(c.en);
      poner(finClip(c));
      for (const e of c.efectos || []) {
        poner(c.en + (e.desde || 0));
        if (e.dura !== undefined) poner(c.en + (e.desde || 0) + e.dura);
      }
    }
  }
  const xs = [...bordes].sort((x, y) => x - y);
  const crudos: Tramo[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i];
    const b = xs[i + 1];
    if (b - a < 0.02) continue;
    const q = queHay(pr, (a + b) / 2);
    if (!q.clase) continue;
    const ult = crudos[crudos.length - 1];
    if (ult && ult.clase === q.clase && ult.motivo === q.motivo && Math.abs(ult.b - a) < 0.001) ult.b = b;
    else crudos.push({ a, b, clase: q.clase, motivo: q.motivo });
  }
  return partir(crudos);
}

export function partir(ts: Tramo[]): Tramo[] {
  const out: Tramo[] = [];
  for (const t of ts) {
    const n = Math.max(1, Math.ceil((t.b - t.a) / PEDAZO - 0.001));
    const paso = (t.b - t.a) / n;
    for (let i = 0; i < n; i++) out.push({ ...t, a: Math.round((t.a + i * paso) * 1000) / 1000, b: i === n - 1 ? t.b : Math.round((t.a + (i + 1) * paso) * 1000) / 1000 });
  }
  return out;
}

/**
 * El montaje de un tramo solo [a, b), empezando en 0, en 540 de alto (la forma del video que
 * sale) y sin subtítulos (esos los pone la vista previa encima). Con llaves fijas, para que el
 * mismo tramo dé el mismo montaje (y así lo ya preparado se reconoce).
 */
export function montajeDelTramo(pr: Proyecto, a: number, b: number, salida: { w: number; h: number }): Proyecto {
  const alto = Math.min(540, salida.h);
  const ancho = Math.max(16, Math.round((alto * salida.w) / salida.h / 2) * 2);
  const pistas: Pista[] = pr.pistas.map((p) => {
    const clips: Clip[] = tomarRango(p, a, b).map((c, i) => ({ ...c, id: `${p.id}_${i}` }));
    const n: Pista = { ...p, clips };
    if (p.efectos) {
      const efs: Efecto[] = [];
      for (const e of p.efectos) {
        const d0 = e.desde || 0;
        const d1 = e.dura === undefined ? Infinity : d0 + e.dura;
        const n0 = Math.max(d0, a) - a;
        const n1 = Math.min(d1, b) - a;
        if (n1 - n0 <= 0.001) continue;
        const u: Efecto = { ...e };
        if (n0 > 0) u.desde = Math.round(n0 * 1000) / 1000;
        else delete u.desde;
        if (isFinite(n1) && n1 < b - a - 0.001) u.dura = Math.round((n1 - n0) * 1000) / 1000;
        else delete u.dura;
        efs.push(u);
      }
      if (efs.length) n.efectos = efs;
      else delete n.efectos;
    }
    return n;
  });
  // Un tramo que no llega al final: se completa en negro y silencio (el render mide por los clips).
  const { subtitulos: _s, subsGrabar: _g, marcas: _m, ...resto } = pr;
  return { ...resto, pistas, cuadro: { w: ancho, h: alto } };
}

// JSON con las llaves ordenadas.
export function estable(x: unknown): string {
  return JSON.stringify(x, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0))) : v,
  );
}

/** La llave de lo preparado: `<idea>_<24 hex>` (sha-256 del montaje del tramo). */
export async function llaveDelTramo(idea: number, m: Proyecto): Promise<string> {
  const datos = new TextEncoder().encode(estable(m));
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', datos));
  return `${idea}_${[...h.slice(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}
