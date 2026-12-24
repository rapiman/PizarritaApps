import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, PointerEvent as ReactPointerEvent } from 'react';
import type { IdeaData } from '../idea/types';
import { leerConfig } from '../idea/types';
import { tr } from '../../traducir';
import { useSeguirRitmo } from './seguirRitmo';
import { CampoNumero } from '../comun/CampoNumero';
import { Perilla } from '../audio/Perilla';
import { usePerillas, perilla } from '../../estilo';
import { abrirMezclador, numerarPistas, Mezclador } from '../audio/Mezclador';
import { NombreVentana, BotonesVentana, type VentanaPropia } from './Instrumento';
// El nombre del programa: PizarriLoops Studios en todos los temas (JP, 2026-09-27 y 2026-09-29, los nombres iguales
// en todos); un tema todavía lo puede cambiar con `--pz-nombre-caja`.
function nombreProgramaCaja(): string {
  if (typeof document === 'undefined') return 'PizarriLoops Studios';
  return perilla('--pz-nombre-caja') || 'PizarriLoops Studios';
}

import { PlaylistPatrones } from './PlaylistPatrones';
import type { VistaAuto } from './AutoPlaylist';
import { hayAuto, ponerCurva, ponerCurvaEfecto } from './autoCaja';
import { grabadorDePerillas, vigiaDePlugin } from './grabarCurvas';
import type { InstanciaWam } from '../audio/wam';
import type { Traida } from './NavegadorCaja';
import { createPortal } from 'react-dom';
import { RelojCaja, MedidorCaja } from './BarraCaja';
import { MenuPrograma } from '../comun/MenuPrograma';
import { VentanaFlotante } from '../comun/VentanaFlotante';
import { alFrente, instalarFrente, PANEL } from '../comun/frente';
import { EscritorioCtx } from '../comun/escritorio';
import { cerrarDialogo } from '../../dialogo';
import { PianoRoll } from './PianoRoll';
import {
  MotorRitmo,
  PASOS_MAX,
  golpeEn,
  type ConfigRitmo,
  type Golpe,
  type AzarVivo,
  type FilaRitmo,
  sinAvisar,
} from './ritmoAudio';
import { BotonAzar, PanelAzar } from './cajaAzar';
import { useLugar } from '../comun/lugares';
import { tocarLugar, useLugaresNuevos } from '../comun/tocados';
import { conEspera } from '../comun/esperar';
import { esPrestada, editarSonidoDeFila, patchDePatron, columnasDePasos, huecoAntesDe, filaMotor } from './cajaDatos';
import { cajaActiva, esMia, esVideoFila, fuenteSonido } from './cajaDatos';
import type { Grabado, TipoGrabacion } from './GrabarFila';
// LO QUE SE ABRE DE A RATOS, CADA UNO SU TROZO (2026-11-02, PLAN-CONSOLIDACION §13.7; comun/diferido.tsx):
// el tracker (una vista), el navegador (una ventana) y grabar una fila (un diálogo). Los usos no
// cambian. (Las piezas del taller no: cajaPiezas las importa para la onda de cada sonido.)
import { PantallaTaller, DialogoSonido } from './tallerPiezas';
import { diferido } from '../comun/diferido';
const Tracker = diferido(() => import('./Tracker').then((m) => m.Tracker));
const NavegadorCaja = diferido(() => import('./NavegadorCaja').then((m) => m.NavegadorCaja));
const GrabarFila = diferido(() => import('./GrabarFila').then((m) => m.GrabarFila));
import { Escenario } from './escenario';
import { rotuloFila } from './cajaDatos';
import { usePanelesCaja } from './cajaPaneles';
import { useInstrumentosCaja } from './cajaInstrumentos';
import { useTocarCaja } from './cajaTocar';
import { useMenusCaja } from './cajaMenus';
import { useTecladoCaja } from './cajaTeclado';
import { ElegirFigura, ElegirPatron, Fila } from './cajaPiezas';
import { volverAlPadre } from '../comun/pagina';
import { hayServidor } from '../comun/servidor';
import { guardarDisposicion, leerDisposicion, ideaDeLlave } from '../comun/disposicion';
import { usePreferencia } from '../comun/preferencias';
// LA CAJA DE RITMOS, en la tarjeta.
//
// Una rejilla: una fila por sonido (los audios PEGADOS adentro de la caja, en su
// orden) y una columna por paso. Cada celda alterna apagado → golpe → acento con un
// clic, y se guarda al momento en la PUESTA de ese sonido (`bolsas_ideas.config`:
// `patron`), porque el mismo sonido en otra caja lleva otro patrón. Lo que es de la
// caja —tempo, largo, compás— vive en `ideas.config.ritmo` y lo guarda el padre.
//
// Reproducir puede cualquiera que la vea; tocar el patrón, quien manda en la caja.
//
// LA FILA ES LA TARJETA DEL SONIDO. Adentro de la caja las pegadas no se dibujan como
// reproductores (JP, 2026-09-15: «líneas eran la idea»): pegar un sonido lo vuelve
// fila, y sacarlo de la fila lo vuelve clip. Por eso cada fila lleva adelante una
// MANIJA, como la franja de una tarjeta: se arrastra la fila y, si se suelta fuera de
// la hoja, el sonido vuelve a volar donde se lo dejó. Soltarla sobre la hoja la deja
// donde estaba.
//
// LO DE CADA FILA se abre apretando su nombre: un panel debajo de la fila con el
// rótulo, el volumen, cómo se dispara (Golpe / Sostenido, con su cola), mono o poli,
// el grupo de corte y su largo. Silenciar (M) y solo (S) van a la vista, como en
// cualquier mesa. Todo se guarda en la puesta al momento.
//
// GRABAR TOCANDO: con la caja andando y el botón de grabar encendido, tocar una fila
// —el botón «oír» del panel, o la tecla de su número— la hace sonar y enciende el paso
// más cercano. Y TAP marca el tempo con varios toques seguidos.

// LA AYUDA DEL MENÚ (Ayuda → Atajos de teclado), por secciones.
const ATAJOS: [string, string, [string, string, string][]][] = [
  ['ritmo_at_s_tocar', 'Tocar', [
    ['Espacio', 'ritmo_at_espacio', 'Tocar / pausa (afuera: tocar / parar). Adentro, la caja; afuera, la última tocada'],
    ['1 – 9', 'ritmo_at_pads', 'Con la caja andando, tocan la fila de ese número (grabando, dejan el golpe en el paso más cercano)'],
    ['REC + Z…M, Q…P', 'ritmo_at_teclado', 'Con una fila elegida: tocan notas con su sonido (Q = Do central); con la caja andando quedan en su piano roll'],
  ]],
  ['ritmo_at_s_filas', 'Filas', [
    ['Clic en el nombre', 'ritmo_at_nombre', 'Elige la fila y abre lo suyo (instrumento, nombre, disparo, voces, largo, pista)'],
    ['↑ ↓', 'ritmo_at_elegir', 'Elegir la fila de arriba o la de abajo'],
    ['Alt + ↑ ↓', 'ritmo_at_mover', 'Mover la fila elegida'],
    ['Ctrl + Shift + ← →', 'ritmo_at_correr', 'Correr su ritmo un paso (lo que sale por un lado entra por el otro)'],
    ['Ctrl + C / X / V', 'ritmo_at_copiar', 'Copiar, cortar y pegar su ritmo (solo el ritmo, no el sonido)'],
    ['Esc', 'ritmo_at_soltar', 'Soltar la fila elegida'],
    ['Clic en una celda', 'ritmo_at_celda', 'Golpe → acento → nada'],
  ]],
  ['ritmo_at_s_patron', 'Patrón', [
    ['Clic en el número + ↑ ↓', 'ritmo_at_patron', 'Pasar al patrón siguiente o al anterior'],
  ]],
  ['ritmo_at_s_rollo', 'Piano roll', [
    ['Supr', 'ritmo_at_r_borrar', 'Borrar las notas elegidas'],
    ['Ctrl + A', 'ritmo_at_r_todo', 'Elegir todas las notas'],
    ['Ctrl + C / X / V', 'ritmo_at_r_copiar', 'Copiar, cortar y pegar notas'],
    ['← → ↑ ↓', 'ritmo_at_r_mover', 'Mover las notas elegidas (Shift + ↑ ↓: una octava)'],
    ['↑ ↓ (teclado encendido)', 'ritmo_at_r_octava', 'Sin notas elegidas: subir o bajar la octava del teclado'],
    ['Esc', 'ritmo_at_r_soltar', 'Soltar la elección'],
  ]],
];

