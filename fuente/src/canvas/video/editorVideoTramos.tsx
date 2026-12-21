// PIZARRITA EDIT PRO, LOS TRAMOS PESADOS (su preparación en el servidor) Y LO DE VER
// (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { tr } from '../../traducir';
import { PreviaVideo } from './previaVideo';
import type { ContenedorEditor } from './contenedorEditor';
import {
  proyectoInicial,
  proyectoAudioInicial
} from './montajeVideo';
import type { Proyecto } from './montajeVideo';
import { llaveDelTramo, montajeDelTramo, partir, tramosPesados } from './tramosPrevia';
import type { Tramo } from './tramosPrevia';
import { ZOOM_MAX } from './editorVideoComun';
import { Rango } from './editorVideoComun';

export type EstadoPrep = 'pidiendo' | 'pendiente' | 'listo' | 'error';

export interface EntraTramosEditor {
  pr: Proyecto;
  salida: { w: number; h: number; };
  idea: number;
  conTitulosDibujados: (p: Proyecto) => Promise<Proyecto>;
  puedeEditar: boolean;
  motor: React.MutableRefObject<PreviaVideo | null>;
  aplicar: (cambiado: Proyecto) => void;
  modoAudio: boolean;
  principal: { f: string; dura: number; };
  titulo: string;
  setSel: React.Dispatch<React.SetStateAction<Rango | null>>;
  setClipSel: React.Dispatch<React.SetStateAction<string | null>>;
  irA: (t: number) => void;
  setZoom: React.Dispatch<React.SetStateAction<number | null>>;
  ppsTodo: number;
  pps: number;
  sel: Rango | null;
  cursor: number;
  setAncho: React.Dispatch<React.SetStateAction<number>>;
  /** Quien prepara los tramos pesados, si sabe (contenedorEditor.ts, `preparados`). */
  contenedor: ContenedorEditor;
}

export function useTramosEditor(p: EntraTramosEditor) {
  const { pr, salida, idea, conTitulosDibujados, puedeEditar, motor, aplicar, modoAudio, principal, titulo, setSel, setClipSel, irA, setZoom, ppsTodo, pps, sel, cursor, setAncho, contenedor } = p;
  const [estadosPrep, setEstadosPrep] = useState<Map<string, EstadoPrep>>(new Map());
  const ponerEstadoPrep = (k: string, e: EstadoPrep) => setEstadosPrep((m) => (m.get(k) === e ? m : new Map(m).set(k, e)));
  const [pedidosPrep, setPedidosPrep] = useState<Rango[]>([]);
  const [tramosLlave, setTramosLlave] = useState<(Tramo & { llave: string })[]>([]);
  const montajesTramo = useRef(new Map<string, Proyecto>());
  useEffect(() => {
    let vivo = true;
    const t = window.setTimeout(() => {
      const lista: Tramo[] = [...tramosPesados(pr), ...partir(pedidosPrep.map((r) => ({ a: r.a, b: r.b, clase: 'pedido' as const, motivo: tr('ev_prep_pedido', 'Pedido a mano') })))];
      void Promise.all(
        lista.map(async (x) => {
          const m = montajeDelTramo(pr, x.a, x.b, salida);
          const llave = await llaveDelTramo(idea, m);
          montajesTramo.current.set(llave, m);
          return { ...x, llave };
        }),
      ).then((l) => vivo && setTramosLlave(l));
    }, 300);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pr, pedidosPrep, salida.w, salida.h]);
  const pedirPreparado = (llave: string) => {
    const m = montajesTramo.current.get(llave);
    if (!m) return;
    const prep = contenedor.preparados;
    if (!prep) return;
    ponerEstadoPrep(llave, 'pidiendo');
    void conTitulosDibujados(m)
      .then((proyecto) => prep.pedir(llave, proyecto))
      .then((e) => ponerEstadoPrep(llave, e))
      .catch(() => ponerEstadoPrep(llave, 'error'));
  };
  // Solo: 5 s sin cambios (lo pedido a mano, enseguida). Solo quien edita (los títulos se suben).
  useEffect(() => {
    if (!puedeEditar || !contenedor.preparados) return undefined;
    const faltan = tramosLlave.filter((x) => !estadosPrep.has(x.llave));
    if (!faltan.length) return undefined;
    const t = window.setTimeout(() => faltan.forEach((x) => pedirPreparado(x.llave)), faltan.some((x) => x.clase === 'pedido') ? 0 : 5000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tramosLlave, puedeEditar]);
  // Cómo va lo que se está preparando.
  useEffect(() => {
    const esperando = [...estadosPrep].filter(([, e]) => e === 'pendiente').map(([k]) => k);
    const prep = contenedor.preparados;
    if (!esperando.length || !prep) return undefined;
    const t = window.setInterval(() => {
      for (const k of esperando)
        void prep.estado(k).then((e) => {
          if (e === 'listo' || e === 'error') ponerEstadoPrep(k, e);
        });
    }, 2500);
    return () => window.clearInterval(t);
  }, [estadosPrep]);
  // Lo preparado, a la vista previa.
  useEffect(() => {
    motor.current?.ponerPreparados(
      tramosLlave.filter((x) => estadosPrep.get(x.llave) === 'listo' && contenedor.preparados).map((x) => ({ a: x.a, b: x.b, url: contenedor.preparados?.direccion(x.llave) || '' })),
    );
  }, [tramosLlave, estadosPrep]);
  const textoTramo = (x: Tramo & { llave: string }): string => {
    const e = estadosPrep.get(x.llave);
    const como =
      e === 'listo'
        ? tr('ev_prep_listo', 'Preparado en el servidor: se ve y se oye como va a salir.')
        : e === 'pendiente' || e === 'pidiendo'
          ? tr('ev_prep_armando', 'Preparándose en el servidor…')
          : e === 'error'
            ? tr('ev_prep_error', 'No se pudo preparar.')
            : puedeEditar && contenedor.preparados
              ? tr('ev_prep_espera', 'Se prepara solo a los 5 segundos sin cambios.')
              : '';
    return `${x.motivo}. ${como}`.trim();
  };

  const volverAlOriginal = () => {
    aplicar(modoAudio ? proyectoAudioInicial(principal.f, principal.dura, titulo) : proyectoInicial(principal.f, principal.dura));
    setSel(null);
    setClipSel(null);
    irA(0);
  };

  // ---- ver ----
  const marcoRef = useRef<HTMLDivElement>(null);
  const cambiarZoom = (k: number | null) => {
    const m = marcoRef.current;
    if (k === null) {
      setZoom(null);
      return;
    }
    const nuevo = Math.min(ZOOM_MAX, Math.max(ppsTodo, pps * k));
    const centro = sel ? (sel.a + sel.b) / 2 : cursor;
    setZoom(Math.abs(nuevo - ppsTodo) < 0.01 ? null : nuevo);
    requestAnimationFrame(() => {
      if (m) m.scrollLeft = Math.max(0, centro * nuevo - m.clientWidth / 2);
    });
  };
  useLayoutEffect(() => {
    const m = marcoRef.current;
    if (!m) return undefined;
    const ro = new ResizeObserver(() => setAncho(m.clientWidth));
    ro.observe(m);
    setAncho(m.clientWidth);
    return () => ro.disconnect();
  }, []);
  return { estadosPrep, setPedidosPrep, tramosLlave, textoTramo, volverAlOriginal, marcoRef, cambiarZoom };
}
