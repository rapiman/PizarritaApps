// LA CAJA DE RITMOS, LOS PANELES: afuera se turnan en la tarjeta; adentro el channel rack vuela
// (salió de CajaRitmos.tsx el 2026-10-05).

import type * as React from 'react';
import type { GrabarPerillas } from './autoCaja';
import type { Vigia } from './grabarCurvas';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { IdeaData } from '../idea/types';
import { leerConfig } from '../idea/types';
import { tr } from '../../traducir';
import { interaccion } from '../comun/interaccion';
import { usePublicarMezclador, type FuenteMezclador } from '../audio/Mezclador';
import { abrirPlugin, pluginVisible } from '../audio/Mezclador';
import { leerInstrumento } from './Instrumento';
import { cargarCatalogo, type InstanciaWam } from '../audio/wam';
import { hayServicio, pedirServicio, SERVICIO } from '../anfitrion/servicios';
import { enEscritorio, adoptarDialogos } from '../comun/escritorio';
import { cerrarDialogo } from '../../dialogo';
import {
  MotorRitmo,
  type ConfigRitmo,
  type FilaRitmo
} from './ritmoAudio';
import { PRESETS_MAX, type PresetCaja } from './ritmoConfig';
import { esPrestada, filaMotor, rotuloFila } from './cajaDatos';
import { guardarDisposicion, ideaDeLlave, leerDisposicion } from '../comun/disposicion';

export interface EntraPanelesCaja {
  grabarPerillas: GrabarPerillas; // grabar las perillas del mixer como curvas (grabarCurvas.ts)
  grabarPlugins: {
    efecto: (canal: number | 'master', ranura: number, plugin: string, inst: InstanciaWam) => Vigia;
    instrumento: (llave: string, plugin: string, inst: InstanciaWam) => Vigia;
  };
  enCompleja: boolean;
  conArrange: boolean;
  cfg: ConfigRitmo;
  llaveCaja: string | undefined;
  llaveRollo: string | undefined;
  esc: HTMLDivElement | null;
  guardarFila: (h: IdeaData, patch: Record<string, unknown>) => void;
  filaElegida: string | null;
  reordenarFilas: ((ideas: number[]) => void) | undefined;
  filas: IdeaData[];
  titulo: string | undefined;
  puedeTocar: boolean;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  motor: React.MutableRefObject<MotorRitmo | null>;
  pluginVigente: React.MutableRefObject<Map<string, string>>;
  guardarIdeaFila: ((h: IdeaData, patch: Record<string, unknown>) => void) | undefined;
  filasRef: React.MutableRefObject<IdeaData[]>;
}

