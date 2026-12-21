// LA CAJA DE RITMOS, OÍR Y TECLADO: oír una fila, copiar y pegar filas, el espacio y grabar con
// el teclado del computador (salió de CajaRitmos.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef } from 'react';
import { PRIORIDAD, useTeclas } from '../comun/teclado';
import type { IdeaData } from '../idea/types';
import { TECLAS_PC, BASE_PC } from './PianoRoll';
import {
  MotorRitmo,
  type Nota,
  conGolpe,
  golpeEn,
  type ConfigRitmo
} from './ritmoAudio';
import { configFila, filaMotor, notasDePasos } from './cajaDatos';
import { portapapelesFila, cajaActiva, OTROS_CON_TECLAS, AccionFila } from './cajaDatos';

export interface EntraTecladoCaja {
  motor: React.MutableRefObject<MotorRitmo | null>;
  cfg: ConfigRitmo;
  grabando: boolean;
  puedeTocar: boolean;
  guardarFila: (h: IdeaData, patch: Record<string, unknown>) => void;
  tocarPaso: (paso: number) => void;
  filaElegidaRef: React.MutableRefObject<string | null>;
  filasRef: React.MutableRefObject<IdeaData[]>;
  cfgRef: React.MutableRefObject<ConfigRitmo>;
  reordenarRef: React.MutableRefObject<((ideas: number[]) => void) | undefined>;
  guardarFilaRef: React.MutableRefObject<(h: IdeaData, patch: Record<string, unknown>) => void>;
  setDestello: React.Dispatch<React.SetStateAction<string | null>>;
  yoCaja: React.MutableRefObject<{}>;
  setFilaElegida: React.Dispatch<React.SetStateAction<string | null>>;
  filaElegida: string | null;
  adentro: boolean | undefined;
  compacta: boolean | undefined;
  sigueA: string | undefined;
  alternarRef: React.MutableRefObject<() => void>;
  tocarOPararRef: React.MutableRefObject<() => void>;
  soloRejilla: boolean | undefined;
}

