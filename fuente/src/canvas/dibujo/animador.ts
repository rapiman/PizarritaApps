// PIZARRANIMATOR (2026-10-05; claude/pizarrita-animacion.md, ARQUITECTURA §32).
//
// Una animación es un DIBUJO con `config.animacion` (JP: «debería paint vivir medio dentro de esto»):
// mismo tipo de idea, mismos trazos (original + curva), la misma caja de herramientas de Paint en
// cada tema. Lo que agrega: capas (acá), y después la línea de tiempo y las claves (motorAnimacion.ts).
// Lo que no tiene capa (lo traído de un Paint) va en la de más abajo.

import { consultarServidorY } from '../comun/servidor';
import { curvaCR, facilitar, indiceTramo, mezclar, valorEn, type CanalNum, type ClaveNum, type Interp } from './motorAnimacion';
import type { Curva } from './curvas';
import { leerDatosCapa, type DatosCapa } from './animadorCapas';

export type CapaAnim = {
  capa: number;
  nombre: string;
  orden: number;
  visible: boolean;
  bloqueada: boolean;
  /** 'dibujo' o una contenedora (como Moho): 'huesos' (etapa 4), 'grupo', 'interruptor' (muestra una de las
   *  suyas por vez) y 'particulas' (sus capas son los modelos de las partículas) (etapa 6). */
  tipo: TipoCapa;
  /** La capa contenedora que la contiene (0 = suelta). */
  padre: number;
  /** Capa de huesos (5a): lo suelto de sus capas sigue a los huesos cercanos. Prendida por defecto. */
  flexible: boolean;
  /** 6: lo propio de cada capa (animadorCapas.ts, `DatosCapa`). */
  datos: DatosCapa;
};
export type TipoCapa = 'dibujo' | 'huesos' | 'grupo' | 'interruptor' | 'particulas';
export const CONTENEDORAS: readonly TipoCapa[] = ['huesos', 'grupo', 'interruptor', 'particulas'];
export function esContenedora(c: { tipo: TipoCapa }): boolean {
  return c.tipo !== 'dibujo';
}

// `ConfigAnimacion`/`configAnimacion` viven en animadorComun.ts (lo único del animador que usa la
// entrada); acá se re-exportan para quien ya los importaba de este archivo.
export { configAnimacion, type ConfigAnimacion } from './animadorComun';

/** Las capas que llegan de `consulta_animacion_capas`, de abajo hacia arriba. */
export function leerCapas(filas: unknown[]): CapaAnim[] {
  return filas
    .map((f) => f as Record<string, unknown>)
    .filter((f) => Number(f.capa) > 0)
    .map((f) => ({
      capa: Number(f.capa),
      nombre: String(f.nombre ?? ''),
      orden: Number(f.orden) || 0,
      visible: Number(f.visible) !== 0,
      bloqueada: Number(f.bloqueada) !== 0,
      tipo: (['huesos', 'grupo', 'interruptor', 'particulas'].includes(String(f.tipo)) ? f.tipo : 'dibujo') as TipoCapa,
      padre: Number(f.padre) || 0,
      flexible: f.flexible === undefined ? true : Number(f.flexible) !== 0,
      datos: leerDatosCapa(f.datos),
    }))
    .sort((a, b) => a.orden - b.orden || a.capa - b.capa);
}

export function cargarCapas(idea: number, cb: (capas: CapaAnim[]) => void): void {
  consultarServidorY('consulta_animacion_capas', { idea }, (data) => {
    cb(leerCapas(Array.isArray(data.rows) ? data.rows : []));
  });
}

/** El nombre que se ve: el puesto, o «Capa N» por su lugar desde abajo. */
export function nombreDeCapa(c: CapaAnim, i: number, palabra: string): string {
  return c.nombre.trim() || `${palabra} ${i + 1}`;
}

// ---- Las claves y la pose (paso 3b) ----
//
// Como en Moho, los trazos viven todo el tiempo: el trazo guardado es la pose de partida y las claves
// lo mueven (por PIEZA: un trazo editado sigue siendo la misma pieza). Canales de una pieza:
//   tx, ty  corrimiento en píxeles de la hoja      rot  giro en grados (sobre el centro del trazo)
//   esc     escala (1 = igual)                       alfa opacidad (0..1)
//   vis     se ve (1) o no (0), siempre de golpe
// Una clave dice el valor en un cuadro y cómo se llega a ella (motorAnimacion.ts: la decide la que
// llega). Antes de la primera y después de la última, el canal se queda en esa.


