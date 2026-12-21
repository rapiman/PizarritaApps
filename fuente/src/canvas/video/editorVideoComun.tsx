import { tr } from '../../traducir';
import { limpiarMezcla, pistaDe } from '../audio/mezcla';
import type { ConfigMezcla } from '../audio/mezcla';
import {
  esImagen
} from './montajeVideo';
import type { Clip, Fundido, Lado, Pista, Proyecto, TipoEfecto, TipoTransicion, ModeloClip, AnimacionClip } from './montajeVideo';
import { leerDisposicion } from '../comun/disposicion';
import type { Cambios } from './montajeVivo';
import type { Vistas } from './barraHerramientasVideo';
// LO COMÚN DE PIZARRITA EDIT PRO (video): constantes, tipos y funciones sin estado del editor
// (salieron de EditorVideo.tsx el 2026-10-05).
import { SIN_SONIDO_PREVIO } from '../audio/sonidoPrevia';
import { mmssDec } from '../comun/tiempo';
import { herramientas } from '../comun/herramientas';

export interface FuenteVideo {
  f: string;
  nombre: string;
  // Un texto pegado entra como título; una imagen, como un clip quieto.
  tipo: 'video' | 'audio' | 'imagen' | 'texto';
  dura: number;
  // Un modelo 3D (va como una imagen): su cámara y su animación.
  modelo?: ModeloClip;
  // Una animación de PizarrAnimator (va como una imagen que se mueve, viva).
  animacion?: AnimacionClip;
  texto?: string;
  // La idea (2026-09-30): el clip la recuerda, para «Editar este sonido en Pizarrita Edit Pro».
  idea?: number;
}

export const ALTO_REGLA = 20;

export const ALTO_VIDEO = 58;

export const ALTO_AUDIO = 42;

export const ALTO_AUDIO_MP = 84;

export const ALTO_SUB = 26;

export const BORDE = 6;

// px del borde de un clip que recortan
export const ZOOM_MAX = 400;

export const NOMBRE_EFECTO: Record<TipoEfecto, [string, string]> = {
  byn: ['ev_ef_byn', 'Blanco y negro'],
  sepia: ['ev_ef_sepia', 'Sepia'],
  negativo: ['ev_ef_negativo', 'Negativo'],
  brillo: ['ev_ef_brillo', 'Brillo'],
  contraste: ['ev_ef_contraste', 'Contraste'],
  saturacion: ['ev_ef_saturacion', 'Saturación'],
  desenfoque: ['ev_ef_desenfoque', 'Desenfoque'],
  pixelar: ['ev_ef_pixelar', 'Pixelar'],
  vineta: ['ev_ef_vineta', 'Viñeta'],
  grano: ['ev_ef_grano', 'Grano'],
  espejo: ['ev_ef_espejo', 'Espejo'],
  vhs: ['ev_ef_vhs', 'VHS'],
  eco: ['ev_ef_eco', 'Eco'],
  reverb: ['ev_ef_reverb', 'Reverberación'],
  telefono: ['ev_ef_telefono', 'Teléfono'],
  graves: ['ev_ef_graves', 'Solo graves'],
  agudos: ['ev_ef_agudos', 'Solo agudos'],
  robot: ['ev_ef_robot', 'Robot'],
  antiguo: ['ev_ef_antiguo', 'Antiguo'],
  procesado: ['ev_ef_procesado', 'Procesado cruzado'],
  fuerte: ['ev_ef_fuerte', 'Más fuerte'],
  bordes: ['ev_ef_bordes', 'Bordes (dibujo)'],
  estela: ['ev_ef_estela', 'Estela'],
  ecocuadros: ['ev_ef_ecocuadros', 'Eco de cuadros'],
  kenburns: ['ev_ef_kenburns', 'Acercamiento lento'],
  croma: ['ev_ef_croma', 'Clave de color (fondo verde)'],
  estabilizar: ['ev_ef_estabilizar', 'Estabilizar'],
  coro: ['ev_ef_coro', 'Coro'],
  flanger: ['ev_ef_flanger', 'Flanger'],
  tremolo: ['ev_ef_tremolo', 'Trémolo'],
  vibrato: ['ev_ef_vibrato', 'Vibrato'],
  distorsion: ['ev_ef_distorsion', 'Distorsión'],
  ochobits: ['ev_ef_ochobits', 'Sonido de 8 bits'],
  tonoarriba: ['ev_ef_tonoarriba', 'Tono más agudo'],
  tonoabajo: ['ev_ef_tonoabajo', 'Tono más grave'],
  ruido: ['ev_ef_ruido', 'Quitar ruido'],
  normalizar: ['ev_ef_normalizar', 'Normalizar el volumen'],
  compresor: ['ev_ef_compresor', 'Compresor'],
  cga: ['ev_ef_cga', 'Colores CGA (4)'],
  ega: ['ev_ef_ega', 'Colores EGA (16)'],
  colores256: ['ev_ef_256', '256 colores'],
  macbyn: ['ev_ef_macbyn', 'Blanco y negro del Mac'],
};

