// LA AUTOMATIZACIÓN DE LA CANCIÓN DE UNA CAJA (2026-11-23, JP: «por canción entera, está al
// canal»). Una curva dura la playlist entera y es de un CANAL, que es una fila de la caja: todos
// los patrones comparten las mismas filas, así que la fila es lo que dura toda la canción. El
// master es un canal más.
//
// Suena solo en SONG (la playlist). En PAT manda la perilla, como siempre. Al dar la vuelta la
// canción, la curva parte de nuevo. La canción de cajas pegadas (una caja con cajas adentro) no
// lleva curvas.
//
// Los puntos son [paso de la canción, valor]. En pasos y no en segundos, para que cambiar el
// tempo no corra la curva. Dónde vive cada cosa:
//   - En la config de la caja, `ritmo.auto[llave de fila]`:
//       v  el volumen de la fila (0..100), en vez de su perilla
//       p  el paneo de la fila (−100..100), en vez de su perilla
//       i  los parámetros de su instrumento WAM, por id de parámetro
//     y `ritmo.auto.master` y `ritmo.auto['pista:<n>']`: v (0..125) y p, el fader y el paneo del
//     master y de cada pista del mixer.
//   - Los parámetros de un EFECTO viven junto al plugin, en su ranura del mixer de la caja
//     (`Ranura.auto`, como en Edit Pro; acá en pasos): si el plugin se saca, sus curvas se van.
//
// Solo tipos importados: esto lo lee `limpiarConfig`, que es de la entrada.
import type { ConfigMezcla, PistaMezcla } from '../audio/mezclaConfig';

export type PuntosAuto = [number, number][];
export interface AutoCanal {
  v?: PuntosAuto;
  p?: PuntosAuto;
  i?: Record<string, PuntosAuto>;
}
export type AutoCaja = Record<string, AutoCanal>;
export interface Rango {
  min: number;
  max: number;
}

export const MASTER = 'master';
// La llave de una pista del mixer de la caja, y la vuelta (null si la llave es de otra cosa).
export const llavePista = (n: number) => `pista:${n}`;
export function pistaDeLlave(llave: string): number | null {
  const m = /^pista:(\d{1,2})$/.exec(llave);
  return m ? Number(m[1]) : null;
}
// Los canales del mixer (el master y las pistas) llegan a 125; una fila, a 100.
const esDelMixer = (llave: string) => llave === MASTER || pistaDeLlave(llave) !== null;
export const rangoVol = (llave: string): Rango => (esDelMixer(llave) ? RANGO_VOL_MASTER : RANGO_VOL);
export const RANGO_VOL: Rango = { min: 0, max: 100 };
export const RANGO_VOL_MASTER: Rango = { min: 0, max: 125 };
export const RANGO_PAN: Rango = { min: -100, max: 100 };
const SIN_RANGO: Rango = { min: -Infinity, max: Infinity };
const PUNTOS_MAX = 2000;
const ID = /^[\w.:-]{1,64}$/;

const acotar = (v: number, r: Rango) => Math.min(r.max, Math.max(r.min, v));

function limpiarPuntos(pts: unknown, rango: Rango): PuntosAuto {
  if (!Array.isArray(pts)) return [];
  return pts
    .filter((x): x is [number, number] => Array.isArray(x) && x.length >= 2 && Number.isFinite(Number(x[0])) && Number.isFinite(Number(x[1])))
    .slice(0, PUNTOS_MAX)
    .map((x) => [Math.max(0, Number(x[0])), acotar(Number(x[1]), rango)] as [number, number])
    .sort((a, b) => a[0] - b[0]);
}

export function limpiarAutoCaja(a: unknown): AutoCaja {
  const sal: AutoCaja = {};
  if (!a || typeof a !== 'object' || Array.isArray(a)) return sal;
  for (const [llave, canal] of Object.entries(a as Record<string, unknown>)) {
    if (!ID.test(llave) || !canal || typeof canal !== 'object') continue;
    const o = canal as Record<string, unknown>;
    const limpio: AutoCanal = {};
    const v = limpiarPuntos(o.v, rangoVol(llave));
    const p = limpiarPuntos(o.p, RANGO_PAN);
    if (v.length) limpio.v = v;
    if (p.length) limpio.p = p;
    if (!esDelMixer(llave) && o.i && typeof o.i === 'object' && !Array.isArray(o.i)) {
      const i: Record<string, PuntosAuto> = {};
      for (const [id, pts] of Object.entries(o.i as Record<string, unknown>)) {
        const l = ID.test(id) ? limpiarPuntos(pts, SIN_RANGO) : [];
        if (l.length) i[id] = l;
      }
      if (Object.keys(i).length) limpio.i = i;
    }
    if (Object.keys(limpio).length) sal[llave] = limpio;
  }
  return sal;
}