//   gros    grosor de la línea (1 = el suyo)
// Y dos de varios valores (3c): `nodos`, lo que se corre cada punto de la curva y sus manijas (6 por
// punto: x, y, entraX, entraY, saleX, saleY, sobre la curva de partida), y `color`, [r, g, b].
// 6a: `relleno`, el color del relleno [r, g, b] (como en Moho, el relleno es parte del trazo).
export const CANALES = ['tx', 'ty', 'rot', 'esc', 'alfa', 'vis', 'gros'] as const;
export const CANALES_LISTA = ['nodos', 'color', 'relleno'] as const;
export type Canal = (typeof CANALES)[number];
export type CanalLista = (typeof CANALES_LISTA)[number];
export type Pose = Record<Canal, number> & { nodos?: number[]; color?: number[]; relleno?: number[] };
export const POSE_QUIETA: Pose = { tx: 0, ty: 0, rot: 0, esc: 1, alfa: 1, vis: 1, gros: 1 };
/** Una clave de un canal de varios valores: lleva la lista en `l` (y `v` en 0). */
export type ClaveLista = ClaveNum & { l: number[] };

/** Las claves de una animación: pieza → canal → canal del motor (claves ordenadas por cuadro). */
export type ClavesAnim = Map<number, Map<string, CanalNum>>;

export function leerClaves(filas: unknown[], accion = 0): ClavesAnim {
  const m: ClavesAnim = new Map();
  for (const f0 of filas) {
    const f = f0 as Record<string, unknown>;
    // 5e: las de una acción (smart bone) son otra línea de tiempo.
    if ((Number(f.accion) || 0) !== accion) continue;
    const pieza = Number(f.pieza);
    const canal = String(f.canal || '');
    let v: unknown = f.valor;
    if (typeof v === 'string') {
      try {
        v = JSON.parse(v);
      } catch {
        continue;
      }
    }
    const lista = Array.isArray(v) && v.every((x) => typeof x === 'number');
    // Pieza negativa: un hueso (-hueso; etapa 4).
    if (!pieza || !canal || (typeof v !== 'number' && !lista)) continue;
    const interp: Interp = f.interp === 'lineal' || f.interp === 'escalon' || f.interp === 'curva' ? f.interp : 'suave';
    if (!m.has(pieza)) m.set(pieza, new Map());
    const canales = m.get(pieza)!;
    if (!canales.has(canal)) canales.set(canal, { claves: [] });
    const t = Number(f.cuadro) || 0;
    if (lista) canales.get(canal)!.claves.push({ t, v: 0, l: v as number[], interp } as ClaveLista);
    else canales.get(canal)!.claves.push({ t, v: v as number, interp: canal === 'vis' ? 'escalon' : interp });
  }
  for (const canales of m.values()) for (const c of canales.values()) c.claves.sort((a, b) => a.t - b.t);
  return m;
}

export function cargarClaves(idea: number, cb: (claves: ClavesAnim) => void): void {
  consultarServidorY('consulta_animacion_claves', { idea }, (data) => cb(leerClaves(Array.isArray(data.rows) ? data.rows : [])));
}

/** Todas: la animación (0) y cada acción, por separado. */
export function cargarClavesTodas(idea: number, cb: (todas: Map<number, ClavesAnim>) => void): void {
  consultarServidorY('consulta_animacion_claves', { idea }, (data) => {
    const filas = Array.isArray(data.rows) ? data.rows : [];
    const ids = new Set<number>([0, ...filas.map((f) => Number((f as Record<string, unknown>).accion) || 0)]);
    cb(new Map([...ids].map((a) => [a, leerClaves(filas, a)])));
  });
}

/** La pose de una pieza en un cuadro (puede ser fraccionario al reproducir). */
export function poseDe(claves: ClavesAnim, pieza: number, cuadro: number): Pose {
  const canales = claves.get(pieza);
  if (!canales) return POSE_QUIETA;
  const p = { ...POSE_QUIETA };
  for (const k of CANALES) {
    const c = canales.get(k);
    if (c) p[k] = valorEn(c, k === 'vis' ? Math.floor(cuadro + 1e-6) : cuadro, POSE_QUIETA[k]);
  }
  for (const k of CANALES_LISTA) {
    const l = listaEn(canales.get(k), cuadro);
    if (l) p[k] = l;
  }
  return p;
}

/** El valor de un canal de varios valores en un cuadro (cada elemento como un canal; las listas de
 *  largo distinto se completan con el último valor conocido o 0). */
export function listaEn(c: CanalNum | undefined, t: number): number[] | null {
  if (!c || c.claves.length === 0) return null;
  const cl = c.claves as ClaveLista[];
  const x = indiceTramo(cl.length, (i) => cl[i].t, t);
  if (!x) return null;
  if ('fijo' in x) return cl[x.fijo].l;
  const a = cl[x.i].l;
  const b = cl[x.i + 1].l;
  const it = cl[x.i + 1].interp || 'lineal';
  const u = facilitar(x.u, it);
  const n = Math.max(a.length, b.length);
  if (it === 'curva') {
    const p0 = (cl[x.i - 1] || cl[x.i]).l;
    const p3 = (cl[x.i + 2] || cl[x.i + 1]).l;
    return Array.from({ length: n }, (_, k) => curvaCR(p0[k] ?? a[k] ?? 0, a[k] ?? 0, b[k] ?? 0, p3[k] ?? b[k] ?? 0, u));
  }
  return Array.from({ length: n }, (_, k) => mezclar(a[k] ?? 0, b[k] ?? 0, u));
}