export function usePanelesCaja(p: EntraPanelesCaja) {
  const { enCompleja, conArrange, cfg, llaveCaja, llaveRollo, esc, guardarFila, filaElegida, reordenarFilas, filas, titulo, puedeTocar, guardarCaja, motor, pluginVigente, guardarIdeaFila, filasRef, grabarPerillas, grabarPlugins } = p;
  const conPistasAfuera = enCompleja && conArrange && cfg.playlist.length > 0;
  const [panelAfuera, setPanelAfuera] = useState<'rack' | 'mixer' | 'playlist' | 'rollo'>(conPistasAfuera ? 'playlist' : 'rack');
  useEffect(() => {
    if (conPistasAfuera) setPanelAfuera('playlist');
  }, [conPistasAfuera]);
  // ADENTRO EL CHANNEL RACK VUELA (JP, 2026-09-25): se arrastra por su barra y se recuerda dónde
  // quedó (en este navegador).
  // En coordenadas de la PANTALLA (2026-09-25): el rack se cuelga del cuerpo de la página para
  // poder pasar adelante de las otras ventanas (ver frente.ts). Llave nueva: la vieja medía
  // desde la caja.
  const llavePos = { idea: llaveCaja || llaveRollo || '' };
  // Desde 2026-10-08 el lugar y el ancho del rack, el ancho del navegador y las ventanas del
  // escritorio son de la caja (disposicion.ts), iguales para todos.
  const ideaCaja = ideaDeLlave(llaveCaja || llaveRollo);
  const [posRack, setPosRack] = useState<{ x: number; y: number } | null>(() => {
    try {
      const o = leerDisposicion<{ x: number; y: number } | null>(ideaCaja, 'ritmo.rackPos', null, ['ritmo', 'rackPos', llavePos.idea]);
      return o && Number.isFinite(o.x) && Number.isFinite(o.y) ? o : null;
    } catch {
      return null;
    }
  });
  const llaveAncho = { idea: llaveCaja || llaveRollo || '' };
  const [anchoRack, setAnchoRack] = useState<number | null>(() => {
    try {
      const v = leerDisposicion(ideaCaja, 'ritmo.rackAncho', 0, ['ritmo', 'rackAncho', llaveAncho.idea]);
      return v > 0 ? v : null;
    } catch {
      return null;
    }
  });
  // Sin lugar guardado, el rack aparece bajo la barra (y a la derecha del browser si está).
  // Con el browser abierto, el rack no se mete debajo de él: se corre a su derecha.
  const rackPorDefecto = { x: 8, y: 8 };
  // Los diálogos del programa (mixer, piano roll, playlist, plugin) se mudan al escritorio.
  const lugarDialogo = useRef(() => ({ x: 12, y: 12 }));
  lugarDialogo.current = () => ({ x: 40, y: 30 });
  useEffect(() => {
    if (!esc) return;
    return adoptarDialogos(esc, () => lugarDialogo.current(), ideaCaja);
  }, [esc, ideaCaja]);
  const estirarRack = (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0) return;
    const rack = e.currentTarget.parentElement as HTMLElement | null;
    if (!rack) return;
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const w0 = rack.getBoundingClientRect().width;
    let w = w0;
    interaccion.inicio();
    const mover = (ev: PointerEvent) => {
      w = Math.max(360, Math.round(w0 + ev.clientX - x0));
      setAnchoRack(w);
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      interaccion.fin();
      guardarDisposicion(ideaCaja, 'ritmo.rackAncho', w);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };
  const arrastrarRack = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input, select, label, .cr_figura')) return;
    const rack = e.currentTarget.parentElement as HTMLElement | null;
    if (!rack) return;
    e.preventDefault();
    const r0 = rack.getBoundingClientRect();
    const dx = e.clientX - r0.left;
    const dy = e.clientY - r0.top;
    const donde = (ev: PointerEvent) => {
      const p = esc ? enEscritorio(esc, ev.clientX - dx, ev.clientY - dy) : { x: Math.round(ev.clientX - dx), y: Math.round(ev.clientY - dy) };
      return { x: Math.max(0, p.x), y: Math.max(0, p.y) };
    };
    interaccion.inicio();
    const mover = (ev: PointerEvent) => setPosRack(donde(ev));
    const soltar = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      interaccion.fin();
      const p = donde(ev);
      setPosRack(p);
      guardarDisposicion(ideaCaja, 'ritmo.rackPos', p);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };
  const [panel, setPanel] = useState<'opciones' | 'ayuda' | 'azar' | null>(null);
  const [destello, setDestello] = useState<string | null>(null);
  const yoCaja = useRef({});
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const guardarFilaRef = useRef(guardarFila);
  guardarFilaRef.current = guardarFila;
  const filaElegidaRef = useRef(filaElegida);
  filaElegidaRef.current = filaElegida;
  const reordenarRef = useRef(reordenarFilas);
  reordenarRef.current = reordenarFilas;

  const filasMotor: FilaRitmo[] = useMemo(() => filas.map((h) => filaMotor(h, cfg)), [filas, cfg]);

  // EL MIXER de esta caja (ver `Mezclador.tsx`): lo que la ventana muestra, publicado en
  // cada dibujo mientras esta caja sea la que lo abrió.
  const fuenteMezclador: FuenteMezclador | null = llaveCaja
    ? {
        llave: llaveCaja,
        titulo: titulo || tr('tipoRitmo', 'caja de ritmos'),
        cfg: cfg.mixer,
        filas: filas.map((h, i) => {
          const f = filasMotor[i];
          return { llave: f.llave, nombre: rotuloFila(h, i), pista: f.pista };
        }),
        puedeTocar,
        guardar: (m) => guardarCaja({ mixer: m }),
        grabar: puedeTocar ? grabarPerillas : undefined,
        grabarPlugin: puedeTocar ? grabarPlugins.efecto : undefined,
        asignarPista: (llave, pista) => {
          const h = filas.find((x) => `${x.superior}:${x.idea}` === llave);
          if (h) guardarFila(h, { pista });
        },
        sonido: () => ({ pistas: motor.current!.mezcla(), master: motor.current!.mezcla() }),
      }
    : null;
  usePublicarMezclador(fuenteMezclador);

  // EL PANEL DEL INSTRUMENTO DE UNA FILA: la instancia que suena en esta caja. Lo que se
  // cambia ahí se guarda en el instrumento mismo (su idea), no en la puesta.
  const abrirInstrumento = (h: IdeaData) => {
    const m = motor.current!;
    const llave = `${h.superior}:${h.idea}`;
    // Su botón de nuevo, con la ventana a la vista: se cierra (JP, 2026-09-25).
    if (pluginVisible(m.instrumentoDe(llave))) {
      cerrarDialogo('ventana_plugin');
      return;
    }
    void Promise.all([m.listo(), cargarCatalogo()]).then(([, catalogo]) => {
      const inst = m.instrumentoDe(llave);
      if (!inst) return;
      pluginVigente.current.delete(llave); // la ventana nueva es del plugin de ahora
      const cfgI = leerInstrumento(leerConfig(h.config));
      const nombre = catalogo.find((c) => c.id === cfgI.plugin)?.nombre || cfgI.plugin;
      // EL GANCHO `pz` DEL PLUGIN (lo usa el sampler propio; los demás no lo miran):
      // - los presets de este plugin guardados EN LA CAJA (2026-11-27, JP): los ve quien abra la
      //   caja; guardar y borrar, solo quien puede editarla;
      // - elegir, subir y grabar audios de las pizarritas, si el anfitrión ofrece el servicio (en
      //   Pizarrita: audio/audioSampler.tsx).
      const editaCaja = puedeTocar && !esPrestada(h);
      const presetsDePlugin = () => cfgRef.current.presets?.[cfgI.plugin] || [];
      const ponerPresets = (lista: PresetCaja[]) => guardarCaja({ presets: { ...(cfgRef.current.presets || {}), [cfgI.plugin]: lista } });
      const pz: Record<string, unknown> = {
        presets: () => presetsDePlugin().map((x) => ({ nombre: x.nombre, datos: x.datos })),
      };
      if (editaCaja) {
        pz.guardarPreset = ({ nombre, datos }: { nombre: string; datos: unknown }) => {
          const n = String(nombre || '').trim().slice(0, 80);
          if (!n) return false;
          const lista = presetsDePlugin().filter((x) => x.nombre !== n);
          if (lista.length >= PRESETS_MAX) return false;
          ponerPresets([...lista, { nombre: n, datos }].sort((a, b) => a.nombre.localeCompare(b.nombre)));
          return true;
        };
        pz.borrarPreset = (nombre: string) => ponerPresets(presetsDePlugin().filter((x) => x.nombre !== nombre));
      }
      if (hayServicio(SERVICIO.audiosSampler)) {
        const idCaja = Number(h.superior) || 0;
        pz.elegirAudio = async () => {
          const s = await pedirServicio<{ elegirAudio: (c: number) => Promise<{ url: string; nombre: string } | null> }>(SERVICIO.audiosSampler);
          return s ? s.elegirAudio(idCaja) : null;
        };
      }
      (inst.audioNode as unknown as { pz?: unknown }).pz = pz;
      abrirPlugin({
        deCaja: true,
        titulo: `${nombre} — ${titulo || tr('tipoRitmo', 'caja de ritmos')}`,
        inst,
        // Lo que mueve una curva de la canción (autoCaja.ts) no cuenta como «cambió el estado».
        automatizados: () => Object.keys(cfgRef.current.auto?.[llave]?.i || {}),
        vigilar: puedeTocar && guardarIdeaFila && !esPrestada(h) ? (x) => grabarPlugins.instrumento(llave, cfgI.plugin, x) : undefined,
        guardar:
          puedeTocar && guardarIdeaFila && !esPrestada(h)
            ? (estado) => {
                // Si a la fila ya se le cambió el plugin, esta ventana es de otro: no se
                // guarda su estado encima del plugin nuevo.
                if ((pluginVigente.current.get(llave) ?? cfgI.plugin) !== cfgI.plugin) return;
                m.marcarEstadoInstrumento(llave, estado);
                const actual = filasRef.current.find((x) => `${x.superior}:${x.idea}` === llave) || h;
                guardarIdeaFila(actual, { instrumento: { ...leerInstrumento(leerConfig(actual.config)), estado } });
              }
            : undefined,
      });
    });
  };
  return { panelAfuera, setPanelAfuera, posRack, anchoRack, rackPorDefecto, estirarRack, arrastrarRack, panel, setPanel, destello, setDestello, yoCaja, cfgRef, guardarFilaRef, filaElegidaRef, reordenarRef, filasMotor, fuenteMezclador, abrirInstrumento };
}
