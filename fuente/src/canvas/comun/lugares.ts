// LOS LUGARES DE UNA IDEA (§12 de la especificación de programas; 2026-10-02). Pasaron de
// canvas/idea/citas.ts al kit el 2026-12-10 (docs/anfitrion.md): un lugar es un punto o un trozo de una
// idea (el minuto tres de un audio, una celda, un recuadro), cómo se escribe en el `#` de un enlace, el
// lugar pedido al cargar y el lugar de ahora de cada programa. Las citas (una idea que apunta a un
// lugar de otra) siguen en idea/citas.ts, que reexporta todo esto.
import { useEffect, useRef } from 'react';
import { mmssDec } from './tiempo';

export type TipoLugar =
  | 'instante' // audio y video: un segundo (con su clip, si el padre es una secuencia)
  | 'tramo' // audio y video: desde, hasta
  | 'trozo' // texto: un pedazo, con su posición en el documento compartido
  | 'celda' // hoja
  | 'rango' // hoja
  | 'punto' // imagen y dibujo
  | 'recuadro' // imagen y dibujo
  | 'dia' // calendario
  | 'paso' // caja de ritmos: un paso o un compás
  | 'vista' // 3D
  | 'diapositiva'; // presentación

export type Lugar =
  | { tipo: 'instante'; t: number; clip?: number }
  | { tipo: 'tramo'; desde: number; hasta: number; clip?: number }
  | { tipo: 'trozo'; desde: number; hasta: number; texto?: string }
  | { tipo: 'celda'; celda: string }
  | { tipo: 'rango'; desde: string; hasta: string }
  | { tipo: 'punto'; x: number; y: number }
  | { tipo: 'recuadro'; x: number; y: number; ancho: number; alto: number }
  | { tipo: 'dia'; dia: string }
  | { tipo: 'paso'; patron: number; paso: number }
  | { tipo: 'vista'; camara: number[] }
  | { tipo: 'diapositiva'; n: number };

// LA CITA ES UN ENLACE (2026-10-02, JP: «enlace»). Dentro de un texto o del chat, una cita es un
// enlace a la idea con el lugar en el `#`: `…/i_104#t=12.5`. Va siempre por número (un nombre
// puede cambiar; el número no). Las claves del `#` siguen a los fragmentos de medios del W3C donde
// los hay (`t=` instante o tramo, `xywh=` recuadro) y conviven con las que ya se usaban (`celda=`
// en celda.ts, `colores=` en retro.ts), separadas por `&`.
//   instante    t=12.5            (+ &clip=N)
//   tramo       t=12.5,20         (+ &clip=N)
//   trozo       trozo=10,42
//   celda       hc=B3             rango  hc=B3:C7
//   punto       xy=10.5,20        recuadro  xywh=percent:10,20,30,40   (en % de la imagen)
//   día         dia=2026-10-02    paso  paso=1.5 (patrón.paso)
//   vista       vista=x,y,z,…     diapositiva  diapo=3

const n3 = (x: number): string => String(Math.round(x * 1000) / 1000);

export function lugarAHash(l: Lugar): string {
  switch (l.tipo) {
    case 'instante':
      return `t=${n3(l.t)}${l.clip ? `&clip=${l.clip}` : ''}`;
    case 'tramo':
      return `t=${n3(l.desde)},${n3(l.hasta)}${l.clip ? `&clip=${l.clip}` : ''}`;
    case 'trozo':
      return `trozo=${l.desde},${l.hasta}`;
    case 'celda':
      return `hc=${l.celda}`;
    case 'rango':
      return `hc=${l.desde}:${l.hasta}`;
    case 'punto':
      return `xy=${n3(l.x)},${n3(l.y)}`;
    case 'recuadro':
      return `xywh=percent:${n3(l.x)},${n3(l.y)},${n3(l.ancho)},${n3(l.alto)}`;
    case 'dia':
      return `dia=${l.dia}`;
    case 'paso':
      return `paso=${l.patron}.${l.paso}`;
    case 'vista':
      return `vista=${l.camara.map(n3).join(',')}`;
    case 'diapositiva':
      return `diapo=${l.n}`;
  }
}

