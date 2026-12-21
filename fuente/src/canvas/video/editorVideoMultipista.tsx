// PIZARRITA EDIT PRO, EL MULTIPISTA DE UN AUDIO: grabar en una pista y las pistas armadas
// (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { tr } from '../../traducir';
import { capturar } from '../comun/mp3';
import { clic, largoTiempo } from '../audio/compas';
import type { Tempo } from '../audio/compas';
import { PreviaVideo } from './previaVideo';
import {
  nuevoId,
  ponerEncima
} from './montajeVideo';
import type { Clip, Pista, Proyecto } from './montajeVideo';
import { guardarPref, leerPref } from '../comun/preferencias';
import {
  seguirAnclas,
} from './lineaMagnetica';
import { FuenteVideo } from './editorVideoComun';

export type Entrada = { arm?: 1; mon?: 1; d?: string; c?: 'e' | 'I' | 'D' };

export interface EntraMultipistaEditor {
  idea: number;
  modoAudio: boolean;
  prRef: React.MutableRefObject<Proyecto>;
  puedeEditar: boolean;
  agregarJuntas: (fus: FuenteVideo[], donde?: number) => void;
  darPaso: (previo: Proyecto, nuevo: Proyecto) => void;
  setPr: React.Dispatch<React.SetStateAction<Proyecto>>;
  setVersion: React.Dispatch<React.SetStateAction<number>>;
  motor: React.MutableRefObject<PreviaVideo | null>;
  metronomo: boolean;
  tempoV: Tempo;
}

