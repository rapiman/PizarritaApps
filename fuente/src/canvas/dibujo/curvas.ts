// LAS CURVAS DEL DIBUJO (2026-10-04; JP: Paint como «un poco la intro al dibujo de Moho», «en menos
// puntos menos complejo»). Un trazo a mano alzada trae decenas o cientos de puntos; al soltarlo se
// calcula su CURVA: pocos puntos de control unidos por Bézier cúbicas, que se ve igual. Se guardan
// las dos cosas (JP: «guardemos las dos»): el original en `trazos.puntos` y la curva en
// `trazos.curva`. Se dibuja la curva; si un trazo no la tiene (los de antes, los que escribe la
// terminal, los que se escalaron), se calcula al vuelo con esta misma cuenta.
//
// El ajuste es el de Philip J. Schneider, «An Algorithm for Automatically Fitting Digitized Curves»
// (Graphics Gems, 1990): primero se cortan las ESQUINAS (donde el trazo dobla de golpe, que no se
// suavizan); a cada tramo se le busca la Bézier que mejor pasa por sus puntos (mínimos cuadrados con
// las tangentes de las puntas) y, si se aleja más que la tolerancia, se reparametriza (Newton) o se
// parte en dos donde más se aleja.
//
// Funciones puras, sin DOM: se prueban con `pruebas/curvas.prueba.ts`.

// Un punto de control: posición, presión (0..1, la del lápiz) y sus dos manijas, RELATIVAS al
// punto (entrada y salida), como las de Moho. Una manija 0,0 es una punta sin curva de ese lado.
// El octavo dato dice si es una ESQUINA (1: sus dos manijas van cada una por su lado) o un punto
// SUAVE (0 o nada: las manijas siguen alineadas, mover una gira la otra). El ajuste marca como
// esquina donde cortó el trazo; editando, el doble clic lo cambia.
export type Nodo = [x: number, y: number, presion: number, entraX: number, entraY: number, saleX: number, saleY: number, esquina?: number];
export interface Curva {
  v: 1;
  n: Nodo[];
  // Cerrada: el último punto vuelve al primero (rectángulo, elipse, un círculo a mano).
  c?: 1;
}

// Cuánto puede alejarse la curva del trazo original, en píxeles de la hoja.
export const TOLERANCIA = 1.5;
// Más que esto de giro (en grados) en poco espacio es una esquina.
const ANGULO_ESQUINA = 55;

type V = [number, number];
const resta = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]];
const suma = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]];
const por = (a: V, k: number): V => [a[0] * k, a[1] * k];
const punto = (a: V, b: V) => a[0] * b[0] + a[1] * b[1];
const largo = (a: V) => Math.hypot(a[0], a[1]);
const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (a: V): V => {
  const l = largo(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l] : [0, 0];
};
const r2 = (n: number) => Math.round(n * 100) / 100;

type Bez = [V, V, V, V];

function bezier(b: Bez, t: number): V {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const c = 3 * mt * mt * t;
  const d = 3 * mt * t * t;
  const e = t * t * t;
  return [a * b[0][0] + c * b[1][0] + d * b[2][0] + e * b[3][0], a * b[0][1] + c * b[1][1] + d * b[2][1] + e * b[3][1]];
}
function bezierD1(b: Bez, t: number): V {
  const mt = 1 - t;
  const p0 = por(resta(b[1], b[0]), 3 * mt * mt);
  const p1 = por(resta(b[2], b[1]), 6 * mt * t);
  const p2 = por(resta(b[3], b[2]), 3 * t * t);
  return suma(suma(p0, p1), p2);
}
function bezierD2(b: Bez, t: number): V {
  const p0 = por(suma(resta(b[2], por(b[1], 2)), b[0]), 6 * (1 - t));
  const p1 = por(suma(resta(b[3], por(b[2], 2)), b[1]), 6 * t);
  return suma(p0, p1);
}