export const nombreEfecto = (t: TipoEfecto) => tr(NOMBRE_EFECTO[t][0], NOMBRE_EFECTO[t][1]);

export const NOMBRE_TRANSICION: Record<TipoTransicion, [string, string]> = {
  fundido: ['ev_tr_fundido', 'Fundido'],
  negro: ['ev_tr_negro', 'Fundido a negro'],
  blanco: ['ev_tr_blanco', 'Fundido a blanco'],
  grises: ['ev_tr_grises', 'Fundido a grises'],
  disolver: ['ev_tr_disolver', 'Disolver'],
  cuadritos: ['ev_tr_cuadritos', 'Cuadritos'],
  pixelar: ['ev_tr_pixelar', 'Pixelar'],
  desenfoque: ['ev_tr_desenfoque', 'Desenfoque'],
  cortina: ['ev_tr_cortina', 'Cortina'],
  deslizar: ['ev_tr_deslizar', 'Deslizar'],
  cubrir: ['ev_tr_cubrir', 'Cubrir'],
  revelar: ['ev_tr_revelar', 'Revelar'],
  persiana: ['ev_tr_persiana', 'Persiana'],
  iris: ['ev_tr_iris', 'Iris'],
  reloj: ['ev_tr_reloj', 'Reloj'],
  diagonal: ['ev_tr_diagonal', 'Diagonal'],
  apretar: ['ev_tr_apretar', 'Apretar'],
  acercar: ['ev_tr_acercar', 'Acercar'],
  rebanadas: ['ev_tr_rebanadas', 'Rebanadas'],
  viento: ['ev_tr_viento', 'Viento'],
  parpadeo: ['ev_tr_parpadeo', 'Parpadeo'],
};

export const nombreTransicion = (t: TipoTransicion) => tr(NOMBRE_TRANSICION[t][0], NOMBRE_TRANSICION[t][1]);

export const LADOS: [Lado, string, string][] = [
  ['izq', 'ev_lado_izq', 'Desde la izquierda'],
  ['der', 'ev_lado_der', 'Desde la derecha'],
  ['arriba', 'ev_lado_arriba', 'Desde arriba'],
  ['abajo', 'ev_lado_abajo', 'Desde abajo'],
];

// Los que se ven en la vista previa; el resto solo en el resultado.
// (El sonido se simula con Web Audio: ver `sonidoPrevia.ts`; solo el tono y quitar ruido/normalizar no.)
export const SIN_PREVIA: TipoEfecto[] = ['estela', 'ecocuadros', 'estabilizar', ...SIN_SONIDO_PREVIO];

// Dónde se ve un video en el cuadro (imagen dentro de imagen).
export const CAJAS: { clave: string; texto: [string, string]; caja?: Clip['caja'] }[] = [
  { clave: 'completo', texto: ['ev_caja_completo', 'Todo el cuadro'] },
  { clave: 'sd', texto: ['ev_caja_sd', 'Esquina de arriba a la derecha'], caja: { x: 0.64, y: 0.04, w: 0.32, h: 0.32 } },
  { clave: 'si', texto: ['ev_caja_si', 'Esquina de arriba a la izquierda'], caja: { x: 0.04, y: 0.04, w: 0.32, h: 0.32 } },
  { clave: 'id', texto: ['ev_caja_id', 'Esquina de abajo a la derecha'], caja: { x: 0.64, y: 0.64, w: 0.32, h: 0.32 } },
  { clave: 'ii', texto: ['ev_caja_ii', 'Esquina de abajo a la izquierda'], caja: { x: 0.04, y: 0.64, w: 0.32, h: 0.32 } },
  { clave: 'izq', texto: ['ev_caja_izq', 'Mitad izquierda'], caja: { x: 0, y: 0, w: 0.5, h: 1 } },
  { clave: 'der', texto: ['ev_caja_der', 'Mitad derecha'], caja: { x: 0.5, y: 0, w: 0.5, h: 1 } },
  { clave: 'centro', texto: ['ev_caja_centro', 'Al centro, chico'], caja: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 } },
];

