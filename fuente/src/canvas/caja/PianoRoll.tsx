import { islaAbierta } from '../comun/islas';
import { useEffect, useRef, useState } from 'react';
import { avisarAtencion } from '../audio/Mezclador';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { tr } from '../../traducir';
import { abrirDialogo, cerrarDialogo } from '../../dialogo';
import { interaccion } from '../comun/interaccion';
import { CampoNumero } from '../comun/CampoNumero';
import { PASOS_MAX_ROLLO, type Nota } from './ritmoAudio';
import { Figura, nombreFigura } from './ritmoComun';
import { aPasos, bajarMidi, elegirMidi, escribirMidi, leerMidi } from './midi';
import { perilla } from '../../estilo';
import { useCerrarAfuera } from '../comun/cerrarAfuera';

// EL PIANO ROLL, COPIADO DEL DE FL STUDIO (2026-09-24).
//
// Una ventana de la estructura común (`#ventana_pianoroll`, sin velo), para UNA fila de
// una caja por vez: la última que se abrió. La caja dueña publica lo suyo en cada dibujo
// (`usePublicarRollo`), así el cabezal y lo guardado se mantienen al día.
//
// Cómo se toca, como en FL:
//   - clic en un lugar vacío: pone una nota con el largo de la última que se tocó, y se
//     la puede arrastrar ahí mismo;
//   - arrastrar una nota la mueve (en el tiempo y en la altura); desde su borde derecho, la
//     estira o la acorta. Si hay varias elegidas, se mueven todas;
//   - clic derecho sobre una nota la borra (y arrastrando con el botón derecho se borran
//     las que se van pisando);
//   - Ctrl + arrastrar en lo vacío elige con un rectángulo; Shift + clic suma o saca una
//     nota de la elección; Supr borra las elegidas; Ctrl+A elige todas;
//   - abajo, el carril de la intensidad: arrastrar sobre él pone la altura de cada barra;
//   - a la izquierda, el teclado: tocarlo hace oír la nota.
// Todo se ajusta a la rejilla elegida (paso, medio, cuarto, tresillo). Lo hecho se guarda
// al soltar, en la puesta de la fila (`notas`, `largo`).

export interface FuenteRollo {
  llave: string; // `${caja}|${fila}`
  titulo: string;
  notas: Nota[];
  largo: number;
  pitch?: number[]; // la curva de pitch, un valor (−1 a 1) por cuarto de paso
  pitchRango?: number; // semitonos de la punta
  subdivision: number;
  puedeTocar: boolean;
  crudo: number; // el contador del motor (-1 = parada)
  // EL PLAY ADENTRO (JP, 2026-09-24): tocar y parar la caja desde la ventana.
  sonando: boolean;
  alternar: () => void;
  guardar: (patch: { notas?: Nota[] | null; largo?: number; pitch?: number[] | null }) => void;
  oir: (n: number, v: number) => void;
  // EL TECLADO DEL COMPUTADOR (JP, 2026-09-24: «lo mismo que instrumento»): una nota que
  // suena mientras se sostiene la tecla; devuelve con qué soltarla.
  sostener: (n: number, v: number) => () => void;
  poli: boolean; // «Voces» de la fila: en mono, una tecla nueva corta la anterior
  // GRABAR (el de la caja): con la caja andando, lo tocado queda como notas.
  grabando: boolean;
  alternarGrabar: () => void;
  pasoAhora: () => number; // el cabezal en pasos del contador, con decimales; -1 parada
  bpm?: number; // para el tempo del MIDI que se guarda
}

// UN MIDI EN EL PIANO ROLL (JP, 2026-09-24: «que el piano roll pudiera leer y guardar midis
// de esa sola»). Abrir junta las notas de todas las pistas melódicas del archivo (si solo
// trae percusión, esas) en esta fila, hasta 128 pasos; guardar baja sus notas como un MIDI de
// una pista.
async function abrirMidiEn(f: FuenteRollo): Promise<void> {
  const e = await elegirMidi();
  if (!e) return;
  let a;
  try {
    a = leerMidi(e.datos);
  } catch (x) {
    avisarAtencion(tr('ritmo_midi_malo', 'No se pudo leer el archivo MIDI') + ': ' + (x as Error).message);
    return;
  }
  const melodicas = a.voces.filter((v) => v.canal !== 9);
  const voces = melodicas.length > 0 ? melodicas : a.voces;
  const todas = voces.flatMap((v) => aPasos(v.notas, a.ppq, f.subdivision)).sort((p, q) => p.i - q.i || p.n - q.n);
  if (todas.length === 0) {
    avisarAtencion(tr('ritmo_midi_vacio', 'El archivo MIDI no trae notas'));
    return;
  }
  const notas = todas.filter((x) => x.i < PASOS_MAX_ROLLO).map((x) => ({ ...x, l: Math.min(x.l, PASOS_MAX_ROLLO - x.i) }));
  if (notas.length < todas.length) avisarAtencion(tr('rollo_midi_corto', 'El MIDI es más largo que 128 pasos: quedó el comienzo'));
  const compas = f.subdivision * 4;
  const fin = Math.max(...notas.map((x) => x.i + x.l));
  f.guardar({ notas, largo: Math.min(PASOS_MAX_ROLLO, Math.max(compas, Math.ceil(fin / compas) * compas)) });
}
function guardarMidiDe(f: FuenteRollo): void {
  const notas = f.notas.filter((x) => x.i < f.largo);
  bajarMidi(escribirMidi([{ nombre: f.titulo, canal: 0, notas }], f.bpm || 120, f.subdivision), f.titulo);
}

// El portapapeles del piano roll: compartido entre filas y cajas (se puede copiar de una
// fila y pegar en otra). Las notas se guardan corridas para que la primera empiece en 0.
let portapapeles: Nota[] = [];
let fuente: FuenteRollo | null = null;
const oyentes = new Set<() => void>();
function avisar(): void {
  oyentes.forEach((f) => f());
}

