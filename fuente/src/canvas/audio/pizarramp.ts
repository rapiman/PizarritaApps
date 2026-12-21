// PIZARRAMP (2026-09-25, JP): el reproductor de audio de Pizarrita 95 (el que imita al
// Winamp 2) con el ecualizador, el balance y el espectro de verdad.
//
// LO QUE SE GUARDA vive en la idea de audio (`config.pizarramp`) y lo guarda quien
// tiene permiso; quien no, lo cambia solo mientras mira. El ecualizador y el balance
// SUENAN EN TODOS LOS TEMAS (JP: «a todos»): el sonido pasa por Web Audio apenas hay algo
// que cambiar. Las ventanas (EQ, playlist, plegar) solo las dibuja un tema que las pide
// (`--pz-pizarramp: si`, Pizarrita 95).
import { ctx } from './contextoAudio';
import { PIELES_PIZARRAMP } from './pieles';

export type Vis = 'espectro' | 'osciloscopio' | 'nada';

export interface EstadoPz {
  eqOn: boolean;
  preamp: number; // dB, -12..12
  bandas: number[]; // 10 bandas en dB, -12..12
  balance: number; // -1 (izquierda) .. 1 (derecha)
  vis: Vis;
  verEq: boolean;
  verPl: boolean | null; // null = lo que corresponda (a la vista si hay más de una pista)
  // Plegadas a una línea («windowshade»): el reproductor, el EQ y la playlist.
  plegado: boolean;
  eqPlegado: boolean;
  plPlegado: boolean;
  // El lugar de la pista de la idea misma en la lista (las pegadas se ordenan con su
  // `orden`), y si la idea misma salió de la lista (una playlist no tiene por qué
  // empezar con ella: JP).
  posPropia: number;
  sinPropia: boolean;
  // El tamaño de la playlist, en los pasos del original (25 de ancho, 29 de alto) por
  // encima de 275 × 116; null = el de siempre (el alto sigue a la cantidad de pistas).
  plAncho: number;
  plAlto: number | null;
  // La cara de Pizarrión (PizarritOS 8): '' = la de siempre (Smoothface).
  cara: string;
  // La ventana de la carátula (2026-09-28): a la vista salvo que se cierre.
  verArte: boolean;
  // LA PIEL (2026-09-29): '' = la del sistema; si no, una de PIELES_PIZARRAMP.
  piel: string;
}

// Las pieles que se pueden elegir: pieles.ts (PIELES_PIZARRAMP), comunes a todos los programas.
export { PIELES_PIZARRAMP };

export const FRECUENCIAS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];
export const ROTULOS_FRECUENCIA = ['60', '170', '310', '600', '1K', '3K', '6K', '12K', '14K', '16K'];

export const PZ_INICIAL: EstadoPz = {
  eqOn: false,
  preamp: 0,
  bandas: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  balance: 0,
  vis: 'espectro',
  verEq: false,
  verPl: null,
  plegado: false,
  eqPlegado: false,
  plPlegado: false,
  posPropia: 0,
  sinPropia: false,
  plAncho: 0,
  plAlto: null,
  cara: '',
  verArte: true,
  piel: '',
};

const acotar = (v: unknown, a: number, b: number, d: number): number => {
  const n = Number(v);
  return isFinite(n) ? Math.max(a, Math.min(b, n)) : d;
};

// Lo guardado, con lo que falte o venga mal puesto en su valor de siempre.
export function leerPz(crudo: unknown): EstadoPz {
  const c = (crudo && typeof crudo === 'object' ? crudo : {}) as Record<string, unknown>;
  const bandas = Array.isArray(c.bandas) ? c.bandas : [];
  return {
    eqOn: c.eqOn === true,
    preamp: acotar(c.preamp, -12, 12, 0),
    bandas: FRECUENCIAS.map((_, i) => acotar(bandas[i], -12, 12, 0)),
    balance: acotar(c.balance, -1, 1, 0),
    vis: c.vis === 'osciloscopio' || c.vis === 'nada' ? c.vis : 'espectro',
    verEq: c.verEq === true,
    verPl: typeof c.verPl === 'boolean' ? c.verPl : null,
    plegado: c.plegado === true,
    eqPlegado: c.eqPlegado === true,
    plPlegado: c.plPlegado === true,
    posPropia: Math.max(0, Math.round(acotar(c.posPropia, 0, 9999, 0))),
    sinPropia: c.sinPropia === true,
    plAncho: Math.round(acotar(c.plAncho, 0, 40, 0)),
    plAlto: c.plAlto === null || c.plAlto === undefined ? null : Math.round(acotar(c.plAlto, 0, 40, 4)),
    cara: typeof c.cara === 'string' && /^[a-z0-9-]{1,40}$/.test(c.cara) ? c.cara : '',
    verArte: c.verArte !== false,
    piel: typeof c.piel === 'string' && PIELES_PIZARRAMP.some((p) => p.id === c.piel) ? c.piel : '',
  };
}

// ¿Hay algo que cambie el sonido? Si no, en los temas sin PizarrAmp el audio sigue
// saliendo directo, como siempre.
export function cambiaElSonido(p: EstadoPz): boolean {
  return p.balance !== 0 || (p.eqOn && (p.preamp !== 0 || p.bandas.some((b) => b !== 0)));
}

