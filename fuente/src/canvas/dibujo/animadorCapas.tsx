// LAS CAPAS DE PIZARRANIMATOR, ETAPA 6 (2026-10-13; claude/pizarrita-animacion.md, ARQUITECTURA §32).
// JP: «implementar bien», todo menos el 3D. Como en Moho:
//
// - GRUPOS: cualquier capa contenedora (grupo, huesos, interruptor, partículas) tiene su propia
//   transformación animada (corrimiento, giro, escala sobre su origen, opacidad), y la pasa a las suyas.
//   Las claves de una capa van con la pieza −(1e9 + capa) (canales tx, ty, tz, rot, esc, escx, escy,
//   alfa, sw, emite). Una capa puede ir pegada ENTERA a un hueso de la capa de huesos que la contiene
//   (`datos.hueso`, el «Bind layer» de Moho).
// - INTERRUPTOR: muestra una sola de sus capas, la que dice su clave `sw` (el número de la capa; de
//   golpe). Sin claves, la de más arriba.
// - CÁMARA: pieza −999 999 999, canales tx, ty, tz (la distancia; por defecto la de Moho: √3 · alto/2),
//   zoom y rot. Mueve todo menos las capas con `datos.camaraInmune`. La profundidad de una capa (`tz`,
//   sumada con las de arriba) la acerca o la aleja de la cámara (el multiplano de Moho).
// - EFECTOS (filtros de SVG): desenfoque, sombra, sombreado, contorno; y la estela de movimiento (copias
//   de la capa en los cuadros de antes, más transparentes).
// - PARTÍCULAS: sus capas son los modelos; cada partícula es una copia de una de ellas que nace en la
//   fuente, sale con su velocidad y dirección (con azar parejo: siempre el mismo), cae con la
//   aceleración y vive `vida` cuadros.
//
// Todo lo de una capa se resuelve en matrices del lienzo (`cadenas`): así la vista, el toque y la
// edición siguen funcionando igual que sin grupos (Dibujo.tsx recibe la matriz de cada trazo).
import type { ReactNode } from 'react';
import type { CapaAnim, ClavesAnim, Mat } from './animador';
import { valorEn } from './motorAnimacion';

export const PIEZA_CAPA = 1_000_000_000;
export const PIEZA_CAMARA = -999_999_999;
export const piezaDeCapa = (capa: number) => -(PIEZA_CAPA + capa);
export const capaDePieza = (pieza: number) => (pieza <= -PIEZA_CAPA ? -pieza - PIEZA_CAPA : 0);

export type Sombra = { dx: number; dy: number; blur: number; color: string; alfa: number };
export type Efectos = {
  desenfoque?: number;
  sombra?: Sombra | null;
  sombreado?: Sombra | null;
  contorno?: { ancho: number; color: string } | null;
  estela?: { cuadros: number; alfa: number; paso?: number } | null;
};
export type Particulas = {
  n: number;
  vida: number;
  vel: number;
  velVar: number;
  dir: number;
  abertura: number;
  acel: number;
  acelDir: number;
  amort: number;
  fuente: [number, number];
  orientar: boolean;
  semilla: number;
  todas: boolean;
  azarInicio: boolean;
};
export type DatosCapa = {
  origen?: [number, number];
  hueso?: number;
  /** Los huesos que doblan lo suelto de la capa (el «Flexi-binding» con huesos elegidos de Moho); sin
   *  esto, todos los de su capa de huesos. */
  flexiHuesos?: number[];
  efectos?: Efectos;
  particulas?: Particulas;
  camaraInmune?: boolean;
  /** Dentro de un grupo: 'es' (esta capa suma a la máscara del grupo), 'esOculta' (suma, pero no se ve) o
   *  'usa' (la recorta la máscara). Como el «Hide all» de Moho: lo recortado se ve solo donde hay máscara. */
  mascara?: 'es' | 'esOculta' | 'usa' | null;
};

export const PARTICULAS_DEFECTO: Particulas = {
  n: 40,
  vida: 24,
  vel: 120,
  velVar: 0.3,
  dir: -90,
  abertura: 30,
  acel: 0,
  acelDir: 90,
  amort: 0,
  fuente: [20, 20],
  orientar: false,
  semilla: 1,
  todas: true,
  azarInicio: false,
};

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
function leerSombra(v: unknown): Sombra | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return { dx: num(o.dx, 4), dy: num(o.dy, 4), blur: Math.max(0, num(o.blur, 3)), color: color(o.color, '#000000'), alfa: Math.max(0, Math.min(1, num(o.alfa, 0.5))) };
}

