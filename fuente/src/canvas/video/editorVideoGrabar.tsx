// PIZARRITA EDIT PRO, GRABAR EN UNA PISTA y las tomas (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { tr } from '../../traducir';
import { clic, largoTiempo } from '../audio/compas';
import type { Tempo } from '../audio/compas';
import { PreviaVideo } from './previaVideo';
import type { Clip, Proyecto } from './montajeVideo';
import type { ContenedorEditor } from './contenedorEditor';
import { FuenteVideo, leerOpcion } from './editorVideoComun';
import { Rango } from './editorVideoComun';
import { type Entrada } from './editorVideoMultipista';

export interface EntraGrabarPistaEditor {
  grab: React.MutableRefObject<{ recs: MediaRecorder[]; parar: () => void; } | null>;
  puede: boolean;
  modoAudio: boolean;
  pr: Proyecto;
  entradas: Record<string, Entrada>;
  sel: Rango | null;
  cursor: number;
  latencia: number;
  setAviso: React.Dispatch<React.SetStateAction<string>>;
  leerAparatos: () => void;
  setGrabandoPista: React.Dispatch<React.SetStateAction<boolean>>;
  motor: React.MutableRefObject<PreviaVideo | null>;
  setEnBucle: React.Dispatch<React.SetStateAction<boolean>>;
  setSubiendo: React.Dispatch<React.SetStateAction<number>>;
  /** Quien guarda lo grabado (contenedorEditor.ts). */
  contenedor: ContenedorEditor;
  ponerTomas: (pista: string, fu: FuenteVideo, donde: number, cortes: { a: number; b: number; }[]) => void;
  ponerEnPista: (pista: string, fu: FuenteVideo, donde: number, corte?: { a: number; b: number; } | undefined) => void;
  agregarFuente: (fu: FuenteVideo, extra?: Partial<Clip> | undefined, donde?: number) => string;
  agregarJuntas: (fus: FuenteVideo[], donde?: number) => void;
  cuenta: boolean;
  tempoV: Tempo;
}