export const cajaClave = (c: Clip): string => {
  if (!c.caja) return 'completo';
  const k = CAJAS.find((x) => x.caja && Math.abs(x.caja.x - c.caja!.x) < 0.001 && Math.abs(x.caja.y - c.caja!.y) < 0.001 && Math.abs(x.caja.w - c.caja!.w) < 0.001);
  return k ? k.clave : 'otra';
};

// LA MEDIDA DE UN VIDEO (ancho, alto y cuadros por segundo del archivo), la misma que usa el armado.
export type Medida = { w: number; h: number; fps: number };

export const medidasPedidas = new Map<string, Promise<Medida | null>>();

// LA MEDIDA Y LA TIRA DE UN VIDEO son del contenedor (2026-12-10, docs/anfitrion.md, «Qué es del
// programa y qué del contenedor»): comun/herramientas.ts. Pizarrita las pide a su servidor; la página
// suelta las arma en el navegador. Acá solo se recuerdan.
export function pedirMedida(f: string): Promise<Medida | null> {
  let pr = medidasPedidas.get(f);
  if (!pr) {
    const medir = herramientas().medios?.medida;
    pr = medir ? medir(f).catch(() => null) : Promise.resolve(null);
    medidasPedidas.set(f, pr);
  }
  return pr;
}

// Las formas para elegir (JP: «hay lista de forma pero la que trae el primer clip debería mandar al
// principio, o uno puede ingresar cualquier cosa»).
export const FORMAS: { clave: string; texto: string; w: number; h: number }[] = [
  { clave: '16:9', texto: '16:9', w: 1920, h: 1080 },
  { clave: '9:16', texto: '9:16 (vertical)', w: 1080, h: 1920 },
  { clave: '1:1', texto: '1:1 (cuadrado)', w: 1080, h: 1080 },
  { clave: '4:5', texto: '4:5', w: 1080, h: 1350 },
  { clave: '4:3', texto: '4:3', w: 1440, h: 1080 },
  { clave: '21:9', texto: '21:9 (cine)', w: 2520, h: 1080 },
];

export const par = (v: number) => Math.max(16, Math.min(3840, Math.round(v / 2) * 2));

export interface Cuadros {
  cada: number;
  n: number;
  ancho: number;
  alto: number;
  columnas: number;
  img: HTMLImageElement;
}

export const cuadrosPedidos = new Map<string, Promise<Cuadros | null>>();

export function pedirCuadros(f: string): Promise<Cuadros | null> {
  let pr = cuadrosPedidos.get(f);
  if (!pr) {
    const tira = herramientas().medios?.tira;
    pr = tira ? tira(f).catch(() => null) : Promise.resolve(null);
    cuadrosPedidos.set(f, pr);
  }
  return pr;
}

// Un Blob como base64 (sin el «data:…,»).
export function aBase64(b: Blob): Promise<string> {
  return new Promise((r) => {
    const lector = new FileReader();
    lector.onload = () => r(String(lector.result || '').replace(/^data:[^,]*,/, ''));
    lector.readAsDataURL(b);
  });
}

// JSON con las llaves ordenadas (la base las devuelve ordenadas: así se reconoce lo mismo).
export function estable(x: unknown): string {
  return JSON.stringify(x, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v,
  );
}

// El reloj con milésimas, como el de Cool Edit.
export function fmtMilis(t: number): string {
  return mmssDec(t, 3);
}

export const PASOS = [0.04, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];

export const pasoRegla = (pps: number) => PASOS.find((p) => p * pps >= 64) ?? 600;