// LOS PRESETS de siempre del ecualizador (los que traía Winamp 2), en dB.
export const PRESETS: { nombre: string; preamp: number; bandas: number[] }[] = [
  { nombre: 'Classical', preamp: 0, bandas: [0, 0, 0, 0, 0, 0, -7.2, -7.2, -7.2, -9.6] },
  { nombre: 'Club', preamp: 0, bandas: [0, 0, 8, 5.6, 5.6, 5.6, 3.2, 0, 0, 0] },
  { nombre: 'Dance', preamp: 0, bandas: [9.6, 7.2, 2.4, 0, 0, -5.6, -7.2, -7.2, 0, 0] },
  { nombre: 'Flat', preamp: 0, bandas: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { nombre: 'Full Bass', preamp: -3, bandas: [-8, 9.6, 9.6, 5.6, 1.6, -4, -8, -10.4, -11.2, -11.2] },
  { nombre: 'Full Bass & Treble', preamp: -3, bandas: [7.2, 5.6, 0, -7.2, -4.8, 1.6, 8, 11.2, 12, 12] },
  { nombre: 'Full Treble', preamp: -3, bandas: [-9.6, -9.6, -9.6, -4, 2.4, 11.2, 12, 12, 12, 12] },
  { nombre: 'Laptop Speakers / Headphones', preamp: -2, bandas: [4.8, 11.2, 5.6, -3.2, -2.4, 1.6, 4.8, 9.6, 12, 12] },
  { nombre: 'Large Hall', preamp: 0, bandas: [10.4, 10.4, 5.6, 5.6, 0, -4.8, -4.8, -4.8, 0, 0] },
  { nombre: 'Live', preamp: 0, bandas: [-4.8, 0, 4, 5.6, 5.6, 5.6, 4, 2.4, 2.4, 2.4] },
  { nombre: 'Party', preamp: 0, bandas: [7.2, 7.2, 0, 0, 0, 0, 0, 0, 7.2, 7.2] },
  { nombre: 'Pop', preamp: 0, bandas: [-1.6, 4.8, 7.2, 8, 5.6, 0, -2.4, -2.4, -1.6, -1.6] },
  { nombre: 'Reggae', preamp: 0, bandas: [0, 0, 0, -5.6, 0, 6.4, 6.4, 0, 0, 0] },
  { nombre: 'Rock', preamp: -2, bandas: [8, 4.8, -5.6, -8, -3.2, 4, 8.8, 11.2, 11.2, 11.2] },
  { nombre: 'Ska', preamp: 0, bandas: [-2.4, -4.8, -4, 0, 4, 5.6, 8.8, 9.6, 11.2, 9.6] },
  { nombre: 'Soft', preamp: 0, bandas: [4.8, 1.6, 0, -2.4, 0, 4, 8, 9.6, 11.2, 12] },
  { nombre: 'Soft Rock', preamp: 0, bandas: [4, 4, 2.4, 0, -4, -5.6, -3.2, 0, 2.4, 8.8] },
  { nombre: 'Techno', preamp: 0, bandas: [8, 5.6, 0, -5.6, -4.8, 0, 8, 9.6, 9.6, 8.8] },
];

// LA CADENA: el elemento <audio> → preamp → 10 filtros → balance → analizador → salida.
// Un elemento se engancha a Web Audio UNA sola vez en su vida (después ya no suena
// directo), así que la cadena se recuerda por elemento. Solo archivos de este mismo
// sitio: uno de afuera sin permiso de CORS sonaría en silencio a través de Web Audio.
export interface Cadena {
  pre: GainNode;
  filtros: BiquadFilterNode[];
  pan: StereoPannerNode;
  analizador: AnalyserNode;
}
const cadenas = new WeakMap<HTMLMediaElement, Cadena>();

export function sePuedeEnganchar(src: string): boolean {
  if (!src || /^(blob|data):/.test(src)) return !!src;
  try {
    return new URL(src, location.href).origin === location.origin;
  } catch {
    return false;
  }
}

export function cadenaDe(el: HTMLMediaElement): Cadena | null {
  return cadenas.get(el) || null;
}

export function enganchar(el: HTMLMediaElement): Cadena | null {
  const hecha = cadenas.get(el);
  if (hecha) return hecha;
  try {
    const c = ctx();
    if (c.state === 'suspended') void c.resume();
    const fuente = c.createMediaElementSource(el);
    const pre = c.createGain();
    const filtros = FRECUENCIAS.map((f, i) => {
      const b = c.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === FRECUENCIAS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f;
      b.Q.value = 1.4;
      b.gain.value = 0;
      return b;
    });
    const pan = c.createStereoPanner();
    const analizador = c.createAnalyser();
    analizador.fftSize = 2048;
    analizador.smoothingTimeConstant = 0.5;
    let nodo: AudioNode = fuente;
    for (const n of [pre, ...filtros, pan, analizador]) {
      nodo.connect(n);
      nodo = n;
    }
    analizador.connect(c.destination);
    const cad = { pre, filtros, pan, analizador };
    cadenas.set(el, cad);
    return cad;
  } catch {
    return null;
  }
}

export function aplicar(cad: Cadena, p: EstadoPz): void {
  const t = ctx().currentTime;
  const db = (v: number) => Math.pow(10, v / 20);
  cad.pre.gain.setTargetAtTime(p.eqOn ? db(p.preamp) : 1, t, 0.02);
  cad.filtros.forEach((f, i) => f.gain.setTargetAtTime(p.eqOn ? p.bandas[i] : 0, t, 0.02));
  cad.pan.pan.setTargetAtTime(p.balance, t, 0.02);
}

// LOS COLORES DEL ESPECTRO (viscolor.txt del skin base): 2..17 de arriba abajo, 18..22
// el osciloscopio, 23 los picos.
export const VISCOLOR = [
  '#000000', '#182129', '#ef3110', '#ce2910', '#d65a00', '#d66600', '#d67300', '#c67b08', '#dea518', '#d6b521',
  '#bdde29', '#94de21', '#29ce10', '#32be10', '#39b510', '#319c08', '#299400', '#188408', '#ffffff', '#d6d6de',
  '#b5bdbd', '#a0aaaf', '#949ca5', '#969696',
];