// La Bézier por mínimos cuadrados, con las tangentes de las puntas dadas (Schneider).
function generar(pts: V[], u: number[], t1: V, t2: V): Bez {
  const a0 = pts[0];
  const a3 = pts[pts.length - 1];
  let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
  for (let i = 0; i < pts.length; i++) {
    const t = u[i];
    const mt = 1 - t;
    const b0 = mt * mt * mt, b1 = 3 * mt * mt * t, b2 = 3 * mt * t * t, b3 = t * t * t;
    const A1 = por(t1, b1);
    const A2 = por(t2, b2);
    c00 += punto(A1, A1);
    c01 += punto(A1, A2);
    c11 += punto(A2, A2);
    const tmp = resta(pts[i], suma(por(a0, b0 + b1), por(a3, b2 + b3)));
    x0 += punto(A1, tmp);
    x1 += punto(A2, tmp);
  }
  const det = c00 * c11 - c01 * c01;
  let alfaI = det !== 0 ? (x0 * c11 - c01 * x1) / det : 0;
  let alfaD = det !== 0 ? (c00 * x1 - c01 * x0) / det : 0;
  const d = dist(a0, a3);
  const eps = 1e-6 * d;
  if (alfaI < eps || alfaD < eps) {
    alfaI = d / 3;
    alfaD = d / 3;
  }
  return [a0, suma(a0, por(t1, alfaI)), suma(a3, por(t2, alfaD)), a3];
}

function parametrizar(pts: V[]): number[] {
  const u = [0];
  for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + dist(pts[i], pts[i - 1]));
  const total = u[u.length - 1] || 1;
  return u.map((x) => x / total);
}

function reparametrizar(b: Bez, pts: V[], u: number[]): number[] {
  return u.map((t, i) => {
    const d = resta(bezier(b, t), pts[i]);
    const q1 = bezierD1(b, t);
    const q2 = bezierD2(b, t);
    const num = punto(d, q1);
    const den = punto(q1, q1) + punto(d, q2);
    if (Math.abs(den) < 1e-12) return t;
    return Math.min(1, Math.max(0, t - num / den));
  });
}

function errorMaximo(b: Bez, pts: V[], u: number[]): { error: number; donde: number } {
  let error = 0;
  let donde = Math.floor(pts.length / 2);
  for (let i = 1; i < pts.length - 1; i++) {
    const e = dist(bezier(b, u[i]), pts[i]);
    if (e > error) {
      error = e;
      donde = i;
    }
  }
  return { error, donde };
}

// Un tramo sin esquinas → una o varias Bézier que no se alejan más de `tol`.
function ajustar(pts: V[], t1: V, t2: V, tol: number, prof = 0): Bez[] {
  if (pts.length === 2) {
    const d = dist(pts[0], pts[1]) / 3;
    return [[pts[0], suma(pts[0], por(t1, d)), suma(pts[1], por(t2, d)), pts[1]]];
  }
  let u = parametrizar(pts);
  let b = generar(pts, u, t1, t2);
  let { error, donde } = errorMaximo(b, pts, u);
  if (error <= tol) return [b];
  if (error <= tol * 4) {
    for (let k = 0; k < 6; k++) {
      u = reparametrizar(b, pts, u);
      b = generar(pts, u, t1, t2);
      ({ error, donde } = errorMaximo(b, pts, u));
      if (error <= tol) return [b];
    }
  }
  if (prof > 24 || pts.length < 3) return [b];
  donde = Math.min(pts.length - 2, Math.max(1, donde));
  const centro = unit(resta(pts[donde - 1], pts[donde + 1]));
  const tc: V = largo(centro) > 0 ? centro : unit(resta(pts[donde - 1], pts[donde]));
  return [
    ...ajustar(pts.slice(0, donde + 1), t1, tc, tol, prof + 1),
    ...ajustar(pts.slice(donde), por(tc, -1), t2, tol, prof + 1),
  ];
}