export function abrirPianoRoll(f: FuenteRollo): void {
  fuente = f;
  islaAbierta('pianoroll');
  avisar();
  const t = document.querySelector('#ventana_pianoroll .pz-dialogo-titulo');
  // El nombre de la ventana lo puede poner el tema (`--pz-nombre-rollo`: «Matrix» en PizarritOS 8).
  const nombre = perilla('--pz-nombre-rollo') || 'Piano roll';
  const titulo = `${nombre} — ${f.titulo}`;
  if (t) t.textContent = titulo;
  abrirDialogo('ventana_pianoroll', titulo);
}
export function rolloAbierto(): string | null {
  return fuente ? fuente.llave : null;
}
// La caja dueña publica su fila en cada dibujo; al desmontarse, cierra la ventana.
export function usePublicarRollo(llaveCaja: string | undefined, construir: (llaveFila: string) => FuenteRollo | null): void {
  useEffect(() => {
    if (!llaveCaja || !fuente || !fuente.llave.startsWith(llaveCaja + '|')) return;
    const f = construir(fuente.llave.slice(llaveCaja.length + 1));
    if (f) {
      fuente = f;
      avisar();
    } else {
      fuente = null;
      avisar();
      cerrarDialogo('ventana_pianoroll');
    }
  });
  useEffect(
    () => () => {
      if (llaveCaja && fuente && fuente.llave.startsWith(llaveCaja + '|')) {
        fuente = null;
        avisar();
        cerrarDialogo('ventana_pianoroll');
      }
    },
    [llaveCaja],
  );
}

function useFuente(): FuenteRollo | null {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    oyentes.add(f);
    return () => {
      oyentes.delete(f);
    };
  }, []);
  return fuente;
}

