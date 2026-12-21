import type { IdeaData } from '../idea/types';
import { leerConfig } from '../idea/types';
import { leerInstrumento } from './Instrumento';
import {
  type Nota,
  golpeEn,
  type ConfigRitmo,
  type FilaRitmo,
  type Golpe, PASOS_MAX_ROLLO, limpiarNotas, expandirEfectos, type Disparo, DESFASE_MAX_PCT, sostiene } from './ritmoAudio';
// LOS DATOS DE LA CAJA DE RITMOS: lo que guarda cada fila y cómo se lee, sin React
// (salieron de CajaRitmos.tsx el 2026-10-05).
import { PISTAS_MAX } from '../audio/mezcla';
import { cambiarDeIdea } from '../comun/pagina';

// Lo que cada fila guarda en su puesta. `largo` es el último paso de esa fila (como
// en la 909 por pista); ausente = el largo de la caja.
export interface ConfigFila {
  patron?: string;
  largo?: number;
  rotulo?: string;
  volumen?: number;
  pan?: number; // -100 izquierda .. 0 centro .. 100 derecha
  silenciada?: boolean;
  solo?: boolean;
  disparo?: Disparo;
  cola?: number;
  poli?: boolean;
  grupo?: number;
  pista?: number; // la pista del mixer (1..32); sin número va directo al master
  notas?: unknown; // el piano roll (ver `Nota` en ritmoAudio.ts); null = volver a pasos
  // Un sonido: estirado (en tiempos; 0 = su largo), si mantiene el tono, tono (semitonos) y
  // fino (cents) — 2026-09-25.
  estirar?: number;
  mantener?: boolean;
  alReves?: boolean;
  tono?: number;
  fino?: number;
  // Los pasos y notas de los patrones 2, 3…, por id (el 1 va en los campos de arriba).
  pp?: Record<string, { patron?: string; notas?: unknown; largo?: number; pitch?: unknown; pr?: Record<string, number> }>;
  // La curva de pitch del piano roll (del patrón 1; las demás en `pp`) y su rango en semitonos.
  pitch?: unknown;
  rangoPitch?: number;
  // Cuánto se corren sus golpes, en % del paso; negativo = antes del paso (2026-10-06). (Hubo
  // unas horas un `desfase` en ms: no se lee.)
  desfasePct?: number;
  // LA SOLTURA DE LA FILA (2026-10-07): ms al azar en cada golpe, y % al azar de su volumen.
  soltura?: number;
  solturaVol?: number;
  solturaPan?: number;
  // CON EL AZAR (2026-10-06): la probabilidad de que la fila suene en cada tramo (0–100; sin
  // número, 100) y la de cada golpe, por paso (`pr`, del patrón 1; los demás en `pp`).
  prob?: number;
  pr?: Record<string, number>;
  // CUÁNDO SE SORTEA ESTA FILA (JP, 2026-10-07: «una sola configuración»): por vuelta (sin decir
  // nada), por patrón o por tiempo. (`sorteoUnidad`/`sorteoCada` fueron un rato el sorteo propio de
  // la fila: un `sorteoUnidad: 'tiempo'` viejo se lee como «por tiempo».)
  sorteo?: 'vuelta' | 'patron' | 'tiempo';
  sorteoUnidad?: string;
  golpesAzar?: [number, number];
}

// UNA FILA PRESTADA (traída con el browser, de una idea sobre la que no se manda): su ritmo es
// de esta caja, su sonido no. La marca que vale está en `bolsas_ideas.prestada`; esta es para
// mostrarlo.
export function esPrestada(h: IdeaData): boolean {
  return leerConfig(h.configcopia).prestada === true;
}
// PARA EDITAR SU SONIDO O SU VIDEO (2026-11-03): una prestada no se edita desde la caja, salvo que su
// autor sea anónimo; esa la edita quien manda en la caja (sp_puede_editar lo confirma).
export function prestadaAjena(h: IdeaData): boolean {
  return esPrestada(h) && !!Number(h.autor_idea);
}