// La tangente que sale de la punta i hacia adentro, mirando un poco más allá del vecino inmediato
// (con el mouse, los dos primeros puntos suelen estar casi encima).
function tangente(pts: V[], i: number, haciaAdelante: boolean, alcance: number): V {
  const paso = haciaAdelante ? 1 : -1;
  let j = i + paso;
  while (j > 0 && j < pts.length - 1 && dist(pts[j], pts[i]) < alcance) j += paso;
  j = Math.min(pts.length - 1, Math.max(0, j));
  const t = unit(resta(pts[j], pts[i]));
  return largo(t) > 0 ? t : unit(resta(pts[i + paso] || pts[i], pts[i]));
}

// Las esquinas: los índices donde el trazo gira más que ANGULO_ESQUINA, mirando a `radio` píxeles
// para cada lado (no al vecino inmediato, que tiembla), y solo el más agudo de cada racha.
function esquinas(pts: V[], radio: number): number[] {
  const giro: number[] = pts.map(() => 0);
  for (let i = 1; i < pts.length - 1; i++) {
    let a = i - 1;
    while (a > 0 && dist(pts[a], pts[i]) < radio) a--;
    let b = i + 1;
    while (b < pts.length - 1 && dist(pts[b], pts[i]) < radio) b++;
    const v1 = unit(resta(pts[i], pts[a]));
    const v2 = unit(resta(pts[b], pts[i]));
    if (!largo(v1) || !largo(v2)) continue;
    giro[i] = (Math.acos(Math.max(-1, Math.min(1, punto(v1, v2)))) * 180) / Math.PI;
  }
  const out: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    if (giro[i] < ANGULO_ESQUINA) continue;
    // El máximo de su racha.
    let k = i;
    while (k + 1 < pts.length - 1 && giro[k + 1] >= ANGULO_ESQUINA) k++;
    let mejor = i;
    for (let j = i; j <= k; j++) if (giro[j] > giro[mejor]) mejor = j;
    out.push(mejor);
    i = k;
  }
  return out;
}