// CÓMO SE VEN LAS FRANJAS (JP, 2026-11-23: «ya», que se guarde): si la sección está abierta, qué
// curva muestra cada canal y el alto de cada franja. Va con la caja: todos ven lo mismo.
export interface AutoVista {
  abierta?: boolean;
  ver: Record<string, string>;
  alto: Record<string, number>;
}
export const ALTO_FRANJA = { min: 28, max: 260, normal: 44 };
export function limpiarAutoVista(a: unknown): AutoVista {
  const o = (a && typeof a === 'object' && !Array.isArray(a) ? a : {}) as Record<string, unknown>;
  const sal: AutoVista = { ver: {}, alto: {} };
  if (typeof o.abierta === 'boolean') sal.abierta = o.abierta;
  const de = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x as Record<string, unknown>).filter(([k]) => ID.test(k)).slice(0, 200) : []);
  for (const [k, v] of de(o.ver)) if (typeof v === 'string' && v.length > 0 && v.length <= 200) sal.ver[k] = v;
  for (const [k, v] of de(o.alto)) {
    const n = Number(v);
    if (Number.isFinite(n)) sal.alto[k] = Math.round(Math.min(ALTO_FRANJA.max, Math.max(ALTO_FRANJA.min, n)));
  }
  return sal;
}

// QUÉ CURVA: 'v', 'p', o el parámetro `id` del instrumento de la fila.
export type QueCurva = 'v' | 'p' | { i: string };

export function curvaDeCanal(auto: AutoCaja | undefined, llave: string, que: QueCurva): PuntosAuto {
  const c = auto?.[llave];
  if (!c) return [];
  return (typeof que === 'string' ? c[que] : c.i?.[que.i]) || [];
}

// La automatización con una curva cambiada. Una curva sin puntos se saca, y un canal sin curvas
// también: lo guardado no junta restos.
export function ponerCurva(auto: AutoCaja | undefined, llave: string, que: QueCurva, pts: PuntosAuto): AutoCaja {
  const sal: AutoCaja = { ...(auto || {}) };
  const canal: AutoCanal = { ...(sal[llave] || {}) };
  if (typeof que === 'string') {
    const limpios = limpiarPuntos(pts, que === 'p' ? RANGO_PAN : rangoVol(llave));
    if (limpios.length) canal[que] = limpios;
    else delete canal[que];
  } else {
    const i = { ...(canal.i || {}) };
    const limpios = limpiarPuntos(pts, SIN_RANGO);
    if (limpios.length) i[que.i] = limpios;
    else delete i[que.i];
    if (Object.keys(i).length) canal.i = i;
    else delete canal.i;
  }
  if (Object.keys(canal).length) sal[llave] = canal;
  else delete sal[llave];
  return sal;
}

// LA CURVA DE UN PARÁMETRO DE UN EFECTO del mixer de la caja (`canal`: el número de la pista del
// mixer, o 'master'). Si en esa ranura ya no está ese plugin, no cambia nada.
export function curvaDeEfecto(mixer: ConfigMezcla | undefined, canal: number | 'master', ranura: number, plugin: string, param: string): PuntosAuto {
  const c = canal === MASTER ? mixer?.master : mixer?.pistas?.[String(canal)];
  const r = c?.efectos?.[ranura];
  return (r && r.plugin === plugin && r.auto?.[param]) || [];
}
export function ponerCurvaEfecto(mixer: ConfigMezcla, canal: number | 'master', ranura: number, plugin: string, param: string, pts: PuntosAuto): ConfigMezcla {
  const c = canal === MASTER ? mixer.master : mixer.pistas?.[String(canal)];
  const actual = c?.efectos?.[ranura];
  if (!c || !actual || actual.plugin !== plugin) return mixer;
  const auto = { ...(actual.auto || {}) };
  const limpios = limpiarPuntos(pts, SIN_RANGO);
  if (limpios.length) auto[param] = limpios;
  else delete auto[param];
  const { auto: _antes, ...sin } = actual;
  const efectos = c.efectos.slice();
  efectos[ranura] = Object.keys(auto).length ? { ...sin, auto } : sin;
  const c2: PistaMezcla = { ...c, efectos };
  return canal === MASTER ? { ...mixer, master: c2 } : { ...mixer, pistas: { ...mixer.pistas, [String(canal)]: c2 } };
}