export function useTecladoCaja(p: EntraTecladoCaja) {
  const { motor, cfg, grabando, puedeTocar, guardarFila, tocarPaso, filaElegidaRef, filasRef, cfgRef, reordenarRef, guardarFilaRef, setDestello, yoCaja, setFilaElegida, filaElegida, adentro, compacta, sigueA, alternarRef, tocarOPararRef, soloRejilla } = p;
  const oir = (h: IdeaData) => {
    const m = motor.current!;
    const f = filaMotor(h, cfg);
    m.tocar(f);
    if (grabando && m.sonando && puedeTocar) {
      const { largo, patron } = configFila(h, cfg.pasos, cfg.patron);
      const p = ((m.pasoCercano() % largo) + largo) % largo;
      if (golpeEn(patron, p) === '-') {
        guardarFila(h, { patron: conGolpe(patron, p, 'x', largo) });
        tocarPaso(p);
      }
    }
  };

  // LO QUE SE LE HACE A LA FILA ELEGIDA (JP, 2026-09-24, como en el Channel Rack de FL): lo
  // usan el teclado y el menú Editar. Copiar, cortar y pegar llevan SOLO el ritmo —las notas
  // del piano roll si las tiene, si no el patrón de pasos, y el largo— (ver
  // `portapapelesFila`); correr mueve el ritmo un paso (lo que se sale por un lado entra por
  // el otro); subir y bajar reordenan las filas.
  const accionFila = (a: AccionFila): void => {
    if (!puedeTocar) return;
    const llave = filaElegidaRef.current;
    const lista = filasRef.current;
    const i = lista.findIndex((x) => `${x.superior}:${x.idea}` === llave);
    if (i < 0 || !llave) return;
    const h = lista[i];
    const cfgA = cfgRef.current;
    if (a === 'subir' || a === 'bajar') {
      const j = i + (a === 'subir' ? -1 : 1);
      if (j < 0 || j >= lista.length || !reordenarRef.current) return;
      const ids = lista.map((x) => Number(x.idea));
      [ids[i], ids[j]] = [ids[j], ids[i]];
      reordenarRef.current(ids);
      return;
    }
    if (a === 'izquierda' || a === 'derecha') {
      const d = a === 'derecha' ? 1 : -1;
      const f = filaMotor(h, cfgA);
      if (f.notas) {
        const L = f.largo;
        const notas = f.notas.map((n) => ({ ...n, i: Math.round((((n.i + d) % L) + L) % L * 1000) / 1000 }));
        guardarFilaRef.current(h, { notas });
      } else {
        const { largo, patron } = configFila(h, cfgA.pasos, cfgA.patron);
        const golpes = Array.from({ length: largo }, (_, p) => golpeEn(patron, (p - d + largo) % largo));
        guardarFilaRef.current(h, { patron: golpes.join(''), largo });
      }
      return;
    }
    if (a === 'copiar' || a === 'cortar') {
      const f = filaMotor(h, cfgA);
      const { largo, patron } = configFila(h, cfgA.pasos, cfgA.patron);
      portapapelesFila.valor = f.notas ? { notas: f.notas.map((n) => ({ ...n })), largo: f.largo } : { patron, largo };
      // CORTAR (Ctrl+X, como en FL): lo copia y deja la fila en blanco.
      if (a === 'cortar') guardarFilaRef.current(h, f.notas ? { notas: [] } : { patron: '-'.repeat(largo) });
    } else {
      if (!portapapelesFila.valor) return;
      const c = portapapelesFila.valor;
      guardarFilaRef.current(h, c.notas ? { notas: c.notas.map((n) => ({ ...n })), largo: c.largo } : { patron: c.patron, largo: c.largo, notas: null });
    }
    setDestello(llave);
    window.setTimeout(() => setDestello((d) => (d === llave ? null : d)), 350);
  };
  const accionFilaRef = useRef(accionFila);
  accionFilaRef.current = accionFila;

  // El teclado sobre la fila elegida: ↑ ↓ eligen la de arriba o la de abajo; Alt+↑ ↓ la mueven;
  // Ctrl+Shift+← → corren su ritmo; Ctrl+C / X / V copian, cortan y pegan. Esc suelta la
  // elección.
  // (Por el despachador de teclas, teclado.ts, como programa activo: antes, Esc soltaba la fila Y
  // ADEMÁS la tarjeta —o salía de la pizarrita—, y ↑ ↓ elegían la fila Y la tarjeta de al lado.)
  useTeclas(
    PRIORIDAD.programa,
    (e) => {
      if (cajaActiva.valor !== yoCaja.current) return undefined;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return undefined;
      if (el && el.closest?.('.pr, #ventana_plugin, #ventana_mixer')) return undefined;
      if (e.key === 'Escape') {
        setFilaElegida(null);
        return 'hecho';
      }
      const lista = filasRef.current;
      const i = lista.findIndex((x) => `${x.superior}:${x.idea}` === filaElegida);
      if (i < 0) return undefined;
      const ctrl = e.ctrlKey || e.metaKey;
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !ctrl && !e.shiftKey) {
        if (e.altKey) {
          accionFilaRef.current(e.key === 'ArrowUp' ? 'subir' : 'bajar');
          return 'hecho';
        }
        const j = i + (e.key === 'ArrowUp' ? -1 : 1);
        if (j >= 0 && j < lista.length) setFilaElegida(`${lista[j].superior}:${lista[j].idea}`);
        return 'hecho';
      }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && ctrl && e.shiftKey && !e.altKey) {
        accionFilaRef.current(e.key === 'ArrowRight' ? 'derecha' : 'izquierda');
        return 'hecho';
      }
      if (!ctrl || e.altKey) return undefined;
      const k = e.key.toLowerCase();
      if (k !== 'c' && k !== 'v' && k !== 'x') return undefined;
      // Con un texto elegido en la página, Ctrl+C es copiar ese texto.
      const sel = window.getSelection();
      if (k !== 'v' && sel && !sel.isCollapsed && String(sel).trim()) return undefined;
      accionFilaRef.current(k === 'c' ? 'copiar' : k === 'x' ? 'cortar' : 'pegar');
      return 'hecho';
    },
    !!puedeTocar && !!filaElegida,
  );

  // Las teclas 1–9 tocan la fila de ese número mientras la caja anda —como pads en
  // vivo— y grabando además dejan el golpe. Parada no (pelearían con cualquier texto
  // que se esté escribiendo en el tablero). (Se probó silenciar con los números, como FL, y
  // JP prefirió los pads: 2026-09-24.)
  const oirRef = useRef(oir);
  oirRef.current = oir;
  // (2026-09-25, JP: «los 1–9 nunca me funcionaron»: la tarjeta cortaba la tecla antes de que
  // llegara al documento. Ahora se escucha en la ventana, en captura, y solo la caja activa.)
  const esLaActiva = () => cajaActiva.valor === yoCaja.current || (cajaActiva.valor === null && !!adentro);
  const esLaActivaRef = useRef(esLaActiva);
  esLaActivaRef.current = esLaActiva;
  useEffect(() => {
    if (compacta || sigueA) return;
    const alTeclear = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || !esLaActivaRef.current()) return;
      // En el tracker los números son notas, volúmenes y efectos. Y en otro programa que usa las cifras
      // (la calculadora, la hoja, la terminal, un juego) son de él, aunque esta caja esté activa.
      if (el && el.closest?.('.tk, ' + OTROS_CON_TECLAS)) return;
      const n = Number(e.key);
      if (!(n >= 1 && n <= 9)) return;
      const h = filasRef.current[n - 1];
      if (!h) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      oirRef.current(h);
    };
    window.addEventListener('keydown', alTeclear, true);
    return () => window.removeEventListener('keydown', alTeclear, true);
  }, [compacta, sigueA]);

  // ESPACIO: tocar / pausa (adentro) o tocar / parar (afuera), como en FL (JP, 2026-09-25).
  const espacioRef = useRef<() => void>(() => undefined);
  espacioRef.current = () => (adentro ? alternarRef.current() : tocarOPararRef.current());
  useEffect(() => {
    if (soloRejilla || sigueA || compacta) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (el && el.closest?.(OTROS_CON_TECLAS)) return;
      if (!esLaActivaRef.current() || filasRef.current.length === 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      espacioRef.current();
    };
    window.addEventListener('keydown', alTeclear, true);
    return () => window.removeEventListener('keydown', alTeclear, true);
  }, [soloRejilla, sigueA, compacta]);

  // GRABAR CON EL TECLADO DEL COMPUTADOR (JP, 2026-09-24), como en FL: con el REC puesto y una
  // fila elegida, las filas Z–M y Q–U tocan esa fila (con su sonido, a la altura de la tecla;
  // la Q es el Do central) y, con la caja andando, lo tocado queda como notas de su piano roll:
  // empieza en el paso más cercano y dura lo sostenido (al menos un paso). Una fila de pasos
  // pasa a piano roll con sus golpes como notas en la raíz. Si la fila es mono, una tecla
  // nueva corta la anterior. Con el piano roll abierto manda el suyo.
  useEffect(() => {
    if (!puedeTocar || !grabando) return;
    const sostenidas = new Map<string, { n: number; llave: string; soltar: () => void; inicio: number }>();
    // Lo último guardado por esta grabación, fila por fila: dos notas seguidas no esperan a
    // que la primera vuelva de la base para sumarse.
    const ultimas = new Map<string, Nota[]>();
    const pianoRollAbierto = () => {
      const v = document.getElementById('ventana_pianoroll');
      return !!v && v.getClientRects().length > 0;
    };
    const terminar = (code: string) => {
      const x = sostenidas.get(code);
      if (!x) return;
      sostenidas.delete(code);
      x.soltar();
      if (x.inicio < 0) return;
      const h = filasRef.current.find((y) => `${y.superior}:${y.idea}` === x.llave);
      if (!h) return;
      const f = filaMotor(h, cfgRef.current);
      const largo = f.largo;
      let i = Math.round(((x.inicio % largo) + largo) % largo);
      if (i >= largo) i = 0;
      const ahora = motor.current!.pasoAhora();
      const l = Math.min(largo - i, Math.max(1, Math.round(ahora >= 0 ? ahora - x.inicio : 1)));
      const base = ultimas.get(x.llave) ?? f.notas ?? notasDePasos(f);
      const notas = [...base, { n: x.n, i, l, v: 100 }];
      ultimas.set(x.llave, notas);
      guardarFilaRef.current(h, { notas, largo });
    };
    const abajo = (e: KeyboardEvent) => {
      const llave = filaElegidaRef.current;
      if (cajaActiva.valor !== yoCaja.current || !llave || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (el && el.closest?.('.pr, #ventana_plugin, #ventana_mixer, .tk')) return;
      if (pianoRollAbierto()) return;
      // Los números son de los pads (1–9 tocan la fila de ese número): acá no cuentan, así
      // que la octava de arriba (Q–P) va sin sus sostenidos.
      if (e.code.startsWith('Digit')) return;
      const k = TECLAS_PC[e.code];
      if (k === undefined) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || sostenidas.has(e.code)) return;
      const h = filasRef.current.find((y) => `${y.superior}:${y.idea}` === llave);
      if (!h) return;
      const f = filaMotor(h, cfgRef.current);
      if (!f.poli) for (const c of Array.from(sostenidas.keys())) terminar(c);
      const m = motor.current!;
      const n = BASE_PC + k;
      sostenidas.set(e.code, { n, llave, soltar: m.notaDentro(f, n, 100), inicio: m.sonando ? m.pasoAhora() : -1 });
    };
    const arriba = (e: KeyboardEvent) => {
      if (!sostenidas.has(e.code)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      terminar(e.code);
    };
    window.addEventListener('keydown', abajo, true);
    window.addEventListener('keyup', arriba, true);
    return () => {
      window.removeEventListener('keydown', abajo, true);
      window.removeEventListener('keyup', arriba, true);
      for (const c of Array.from(sostenidas.keys())) terminar(c);
    };
  }, [puedeTocar, grabando]);
  return { oir, accionFila };
}
