// UN TRAZO PINTADO (sacado de Dibujo.tsx el 2026-12-21; JP: «una versión de animador que sea play no más»;
// «deberíamos tratar de no repetir tanto código»). Lo que hace falta para PINTAR un trazo —su línea con
// la punta y la presión, su relleno, un texto, una imagen (doblada por los huesos)— y nada del editor:
// así lo puede usar quien solo mira (trazosEnCuadro.tsx: el reproductor de las animaciones) sin bajar
// el programa de dibujo. Dibujo.tsx lo usa igual y lo vuelve a exportar.
import { memo, useId } from 'react';
import type { ReactNode } from 'react';
import getStroke from 'perfect-freehand';
import { pinturaDe } from './tramas';
import { puntosDeDibujo } from './curvas';
import { COLOR_DEFECTO, GROSOR_DEFECTO, leerForma, leerPuntos, leerTexto } from './dibujoComun';
import type { FormaTrazo, TrazoData } from './dibujoComun';

export interface ImagenDeTrazo {
  imagen: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export function leerImagen(t: TrazoData): ImagenDeTrazo | null {
  let v: unknown = t.puntos;
  if (typeof v === 'string') {
    if (v.indexOf('"imagen"') < 0) return null;
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as ImagenDeTrazo).imagen === 'string') {
    const o = v as ImagenDeTrazo;
    return { imagen: o.imagen, x: Number(o.x) || 0, y: Number(o.y) || 0, w: Math.max(1, Number(o.w) || 1), h: Math.max(1, Number(o.h) || 1) };
  }
  return null;
}
/** LA MALLA DE UNA IMAGEN (para doblarla con los huesos): MALLA_IMAGEN × MALLA_IMAGEN cuadros, sus
 *  puntos fila por fila, de arriba a la izquierda. Cada cuadro se pinta en dos triángulos. */
export const MALLA_IMAGEN = 10;
export function verticesDeImagen(im: ImagenDeTrazo): number[][] {
  const out: number[][] = [];
  for (let j = 0; j <= MALLA_IMAGEN; j++)
    for (let i = 0; i <= MALLA_IMAGEN; i++) out.push([im.x + (im.w * i) / MALLA_IMAGEN, im.y + (im.h * j) / MALLA_IMAGEN]);
  return out;
}
/** Un texto o una imagen: un trazo sin curva. */
export function esObjeto(t: TrazoData): boolean {
  return !!leerTexto(t) || !!leerImagen(t);
}
// El recuadro de un trazo (o de un texto), en unidades del lienzo.
export function recuadroDe(t: TrazoData): { x0: number; y0: number; x1: number; y1: number } | null {
  const im = leerImagen(t);
  if (im) return { x0: im.x, y0: im.y, x1: im.x + im.w, y1: im.y + im.h };
  const tx = leerTexto(t);
  if (tx) {
    const tam = Number(t.grosor) > 0 ? Number(t.grosor) : 24;
    return { x0: tx.x, y0: tx.y - tam, x1: tx.x + tx.texto.length * tam * 0.55, y1: tx.y + tam * 0.25 };
  }
  // Lo que se ve es la curva (curvas.ts): el recuadro es el de ella, no el del original.
  const pts = puntosDeDibujo(leerPuntos(t.puntos), t.curva, String(t.trazo));
  if (pts.length === 0) return null;
  const m = (Number(t.grosor) > 0 ? Number(t.grosor) : 0) / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of pts) {
    x0 = Math.min(x0, q[0]);
    y0 = Math.min(y0, q[1]);
    x1 = Math.max(x1, q[0]);
    y1 = Math.max(y1, q[1]);
  }
  return { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m };
}

// La transparencia del marcador (35 %).
export function esRelleno(t: TrazoData): boolean {
  return t.grosor !== null && t.grosor !== undefined && Number(t.grosor) === 0;
}