// La curva de un trazo (lista de [x, y, presión?]). null si no hay puntos.
export function curvaDe(puntos: number[][], tolerancia = TOLERANCIA): Curva | null {
  // Sin puntos repetidos (o casi): el ajuste se confunde con distancias cero.
  const crudos = puntos.filter((p) => Array.isArray(p) && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])));
  const pts: V[] = [];
  const pres: number[] = [];
  for (const p of crudos) {
    const v: V = [Number(p[0]), Number(p[1])];
    if (pts.length && dist(pts[pts.length - 1], v) < 0.5) continue;
    pts.push(v);
    pres.push(p[2] === undefined || p[2] === null ? 0.5 : Number(p[2]));
  }
  if (!pts.length) return null;
  if (pts.length === 1) return { v: 1, n: [[r2(pts[0][0]), r2(pts[0][1]), r2(pres[0]), 0, 0, 0, 0]] };
  let largoTotal = 0;
  for (let i = 1; i < pts.length; i++) largoTotal += dist(pts[i], pts[i - 1]);
  // Cerrada: termina donde empezó (y no es un garabato de dos puntos).
  const cerrada = pts.length >= 4 && largoTotal > 20 && dist(pts[0], pts[pts.length - 1]) <= Math.max(3, tolerancia * 2);
  if (cerrada) pts[pts.length - 1] = [pts[0][0], pts[0][1]];
  const radio = Math.max(3, tolerancia * 2.5);
  const cortes = [0, ...esquinas(pts, radio), pts.length - 1];
  const nodos: Nodo[] = [];
  for (let s = 0; s < cortes.length - 1; s++) {
    const i0 = cortes[s];
    const i1 = cortes[s + 1];
    if (i1 <= i0) continue;
    const tramo = pts.slice(i0, i1 + 1);
    const t1 = tangente(tramo, 0, true, radio);
    const t2 = tangente(tramo, tramo.length - 1, false, radio);
    const bez = ajustar(tramo, t1, t2, tolerancia);
    // Cada Bézier aporta su punto de partida; la manija de entrada es la de la anterior.
    // La presión de un nodo es la del punto original más cercano a él dentro del tramo.
    let desde = 0;
    for (let k = 0; k < bez.length; k++) {
      const b = bez[k];
      const cerca = (q: V) => {
        let mejor = desde;
        let dm = Infinity;
        for (let j = desde; j < tramo.length; j++) {
          const dj = dist(tramo[j], q);
          if (dj < dm) {
            dm = dj;
            mejor = j;
          }
          if (dj > dm + 50) break;
        }
        desde = mejor;
        return pres[i0 + mejor];
      };
      const p = cerca(b[0]);
      if (k === 0 && nodos.length) {
        // La esquina: el nodo ya lo puso el tramo anterior (con su manija de entrada).
        const ult = nodos[nodos.length - 1];
        ult[5] = r2(b[1][0] - b[0][0]);
        ult[6] = r2(b[1][1] - b[0][1]);
        ult[7] = 1;
      } else {
        nodos.push([r2(b[0][0]), r2(b[0][1]), r2(p), 0, 0, r2(b[1][0] - b[0][0]), r2(b[1][1] - b[0][1])]);
      }
      const fin: Nodo = [r2(b[3][0]), r2(b[3][1]), r2(pres[i0 + Math.min(tramo.length - 1, Math.max(desde, 0))]), r2(b[2][0] - b[3][0]), r2(b[2][1] - b[3][1]), 0, 0];
      if (k === bez.length - 1) fin[2] = r2(pres[i1]);
      nodos.push(fin);
    }
  }
  // Los nodos de fin y comienzo de dos Bézier seguidas son el mismo punto: se juntan.
  const unidos: Nodo[] = [];
  for (const n of nodos) {
    const u = unidos[unidos.length - 1];
    if (u && Math.abs(u[0] - n[0]) < 0.01 && Math.abs(u[1] - n[1]) < 0.01) {
      if (n[5] || n[6]) {
        u[5] = n[5];
        u[6] = n[6];
      }
      if (n[3] || n[4]) {
        u[3] = n[3];
        u[4] = n[4];
      }
      continue;
    }
    unidos.push(n);
  }
  return cerrada ? { v: 1, n: unidos, c: 1 } : { v: 1, n: unidos };
}

// Los puntos densos de una curva, uno cada `paso` píxeles más o menos, con la presión repartida
// entre nodos: con eso se dibuja igual que un trazo a mano (punta, presión, aerosol).
export function muestrear(c: Curva, paso = 2): number[][] {
  const n = c.n;
  if (!n.length) return [];
  if (n.length === 1) return [[n[0][0], n[0][1], n[0][2]]];
  const out: number[][] = [];
  for (let i = 0; i < n.length - 1; i++) {
    const a = n[i];
    const z = n[i + 1];
    const b: Bez = [[a[0], a[1]], [a[0] + a[5], a[1] + a[6]], [z[0] + z[3], z[1] + z[4]], [z[0], z[1]]];
    const aprox = dist(b[0], b[1]) + dist(b[1], b[2]) + dist(b[2], b[3]);
    const pasos = Math.max(1, Math.ceil(aprox / paso));
    for (let k = i === 0 ? 0 : 1; k <= pasos; k++) {
      const t = k / pasos;
      const q = bezier(b, t);
      out.push([Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100, a[2] + (z[2] - a[2]) * t]);
    }
  }
  return out;
}

