// LA CAJA DE RITMOS, INSTRUMENTOS Y PIANO ROLL de cada fila, y las regiones de la vista Arrange
// (salió de CajaRitmos.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { IdeaData } from '../idea/types';
import { leerConfig } from '../idea/types';
import { cerrarPluginSi } from '../audio/Mezclador';
import { leerInstrumento } from './Instrumento';
import { type VistaArrange } from './PlaylistPatrones';
import { cerrarDialogo } from '../../dialogo';
import { abrirPianoRoll, rolloAbierto, usePublicarRollo, type FuenteRollo } from './PianoRoll';
import {
  MotorRitmo,
  type Nota,
  type ConfigRitmo,
  type FilaRitmo
} from './ritmoAudio';
import { esPrestada, filaMotor, notasDePasos, rotuloFila } from './cajaDatos';
import { InspectorLogic } from './cajaPiezas';

export interface EntraInstrumentosCaja {
  guardarIdeaFila: ((h: IdeaData, patch: Record<string, unknown>) => void) | undefined;
  filasRef: React.MutableRefObject<IdeaData[]>;
  pluginVigente: React.MutableRefObject<Map<string, string>>;
  motor: React.MutableRefObject<MotorRitmo | null>;
  llaveRollo: string | undefined;
  llaveCaja: string | undefined;
  cfg: ConfigRitmo;
  filas: IdeaData[];
  puedeTocar: boolean;
  crudo: number;
  sonando: boolean;
  alternarRef: React.MutableRefObject<() => void>;
  guardarFila: (h: IdeaData, patch: Record<string, unknown>) => void;
  grabando: boolean;
  alternarGrabarRef: React.MutableRefObject<() => void>;
  panelAfuera: "rack" | "mixer" | "playlist" | "rollo";
  filaElegida: string | null;
  setPanelAfuera: React.Dispatch<React.SetStateAction<"rack" | "mixer" | "playlist" | "rollo">>;
  setFilaElegida: React.Dispatch<React.SetStateAction<string | null>>;
  adentro: boolean | undefined;
  soloRejilla: boolean | undefined;
  conArrange: boolean;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  avanzado: boolean;
  filasMotor: FilaRitmo[];
}