// EDITAR EL SONIDO DE UNA FILA EN PIZARRITA EDIT PRO (2026-10-06, JP: «en caja de ritmo poder saltar
// a edit el audio»). Se entra a la idea del sonido desde la caja (el camino queda caja → sonido) y al
// llegar se abre Edit Pro (`pz_editar_al_entrar`, como desde el Director Cut); al cerrar Edit Pro se
// vuelve sola a la caja (`pz_editar_volver`, ProgramaAudio.tsx). Una prestada no: su sonido lo
// cambia solo quien manda sobre ella.
// UNA FILA DE VIDEO (2026-11-03, JP: «que desde la caja de ritmo se puedan editar los videos»): su
// sonido en Edit Pro como si fuera un audio (el video se arma al terminar; ProgramaVideo.tsx), o la
// imagen en Director Cut. Si el video tiene un montaje de Director Cut a medio hacer, gana Director Cut.
export function sonidoEditable(h: IdeaData): boolean {
  return ((h.tipo || '') === 'audio' && !!h.texto) || videoEditable(h);
}
export function videoEditable(h: IdeaData): boolean {
  return (h.tipo || '') === 'video' && !!h.texto && h.estado === 'listo';
}
export function videoConMontaje(h: IdeaData): boolean {
  return !!(leerConfig(h.config) as { video?: unknown }).video;
}
export function editarSonidoDeFila(h: IdeaData): void {
  if ((h.tipo || '') === 'video') {
    editarVideoDeFila(h, 'sonido');
    return;
  }
  if (!sonidoEditable(h) || prestadaAjena(h)) return;
  try {
    sessionStorage.setItem('pz_editar_al_entrar', String(h.idea));
    sessionStorage.setItem('pz_editar_volver', `${h.idea}:${h.superior}`);
  } catch {
    /* sin sessionStorage: se entra igual, sin abrir Edit Pro solo */
  }
  cambiarDeIdea(Number(h.idea));
}
export function editarVideoDeFila(h: IdeaData, como: 'sonido' | 'director'): void {
  if (!videoEditable(h) || prestadaAjena(h)) return;
  try {
    sessionStorage.setItem('pz_editar_al_entrar', String(h.idea));
    sessionStorage.setItem('pz_editar_volver', `${h.idea}:${h.superior}`);
    sessionStorage.setItem('pz_editar_como', como);
  } catch {
    /* sin sessionStorage: se entra igual, sin abrir el editor solo */
  }
  cambiarDeIdea(Number(h.idea));
}

// LO QUE UNA FILA TOCA EN UN PATRÓN: el 1 en los campos de siempre, los demás en `pp`.
export function datosPatron(c: ConfigFila, pid: number): { patron: string; notas: unknown; largo: unknown; pitch: unknown; pr: Record<string, number> | undefined } {
  if (!pid || pid === 1) return { patron: c.patron || '', notas: c.notas, largo: c.largo, pitch: c.pitch, pr: c.pr };
  const d = (c.pp && c.pp[String(pid)]) || {};
  return { patron: d.patron || '', notas: d.notas, largo: d.largo, pitch: d.pitch, pr: d.pr };
}

// LAS PROBABILIDADES DE LOS GOLPES guardadas: paso → % (solo las de menos de 100).
export function limpiarProbPasos(x: unknown): Record<number, number> | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const out: Record<number, number> = {};
  let hay = false;
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    const p = Math.round(Number(k));
    const n = Math.round(Number(v));
    if (p >= 0 && p < PASOS_MAX_ROLLO && n >= 0 && n < 100) {
      out[p] = n;
      hay = true;
    }
  }
  return hay ? out : undefined;
}
// La probabilidad que sigue al tocar un golpe con el botón derecho: 100 → 75 → 50 → 25 → 100.
export function probSiguiente(p: number | undefined): number {
  const v = p === undefined ? 100 : p;
  return v > 75 ? 75 : v > 50 ? 50 : v > 25 ? 25 : 100;
}

// La curva de pitch guardada: números de −1 a 1 (null si no hay o es toda cero).
export function limpiarPitch(x: unknown): number[] | undefined {
  if (!Array.isArray(x) || x.length === 0) return undefined;
  const out = x.map((v) => Math.max(-1, Math.min(1, Number(v) || 0)));
  return out.some((v) => v !== 0) ? out : undefined;
}