// La curva guardada de un trazo (jsonb: puede llegar como texto), o null si no hay o no se entiende.
export function leerCurva(v: unknown): Curva | null {
  let x = v;
  if (typeof x === 'string') {
    if (!x) return null;
    try {
      x = JSON.parse(x);
    } catch {
      return null;
    }
  }
  if (!x || typeof x !== 'object') return null;
  const c = x as Curva;
  return c.v === 1 && Array.isArray(c.n) && c.n.length > 0 ? c : null;
}

// La curva para GUARDAR junto a un trazo, desde su `puntos` en texto: '' si no tiene (un texto, que
// es un objeto, o menos de dos puntos).
export function curvaDeTexto(puntos: string): string {
  try {
    const v = JSON.parse(puntos);
    if (!Array.isArray(v) || v.length < 2) return '';
    const c = curvaDe(v as number[][]);
    return c ? JSON.stringify(c) : '';
  } catch {
    return '';
  }
}

// Las curvas calculadas al vuelo, por si el mismo trazo se dibuja muchas veces.
const cache = new Map<string, number[][]>();
// Los puntos con que se DIBUJA un trazo: los de su curva guardada, o los de la curva calculada de su
// original. Un texto (`puntos` es un objeto) no tiene curva: devuelve null.
export function puntosDeDibujo(original: number[][], curvaGuardada: unknown, clave?: string): number[][] {
  const c = leerCurva(curvaGuardada);
  if (c) return muestrear(c);
  if (original.length < 2) return original;
  const k = clave ? `${clave}:${original.length}:${original[0]?.join(',')}:${original[original.length - 1]?.join(',')}` : '';
  if (k && cache.has(k)) return cache.get(k)!;
  const calc = curvaDe(original);
  const out = calc ? muestrear(calc) : original;
  if (k) {
    if (cache.size > 2000) cache.clear();
    cache.set(k, out);
  }
  return out;
}

// ---- EDITAR LA CURVA (2026-10-04, etapa 2: la herramienta «puntos» de Paint) ----
// Todas devuelven una curva NUEVA (no tocan la que reciben).

const copiar = (c: Curva): Curva => ({ ...c, n: c.n.map((x) => [...x] as Nodo) });

// ¿Fue editada a mano? Comparada con la que sale del original.
export function editada(curvaGuardada: unknown, original: number[][]): boolean {
  const c = leerCurva(curvaGuardada);
  if (!c || original.length < 2) return false;
  const auto = curvaDe(original);
  // Sin mirar la marca de esquina: las curvas guardadas antes de que existiera no la traen.
  const forma = (x: Curva) => JSON.stringify(x.n.map((n) => n.slice(0, 7)));
  return !auto || forma(auto) !== forma(c);
}

// La curva de un trazo para editar: la guardada o la calculada de su original.
export function curvaParaEditar(curvaGuardada: unknown, original: number[][]): Curva | null {
  return leerCurva(curvaGuardada) || curvaDe(original);
}

// El contorno cerrado de una curva como camino SVG, con sus Bézier tal cual (sin muestrear): para lo
// que sale del navegador, como las letras de una fuente (EditorFuente.tsx).
export function contornoDeCurva(c: Curva): string {
  const n = c.n;
  let d = `M ${r2(n[0][0])} ${r2(n[0][1])}`;
  for (let i = 1; i < n.length; i++) {
    const a = n[i - 1];
    const z = n[i];
    d += a[5] || a[6] || z[3] || z[4]
      ? ` C ${r2(a[0] + a[5])} ${r2(a[1] + a[6])} ${r2(z[0] + z[3])} ${r2(z[1] + z[4])} ${r2(z[0])} ${r2(z[1])}`
      : ` L ${r2(z[0])} ${r2(z[1])}`;
  }
  return `${d} Z`;
}

// Mover un punto (con sus manijas, que son relativas a él). Si la curva es cerrada y es el
// primero o el último, se mueven los dos: son el mismo punto.
export function moverNodo(c: Curva, i: number, x: number, y: number): Curva {
  const out = copiar(c);
  const fijar = (k: number) => {
    out.n[k][0] = r2(x);
    out.n[k][1] = r2(y);
  };
  fijar(i);
  if (c.c && (i === 0 || i === c.n.length - 1)) fijar(i === 0 ? c.n.length - 1 : 0);
  return out;
}