export function leerDatosCapa(v: unknown): DatosCapa {
  let o: unknown = v;
  if (typeof o === 'string') {
    try {
      o = JSON.parse(o);
    } catch {
      return {};
    }
  }
  if (!o || typeof o !== 'object') return {};
  const d = o as Record<string, unknown>;
  const out: DatosCapa = {};
  if (Array.isArray(d.origen) && d.origen.length >= 2) out.origen = [num(d.origen[0], 0), num(d.origen[1], 0)];
  if (num(d.hueso, 0) > 0) out.hueso = num(d.hueso, 0);
  if (Array.isArray(d.flexiHuesos)) {
    const hs = d.flexiHuesos.map((x) => num(x, 0)).filter((x) => x > 0);
    if (hs.length) out.flexiHuesos = hs;
  }
  if (d.camaraInmune) out.camaraInmune = true;
  if (d.mascara === 'es' || d.mascara === 'esOculta' || d.mascara === 'usa') out.mascara = d.mascara;
  if (d.efectos && typeof d.efectos === 'object') {
    const e = d.efectos as Record<string, unknown>;
    const ef: Efectos = {};
    if (num(e.desenfoque, 0) > 0) ef.desenfoque = num(e.desenfoque, 0);
    const so = leerSombra(e.sombra);
    if (so) ef.sombra = so;
    const sh = leerSombra(e.sombreado);
    if (sh) ef.sombreado = sh;
    if (e.contorno && typeof e.contorno === 'object') {
      const c = e.contorno as Record<string, unknown>;
      ef.contorno = { ancho: Math.max(0.5, num(c.ancho, 2)), color: color(c.color, '#000000') };
    }
    if (e.estela && typeof e.estela === 'object') {
      const c = e.estela as Record<string, unknown>;
      ef.estela = { cuadros: Math.max(1, Math.min(12, Math.round(num(c.cuadros, 3)))), alfa: Math.max(0, Math.min(1, num(c.alfa, 0.5))), paso: Math.max(0.1, num(c.paso, 1)) };
    }
    out.efectos = ef;
  }
  if (d.particulas && typeof d.particulas === 'object') {
    const p = d.particulas as Record<string, unknown>;
    const f = Array.isArray(p.fuente) ? p.fuente : [];
    out.particulas = {
      n: Math.max(1, Math.min(400, Math.round(num(p.n, PARTICULAS_DEFECTO.n)))),
      // 0: viven para siempre (como en Moho).
      vida: Math.max(0, Math.round(num(p.vida, PARTICULAS_DEFECTO.vida))),
      vel: num(p.vel, PARTICULAS_DEFECTO.vel),
      velVar: Math.max(0, Math.min(1, num(p.velVar, PARTICULAS_DEFECTO.velVar))),
      dir: num(p.dir, PARTICULAS_DEFECTO.dir),
      abertura: Math.max(0, Math.min(360, num(p.abertura, PARTICULAS_DEFECTO.abertura))),
      acel: num(p.acel, 0),
      acelDir: num(p.acelDir, 90),
      amort: Math.max(0, num(p.amort, 0)),
      fuente: [Math.max(0, num(f[0], 20)), Math.max(0, num(f[1], 20))],
      orientar: !!p.orientar,
      semilla: Math.round(num(p.semilla, 1)),
      todas: p.todas === undefined ? true : !!p.todas,
      azarInicio: !!p.azarInicio,
    };
  }
  return out;
}