// El cambio de una fila, llevado al patrón que se está editando: `patron`, `notas` y `largo`
// del patrón 2 en adelante van a su `pp` (se reescribe entero, con los otros patrones).
export function patchDePatron(h: IdeaData, pid: number, patch: Record<string, unknown>): Record<string, unknown> {
  if (!pid || pid === 1) return patch;
  const propios = ['patron', 'notas', 'largo', 'pitch', 'pr'].filter((k) => k in patch);
  if (propios.length === 0) return patch;
  const c = leerConfig(h.configcopia) as ConfigFila;
  const pp = { ...(c.pp || {}) };
  const d: Record<string, unknown> = { ...(pp[String(pid)] || {}) };
  const resto: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (propios.includes(k)) {
      if (v === null || v === undefined) delete d[k];
      else d[k] = v;
    } else resto[k] = v;
  }
  pp[String(pid)] = d as { patron?: string; notas?: unknown; largo?: number; pitch?: unknown; pr?: Record<string, number> };
  return { ...resto, pp };
}


// LAS COLUMNAS DE LOS PASOS, CON SUS HUECOS. El hueco entre grupos —uno al empezar cada
// tiempo, o sea cada `subdivision` pasos— es una COLUMNA de la rejilla y no un margen de
// la celda: con margen, la celda se corría sobre la de al lado y se montaban (las celdas
// ya están al límite de ancho en una tarjeta angosta). Así el espacio sale del reparto y
// todas las celdas siguen midiendo lo mismo.
//
// Cada hueco necesita además un elemento que lo ocupe (`cr_hueco`, más abajo): los hijos
// de una rejilla caen en las columnas en orden.
export function columnasDePasos(cfg: ConfigRitmo): string {
  const cols: string[] = [];
  for (let p = 0; p < cfg.pasos; p += 1) {
    if (p > 0 && p % cfg.subdivision === 0) cols.push('var(--cr_hueco)');
    // Largo (más de 32 pasos): cada celda con un mínimo, y la rejilla se desplaza.
    cols.push(cfg.pasos > 32 ? 'minmax(14px, 1fr)' : 'minmax(0, 1fr)');
  }
  return cols.join(' ');
}

// ¿Este paso abre un grupo, y necesita un hueco delante?
export function huecoAntesDe(p: number, cfg: ConfigRitmo): boolean {
  return p > 0 && p % cfg.subdivision === 0;
}

// ¿LA FILA ES DE QUIEN MIRA? (2026-10-08, taller: «cada uno sus cosas»): quien grabó o subió
// el sonido toca su fila (sus pasos y sus opciones) aunque la caja sea de otro. El servidor lo
// deja igual (`sp_bolsas_idea_configcopia`: el autor de la idea guarda su puesta).
export function esMia(h: IdeaData): boolean {
  const q = Number((window as unknown as { quiensoy?: number }).quiensoy);
  return q > 0 && Number(h.autor_idea) === q;
}

// Cuándo se sortea una fila (por vuelta si no dice).
export function sorteoDeFila(c: ConfigFila): 'vuelta' | 'patron' | 'tiempo' {
  if (c.sorteo === 'patron' || c.sorteo === 'tiempo' || c.sorteo === 'vuelta') return c.sorteo;
  return c.sorteoUnidad === 'tiempo' ? 'tiempo' : 'vuelta';
}

// EL NOMBRE QUE SE VE DE UNA FILA (JP, 2026-10-07: «no copió los nombres»): su rótulo; si no
// tiene, el nombre del archivo del sonido; si tampoco, su número.
export function rotuloFila(h: IdeaData, i: number): string {
  const r = String((leerConfig(h.configcopia) as ConfigFila).rotulo || '').trim();
  if (r) return r;
  const n = String((leerConfig(h.config) as { nombre?: unknown }).nombre || '').trim();
  return n || String(i + 1);
}