// RELLENOS COMO EN MOHO (6a, 2026-10-13): el relleno es parte del trazo (`relleno`) y se pinta en el lugar
// del trazo en el apilado, debajo de su línea. Un trazo de grosor 0 no tiene línea; si además no tiene
// `relleno` es un relleno de antes, de color `color`.
export function colorRelleno(t: TrazoData): string | null {
  if (esObjeto(t)) return null;
  if (t.relleno) return String(t.relleno);
  return esRelleno(t) ? t.color || COLOR_DEFECTO : null;
}
export function tieneLinea(t: TrazoData): boolean {
  return !esRelleno(t);
}
// EL APILADO (6a): por la pieza (el trazo original), como Moho: mover o editar un trazo no lo sube arriba
// de todo. Lo que todavía no tiene id (negativo, sin pieza) va arriba.
function lugarEnPila(t: TrazoData): number {
  const p = Number(t.pieza);
  if (p > 0) return p;
  const id = Number(t.trazo);
  return id > 0 ? id : Number.MAX_SAFE_INTEGER;
}
export function ordenApilado(a: TrazoData, b: TrazoData): number {
  const d = lugarEnPila(a) - lugarEnPila(b);
  if (d !== 0) return d;
  const ia = Number(a.trazo) > 0 ? Number(a.trazo) : Number.MAX_SAFE_INTEGER;
  const ib = Number(b.trazo) > 0 ? Number(b.trazo) : Number.MAX_SAFE_INTEGER;
  return ia === ib ? 0 : ia < ib ? -1 : 1;
}
export const PRESION_SIN_LAPIZ = 0.5;

// Un `touch` que llega mientras el lapiz esta en uso es la palma apoyada. Se
// ignora durante esta ventana desde el ultimo evento de lapiz.
function pathDelContorno(contorno: number[][]): string {
  if (contorno.length === 0) return '';
  const r = (n: number) => Math.round(n * 100) / 100;
  const partes: (string | number)[] = ['M', r(contorno[0][0]), r(contorno[0][1]), 'Q'];
  for (let i = 0; i < contorno.length; i++) {
    const [x0, y0] = contorno[i];
    const [x1, y1] = contorno[(i + 1) % contorno.length];
    partes.push(r(x0), r(y0), r((x0 + x1) / 2), r((y0 + y1) / 2));
  }
  partes.push('Z');
  return partes.join(' ');
}

// LA PUNTA DEL TRAZO (2026-09-23, JP: «redondo, cuadrado o etc.», «muy Paint»). La
// redonda es la de siempre (perfect-freehand). Las otras se arman sellando la punta
// en cada punto y uniendo cada par de sellos seguidos con su envolvente convexa: eso
// es exactamente lo que barre una punta rígida al ir de un punto al otro. Todos los
// pedazos van en UN solo <path> y con la misma orientación, así que se pintan como una
// sola mancha (no se oscurecen donde se pisan, lo que importa con un color translúcido).
// La presión cambia el ancho de todas igual que en la redonda.
// El ancho con la presión: 0.5 (mouse, dedo) da el grosor justo; el lápiz lo lleva
// de ~45 % a ~155 %, como el adelgazamiento de la redonda.
function anchoConPresion(grosor: number, p: number): number {
  return Math.max(0.5, grosor * (1 + (p - 0.5) * 1.1));
}

// La punta alrededor de (0, 0) para un ancho `w`. Las plumas son una barra fina a 45°:
// «/» sube hacia la derecha (en el SVG, y crece hacia abajo).
function puntaDe(forma: FormaTrazo, w: number): number[][] {
  const h = w / 2;
  if (forma === 'cuadrada') return [[-h, -h], [h, -h], [h, h], [-h, h]];
  const a = forma === 'barra' ? [-h, h] : [-h, -h];
  const b = forma === 'barra' ? [h, -h] : [h, h];
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const e = Math.max(0.5, w * 0.08);
  const n = [(-(b[1] - a[1]) / largo) * e, ((b[0] - a[0]) / largo) * e];
  return [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]];
}

// Envolvente convexa (cadena monótona). Siempre sale con la misma orientación.
function envolvente(pts: number[][]): number[][] {
  const p = [...pts].sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  if (p.length < 3) return p;
  const cruz = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const abajo: number[][] = [];
  for (const q of p) {
    while (abajo.length >= 2 && cruz(abajo[abajo.length - 2], abajo[abajo.length - 1], q) <= 0) abajo.pop();
    abajo.push(q);
  }
  const arriba: number[][] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (arriba.length >= 2 && cruz(arriba[arriba.length - 2], arriba[arriba.length - 1], q) <= 0) arriba.pop();
    arriba.push(q);
  }
  return abajo.slice(0, -1).concat(arriba.slice(0, -1));
}

function conPresion(puntos: number[][]): number[][] {
  return puntos.map((p) => [
    Number(p[0]) || 0,
    Number(p[1]) || 0,
    p.length > 2 ? Number(p[2]) || PRESION_SIN_LAPIZ : PRESION_SIN_LAPIZ,
  ]);
}

const rd = (n: number) => Math.round(n * 100) / 100;