export type Arrastre =
  | { tipo: 'elegir'; desde: number }
  | { tipo: 'mover'; id: string; tipoPista: 'video' | 'audio'; dx: number; x0: number; y0: number; movio: boolean }
  | { tipo: 'borde'; id: string; pista: string; lado: 'a' | 'b' }
  // Los de las herramientas (2026-09-28): se calculan siempre desde `base` (lo de antes del gesto).
  | { tipo: 'cadena'; id: string; pista: string; lado: 'a' | 'b'; base: Proyecto }
  | { tipo: 'rodar'; izq: string; der: string; pista: string; base: Proyecto }
  | { tipo: 'slip'; id: string; pista: string; t0: number; base: Proyecto }
  | { tipo: 'slide'; id: string; pista: string; t0: number; base: Proyecto }
  | { tipo: 'mano'; x0: number; s0: number }
  // En el clip mismo, como Final Cut: los tiradores del desvanecido, la línea de volumen (entera o
  // un punto) y la barra de velocidad.
  | { tipo: 'fundido'; id: string; pista: string; lado: 'entra' | 'sale'; base: Proyecto }
  | { tipo: 'volumen'; id: string; pista: string; g0: number; base: Proyecto }
  | { tipo: 'punto'; id: string; pista: string; k: number; base: Proyecto }
  | { tipo: 'auto'; pista: string; param: string; k: number; base: Proyecto } // `param`: la clave de la curva (autoCurvas.ts)
  | { tipo: 'retime'; id: string; pista: string; base: Proyecto }
  // La animación en la línea (2026-09-28): un punto (tiempo y valor) o la línea entera.
  | { tipo: 'animPunto'; id: string; pista: string; k: number; base: Proyecto }
  | { tipo: 'animLinea'; id: string; pista: string; y0: number; base: Proyecto }
  | null;

// LO QUE SE ANIMA EN LA LÍNEA (2026-09-28; JP: «todo animable, como Final Cut»): el valor elegido del
// movimiento del clip se ve como una línea con sus puntos sobre el clip elegido, igual que el volumen.
export type ParamAnim = 'o' | 's' | 'r' | 'x' | 'y';

export const RANGO_ANIM: Record<ParamAnim, [number, number]> = { o: [0, 1], s: [0, 3], r: [-180, 180], x: [-1, 1], y: [-1, 1] };

export const NOMBRE_ANIM: Record<ParamAnim, [string, string]> = {
  o: ['ev_anim_o', 'Opacidad'],
  s: ['ev_anim_s', 'Tamaño'],
  r: ['ev_anim_r', 'Giro'],
  x: ['ev_anim_x', 'Posición horizontal'],
  y: ['ev_anim_y', 'Posición vertical'],
};

// Arriba el máximo, abajo el mínimo; se deja libre la franja de los tiradores de arriba.
export const yDeAnim = (k: ParamAnim, v: number, h: number) => {
  const [a, b] = RANGO_ANIM[k];
  return 12 + (h - 16) * (1 - (Math.max(a, Math.min(b, v)) - a) / (b - a));
};

export const animDeY = (k: ParamAnim, y: number, h: number) => {
  const [a, b] = RANGO_ANIM[k];
  const v = a + (b - a) * (1 - (y - 12) / Math.max(1, h - 16));
  return Math.round(Math.max(a, Math.min(b, v)) * (k === 'r' ? 10 : 1000)) / (k === 'r' ? 10 : 1000);
};

// Dónde va la onda (y la línea de volumen) en un clip de una pista de alto `h`.
export const geomOnda = (tipo: 'video' | 'audio', h: number) => (tipo === 'video' ? { oy: h - 16, oh: 14 } : { oy: 3, oh: h - 6 });

// La línea de volumen: arriba 200 %, al medio 100 %, abajo nada.
export const yDeGanancia = (g: number, oy: number, oh: number) => oy + oh * (1 - Math.max(0, Math.min(2, g)) / 2);

export const gananciaDeY = (y: number, oy: number, oh: number) => Math.max(0, Math.min(2, 2 * (1 - (y - oy) / oh)));

