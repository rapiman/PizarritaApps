// PIZARRITA EDIT PRO, GUARDAR: lo propio va a lo pendiente y se guarda medio segundo después del
// último cambio; deshacer y rehacer (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef } from 'react';
import { tr } from '../../traducir';
import type { ContenedorEditor } from './contenedorEditor';
import {
  leerProyecto
} from './montajeVideo';
import type { Proyecto } from './montajeVideo';
import { aplicarCambios, diferencias, hayCambios } from './montajeVivo';
import type { Cambios } from './montajeVivo';
import {
  seguirAnclas,
} from './lineaMagnetica';
import { antes, despues } from './editorVideoComun';
import type { CanalIdea } from '../comun/canal';

export interface EntraGuardarEditor {
  cambiosPendientes: () => Cambios;
  bolsa: number;
  idea: number;
  sinMontaje: React.MutableRefObject<boolean>;
  servidor: React.MutableRefObject<Proyecto>;
  pendientes: React.MutableRefObject<Map<string, { v: unknown; n: number; }>>;
  nPendiente: React.MutableRefObject<number>;
  modoAudio: boolean;
  recomponerRef: React.MutableRefObject<() => void>;
  setAviso: React.Dispatch<React.SetStateAction<string>>;
  ajenos: React.MutableRefObject<Map<string, { c: Cambios; hasta: number; }>>;
  canal: CanalIdea;
  puedeEditar: boolean;
  pr: Proyecto;
  setPr: React.Dispatch<React.SetStateAction<Proyecto>>;
  setVersion: React.Dispatch<React.SetStateAction<number>>;
  /** Quien guarda (contenedorEditor.ts). */
  contenedor: ContenedorEditor;
}

export function useGuardarEditor(p: EntraGuardarEditor) {
  const { cambiosPendientes, idea, sinMontaje, servidor, pendientes, nPendiente, modoAudio, recomponerRef, setAviso, ajenos, canal, puedeEditar, pr, setPr, setVersion, contenedor } = p;
  const timerGuardar = useRef(0);
  const enviandoCambios = useRef(false);
  // Guardar es del contenedor (contenedorEditor.ts): devuelve el proyecto ya juntado con lo guardado.
  const pedidoCambios = () => contenedor.guardarCambios(cambiosPendientes(), servidor.current, sinMontaje.current);
  const enviarCambiosRef = useRef(() => {});
  enviarCambiosRef.current = () => {
    if (enviandoCambios.current || pendientes.current.size === 0) return;
    const hasta = nPendiente.current;
    enviandoCambios.current = true;
    void pedidoCambios()
      .then((crudo) => {
        const v = crudo ? leerProyecto(crudo, modoAudio) : null;
        if (v) {
          servidor.current = v;
          sinMontaje.current = false;
        }
        for (const [k, x] of [...pendientes.current]) if (x.n <= hasta) pendientes.current.delete(k);
        recomponerRef.current();
      })
      .catch((e: Error) => {
        setAviso(e?.message || tr('ev_noguardo', 'No se pudo guardar el montaje'));
        window.clearTimeout(timerGuardar.current);
        timerGuardar.current = window.setTimeout(() => enviarCambiosRef.current(), 3000);
      })
      .finally(() => {
        enviandoCambios.current = false;
        if ([...pendientes.current.values()].some((x) => x.n > hasta)) programarGuardar();
      });
  };
  const programarGuardar = () => {
    window.clearTimeout(timerGuardar.current);
    timerGuardar.current = window.setTimeout(() => enviarCambiosRef.current(), 500);
  };
  // Lo propio: pasa a lo que falta guardar y los demás lo ven enseguida.
  const registrar = (cambios: Cambios) => {
    if (!hayCambios(cambios)) return;
    nPendiente.current += 1;
    for (const [k, v] of Object.entries(cambios)) pendientes.current.set(k, { v, n: nPendiente.current });
    // Lo que acabo de tocar ya no lo tapa lo que otro hizo antes.
    for (const a of ajenos.current.values()) for (const k of Object.keys(cambios)) delete a.c[k];
    programarGuardar();
    canal.montaje({ que: 'cambios', cambios, fin: true });
  };
  // Lo pendiente se guarda también al cerrar.
  useEffect(
    () => () => {
      window.clearTimeout(timerGuardar.current);
      if (pendientes.current.size > 0) void pedidoCambios().catch(() => undefined);
      canal.montaje({ que: 'chau' });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const aplicar = (cambiado: Proyecto) => {
    if (!puedeEditar) return;
    // Con la línea magnética, lo enganchado sigue a la principal.
    const nuevo = seguirAnclas(pr, cambiado);
    darPaso(pr, nuevo);
    setPr(nuevo);
    setVersion((v) => v + 1);
  };
  // Un paso a la historia (con sus cambios de ida y de vuelta) y a lo que falta guardar.
  const darPaso = (previo: Proyecto, nuevo: Proyecto) => {
    const ida = diferencias(previo, nuevo);
    if (!hayCambios(ida)) return;
    const pila = antes.get(idea) || [];
    pila.push({ ida, vuelta: diferencias(nuevo, previo) });
    if (pila.length > 60) pila.shift();
    antes.set(idea, pila);
    despues.delete(idea);
    registrar(ida);
  };
  const deshacer = () => {
    const paso = antes.get(idea)?.pop();
    if (!paso) return;
    const futuro = despues.get(idea) || [];
    futuro.push(paso);
    despues.set(idea, futuro);
    setPr(aplicarCambios(pr, paso.vuelta));
    registrar(paso.vuelta);
    setVersion((v) => v + 1);
  };
  const rehacer = () => {
    const paso = despues.get(idea)?.pop();
    if (!paso) return;
    const pila = antes.get(idea) || [];
    pila.push(paso);
    antes.set(idea, pila);
    setPr(aplicarCambios(pr, paso.ida));
    registrar(paso.ida);
    setVersion((v) => v + 1);
  };
  const hayAntes = (antes.get(idea)?.length || 0) > 0;
  // Un gesto que se fue mostrando sin pasar por deshacer: al terminar, lo de antes va a la historia.
  const confirmarGesto = (previo: Proyecto, actual: Proyecto) => {
    if (previo === actual) return;
    darPaso(previo, actual);
    setVersion((v) => v + 1);
  };
  const hayDespues = (despues.get(idea)?.length || 0) > 0;
  return { registrar, aplicar, darPaso, deshacer, rehacer, hayAntes, confirmarGesto, hayDespues };
}