function pathDePunta(puntos: number[][], grosor: number, forma: FormaTrazo): string {
  const pts = conPresion(puntos);
  const partes: string[] = [];
  const poligono = (vs: number[][]) => {
    if (vs.length >= 3) partes.push('M' + vs.map((v) => `${rd(v[0])} ${rd(v[1])}`).join('L') + 'Z');
  };
  const sello = (p: number[]) => puntaDe(forma, anchoConPresion(grosor, p[2])).map((v) => [p[0] + v[0], p[1] + v[1]]);
  if (pts.length === 1) poligono(envolvente(sello(pts[0])));
  for (let i = 1; i < pts.length; i++) poligono(envolvente([...sello(pts[i - 1]), ...sello(pts[i])]));
  return partes.join('');
}

// El aerosol: puntitos cuadrados al azar dentro de un círculo que recorre el trazo, uno
// cada un cuarto del grosor. El azar es DETERMINISTA (la semilla sale del primer punto,
// redondeado) para que el trazo se vea igual cada vez que se pinta y mientras crece.
function pathDeAerosol(puntos: number[][], grosor: number): string {
  const pts = conPresion(puntos);
  if (pts.length === 0) return '';
  let semilla = ((Math.round(pts[0][0]) * 73856093) ^ (Math.round(pts[0][1]) * 19349663)) >>> 0 || 1;
  const azar = () => {
    semilla ^= semilla << 13;
    semilla >>>= 0;
    semilla ^= semilla >>> 17;
    semilla ^= semilla << 5;
    semilla >>>= 0;
    return semilla / 4294967296;
  };
  const lado = Math.max(1, grosor / 12);
  const paso = Math.max(1.5, grosor / 4);
  const partes: string[] = [];
  const rociar = (x: number, y: number, p: number) => {
    const radio = anchoConPresion(grosor, p) / 2;
    const n = Math.max(4, Math.min(40, Math.round(radio * 1.2)));
    for (let k = 0; k < n; k++) {
      const ang = azar() * Math.PI * 2;
      const d = radio * Math.sqrt(azar());
      partes.push(`M${rd(x + Math.cos(ang) * d - lado / 2)} ${rd(y + Math.sin(ang) * d - lado / 2)}h${rd(lado)}v${rd(lado)}h${rd(-lado)}Z`);
    }
  };
  rociar(pts[0][0], pts[0][1], pts[0][2]);
  let falta = paso;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let hecho = 0;
    while (largo - hecho >= falta) {
      hecho += falta;
      const t = hecho / largo;
      rociar(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
      falta = paso;
    }
    falta -= largo - hecho;
  }
  return partes.join('');
}

// LAS GUÍAS DE UNA LETRA (2026-10-19, el editor de fuentes, EditorFuente.tsx): en un dibujo con
// `config.glifo`, líneas suaves de la altura de las mayúsculas, de las minúsculas, de la base y de lo que
// baja (la hoja es el em: 1000 × 1000 con la base en 800). Solo se ven: no son trazos ni van a la fuente.
export function pathDeTrazo(puntos: number[][], grosor: number, forma: FormaTrazo = 'redonda'): string {
  if (puntos.length === 0) return '';
  if (forma === 'aerosol') return pathDeAerosol(puntos, grosor);
  if (forma !== 'redonda') return pathDePunta(puntos, grosor, forma);
  const enUnidades = puntos.map((p) => [
    Number(p[0]) || 0,
    Number(p[1]) || 0,
    p.length > 2 ? Number(p[2]) || PRESION_SIN_LAPIZ : PRESION_SIN_LAPIZ,
  ]);
  const contorno = getStroke(enUnidades, {
    size: grosor,
    thinning: 0.55,
    smoothing: 0.5,
    streamline: 0.5,
    // Los puntos ya traen presion: la real del lapiz, o la constante con la que
    // se captura por mouse o dedo. Que perfect-freehand la vuelva a simular
    // deformaria el trazo del lapiz.
    simulatePressure: false,
  }) as number[][];
  return pathDelContorno(contorno);
}

// `d` de un relleno: la forma que encierran los puntos del trazo, cerrada del
// ultimo al primero, con las mismas curvas suaves que el contorno de un trazo.
export function pathDeRelleno(puntos: number[][]): string {
  if (puntos.length < 3) return '';
  return pathDelContorno(puntos.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]));
}

/** Una imagen doblada: cada triángulo de su malla, recortado y con la matriz que lleva el triángulo de
 *  partida al corrido. El recorte se agranda medio píxel hacia afuera para que no se vean las uniones. */