// ¿Suena este clip? (los títulos, las imágenes, los cuadros congelados y los videos sin sonido, no)
export const conSonido = (tipo: 'video' | 'audio', c: Clip) => !c.texto && !esImagen(c.f) && !c.quieto && !c.dibujo && (tipo === 'audio' || !c.mudo);

// El instante de la línea donde el clip muestra el segundo `tf` de su archivo.
export const lineaDeFuente = (c: Clip, tf: number) => c.en + (c.r ? c.b - tf : tf - c.a) / (c.vel && c.vel > 0 ? c.vel : 1);

// Lo que se ve o no se ve (de cada persona, en este navegador).
export const VISTAS_INICIO: Vistas = { browser: true, visor: true, lado: true, miniaturas: true, onda: true, iman: true, skimming: false };

// LOS TAMAÑOS (2026-09-28; JP: «que las barras se puedan correr para ser más anchas o largas»): el
// ancho del Browser, del panel lateral y de las cabeceras, el alto del visor y el de cada pista. Se
// cambian arrastrando los divisores y quedan en este navegador.
// `Tamanos`, `TAMANOS_INICIO`, `OPCIONES`, `leerOpcion`, `guardarOpcion` y `leerTamanos` viven en
// opcionesEditor.ts (los lee el reproductor sin bajar el editor); acá se re-exportan.
export { TAMANOS_INICIO, OPCIONES, leerOpcion, guardarOpcion, leerTamanos } from './opcionesEditor';
export type { Tamanos } from './opcionesEditor';

// EL MIXER DEL MULTIPISTA SIN PLUGINS (2026-09-30, JP: «si no tienen wam, como siempre»): el
// servidor arma la mezcla con el volumen, el paneo y el mudo de cada pista, así que lo del mixer
// (canal y master) se pasa a las pistas: el volumen se multiplica, el paneo se suma (acotado) y un
// canal mudo —o sin solo, cuando otro lo tiene— calla sus pistas.
export function tieneWam(pr: Proyecto): boolean {
  const m = pr.mixer;
  if (!m) return false;
  const usados = new Set(pr.pistas.map((p) => p.bus).filter((n): n is number => !!n));
  const conPlugin = (x: { efectos: ({ apagado?: boolean } | null)[] }) => x.efectos.some((r) => r && !r.apagado);
  return conPlugin(m.master) || [...usados].some((n) => conPlugin(pistaDe(m, n)));
}

export function aplanarMixer(pr: Proyecto): Proyecto {
  if (!pr.mixer && !pr.pistas.some((p) => p.bus)) return pr;
  const m: ConfigMezcla = limpiarMezcla(pr.mixer);
  const haySolo = Object.values(m.pistas).some((x) => x.solo);
  const pistas = pr.pistas.map((p) => {
    const { bus, ...resto } = p;
    const canal = bus ? pistaDe(m, bus) : null;
    const callada = m.master.mudo || !!canal?.mudo || (haySolo && !canal?.solo);
    const vol = (p.vol ?? 1) * (canal ? canal.volumen / 100 : 1) * (m.master.volumen / 100);
    const pan = Math.max(-1, Math.min(1, (p.pan ?? 0) + (canal ? canal.pan / 100 : 0) + m.master.pan / 100));
    const q: Pista = { ...resto };
    if (Math.abs(vol - 1) > 0.001) q.vol = Math.round(vol * 1000) / 1000;
    else delete q.vol;
    if (Math.abs(pan) > 0.001) q.pan = Math.round(pan * 1000) / 1000;
    else delete q.pan;
    if (callada && p.tipo === 'audio') q.mute = 1;
    return q;
  });
  const { mixer: _m, ...sin } = pr;
  return { ...sin, pistas };
}

// Un color de CSS como lo entiende el canvas (los de los temas web vienen con color-mix()).
export const coloresResueltos = new Map<string, string>();

export function colorResuelto(v: string): string {
  if (!v || !/mix\(|var\(/.test(v)) return v;
  const hecho = coloresResueltos.get(v);
  if (hecho) return hecho;
  const el = document.createElement('span');
  el.style.color = v;
  el.style.display = 'none';
  document.body.appendChild(el);
  let r = getComputedStyle(el).color;
  el.remove();
  // color-mix() sale como «color(srgb r g b / a)» (0…1): el canvas se lleva mejor con rgba().
  const m = /^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+))?\)$/.exec(r);
  if (m) r = `rgba(${Math.round(Number(m[1]) * 255)}, ${Math.round(Number(m[2]) * 255)}, ${Math.round(Number(m[3]) * 255)}, ${m[4] ?? 1})`;
  coloresResueltos.set(v, r);
  return r;
}