export function CajaRitmos({
  filas: filasProp,
  cfg: cfgProp,
  puedeTocar: puedeTocarProp,
  guardarCaja: guardarCajaProp,
  guardarFila: guardarFilaProp,
  soltarFila,
  agregarSonidoFila,
  crearParte,
  DialogoCuenta,
  compacta,
  sigueA,
  activa,
  soloRejilla,
  llaveCaja,
  titulo,
  guardarIdeaFila,
  reordenarFilas,
  agregarInstrumento,
  agregarSampler,
  grabarFila,
  borrarFila,
  gruposFilas,
  logoTaller,
  crearFilas,
  traerFilas,
  idCaja,
  juego,
  guardarJuego,
  crearFilasImportar,
  ventana,
  llaveRollo,
  adentro,
}: {
  // ADENTRO: la caja es la idea principal (el programa entero): lleva el menú, el reloj y el
  // medidor, el channel rack es una ventana y la playlist también.
  adentro?: boolean;
  // Crear varias filas instrumento de una vez (abrir un MIDI): la config de la idea y la de
  // la puesta de cada una.
  crearFilas?: (filas: { idea: Record<string, unknown>; puesta: Record<string, unknown> }[]) => Promise<void>;
  // EL BROWSER (adentro): traer filas de otras cajas como copia, y el número de esta caja.
  traerFilas?: (filas: Traida[]) => Promise<void>;
  idCaja?: number;
  /** EL JUEGO GUARDADO (§5, D5): lo que tocaron los que no editan, para todos (`config.juego` de la
   *  caja: `caja` sobre su config y `filas` sobre la puesta de cada fila). */
  juego?: { caja?: Partial<ConfigRitmo>; filas?: Record<string, Record<string, unknown>> } | null;
  guardarJuego?: (j: { caja: Partial<ConfigRitmo>; filas: Record<string, Record<string, unknown>> } | null) => void;
  // Crear filas al importar un MIDI desde la tarjeta (afuera, donde no hay menú Archivo).
  crearFilasImportar?: (filas: { idea: Record<string, unknown>; puesta: Record<string, unknown> }[]) => Promise<void>;
  // La llave para el PIANO ROLL cuando la caja no lleva la del mixer (la rejilla propia de
  // una canción). Sin ninguna de las dos, no hay piano roll.
  llaveRollo?: string;
  // LA CAJA ES SU PROPIA VENTANA (2026-09-24, JP, como el instrumento): su nombre al
  // comienzo de la barra y minimizar y cerrar al final. Ausente = no es ventana (la
  // principal, una lámina, la rejilla de una canción).
  ventana?: VentanaPropia;
  // Lo que es de la IDEA de una fila (no de su puesta): el estado de un instrumento.
  guardarIdeaFila?: (h: IdeaData, patch: Record<string, unknown>) => void;
  // Reordenar las filas (Alt+↑ ↓): los ids en el orden nuevo (`orden` 0..n de su puesta).
  reordenarFilas?: (ideas: number[]) => void;
  // Crear un instrumento nuevo como fila de esta caja.
  agregarInstrumento?: () => void;
  // Subir uno o varios sonidos como filas de esta caja (un sampler, como en FL).
  agregarSampler?: () => void;
  // GRABAR DIRECTO A UNA FILA (2026-10-08, taller): sube lo grabado adentro de la caja, lo pega
  // como fila y devuelve su número (la fila se abre sola cuando llega). Cualquiera con cuenta que
  // pueda poner cosas acá; la fila queda suya.
  grabarFila?: (g: Grabado) => Promise<number>;
  // Borrar una fila propia (a la papelera): la caja simple del taller (2026-10-08).
  borrarFila?: (h: IdeaData) => Promise<void>;
  /** UNA CAJA MADRE (todas juntas): de qué hija es cada fila (por su `superior`) → su nombre. Las
   *  filas propias de la madre no están. */
  gruposFilas?: Map<number, string>;
  /** La imagen del taller (`config.logo` de la caja): arriba de la caja simple, detrás del visor. */
  logoTaller?: string;
  // LA CAJA (su llave y su nombre), para el MIXER: sin llave no hay botón de mixer.
  llaveCaja?: string;
  titulo?: string;
  // SOLO LA REJILLA, sin la barra (play, grabar, tempo, pasos): es el patrón propio de
  // una canción, que la canción toca desde su propia barra. Las filas, sus paneles y
  // el oír siguen andando.
  soloRejilla?: boolean;
  filas: IdeaData[];
  cfg: ConfigRitmo;
  puedeTocar: boolean;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  guardarFila: (h: IdeaData, patch: Record<string, unknown>) => void;
  // ANCLADA a un instante de un video (un marcador): suena mientras el marcador esté
  // vivo. `undefined` = no está anclada; true/false = el padre dice si toca.
  activa?: boolean;
  // DESDE AFUERA la caja se ve en general: el play, el tempo y UNA sola fila con la
  // unión de los golpes y el paso que va sonando. Para armar el ritmo se entra.
  compacta?: boolean;
  // PEGADA A UN VIDEO (adentro de él): la caja no se arranca sola, la lleva el video
  // —llave de su tarjeta—. El play propio se retira; la rejilla se sigue tocando.
  sigueA?: string;
  // SACAR UNA FILA: el sonido deja de estar pegado y vuelve a volar como clip en esa
  // posición (píxeles de la capa de voladoras). Solo adentro de la caja (la raíz),
  // que es donde las filas hacen de tarjeta.
  soltarFila?: (h: IdeaData, pos: { x: number; y: number }) => void;
  // LO QUE PONE QUIEN CONTIENE LA CAJA (2026-12-11, docs/anfitrion.md): agregar un sonido como fila
  // con su puesta (abrir un tracker), y el diálogo para guardar la cuenta del taller (Pizarrita).
  agregarSonidoFila?: (archivo: File, puesta: Record<string, unknown>) => Promise<boolean>;
  // Una caja vacía adentro, como parte nueva: la caja pasa a ser una canción.
  crearParte?: () => Promise<void>;
  DialogoCuenta?: ComponentType<{ dondeestoy: number; alCerrar: () => void }>;
}) {
  const { ritmoCompleto, arrange: conArrangeTema, menusArriba, ritmoVista } = usePerillas();
  // COMPLEJA DESDE AFUERA (2026-09-29, JP): la vista de la caja (pasos, tracker o pistas),
  // achicada, donde solo se cambian cosas simples: pasos, patrones, tempo, volumen, silenciar.
  // Nada de mixer, piano roll, paneles de fila ni agregar sonidos: eso es adentro. La elige la
  // caja (`ritmo.afuera`) o, si no, el sistema (`--pz-ritmo-afuera`).
  const compleja = cfgProp.afuera ? cfgProp.afuera === 'compleja' : ritmoCompleto;
  const enCompleja = !!compacta && compleja && !adentro && !soloRejilla;
  // «Los que editan editan, los demás pueden jugar» (afuera; JP, 2026-10-03: «adentro la edición es
  // de usuarios»). EL JUEGO SE GUARDA PARA TODOS (§5, D5): lo tocado va a `config.juego` de la caja
  // (`guardarJuego`), sin versiones ni novedades, y lo ven todos los que no editan; ↺ y una versión
  // nueva lo vuelven a la base. Sin `guardarJuego` (una caja dibujada para otra idea), queda solo en
  // este navegador, como antes.
  const jugar = enCompleja && !puedeTocarProp && !sigueA;
  const [cfgJuego, setCfgJuego] = useState<Partial<ConfigRitmo>>(() => juego?.caja || {});
  const [filasJuego, setFilasJuego] = useState<Record<string, Record<string, unknown>>>(() => juego?.filas || {});
  // Lo que llega guardado (de otro que jugó, o la vuelta a la base) reemplaza lo de acá, salvo lo
  // que todavía no se mandó.
  const juegoMandado = useRef('');
  const guardarJuegoRef = useRef(guardarJuego);
  guardarJuegoRef.current = guardarJuego;
  // Se manda cuando se queda quieto (400 ms; esperar.ts).
  const [juegoEspera] = useState(() =>
    conEspera<{ caja: Partial<ConfigRitmo>; filas: Record<string, Record<string, unknown>> }>(400, ({ caja, filas: filasJ }) => {
      const vacio = Object.keys(caja).length === 0 && Object.keys(filasJ).length === 0;
      const j = vacio ? null : { caja, filas: filasJ };
      juegoMandado.current = JSON.stringify(j);
      guardarJuegoRef.current?.(j);
    }),
  );
  const juegoLlegado = JSON.stringify(juego || null);
  useEffect(() => {
    if (juegoLlegado === juegoMandado.current || juegoEspera.pendiente()) return;
    const j = JSON.parse(juegoLlegado) as typeof juego;
    setCfgJuego(j?.caja || {});
    setFilasJuego(j?.filas || {});
  }, [juegoLlegado]);
  const mandarJuego = (caja: Partial<ConfigRitmo>, filasJ: Record<string, Record<string, unknown>>) => {
    if (guardarJuego) juegoEspera.poner({ caja, filas: filasJ });
  };
  const cfgJuegoRef = useRef(cfgJuego);
  cfgJuegoRef.current = cfgJuego;
  const filasJuegoRef = useRef(filasJuego);
  filasJuegoRef.current = filasJuego;
  // Mientras suena la caja madre, la de un participante va con el tempo de ella (cajaTocar.tsx).
  const [bpmMadre, setBpmMadre] = useState<number | null>(null);
  const cfgBase: ConfigRitmo = useMemo(() => {
    const c = jugar ? { ...cfgProp, ...cfgJuego } : cfgProp;
    return bpmMadre ? { ...c, bpm: bpmMadre } : c;
  }, [jugar, cfgProp, cfgJuego, bpmMadre]);
  // LO QUE DECIDIÓ EL AZAR mientras suena (2026-10-06, ver `ConfigAzar` en ritmoAudio.ts): el
  // patrón que salió es el que se ve (y el que se edita); el tempo va en la barra y las filas que
  // callan, en gris. Al parar vuelve a ser `null`.
  const [azarVivo, setAzarVivo] = useState<AzarVivo | null>(null);
  const cfg: ConfigRitmo = useMemo(
    () => (azarVivo && azarVivo.patron && azarVivo.patron !== cfgBase.patron && cfgBase.patrones.some((x) => x.id === azarVivo.patron) ? { ...cfgBase, patron: azarVivo.patron } : cfgBase),
    [cfgBase, azarVivo],
  );
  // LA CAJA SIMPLE DE UNA CUENTA DEL TALLER (2026-10-08, JP: «solo ve lo suyo»; «una versión
  // simple de caja, y que la caja grande las tenga todas»): adentro, quien entró por el QR ve y
  // toca solo sus filas (y suenan solo esas), con los botones de grabar en grande y sin menús.
  const [miTaller, setMiTaller] = useState(() => Number((window as unknown as { mitaller?: number }).mitaller) || 0);
  useEffect(() => {
    const ver = () => setMiTaller(Number((window as unknown as { mitaller?: number }).mitaller) || 0);
    window.addEventListener('pizarrita:mitaller', ver);
    return () => window.removeEventListener('pizarrita:mitaller', ver);
  }, []);
  const participante = !!adentro && miTaller > 0;
  // Una caja madre: sus hijas, para que su play les llegue (el celular supeditado).
  const hijasMadre = useMemo(() => (gruposFilas ? [...gruposFilas.keys()] : undefined), [gruposFilas]);
  // …y la caja de un participante, su madre: la última del camino por el que se llegó
  // (`window.__camino`, scripts/ideas.js; llega un poco después de la página).
  const [madreTaller, setMadreTaller] = useState(0);
  useEffect(() => {
    if (!participante) return;
    let n = 0;
    const mirar = () => {
      const c = (window as unknown as { __camino?: number[] }).__camino || [];
      const m = Number(c[c.length - 1]) || 0;
      if (m > 0 && m !== idCaja) {
        setMadreTaller(m);
        return true;
      }
      return false;
    };
    if (mirar()) return;
    const r = window.setInterval(() => {
      if (mirar() || ++n > 40) window.clearInterval(r);
    }, 500);
    return () => window.clearInterval(r);
  }, [participante, idCaja]);
  const filas: IdeaData[] = useMemo(
    () =>
      participante
        ? filasProp.filter((h) => esMia(h))
        : jugar
        ? filasProp.map((h) => {
            const p = filasJuego[`${h.superior}:${h.idea}`];
            return p ? { ...h, configcopia: JSON.stringify({ ...(leerConfig(h.configcopia) as Record<string, unknown>), ...p }) } : h;
          })
        : filasProp,
    [participante, jugar, filasProp, filasJuego],
  );
  const puedeTocar = puedeTocarProp || jugar;
  // Lo que no es simple (paneles de fila, instrumentos, mixer, piano roll): solo fuera de la compleja.
  const avanzado = puedeTocar && !enCompleja;
  const guardarCaja = jugar
    ? (patch: Partial<ConfigRitmo>) => {
        const c = { ...cfgJuegoRef.current, ...patch };
        setCfgJuego(c);
        mandarJuego(c, filasJuegoRef.current);
      }
    : guardarCajaProp;
  const guardarFilaBase = jugar
    ? (h: IdeaData, patch: Record<string, unknown>) => {
        const k = `${h.superior}:${h.idea}`;
        const m = { ...filasJuegoRef.current, [k]: { ...(filasJuegoRef.current[k] || {}), ...patch } };
        setFilasJuego(m);
        mandarJuego(cfgJuegoRef.current, m);
      }
    : guardarFilaProp;
  const jugado = jugar && (Object.keys(cfgJuego).length > 0 || Object.keys(filasJuego).length > 0);
  const volverAGuardada = () => {
    setCfgJuego({});
    setFilasJuego({});
    mandarJuego({}, {});
  };
  // PIZARRITRACKER (PizarritOS 6): adentro, la caja es un tracker (Tracker.tsx) en vez del rack.
  // LA VISTA, LA MISMA PARA TODOS (2026-09-27): la de la caja (`cfg.vista`) si alguien la eligió;
  // si no, la que abre el tema.
  const vistaTema: 'pasos' | 'tracker' | 'pistas' = ritmoVista === 'tracker' ? 'tracker' : conArrangeTema ? 'pistas' : 'pasos';
  // ABRIR CON… (§9, F2): quien mira elige una vista en el momento (no se guarda), salvo que la caja
  // tenga una fija (`cfg.vista`, la deja quien manda desde el menú).
  const [vistaMomento, setVistaMomento] = useState<'pasos' | 'tracker' | 'pistas' | null>(null);
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent<{ llave?: string; como?: string }>).detail;
      if (!d || !llaveCaja || d.llave !== llaveCaja) return;
      if (d.como === 'pasos' || d.como === 'tracker' || d.como === 'pistas') setVistaMomento(d.como);
    };
    window.addEventListener('pz-abrir-con', f);
    return () => window.removeEventListener('pz-abrir-con', f);
  }, [llaveCaja]);
  const vista = cfg.vista || vistaMomento || vistaTema;
  const conTracker = vista === 'tracker' && (!!adentro || enCompleja) && !soloRejilla;
  const conArrange = vista === 'pistas' && !conTracker;
  // EL TRACKER COMPLEJO DESDE AFUERA (JP, 2026-09-29: «que muestre solo la parte tracker y los
  // botones play, tempo y esas cosas», «la barra de arriba tiene lo mismo que la loop»): la misma
  // barra que la caja de pasos y, debajo, solo el patrón del tracker (sin su panel del lado).
  const trackerAfuera = conTracker && enCompleja;
  const motor = useRef<MotorRitmo | null>(null);
  // Lo que se guarda de una fila va al patrón que se está viendo (ver `patchDePatron`).
  const guardarFila = (h: IdeaData, patch: Record<string, unknown>) => guardarFilaBase(h, patchDePatron(h, cfg.patron, patch));
  if (!motor.current) motor.current = new MotorRitmo();
  const [sonando, setSonando] = useState(false);
  const [grabando, setGrabando] = useState(false);
  const [ahora, setAhora] = useState(-1);
  // EL PASO COMO LUGAR (citas.ts, C6d; JP: «indica nomás»). El lugar de ahora es el último paso
  // tocado (o el que suena) del patrón que se ve. Una cita `#paso=patrón.paso` abierta adentro
  // marca ese paso, y si es de otro patrón lo dice, SIN cambiar el patrón: el patrón que se ve es
  // de todos los que miran.
  const ultimoPaso = useRef(-1);
  const ahoraCita = useRef(-1);
  ahoraCita.current = ahora;
  const patronCita = useRef(1);
  patronCita.current = cfg.patron;
  const [citado, setCitado] = useState<{ patron: number; paso: number } | null>(null);
  // LO NUEVO ADENTRO (tocados.ts): los pasos que tocaron los demás desde la última mirada, del
  // patrón que se ve. Lo tocado al jugar no cuenta (no es edición).
  const lugaresNuevos = useLugaresNuevos(adentro ? idCaja || 0 : 0, idCaja || 0);
  const pasosNuevos = useMemo(() => {
    const m = new Set<number>();
    for (const l of lugaresNuevos) if (l.tipo === 'paso' && l.patron === cfg.patron) m.add(l.paso);
    return m;
  }, [lugaresNuevos, cfg.patron]);
  const tocarPaso = (paso: number) => {
    if (!jugar && idCaja) tocarLugar(idCaja, { tipo: 'paso', patron: cfg.patron, paso });
  };
  useLugar(idCaja || 0, {
    tipos: ['paso'],
    actual: () => ({ tipo: 'paso', patron: patronCita.current, paso: Math.max(0, ultimoPaso.current >= 0 ? ultimoPaso.current : ahoraCita.current) }),
    ir: (l) => {
      if (l.tipo === 'paso') setCitado({ patron: l.patron, paso: l.paso });
    },
    irSi: !!adentro,
  });
  // El contador sin vuelta, para que cada fila sepa por dónde va ELLA (ver `alPaso`).
  const [crudo, setCrudo] = useState(-1);
  const [filaAbierta, setFilaAbierta] = useState<string | null>(null);
  // Grabando (sonido o video) y la fila recién grabada, que se abre apenas aparece.
  const [grabarTipo, setGrabarTipo] = useState<TipoGrabacion | null>(null);
  const [abrirAlLlegar, setAbrirAlLlegar] = useState<string | null>(null);
  // El sonido al que se le cambia el nombre (o se borra): doble clic en la caja simple.
  const [editandoSonido, setEditandoSonido] = useState<IdeaData | null>(null);
  const [guardandoCuenta, setGuardandoCuenta] = useState(false);
  const [filaElegida, setFilaElegida] = useState<string | null>(null);
  const [verPlaylist, setVerPlaylist] = useState(false);
  const [verRack, setVerRack] = useState(true);
  const [verNavegador, setVerNavegador] = useState(false);
  // EL ESCRITORIO (adentro): un div sin alto pegado bajo la barra; ahí viven el channel rack,
  // el browser, las ventanitas y los diálogos del programa (ver escritorio.ts).
  const raizCaja = useRef<HTMLDivElement>(null);
  const [esc, setEsc] = useState<HTMLDivElement | null>(null);
  const [escArriba, setEscArriba] = useState(0);
  // El margen interior de la ventana principal (el browser va a escuadra con ella, JP) y el
  // alto del browser: hasta la barra de tareas, medido al abrirlo (después se mueve con el scroll).
  const [hueco, setHueco] = useState(4);
  // LA VENTANA PRINCIPAL LLENA LA PANTALLA hasta la barra de tareas (JP: «agrandar la caja y
  // meterlo adentro»): el escritorio y todo lo del programa quedan dentro de ella.
  const [altoCaja, setAltoCaja] = useState(0);
  useEffect(() => {
    if (!adentro || soloRejilla) return;
    const medir = () => {
      const raiz = raizCaja.current;
      if (!raiz) return;
      const b = raiz.querySelector(':scope > .cr_barra') as HTMLElement | null;
      if (b) setEscArriba(b.offsetTop + b.offsetHeight);
      const pad = Math.round(parseFloat(getComputedStyle(raiz).paddingLeft) || 0);
      setHueco(pad);
      let piso = 0;
      for (const el of document.querySelectorAll<HTMLElement>('.pz-nav, .pz-estado')) {
        if (getComputedStyle(el).position !== 'fixed') continue;
        const r = el.getBoundingClientRect();
        if (r.height > 0 && r.top > window.innerHeight / 2) piso = Math.max(piso, Math.round(window.innerHeight - r.top));
      }
      let fondo = window.innerHeight - piso;
      // Con la hoja agrandada, hasta su línea de estado: el tema puede dejar algo debajo de
      // ella (PizarriDOS, la barra de F1 Ayuda) que no es un elemento fijo que se pueda medir.
      const hoja = raiz.closest('#hoja') as HTMLElement | null;
      if (hoja?.classList.contains('agrandada')) {
        const estado = hoja.querySelector(':scope > .pz-hoja-estado') as HTMLElement | null;
        fondo = Math.min(fondo, estado && estado.offsetHeight ? estado.getBoundingClientRect().top : hoja.getBoundingClientRect().bottom);
      }
      const alto = Math.max(320, Math.round(fondo - raiz.getBoundingClientRect().top - pad));
      setAltoCaja(alto);
    };
    medir();
    const t = window.setTimeout(medir, 300);
    window.addEventListener('resize', medir);
    // Al agrandar o achicar la hoja (sin que cambie la ventana del navegador) también.
    const hoja = document.getElementById('hoja');
    const ro = hoja && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => medir()) : null;
    if (hoja && ro) ro.observe(hoja);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', medir);
      ro?.disconnect();
    };
  }, [adentro, soloRejilla, verNavegador]);
  const [anchoNav, setAnchoNav] = useState<number>(() => {
    try {
      const v = leerDisposicion(ideaDeLlave(llaveCaja), 'ritmo.navegadorAncho', 0, ['ritmo', 'navegadorAncho']);
      return v >= 160 ? v : 260;
    } catch {
      return 260;
    }
  });
  const estirarNav = (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const w0 = anchoNav;
    let w = w0;
    const mover = (ev: PointerEvent) => {
      w = Math.max(160, Math.min(Math.round(window.innerWidth * 0.6), Math.round(w0 + ev.clientX - x0)));
      setAnchoNav(w);
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      try {
        guardarDisposicion(ideaDeLlave(llaveCaja), 'ritmo.navegadorAncho', w);
      } catch {
        /* sin almacenamiento */
      }
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };
  const filasRef = useRef(filas);
  filasRef.current = filas;
  const alternarRef = useRef<() => void>(() => undefined);
  // El plugin que se le acaba de poner a una fila (ver `cambiarInstrumento`).
  const pluginVigente = useRef<Map<string, string>>(new Map());
  const alternarGrabarRef = useRef<() => void>(() => undefined);
  const tocarOPararRef = useRef<() => void>(() => undefined);
  // AFUERA LOS PANELES SE TURNAN EN LA TARJETA (JP, 2026-09-25): el channel rack, o el mixer,
  // la playlist o el piano roll de la fila elegida; apretar el botón del que está a la vista
  // vuelve al channel rack.
  // Compleja con la vista de pistas: se abre en la playlist (las pistas por instrumento), si
  // tiene algo; vacía no hay con qué jugar y se abre en los pasos.
  // GRABAR EL MOVIMIENTO DE UNA PERILLA como curva de la canción (grabarCurvas.ts): con el REC
  // puesto y la caja sonando en SONG. Se le pasa a las filas y al mixer.
  const grabandoRef = useRef(grabando);
  grabandoRef.current = grabando;
  const cfgGrabarRef = useRef(cfg);
  cfgGrabarRef.current = cfg;
  const guardarCajaRef = useRef(guardarCaja);
  guardarCajaRef.current = guardarCaja;
  const grabarPerillas = useMemo(
    () =>
      grabadorDePerillas({
        activo: () => grabandoRef.current && cfgGrabarRef.current.modo === 'song',
        motor: () => motor.current,
        auto: () => cfgGrabarRef.current.auto,
        guardar: (auto) => guardarCajaRef.current({ auto }),
      }),
    [],
  );
  // Lo mismo para las perillas de la ventana de un plugin (un efecto del mixer o el instrumento
  // de una fila): un vigía mientras la ventana está abierta.
  const grabarPlugins = useMemo(() => {
    const activo = () => grabandoRef.current && cfgGrabarRef.current.modo === 'song';
    return {
      efecto: (canal: number | 'master', ranura: number, plugin: string, inst: InstanciaWam) =>
        vigiaDePlugin({
          inst,
          plugin,
          activo,
          motor: () => motor.current,
          curvas: () => {
            const mx = cfgGrabarRef.current.mixer;
            const r = (canal === 'master' ? mx.master : mx.pistas[String(canal)])?.efectos?.[ranura];
            return (r && r.plugin === plugin && r.auto) || {};
          },
          guardar: (id, pts) => guardarCajaRef.current({ mixer: ponerCurvaEfecto(cfgGrabarRef.current.mixer, canal, ranura, plugin, id, pts) }),
        }),
      instrumento: (llave: string, plugin: string, inst: InstanciaWam) =>
        vigiaDePlugin({
          inst,
          plugin,
          activo,
          motor: () => motor.current,
          curvas: () => cfgGrabarRef.current.auto[llave]?.i || {},
          guardar: (id, pts) => guardarCajaRef.current({ auto: ponerCurva(cfgGrabarRef.current.auto, llave, { i: id }, pts) }),
        }),
    };
  }, []);
  const { panelAfuera, setPanelAfuera, posRack, anchoRack, rackPorDefecto, estirarRack, arrastrarRack, panel, setPanel, destello, setDestello, yoCaja, cfgRef, guardarFilaRef, filaElegidaRef, reordenarRef, filasMotor, fuenteMezclador, abrirInstrumento } = usePanelesCaja({ enCompleja, conArrange, cfg, llaveCaja, llaveRollo, esc, guardarFila, filaElegida, reordenarFilas, filas, titulo, puedeTocar, guardarCaja, motor, pluginVigente, guardarIdeaFila, filasRef , grabarPerillas, grabarPlugins });

  // QUÉ WAM Y QUÉ SONIDO (el panel de la fila): se guarda en la idea del instrumento. Cambiar
  // de plugin deja el estado en blanco (el plugin arranca con el suyo) y cierra su ventana si
  // estaba abierta; cambiar de sonido es poner el estado de la lista (el motor se lo aplica a
  // la instancia que suena, ver `ponerInstrumentos`).
  const { cambiarInstrumento, claveRollo, rolloDe, abrirRollo, abrirRolloAqui, vistaArrangeCompleta, rejillaRef, filasMotorRef } = useInstrumentosCaja({ guardarIdeaFila, filasRef, pluginVigente, motor, llaveRollo, llaveCaja, cfg, filas, puedeTocar, crudo, sonando, alternarRef, guardarFila, grabando, alternarGrabarRef, panelAfuera, filaElegida, setPanelAfuera, setFilaElegida, adentro, soloRejilla, conArrange, guardarCaja, avanzado, filasMotor });
  // MIENTRAS BAJAN LOS SONIDOS el play es un anillo que gira: la caja aparece al
  // toque con su rejilla, pero no tiene sentido darle play hasta que los archivos
  // estén decodificados (2026-09-16: parecía que la caja «tardaba en aparecer»).
  const { cargando, alternar, tocarOParar, detener, segundos, alternarGrabar, guardarLuego, taps } = useTocarCaja({ filasMotor, filasMotorRef, motor, setAhora, setCrudo, sigueA, setSonando, cfgRef, ahora, crudo, setGrabando, tocarOPararRef, alternarRef, alternarGrabarRef, soloRejilla, idCaja, llaveCaja, filasRef, guardarCaja, soloRecibe: participante, hijas: hijasMadre, madre: participante && madreTaller > 0 ? madreTaller : undefined, alTempoMadre: setBpmMadre });
  // ARCHIVOS MIDI (ver cajaMidi.ts). Abrir agrega filas; guardar baja el patrón a la vista
  // (PAT) o la playlist entera (SONG).
  // La ventanita del video abierta o no (más abajo, `conVideo`; también en el menú Ver): hook antes de
  // las vueltas tempranas.
  const [verVideo, ponerVerVideo] = usePreferencia<boolean>('caja', 'verVideo', false);
  const { dialogoAbierto, alternarPlaylist, accionesPlaylist, guardarColumnaTracker, nombreParaTracker, menusVistos, tap, tocarCelda } = useMenusCaja({ agregarSonidoFila, crearParte, verVideo, alternarVideo: () => ponerVerVideo(!verVideo), crearFilas, crearFilasImportar, cfg, guardarCaja, filas, titulo, puedeTocar, idCaja, motor, detener, setSonando, setAhora, setCrudo, adentro, setVerPlaylist, filaElegida, verPlaylist, panelAfuera, guardarFila, agregarSampler, agregarInstrumento, accionFila: (...a: Parameters<typeof accionFila>) => accionFila(...a), reordenarFilas, setVerNavegador, verNavegador, setVerRack, verRack, abrirRollo, claveRollo, fuenteMezclador, setPanel, alternarGrabar, grabando, vista, conTracker, conArrange, taps, guardarLuego, ultimoPaso, tocarPaso });

  // EL AZAR: solo en la tarjeta que toca sola (no siguiendo a un video, ni anclada, ni como la
  // rejilla de una canción). El motor recibe las filas de cada patrón para pasar de uno a otro.
  const sinAzar = !!sigueA || activa !== undefined || !!soloRejilla;
  useEffect(() => {
    const m = motor.current!;
    m.alAzar = (e) => setAzarVivo(e);
    return () => {
      m.alAzar = null;
    };
  }, []);
  useEffect(() => {
    const m = motor.current!;
    if (!cfgBase.azar.activo || sinAzar) {
      m.ponerAzar(null);
      setAzarVivo(null);
      return;
    }
    const porPatron = new Map<number, FilaRitmo[]>();
    for (const pt of cfgBase.patrones) porPatron.set(pt.id, filas.map((h) => filaMotor(h, { ...cfgBase, patron: pt.id })));
    m.ponerAzar(cfgBase.azar, porPatron, cfgBase.patrones);
  }, [filas, cfgBase, sinAzar]);
  const bpmVivo = azarVivo && cfgBase.azar.tempo ? azarVivo.bpm : undefined;

  // OÍR una fila ya; y si se está grabando, el golpe queda en el paso más cercano.
  const { oir, accionFila } = useTecladoCaja({ motor, cfg, grabando, puedeTocar, guardarFila, tocarPaso, filaElegidaRef, filasRef, cfgRef, reordenarRef, guardarFilaRef, setDestello, yoCaja, setFilaElegida, filaElegida, adentro, compacta, sigueA, alternarRef, tocarOPararRef, soloRejilla });

  // ANCLADA A UN INSTANTE DEL VIDEO: es un marcador, y suena mientras el marcador está
  // vivo (lo que dure `marcadorDura`), como una nota de voz. La enciende y la apaga el
  // padre, que es quien sabe por dónde va el cabezal.
  useEffect(() => {
    if (activa === undefined) return;
    const m = motor.current!;
    // Anclada: cada navegador la toca con SU video; no se cuenta a los demás.
    if (activa && !m.sonando) {
      sinAvisar(m, () => m.iniciar());
      setSonando(true);
    } else if (!activa && m.sonando) {
      sinAvisar(m, () => m.parar());
      setSonando(false);
    }
  }, [activa]);

  // (Estos hooks van ANTES de las vueltas tempranas de la caja compacta: React pide siempre los
  // mismos hooks en el mismo orden; detrás de un `return` daba el error 310 al cambiar de vista.)
  // LA FILA RECIÉN GRABADA se abre apenas llega con el tablero (2026-10-08, taller).
  useEffect(() => {
    if (!abrirAlLlegar) return;
    if (filas.some((h) => `${h.superior}:${h.idea}` === abrirAlLlegar)) {
      setFilaAbierta(abrirAlLlegar);
      setFilaElegida(abrirAlLlegar);
      setAbrirAlLlegar(null);
    }
  }, [abrirAlLlegar, filas]);
  const analizadorTaller = useMemo(() => () => motor.current?.medidor().onda ?? null, []);
  const motorTaller = useMemo(() => () => motor.current, []);
  // Las filas de video: su llave → el archivo (se ven en el escenario cuando suenan: arriba en la
  // caja simple, en la ventanita «Video» en PL Studios).
  const videosTaller = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of filas) if (esVideoFila(h)) m.set(`${h.superior}:${h.idea}`, fuenteSonido(h));
    return m;
  }, [filas]);
  // Un tema puede pedir la caja ENTERA también desde afuera (`--pz-ritmo-afuera:
  // completa`, FL Studio en Ventanas 95): todas las filas, como adentro.
  // SOLO EL PLAY DESDE AFUERA (2026-10-06, JP): la caja es un botón que la toca o la para.
  // SOLO EL VIDEO DESDE AFUERA (2026-10-26, JP: «que se pueda ver desde afuera una versión solo
  // video»): la tarjeta es la pantalla 16:9 de los videos (el escenario), negra cuando no suena
  // ninguno. Un botón de play encima, que se va mientras suena (al pasar por encima o tocar la
  // pantalla vuelve, y para); da vueltas hasta que se pare; botón de pantalla completa.
  if (compacta && !adentro && !soloRejilla && cfg.afuera === 'video') {
    return (
      <div className={`caja_ritmos cr_compacta cr_solo_video${sonando ? ' cr_sonando' : ''}${ventana ? ' cr_ventana' : ''}`}>
        <Escenario sonando={sonando} motor={motorTaller} videos={videosTaller} clase="cr_solo_video_escena" />
        {sigueA ? (
          <span className="cr_solo_video_tocar cr_solo_video_sigue" title={tr('ritmo_sigue', 'Suena con el video: la lleva su reproductor')}>
            <i className="bi bi-link-45deg" aria-hidden="true"></i>
          </span>
        ) : (
          <button
            type="button"
            className={`cr_solo_video_tocar${cargando ? ' cr_cargando' : ''}`}
            title={cargando ? tr('ritmo_cargando', 'Bajando los sonidos…') : sonando ? tr('ritmo_parar', 'Parar') : tr('ritmo_tocar', 'Tocar')}
            onClick={tocarOParar}
            disabled={filas.length === 0 || cargando}
          >
            <span className="cr_solo_video_icono">
              <i className={`bi ${cargando ? 'bi-hourglass-split' : sonando ? 'bi-stop-fill' : 'bi-play-fill'}`} aria-hidden="true"></i>
            </span>
          </button>
        )}
        <button
          type="button"
          className="cr_solo_video_completa"
          title={tr('pantallaCompleta', 'Pantalla completa')}
          onClick={(e) => {
            e.stopPropagation();
            const el = e.currentTarget.closest('.cr_solo_video') as HTMLElement | null;
            if (document.fullscreenElement) void document.exitFullscreen();
            else void el?.requestFullscreen?.();
          }}
        >
          <i className="bi bi-arrows-fullscreen" aria-hidden="true"></i>
        </button>
      </div>
    );
  }
  if (compacta && !adentro && !soloRejilla && cfg.afuera === 'play') {
    return (
      <div className={`caja_ritmos cr_compacta cr_solo_play${sonando ? ' cr_sonando' : ''}${ventana ? ' cr_ventana' : ''}`}>
        <div className="cr_barra">
          {sigueA ? (
            <span className={`cr_play cr_sigue${sonando ? ' cr_play_on' : ''}`} title={tr('ritmo_sigue', 'Suena con el video: la lleva su reproductor')}>
              <i className="bi bi-link-45deg"></i>
            </span>
          ) : (
            <button
              type="button"
              className={`cr_play${sonando ? ' cr_play_on' : ''}${cargando ? ' cr_cargando' : ''}`}
              title={cargando ? tr('ritmo_cargando', 'Bajando los sonidos…') : sonando ? tr('ritmo_parar', 'Parar') : tr('ritmo_tocar', 'Tocar')}
              onClick={tocarOParar}
              disabled={filas.length === 0 || cargando}
            >
              <span className="pz-i cr_play_icono" data-icono={sonando ? 'pausa' : 'play'} />
            </button>
          )}
        </div>
      </div>
    );
  }
  if (compacta && !compleja) {
    // La fila general: en cada paso, lo más fuerte que pegue alguna fila que suene.
    const general = Array.from({ length: cfg.pasos }, (_, p) => {
      let g: Golpe = '-';
      for (const f of filasMotor) {
        if (f.silenciada) continue;
        const x = golpeEn(f.patron, p % Math.max(1, f.largo));
        if (x === 'X') return 'X';
        if (x === 'x') g = 'x';
      }
      return g;
    });
    return (
      <div className={`caja_ritmos cr_compacta${sonando ? ' cr_sonando' : ''}${ventana ? ' cr_ventana' : ''}`}>
        <div className="cr_barra">
          {ventana && <NombreVentana nombre={ventana.nombre} />}
          {sigueA ? (
            <span
              className={`cr_play cr_sigue${sonando ? ' cr_play_on' : ''}`}
              title={tr('ritmo_sigue', 'Suena con el video: la lleva su reproductor')}
            >
              <i className="bi bi-link-45deg"></i>
            </span>
          ) : (
            <button
              type="button"
              className={`cr_play${sonando ? ' cr_play_on' : ''}${cargando ? ' cr_cargando' : ''}`}
              title={cargando ? tr('ritmo_cargando', 'Bajando los sonidos…') : sonando ? tr('ritmo_parar', 'Parar') : tr('ritmo_tocar', 'Tocar')}
              onClick={alternar}
              disabled={filas.length === 0 || cargando}
            >
              <span className="pz-i cr_play_icono" data-icono={sonando ? 'pausa' : 'play'} />
            </button>
          )}
          <span className={`cr_tempo${bpmVivo !== undefined ? ' cr_tempo_azar' : ''}`}>{bpmVivo ?? cfg.bpm} bpm</span>
          {(puedeTocar || cfg.azar.activo) && !sigueA && <BotonAzar cfg={cfg} disabled={!puedeTocar} guardarCaja={guardarCaja} />}
          {/* EL VOLUMEN DE LA CAJA ENTERA, también desde afuera (JP, 2026-09-24). */}
          <Perilla
            valor={cfg.volumen}
            min={0}
            max={100}
            defecto={100}
            disabled={!puedeTocar}
            clase="cr_vol_caja"
            alternar={0}
            titulo={tr('ritmo_volumen_caja', 'Volumen de la caja')}
            texto={(v) => `${v}%`}
            alCambiar={(v) => guardarCaja({ volumen: v })}
          />
          <span className="cr_cuantas">
            {filas.length === 0
              ? tr('ritmo_sin_sonidos_corto', 'sin sonidos')
              : tr('ritmo_sonidos_n', '{n} sonidos').replace('{n}', String(filas.length))}
          </span>
          {ventana && <BotonesVentana alMinimizar={ventana.alMinimizar} alCerrar={ventana.alCerrar} />}
        </div>
        {filas.length > 0 && cargando && (
          <div className="media_estado media_procesando">{tr('ritmo_cargando', 'Bajando los sonidos…')}</div>
        )}
        {filas.length > 0 && !cargando && (
          <div className="cr_rejilla" style={{ ["--cr_pasos" as string]: cfg.pasos, ["--cr_cols" as string]: columnasDePasos(cfg) }}>
            <div className="cr_fila cr_general">
              {general.map((g, p) => {
                const clases = ['cr_celda'];
                if (g === 'x') clases.push('cr_x');
                if (g === 'X') clases.push('cr_X');
                if (p % cfg.subdivision === 0) clases.push('cr_tiempo');
                if (p === ahora) clases.push('cr_ahora');
                const celda = <span key={p} className={clases.join(' ')} />;
                if (!huecoAntesDe(p, cfg)) return celda;
                return (
                  <Fragment key={p}>
                    <span className="cr_hueco" />
                    {celda}
                  </Fragment>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // LA BARRA, EN EL ORDEN DE FL (JP, 2026-09-24): volumen, PAT/SONG, play, stop, REC, tempo y
  // tap; adentro además el reloj y el medidor; el patrón; y los botones de las ventanas
  // (playlist, channel rack, piano roll, mixer). Pasos y figura van en el channel rack
  // adentro, y en la barra afuera.
  const hElegida = filas.find((x) => `${x.superior}:${x.idea}` === filaElegida) || null;
  const turnar = (p: 'mixer' | 'playlist') => {
    if (p === 'mixer' && fuenteMezclador && panelAfuera !== 'mixer') numerarPistas(fuenteMezclador);
    setPanelAfuera((a) => (a === p ? 'rack' : p));
  };
  const rolloElegida = !adentro && panelAfuera === 'rollo' && hElegida ? rolloDe(hElegida) : null;
  const pasosYFigura = (
    <>
      <label className="cr_campo" title={tr('ritmo_pasos', 'Pasos (1 a 256)')}>
        <CampoNumero flechas valor={cfg.pasos} min={1} max={PASOS_MAX} salto={4} clase="cr_pasos" disabled={!puedeTocar} alCambiar={(v) => guardarCaja({ pasos: v })} />
      </label>
      {/* QUÉ FIGURA ES CADA PASO (JP, 2026-09-24: en vez de la palabra «pasos»): negra,
          corchea, semicorchea… Es la subdivisión de la caja (pasos por tiempo). */}
      <ElegirFigura sub={cfg.subdivision} disabled={!puedeTocar} alElegir={(v) => guardarCaja({ subdivision: v })} />
      {/* SWING, AZAR Y ACENTO EN PERILLAS (JP, 2026-09-25, como las del channel rack de FL). */}
      <Perilla
        valor={cfg.swing}
        min={50}
        max={75}
        defecto={50}
        disabled={!puedeTocar}
        clase="cr_perilla_rack"
        alternar={50}
        titulo={tr('ritmo_swing', 'Swing (50 = derecho)')}
        texto={(v) => `Swing ${v}`}
        alCambiar={(v) => guardarCaja({ swing: v })}
      />
      {adentro && (
        <>
          <Perilla
            valor={cfg.acento}
            min={0}
            max={100}
            defecto={100}
            disabled={!puedeTocar}
            clase="cr_perilla_rack"
            alternar={100}
            titulo={tr('ritmo_acento', 'Volumen del acento (%)')}
            texto={(v) => `${tr('ritmo_acento_corto', 'Acento')} ${v}%`}
            alCambiar={(v) => guardarCaja({ acento: v })}
          />
        </>
      )}
    </>
  );
  const rejilla =
    filas.length === 0 ? (
      <div className="cr_vacia">
        {participante
          ? tr('ritmo_taller_vacia', 'Graba un sonido o un video para empezar')
          : tr('ritmo_sin_sonidos', 'Suelte o pegue sonidos adentro para armar el ritmo')}
      </div>
    ) : cargando ? (
      // Como el video mientras se procesa: la tarjeta lo dice, en vez de una rejilla
      // que todavía no puede sonar.
      <div className="media_estado media_procesando">{tr('ritmo_cargando', 'Bajando los sonidos…')}</div>
    ) : (
      <>
      {citado && citado.patron !== cfg.patron && (
        <div className="cr_cita_aviso">
          <i className="bi bi-bookmark" aria-hidden="true"></i>{' '}
          {tr('ritmo_cita_otro_patron', 'La cita es del patrón «{p}», paso {n}')
            .replace('{p}', cfg.patrones.find((x) => x.id === citado.patron)?.nombre || String(citado.patron))
            .replace('{n}', String(citado.paso))}
          <button type="button" className="cr_cita_cerrar" title={tr('cerrar', 'Cerrar')} onClick={() => setCitado(null)}>
            ×
          </button>
        </div>
      )}
      <div className={`cr_rejilla${cfg.pasos > 32 ? ' cr_rejilla_larga' : ''}`} ref={rejillaRef} style={{ ['--cr_pasos' as string]: cfg.pasos, ['--cr_cols' as string]: columnasDePasos(cfg) }}>
        {filas.map((h, i) => {
          const llave = `${h.superior}:${h.idea}`;
          // En una caja madre, el nombre de cada hija sobre sus filas.
          const grupo = gruposFilas?.get(Number(h.superior));
          const otroGrupo = grupo !== undefined && (i === 0 || Number(filas[i - 1].superior) !== Number(h.superior));
          return (
            <Fragment key={llave}>
            {otroGrupo && <div className="cr_grupo_hija">{grupo}</div>}
            <Fila
              key={llave}
              h={h}
              grabar={puedeTocar ? grabarPerillas : undefined}
              indice={i}
              cfg={cfg}
              crudo={crudo}
              puedeTocar={puedeTocar || esMia(h)}
              taller={participante ? { alNombre: () => setEditandoSonido(h), alBorrar: borrarFila && esMia(h) ? () => void borrarFila(h) : undefined } : undefined}
              abierta={(avanzado || esMia(h)) && filaAbierta === llave}
              alAbrir={() => {
                if (!avanzado && !esMia(h)) return;
                setFilaAbierta((a) => (a === llave ? null : llave));
                setFilaElegida(llave);
                cajaActiva.valor = yoCaja.current;
              }}
              elegida={avanzado && filaElegida === llave}
              copiada={destello === llave}
              enVentana={!!adentro}
              citado={citado && citado.patron === cfg.patron ? citado.paso : -1}
              nuevos={pasosNuevos}
              tocarCelda={tocarCelda}
              guardarFila={guardarFila}
              oir={oir}
              soltarFila={soltarFila}
              abrirInstrumento={avanzado ? abrirInstrumento : undefined}
              cambiarInstrumento={avanzado && guardarIdeaFila && !esPrestada(h) ? cambiarInstrumento : undefined}
              abrirRollo={claveRollo && avanzado ? (adentro || soloRejilla ? abrirRollo : abrirRolloAqui) : undefined}
              editarSonido={adentro && avanzado ? editarSonidoDeFila : undefined}
              apagadaAzar={!!azarVivo?.apagadas.includes(llave)}
              conAzar={cfg.azar.activo}
            />
            </Fragment>
          );
        })}
      </div>
      </>
    );
  // LAS CURVAS DE LA CANCIÓN (autoCaja.ts, AutoPlaylist.tsx): un canal por fila, y el master.
  const vistaAuto: VistaAuto = {
    filas: filas.map((h, i) => ({
      llave: `${h.superior}:${h.idea}`,
      nombre: rotuloFila(h, i),
      volumen: filasMotor[i]?.volumen ?? 100,
      pan: filasMotor[i]?.pan ?? 0,
      pista: filasMotor[i]?.pista,
      instrumento: filasMotor[i]?.instrumento,
    })),
    cfg,
    guardarCaja,
    motor: () => motor.current,
    hay: hayAuto(cfg.auto, cfg.mixer),
  };
  const playlist = (
    <PlaylistPatrones
      cfg={cfg}
      puedeTocar={puedeTocar}
      guardarCaja={guardarCaja}
      largoDePatron={(id) => Math.max(cfg.pasos, ...filas.map((h) => filaMotor(h, { ...cfg, patron: id }).largo))}
      pasoCancion={sonando && cfg.modo === 'song' ? motor.current!.pasoCancion(Math.max(0, crudo)) : -1}
      acciones={accionesPlaylist}
      arrange={vistaArrangeCompleta}
      auto={vistaAuto}
    />
  );
  // EL NOMBRE DE LO GRABADO (JP, 2026-10-08: «si es juan, el sample queda juan-1, y así»): el de
  // quien graba y el número que sigue entre sus filas.
  const nombreGrabacion = () => {
    const base = ((window as unknown as { minombre?: string }).minombre || tr('grabacion', 'grabación')).trim().split(/\s+/)[0].slice(0, 9);
    let n = 0;
    const prefijo = `${base.toLowerCase()}-`;
    filasProp.forEach((h, k) => {
      if (!esMia(h)) return;
      const r = rotuloFila(h, k).toLowerCase();
      if (r.startsWith(prefijo)) {
        const num = Number(r.slice(prefijo.length));
        if (Number.isInteger(num)) n = Math.max(n, num);
      }
    });
    return `${base}-${n + 1}`;
  };
  // LA VENTANITA DEL VIDEO (2026-11-08, JP: «que se vea siempre arriba y que flote siempre, como la de la
  // fila»): vuela libre por la página, encima de todo, y se acuerda de que estaba abierta (vuelve al
  // entrar a cualquier caja). Antes era la ventana de la página `#ventana_video`.
  const conVideo = adentro && !soloRejilla && !participante;
  const grabador =
    grabarTipo && grabarFila ? (
      <GrabarFila
        tipo={grabarTipo}
        elegir={participante}
        nombre={nombreGrabacion()}
        alCerrar={() => setGrabarTipo(null)}
        alGrabar={async (g) => {
          const idea = await grabarFila(g);
          // En la caja simple del taller la fila nueva no se abre: queda a la vista con su paso.
          if (idea && idCaja && !participante) setAbrirAlLlegar(`${idCaja}:${idea}`);
        }}
      />
    ) : null;
  const nodoPlaylist = adentro && !soloRejilla ? document.getElementById('react-playlist') : null;
  const boton = (clase: string, titulo: string, icono: string, accion: () => void, deshabilitado = false, encendido = false) => (
    <button type="button" className={`${clase}${encendido ? ' cr_on' : ''}`} title={titulo} onClick={accion} disabled={deshabilitado}>
      <i className={`bi ${icono}`}></i>
    </button>
  );

  return (
    <EscritorioCtx.Provider value={adentro && !soloRejilla ? { ventanas: esc, menus: esc ? esc.parentElement : null } : { ventanas: null, menus: null }}>
    <div
      ref={raizCaja}
      style={adentro && !soloRejilla && altoCaja ? { minHeight: altoCaja, boxSizing: 'border-box' } : undefined}
      className={`caja_ritmos${sonando ? ' cr_sonando' : ''}${grabando ? ' cr_grabando' : ''}${soloRejilla ? ' cr_solo_rejilla' : ''}${ventana && !adentro ? ' cr_ventana' : ''}${adentro ? ' cr_adentro' : ''}${enCompleja ? ' cr_compleja' : ''}${jugar ? ' cr_jugando' : ''}${participante ? ' cr_participante' : ''}`}
      // La caja donde se hizo clic por última vez es la que atiende el teclado (números,
      // flechas, copiar y pegar).
      onPointerDownCapture={() => {
        cajaActiva.valor = yoCaja.current;
      }}
      // DOBLE CLIC EN EL FONDO DE PL STUDIOS: volver (JP, 2026-09-25). Solo en lo vacío de la
      // ventana principal, no en sus controles ni en las ventanas del escritorio.
      onDoubleClick={(e) => {
        if (!adentro || soloRejilla) return;
        const t = e.target as HTMLElement;
        if (t !== raizCaja.current && t !== esc) return;
        e.stopPropagation();
        volverAlPadre();
      }}
    >
      {grabador}
      {adentro && !soloRejilla && ventana && (
        <div className="cr_titulo_programa">
          <i className="pz-i cr_titulo_icono" data-icono="ritmo" aria-hidden="true"></i>
          <NombreVentana nombre={`${ventana.nombre} – ${nombreProgramaCaja()}${puedeTocar || participante ? '' : ` [${tr('solo_lectura', 'Solo lectura')}]`}`} />
          <BotonesVentana alMinimizar={ventana.alMinimizar} alCerrar={ventana.alCerrar} minDeHoja />
        </div>
      )}
      {participante && (
        // LA CABEZA DE LA CAJA SIMPLE (JP, 2026-10-08): arriba la onda o el video; abajo, en una
        // columna el tempo y en la otra play, stop y grabar (adentro se elige audio o video).
        <div className="cr_taller_cabeza">
          <PantallaTaller sonando={sonando} analizador={analizadorTaller} motor={motorTaller} videos={videosTaller} logo={logoTaller} />
          <div className="cr_taller_mandos">
            <div className={`cr_taller_bpm${bpmVivo !== undefined ? ' cr_tempo_azar' : ''}`} title={tr('ritmo_bpm', 'Tempo (bpm)')}>
              {/* Su propia caja: el tempo es suyo (JP, 2026-10-08). Cuando suena la madre, manda el de ella. */}
              {puedeTocar ? (
                <CampoNumero valor={bpmVivo ?? cfg.bpm} min={20} max={300} clase="cr_taller_bpm_n" alCambiar={(v) => guardarCaja({ bpm: v })} />
              ) : (
                <span className="cr_taller_bpm_n">{bpmVivo ?? cfg.bpm}</span>
              )}
              <span className="cr_taller_bpm_u">bpm</span>
              {puedeTocar && (
                <span className="cr_taller_bpm_mas">
                  <button type="button" onClick={() => guardarCaja({ bpm: Math.max(20, cfg.bpm - 5) })} aria-label="-5">−</button>
                  <button type="button" onClick={() => guardarCaja({ bpm: Math.min(300, cfg.bpm + 5) })} aria-label="+5">+</button>
                </span>
              )}
            </div>
            <div className="cr_taller_botones">
              <div className="cr_taller_play">
                <button
                  type="button"
                  className={`cr_taller_tocar${sonando ? ' cr_play_on' : ''}`}
                  title={sonando ? tr('ritmo_pausa', 'Pausa') : tr('ritmo_tocar', 'Tocar')}
                  onClick={alternar}
                  disabled={filas.length === 0 || cargando}
                >
                  <i className={`bi ${sonando ? 'bi-pause-fill' : 'bi-play-fill'}`} aria-hidden="true"></i>
                </button>
                <button type="button" className="cr_taller_tocar" title={tr('ritmo_stop', 'Parar y volver al comienzo')} onClick={detener}>
                  <i className="bi bi-stop-fill" aria-hidden="true"></i>
                </button>
              </div>
              {grabarFila && (
                <button type="button" className="cr_taller_grabar" onClick={() => setGrabarTipo('sonido')}>
                  <i className="bi bi-record-fill" aria-hidden="true"></i> {tr('grabar', 'Grabar')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {conVideo && verVideo && (
        <VentanaFlotante titulo={tr('ritmo_video', 'Video')} alCerrar={() => ponerVerVideo(false)} clase="cr_flotante_video" ancho={480} libre agrandable>
          <div className="cr_video_ventana">
            <Escenario sonando={sonando} motor={motorTaller} videos={videosTaller} clase="cr_video_escena">
              <div className="cr_video_vacio">{videosTaller.size ? tr('ritmo_video_espera', 'Los videos aparecen cuando suenan sus filas') : tr('ritmo_video_ninguno', 'Esta caja no tiene filas de video')}</div>
            </Escenario>
            <button
              type="button"
              className="cr_video_completa"
              title={tr('pantallaCompleta', 'Pantalla completa')}
              onClick={(e) => {
                const el = (e.currentTarget.parentElement?.querySelector('.cr_video_escena') as HTMLElement | null) ?? null;
                if (document.fullscreenElement) void document.exitFullscreen();
                else void el?.requestFullscreen?.();
              }}
            >
              <i className="bi bi-arrows-fullscreen" aria-hidden="true"></i>
            </button>
          </div>
        </VentanaFlotante>
      )}
      {participante && DialogoCuenta && (
        <button type="button" className="cr_taller_cuenta" onClick={() => setGuardandoCuenta(true)}>
          <i className="bi bi-person-check" aria-hidden="true"></i> {tr('cuentaGuardar', 'Guardar mi cuenta')}
        </button>
      )}
      {guardandoCuenta && DialogoCuenta && <DialogoCuenta dondeestoy={Number(idCaja) || 0} alCerrar={() => setGuardandoCuenta(false)} />}
      {editandoSonido && (
        <DialogoSonido
          nombre={rotuloFila(editandoSonido, 0)}
          alCerrar={() => setEditandoSonido(null)}
          alGuardar={(n) => {
            guardarFila(editandoSonido, { rotulo: n || null });
            setEditandoSonido(null);
          }}
        />
      )}
      {adentro && !soloRejilla && !participante && (menusArriba && document.getElementById('pz-nav-programa')
        ? createPortal(
            // En la barra de menús de arriba: la lista se abre fija bajo su nombre, fuera del
            // escritorio de la caja.
            <EscritorioCtx.Provider value={{ ventanas: null, menus: null }}>
              <MenuPrograma menus={menusVistos} />
            </EscritorioCtx.Provider>,
            document.getElementById('pz-nav-programa')!,
          )
        : <MenuPrograma menus={menusVistos} />)}
      {panel && adentro && (
        <VentanaFlotante
          titulo={panel === 'opciones' ? tr('ritmo_m_opciones', 'Opciones') : panel === 'azar' ? tr('ritmo_azar_titulo', 'Azar') : tr('ritmo_m_atajos', 'Atajos de teclado')}
          alCerrar={() => setPanel(null)}
          clase={panel === 'opciones' ? 'cr_flotante_opciones' : panel === 'azar' ? 'cr_flotante_opciones cr_flotante_azar' : 'cr_flotante_atajos'}
          ancho={panel === 'opciones' ? 320 : panel === 'azar' ? 360 : 640}
          // El azar vuela por la página, fuera de la caja (JP, 2026-10-07), como la de la fila.
          libre={panel === 'azar'}
        >
          {panel === 'azar' ? (
            <PanelAzar cfg={cfgBase} disabled={!puedeTocar} guardarCaja={guardarCaja} />
          ) : panel === 'opciones' ? (
            <div className="cr_dlg_cuerpo cr_opciones">
              {(
                [
                  ['swing', 'ritmo_swing', 'Swing (50 = derecho)', 50, 75],
                  ['normal', 'ritmo_normal', 'Volumen del golpe (%)', 0, 100],
                  ['acento', 'ritmo_acento', 'Volumen del acento (%)', 0, 100],
                ] as const
              ).map(([clave, t, def, min, max]) => (
                <label key={clave} className="cr_campo">
                  <span>{tr(t, def)}</span>
                  <CampoNumero flechas valor={cfg[clave]} min={min} max={max} disabled={!puedeTocar} alCambiar={(v) => guardarCaja({ [clave]: v })} />
                </label>
              ))}
              {gruposFilas && (
                <label className="cr_campo cr_campo_juntas">
                  <span>{tr('ritmo_juntas', 'Las cajas de adentro, todas juntas (si no, una tras otra)')}</span>
                  <input type="checkbox" checked={cfg.juntas === true} disabled={!puedeTocar} onChange={(e) => guardarCaja({ juntas: e.target.checked })} />
                </label>
              )}
            </div>
          ) : (
            <div className="cr_dlg_cuerpo cr_atajos">
              {ATAJOS.map(([ts, defs, filasAt]) => (
                <table key={ts}>
                  <caption>{tr(ts, defs)}</caption>
                  <tbody>
                    {filasAt.map(([k, t, def]) => (
                      <tr key={k}>
                        <th>
                          <kbd>{k}</kbd>
                        </th>
                        <td>{tr(t, def)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
          )}
        </VentanaFlotante>
      )}
      {/* EL BROWSER, PEGADO A LA IZQUIERDA (JP, 2026-09-25: «no es una ventana sino un panel
          siempre pegado»), como el de FL: desde la barra hasta abajo, con su ancho. Debajo de
          todas las ventanas. */}
      {adentro && !soloRejilla && verNavegador && hayServidor() &&
        (
          <>
            <div className="cr_navegador_panel cr_navegador_pegado" style={{ left: hueco, top: escArriba + hueco, bottom: hueco, width: anchoNav, zIndex: PANEL }}>
              <div className="cr_navegador_barra">
                <i className="bi bi-folder2-open"></i>
                <span className="cr_navegador_titulo">{tr('ritmo_navegador', 'Browser')}</span>
                <button type="button" className="in_boton in_cerrar cr_rack_cerrar" title={tr('cerrar', 'Cerrar')} onClick={() => setVerNavegador(false)}>
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>
              <div className="cr_navegador_cuerpo">
                <NavegadorCaja
                  idCaja={idCaja || 0}
                  patrones={cfg.patrones}
                  traer={puedeTocar ? traerFilas : undefined}
                  nuevoPatron={(id, nombre) => guardarCaja({ patrones: [...cfg.patrones, { id, nombre }], patron: id })}
                  filas={filas}
                  guardarFila={guardarFilaBase}
                />
              </div>
              <span className="cr_navegador_ancho" onPointerDown={estirarNav} title={tr('ritmo_rack_ancho', 'Arrastre para cambiar el ancho')} />
            </div>
          </>
        )}
      {!soloRejilla && (
        <div className="cr_barra">
          {ventana && !adentro && <NombreVentana nombre={ventana.nombre} />}
          {/* EL VOLUMEN DE LA CAJA ENTERA (JP, 2026-09-24): después del mixer y antes del
              volumen del video, si la caja lo acompaña. */}
          <Perilla
            valor={cfg.volumen}
            min={0}
            max={100}
            defecto={100}
            disabled={!puedeTocar}
            clase="cr_vol_caja"
            alternar={0}
            titulo={tr('ritmo_volumen_caja', 'Volumen de la caja')}
            texto={(v) => `${v}%`}
            alCambiar={(v) => guardarCaja({ volumen: v })}
          />
          {/* PAT / SONG, como en FL: suena el patrón a la vista o la playlist. */}
          <button
            type="button"
            className={`cr_modo${cfg.modo === 'song' ? ' cr_modo_song' : ''}`}
            title={tr('ritmo_modo', 'PAT: suena el patrón · SONG: suena la playlist')}
            disabled={!puedeTocar}
            onClick={() => guardarCaja({ modo: cfg.modo === 'song' ? 'pat' : 'song' })}
          >
            {adentro ? (cfg.modo === 'song' ? 'SONG' : 'PAT') : cfg.modo === 'song' ? 'S' : 'P'}
          </button>
          {sigueA ? (
            <span className={`cr_play cr_sigue${sonando ? ' cr_play_on' : ''}`} title={tr('ritmo_sigue', 'Suena con el video: la lleva su reproductor')}>
              <i className="bi bi-link-45deg"></i>
            </span>
          ) : (
            <>
              <button
                type="button"
                className={`cr_play${sonando ? ' cr_play_on' : ''}${cargando ? ' cr_cargando' : ''}`}
                title={cargando ? tr('ritmo_cargando', 'Bajando los sonidos…') : sonando ? (adentro ? tr('ritmo_pausa', 'Pausa') : tr('ritmo_parar', 'Parar')) : tr('ritmo_tocar', 'Tocar')}
                onClick={adentro ? alternar : tocarOParar}
                disabled={filas.length === 0 || cargando}
              >
                <span className="pz-i cr_play_icono" data-icono={sonando ? 'pausa' : 'play'} />
              </button>
              {adentro && (
              <button
                type="button"
                className="cr_stop"
                title={tr('ritmo_stop', 'Parar y volver al comienzo')}
                onClick={detener}
                disabled={filas.length === 0}
              >
                <span className="cr_stop_icono" />
              </button>
              )}
            </>
          )}
          {puedeTocar && !sigueA && (
            <button
              type="button"
              className={`cr_rec${grabando ? ' cr_rec_on' : ''}`}
              title={tr('ritmo_grabar', 'Grabar tocando: con la caja andando, oír una fila (o su tecla 1–9) enciende el paso más cercano')}
              onClick={alternarGrabar}
              disabled={filas.length === 0}
            >
              <i className="bi bi-record-fill"></i>
            </button>
          )}
          <label className="cr_campo" title={tr('ritmo_bpm', 'Tempo (bpm)')}>
            <CampoNumero flechas valor={bpmVivo ?? cfg.bpm} min={20} max={300} clase={`cr_bpm${bpmVivo !== undefined ? ' cr_bpm_azar' : ''}`} disabled={!puedeTocar} alCambiar={(v) => guardarCaja({ bpm: v })} />
            {adentro && <span>bpm</span>}
          </label>
          {puedeTocar && (
            <button type="button" className="cr_tap" title={tr('ritmo_tap', 'Tap: marcar el tempo con varios toques')} onClick={tap}>
              {adentro ? 'tap' : 'T'}
            </button>
          )}
          {(puedeTocar || cfg.azar.activo) && !sigueA && <BotonAzar cfg={cfg} adentro={adentro} disabled={!puedeTocar} guardarCaja={guardarCaja} />}
          {!adentro && <ElegirPatron completo={false} cfg={cfg} filas={filas} disabled={!puedeTocar} guardarCaja={guardarCaja} guardarFilaBase={guardarFilaBase} />}
          {!adentro && pasosYFigura}
          {adentro && (
            <>
              <RelojCaja sonando={sonando} segundos={segundos} titulo={tr('ritmo_reloj', 'Tiempo (minutos:segundos:centésimas)')} />
              <MedidorCaja sonando={sonando} analizadores={() => motor.current!.medidor()} titulo={tr('ritmo_medidor', 'Lo que sale de la caja')} />
            </>
          )}
          {adentro && <ElegirPatron completo cfg={cfg} filas={filas} disabled={!puedeTocar} guardarCaja={guardarCaja} guardarFilaBase={guardarFilaBase} />}
          <span className="cr_ventanas">
            {adentro && hayServidor() && boton('cr_mixer', tr('ritmo_navegador', 'Browser'), 'bi-folder2-open', () => setVerNavegador((v) => !v), false, verNavegador)}
            {boton('cr_mixer', tr('ritmo_playlist', 'Playlist'), 'bi-view-list', adentro ? alternarPlaylist : () => turnar('playlist'), false, adentro ? verPlaylist : panelAfuera === 'playlist')}
            {boton(
              'cr_mixer',
              tr('ritmo_rack', 'Channel rack'),
              'bi-grid-3x3-gap',
              () => (adentro ? setVerRack((v) => !v) : setPanelAfuera('rack')),
              false,
              adentro ? verRack : panelAfuera === 'rack',
            )}
            {/* SOLO LECTURA: no se abre nada (JP, 2026-09-24): ni el mixer, ni el panel de una
                fila, ni el piano roll, ni el panel de un instrumento. Se escucha con el play. */}
            {fuenteMezclador &&
              avanzado &&
              boton('cr_mixer', tr('ritmo_mixer', 'Mixer'), 'bi-sliders', () => (adentro ? (dialogoAbierto('ventana_mixer') ? cerrarDialogo('ventana_mixer') : abrirMezclador(fuenteMezclador)) : turnar('mixer')), false, !adentro && panelAfuera === 'mixer')}
              {/* LA VENTANITA DEL VIDEO (JP, 2026-10-08: «una ventanita más, como el mixer»). */}
              {conVideo && boton('cr_mixer cr_ver_video', tr('ritmo_video', 'Video'), 'bi-camera-video-fill', () => ponerVerVideo(!verVideo), false, verVideo)}
            {claveRollo &&
              puedeTocar &&
              adentro &&
              boton(
                'cr_mixer',
                hElegida ? tr('ritmo_rollo_elegida', 'Piano roll de la fila elegida') : tr('ritmo_rollo_sin', 'Piano roll: primero elija una fila (clic en su nombre)'),
                'bi-music-note-list',
                () => hElegida && (adentro ? (dialogoAbierto('ventana_pianoroll') ? cerrarDialogo('ventana_pianoroll') : abrirRollo(hElegida)) : panelAfuera === 'rollo' ? setPanelAfuera('rack') : abrirRolloAqui(hElegida)),
                !hElegida,
                !adentro && panelAfuera === 'rollo',
              )}
            {!adentro && !enCompleja && agregarSampler && boton('cr_mixer', tr('ritmo_sampler', 'Agregar un sampler: un sonido como fila'), 'bi-file-earmark-music', agregarSampler)}
            {!adentro && !enCompleja && agregarInstrumento && boton('cr_mixer', tr('ritmo_instrumento', 'Agregar un instrumento como fila'), 'bi-music-note-beamed', agregarInstrumento)}
          </span>
          {jugado && (
            <button type="button" className="cr_juego" title={tr('ritmo_juego_base', 'Lo que se toca acá lo ven todos, pero no cambia la caja: volver a como está')} onClick={volverAGuardada}>
              ↺
            </button>
          )}
          {ventana && !adentro && <BotonesVentana alMinimizar={ventana.alMinimizar} alCerrar={ventana.alCerrar} />}
        </div>
      )}
      {/* EL CHANNEL RACK: adentro es su propia ventana (se cierra y se abre desde la barra),
          con los pasos y la figura en su barra de título. */}
      {trackerAfuera && panelAfuera === 'rack' ? (
        <div className="tk_afuera tk_ventana">
          <Tracker
            filas={filas}
            cfg={cfg}
            puedeTocar={puedeTocar}
            motor={motor.current!}
            sonando={sonando}
            ahora={ahora}
            crudo={crudo}
            guardarCaja={guardarCaja}
            guardarColumna={guardarColumnaTracker}
            nombreDe={nombreParaTracker}
          />
        </div>
      ) : conTracker && !enCompleja ? (
        verRack &&
        esc &&
        createPortal(
          <div className="caja_ritmos cr_adentro cr_portal tk_portal">
            <div className="tk_ventana">
              <div className="tk_ventana_barra">
                <span className="tk_ventana_titulo">{perilla('--pz-nombre-tracker') || 'Tracker'}{titulo ? ` — ${titulo}` : ''}</span>
                <button type="button" className="in_boton in_cerrar cr_rack_cerrar" title={tr('cerrar', 'Cerrar')} onClick={() => setVerRack(false)}>
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>
              <Tracker
                filas={filas}
                cfg={cfg}
                puedeTocar={puedeTocar}
                motor={motor.current!}
                sonando={sonando}
                ahora={ahora}
                crudo={crudo}
                guardarCaja={guardarCaja}
                guardarColumna={guardarColumnaTracker}
                nombreDe={nombreParaTracker}
              />
            </div>
          </div>,
          esc,
        )
      ) : adentro && !soloRejilla ? (
        verRack && esc && createPortal(
          <div className="caja_ritmos cr_adentro cr_portal">
          <div
            ref={(el) => {
              if (el && !el.dataset.pzAbierto) {
                el.dataset.pzAbierto = '1';
                instalarFrente();
                alFrente(el);
              }
            }}
            className="cr_rack cr_rack_volando cr_rack_suelto"
            style={{ left: (posRack || rackPorDefecto).x, top: (posRack || rackPorDefecto).y, ...(anchoRack ? { width: anchoRack } : {}) }}
          >
            {/* EL ANCHO, desde el borde derecho (JP, 2026-09-25: «agrandar y achicar»). */}
            <span className="cr_rack_ancho" onPointerDown={estirarRack} title={tr('ritmo_rack_ancho', 'Arrastre para cambiar el ancho')} />
            <div className="cr_rack_barra" onPointerDown={arrastrarRack} title={tr('ritmo_rack_mover', 'Arrastre para mover el channel rack')}>
              <i className="bi bi-grid-3x3-gap"></i>
              <span className="cr_rack_titulo">{tr('ritmo_rack', 'Channel rack')}</span>
              {pasosYFigura}
              {agregarSampler && boton('cr_mixer', tr('ritmo_sampler', 'Agregar un sampler: un sonido como fila'), 'bi-file-earmark-music', agregarSampler)}
              {agregarInstrumento && boton('cr_mixer', tr('ritmo_instrumento', 'Agregar un instrumento como fila'), 'bi-music-note-beamed', agregarInstrumento)}
              {grabarFila && boton('cr_mixer cr_grabar_fila', tr('ritmo_grabar_sonido', 'Grabar un sonido como fila'), 'bi-mic-fill', () => setGrabarTipo('sonido'))}
              {grabarFila && boton('cr_mixer cr_grabar_fila', tr('ritmo_grabar_video', 'Grabar un video como fila'), 'bi-camera-video-fill', () => setGrabarTipo('video'))}
              <button type="button" className="in_boton in_cerrar cr_rack_cerrar" title={tr('cerrar', 'Cerrar')} onClick={() => setVerRack(false)}>
                <i className="bi bi-x-lg"></i>
              </button>
            </div>
            {rejilla}
          </div>
          </div>,
          esc,
        )
      ) : soloRejilla ? (
        rejilla
      ) : panelAfuera === 'mixer' && fuenteMezclador ? (
        <div className="cr_panel_afuera cr_panel_mixer">
          <Mezclador propia={fuenteMezclador} />
        </div>
      ) : panelAfuera === 'playlist' ? (
        <div className="cr_panel_afuera">{playlist}</div>
      ) : panelAfuera === 'rollo' && rolloElegida ? (
        <div className="cr_panel_afuera cr_panel_rollo">
          <PianoRoll propia={rolloElegida} />
        </div>
      ) : (
        rejilla
      )}
      {/* LA PLAYLIST, adentro: una ventana aparte (`#ventana_playlist`). */}
      {nodoPlaylist && createPortal(playlist, nodoPlaylist)}
      {/* Fuera de Pizarrita la página no trae esa ventana: es una de las que vuelan en el escritorio de la caja. */}
      {adentro && !soloRejilla && !nodoPlaylist && verPlaylist && (
        <VentanaFlotante titulo={tr('ritmo_playlist', 'Playlist')} clase="cr_flotante_playlist" ancho={760} agrandable alCerrar={() => setVerPlaylist(false)}>
          {playlist}
        </VentanaFlotante>
      )}
      {adentro && !soloRejilla && (
        <div
          className="cr_escritorio"
          ref={setEsc}
          style={{ top: escArriba + hueco, left: verNavegador ? 2 * hueco + anchoNav : hueco, right: hueco, bottom: hueco }}
        />
      )}
    </div>
    </EscritorioCtx.Provider>
  );
}

// LA CAJA PEGADA A UN VIDEO, VISTA DESDE AFUERA: solo sonido, sin tarjeta —como
// `AudioPegado`—. El video se compone y la caja lo acompaña dando vueltas; adentro del
// video la caja sí tiene tarjeta y es ESA la que sigue (`sigueA`), no esta.
export function RitmoPegado({ padre, filas, cfg }: { padre: string; filas: IdeaData[]; cfg: ConfigRitmo }) {
  const motor = useRef<MotorRitmo | null>(null);
  if (!motor.current) motor.current = new MotorRitmo();
  const filasMotor = useMemo(() => filas.map((h) => filaMotor(h, cfg)), [filas, cfg]);
  useEffect(() => {
    motor.current?.poner(filasMotor, cfg);
  }, [filasMotor, cfg]);
  useEffect(() => {
    const m = motor.current!;
    return () => m.soltar();
  }, []);
  useSeguirRitmo(padre, motor.current!, true);
  return null;
}

// LA CAJA ANCLADA A UN VIDEO, VISTA DESDE AFUERA: solo sonido, mientras el marcador
// esté vivo (como `NotaAnclada`, pero con motor en vez de elemento).
export function RitmoMarcador({ filas, cfg, activo }: { filas: IdeaData[]; cfg: ConfigRitmo; activo: boolean }) {
  const motor = useRef<MotorRitmo | null>(null);
  if (!motor.current) motor.current = new MotorRitmo();
  const filasMotor = useMemo(() => filas.map((h) => filaMotor(h, cfg)), [filas, cfg]);
  useEffect(() => {
    motor.current?.poner(filasMotor, cfg);
  }, [filasMotor, cfg]);
  useEffect(() => {
    const m = motor.current!;
    if (activo && !m.sonando) m.iniciar();
    else if (!activo && m.sonando) m.parar();
  }, [activo]);
  useEffect(() => {
    const m = motor.current!;
    return () => m.soltar();
  }, []);
  return null;
}