/** La curva de partida con lo que se corre cada punto (canal `nodos`). */
export function curvaPosada(c: Curva, nodos: number[] | undefined): Curva {
  if (!nodos || nodos.length === 0) return c;
  return {
    ...c,
    n: c.n.map((q, i) => {
      const d = nodos.slice(i * 6, i * 6 + 6);
      if (d.length < 6) return q;
      const r = q.slice() as typeof q;
      for (let k = 0; k < 2; k++) r[k] = (q[k] as number) + d[k];
      for (let k = 3; k < 7; k++) r[k] = ((q[k] as number) || 0) + d[k - 1];
      return r;
    }),
  };
}

/** Lo que se corre cada punto (y sus manijas) de `vista` respecto de `base` (misma cantidad de puntos). */
export function nodosEntre(base: Curva, vista: Curva): number[] | null {
  if (base.n.length !== vista.n.length) return null;
  const d: number[] = [];
  base.n.forEach((q, i) => {
    const w = vista.n[i];
    d.push((w[0] as number) - (q[0] as number), (w[1] as number) - (q[1] as number));
    for (let k = 3; k < 7; k++) d.push(((w[k] as number) || 0) - ((q[k] as number) || 0));
  });
  return d.map((v) => Math.round(v * 100) / 100);
}

/** El color [r, g, b] de un #rrggbb (o null). */
export function rgbDe(hex: string | null | undefined): number[] | null {
  const m = /^#?([0-9a-f]{6})/i.exec(String(hex || ''));
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function hexDe(rgb: number[]): string {
  return '#' + rgb.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function esQuieta(p: Pose): boolean {
  return p.tx === 0 && p.ty === 0 && p.rot === 0 && p.esc === 1 && p.alfa === 1 && p.vis === 1 && p.gros === 1 && !p.nodos && !p.color && !p.relleno;
}

/** El `transform` de SVG de una pose sobre el centro `c` del trazo. */
export function transformPose(p: Pose, c: readonly [number, number]): string {
  return `translate(${c[0] + p.tx} ${c[1] + p.ty}) rotate(${p.rot}) scale(${p.esc}) translate(${-c[0]} ${-c[1]})`;
}

/** Un punto de la pose de partida, donde se ve con la pose. */
export function aplicarPose(p: Pose, c: readonly [number, number], x: number, y: number): [number, number] {
  const a = (p.rot * Math.PI) / 180;
  const dx = (x - c[0]) * p.esc;
  const dy = (y - c[1]) * p.esc;
  return [c[0] + p.tx + dx * Math.cos(a) - dy * Math.sin(a), c[1] + p.ty + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** Al revés: un punto de la pantalla, en la pose de partida (para saber qué se tocó). */
export function deshacerPose(p: Pose, c: readonly [number, number], x: number, y: number): [number, number] {
  const a = (-p.rot * Math.PI) / 180;
  const dx = x - c[0] - p.tx;
  const dy = y - c[1] - p.ty;
  const e = Math.abs(p.esc) > 1e-6 ? p.esc : 1e-6;
  return [c[0] + (dx * Math.cos(a) - dy * Math.sin(a)) / e, c[1] + (dx * Math.sin(a) + dy * Math.cos(a)) / e];
}

/** El recuadro que ocupa en pantalla un recuadro de la pose de partida. */
export function recuadroPosado(p: Pose, c: readonly [number, number], r: { x0: number; y0: number; x1: number; y1: number }) {
  const q = [aplicarPose(p, c, r.x0, r.y0), aplicarPose(p, c, r.x1, r.y0), aplicarPose(p, c, r.x0, r.y1), aplicarPose(p, c, r.x1, r.y1)];
  return { x0: Math.min(...q.map((v) => v[0])), y0: Math.min(...q.map((v) => v[1])), x1: Math.max(...q.map((v) => v[0])), y1: Math.max(...q.map((v) => v[1])) };
}

/** Mover o escalar lo que se ve (`tf` de la selección de Paint: o + s·(p − o) + d) sobre una pose:
 *  la pose nueva. El giro y la opacidad no cambian. */
export function componer(p: Pose, c: readonly [number, number], tf: { dx: number; dy: number; s: number; ox: number; oy: number }): Pose {
  return {
    ...p,
    esc: p.esc * tf.s,
    tx: tf.s * (c[0] + p.tx - tf.ox) + tf.ox + tf.dx - c[0],
    ty: tf.s * (c[1] + p.ty - tf.oy) + tf.oy + tf.dy - c[1],
  };
}

/** Los cuadros donde una pieza (o cualquiera, sin pieza) tiene alguna clave. */
export function cuadrosConClave(claves: ClavesAnim, pieza?: number): Set<number> {
  const s = new Set<number>();
  for (const [p, canales] of claves) {
    if (pieza !== undefined && p !== pieza) continue;
    for (const c of canales.values()) for (const k of c.claves) s.add(k.t);
  }
  return s;
}

/** Poner una clave en la copia local (antes de que vuelva del servidor): lista nueva. */
export function ponerLocal(claves: ClavesAnim, pieza: number, canal: Canal, cuadro: number, v: number, interp: Interp): ClavesAnim {
  const m: ClavesAnim = new Map([...claves].map(([p, cs]) => [p, new Map([...cs].map(([k, c]) => [k, { ...c, claves: [...c.claves] }]))]));
  if (!m.has(pieza)) m.set(pieza, new Map());
  const cs = m.get(pieza)!;
  if (!cs.has(canal)) cs.set(canal, { claves: [] });
  const lista = cs.get(canal)!.claves.filter((k) => k.t !== cuadro);
  lista.push({ t: cuadro, v, interp: canal === 'vis' ? 'escalon' : interp } as ClaveNum);
  lista.sort((a, b) => a.t - b.t);
  cs.get(canal)!.claves = lista;
  return m;
}

/** Poner una clave de varios valores en la copia local. */
export function ponerLocalLista(claves: ClavesAnim, pieza: number, canal: CanalLista, cuadro: number, l: number[], interp: Interp): ClavesAnim {
  const m: ClavesAnim = new Map([...claves].map(([p, cs]) => [p, new Map([...cs].map(([k, c]) => [k, { ...c, claves: [...c.claves] }]))]));
  if (!m.has(pieza)) m.set(pieza, new Map());
  const cs = m.get(pieza)!;
  if (!cs.has(canal)) cs.set(canal, { claves: [] });
  const lista = cs.get(canal)!.claves.filter((k) => k.t !== cuadro);
  lista.push({ t: cuadro, v: 0, l, interp } as ClaveLista);
  lista.sort((a, b) => a.t - b.t);
  cs.get(canal)!.claves = lista;
  return m;
}

/** La pieza de un trazo (la identidad que sigue a sus ediciones). */
export function piezaDe(t: { trazo: number | string; pieza?: number | string | null }): number {
  return Number(t.pieza) || Number(t.trazo) || 0;
}

// ---- Capas en árbol (etapa 4) ----

/** Las capas en el orden en que se pintan (de abajo hacia arriba): cada contenedora seguida de las suyas
 *  (por su orden), a cualquier profundidad (etapa 6). Una capa cuyo padre ya no está (o no es
 *  contenedora), suelta. `nivel`: la profundidad. */
export function capasEnArbol(capas: CapaAnim[]): { c: CapaAnim; nivel: number }[] {
  const porId = new Map(capas.map((c) => [c.capa, c]));
  const padreDe = (c: CapaAnim) => {
    const pa = c.padre ? porId.get(c.padre) : undefined;
    return pa && esContenedora(pa) && pa.capa !== c.capa ? pa.capa : 0;
  };
  const hijos = new Map<number, CapaAnim[]>();
  for (const c of capas) {
    const pa = padreDe(c);
    if (!hijos.has(pa)) hijos.set(pa, []);
    hijos.get(pa)!.push(c);
  }
  const out: { c: CapaAnim; nivel: number }[] = [];
  const vistos = new Set<number>();
  const bajar = (pa: number, nivel: number) => {
    for (const c of hijos.get(pa) || []) {
      if (vistos.has(c.capa) || nivel > 32) continue;
      vistos.add(c.capa);
      out.push({ c, nivel });
      if (esContenedora(c)) bajar(c.capa, nivel + 1);
    }
  };
  bajar(0, 0);
  // Lo que quedó en un ciclo (no debería), suelto al final.
  for (const c of capas) if (!vistos.has(c.capa)) out.push({ c, nivel: 0 });
  return out;
}

// ---- Los huesos (etapa 4) ----
//
// Como Moho: un hueso nace en su ORIGEN y apunta con su ÁNGULO, de su LARGO. Se guarda en la pose de
// partida, en coordenadas del lienzo. Animado (claves de la pieza -hueso: rot, tx, ty), gira sobre su
// origen y se corre; sus hijos lo siguen. D(hueso) lleva un punto de la pose de partida a donde queda
// en el cuadro: D = D(padre) · T(origen + corrimiento) · R(giro) · T(−origen).

export type Hueso = {
  hueso: number;
  capa: number;
  padre: number;
  x: number;
  y: number;
  ang: number;
  largo: number;
  nombre: string;
  /** Alcance sobre lo suelto (5a), en px del lienzo; 0 = automático (`alcanceDe`). */
  fuerza: number;
  /** 5b: el IK no lo mueve. */
  fijo: boolean;
  /** 5c: límites de giro (grados respecto de la pose de partida); null = sin límite. */
  minAng: number | null;
  maxAng: number | null;
};
/** Una matriz de SVG [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Mat = [number, number, number, number, number, number];
export const IDENTIDAD: Mat = [1, 0, 0, 1, 0, 0];

export function leerHuesos(filas: unknown[]): Hueso[] {
  return filas
    .map((f) => f as Record<string, unknown>)
    .filter((f) => Number(f.hueso) > 0)
    .map((f) => ({
      hueso: Number(f.hueso),
      capa: Number(f.capa) || 0,
      padre: Number(f.padre) || 0,
      x: Number(f.x) || 0,
      y: Number(f.y) || 0,
      ang: Number(f.ang) || 0,
      largo: Number(f.largo) || 40,
      nombre: String(f.nombre ?? ''),
      fuerza: Number(f.fuerza) || 0,
      fijo: Number(f.fijo) === 1,
      minAng: f.min_ang === undefined || f.min_ang === null || f.min_ang === '' ? null : Number(f.min_ang),
      maxAng: f.max_ang === undefined || f.max_ang === null || f.max_ang === '' ? null : Number(f.max_ang),
    }));
}

export function cargarHuesos(idea: number, cb: (h: Hueso[]) => void): void {
  consultarServidorY('consulta_animacion_huesos', { idea }, (data) => cb(leerHuesos(Array.isArray(data.rows) ? data.rows : [])));
}

export function multiplicar(m: Mat, n: Mat): Mat {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}
export function invertir(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-9;
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}
export function aplicar(m: Mat, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}
/** El giro (grados) de una matriz rígida. */
export function giroDe(m: Mat): number {
  return (Math.atan2(m[1], m[0]) * 180) / Math.PI;
}
export function matrizSvg(m: Mat): string {
  return `matrix(${m.map((v) => Math.round(v * 10000) / 10000).join(' ')})`;
}
function girarSobre(grados: number, cx: number, cy: number): Mat {
  const a = (grados * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
}

/** Estirar a lo largo de un eje (grados) que pasa por (cx, cy): `f` en el eje, 1 a lo ancho. */
function estirarSobre(grados: number, f: number, cx: number, cy: number): Mat {
  const a = (grados * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  // R(a) · S(f, 1) · R(−a), alrededor del punto.
  const m00 = c * c * f + s * s;
  const m01 = c * s * (f - 1);
  const m11 = s * s * f + c * c;
  return [m00, m01, m01, m11, cx - m00 * cx - m01 * cy, cy - m01 * cx - m11 * cy];
}

/** Lo que mueve cada hueso en un cuadro (pose de partida → cuadro). `rotDe`: giros que reemplazan los
 *  de las claves (el IK prueba giros sin tocar las claves).
 *  ESTIRAR (5d, canal `esc` de la pieza −hueso): el hueso se estira a lo largo de sí mismo y lleva lo
 *  suyo estirado; sus hijos siguen su punta pero NO heredan el estirón (como Moho): cada hueso tiene
 *  una matriz rígida (`rig`, la que pasa a los hijos) y la suya con el estirón (la que se devuelve). */
export function deformaciones(huesos: Hueso[], claves: ClavesAnim, cuadro: number, rotDe?: Map<number, number>, ajuste?: AjustePose | null): Map<number, Mat> {
  const porId = new Map(huesos.map((h) => [h.hueso, h]));
  const hecho = new Map<number, Mat>();
  const rig = new Map<number, Mat>();
  const de = (h: Hueso, prof: number): Mat => {
    const ya = hecho.get(h.hueso);
    if (ya) return ya;
    const pa = h.padre && porId.has(h.padre) && prof < 64 ? porId.get(h.padre)! : null;
    let base: Mat = IDENTIDAD;
    if (pa) {
      const llenoPadre = de(pa, prof + 1);
      const rigPadre = rig.get(pa.hueso)!;
      // El origen del hijo va a donde lo lleva el padre estirado; el resto, rígido.
      const [ox, oy] = aplicar(llenoPadre, h.x, h.y);
      const [rx, ry] = aplicar(rigPadre, h.x, h.y);
      base = multiplicar([1, 0, 0, 1, ox - rx, oy - ry], rigPadre);
    }
    const ps0 = poseDe(claves, -h.hueso, cuadro);
    // 5e: lo que suman las acciones de los smart bones (el giro que prueba el IK también lo lleva).
    const ps = ajuste ? ajuste(-h.hueso, ps0) : ps0;
    const rot = rotDe?.has(h.hueso) ? rotDe.get(h.hueso)! + (ps.rot - ps0.rot) : ps.rot;
    const r = multiplicar(base, multiplicar([1, 0, 0, 1, ps.tx, ps.ty], girarSobre(rot, h.x, h.y)));
    rig.set(h.hueso, r);
    const esc = Math.max(0.05, ps.esc || 1);
    const m = Math.abs(esc - 1) > 1e-6 ? multiplicar(r, estirarSobre(h.ang, esc, h.x, h.y)) : r;
    hecho.set(h.hueso, m);
    return m;
  };
  for (const h of huesos) de(h, 0);
  return hecho;
}

/** ¿Es rígida? (giro y corrimiento, sin estirar): sus columnas miden 1 y son perpendiculares. */
export function esRigida(m: Mat): boolean {
  return Math.abs(m[0] * m[0] + m[1] * m[1] - 1) < 1e-4 && Math.abs(m[2] * m[2] + m[3] * m[3] - 1) < 1e-4 && Math.abs(m[0] * m[2] + m[1] * m[3]) < 1e-4;
}

/** El origen y la punta de un hueso como se ven en el cuadro. */
export function huesoVisto(h: Hueso, d: Mat | undefined): { o: [number, number]; p: [number, number] } {
  const a = (h.ang * Math.PI) / 180;
  const m = d || IDENTIDAD;
  return { o: aplicar(m, h.x, h.y), p: aplicar(m, h.x + h.largo * Math.cos(a), h.y + h.largo * Math.sin(a)) };
}

/** Distancia de un punto a un segmento (para elegir el hueso de más cerca). */
export function distanciaASegmento(x: number, y: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy || 1e-9;
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l));
  return Math.hypot(x - (a[0] + u * dx), y - (a[1] + u * dy));
}

/** Los descendientes de un hueso (para que lo sigan al moverlo en la pose de partida). */
export function descendientes(huesos: Hueso[], id: number): Hueso[] {
  const out: Hueso[] = [];
  const pila = [id];
  while (pila.length) {
    const p = pila.pop()!;
    for (const h of huesos) if (h.padre === p && !out.includes(h)) {
      out.push(h);
      pila.push(h.hueso);
    }
  }
  return out;
}

// ---- Pegar trazos a huesos (paso 4c) ----
//
// Como Moho: un trazo pegado ENTERO a un hueso va con él; un PUNTO pegado a un hueso va con ese hueso
// (aunque el trazo esté pegado a otro). Lo suelto se queda quieto. La pose propia del trazo (sus
// claves) va primero y el hueso lo lleva encima. El grosor no cambia (los huesos no escalan).

/** pieza → punto → hueso (punto -1: el trazo entero). */
export type Pegas = Map<number, Map<number, number>>;

export function leerPegas(filas: unknown[]): Pegas {
  const out: Pegas = new Map();
  for (const f0 of filas) {
    const f = f0 as Record<string, unknown>;
    const pieza = Number(f.pieza);
    const hueso = Number(f.hueso);
    if (!pieza || !(hueso > 0)) continue;
    const punto = Number(f.punto);
    if (!out.has(pieza)) out.set(pieza, new Map());
    out.get(pieza)!.set(Number.isFinite(punto) ? punto : -1, hueso);
  }
  return out;
}

export function cargarPegas(idea: number, cb: (p: Pegas) => void): void {
  consultarServidorY('consulta_animacion_pegas', { idea }, (data) => cb(leerPegas(Array.isArray(data.rows) ? data.rows : [])));
}

/** Cada punto de la curva (y sus manijas, que son relativas) llevado por `f` (null: queda igual). */
export function deformarCurva(c: Curva, f: (i: number, x: number, y: number) => [number, number] | null): Curva {
  let cambio = false;
  const n = c.n.map((q, i) => {
    const p = f(i, q[0], q[1]);
    if (!p) return q;
    cambio = true;
    const r = q.slice() as typeof q;
    r[0] = p[0];
    r[1] = p[1];
    for (const k of [3, 5]) {
      const hx = (q[k] as number) || 0;
      const hy = (q[k + 1] as number) || 0;
      if (!hx && !hy) continue;
      const h = f(i, q[0] + hx, q[1] + hy)!;
      r[k] = h[0] - p[0];
      r[k + 1] = h[1] - p[1];
    }
    return r;
  });
  return cambio ? { ...c, n } : c;
}

// ---- Huesos flexibles (etapa 5a) ----
//
// Como Moho: en una capa de huesos flexible, cada punto que no está pegado sigue a los huesos que lo
// alcanzan, mezclados según la distancia (en la pose de partida, así el peso no cambia al animar).
// Fuera del alcance de todos, se queda quieto. Lo pegado a mano manda.

/** El alcance de un hueso: el puesto, o según su largo. */
export function alcanceDe(h: Hueso): number {
  return h.fuerza > 0 ? h.fuerza : Math.max(16, h.largo * 0.6);
}

/** Los huesos que alcanzan un punto de la pose de partida, con su peso (suman 1); vacío si ninguno. */
export function pesosFlexibles(huesos: Hueso[], x: number, y: number): [number, number][] {
  const out: [number, number][] = [];
  let suma = 0;
  for (const h of huesos) {
    const a = (h.ang * Math.PI) / 180;
    const d = distanciaASegmento(x, y, [h.x, h.y], [h.x + h.largo * Math.cos(a), h.y + h.largo * Math.sin(a)]);
    const r = alcanceDe(h);
    if (d >= r) continue;
    const w = (1 - d / r) * (1 - d / r);
    out.push([h.hueso, w]);
    suma += w;
  }
  return suma > 0 ? out.map(([id, w]) => [id, w / suma]) : [];
}

/** La mezcla de las matrices de los huesos con esos pesos (null si no hay ninguno). */
export function mezclarMatrices(pesos: [number, number][], deform: Map<number, Mat>): Mat | null {
  if (pesos.length === 0) return null;
  const m: Mat = [0, 0, 0, 0, 0, 0];
  for (const [id, w] of pesos) {
    const d = deform.get(id) || IDENTIDAD;
    for (let k = 0; k < 6; k++) m[k] += w * d[k];
  }
  return m;
}

// ---- IK y límites (etapas 5b y 5c) ----
//
// Como «Manipular huesos» de Moho: se arrastra la punta de un hueso y él y sus padres giran para
// alcanzar el puntero (CCD: de abajo hacia arriba, varias vueltas). La cadena sube hasta la raíz,
// salvo que encuentre un hueso FIJO: ese y los de arriba no se mueven. Cada giro respeta los límites
// del hueso (grados respecto de su pose de partida).

/** El giro dentro de los límites del hueso. */
export function limitarGiro(h: Hueso, rot: number): number {
  let r = rot;
  if (h.minAng !== null && r < h.minAng) r = h.minAng;
  if (h.maxAng !== null && r > h.maxAng) r = h.maxAng;
  return r;
}

/** Los huesos que el IK gira para un hueso: él y sus padres, hasta la raíz o hasta uno fijo. */
export function cadenaIK(huesos: Hueso[], id: number): Hueso[] {
  const porId = new Map(huesos.map((h) => [h.hueso, h]));
  const out: Hueso[] = [];
  let h = porId.get(id);
  while (h && !h.fijo && out.length < 64) {
    out.push(h);
    h = h.padre ? porId.get(h.padre) : undefined;
  }
  return out;
}

/** Los giros (hueso → grados, como clave) que llevan la punta del hueso `id` hacia `objetivo`. */
export function resolverIK(huesos: Hueso[], claves: ClavesAnim, cuadro: number, id: number, objetivo: [number, number], vueltas = 12, ajuste?: AjustePose | null): Map<number, number> {
  const cadena = cadenaIK(huesos, id);
  const rots = new Map<number, number>();
  if (cadena.length === 0) return rots;
  for (const b of cadena) rots.set(b.hueso, poseDe(claves, -b.hueso, cuadro).rot);
  const punta = cadena[0];
  for (let v = 0; v < vueltas; v++) {
    for (const b of cadena) {
      const d = deformaciones(huesos, claves, cuadro, rots, ajuste);
      const e = huesoVisto(punta, d.get(punta.hueso)).p;
      const o = huesoVisto(b, d.get(b.hueso)).o;
      const delta = Math.atan2(objetivo[1] - o[1], objetivo[0] - o[0]) - Math.atan2(e[1] - o[1], e[0] - o[0]);
      let g = (delta * 180) / Math.PI;
      g = ((g + 540) % 360) - 180;
      rots.set(b.hueso, limitarGiro(b, rots.get(b.hueso)! + g));
    }
    const d = deformaciones(huesos, claves, cuadro, rots, ajuste);
    const e = huesoVisto(punta, d.get(punta.hueso)).p;
    if (Math.hypot(e[0] - objetivo[0], e[1] - objetivo[1]) < 0.5) break;
  }
  for (const [k, r] of rots) rots.set(k, Math.round(r * 10) / 10);
  return rots;
}

/** Girar en la pose de partida un hueso y todo lo que cuelga de él, `grados` sobre su origen. */
export function girarEnReposo(huesos: Hueso[], id: number, grados: number): Hueso[] {
  const h = huesos.find((x) => x.hueso === id);
  if (!h || !grados) return huesos;
  const a = (grados * Math.PI) / 180;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  const mover = new Set([id, ...descendientes(huesos, id).map((x) => x.hueso)]);
  return huesos.map((x) => {
    if (!mover.has(x.hueso)) return x;
    const rx = x.x - h.x;
    const ry = x.y - h.y;
    return { ...x, x: h.x + rx * c - ry * sn, y: h.y + rx * sn + ry * c, ang: x.ang + grados };
  });
}

// ---- Smart bones (etapa 5e) ----
//
// Como Moho: una ACCIÓN es una línea de tiempo propia, atada a un hueso y a un sentido de giro (1 o −1).
// Dentro de la acción, el giro que se le da al hueso en su última clave define el recorrido: girar ese
// hueso en la animación de 0 a ese ángulo reproduce la acción de su cuadro 0 al de esa clave. Lo que
// cambia la acción (cualquier canal de cualquier pieza, menos el giro del propio hueso) se SUMA a la
// animación: la diferencia entre el cuadro de la acción y su cuadro 0 (el estirón y el grosor,
// multiplicando). El otro sentido de giro usa la otra acción («… 2»).

export type Accion = { accion: number; hueso: number; sentido: 1 | -1 };

export function leerAcciones(filas: unknown[]): Accion[] {
  return filas
    .map((f) => f as Record<string, unknown>)
    .filter((f) => Number(f.accion) > 0 && Number(f.hueso) > 0)
    .map((f) => ({ accion: Number(f.accion), hueso: Number(f.hueso), sentido: (Number(f.sentido) < 0 ? -1 : 1) as 1 | -1 }));
}

export function cargarAcciones(idea: number, cb: (a: Accion[]) => void): void {
  consultarServidorY('consulta_animacion_acciones', { idea }, (data) => cb(leerAcciones(Array.isArray(data.rows) ? data.rows : [])));
}

/** Corrige la pose de una pieza con lo que suman las acciones. */
export type AjustePose = (pieza: number, p: Pose) => Pose;

/** El recorrido de una acción: el ángulo de su hueso en la última clave de giro (≠ 0) y ese cuadro. */
export function recorridoDe(a: Accion, claves: ClavesAnim | undefined): { ang: number; cuadro: number } | null {
  const c = claves?.get(-a.hueso)?.get('rot');
  if (!c) return null;
  for (let i = c.claves.length - 1; i >= 0; i--) {
    const k = c.claves[i];
    if (Math.abs(k.v) > 1e-6 && k.t > 0) return { ang: k.v, cuadro: k.t };
  }
  return null;
}

/** El cuadro de la acción que toca con ese giro del hueso (null si el giro va para el otro lado). */
export function cuadroDeAccion(a: Accion, claves: ClavesAnim | undefined, giro: number): number | null {
  const r = recorridoDe(a, claves);
  if (!r || giro === 0 || Math.sign(giro) !== Math.sign(r.ang)) return null;
  return Math.max(0, Math.min(1, giro / r.ang)) * r.cuadro;
}

export function ajusteDeAcciones(acciones: Accion[], todas: Map<number, ClavesAnim>, principal: ClavesAnim, cuadro: number): AjustePose | null {
  type Delta = { suma: Partial<Record<Canal, number>>; por: Partial<Record<Canal, number>>; vis?: number; nodos?: number[]; color?: number[]; colorAbs?: number[]; relleno?: number[]; rellenoAbs?: number[] };
  const deltas = new Map<number, Delta>();
  for (const a of acciones) {
    const ca = todas.get(a.accion);
    if (!ca || ca.size === 0) continue;
    const giro = poseDe(principal, -a.hueso, cuadro).rot;
    const f = cuadroDeAccion(a, ca, giro);
    if (f === null || f === 0) continue;
    for (const pieza of ca.keys()) {
      if (pieza === -a.hueso) continue;
      const p0 = poseDe(ca, pieza, 0);
      const pf = poseDe(ca, pieza, f);
      const d = deltas.get(pieza) || { suma: {}, por: {} };
      for (const k of ['tx', 'ty', 'rot', 'alfa'] as const) if (pf[k] !== p0[k]) d.suma[k] = (d.suma[k] || 0) + pf[k] - p0[k];
      for (const k of ['esc', 'gros'] as const) if (pf[k] !== p0[k] && p0[k] !== 0) d.por[k] = (d.por[k] ?? 1) * (pf[k] / p0[k]);
      if (pf.vis !== p0.vis) d.vis = pf.vis;
      for (const k of ['nodos', 'color', 'relleno'] as const) {
        const lf = pf[k];
        if (!lf) continue;
        const l0 = p0[k] || [];
        const prev = d[k] || [];
        d[k] = Array.from({ length: Math.max(lf.length, prev.length) }, (_, i) => (prev[i] || 0) + (lf[i] ?? 0) - (l0[i] ?? (k !== 'nodos' ? lf[i] ?? 0 : 0)));
        // El color de la acción tal cual, para cuando la animación no tiene clave de color.
        if (k === 'color') d.colorAbs = lf;
        if (k === 'relleno') d.rellenoAbs = lf;
      }
      deltas.set(pieza, d);
    }
  }
  if (deltas.size === 0) return null;
  return (pieza, p) => {
    const d = deltas.get(pieza);
    if (!d) return p;
    const q: Pose = { ...p };
    for (const [k, v] of Object.entries(d.suma) as [Canal, number][]) q[k] += v;
    for (const [k, v] of Object.entries(d.por) as [Canal, number][]) q[k] *= v;
    if (d.vis !== undefined) q.vis = d.vis;
    if (d.nodos) {
      const n = p.nodos || [];
      q.nodos = Array.from({ length: Math.max(n.length, d.nodos.length) }, (_, i) => (n[i] || 0) + (d.nodos![i] || 0));
    }
    if (d.color && p.color) q.color = p.color.map((c, i) => Math.max(0, Math.min(255, c + (d.color![i] || 0))));
    else if (d.colorAbs) q.color = d.colorAbs;
    if (d.relleno && p.relleno) q.relleno = p.relleno.map((c, i) => Math.max(0, Math.min(255, c + (d.relleno![i] || 0))));
    else if (d.rellenoAbs) q.relleno = d.rellenoAbs;
    return q;
  };
}