// Mover una manija (`entra` o `sale`) a la posición absoluta x, y. En un punto suave la otra
// manija gira para seguir alineada (conserva su largo); en una esquina queda donde estaba.
export function moverManija(c: Curva, i: number, lado: 'entra' | 'sale', x: number, y: number): Curva {
  const out = copiar(c);
  const n = out.n[i];
  const dx = r2(x - n[0]);
  const dy = r2(y - n[1]);
  const [a, b, oa, ob] = (lado === 'entra' ? [3, 4, 5, 6] : [5, 6, 3, 4]) as [3 | 5, 4 | 6, 3 | 5, 4 | 6];
  n[a] = dx;
  n[b] = dy;
  if (!n[7]) {
    const largoOtra = Math.hypot(n[oa], n[ob]);
    const l = Math.hypot(dx, dy);
    if (largoOtra > 0 && l > 0) {
      n[oa] = r2((-dx / l) * largoOtra);
      n[ob] = r2((-dy / l) * largoOtra);
    }
  }
  // Cerrada: el primero y el último son el mismo punto; sus manijas se reparten (el primero
  // sale, el último entra).
  if (c.c && c.n.length > 1) {
    const ult = out.n.length - 1;
    if (i === 0 && lado === 'entra') {
      out.n[ult][3] = n[3];
      out.n[ult][4] = n[4];
    }
    if (i === ult && lado === 'sale') {
      out.n[0][5] = n[5];
      out.n[0][6] = n[6];
    }
  }
  return out;
}

// Suave ↔ esquina. Al volverse suave, la manija de entrada se alinea con la de salida (o al revés si
// no hay de salida), conservando su largo.
export function alternarEsquina(c: Curva, i: number): Curva {
  const out = copiar(c);
  const n = out.n[i];
  if (!n[7]) {
    n[7] = 1;
    return out;
  }
  n[7] = 0;
  const lsale = Math.hypot(n[5], n[6]);
  const lentra = Math.hypot(n[3], n[4]);
  if (lsale > 0 && lentra > 0) {
    n[3] = r2((-n[5] / lsale) * lentra);
    n[4] = r2((-n[6] / lsale) * lentra);
  }
  return out;
}

// Mover y escalar (la herramienta de elegir): x, y alrededor de (ox, oy) por s, más dx, dy. Las
// manijas, que son relativas, solo se escalan.
export function transformarCurva(c: Curva, tf: { dx: number; dy: number; s: number; ox: number; oy: number }): Curva {
  return {
    ...c,
    n: c.n.map((x) => {
      const m = [...x] as Nodo;
      m[0] = r2(tf.ox + (x[0] - tf.ox) * tf.s + tf.dx);
      m[1] = r2(tf.oy + (x[1] - tf.oy) * tf.s + tf.dy);
      for (const k of [3, 4, 5, 6] as const) m[k] = r2(x[k] * tf.s);
      return m;
    }),
  };
}

// Dónde está cada cosa tocable de la curva, en unidades del lienzo: los puntos y las puntas de las
// manijas (las de largo cero no se muestran).
export function manijasDe(c: Curva): { i: number; lado: 'entra' | 'sale'; x: number; y: number }[] {
  const out: { i: number; lado: 'entra' | 'sale'; x: number; y: number }[] = [];
  c.n.forEach((n, i) => {
    if (n[3] || n[4]) out.push({ i, lado: 'entra', x: n[0] + n[3], y: n[1] + n[4] });
    if (n[5] || n[6]) out.push({ i, lado: 'sale', x: n[0] + n[5], y: n[1] + n[6] });
  });
  return out;
}