// LAS FILAS DE VIDEO (2026-10-08, taller de Maula): un video grabado desde la caja es una fila
// más; suena su audio y, en la caja simple, se ve arriba cada vez que su fila suena. Mientras
// el video espera su HLS, `texto` es el archivo grabado; ya listo, `texto` es el master del HLS
// y el original queda al lado (`hls/original.<ext>`, `config.original_ext` lo dice). De ahí sale
// el sonido y lo que se ve.
export function esVideoFila(h: IdeaData): boolean {
  return (h.tipo || '') === 'video' && !!h.texto;
}
export function fuenteSonido(h: IdeaData): string {
  // Un video que se está armando (o rearmando, editado) calla hasta que esté listo (JP, 2026-11-03).
  if ((h.tipo || '') === 'video' && h.estado && h.estado !== 'listo') return '';
  const t = String(h.texto || '');
  if ((h.tipo || '') !== 'video' || !/\/master\.m3u8$/.test(t)) return t;
  const ext = String((leerConfig(h.config) as { original_ext?: unknown }).original_ext || 'mp4').replace(/[^a-z0-9]/gi, '') || 'mp4';
  // (2026-11-08, JP: «cuando me devuelvo de editar debería actualizar») Un video editado vuelve con la
  // MISMA dirección (`hls/original.mp4`): sin una marca de versión, el navegador y el caché de sonidos
  // seguían con el de antes. La marca es cuándo cambió la idea y cuánto dura.
  const v = encodeURIComponent(`${h.guardada || ''}|${h.duracion || ''}`);
  return t.replace(/master\.m3u8$/, 'original.' + ext) + '?v=' + v;
}

export function configFila(h: IdeaData, pasos: number, pid = 1): { c: ConfigFila; largo: number; patron: string } {
  const c = leerConfig(h.configcopia) as ConfigFila;
  const d = datosPatron(c, pid);
  const largo = Number(d.largo) > 0 ? Math.min(Number(d.largo), pasos) : pasos;
  return { c, largo, patron: d.patron };
}

export function filaMotor(h: IdeaData, cfg: ConfigRitmo): FilaRitmo {
  const { c, largo: largoPasos, patron: patronPasos } = configFila(h, cfg.pasos, cfg.patron);
  const dp = datosPatron(c, cfg.patron);
  const esInstrumento = (h.tipo || '') === 'instrumento';
  // CON PIANO ROLL: su largo puede pasar al de la caja (hasta 128) y el patrón que se
  // muestra afuera sale de dónde empiezan sus notas.
  const notas = limpiarNotas(dp.notas);
  const largo = notas ? (Number(dp.largo) > 0 ? Math.min(Math.round(Number(dp.largo)), PASOS_MAX_ROLLO) : cfg.pasos) : largoPasos;
  let patron = patronPasos;
  if (notas) {
    const letras = Array.from({ length: largo }, () => '-');
    for (const x of notas) if (x.i < largo) letras[Math.floor(x.i)] = x.v > 110 ? 'X' : 'x';
    patron = letras.join('');
  }
  return {
    llave: `${h.superior}:${h.idea}`,
    src: esInstrumento ? '' : fuenteSonido(h),
    instrumento: esInstrumento ? leerInstrumento(leerConfig(h.config)) : undefined,
    notas,
    sonar: notas && notas.some((x) => x.e) ? expandirEfectos(notas) : undefined,
    patron,
    largo,
    volumen: Number.isFinite(Number(c.volumen)) && c.volumen !== undefined ? Number(c.volumen) : 100,
    pan: Number.isFinite(Number(c.pan)) && c.pan !== undefined ? Math.min(100, Math.max(-100, Number(c.pan))) : 0,
    silenciada: !!c.silenciada,
    solo: !!c.solo,
    disparo: sostiene(c.disparo) ? 'sostenido' : c.disparo === 'entero' ? 'entero' : 'golpe',
    cola: Number(c.cola) > 0 ? Number(c.cola) : 0,
    poli: !!c.poli,
    grupo: Number(c.grupo) > 0 ? Math.min(4, Number(c.grupo)) : 0,
    pista: Number(c.pista) >= 1 && Number(c.pista) <= PISTAS_MAX ? Math.round(Number(c.pista)) : undefined,
    pitch: notas ? limpiarPitch(dp.pitch) : undefined,
    pitchRango: Number(c.rangoPitch) >= 1 ? Math.min(24, Math.round(Number(c.rangoPitch))) : 2,
    alReves: !!c.alReves,
    estirar: Number(c.estirar) > 0 ? Math.min(64, Number(c.estirar)) : 0,
    mantenerTono: c.mantener !== false,
    tono: Math.max(-24, Math.min(24, Number(c.tono) || 0)) + Math.max(-100, Math.min(100, Number(c.fino) || 0)) / 100,
    desfase: Math.max(-DESFASE_MAX_PCT, Math.min(DESFASE_MAX_PCT, Number(c.desfasePct) || 0)) / 100,
    // Con un decimal: hasta 0,1 % (JP, 2026-10-07).
    prob: c.prob !== undefined && Number(c.prob) >= 0 && Number(c.prob) < 100 ? Math.round(Number(c.prob) * 10) / 10 : undefined,
    probPasos: notas ? undefined : limpiarProbPasos(dp.pr),
    sorteo: sorteoDeFila(c),
    golpesAzar: notas ? undefined : golpesAzarDe(c),
    soltura: Math.max(0, Math.min(30, Number(c.soltura) || 0)),
    solturaVol: Math.max(0, Math.min(100, Number(c.solturaVol) || 0)),
    solturaPan: Math.max(0, Math.min(100, Number(c.solturaPan) || 0)),
  };
}