export function useGrabarPistaEditor(p: EntraGrabarPistaEditor) {
  const { grab, puede, modoAudio, pr, entradas, sel, cursor, latencia, setAviso, leerAparatos, setGrabandoPista, motor, setEnBucle, setSubiendo, contenedor, ponerTomas, ponerEnPista, agregarFuente, agregarJuntas, cuenta, tempoV } = p;
  const vueltasRef = useRef<number[]>([]);
  const tomasRef = useRef(false);
  let inicioGrab = 0;
  const [tomas, setTomas] = useState(() => leerOpcion('pz_tomas'));
  const grabarEnPista = async () => {
    if (grab.current) {
      grab.current.parar();
      return;
    }
    if (!puede) return;
    const armadas = modoAudio ? pr.pistas.filter((p) => p.tipo === 'audio' && entradas[p.id]?.arm && !p.bloq) : [];
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    // En tomas: dando vueltas sobre lo elegido (desde su comienzo).
    const enTomas = modoAudio && tomas && !!sel && sel.b - sel.a > 0.3;
    const selTomas = enTomas && sel ? { ...sel } : null;
    const donde = selTomas ? selTomas.a : cursor;
    const lat = latencia / 1000;
    // Sin pistas armadas, como antes: el micrófono de siempre, a la primera pista libre.
    const pedidos: { pista: string | null; en: Entrada }[] = armadas.length ? armadas.map((p) => ({ pista: p.id, en: entradas[p.id] })) : [{ pista: null, en: {} }];
    const flujos: MediaStream[] = [];
    const recs: MediaRecorder[] = [];
    let ctxGrab: AudioContext | null = null;
    try {
      for (const { en } of pedidos) {
        flujos.push(
          await navigator.mediaDevices.getUserMedia({
            audio: {
              ...(en.d ? { deviceId: { exact: en.d } } : {}),
              channelCount: { ideal: 2 },
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            },
          }),
        );
      }
    } catch {
      flujos.forEach((f) => f.getTracks().forEach((t) => t.stop()));
      setAviso(tr('sinMicrofono', 'No se pudo usar el micrófono'));
      return;
    }
    leerAparatos(); // con el permiso ya dado, llegan los nombres
    let quedan = pedidos.length;
    pedidos.forEach(({ pista, en }, k) => {
      let flujo = flujos[k];
      // Un solo canal (izquierdo o derecho) de una entrada estéreo: se separa con Web Audio.
      if (en.c === 'I' || en.c === 'D') {
        ctxGrab = ctxGrab || new AudioContext();
        const fuente = ctxGrab.createMediaStreamSource(flujo);
        const lados = ctxGrab.createChannelSplitter(2);
        const salida = ctxGrab.createMediaStreamDestination();
        salida.channelCount = 1;
        fuente.connect(lados);
        lados.connect(salida, en.c === 'I' ? 0 : 1);
        flujo = salida.stream;
      }
      const rec = new MediaRecorder(flujo, mime ? { mimeType: mime } : undefined);
      const trozos: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) trozos.push(e.data);
      };
      rec.onstop = () => {
        quedan -= 1;
        if (quedan === 0) {
          flujos.forEach((f) => f.getTracks().forEach((t) => t.stop()));
          void (ctxGrab as AudioContext | null)?.close();
          grab.current = null;
          setGrabandoPista(false);
          motor.current?.parar();
          if (tomasRef.current) {
            tomasRef.current = false;
            setEnBucle(false);
          }
        }
        const blob = new Blob(trozos, { type: rec.mimeType || mime || 'audio/webm' });
        if (!blob.size) return;
        const ext = /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
        setSubiendo((n) => n + 1);
        const alGuardar = (archivo: string, dura: number, mensaje: string) => {
          setSubiendo((n) => n - 1);
          if (!archivo || !(dura > 0)) {
            setAviso(mensaje || tr('ps_grabacionerror', 'No se pudo guardar la grabación'));
            return;
          }
          const fu: FuenteVideo = { f: archivo, nombre: tr('ev_grabacion', 'Grabación'), tipo: 'audio', dura };
          if (pista && selTomas) {
            // Las pasadas: desde el comienzo y desde cada vuelta, cada una del largo de lo elegido.
            const L = selTomas.b - selTomas.a;
            const inicios = [0, ...vueltasRef.current.map((x) => (x - inicioGrab) / 1000)].filter((x) => x >= 0);
            const cortes = inicios
              .map((x, k) => ({ a: x + lat, b: Math.min(x + lat + L, (k + 1 < inicios.length ? inicios[k + 1] : dura) + lat, dura) }))
              .filter((c) => c.b - c.a > 0.3);
            if (cortes.length > 1) ponerTomas(pista, fu, donde, cortes);
            else ponerEnPista(pista, fu, donde, { a: Math.min(lat, dura * 0.5), b: dura });
          } else if (pista) ponerEnPista(pista, fu, donde, { a: Math.min(lat, dura * 0.5), b: dura });
          else if (lat > 0) agregarFuente(fu, { a: Math.min(lat, dura * 0.5), b: dura }, donde);
          else agregarJuntas([fu], donde);
        };
        void contenedor.guardarGrabacion(blob, ext).then(
          (r) => alGuardar(r.archivo, r.duracion, ''),
          (e: Error) => alGuardar('', 0, e?.message || ''),
        );
      };
      recs.push(rec);
    });
    grab.current = { recs, parar: () => recs.forEach((r) => r.state !== 'inactive' && r.stop()) };
    setGrabandoPista(true);
    // LA CUENTA (2026-09-30, JP): un compás de metrónomo antes de empezar.
    if (cuenta) {
      motor.current?.mezcla();
      const c = motor.current?.contexto();
      if (c) {
        const lt = largoTiempo(tempoV);
        const t0 = c.currentTime + 0.05;
        for (let k = 0; k < tempoV.compas[0]; k += 1) clic(c, k === 0, t0 + k * lt);
        await new Promise((r) => window.setTimeout(r, (0.05 + tempoV.compas[0] * lt) * 1000));
      }
    }
    if (selTomas) {
      motor.current?.ir(selTomas.a);
      setEnBucle(true);
      vueltasRef.current = [];
      tomasRef.current = true;
    }
    recs.forEach((r) => r.start(250));
    inicioGrab = performance.now();
    motor.current?.sonar();
  };
  useEffect(() => () => grab.current?.parar(), []);
  return { vueltasRef, tomasRef, tomas, setTomas, grabarEnPista };
}