// Lo que abarca la ventana: de C1 (24) a B7 (107), la nota más aguda arriba.
const NOTA_MIN = 24;
const NOTA_MAX = 107;
const ALTO = 13; // píxeles por semitono
const TECLAS = 44; // ancho del teclado de la izquierda
const NEGRAS = new Set([1, 3, 6, 8, 10]);
function capturar(e: ReactPointerEvent<HTMLElement>): void {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    /* sin captura: el gesto sigue igual mientras el puntero esté encima */
  }
}
const NOMBRES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// El nombre de la nota en la cuenta de FL: el 60 es C5.
export function nombreNota(n: number): string {
  return `${NOMBRES[n % 12]}${Math.floor(n / 12)}`;
}
// EL IMÁN CON FIGURAS (JP, 2026-09-24: «el dibujo de la figura»): el ajuste se elige como
// una figura —cuántas caben en un tiempo—, igual que la de los pasos de la caja. El valor
// es ese número (0 = libre); en pasos es `subdivisión / figura`. Sin elegir, la del paso.
const FIGURAS_IMAN = [1, 2, 3, 4, 6, 8, 16];
function ElegirAjuste({ valor, sub, alElegir }: { valor: number; sub: number; alElegir: (v: number) => void }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useCerrarAfuera(abierto, [ref], () => setAbierto(false));
  const opciones = Array.from(new Set([...FIGURAS_IMAN, sub])).sort((a, b) => a - b);
  const nombre = (v: number) => (v === 0 ? tr('rollo_libre', 'libre') : nombreFigura(v));
  const dibujo = (v: number) => (v === 0 ? <span className="pr_libre">{tr('rollo_libre', 'libre')}</span> : <Figura sub={v} />);
  return (
    <span className="cr_figura pr_iman" ref={ref}>
      <button
        type="button"
        className="cr_figura_boton"
        title={`${tr('rollo_ajuste', 'Ajuste a la rejilla')}: ${nombre(valor)}`}
        onClick={() => setAbierto((a) => !a)}
      >
        <i className="bi bi-magnet"></i>
        {dibujo(valor)}
      </button>
      {abierto && (
        <span className="cr_figura_lista">
          {[...opciones, 0].map((v) => (
            <button
              type="button"
              key={v}
              className={`cr_figura_boton${v === valor ? ' cr_figura_actual' : ''}`}
              title={nombre(v)}
              onClick={() => {
                setAbierto(false);
                alElegir(v);
              }}
            >
              {dibujo(v)}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

// El teclado del computador, como en el instrumento (y en FL): Z–M una octava, Q–U la
// siguiente; la Q es el Do central (60) más la transposición.
export const TECLAS_PC: Record<string, number> = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
  Comma: 12, KeyL: 13, Period: 14, Semicolon: 15, Slash: 16,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21,
  Digit7: 22, KeyU: 23, KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28,
};
export const BASE_PC = 48;

type Gesto =
  | { tipo: 'mover'; x0: number; y0: number; base: Nota[]; ids: number[]; ultimaAltura: number }
  | { tipo: 'estirar'; x0: number; base: Nota[]; ids: number[] }
  | { tipo: 'borrar' }
  | { tipo: 'elegir'; x0: number; y0: number; x1: number; y1: number }
  | { tipo: 'intensidad' }
  | { tipo: 'pitch'; ultimo: number; cero: boolean };

// `propia`: el piano roll de una fila dibujado adentro de su caja (vista desde afuera, JP
// 2026-09-25). Sin `propia`, es la ventana del piano roll.
export function PianoRoll({ propia }: { propia?: FuenteRollo | null } = {}) {
  const deLaVentana = useFuente();
  const f = propia !== undefined ? propia : deLaVentana;
  const [zx, setZx] = useState(24); // píxeles por paso
  // LAS HERRAMIENTAS (JP, 2026-09-24), como las de FL: el LÁPIZ pone, mueve y estira; la
  // GOMA borra lo que toca; ELEGIR arma la elección (con rectángulo, sin Ctrl) y mueve lo
  // elegido, que también se corre con las flechas.
  const [herramienta, setHerramienta] = useState<'lapiz' | 'goma' | 'elegir'>('lapiz');
  // El cursor según lo que hay debajo: mover sobre una nota, estirar en su borde.
  const [cursor, setCursor] = useState('');
  const prRef = useRef<HTMLDivElement>(null);
  const [porTiempo, setPorTiempo] = useState<number | null>(null); // la figura del imán
  const [notas, setNotasEstado] = useState<Nota[]>([]);
  // Cada cambio queda también en el ref al momento (el guardado al soltar lo lee de ahí).
  const setNotas = (x: Nota[] | ((ls: Nota[]) => Nota[])) => {
    const nuevo = typeof x === 'function' ? x(notasRef.current) : x;
    notasRef.current = nuevo;
    setNotasEstado(nuevo);
  };
  const [elegidas, setElegidas] = useState<Set<number>>(new Set());
  const [rect, setRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const ultimoLargo = useRef(1);
  const gesto = useRef<Gesto | null>(null);
  const cambio = useRef(false);
  const cuerpo = useRef<HTMLDivElement>(null);
  const carril = useRef<HTMLDivElement>(null);
  const llaveAntes = useRef<string | null>(null);
  const rejillaRef = useRef<HTMLDivElement>(null);
  // Las notas de este momento, para guardar al soltar sin esperar el dibujo.
  const notasRef = useRef<Nota[]>([]);
  const pasoPuntero = useRef<number | null>(null);
  // EL GLISANDO EN EL TECLADO DE LA IZQUIERDA (JP, 2026-09-24: «al tocar haciendo click y
  // arrastrar debería tocar la nota que sigue»), como en el instrumento: apretar sostiene la
  // nota, arrastrar pasa a la de al lado (soltando la anterior), soltar la apaga.
  const glis = useRef<{ n: number; soltar: () => void } | null>(null);
  const [teclaMouse, setTeclaMouse] = useState<number | null>(null);
  const ultimoPegado = useRef<number>(0);
  notasRef.current = notas;

  // EL CARRIL DE ABAJO (JP, 2026-09-25, como el «Control» de FL): la intensidad de las notas o
  // la curva de pitch de la fila.
  const [control, setControl] = useState<'intensidad' | 'pitch'>('intensidad');
  const [curva, setCurvaEstado] = useState<number[]>([]);
  const curvaRef = useRef<number[]>([]);
  const setCurva = (c: number[]) => {
    curvaRef.current = c;
    setCurvaEstado(c);
  };

  // EL TECLADO DEL COMPUTADOR, encendido con su botón y mientras la ventana esté abierta.
  // Escucha en captura (antes que los atajos del tablero y que las teclas 1–9 de la caja).
  // ↑ ↓ sin nada elegido cambian la octava (en `tecla`); ‹ › de la barra, de a semitono.
  const [teclado, setTeclado] = useState(false);
  const [transp, setTransp] = useState(0);
  const transpRef = useRef(0);
  transpRef.current = transp;
  const [teclasVivas, setTeclasVivas] = useState<Set<number>>(new Set());
  const tocarRef = useRef<{ abajo: (n: number) => void; arriba: (n: number) => void }>({ abajo: () => undefined, arriba: () => undefined });
  useEffect(() => {
    if (!teclado) return;
    const apretadas = new Map<string, number>();
    const abierta = () => {
      const m = prRef.current;
      return !!m && m.getClientRects().length > 0;
    };
    const escribiendo = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
    };
    const abajo = (e: KeyboardEvent) => {
      if (!abierta() || escribiendo(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = TECLAS_PC[e.code];
      if (k === undefined) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || apretadas.has(e.code)) return;
      const n = Math.max(0, Math.min(127, BASE_PC + k + transpRef.current));
      apretadas.set(e.code, n);
      tocarRef.current.abajo(n);
    };
    const arriba = (e: KeyboardEvent) => {
      const n = apretadas.get(e.code);
      if (n === undefined) return;
      apretadas.delete(e.code);
      e.preventDefault();
      e.stopImmediatePropagation();
      tocarRef.current.arriba(n);
    };
    window.addEventListener('keydown', abajo, true);
    window.addEventListener('keyup', arriba, true);
    return () => {
      window.removeEventListener('keydown', abajo, true);
      window.removeEventListener('keyup', arriba, true);
      for (const n of apretadas.values()) tocarRef.current.arriba(n);
    };
  }, [teclado]);
  // Las que suenan: con qué soltarlas y, si se está grabando, dónde empezaron.
  const sostenidas = useRef<Map<number, { soltar: () => void; inicio: number }>>(new Map());

  // Centrar la vista sobre las notas al abrir otra fila. La ventana puede estar oculta
  // todavía, y además traerla al frente MUEVE su nodo, y el navegador devuelve el scroll a
  // cero (2026-09-25: quedaba arriba, en C8): se recuerda la posición buscada y se vuelve a
  // poner mientras la persona no haya tocado la vista (rueda o puntero la sueltan).
  const centrarPendiente = useRef(false);
  const deseado = useRef<number | null>(null);
  const centrar = () => {
    const el = cuerpo.current;
    if (!el || !f || el.clientHeight === 0) return;
    if (centrarPendiente.current) {
      centrarPendiente.current = false;
      const alturas = f.notas.map((x) => x.n);
      const centro = alturas.length ? (Math.max(...alturas) + Math.min(...alturas)) / 2 : 60;
      deseado.current = Math.max(0, (NOTA_MAX - centro) * ALTO - el.clientHeight / 2);
      el.scrollTop = deseado.current;
      el.scrollLeft = 0;
    } else if (deseado.current && el.scrollTop === 0) {
      el.scrollTop = deseado.current;
    }
  };
  const soltarVista = () => {
    deseado.current = null;
  };
  // Lo guardado manda salvo mientras la mano está trabajando.
  useEffect(() => {
    if (!f) return;
    if (gesto.current) return;
    setNotas(f.notas);
    setCurva(f.pitch ? [...f.pitch] : []);
    if (llaveAntes.current !== f.llave) {
      llaveAntes.current = f.llave;
      setElegidas(new Set());
      // Al abrir otra fila: la vista sobre sus notas (o sobre la raíz). Si la ventana
      // todavía está oculta (se abre recién ahora, 2026-09-25: quedaba arriba, en C8), el
      // centrado espera a que tenga alto.
      centrarPendiente.current = true;
      centrar();
    }
  }, [f]);
  useEffect(() => {
    const el = cuerpo.current;
    if (!el) return;
    centrar();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => centrar());
    ro.observe(el);
    // Traerla al frente no cambia el tamaño: se mira también unos cuadros después.
    const t = window.setTimeout(centrar, 300);
    return () => {
      ro.disconnect();
      window.clearTimeout(t);
    };
  });

  if (!f) return <div className="pz-nota">{tr('rollo_sin_fila', 'Abra el piano roll desde una fila de una caja de ritmos.')}</div>;

  const puede = f.puedeTocar;
  const notaDeTecla = (e: ReactPointerEvent<HTMLDivElement>) =>
    NOTA_MAX - Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / ALTO);
  const glisar = (n: number) => {
    if (n < NOTA_MIN || n > NOTA_MAX || glis.current?.n === n) return;
    glis.current?.soltar();
    glis.current = { n, soltar: f.sostener(n, 100) };
    setTeclaMouse(n);
  };
  const soltarGlis = () => {
    glis.current?.soltar();
    glis.current = null;
    setTeclaMouse(null);
  };
  const sub = Math.max(1, f.subdivision);
  const figuraIman = porTiempo ?? sub;
  const ajuste = figuraIman > 0 ? sub / figuraIman : 0;
  const ancho = f.largo * zx;
  const alto = (NOTA_MAX - NOTA_MIN + 1) * ALTO;
  const ajustar = (pasos: number) => (ajuste > 0 ? Math.round(pasos / ajuste) * ajuste : Math.round(pasos * 1000) / 1000);
  const ajustarAbajo = (pasos: number) => (ajuste > 0 ? Math.floor(pasos / ajuste + 1e-6) * ajuste : pasos);
  const minimo = ajuste > 0 ? ajuste : 0.05;

  const guardar = (lista: Nota[]) => {
    f.guardar({ notas: lista.map((x) => ({ ...x, i: Math.round(x.i * 1000) / 1000, l: Math.round(x.l * 1000) / 1000 })) });
  };

  // TOCAR Y GRABAR con el teclado. Grabando (el REC de la caja, con la caja andando), la
  // nota queda al soltar la tecla: empieza en el ajuste más cercano a donde se apretó y dura
  // lo sostenido (ajustado, al menos un ajuste, sin pasarse del final de la fila).
  const terminar = (n: number) => {
    const s = sostenidas.current;
    const x = s.get(n);
    if (!x) return;
    s.delete(n);
    x.soltar();
    setTeclasVivas(new Set(s.keys()));
    if (x.inicio < 0 || !puede || n < NOTA_MIN || n > NOTA_MAX) return;
    const largo = f.largo;
    let i = ajustar(((x.inicio % largo) + largo) % largo);
    if (i >= largo) i = 0;
    const ahora = f.pasoAhora();
    const l = Math.min(largo - i, Math.max(minimo, ajustar(ahora >= 0 ? ahora - x.inicio : minimo)));
    const lista = [...notasRef.current, { n, i, l, v: 100 }];
    setNotas(lista);
    guardar(lista);
  };
  tocarRef.current = {
    abajo: (n) => {
      if (!f.poli) for (const m of Array.from(sostenidas.current.keys())) terminar(m);
      const inicio = f.grabando && puede ? f.pasoAhora() : -1;
      sostenidas.current.set(n, { soltar: f.sostener(n, 100), inicio });
      setTeclasVivas(new Set(sostenidas.current.keys()));
    },
    arriba: terminar,
  };

  // Dónde cayó el puntero, en píxeles de la rejilla, en pasos y en nota.
  const enRejilla = (e: { clientX: number; clientY: number }) => {
    const r = rejillaRef.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    return { x, y, paso: x / zx, nota: NOTA_MAX - Math.floor(y / ALTO) };
  };

  const notaEn = (paso: number, n: number): number =>
    notas.findIndex((x) => x.n === n && paso >= x.i && paso < x.i + x.l);

  const bajar = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!puede) return;
    const { x, paso, nota } = enRejilla(e);
    if (nota < NOTA_MIN || nota > NOTA_MAX || paso < 0 || paso >= f.largo) return;
    e.preventDefault();
    // El foco a la ventana, para que las flechas y Supr lleguen.
    prRef.current?.focus({ preventScroll: true });
    capturar(e);
    interaccion.inicio();
    cambio.current = false;
    const k = notaEn(paso, nota);
    // BORRAR: el botón derecho sobre una nota (y lo que se pise arrastrando), o la goma.
    if (e.button === 2 || (e.button === 0 && herramienta === 'goma')) {
      gesto.current = { tipo: 'borrar' };
      if (k >= 0) {
        const lista = notas.filter((_, j) => j !== k);
        setNotas(lista);
        setElegidas(new Set());
        cambio.current = true;
      }
      return;
    }
    if (e.button !== 0) return;
    // ELEGIR CON UN RECTÁNGULO: Ctrl + arrastrar en lo vacío (con la herramienta de
    // elegir, sin Ctrl).
    if (k < 0 && (e.ctrlKey || e.metaKey || herramienta === 'elegir')) {
      const { y } = enRejilla(e);
      gesto.current = { tipo: 'elegir', x0: x, y0: y, x1: x, y1: y };
      setRect({ x0: x, y0: y, x1: x, y1: y });
      return;
    }
    if (k >= 0) {
      const nt = notas[k];
      ultimoLargo.current = nt.l;
      let sel = elegidas;
      if (e.shiftKey) {
        sel = new Set(elegidas);
        if (sel.has(k)) sel.delete(k);
        else sel.add(k);
        setElegidas(sel);
        gesto.current = null;
        interaccion.fin();
        return;
      }
      if (!sel.has(k)) {
        sel = new Set([k]);
        setElegidas(sel);
      }
      const ids = Array.from(sel);
      // ¿Desde el borde derecho? Estirar.
      const bordeX = (nt.i + nt.l) * zx;
      if (bordeX - x <= 6) {
        gesto.current = { tipo: 'estirar', x0: e.clientX, base: notas, ids };
        setCursor('ew-resize');
        return;
      }
      gesto.current = { tipo: 'mover', x0: e.clientX, y0: e.clientY, base: notas, ids, ultimaAltura: nt.n };
      setCursor('grabbing');
      f.oir(nt.n, nt.v);
      return;
    }
    // PONER UNA NOTA en lo vacío, con el largo de la última, y seguir arrastrándola.
    const i = Math.max(0, Math.min(f.largo - minimo, ajustarAbajo(paso)));
    const nueva: Nota = { n: nota, i, l: Math.min(ultimoLargo.current, f.largo - i), v: 100 };
    const lista = [...notas, nueva];
    const idx = lista.length - 1;
    setNotas(lista);
    setElegidas(new Set([idx]));
    cambio.current = true;
    f.oir(nota, 100);
    gesto.current = { tipo: 'mover', x0: e.clientX, y0: e.clientY, base: lista, ids: [idx], ultimaAltura: nota };
  };

  // Sin gesto en curso: el cursor según lo que hay debajo del puntero.
  const cursorEn = (e: ReactPointerEvent<HTMLDivElement>): string => {
    if (!puede) return 'default';
    const { x, paso, nota } = enRejilla(e);
    const k = notaEn(paso, nota);
    if (herramienta === 'goma') return k >= 0 ? 'not-allowed' : 'default';
    if (k >= 0) {
      const nt = notas[k];
      return (nt.i + nt.l) * zx - x <= 6 ? 'ew-resize' : 'grab';
    }
    return herramienta === 'elegir' ? 'default' : 'crosshair';
  };
  const moverPuntero = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    pasoPuntero.current = Math.max(0, ajustarAbajo(enRejilla(e).paso));
    if (!g) {
      const c = cursorEn(e);
      if (c !== cursor) setCursor(c);
      return;
    }
    if (g.tipo === 'borrar') {
      const { paso, nota } = enRejilla(e);
      const k = notaEn(paso, nota);
      if (k >= 0) {
        setNotas((ls) => ls.filter((_, j) => j !== k));
        cambio.current = true;
      }
      return;
    }
    if (g.tipo === 'elegir') {
      const { x, y } = enRejilla(e);
      g.x1 = x;
      g.y1 = y;
      setRect({ x0: g.x0, y0: g.y0, x1: x, y1: y });
      return;
    }
    if (g.tipo === 'mover') {
      const dPasos = ajustar((e.clientX - g.x0) / zx);
      const dNotas = -Math.round((e.clientY - g.y0) / ALTO);
      const primeras = g.ids.map((id) => g.base[id]);
      const minI = Math.min(...primeras.map((x) => x.i));
      const maxFin = Math.max(...primeras.map((x) => x.i + x.l));
      const minN = Math.min(...primeras.map((x) => x.n));
      const maxN = Math.max(...primeras.map((x) => x.n));
      const dx = Math.max(-minI, Math.min(f.largo - maxFin, dPasos));
      const dy = Math.max(NOTA_MIN - minN, Math.min(NOTA_MAX - maxN, dNotas));
      if (dx === 0 && dy === 0 && !cambio.current) return;
      const lista = g.base.map((x, j) => (g.ids.includes(j) ? { ...x, i: x.i + dx, n: x.n + dy } : x));
      setNotas(lista);
      cambio.current = true;
      const guia = g.base[g.ids[0]].n + dy;
      if (guia !== g.ultimaAltura) {
        g.ultimaAltura = guia;
        f.oir(guia, g.base[g.ids[0]].v);
      }
      return;
    }
    if (g.tipo === 'estirar') {
      const d = ajustar((e.clientX - g.x0) / zx);
      const lista = g.base.map((x, j) => (g.ids.includes(j) ? { ...x, l: Math.max(minimo, Math.min(f.largo - x.i, x.l + d)) } : x));
      setNotas(lista);
      cambio.current = true;
      ultimoLargo.current = lista[g.ids[0]].l;
    }
  };

  const soltarPuntero = () => {
    const g = gesto.current;
    if (!g) return;
    gesto.current = null;
    if (g.tipo === 'pitch') {
      interaccion.fin();
      guardarCurva(curvaRef.current);
      return;
    }
    if (g.tipo === 'mover' || g.tipo === 'estirar') setCursor(g.tipo === 'mover' ? 'grab' : 'ew-resize');
    interaccion.fin();
    if (g.tipo === 'elegir') {
      const x0 = Math.min(g.x0, g.x1) / zx;
      const x1 = Math.max(g.x0, g.x1) / zx;
      const nAlta = NOTA_MAX - Math.floor(Math.min(g.y0, g.y1) / ALTO);
      const nBaja = NOTA_MAX - Math.floor(Math.max(g.y0, g.y1) / ALTO);
      const sel = new Set<number>();
      notas.forEach((x, j) => {
        if (x.n <= nAlta && x.n >= nBaja && x.i < x1 && x.i + x.l > x0) sel.add(j);
      });
      setElegidas(sel);
      setRect(null);
      return;
    }
    if (cambio.current) {
      cambio.current = false;
      guardar(notasRef.current);
    }
  };

  // CORTAR / COPIAR / PEGAR. Copiar guarda lo elegido; cortar además lo quita. Pegar pone
  // lo del portapapeles donde está el puntero sobre la rejilla (ajustado); si el puntero
  // no está encima, justo después de lo elegido (o del final de lo último copiado). Lo
  // pegado queda elegido, para correrlo con las flechas o arrastrarlo.
  const copiar = (cortar: boolean) => {
    const actuales = notasRef.current;
    const elegid = actuales.filter((_, j) => elegidas.has(j));
    if (elegid.length === 0) return;
    const minI = Math.min(...elegid.map((x) => x.i));
    const maxFin = Math.max(...elegid.map((x) => x.i + x.l));
    portapapeles = elegid.map((x) => ({ ...x, i: Math.round((x.i - minI) * 1000) / 1000 }));
    ultimoPegado.current = maxFin;
    if (cortar) {
      const lista = actuales.filter((_, j) => !elegidas.has(j));
      setNotas(lista);
      setElegidas(new Set());
      ultimoPegado.current = minI;
      guardar(lista);
    }
  };
  const pegar = () => {
    if (portapapeles.length === 0) return;
    const actuales = notasRef.current;
    const ancho = Math.max(...portapapeles.map((x) => x.i + x.l));
    let desde = pasoPuntero.current ?? ultimoPegado.current;
    if (desde + ancho > f.largo) desde = Math.max(0, f.largo - ancho);
    const nuevas = portapapeles
      .map((x) => ({ ...x, i: Math.round((x.i + desde) * 1000) / 1000 }))
      .filter((x) => x.i < f.largo)
      .map((x) => ({ ...x, l: Math.min(x.l, f.largo - x.i) }));
    if (nuevas.length === 0) return;
    const lista = [...actuales, ...nuevas];
    setNotas(lista);
    setElegidas(new Set(nuevas.map((_, k) => actuales.length + k)));
    ultimoPegado.current = desde + ancho;
    guardar(lista);
  };

  // El teclado de la computadora dentro de la ventana: Supr borra, Ctrl+A elige todo,
  // Ctrl+X/C/V cortan, copian y pegan, Esc suelta la elección.
  const tecla = (e: React.KeyboardEvent) => {
    if (teclado && elegidas.size === 0 && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      setTransp((t) => Math.max(-36, Math.min(36, t + (e.key === 'ArrowUp' ? 12 : -12))));
      return;
    }
    if (!puede) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && ['x', 'c', 'v'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      const k = e.key.toLowerCase();
      if (k === 'v') pegar();
      else copiar(k === 'x');
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (elegidas.size === 0) return;
      e.preventDefault();
      const lista = notas.filter((_, j) => !elegidas.has(j));
      setNotas(lista);
      setElegidas(new Set());
      guardar(lista);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setElegidas(new Set(notas.map((_, j) => j)));
    } else if (e.key === 'Escape') {
      setElegidas(new Set());
    } else if (elegidas.size > 0 && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      // CORRER LO ELEGIDO CON LAS FLECHAS: ← → de a un ajuste (un paso si es libre), ↑ ↓ de
      // a un semitono, con Shift de a una octava. Sin salirse de la fila ni del teclado.
      e.preventDefault();
      // (Las del ref: con la tecla apretada llegan varias antes del próximo dibujo.)
      const actuales = notasRef.current;
      const elegid = actuales.filter((_, j) => elegidas.has(j));
      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const pasoX = ajuste > 0 ? ajuste : 1;
        dx = e.key === 'ArrowLeft' ? -pasoX : pasoX;
        const minI = Math.min(...elegid.map((x) => x.i));
        const maxFin = Math.max(...elegid.map((x) => x.i + x.l));
        dx = Math.max(-minI, Math.min(f.largo - maxFin, dx));
      } else {
        dy = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 12 : 1);
        const minN = Math.min(...elegid.map((x) => x.n));
        const maxN = Math.max(...elegid.map((x) => x.n));
        dy = Math.max(NOTA_MIN - minN, Math.min(NOTA_MAX - maxN, dy));
      }
      if (dx === 0 && dy === 0) return;
      const lista = actuales.map((x, j) => (elegidas.has(j) ? { ...x, i: Math.round((x.i + dx) * 1000) / 1000, n: x.n + dy } : x));
      setNotas(lista);
      if (dy !== 0) f.oir(lista[Array.from(elegidas)[0]].n, 100);
      guardar(lista);
    }
  };

  // LA INTENSIDAD: arrastrar sobre el carril pone la altura de las barras que se pisan
  // (de las elegidas, si hay elección; si no, de todas las que empiezan ahí).
  const ALTO_CARRIL = 60;
  const intensidad = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left + e.currentTarget.scrollLeft - TECLAS;
    const y = e.clientY - r.top;
    const v = Math.max(1, Math.min(127, Math.round(((ALTO_CARRIL - y) / ALTO_CARRIL) * 127)));
    const paso = x / zx;
    const lista = notas.map((nt, j) => {
      if (elegidas.size > 0 && !elegidas.has(j)) return nt;
      return Math.abs(nt.i - paso) <= Math.max(0.5, 6 / zx) ? { ...nt, v } : nt;
    });
    setNotas(lista);
    cambio.current = true;
  };

  // LA CURVA DE PITCH: arrastrar la dibuja (de a cuarto de paso, rellenando entre un punto y
  // el siguiente); con el botón derecho vuelve a cero.
  const puntoPitch = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left + e.currentTarget.scrollLeft - TECLAS;
    const y = e.clientY - r.top;
    const medio = ALTO_CARRIL / 2;
    const idx = Math.max(0, Math.min(f.largo * 4 - 1, Math.floor((x / zx) * 4)));
    const v = Math.max(-1, Math.min(1, Math.round(((medio - y) / (medio - 2)) * 100) / 100));
    return { idx, v };
  };
  const pintarPitch = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    if (!g || g.tipo !== 'pitch') return;
    const { idx, v } = puntoPitch(e);
    const valor = g.cero ? 0 : v;
    const c = Array.from({ length: f.largo * 4 }, (_, k) => curvaRef.current[k] || 0);
    const desde = g.ultimo < 0 ? idx : g.ultimo;
    const [a, b] = desde <= idx ? [desde, idx] : [idx, desde];
    const va = g.ultimo < 0 ? valor : c[desde];
    for (let k = a; k <= b; k++) {
      const t = b === a ? 1 : Math.abs(k - desde) / (b - a);
      c[k] = Math.round((va + (valor - va) * t) * 100) / 100;
    }
    g.ultimo = idx;
    setCurva(c);
  };
  const guardarCurva = (c: number[]) => f.guardar({ pitch: c.some((v) => v !== 0) ? c : null });

  const bajarIntensidad = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (control === 'pitch') {
      if (!puede || (e.button !== 0 && e.button !== 2)) return;
      e.preventDefault();
      capturar(e);
      interaccion.inicio();
      gesto.current = { tipo: 'pitch', ultimo: -1, cero: e.button === 2 };
      pintarPitch(e);
      return;
    }
    if (!puede || e.button !== 0) return;
    e.preventDefault();
    capturar(e);
    interaccion.inicio();
    gesto.current = { tipo: 'intensidad' };
    cambio.current = false;
    intensidad(e);
  };

  // El desplazamiento de lado del carril sigue al de la rejilla.
  const alDesplazar = () => {
    if (carril.current && cuerpo.current) carril.current.scrollLeft = cuerpo.current.scrollLeft;
  };

  const cabezal = f.crudo >= 0 ? (f.crudo % f.largo) * zx : -1;
  const filasNotas = Array.from({ length: NOTA_MAX - NOTA_MIN + 1 }, (_, k) => NOTA_MAX - k);

  return (
    <div className="pr" tabIndex={0} onKeyDown={tecla} ref={prRef}>
      <div className="pr_barra">
        <button
          type="button"
          className={`pr_play${f.sonando ? ' pr_play_on' : ''}`}
          title={f.sonando ? tr('ritmo_parar', 'Parar') : tr('ritmo_tocar', 'Tocar')}
          onClick={f.alternar}
        >
          <i className={`bi ${f.sonando ? 'bi-stop-fill' : 'bi-play-fill'}`}></i>
        </button>
        {puede && (
          <button
            type="button"
            className={`pr_rec${f.grabando ? ' pr_rec_on' : ''}`}
            title={tr('rollo_grabar', 'Grabar: con la caja andando, lo tocado con el teclado queda como notas')}
            onClick={f.alternarGrabar}
          >
            <i className="bi bi-record-fill"></i>
          </button>
        )}
        <span className="pr_herramientas">
          <button
            type="button"
            className={`pr_herr${teclado ? ' pr_herr_on' : ''}`}
            title={tr('rollo_teclado', 'Tocar con el teclado (Z–M y Q–U; ↑ ↓ sin nada elegido cambian la octava)')}
            onClick={() => {
              setTeclado((t) => !t);
              prRef.current?.focus();
            }}
          >
            <i className="bi bi-keyboard"></i>
          </button>
          {teclado && (
            <span className="pr_transp" title={tr('rollo_transp', 'La nota de la Q: ‹ › de a un semitono; ↑ ↓ de a una octava')}>
              <button type="button" onClick={() => setTransp((t) => Math.max(-36, t - 1))}>
                ‹
              </button>
              <span>{nombreNota(60 + transp)}</span>
              <button type="button" onClick={() => setTransp((t) => Math.min(36, t + 1))}>
                ›
              </button>
            </span>
          )}
        </span>
        <span className="pr_herramientas">
          {(
            [
              ['lapiz', 'bi-pencil', tr('rollo_lapiz', 'Lápiz: poner, mover y estirar')],
              ['goma', 'bi-eraser', tr('rollo_goma', 'Goma: borrar')],
              ['elegir', 'bi-cursor', tr('rollo_elegir', 'Elegir: rectángulo, mover; las flechas corren lo elegido')],
            ] as const
          ).map(([id, icono, titulo]) => (
            <button
              type="button"
              key={id}
              className={`pr_herr${herramienta === id ? ' pr_herr_on' : ''}`}
              title={titulo}
              onClick={() => setHerramienta(id)}
            >
              <i className={`bi ${icono}`}></i>
            </button>
          ))}
        </span>
        <span className="pr_herramientas">
          <button
            type="button"
            className="pr_herr"
            title={tr('rollo_cortar', 'Cortar lo elegido (Ctrl+X)')}
            disabled={!puede || elegidas.size === 0}
            onClick={() => copiar(true)}
          >
            <i className="bi bi-scissors"></i>
          </button>
          <button
            type="button"
            className="pr_herr"
            title={tr('rollo_copiar', 'Copiar lo elegido (Ctrl+C)')}
            disabled={!puede || elegidas.size === 0}
            onClick={() => copiar(false)}
          >
            <i className="bi bi-copy"></i>
          </button>
          <button
            type="button"
            className="pr_herr"
            title={tr('rollo_pegar', 'Pegar (Ctrl+V): donde está el puntero, o después de lo elegido')}
            disabled={!puede}
            onClick={() => {
              pegar();
              prRef.current?.focus();
            }}
          >
            <i className="bi bi-clipboard"></i>
          </button>
        </span>
        <ElegirAjuste valor={figuraIman} sub={sub} alElegir={(v) => setPorTiempo(v)} />
        <label title={tr('rollo_largo', 'Largo del patrón (pasos)')}>
          <i className="bi bi-arrows"></i>
          <CampoNumero valor={f.largo} min={1} max={PASOS_MAX_ROLLO} salto={sub * 4} disabled={!puede} alCambiar={(v) => f.guardar({ largo: v })} />
        </label>
        <span className="pr_zoom">
          <button type="button" title={tr('rollo_alejar', 'Alejar')} onClick={() => setZx((z) => Math.max(8, Math.round(z / 1.4)))}>
            <i className="bi bi-zoom-out"></i>
          </button>
          <button type="button" title={tr('rollo_acercar', 'Acercar')} onClick={() => setZx((z) => Math.min(96, Math.round(z * 1.4)))}>
            <i className="bi bi-zoom-in"></i>
          </button>
        </span>
        {puede && (
          <button type="button" title={tr('rollo_midi_abrir', 'Abrir un MIDI en esta fila (reemplaza sus notas)')} onClick={() => void abrirMidiEn(f)}>
            <i className="bi bi-folder2-open"></i>
          </button>
        )}
        <button type="button" title={tr('rollo_midi_guardar', 'Guardar las notas como MIDI')} onClick={() => guardarMidiDe(f)} disabled={f.notas.length === 0}>
          <i className="bi bi-file-earmark-arrow-down"></i>
        </button>
        {puede && (
          <button
            type="button"
            className="pr_pasos"
            title={tr('rollo_a_pasos', 'Volver a los pasos (se pierden las notas)')}
            onClick={() => f.guardar({ notas: null })}
          >
            <i className="bi bi-grid-3x3-gap"></i>
          </button>
        )}
        <span className="pr_ayuda">{tr('rollo_ayuda', 'Clic: poner · arrastrar: mover · borde: estirar · clic derecho: borrar · Ctrl+arrastrar: elegir')}</span>
      </div>
      <div className="pr_cuerpo" ref={cuerpo} onScroll={alDesplazar} onWheel={soltarVista} onPointerDown={soltarVista} onContextMenu={(e) => e.preventDefault()}>
        <div className="pr_lienzo" style={{ width: TECLAS + ancho, height: alto }}>
          <div
            className="pr_teclas"
            style={{ height: alto }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              capturar(e);
              glisar(notaDeTecla(e));
            }}
            onPointerMove={(e) => {
              if (glis.current) glisar(notaDeTecla(e));
            }}
            onPointerUp={soltarGlis}
            onPointerCancel={soltarGlis}
            onLostPointerCapture={soltarGlis}
          >
            {filasNotas.map((n) => (
              <div
                key={n}
                className={`pr_tecla${NEGRAS.has(n % 12) ? ' pr_negra' : ''}${n % 12 === 0 ? ' pr_do' : ''}${teclasVivas.has(n) || teclaMouse === n ? ' pr_tecla_on' : ''}`}
                style={{ height: ALTO }}
              >
                {n % 12 === 0 ? nombreNota(n) : ''}
              </div>
            ))}
          </div>
          <div
            className="pr_rejilla"
            ref={rejillaRef}
            style={
              {
                left: TECLAS,
                width: ancho,
                height: alto,
                '--pr_paso': `${zx}px`,
                '--pr_tiempo': `${zx * sub}px`,
                '--pr_compas': `${zx * sub * 4}px`,
                '--pr_alto': `${ALTO}px`,
                cursor: cursor || undefined,
              } as React.CSSProperties
            }
            onPointerDown={bajar}
            onPointerMove={moverPuntero}
            onPointerLeave={() => {
              pasoPuntero.current = null;
              if (!gesto.current) setCursor('');
            }}
            onPointerUp={soltarPuntero}
            onPointerCancel={soltarPuntero}
          >
            {filasNotas.map((n, k) =>
              NEGRAS.has(n % 12) ? <div key={n} className="pr_fila_negra" style={{ top: k * ALTO, height: ALTO }} /> : null,
            )}
            {notas.map((nt, j) => (
              <div
                key={j}
                className={`pr_nota${elegidas.has(j) ? ' pr_elegida' : ''}`}
                style={{
                  left: nt.i * zx,
                  top: (NOTA_MAX - nt.n) * ALTO,
                  width: Math.max(3, nt.l * zx - 1),
                  height: ALTO - 1,
                  opacity: 0.45 + (nt.v / 127) * 0.55,
                  // La fuerza, para el tema que la pinte con color (Logic: azul suave → rojo fuerte).
                  ['--pr_v' as string]: nt.v,
                }}
                title={`${nombreNota(nt.n)} · ${nt.v}`}
              >
                {nt.l * zx > 26 ? nombreNota(nt.n) : ''}
              </div>
            ))}
            {cabezal >= 0 && <div className="pr_cabezal" style={{ left: cabezal }} />}
            {rect && (
              <div
                className="pr_rect"
                style={{
                  left: Math.min(rect.x0, rect.x1),
                  top: Math.min(rect.y0, rect.y1),
                  width: Math.abs(rect.x1 - rect.x0),
                  height: Math.abs(rect.y1 - rect.y0),
                }}
              />
            )}
          </div>
        </div>
      </div>
      <div
        className="pr_carril"
        ref={carril}
        style={{ height: ALTO_CARRIL }}
        onPointerDown={bajarIntensidad}
        onPointerMove={(e) => {
          if (gesto.current?.tipo === 'intensidad') intensidad(e);
          else if (gesto.current?.tipo === 'pitch') pintarPitch(e);
        }}
        onPointerUp={soltarPuntero}
        onPointerCancel={soltarPuntero}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="pr_carril_lienzo" style={{ width: TECLAS + ancho, height: ALTO_CARRIL }}>
          <span className="pr_carril_rotulo" style={{ width: TECLAS }} onPointerDown={(e) => e.stopPropagation()}>
            <select value={control} onChange={(e) => setControl(e.target.value as 'intensidad' | 'pitch')} title={tr('rollo_control', 'Qué muestra el carril')}>
              <option value="intensidad">{tr('rollo_intensidad', 'Int.')}</option>
              <option value="pitch">{tr('rollo_pitch', 'Pitch')}</option>
            </select>
            {control === 'pitch' && puede && (
              <button type="button" className="pr_curva_borrar" title={tr('rollo_pitch_borrar', 'Borrar la curva de pitch')} onClick={() => {
                setCurva([]);
                guardarCurva([]);
              }}>
                <i className="bi bi-eraser-fill"></i>
              </button>
            )}
          </span>
          {control === 'pitch' && (() => {
            const medio = ALTO_CARRIL / 2;
            const alto = medio - 2;
            const w = zx / 4;
            let d = '';
            curva.forEach((v, k) => {
              if (!v || k >= f.largo * 4) return;
              const x = TECLAS + k * w;
              d += `M${x.toFixed(1)} ${medio}V${(medio - v * alto).toFixed(1)}H${(x + w).toFixed(1)}V${medio}Z`;
            });
            return (
              <svg className="pr_curva" width={TECLAS + ancho} height={ALTO_CARRIL}>
                <line x1={TECLAS} x2={TECLAS + ancho} y1={medio} y2={medio} className="pr_curva_centro" />
                <path d={d} />
              </svg>
            );
          })()}
          {control === 'intensidad' && notas.map((nt, j) => (
            <span
              key={j}
              className={`pr_barra_v${elegidas.has(j) ? ' pr_elegida' : ''}`}
              style={{ left: TECLAS + nt.i * zx, height: (nt.v / 127) * (ALTO_CARRIL - 4), ['--pr_v' as string]: nt.v }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