export function hayAuto(auto: AutoCaja | undefined, mixer?: ConfigMezcla): boolean {
  if (auto && Object.keys(auto).length > 0) return true;
  if (!mixer) return false;
  const con = (c: PistaMezcla | undefined) => !!c?.efectos?.some((r) => r && r.auto && Object.keys(r.auto).some((id) => (r.auto?.[id]?.length || 0) > 0));
  return con(mixer.master) || Object.values(mixer.pistas || {}).some(con);
}

// MOVER UN PUNTO sin que cambie de lugar en la fila de puntos: no pasa a sus vecinos.
export function moverPunto(pts: PuntosAuto, i: number, paso: number, valor: number, rango: Rango): PuntosAuto {
  if (i < 0 || i >= pts.length) return pts;
  const desde = i > 0 ? pts[i - 1][0] : 0;
  const hasta = i < pts.length - 1 ? pts[i + 1][0] : Infinity;
  const sal = pts.map((x) => [x[0], x[1]] as [number, number]);
  sal[i] = [Math.min(hasta, Math.max(desde, paso)), acotar(valor, rango)];
  return sal;
}

// Agregar un punto en su lugar. Devuelve los puntos y dónde quedó.
export function agregarPunto(pts: PuntosAuto, paso: number, valor: number, rango: Rango): { pts: PuntosAuto; i: number } {
  const p = Math.max(0, paso);
  let i = 0;
  while (i < pts.length && pts[i][0] <= p) i += 1;
  const sal = pts.map((x) => [x[0], x[1]] as [number, number]);
  sal.splice(i, 0, [p, acotar(valor, rango)]);
  return { pts: sal, i };
}

// GRABAR UNA PERILLA (grabarCurvas.ts). Lo que una perilla le avisa a quien graba: que la
// agarraron (con lo que valía), cada movimiento, y que la soltaron. `soltar` dice si hubo toma:
// si la hubo, la perilla NO guarda su valor nuevo (vuelve al que tenía; lo movido quedó en la curva).
export interface GrabarPerillas {
  empezar(llave: string, que: 'v' | 'p', base: number): void;
  mover(llave: string, que: 'v' | 'p', v: number): void;
  soltar(llave: string, que: 'v' | 'p'): boolean;
}
// El gesto de UNA perilla, ya atado a su canal (para `Perilla` y el fader del mixer).
export interface GestoPerilla {
  empezar(v: number): void;
  mover(v: number): void;
  soltar(): boolean;
}
export function gestoDe(g: GrabarPerillas | undefined, llave: string, que: 'v' | 'p'): GestoPerilla | undefined {
  if (!g) return undefined;
  return { empezar: (v) => g.empezar(llave, que, v), mover: (v) => g.mover(llave, que, v), soltar: () => g.soltar(llave, que) };
}

// Cuánto vale una curva en un paso, en línea recta; sin puntos, `base` (lo que dice la perilla).
function valorEn(pts: PuntosAuto, paso: number, base: number): number {
  if (!pts.length) return base;
  if (paso <= pts[0][0]) return pts[0][1];
  const n = pts.length;
  if (paso >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 1;
  while (i < n - 1 && pts[i][0] <= paso) i += 1;
  const [p0, v0] = pts[i - 1];
  const [p1, v1] = pts[i];
  return p1 - p0 < 1e-6 ? v0 : v0 + ((v1 - v0) * (paso - p0)) / (p1 - p0);
}

// UNA TOMA GRABADA, PUESTA EN LA CURVA. `toma`: los puntos [paso, valor] que dejó la mano, en
// orden; `fin`: por dónde iba la canción al soltar (si es menor que el último punto, vale ese).
// La toma reemplaza la curva solo entre su primer punto y `fin`. En las dos orillas la curva
// conserva lo que valía: antes del tramo no cambia nada, y al terminar vuelve de un salto a lo que
// había (o a `base`, la perilla, si no había curva). De la toma se guardan solo los puntos donde el
// valor cambió.
export function grabarTramo(pts: PuntosAuto, toma: PuntosAuto, base: number, fin = -1): PuntosAuto {
  if (!toma.length) return pts;
  const p0 = toma[0][0];
  const p1 = Math.max(fin, toma[toma.length - 1][0]);
  const a0 = valorEn(pts, p0, base);
  const a1 = valorEn(pts, p1, base);
  const raleada: PuntosAuto = [];
  toma.forEach((x, i) => {
    const antes = raleada[raleada.length - 1];
    if (!antes || x[1] !== antes[1] || i === toma.length - 1) raleada.push([x[0], x[1]]);
  });
  const ultimo = raleada[raleada.length - 1][1];
  return [...pts.filter((x) => x[0] < p0), [p0, a0], ...raleada, [p1, ultimo], [p1, a1], ...pts.filter((x) => x[0] > p1)].map((x) => [x[0], x[1]] as [number, number]);
}
