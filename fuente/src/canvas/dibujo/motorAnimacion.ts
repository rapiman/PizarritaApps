// EL MOTOR DE ANIMACIÓN (2026-10-04; JP: «dale con lo del motor»). Lo común a todo lo que se
// mueve en el tiempo: cuadros clave, tramos, interpolación y el valor en un instante. Salió del
// movimiento de los clips de Director Cut (`montajeVideo.ts`, `estadoMov`), que ahora lo usa, y
// queda para el futuro programa de animación vectorial (curvas, puntos y huesos, al estilo Moho).
// Cada programa es otra cosa (Paint, Point, Director Cut, animación). Point NO lleva cuadros clave
// ni línea de tiempo (JP, 2026-10-04: no se le agregan si hoy no los tiene).
//
// Funciones puras, sin React ni DOM: se prueban con `pruebas/motorAnimacion.prueba.ts`.
//
// OJO: el render de video en el servidor hace la MISMA cuenta en PHP
// (`src/Pizarrita/Video/Montaje.php`, el valor del movimiento en un segundo del clip). Si acá
// cambia cómo se interpola, hay que cambiarlo allá también, o la vista previa y el video que sale
// dejan de coincidir.
//
// LA CONVENCIÓN DE LOS TRAMOS: la interpolación de un tramo la decide la clave a la que LLEGA
// (así lo guardaba ya el video: `suave` en el punto de llegada). Moho la guarda en la clave de la
// que sale; al importar de Moho hay que correrla una posición.

// Tiempo por debajo del cual dos claves se consideran en el mismo instante.
export const MINIMO = 0.001;

// Cómo se llega a una clave desde la anterior:
//   lineal  → parejo
//   suave   → arranca y frena de a poco
//   escalon → se queda en el valor anterior y salta al llegar
//   curva   → pasa por las claves curvándose (Catmull-Rom con las vecinas), sin frenar en cada una:
//             el «Smooth» de Moho (etapa 6, para importar). Fuera de los canales de un número es lineal.
export type Interp = 'lineal' | 'suave' | 'escalon' | 'curva';

// Lo mínimo que tiene una clave: su instante (en la unidad que use cada programa).
export interface Clave {
  t: number;
}

export function mezclar(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

// Catmull-Rom entre p1 y p2 (con los vecinos p0 y p3): pasa por las claves y se curva entre ellas.
export function curvaCR(p0: number, p1: number, p2: number, p3: number, u: number): number {
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
}

// El avance `u` (0..1) dentro de un tramo, pasado por la interpolación.
export function facilitar(u: number, interp: Interp = 'lineal'): number {
  if (interp === 'suave') return u * u * (3 - 2 * u);
  if (interp === 'escalon') return u >= 1 ? 1 : 0;
  return u;
}

// Dónde cae el instante `t` en una lista de claves ORDENADA por `t`:
//   - sin claves → null
//   - antes de la primera o después de la última → `fijo` (se queda en esa)
//   - entre dos → el tramo `a`→`b`, sus vecinos (para las curvas) y el avance `u` sin interpolar
export type Tramo<K extends Clave> = { fijo: K } | { antes: K; a: K; b: K; despues: K; u: number };

// Lo mismo, por índices y sin saber cómo está guardada cada clave (`tDe(i)` da su instante): así
// sirve también para listas de pares `[t, v]` sin armar objetos en cada consulta. `minimo`: dos
// claves más juntas que eso cuentan como el mismo instante (se toma la de llegada).
export function indiceTramo(n: number, tDe: (i: number) => number, t: number, minimo = MINIMO): { fijo: number } | { i: number; u: number } | null {
  if (!n) return null;
  if (t <= tDe(0)) return { fijo: 0 };
  if (t >= tDe(n - 1)) return { fijo: n - 1 };
  // Justo sobre una clave del medio se toma el tramo que LLEGA a ella (u = 1): da su valor igual que
  // el que sale, pero con dos claves casi pegadas manda la primera, como siempre hicieron la curva de
  // volumen y la automatización.
  let i = 0;
  while (i < n - 2 && t > tDe(i + 1)) i += 1;
  const ta = tDe(i);
  const tb = tDe(i + 1);
  return { i, u: tb - ta > minimo ? (t - ta) / (tb - ta) : 1 };
}

export function tramoEn<K extends Clave>(claves: readonly K[], t: number, minimo = MINIMO): Tramo<K> | null {
  const x = indiceTramo(claves.length, (k) => claves[k].t, t, minimo);
  if (!x) return null;
  if ('fijo' in x) return { fijo: claves[x.fijo] };
  const a = claves[x.i];
  const b = claves[x.i + 1];
  return { antes: claves[x.i - 1] || a, a, b, despues: claves[x.i + 2] || b, u: x.u };
}

// Una lista de pares `[t, v]` ordenada por `t`, en recta entre puntos; antes del primero y después
// del último, su valor. Sin puntos, null. Es la forma en que Director Cut guarda la curva de volumen
// de un clip y la automatización de una pista.
export function valorDePares(pares: readonly (readonly [number, number])[] | undefined, t: number, minimo = MINIMO): number | null {
  if (!pares) return null;
  const x = indiceTramo(pares.length, (k) => pares[k][0], t, minimo);
  if (!x) return null;
  if ('fijo' in x) return pares[x.fijo][1];
  return mezclar(pares[x.i][1], pares[x.i + 1][1], x.u);
}

// La clave que está a menos de `tolerancia` de `t` (-1 si no hay): poner una clave ahí la
// reemplaza en vez de apilar otra.
export function indiceCerca<K extends Clave>(claves: readonly K[], t: number, tolerancia = 0.02): number {
  return claves.findIndex((q) => Math.abs(q.t - t) < tolerancia);
}

// Poner una clave: reemplaza la del índice `i` (si es >= 0) o la agrega, y deja la lista ordenada.
// Devuelve una lista nueva (no toca la que recibe).
export function ponerClave<K extends Clave>(claves: readonly K[], i: number, nueva: K): K[] {
  const p = claves.slice();
  if (i >= 0) p[i] = nueva;
  else p.push(nueva);
  p.sort((x, y) => x.t - y.t);
  return p;
}

// ---- un canal de un número (lo genérico, para lo que viene) ----

// Una clave con su valor y cómo se llega a ella (sin `interp`: lineal).
export interface ClaveNum extends Clave {
  v: number;
  interp?: Interp;
}
// Un canal: sus claves ordenadas por `t`. `curvo`: entre claves, curva (Catmull-Rom) en vez de
// recta; no se combina con `escalon` (el escalón manda).
export interface CanalNum {
  claves: ClaveNum[];
  curvo?: boolean;
}

// El valor del canal en el instante `t`. Sin claves, `quieto` (el valor de reposo).
export function valorEn(c: CanalNum | undefined, t: number, quieto = 0): number {
  const tr = c ? tramoEn(c.claves, t) : null;
  if (!tr) return quieto;
  if ('fijo' in tr) return tr.fijo.v;
  const interp = tr.b.interp || 'lineal';
  const u = facilitar(tr.u, interp);
  if ((c!.curvo || interp === 'curva') && interp !== 'escalon') return curvaCR(tr.antes.v, tr.a.v, tr.b.v, tr.despues.v, u);
  return mezclar(tr.a.v, tr.b.v, u);
}