export function useInstrumentosCaja(p: EntraInstrumentosCaja) {
  const { guardarIdeaFila, filasRef, pluginVigente, motor, llaveRollo, llaveCaja, cfg, filas, puedeTocar, crudo, sonando, alternarRef, guardarFila, grabando, alternarGrabarRef, panelAfuera, filaElegida, setPanelAfuera, setFilaElegida, adentro, soloRejilla, conArrange, guardarCaja, avanzado, filasMotor } = p;
  const cambiarInstrumento = (h: IdeaData, patch: { plugin?: string; estado?: unknown }) => {
    if (!guardarIdeaFila || esPrestada(h)) return;
    const llave = `${h.superior}:${h.idea}`;
    const actual = filasRef.current.find((x) => `${x.superior}:${x.idea}` === llave) || h;
    const cfgI = leerInstrumento(leerConfig(actual.config));
    if (patch.plugin && patch.plugin !== cfgI.plugin) {
      pluginVigente.current.set(llave, patch.plugin);
      cerrarPluginSi(motor.current!.instrumentoDe(llave));
      guardarIdeaFila(actual, { instrumento: { ...cfgI, plugin: patch.plugin, estado: null } });
    } else if (patch.estado !== undefined) {
      guardarIdeaFila(actual, { instrumento: { ...cfgI, estado: patch.estado } });
    }
  };

  // EL PIANO ROLL de una fila (ver `PianoRoll.tsx`): lo que la ventana muestra, publicado
  // en cada dibujo mientras esta caja sea la dueña.
  const claveRollo = llaveRollo || llaveCaja;
  const rolloDe = (h: IdeaData, notasYa?: Nota[]): FuenteRollo | null => {
    if (!claveRollo) return null;
    const f = filaMotor(h, cfg);
    const i = filas.indexOf(h);
    return {
      llave: `${claveRollo}|${f.llave}`,
      titulo: rotuloFila(h, i),
      notas: notasYa || f.notas || [],
      largo: f.largo,
      pitch: f.pitch,
      pitchRango: f.pitchRango,
      subdivision: cfg.subdivision,
      puedeTocar,
      crudo,
      sonando,
      alternar: () => alternarRef.current(),
      guardar: (patch) => guardarFila(h, patch),
      oir: (n, v) => motor.current!.tocarNota(filaMotor(h, cfg), n, v),
      sostener: (n, v) => motor.current!.notaDentro(filaMotor(h, cfg), n, v),
      poli: !!f.poli,
      grabando,
      alternarGrabar: () => alternarGrabarRef.current(),
      pasoAhora: () => motor.current!.pasoAhora(),
      bpm: cfg.bpm,
    };
  };
  usePublicarRollo(claveRollo, (llaveFila) => {
    const h = filas.find((x) => `${x.superior}:${x.idea}` === llaveFila);
    return h ? rolloDe(h) : null;
  });
  // Abrir el piano roll de una fila. Si todavía no tiene notas, sus pasos pasan a serlo,
  // en la raíz: golpe = un paso, sostenido = la corrida, acento = más fuerte.
  const abrirRollo = (h: IdeaData, forzar = false) => {
    // Su botón de nuevo, con el piano roll de esa fila a la vista: se cierra.
    const v = document.getElementById('ventana_pianoroll');
    if (!forzar && v && v.getClientRects().length > 0 && claveRollo && rolloAbierto() === `${claveRollo}|${h.superior}:${h.idea}`) {
      cerrarDialogo('ventana_pianoroll');
      return;
    }
    const f = filaMotor(h, cfg);
    let notas = f.notas;
    if (!notas) {
      notas = notasDePasos(f);
      if (puedeTocar) guardarFila(h, { notas, largo: f.largo });
    }
    const fuente = rolloDe(h, notas);
    if (fuente) abrirPianoRoll(fuente);
  };
  // Afuera el piano roll se abre en la tarjeta, en el lugar del channel rack.
  const abrirRolloAqui = (h: IdeaData, forzar = false) => {
    if (!forzar && panelAfuera === 'rollo' && filaElegida === `${h.superior}:${h.idea}`) {
      setPanelAfuera('rack');
      return;
    }
    const f = filaMotor(h, cfg);
    if (!f.notas && puedeTocar) guardarFila(h, { notas: notasDePasos(f), largo: f.largo });
    setFilaElegida(`${h.superior}:${h.idea}`);
    setPanelAfuera('rollo');
  };

  // LAS REGIONES DE LA VISTA ARRANGE (PizarritOS 8, ver `PlaylistPatrones.tsx`): lo de cada
  // fila en cada patrón, como notas (los pasos, en C5). Abrir una región es abrir el piano
  // roll de esa fila en ese patrón: si el patrón no es el que se está viendo, primero se
  // cambia y el piano roll se abre cuando la caja ya lo tiene puesto.
  const abrirRegion = (h: IdeaData) => (adentro || soloRejilla ? abrirRollo(h, true) : abrirRolloAqui(h, true));
  const [rolloPendiente, setRolloPendiente] = useState<{ llave: string; pid: number } | null>(null);
  const abrirRegionRef = useRef(abrirRegion);
  abrirRegionRef.current = abrirRegion;
  useEffect(() => {
    if (!rolloPendiente || cfg.patron !== rolloPendiente.pid) return;
    const h = filas.find((x) => `${x.superior}:${x.idea}` === rolloPendiente.llave);
    setRolloPendiente(null);
    if (h) abrirRegionRef.current(h);
  }, [rolloPendiente, cfg.patron, filas]);
  const abrirDesdeArrange = useRef<(f: number, pid: number) => void>(() => undefined);
  const vistaArrange = useMemo((): VistaArrange | undefined => {
    if (!conArrange) return undefined;
    const cache = new Map<string, { notas: Nota[]; largo: number } | null>();
    return {
      pistas: filas.map((h, i) => ({ llave: `${h.superior}:${h.idea}`, nombre: rotuloFila(h, i) })),
      region: (f, pid) => {
        const k = `${f}:${pid}`;
        const ya = cache.get(k);
        if (ya !== undefined) return ya;
        const h = filas[f];
        let r: { notas: Nota[]; largo: number } | null = null;
        if (h) {
          const m = filaMotor(h, { ...cfg, patron: pid });
          const notas = m.notas ?? notasDePasos(m);
          if (notas.length > 0) r = { notas, largo: m.largo };
        }
        cache.set(k, r);
        return r;
      },
      abrir: (f, pid) => abrirDesdeArrange.current(f, pid),
    };
  }, [conArrange, filas, cfg]);
  abrirDesdeArrange.current = (f: number, pid: number) => {
    const h = filas[f];
    if (!h || !claveRollo || !puedeTocar) return;
    if (cfg.patron !== pid) {
      guardarCaja({ patron: pid });
      setRolloPendiente({ llave: `${h.superior}:${h.idea}`, pid });
    } else abrirRegion(h);
  };

  // El inspector de la vista Arrange, con la fila elegida (la misma que usan el Matrix y
  // los menús).
  const iFilaElegida = filas.findIndex((x) => `${x.superior}:${x.idea}` === filaElegida);
  const vistaArrangeCompleta: VistaArrange | undefined = vistaArrange && {
    ...vistaArrange,
    elegida: iFilaElegida,
    elegir: (f) => {
      const h = filas[f];
      if (h) setFilaElegida(`${h.superior}:${h.idea}`);
    },
    inspector: (f, b) => (
      <InspectorLogic
        h={filas[f] || null}
        indice={f}
        cfg={cfg}
        bloque={b}
        puedeTocar={avanzado}
        guardar={(h, patch) => guardarFila(h, patch)}
      />
    ),
  };

  // EL ALTO DE UNA CELDA, para que la miniatura de una fila con piano roll mida lo mismo
  // que las filas de pasos (JP, 2026-09-24: «crece y se ve mal»). Las celdas son cuadradas
  // y su lado depende del ancho de la caja: se mide la primera que haya y se deja en
  // `--cr_alto_celda` (sin ninguna, queda el valor de la hoja de estilo).
  const rejillaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rejillaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const medir = () => {
      const celda = el.querySelector('.cr_celda') as HTMLElement | null;
      if (celda && celda.offsetHeight > 0) el.style.setProperty('--cr_alto_celda', `${celda.offsetHeight}px`);
      else el.style.removeProperty('--cr_alto_celda');
    };
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    medir();
    return () => ro.disconnect();
  });
  const filasMotorRef = useRef(filasMotor);
  filasMotorRef.current = filasMotor;

  // El motor toma lo nuevo en cada dibujo, sin reiniciar: encender un paso mientras
  // suena se oye en la próxima vuelta, como en una caja de verdad.
  useEffect(() => {
    motor.current?.poner(filasMotor, cfg);
  }, [filasMotor, cfg]);
  // EL MODO SONG: la playlist, con las filas de cada patrón (ver `ponerCancion`).
  useEffect(() => {
    const m = motor.current!;
    if (cfg.modo !== 'song' || cfg.playlist.length === 0) {
      m.ponerCancion(null);
      return;
    }
    const porPatron = new Map<number, FilaRitmo[]>();
    for (const pt of cfg.patrones) porPatron.set(pt.id, filas.map((h) => filaMotor(h, { ...cfg, patron: pt.id })));
    m.ponerCancion(cfg.playlist.map((b) => ({ inicio: b.inicio, largo: b.largo, filas: porPatron.get(b.p) || [] })));
  }, [filas, cfg]);
  return { cambiarInstrumento, claveRollo, rolloDe, abrirRollo, abrirRolloAqui, vistaArrangeCompleta, rejillaRef, filasMotorRef };
}
