// LA CONFIGURACIÓN DE LA CAJA DE RITMOS, SIN EL MOTOR (2026-10-21, PLAN-CONSOLIDACION §13.2).
// Los tipos (ConfigRitmo, FilaRitmo, Nota, PatronCaja…), los valores por defecto y los
// `limpiar*` son puros: los lee la tarjeta, la ventana de configurar y el tiempo real, que son
// de la ENTRADA. El motor de audio (ritmoAudio.ts, Web Audio, los plugins WAM) es un trozo
// aparte; importar de ACÁ no lo trae. ritmoAudio.ts re-exporta todo esto, así que lo que ya
// importaba de allá sigue andando — pero desde algo de la entrada hay que importar de acá.
import { limpiarMezcla, type ConfigMezcla } from '../audio/mezclaConfig';
import { limpiarAutoCaja, limpiarAutoVista, type AutoCaja, type AutoVista } from './autoCaja';

export interface ConfigRitmo {
  // EL MIXER DE LA CAJA (2026-09-24, ver `mezcla.ts`): viaja con la configuración de la
  // caja para que la lleve cualquiera que la haga sonar —la tarjeta, la caja pegada a un
  // video, la anclada, las partes de una canción— sin pasarlo aparte.
  mixer: ConfigMezcla;
  // EL VOLUMEN DE LA CAJA ENTERA (2026-09-24, JP), 0–100: una perilla a la vista, adentro y
  // afuera. Va después del mixer y antes de la ganancia maestra (la del video).
  volumen: number;
  bpm: number;
  pasos: number; // 1..32
  // (Hubo un `compas`, «tiempos por compás». Solo rayaba la rejilla, no tocaba el
  // sonido, y con los valores de siempre —16 pasos, 4 por tiempo— la marca caía en el
  // paso 0 y no se veía nada: cambiarlo parecía no hacer nada. Se retiró el 2026-09-19.
  // Los datos viejos que lo tengan guardado no molestan: nadie lo mira.)
  subdivision: number; // pasos por tiempo: 4 semicorcheas, 3 tresillos, 2 corcheas
  normal: number; // volumen del golpe normal, %
  acento: number; // volumen del acento, %
  swing: number; // 50 = derecho, hasta 75
  soltura: number; // ms al azar en cada golpe (slop / humanize)
  // Como CANCIÓN (con cajas pegadas adentro): si impone su tempo a las cajas, y
  // cuántas veces suena su propio patrón (sus filas) como primera parte.
  manda: boolean;
  // TODAS JUNTAS (2026-10-08, taller de Maula): una caja con cajas pegadas adentro es una canción
  // (una tras otra); con esto es una CAJA MADRE: toca a la vez las filas de todas sus hijas, con
  // su tempo, y desde ella se cambian todas.
  juntas?: boolean;
  veces: number;
  // LOS PATRONES, COMO EN FL (2026-09-24): las mismas filas con otro ritmo. La caja lista sus
  // patrones y dice cuál se ve y suena (`patron`). Los pasos y notas del patrón 1 viven donde
  // siempre en la puesta de cada fila (`patron`, `notas`, `largo`); los de los demás, en su
  // `pp[id]` (ver `datosPatron` en CajaRitmos.tsx).
  patrones: PatronCaja[];
  patron: number;
  // LA PLAYLIST (como la de FL): bloques de patrón en pistas, en pasos de la caja; el modo
  // dice si suena el patrón a la vista (PAT) o la playlist (SONG).
  playlist: BloquePlaylist[];
  pistasPlaylist: number;
  modo: 'pat' | 'song';
  // LAS CURVAS DE LA CANCIÓN (2026-11-23, autoCaja.ts): por fila (y el master), el volumen, el
  // paneo y los parámetros del instrumento a lo largo de la playlist. Suenan solo en SONG.
  auto: AutoCaja;
  autoVista: AutoVista; // cómo se ven sus franjas en la playlist
  // LA VISTA (2026-09-27, JP: las tres en todos los temas, y que se vea lo mismo para todos:
  // «la sensación de que uno se está metiendo al computador de otra persona»). Se guarda en la
  // caja y la cambia quien edita. Vacía = la que abre el tema (`--pz-ritmo-vista`,
  // `--pz-ritmo-arrange`): pasos (el channel rack), tracker o pistas (la playlist por instrumento).
  vista: '' | 'pasos' | 'tracker' | 'pistas';
  // CÓMO SE VE DESDE AFUERA (2026-09-29, JP): simple (play, tempo y una fila general) o compleja
  // (la vista achicada, donde solo se cambian cosas simples: pasos, patrones, tempo). Vacía = la
  // del sistema (`--pz-ritmo-afuera`).
  // 'play' (2026-10-06, JP): desde afuera, solo el botón de play.
  // 'video' (2026-10-26, JP): desde afuera, solo la pantalla de los videos con un play encima.
  afuera: '' | 'simple' | 'compleja' | 'play' | 'video';
  // EL AZAR (2026-10-06, JP): ver `ConfigAzar`.
  azar: ConfigAzar;
  // LOS PRESETS DE LOS PLUGINS EN LA CAJA (2026-11-27, JP: el sampler propio guarda sus presets
  // «en la caja», y los ve quien abra esa caja). Por plugin (`sampler`), cada uno con su nombre y
  // lo que el plugin empaqueta (Pizarrita no lo mira). Ver `presetsDePlugin` en cajaPaneles.tsx.
  presets?: Record<string, PresetCaja[]>;
}
export interface PresetCaja {
  nombre: string;
  datos: unknown;
}
// Hasta 60 presets por plugin, de hasta 200 KB cada uno (un preset del sampler pesa ≈ 20 KB).
export const PRESETS_MAX = 60;
const PRESET_BYTES_MAX = 200_000;
export function limpiarPresets(x: unknown): Record<string, PresetCaja[]> | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined;
  const out: Record<string, PresetCaja[]> = {};
  for (const [plugin, lista] of Object.entries(x as Record<string, unknown>)) {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(plugin) || !Array.isArray(lista)) continue;
    const vistos = new Set<string>();
    const buenos: PresetCaja[] = [];
    for (const p of lista) {
      const nombre = p && typeof p === 'object' ? String((p as PresetCaja).nombre ?? '').trim().slice(0, 80) : '';
      const datos = p && typeof p === 'object' ? (p as PresetCaja).datos : undefined;
      if (!nombre || vistos.has(nombre) || datos === undefined || datos === null) continue;
      let largo = 0;
      try {
        largo = JSON.stringify(datos).length;
      } catch {
        continue;
      }
      if (largo > PRESET_BYTES_MAX) continue;
      vistos.add(nombre);
      buenos.push({ nombre, datos });
      if (buenos.length >= PRESETS_MAX) break;
    }
    if (buenos.length) out[plugin] = buenos;
  }
  return Object.keys(out).length ? out : undefined;
}
// EL AZAR DE LA CAJA (2026-10-06, JP: «configurar datos random»). Solo cambia lo que SUENA: lo
// guardado (tempo, patrón, filas) no se toca, y al parar todo vuelve a ser lo de siempre. El botón
// «Azar» lo prende (`activo`, eso sí se guarda). El tempo se sortea (entre `bpmMin` y `bpmMax`, de
// un salto o deslizándose) al pasar a otro patrón, o cada `VUELTAS_SIN_PATRONES` si no se pasa de
// uno a otro. Cada FILA se sortea con su probabilidad (`prob`) cuando ella dice: por vuelta, por
// patrón o por tiempo (JP, 2026-10-07: «una sola configuración»). Cada golpe con su probabilidad
// (`pr` de la fila) se sortea siempre. Con `patrones`, en modo PAT cada patrón se repite un número
// al azar de vueltas (su `rep`, 10 a 20 si no dice) y pasa al que sigue. Todo sale de una semilla
// que viaja con el play, así quienes escuchan juntos oyen lo mismo.
export interface ConfigAzar {
  activo: boolean;
  tempo: boolean;
  bpmMin: number;
  bpmMax: number;
  deslizar: boolean; // el tempo va llegando al nuevo de a poco, en vez de saltar
  patrones: boolean;
}
export const AZAR_DEFECTO: ConfigAzar = { activo: false, tempo: false, bpmMin: 60, bpmMax: 130, deslizar: false, patrones: false };
// Sin el paso de un patrón a otro, cada cuántas vueltas cambia el tempo al azar (y se sortean las
// filas «por patrón»).
export const VUELTAS_SIN_PATRONES = 4;
// CUÁNDO SE SORTEA UNA FILA (ver `sorteoDe`). Sin decir nada, por vuelta.
export type SorteoFila = 'vuelta' | 'patron' | 'tiempo';
// Cuántas vueltas se repite un patrón con el azar de patrones, si el patrón no dice otra cosa.
export const REP_DEFECTO: [number, number] = [10, 20];
export function limpiarAzar(x: unknown): ConfigAzar {
  const a = (x && typeof x === 'object' ? x : {}) as Partial<ConfigAzar>;
  const n = (v: unknown, def: number, min: number, max: number) => {
    const y = Math.round(Number(v));
    return Number.isFinite(y) && y >= min && y <= max ? y : def;
  };
  const min = n(a.bpmMin, AZAR_DEFECTO.bpmMin, 20, 300);
  const max = n(a.bpmMax, AZAR_DEFECTO.bpmMax, 20, 300);
  return {
    activo: !!a.activo,
    tempo: !!a.tempo,
    bpmMin: Math.min(min, max),
    bpmMax: Math.max(min, max),
    deslizar: !!a.deslizar,
    patrones: !!a.patrones,
  };
}
// Las repeticiones de un patrón (mínimo y máximo de vueltas).
export function limpiarRep(x: unknown): [number, number] | undefined {
  if (!Array.isArray(x) || x.length !== 2) return undefined;
  const a = Math.round(Number(x[0]));
  const b = Math.round(Number(x[1]));
  if (!(a >= 1 && a <= 999 && b >= 1 && b <= 999)) return undefined;
  return [Math.min(a, b), Math.max(a, b)];
}
// UN NÚMERO AL AZAR QUE SALE SIEMPRE IGUAL para la misma semilla y los mismos datos (0..1).
export function azar01(s: number, a: number, b: number, c = 0): number {
  let h = (s ^ 0x9e3779b9) >>> 0;
  for (const x of [a, b, c]) {
    h = Math.imul(h ^ (x >>> 0), 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
  }
  // (El último ^ deja un entero CON SIGNO: sin el >>> 0 salía de −0,5 a 0,5 y no de 0 a 1, y
  // una fila al 0,1 % sonaba la mitad de las veces —JP, 2026-10-07—.)
  return (h >>> 0) / 4294967296;
}
export function hashTexto(t: string): number {
  let h = 2166136261;
  for (let i = 0; i < t.length; i += 1) h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0;
  return h;
}
// Lo que el azar decidió en una vuelta, para mostrarlo.
export interface AzarVivo {
  bpm: number;
  patron: number; // 0 = el de siempre (sin azar de patrones)
  apagadas: string[]; // llaves de las filas que no suenan en este tramo
}
export interface BloquePlaylist {
  p: number; // el id del patrón
  pista: number; // 0..
  inicio: number; // en pasos
  largo: number; // en pasos
}
export function limpiarPlaylist(x: unknown, patrones: PatronCaja[]): BloquePlaylist[] {
  const ids = new Set(patrones.map((p) => p.id));
  return (Array.isArray(x) ? x : [])
    .map((b) => ({
      p: Math.round(Number((b as BloquePlaylist)?.p)),
      pista: Math.max(0, Math.round(Number((b as BloquePlaylist)?.pista) || 0)),
      inicio: Math.max(0, Math.round(Number((b as BloquePlaylist)?.inicio) || 0)),
      largo: Math.max(1, Math.round(Number((b as BloquePlaylist)?.largo) || 16)),
    }))
    .filter((b) => ids.has(b.p) && b.pista < 64 && b.inicio < 100000);
}
export interface PatronCaja {
  id: number;
  nombre: string;
  rep?: [number, number]; // con el azar de patrones: entre cuántas vueltas se repite
}
export function limpiarPatrones(x: unknown): PatronCaja[] {
  const lista = Array.isArray(x) ? x : [];
  const vistos = new Set<number>();
  const out: PatronCaja[] = [];
  for (const p of lista) {
    const id = Math.round(Number((p as PatronCaja)?.id));
    if (!(id >= 1) || vistos.has(id)) continue;
    vistos.add(id);
    const rep = limpiarRep((p as PatronCaja)?.rep);
    out.push({ id, nombre: String((p as PatronCaja)?.nombre || `Patrón ${id}`).slice(0, 24), ...(rep ? { rep } : {}) });
  }
  if (!vistos.has(1)) out.unshift({ id: 1, nombre: 'Patrón 1' });
  return out;
}

export const RITMO_DEFECTO: ConfigRitmo = {
  mixer: limpiarMezcla(null),
  volumen: 100,
  bpm: 120,
  pasos: 16,
  subdivision: 4,
  normal: 70,
  acento: 100,
  swing: 50,
  soltura: 0,
  manda: false,
  veces: 1,
  patrones: [{ id: 1, nombre: 'Patrón 1' }],
  patron: 1,
  playlist: [],
  pistasPlaylist: 4,
  modo: 'pat',
  auto: {},
  autoVista: { ver: {}, alto: {} },
  vista: '',
  afuera: '',
  azar: AZAR_DEFECTO,
};

// Hasta 256 pasos (JP, 2026-09-25, como el channel rack de FL).
export const PASOS_MAX = 256;
// UNA FILA CON PIANO ROLL puede ser más larga que la caja (una melodía de varios
// compases): hasta 128 pasos (JP, 2026-09-24).
export const PASOS_MAX_ROLLO = 256;

// EL PIANO ROLL (2026-09-24, copiado del de FL Studio). Una nota: su altura (MIDI; el 60
// es el Do de la raíz, «C5» en la cuenta de FL), dónde empieza y cuánto dura (en pasos,
// con fracciones para el ajuste fino) y su intensidad (1–127). Una fila con `notas` toca
// sus notas y no su patrón de golpes.
export interface Nota {
  n: number;
  i: number;
  l: number;
  v: number;
  // EL EFECTO DE TRACKER (PizarriTracker, 2026-09-26): una letra y dos cifras en hexadecimal,
  // como en ProTracker. Suenan: 0xy arpegio, Cxx volumen (00–40), ECx cortar y EDx retrasar
  // (x en sextos de paso, los «ticks»). Ver `expandirEfectos`.
  e?: string;
}

// Los efectos, antes de sonar: cada nota con efecto se vuelve las notas comunes que suenan
// (un arpegio son tres notas por paso). Así el motor no cambia.
const TICKS = 6;
export function expandirEfectos(notas: Nota[]): Nota[] {
  const out: Nota[] = [];
  for (const x of notas) {
    const e = (x.e || '').toUpperCase();
    if (!e) {
      out.push(x);
      continue;
    }
    const cmd = e.charAt(0);
    const p = parseInt(e.slice(1), 16) || 0;
    const hi = (p >> 4) & 15;
    const lo = p & 15;
    let { n, i, l, v } = x;
    if (cmd === 'C') v = Math.max(1, Math.min(127, Math.round((Math.min(64, p) / 64) * 127)));
    if (cmd === 'E' && hi === 12) l = Math.max(1 / TICKS, Math.min(l, lo / TICKS || 1 / TICKS));
    if (cmd === 'E' && hi === 13 && lo > 0) {
      i += lo / TICKS;
      l = Math.max(1 / TICKS, l - lo / TICKS);
    }
    if (cmd === '0' && p > 0) {
      // Arpegio: la nota, +x y +y semitonos, cambiando cada tercio de paso.
      const alturas = [n, n + hi, n + lo];
      const pedazo = 1 / 3;
      for (let k = 0, t = 0; t < l - 1e-6; k += 1, t += pedazo) {
        out.push({ n: Math.min(127, alturas[k % 3]), i: i + t, l: Math.min(pedazo, l - t), v });
      }
      continue;
    }
    out.push({ n, i, l, v });
  }
  return out;
}

export function limpiarNotas(x: unknown): Nota[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const out: Nota[] = [];
  for (const o of x) {
    if (!o || typeof o !== 'object') continue;
    const r = o as Record<string, unknown>;
    const n = Math.round(Number(r.n));
    const i = Number(r.i);
    const l = Number(r.l);
    const v = Math.round(Number(r.v));
    if (!(n >= 0 && n <= 127) || !(i >= 0 && i < PASOS_MAX_ROLLO) || !(l > 0)) continue;
    const e = typeof r.e === 'string' && /^[0-9A-Fa-f]{3}$/.test(r.e) ? r.e.toUpperCase() : undefined;
    out.push({ n, i: Math.round(i * 1000) / 1000, l: Math.round(Math.min(l, PASOS_MAX_ROLLO) * 1000) / 1000, v: v >= 1 && v <= 127 ? v : 100, ...(e ? { e } : {}) });
  }
  return out;
}

// El patrón de una fila es una letra por paso: '-' apagado, 'x' golpe, 'X' acento.
export type Golpe = '-' | 'x' | 'X';

export function golpeEn(patron: string, paso: number): Golpe {
  const c = patron.charAt(paso);
  return c === 'x' || c === 'X' ? c : '-';
}

export function conGolpe(patron: string, paso: number, golpe: Golpe, largo: number): string {
  const letras = patron.padEnd(Math.max(largo, paso + 1), '-').split('');
  letras[paso] = golpe;
  return letras.join('');
}

// CÓMO SUENA CADA FILA (lo que guarda su puesta, ver CajaRitmos):
//  - `disparo`: 'golpe' suena entero pase lo que pase; 'sostenido' dura mientras los
//    pasos seguidos estén encendidos (se repite si el sonido es más corto) y se corta
//    cuando se apagan o cuando viene el próximo golpe de la fila.
//  - `cola`: ms de apagado suave al cortar un sostenido (0 = seco).
//  - `poli`: los golpes de la fila se enciman; si no (mono), cada golpe corta al anterior.
//  - `grupo`: grupo de corte 1..4; un golpe corta a lo que suene en su mismo grupo
//    (el hi-hat cerrado corta al abierto). 0 = ninguno.
//    (JP, 2026-10-07): si TODA la fila está encendida, el sostenido no vuelve a empezar al dar
//    la vuelta: el sonido sigue dando vueltas sin cortes, compás tras compás, hasta que un paso
//    se apague, el azar la calle o se pare la caja. (Hubo un rato un disparo 'loop' aparte con
//    esto; quedó como el comportamiento del sostenido, y un 'loop' guardado se lee como tal.)
// ENTERO (JP, 2026-10-07: «en cada empezada suena de nuevo»): suena entero y, mientras sigue
// sonando, los golpes que llegan no lo vuelven a empezar (un audio más largo que la vuelta no
// se reinicia en cada vuelta); cuando termina, el golpe siguiente lo dispara de nuevo.
export type Disparo = 'golpe' | 'sostenido' | 'entero';
// Lo que dura mientras haya pasos encendidos.
export function sostiene(d: Disparo | string | undefined): boolean {
  return d === 'sostenido' || d === 'loop';
}

export interface FilaRitmo {
  llave: string;
  src: string;
  patron: string;
  largo: number; // 1..pasos; los pasos más allá no se miran
  volumen: number; // 0..100
  pan: number; // -100 (izquierda) .. 0 (centro) .. 100 (derecha)
  silenciada: boolean;
  solo: boolean;
  disparo: Disparo;
  cola: number; // ms
  poli: boolean;
  grupo: number; // 0..4
  pista?: number; // la pista del mixer; sin número = directo al master
  // UNA FILA INSTRUMENTO (2026-09-24): en vez de un archivo, un plugin WAM (la idea
  // `instrumento` pegada en la caja) al que el paso le manda una nota. `src` va vacío.
  instrumento?: { plugin: string; estado?: unknown; volumen?: number };
  // EL PIANO ROLL de la fila: si está, suenan las notas y no el patrón.
  notas?: Nota[];
  // Las notas como suenan, con los efectos de tracker ya hechos notas (`expandirEfectos`).
  sonar?: Nota[];
  // UN SONIDO ESTIRADO Y SU TONO (2026-09-25, JP): `estirar` es cuánto dura, en tiempos (0 =
  // lo que dura el archivo); `mantenerTono` estira sin cambiar la altura (si no, como un
  // disco); `tono`, en semitonos (con decimales: el fino).
  estirar?: number;
  mantenerTono?: boolean;
  tono?: number;
  // LA CURVA DE PITCH del piano roll (2026-09-25, JP, como el «Channel pitch» de FL): un
  // valor de −1 a 1 por cuarto de paso, y cuántos semitonos es el 1 (`pitchRango`).
  pitch?: number[];
  pitchRango?: number;
  alReves?: boolean; // un sonido, de atrás para adelante
  // EL DESFASE DE LA FILA (2026-10-06, JP: «agregar desfase y adelantarse al golpe»; «cambiémoslo
  // a %»): corre todos sus golpes y notas, en fracción del paso (−1..1); negativo = antes del paso.
  desfase?: number;
  // CON EL AZAR (2026-10-06): la probabilidad de que la fila suene en cada tramo (0–100) y la
  // de cada golpe, por paso (lo que falta es 100).
  prob?: number;
  probPasos?: Record<number, number>;
  // SU PROPIO SORTEO (JP, 2026-10-07): cada `cada` vueltas o tiempos. Sin esto, el de la caja.
  sorteo?: SorteoFila;
  // GOLPES AL AZAR (JP, 2026-10-07): de tantos a tantos golpes por tramo (el de `sorteo`), en
  // pasos al azar; el patrón de la fila no se mira. En sostenido, cada uno dura al azar.
  golpesAzar?: [number, number];
  // LA SOLTURA DE LA FILA (JP, 2026-10-07; antes era de la caja): cada golpe se corre al azar
  // hasta `soltura` ms y su volumen sube o baja al azar hasta `solturaVol` %.
  soltura?: number;
  solturaVol?: number;
  // y su paneo se corre al azar, para un lado o el otro, hasta `solturaPan` (de −100..100).
  solturaPan?: number;
}
// Dónde suena un golpe de la fila: su paneo, corrido al azar con su soltura.
export function paneo(f: FilaRitmo): number {
  const base = f.pan ?? 0;
  if (!f.solturaPan || f.solturaPan <= 0) return base;
  return Math.max(-100, Math.min(100, base + (Math.random() * 2 - 1) * f.solturaPan));
}
// Cuánto se corre un golpe de la fila (s) y por cuánto se multiplica su volumen.
export function corrimiento(f: FilaRitmo): number {
  return f.soltura && f.soltura > 0 ? ((Math.random() * 2 - 1) * f.soltura) / 1000 : 0;
}
export function vaiven(f: FilaRitmo): number {
  return f.solturaVol && f.solturaVol > 0 ? Math.max(0, 1 + ((Math.random() * 2 - 1) * f.solturaVol) / 100) : 1;
}

// Hasta cuánto se puede correr una fila, en % del paso, para cada lado.
export const DESFASE_MAX_PCT = 100;

// La nota de una fila instrumento sin piano roll: la raíz, C5 en la cuenta de FL
// (el 60 del MIDI).
export const NOTA_RAIZ = 60;

export function limpiarConfig(c?: Partial<ConfigRitmo> | null): ConfigRitmo {
  const n = (v: unknown, def: number, min: number, max: number) => {
    const x = Number(v);
    return Number.isFinite(x) && x >= min && x <= max ? x : def;
  };
  return {
    mixer: limpiarMezcla(c?.mixer),
    volumen: Math.round(n(c?.volumen, 100, 0, 100)),
    bpm: n(c?.bpm, RITMO_DEFECTO.bpm, 20, 300),
    pasos: Math.round(n(c?.pasos, RITMO_DEFECTO.pasos, 1, PASOS_MAX)),
    subdivision: Math.round(n(c?.subdivision, RITMO_DEFECTO.subdivision, 1, 8)),
    normal: n(c?.normal, RITMO_DEFECTO.normal, 0, 100),
    acento: n(c?.acento, RITMO_DEFECTO.acento, 0, 100),
    swing: n(c?.swing, RITMO_DEFECTO.swing, 50, 75),
    soltura: n(c?.soltura, RITMO_DEFECTO.soltura, 0, 30),
    manda: !!c?.manda,
    juntas: c?.juntas === true,
    veces: Math.round(n(c?.veces, 1, 1, 64)),
    patrones: limpiarPatrones(c?.patrones),
    patron: limpiarPatrones(c?.patrones).some((p) => p.id === Number(c?.patron)) ? Number(c?.patron) : 1,
    playlist: limpiarPlaylist(c?.playlist, limpiarPatrones(c?.patrones)),
    pistasPlaylist: Math.round(n(c?.pistasPlaylist, 4, 1, 64)),
    modo: c?.modo === 'song' ? 'song' : 'pat',
    auto: limpiarAutoCaja(c?.auto),
    autoVista: limpiarAutoVista(c?.autoVista),
    vista: c?.vista === 'pasos' || c?.vista === 'tracker' || c?.vista === 'pistas' ? c.vista : '',
    afuera: c?.afuera === 'simple' || c?.afuera === 'compleja' || c?.afuera === 'play' || c?.afuera === 'video' ? c.afuera : '',
    azar: limpiarAzar(c?.azar),
    presets: limpiarPresets(c?.presets),
  };
}

// Cuánto dura un paso, en segundos.
export function duracionPaso(c: ConfigRitmo): number {
  return 60 / c.bpm / c.subdivision;
}

// Cuánto dura una vuelta entera de la caja.
export function duracionVuelta(c: ConfigRitmo): number {
  return duracionPaso(c) * c.pasos;
}

// UN SOLO CONTEXTO PARA TODA LA PÁGINA (ver `contextoAudio.ts`): lo comparten la caja,