// ---- Matrices (las mismas cuentas que animador.ts; acá sin importar valores para no hacer un ciclo) ----
const ID: Mat = [1, 0, 0, 1, 0, 0];
export function mul(m: Mat, n: Mat): Mat {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}
export function inv(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-9;
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}
export function esId(m: Mat): boolean {
  return Math.abs(m[0] - 1) + Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[3] - 1) + Math.abs(m[4]) + Math.abs(m[5]) < 1e-7;
}
const tras = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];
const giro = (g: number): Mat => {
  const a = (g * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
};
const escala = (sx: number, sy: number): Mat => [sx, 0, 0, sy, 0, 0];

// ---- La pose de una capa ----
export type PoseCapa = { tx: number; ty: number; tz: number; rot: number; esc: number; escx: number; escy: number; alfa: number; sw: number | null; emite: number };
const QUIETA: PoseCapa = { tx: 0, ty: 0, tz: 0, rot: 0, esc: 1, escx: 1, escy: 1, alfa: 1, sw: null, emite: 1 };

/** El valor «de golpe» de un canal (el de la última clave hasta ese cuadro; antes de la primera, la primera). */
function deGolpe(claves: { t: number; v: number }[] | undefined, cuadro: number): number | null {
  if (!claves || claves.length === 0) return null;
  let v = claves[0].v;
  for (const k of claves) {
    if (k.t <= cuadro + 1e-6) v = k.v;
    else break;
  }
  return v;
}

export function poseCapa(claves: ClavesAnim, capa: number, cuadro: number): PoseCapa {
  const cs = claves.get(piezaDeCapa(capa));
  if (!cs) return QUIETA;
  const p = { ...QUIETA };
  for (const k of ['tx', 'ty', 'tz', 'rot', 'esc', 'escx', 'escy', 'alfa'] as const) {
    const c = cs.get(k);
    if (c) p[k] = valorEn(c, cuadro, QUIETA[k]);
  }
  p.sw = deGolpe(cs.get('sw')?.claves, cuadro);
  const e = deGolpe(cs.get('emite')?.claves, cuadro);
  p.emite = e === null ? 1 : e;
  return p;
}

/** La matriz propia de una capa: sobre su origen, corre, gira y escala. */
export function matrizCapa(c: CapaAnim, ps: PoseCapa): Mat {
  const o = c.datos.origen || [0, 0];
  const sx = ps.esc * ps.escx;
  const sy = ps.esc * ps.escy;
  if (!ps.tx && !ps.ty && !ps.rot && sx === 1 && sy === 1) return ID;
  return mul(tras(o[0] + ps.tx, o[1] + ps.ty), mul(giro(ps.rot), mul(escala(sx, sy), tras(-o[0], -o[1]))));
}

// ---- La cámara ----
export type Camara = { tx: number; ty: number; tz: number; zoom: number; rot: number };
/** La distancia de la cámara de Moho (ve 2 unidades de alto a √3) en píxeles de una hoja de ese alto. */
export const distanciaCamara = (alto: number) => Math.sqrt(3) * (alto / 2);

export function camaraEn(claves: ClavesAnim, cuadro: number, alto: number): Camara {
  const cs = claves.get(PIEZA_CAMARA);
  const z0 = distanciaCamara(alto);
  const v = (k: string, d: number) => {
    const c = cs?.get(k);
    return c ? valorEn(c, cuadro, d) : d;
  };
  return { tx: v('tx', 0), ty: v('ty', 0), tz: v('tz', z0), zoom: v('zoom', 1), rot: v('rot', 0) };
}

/** Lo que la cámara le hace a una capa a esa profundidad (en píxeles; más cerca, más grande). */
export function matrizCamara(cam: Camara, ancho: number, alto: number, z: number): Mat {
  const d = cam.tz - z;
  const per = d > 1 ? cam.tz / d : 1000;
  const s = cam.zoom * per;
  const z0 = distanciaCamara(alto);
  if (!cam.tx && !cam.ty && !cam.rot && Math.abs(s - 1) < 1e-9 && Math.abs(cam.tz - z0) < 1e-6) return ID;
  const cx = ancho / 2;
  const cy = alto / 2;
  return mul(tras(cx, cy), mul(giro(cam.rot), mul(escala(s, s), tras(-cx - cam.tx, -cy - cam.ty))));
}

// ---- El árbol resuelto en un cuadro ----
export type Cadena = {
  /** Todo lo de arriba más lo propio (y la cámara): de las coordenadas de la capa al lienzo. */
  M: Mat;
  /** Hasta la capa de huesos más cercana (incluida), con la cámara: el espacio de sus huesos. */
  MB: Mat;
  /** Lo que hay entre esa capa de huesos y esta (incluida esta). */
  R: Mat;
  /** La capa de huesos más cercana de arriba (o ella misma si es de huesos; 0 si no hay). */
  B: number;
  /** Pegada entera a un hueso (ella o una de arriba): lo de cada trazo con los huesos no corre. */
  pegada: boolean;
  alfa: number;
  visible: boolean;
  bloqueada: boolean;
  /** La capa de partículas de arriba (0 si no es modelo de partículas). */
  particulas: number;
};

export function cadenas(
  arbol: { c: CapaAnim; nivel: number }[],
  claves: ClavesAnim,
  cuadro: number,
  lienzo: { ancho: number; alto: number },
  huesoMat: (hueso: number) => Mat | undefined,
): Map<number, Cadena> {
  const porId = new Map(arbol.map((x) => [x.c.capa, x.c]));
  const hijos = new Map<number, CapaAnim[]>();
  for (const { c } of arbol) {
    const pa = c.padre && porId.has(c.padre) ? c.padre : 0;
    if (!hijos.has(pa)) hijos.set(pa, []);
    hijos.get(pa)!.push(c);
  }
  const cam = camaraEn(claves, cuadro, lienzo.alto);
  const out = new Map<number, Cadena>();
  type Estado = { M: Mat; MB: Mat; R: Mat; B: number; pegada: boolean; alfa: number; visible: boolean; bloqueada: boolean; z: number; inmune: boolean; particulas: number };
  const bajar = (pa: number, e: Estado, prof: number) => {
    const hs = hijos.get(pa) || [];
    // Un interruptor muestra una sola: la de su clave `sw`, o la de más arriba.
    let soloEsta = 0;
    const padreC = pa ? porId.get(pa) : undefined;
    if (padreC?.tipo === 'interruptor' && hs.length) {
      const sw = poseCapa(claves, pa, cuadro).sw;
      soloEsta = sw !== null && hs.some((h) => h.capa === sw) ? sw : hs[hs.length - 1].capa;
    }
    for (const c of hs) {
      if (prof > 32) continue;
      const ps = poseCapa(claves, c.capa, cuadro);
      const G = matrizCapa(c, ps);
      let M: Mat;
      let R: Mat;
      let pegada = e.pegada;
      const h = c.datos.hueso && e.B ? huesoMat(c.datos.hueso) : undefined;
      if (h) {
        // Pegada entera a un hueso: el hueso (en el espacio de su capa de huesos) y después lo suyo.
        R = mul(h, mul(e.R, G));
        M = mul(e.MB, R);
        pegada = true;
      } else {
        R = mul(e.R, G);
        M = mul(e.M, G);
      }
      const z = e.z + ps.tz;
      const inmune = e.inmune || !!c.datos.camaraInmune;
      const C = inmune ? ID : matrizCamara(cam, lienzo.ancho, lienzo.alto, z);
      const esHuesos = c.tipo === 'huesos';
      const estado: Estado = {
        M,
        MB: esHuesos ? M : e.MB,
        R: esHuesos ? ID : R,
        B: esHuesos ? c.capa : e.B,
        pegada: esHuesos ? false : pegada,
        alfa: e.alfa * Math.max(0, Math.min(1, ps.alfa)),
        visible: e.visible && c.visible && (!soloEsta || soloEsta === c.capa),
        bloqueada: e.bloqueada || c.bloqueada,
        z,
        inmune,
        particulas: c.tipo === 'particulas' ? c.capa : e.particulas,
      };
      out.set(c.capa, {
        M: mul(C, estado.M),
        MB: mul(C, estado.MB),
        R: estado.R,
        B: estado.B,
        pegada: estado.pegada,
        alfa: estado.alfa,
        visible: estado.visible,
        bloqueada: estado.bloqueada,
        particulas: e.particulas,
      });
      if (c.tipo !== 'dibujo') bajar(c.capa, estado, prof + 1);
    }
  };
  bajar(0, { M: ID, MB: ID, R: ID, B: 0, pegada: false, alfa: 1, visible: true, bloqueada: false, z: 0, inmune: false, particulas: 0 }, 0);
  return out;
}

// ---- Partículas ----
function azar(semilla: number): () => number {
  let a = semilla >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Particula = { modelo: number; x: number; y: number; rot: number };

/** Las partículas vivas en ese cuadro, en las coordenadas de la capa de partículas (relativas al origen). */
export function particulasEn(p: Particulas, cuadro: number, cps: number, modelos: number, emite?: (cuadro: number) => boolean): Particula[] {
  const out: Particula[] = [];
  if (modelos <= 0) return out;
  const eternas = p.vida <= 0;
  const L = eternas ? 1e9 : Math.max(1, p.vida);
  const r0 = azar(p.semilla * 7919 + 17);
  for (let i = 0; i < p.n; i++) {
    const b = eternas ? 0 : p.azarInicio ? r0() * L : (i * L) / p.n;
    const k = eternas ? 0 : Math.floor((cuadro - b) / L);
    if (!p.todas && cuadro < b) continue;
    const nace = b + k * L;
    if (emite && !emite(Math.max(0, nace))) continue;
    const edad = cuadro - nace;
    const r = azar(p.semilla * 104729 + i * 1301 + (k + 1000) * 7);
    const px = (r() - 0.5) * p.fuente[0];
    const py = (r() - 0.5) * p.fuente[1];
    const ang = ((p.dir + (r() - 0.5) * p.abertura) * Math.PI) / 180;
    const v = p.vel * (1 + p.velVar * (r() * 2 - 1));
    const modelo = Math.min(modelos - 1, Math.floor(r() * modelos));
    const s = edad / Math.max(1, cps);
    const ga = (p.acelDir * Math.PI) / 180;
    const gx = p.acel * Math.cos(ga);
    const gy = p.acel * Math.sin(ga);
    const f = p.amort > 0 ? (1 - Math.exp(-p.amort * s)) / p.amort : s;
    const vx0 = v * Math.cos(ang);
    const vy0 = v * Math.sin(ang);
    const x = px + vx0 * f + 0.5 * gx * s * s;
    const y = py + vy0 * f + 0.5 * gy * s * s;
    let rot = 0;
    if (p.orientar) {
      const amo = p.amort > 0 ? Math.exp(-p.amort * s) : 1;
      rot = (Math.atan2(vy0 * amo + gy * s, vx0 * amo + gx * s) * 180) / Math.PI - p.dir;
    }
    out.push({ modelo, x, y, rot });
  }
  return out;
}

/** La matriz de una partícula para su modelo: en la capa de partículas, corrida a su lugar y girada. */
export function matrizParticula(MP: Mat, origen: [number, number], q: Particula): Mat {
  const K = mul(tras(origen[0] + q.x, origen[1] + q.y), mul(giro(q.rot), tras(-origen[0], -origen[1])));
  return mul(MP, mul(K, inv(MP)));
}

// ---- Máscaras: un <mask> por grupo (lo que dibujan sus capas 'es', en blanco) ----
export const idMascara = (grupo: number) => `pa_m_${grupo}`;
export const ID_BLANCO = 'pa_blanco';
export function filtroBlanco(): ReactNode {
  return (
    <filter key={ID_BLANCO} id={ID_BLANCO} colorInterpolationFilters="sRGB">
      <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0" />
    </filter>
  );
}

// ---- Efectos: un <filter> de SVG por capa ----
export const idFiltro = (capa: number, sufijo = '') => `pa_f_${capa}${sufijo}`;

export function hayFiltro(e: Efectos | undefined): boolean {
  return !!e && (!!e.desenfoque || !!e.sombra || !!e.sombreado || !!e.contorno);
}

export function filtroCapa(id: string, e: Efectos): ReactNode {
  const capasAbajo: string[] = [];
  const capasArriba: string[] = [];
  const partes: ReactNode[] = [];
  let fuente = 'SourceGraphic';
  if (e.desenfoque) {
    partes.push(<feGaussianBlur key="d" in="SourceGraphic" stdDeviation={e.desenfoque / 2} result="borroso" />);
    fuente = 'borroso';
  }
  if (e.contorno) {
    partes.push(
      <feMorphology key="c1" in="SourceAlpha" operator="dilate" radius={e.contorno.ancho} result="gordo" />,
      <feFlood key="c2" floodColor={e.contorno.color} result="colorC" />,
      <feComposite key="c3" in="colorC" in2="gordo" operator="in" result="contorno" />,
    );
    capasAbajo.push('contorno');
  }
  if (e.sombra) {
    const s = e.sombra;
    partes.push(
      <feGaussianBlur key="s1" in="SourceAlpha" stdDeviation={s.blur / 2} result="sb" />,
      <feOffset key="s2" in="sb" dx={s.dx} dy={s.dy} result="so" />,
      <feFlood key="s3" floodColor={s.color} floodOpacity={s.alfa} result="sc" />,
      <feComposite key="s4" in="sc" in2="so" operator="in" result="sombra" />,
    );
    capasAbajo.unshift('sombra');
  }
  if (e.sombreado) {
    // Sombreado (adentro): lo de la forma que NO tapa una copia corrida de ella misma.
    const s = e.sombreado;
    partes.push(
      <feOffset key="h1" in="SourceAlpha" dx={-s.dx} dy={-s.dy} result="ho" />,
      <feGaussianBlur key="h2" in="ho" stdDeviation={s.blur / 2} result="hb" />,
      <feComposite key="h3" in="SourceAlpha" in2="hb" operator="out" result="hborde" />,
      <feFlood key="h4" floodColor={s.color} floodOpacity={s.alfa} result="hc" />,
      <feComposite key="h5" in="hc" in2="hborde" operator="in" result="hcol" />,
      <feComposite key="h6" in="hcol" in2="SourceAlpha" operator="in" result="sombreado" />,
    );
    capasArriba.push('sombreado');
  }
  return (
    <filter key={id} id={id} x="-50%" y="-50%" width="200%" height="200%" filterUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
      {partes}
      <feMerge>
        {capasAbajo.map((n) => (
          <feMergeNode key={n} in={n} />
        ))}
        <feMergeNode in={fuente} />
        {capasArriba.map((n) => (
          <feMergeNode key={n} in={n} />
        ))}
      </feMerge>
    </filter>
  );
}