// GOLPES AL AZAR (JP, 2026-10-07: «que algunas sorteen un golpe al azar»): cuántos golpes, de
// tantos a tantos, caen en pasos al azar de cada tramo en vez del patrón de la fila. Sin rango, no.
export function golpesAzarDe(c: ConfigFila): [number, number] | undefined {
  const g = c.golpesAzar;
  if (!Array.isArray(g)) return undefined;
  const a = Math.max(0, Math.round(Number(g[0]) || 0));
  const b = Math.max(a, Math.round(Number(g[1]) || 0));
  return b > 0 ? [a, b] : undefined;
}

// Los pasos de una fila como notas en la raíz (golpe = un paso, sostenido = la corrida,
// acento = más fuerte): lo que hace abrir el piano roll de una fila que no tiene notas, y
// grabar con el teclado en una fila de pasos.
export function notasDePasos(f: FilaRitmo): Nota[] {
  const notas: Nota[] = [];
  const largo = f.largo;
  for (let p = 0; p < largo; p += 1) {
    const g = golpeEn(f.patron, p);
    if (g === '-') continue;
    let l = 1;
    if (sostiene(f.disparo)) {
      while (p + l < largo && golpeEn(f.patron, p + l) !== '-') l += 1;
    }
    notas.push({ n: 60, i: p, l, v: g === 'X' ? 127 : 100 });
    if (sostiene(f.disparo)) p += l - 1;
  }
  return notas;
}

// A cuánto se puede estirar un sonido, en tiempos (negras).
export const ESTIRADOS: [number, string, string][] = [
  [0, 'ritmo_estirar_no', 'No (su largo)'],
  [0.25, 'ritmo_estirar_cuarto', '¼ de tiempo'],
  [0.5, 'ritmo_estirar_medio', '½ tiempo'],
  [0.75, 'ritmo_estirar_3cuartos', '¾ de tiempo'],
  [1, 'ritmo_estirar_1t', '1 tiempo'],
  [2, 'ritmo_estirar_2t', '2 tiempos'],
  [3, 'ritmo_estirar_3t', '3 tiempos (un compás de 3/4)'],
  [4, 'ritmo_estirar_1c', '1 compás'],
  [8, 'ritmo_estirar_2c', '2 compases'],
  [16, 'ritmo_estirar_4c', '4 compases'],
];

export const SIGUIENTE: Record<Golpe, Golpe> = { '-': 'x', x: 'X', X: '-' };

// COPIAR Y PEGAR FILAS, COMO EN FL (JP, 2026-09-24): un clic en el nombre ELIGE la fila;
// Ctrl+C copia su ritmo —las notas del piano roll si las tiene, si no el patrón de pasos, y
// el largo—; Ctrl+V lo pega en la fila elegida, en esta caja o en otra de la misma página.
// El instrumento o sonido de la fila y su configuración (volumen, pan, nombre, pista…) no se
// tocan. El portapapeles es del módulo; las teclas las atiende la caja donde se eligió por
// última vez (`cajaActiva`). No dentro del piano roll ni de un campo, y no en solo lectura.
export const portapapelesFila: { valor: { patron?: string; notas?: Nota[]; largo: number } | null } = { valor: null };

export const cajaActiva: { valor: object | null } = { valor: null };

// Los programas que atienden sus propias teclas: con el foco en uno de ellos, las cifras y el espacio
// son suyos y no de la caja activa (2026-10-02, relevamiento de atajos).
export const OTROS_CON_TECLAS = '.ca_calcu, .hc_grilla, .tm_terminal, .jp_juego';

export type AccionFila = 'copiar' | 'cortar' | 'pegar' | 'izquierda' | 'derecha' | 'subir' | 'bajar';