// Las opciones de sí o no de Edit Pro, con sus nombres de antes (preferencias.ts las muda).

// Un divisor: arrastrarlo cambia un tamaño (`cambiar` recibe cuánto se movió desde que se agarró).
export function Divisor({ vertical, clase, alAgarrar, alMover, alSoltar }: { vertical: boolean; clase?: string; alAgarrar: () => void; alMover: (d: number) => void; alSoltar: () => void }) {
  return (
    <div
      className={`ev_divisor ${vertical ? 'ev_divisor_v' : 'ev_divisor_h'}${clase ? ' ' + clase : ''}`}
      role="separator"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        alAgarrar();
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        el.classList.add('agarrado');
        const x0 = e.clientX;
        const y0 = e.clientY;
        const mover = (ev: PointerEvent) => alMover(vertical ? ev.clientX - x0 : ev.clientY - y0);
        const soltar = () => {
          el.classList.remove('agarrado');
          el.removeEventListener('pointermove', mover);
          el.removeEventListener('pointerup', soltar);
          el.removeEventListener('pointercancel', soltar);
          alSoltar();
        };
        el.addEventListener('pointermove', mover);
        el.addEventListener('pointerup', soltar);
        el.addEventListener('pointercancel', soltar);
      }}
    />
  );
}

export function leerVistas(idea = 0): Vistas {
  const v = { ...VISTAS_INICIO, browser: typeof window === 'undefined' || window.innerWidth > 700 };
  try {
    const g = leerDisposicion<Partial<Vistas>>(idea, 'editpro.vistas', {}, ['editpro', 'vistas']);
    for (const k of Object.keys(VISTAS_INICIO) as (keyof Vistas)[]) if (typeof g[k] === 'boolean') v[k] = g[k] as boolean;
  } catch {
    /* sin guardar */
  }
  return v;
}

export type Dialogo =
  | { tipo: 'latencia'; ms: string; midiendo?: boolean; nota?: string }
  | { tipo: 'marca'; t: number; texto: string }
  | { tipo: 'velocidad'; v: string }
  | { tipo: 'volumen'; v: string }
  | { tipo: 'fundido'; lado: 'entra' | 'sale'; d: string; color: NonNullable<Fundido['color']> }
  | { tipo: 'render' }
  | { tipo: 'transicion'; t: TipoTransicion; d: string; lado: Lado }
  | { tipo: 'titulo'; s: string; d: string }
  | { tipo: 'congelar'; d: string }
  | { tipo: 'curva' }
  | { tipo: 'eq'; pista: string }
  | { tipo: 'encuadre' }
  | { tipo: 'dibujo'; editar?: string; fondo: string | null }
  | { tipo: 'pintar'; fps: string }
  | null;

// Deshacer y rehacer, por idea: sobreviven a que el editor se vuelva a armar. Cada paso son sus
// cambios de ida y de vuelta (montajeVivo.ts): deshacer toca solo lo propio, no lo de los demás.
export type Paso = { ida: Cambios; vuelta: Cambios };

export const antes = new Map<number, Paso[]>();

export const despues = new Map<number, Paso[]>();

export type Rango = { a: number; b: number };

// El portapapeles es de la página: lo de cada pista, por su posición entre las de su tipo.
export const portapapeles: { valor: { largo: number; video: Clip[][]; audio: Clip[][] } | null } = { valor: null };

// Las imágenes puestas en las pistas (para dibujarlas en la línea); al cargar, se vuelve a pintar.
export const imagenes = new Map<string, HTMLImageElement>();

export const alCargarImagen: { fn: (() => void) | null } = { fn: null };

export function imagenDe(f: string): HTMLImageElement {
  let im = imagenes.get(f);
  if (!im) {
    im = new Image();
    im.onload = () => alCargarImagen.fn?.();
    im.src = f;
    imagenes.set(f, im);
  }
  return im;
}