export function useMultipistaEditor(p: EntraMultipistaEditor) {
  const { idea, modoAudio, prRef, puedeEditar, agregarJuntas, darPaso, setPr, setVersion, motor, metronomo, tempoV } = p;
  const [grabandoPista, setGrabandoPista] = useState(false);
  // LAS PISTAS ARMADAS Y SU ENTRADA (2026-09-30, JP: «falta marca en cuál se graba… ¿podemos elegir qué
  // entrada ocupa ese canal?»; varias a la vez, cada una de su fuente). Son de este navegador (los
  // aparatos de cada uno son otros): se recuerdan por idea en localStorage. `d` = el aparato
  // (deviceId; vacío = el de siempre), `c` = el canal: estéreo, izquierdo o derecho.
  const [entradas, setEntradas] = useState<Record<string, Entrada>>(() => {
    try {
      return leerPref<Record<string, Entrada>>('editpro', 'entradas', {}, { idea });
    } catch {
      return {};
    }
  });
  const cambiarEntrada = (pista: string, cambio: Partial<Entrada>) =>
    setEntradas((viejas) => {
      const n = { ...viejas, [pista]: { ...(viejas[pista] || {}), ...cambio } };
      if (!n[pista].arm) delete n[pista].arm;
      if (!n[pista].mon) delete n[pista].mon;
      guardarPref('editpro', 'entradas', n, { idea });
      return n;
    });
  // Los aparatos de entrada (sus nombres llegan después del primer permiso del micrófono).
  const [aparatos, setAparatos] = useState<{ id: string; nombre: string }[]>([]);
  const leerAparatos = () => {
    void navigator.mediaDevices
      ?.enumerateDevices()
      .then((l) => setAparatos(l.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications').map((d, k) => ({ id: d.deviceId, nombre: d.label || `${tr('ev_entrada', 'Entrada')} ${k + 1}` }))))
      .catch(() => undefined);
  };
  useEffect(() => {
    if (!modoAudio) return undefined;
    leerAparatos();
    const md = navigator.mediaDevices;
    md?.addEventListener?.('devicechange', leerAparatos);
    return () => md?.removeEventListener?.('devicechange', leerAparatos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modoAudio]);
  const grab = useRef<{ recs: MediaRecorder[]; parar: () => void } | null>(null);
  // Pone un sonido en UNA pista, encima de lo que haya ahí (sobre lo último: las grabaciones terminan
  // de subir cada una a su tiempo).
  // `corte`: el pedazo del archivo que va (la latencia de la grabación se saca del comienzo).
  const ponerEnPista = (pista: string, fu: FuenteVideo, donde: number, corte?: { a: number; b: number }) => {
    const base = prRef.current;
    const p = base.pistas.find((q) => q.id === pista);
    if (!p || !puedeEditar) {
      agregarJuntas([fu], donde);
      return;
    }
    const a0 = Math.round((corte?.a ?? 0) * 1000) / 1000;
    const b0 = Math.round((corte?.b ?? (fu.dura > 0 ? fu.dura : 1)) * 1000) / 1000;
    const L = Math.max(0.01, b0 - a0);
    const clip: Clip = { id: nuevoId('c'), f: fu.f, a: a0, b: b0, en: 0, ...(fu.nombre ? { n: fu.nombre } : {}), ...(idea ? { idea } : {}) };
    const cambiado = { ...base, pistas: base.pistas.map((q) => (q.id === pista ? ponerEncima(q, Math.round(donde * 1000) / 1000, [clip], L) : q)) };
    const nuevo = seguirAnclas(base, cambiado);
    darPaso(base, nuevo);
    prRef.current = nuevo;
    setPr(nuevo);
    setVersion((v) => v + 1);
  };
  // LAS TOMAS (2026-09-30, JP: «grabar en bucle»): una grabación hecha dando vueltas sobre lo elegido
  // se corta en sus pasadas; la última queda en la pista y las anteriores, cada una en una pista nueva
  // debajo («… · toma n», silenciadas), para quedarse con la mejor.
  const ponerTomas = (pista: string, fu: FuenteVideo, donde: number, cortes: { a: number; b: number }[]) => {
    const base = prRef.current;
    const i = base.pistas.findIndex((q) => q.id === pista);
    if (i < 0 || !puedeEditar || cortes.length === 0) return;
    const p = base.pistas[i];
    const nombreP = p.nombre || `${tr('ev_audio', 'Audio')} ${base.pistas.slice(0, i + 1).filter((q) => q.tipo === 'audio').length}`;
    const clipDe = (c: { a: number; b: number }): Clip => ({
      id: nuevoId('c'),
      f: fu.f,
      a: Math.round(c.a * 1000) / 1000,
      b: Math.round(c.b * 1000) / 1000,
      en: Math.round(donde * 1000) / 1000,
      n: tr('ev_toma', 'Toma'),
      ...(idea ? { idea } : {}),
    });
    const ultima = cortes[cortes.length - 1];
    const nuevas: Pista[] = cortes.slice(0, -1).map((c, k) => ({
      id: nuevoId('pa'),
      tipo: 'audio' as const,
      clips: [clipDe(c)],
      nombre: `${nombreP} · ${tr('ev_toma', 'toma').toLowerCase()} ${k + 1}`,
      mute: 1 as const,
      ...(p.color ? { color: p.color } : {}),
    }));
    const pistas = base.pistas.slice();
    pistas[i] = ponerEncima(p, Math.round(donde * 1000) / 1000, [clipDe(ultima)], ultima.b - ultima.a);
    pistas.splice(i + 1, 0, ...nuevas);
    const nuevo = seguirAnclas(base, { ...base, pistas });
    darPaso(base, nuevo);
    prRef.current = nuevo;
    setPr(nuevo);
    setVersion((v) => v + 1);
  };
  // LA LATENCIA DE LA GRABACIÓN (2026-09-30, JP): lo grabado llega tarde (lo que tarda en sonar y en
  // entrar); esos milisegundos se sacan del comienzo. De cada equipo: en este navegador.
  const [latencia, setLatencia] = useState(() => {
    try {
      return Math.max(0, Math.min(1000, leerPref('editpro', 'latencia', 0)));
    } catch {
      return 0;
    }
  });
  const fijarLatencia = (ms: number) => {
    const v = Math.max(0, Math.min(1000, Math.round(ms)));
    setLatencia(v);
    try {
      guardarPref('editpro', 'latencia', v);
    } catch {
      /* vale mientras dure */
    }
  };
  // Medir: un golpe sale por los parlantes y entra por el micrófono; se capturan los dos juntos y la
  // distancia entre uno y otro es la latencia (ida y vuelta).
  const medirLatencia = async (): Promise<number | null> => {
    motor.current?.mezcla();
    const c = motor.current?.contexto();
    if (!c) return null;
    let flujo: MediaStream;
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch {
      return null;
    }
    const mic = c.createMediaStreamSource(flujo);
    const junta = c.createChannelMerger(2);
    const golpe = c.createGain();
    golpe.connect(c.destination);
    golpe.connect(junta, 0, 0);
    mic.connect(junta, 0, 1);
    const cap = capturar(c);
    junta.connect(cap.entrada);
    clic(c, true, c.currentTime + 0.3, golpe);
    await new Promise((r) => window.setTimeout(r, 1300));
    const r = cap.terminar();
    flujo.getTracks().forEach((t) => t.stop());
    [mic, junta, golpe].forEach((n) => n.disconnect());
    const sr = r.frecuencia;
    const ic = r.izq.findIndex((x) => Math.abs(x) > 0.05);
    if (ic < 0) return null;
    let max = 0;
    const hasta = Math.min(r.der.length, ic + Math.round(sr * 0.8));
    for (let j = ic; j < hasta; j += 1) max = Math.max(max, Math.abs(r.der[j]));
    if (max < 0.02) return null;
    for (let j = ic; j < hasta; j += 1) if (Math.abs(r.der[j]) > max * 0.4) return Math.round(((j - ic) / sr) * 1000);
    return null;
  };
  // EL METRÓNOMO (2026-09-30, JP): mientras suena, un golpe en cada tiempo del compás de la regla.
  useEffect(() => {
    const m = motor.current;
    if (!modoAudio || !metronomo || !m) return undefined;
    // Cada aviso del motor agenda (en el reloj del audio) el próximo tiempo que cae en menos de
    // 0,4 s: así suena en su lugar aunque los avisos lleguen de a saltos.
    let agendado = -1;
    const lt = largoTiempo(tempoV);
    return m.alCambiar((t, suena) => {
      if (!suena) {
        agendado = -1;
        return;
      }
      const c = m.contexto();
      if (!c) return;
      let n = Math.max(Math.ceil(t / lt - 0.02), agendado + 1);
      while (n * lt - t <= 0.4) {
        agendado = n;
        clic(c, n % tempoV.compas[0] === 0, c.currentTime + Math.max(0, n * lt - t));
        n += 1;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modoAudio, metronomo, tempoV.bpm, tempoV.compas[0], tempoV.compas[1]]);
  return { grabandoPista, setGrabandoPista, entradas, cambiarEntrada, aparatos, leerAparatos, grab, ponerEnPista, ponerTomas, latencia, fijarLatencia, medirLatencia };
}