/** El lugar escrito en un `#` (con o sin el `#`), o null si no hay ninguno. */
export function lugarDeHash(hash: string): Lugar | null {
  const p = new Map<string, string>();
  for (const par of hash.replace(/^#/, '').split('&')) {
    const i = par.indexOf('=');
    if (i > 0) p.set(par.slice(0, i), decodeURIComponent(par.slice(i + 1)));
  }
  const nums = (v: string) => v.split(',').map(Number);
  const clip = Number(p.get('clip')) || 0;
  const conClip = clip > 0 ? { clip } : {};
  const t = p.get('t');
  if (t) {
    const [a, b] = nums(t);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) return { tipo: 'tramo', desde: a, hasta: b, ...conClip };
    if (Number.isFinite(a) && a >= 0) return { tipo: 'instante', t: a, ...conClip };
  }
  const trozo = p.get('trozo');
  if (trozo) {
    const [a, b] = nums(trozo);
    // `dice` (opcional): el comienzo de lo que decía, para volver a encontrarlo si el texto cambió.
    const dice = p.get('dice');
    if (Number.isFinite(a) && Number.isFinite(b)) return { tipo: 'trozo', desde: a, hasta: b, ...(dice ? { texto: dice } : {}) };
  }
  const hc = p.get('hc');
  if (hc && /^[A-Z]+\d+(:[A-Z]+\d+)?$/i.test(hc)) {
    const [a, b] = hc.toUpperCase().split(':');
    return b ? { tipo: 'rango', desde: a, hasta: b } : { tipo: 'celda', celda: a };
  }
  const xywh = p.get('xywh');
  if (xywh) {
    const [x, y, w, h] = nums(xywh.replace(/^percent:/, ''));
    if ([x, y, w, h].every(Number.isFinite)) return { tipo: 'recuadro', x, y, ancho: w, alto: h };
  }
  const xy = p.get('xy');
  if (xy) {
    const [x, y] = nums(xy);
    if (Number.isFinite(x) && Number.isFinite(y)) return { tipo: 'punto', x, y };
  }
  const dia = p.get('dia');
  if (dia && /^\d{4}-\d{2}-\d{2}$/.test(dia)) return { tipo: 'dia', dia };
  const paso = p.get('paso');
  if (paso) {
    const [a, b] = paso.split('.').map(Number);
    if (Number.isFinite(a) && Number.isFinite(b)) return { tipo: 'paso', patron: a, paso: b };
  }
  const vista = p.get('vista');
  if (vista) {
    const c = nums(vista);
    if (c.length >= 3 && c.every(Number.isFinite)) return { tipo: 'vista', camara: c };
  }
  const diapo = Number(p.get('diapo'));
  if (diapo > 0) return { tipo: 'diapositiva', n: diapo };
  return null;
}

function reloj(t: number): string {
  return mmssDec(t, 2);
}

/** El lugar dicho corto, para el rótulo de un enlace y la info: «2:08.50», «B3:C7», «día 2026-10-02». */
export function textoLugar(l: Lugar, tr: (k: string, t: string) => string): string {
  switch (l.tipo) {
    case 'instante':
      return reloj(l.t);
    case 'tramo':
      return `${reloj(l.desde)}–${reloj(l.hasta)}`;
    case 'trozo':
      return l.texto ? `“${l.texto}”` : tr('lugar_trozo', 'un trozo');
    case 'celda':
      return l.celda;
    case 'rango':
      return `${l.desde}:${l.hasta}`;
    case 'punto':
      return tr('lugar_punto', 'un punto');
    case 'recuadro':
      return tr('lugar_recuadro', 'un recuadro');
    case 'dia':
      return l.dia;
    case 'paso':
      return tr('lugar_paso', 'paso {n}').replace('{n}', `${l.patron}.${l.paso}`);
    case 'vista':
      return tr('lugar_vista', 'una vista');
    case 'diapositiva':
      return tr('lugar_diapo', 'diapositiva {n}').replace('{n}', String(l.n));
  }
}

// EL LUGAR PEDIDO AL CARGAR: la dirección se reescribe apenas carga la página (se pierde el `#`),
// así que se lee al llegar el módulo, como `#celda=` en celda.ts. Se entrega una vez: el primer
// programa que lo sabe usar se lo lleva (`tomarLugarPedido`).
let pedidoAlCargar: Lugar | null = typeof location !== 'undefined' && location.hash ? lugarDeHash(location.hash) : null;

/** El lugar que pidió la dirección, si es de la clase `tipos`; se lo lleva quien lo pide. */
export function tomarLugarPedido(tipos: TipoLugar[]): Lugar | null {
  const l = pedidoAlCargar;
  if (!l || !tipos.includes(l.tipo)) return null;
  pedidoAlCargar = null;
  return l;
}

// EL LUGAR DE AHORA, para «Copiar como cita»: cada programa que sabe dónde está parado (la celda
// elegida de la hoja…) lo anota por número de idea. El audio y el video no hace falta: lo dice su
// reproductor (`instanteDe`, en mediaRegistro.ts).
const actuales = new Map<number, () => Lugar | null>();
export function anotarLugarActual(idea: number, f: (() => Lugar | null) | null): void {
  if (f) actuales.set(idea, f);
  else actuales.delete(idea);
}
export function lugarActualDe(idea: number): Lugar | null {
  return actuales.get(idea)?.() ?? null;
}

// EL LUGAR DE UN PROGRAMA, EN UN SOLO HOOK (2026-10-03, bloque G2 del progreso): cada programa con
// lugares hacía el mismo par de efectos —anotar su lugar de ahora y, al abrirse con una cita, ir al
// lugar pedido—. `actual` dice dónde está parado (se lee al copiar la cita); `ir` lleva al lugar
// pedido en la dirección, una sola vez, cuando `irSi` es verdadero (p. ej. adentro y ya armado).
// `activo: false` no anota nada.
export function useLugar(
  idea: number,
  op: { tipos: TipoLugar[]; actual: () => Lugar | null; ir?: (l: Lugar) => void; irSi?: boolean; activo?: boolean },
): void {
  const actualRef = useRef(op.actual);
  actualRef.current = op.actual;
  const irRef = useRef(op.ir);
  irRef.current = op.ir;
  const tiposRef = useRef(op.tipos);
  tiposRef.current = op.tipos;
  const activo = op.activo !== false && idea > 0;
  const irSi = op.irSi !== false;
  useEffect(() => {
    if (!activo) return undefined;
    anotarLugarActual(idea, () => actualRef.current());
    return () => anotarLugarActual(idea, null);
  }, [idea, activo]);
  useEffect(() => {
    if (!activo || !irSi || !irRef.current) return;
    const l = tomarLugarPedido(tiposRef.current);
    if (l) irRef.current(l);
  }, [activo, irSi]);
}