function ImagenDoblada({ im, malla }: { im: ImagenDeTrazo; malla: number[][] }) {
  const base = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const src = verticesDeImagen(im);
  const N = MALLA_IMAGEN;
  const r = (v: number) => Math.round(v * 1000) / 1000;
  const tris: [number, number, number][] = [];
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      tris.push([a, a + 1, a + N + 2], [a, a + N + 2, a + N + 1]);
    }
  const defs: ReactNode[] = [];
  const partes: ReactNode[] = [];
  tris.forEach(([i0, i1, i2], k) => {
    const s0 = src[i0], s1 = src[i1], s2 = src[i2];
    const d0 = malla[i0] || s0, d1 = malla[i1] || s1, d2 = malla[i2] || s2;
    const u1x = s1[0] - s0[0], u1y = s1[1] - s0[1], u2x = s2[0] - s0[0], u2y = s2[1] - s0[1];
    const det = u1x * u2y - u2x * u1y;
    if (Math.abs(det) < 1e-9) return;
    const v1x = d1[0] - d0[0], v1y = d1[1] - d0[1], v2x = d2[0] - d0[0], v2y = d2[1] - d0[1];
    const a = (v1x * u2y - v2x * u1y) / det;
    const c = (v2x * u1x - v1x * u2x) / det;
    const b = (v1y * u2y - v2y * u1y) / det;
    const d = (v2y * u1x - v1y * u2x) / det;
    const e = d0[0] - (a * s0[0] + c * s0[1]);
    const f = d0[1] - (b * s0[0] + d * s0[1]);
    const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3;
    const afuera = (q: number[]) => {
      const dx = q[0] - cx, dy = q[1] - cy;
      const l = Math.hypot(dx, dy) || 1;
      return `${r(q[0] + (dx / l) * 0.5)},${r(q[1] + (dy / l) * 0.5)}`;
    };
    const id = `${base}m${k}`;
    defs.push(
      <clipPath key={id} id={id} clipPathUnits="userSpaceOnUse">
        <polygon points={`${afuera(d0)} ${afuera(d1)} ${afuera(d2)}`} />
      </clipPath>,
    );
    partes.push(
      <g key={id} clipPath={`url(#${id})`}>
        <image href={im.imagen} x={im.x} y={im.y} width={im.w} height={im.h} preserveAspectRatio="none" transform={`matrix(${r(a)},${r(b)},${r(c)},${r(d)},${r(e)},${r(f)})`} />
      </g>,
    );
  });
  return (
    <g>
      <defs>{defs}</defs>
      {partes}
    </g>
  );
}

export const TrazoPintado = memo(function TrazoPintado({ t }: { t: TrazoData }) {
  const tx = leerTexto(t);
  if (tx) {
    return (
      <text
        x={tx.x}
        y={tx.y}
        fontSize={Number(t.grosor) > 0 ? Number(t.grosor) : 24}
        fill={pinturaDe(t.color || COLOR_DEFECTO)}
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
        style={{ whiteSpace: 'pre' }}
      >
        {tx.texto}
      </text>
    );
  }
  const im = leerImagen(t);
  if (im && t.malla && t.malla.length === (MALLA_IMAGEN + 1) * (MALLA_IMAGEN + 1)) return <ImagenDoblada im={im} malla={t.malla} />;
  if (im) return <image href={im.imagen} x={im.x} y={im.y} width={im.w} height={im.h} preserveAspectRatio="none" />;
  // Se dibuja la CURVA del trazo (curvas.ts): la guardada, o la calculada de su original. Primero su
  // relleno y encima su línea (6a).
  const puntos = puntosDeDibujo(leerPuntos(t.puntos), t.curva, String(t.trazo));
  const relleno = colorRelleno(t);
  const dR = relleno ? pathDeRelleno(puntos) : '';
  const dL = tieneLinea(t) ? pathDeTrazo(puntos, Number(t.grosor) > 0 ? Number(t.grosor) : GROSOR_DEFECTO, leerForma(t.forma)) : '';
  if (!dR && !dL) return null;
  if (!dR) return <path d={dL} fill={pinturaDe(t.color || COLOR_DEFECTO)} />;
  if (!dL) return <path d={dR} fill={pinturaDe(relleno!)} />;
  return (
    <>
      <path d={dR} fill={pinturaDe(relleno!)} />
      <path d={dL} fill={pinturaDe(t.color || COLOR_DEFECTO)} />
    </>
  );
});
