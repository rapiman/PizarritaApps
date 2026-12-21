// PIZARRITA EDIT PRO, EL MIXER: buses, el botón, escuchar la entrada y los medidores de cada pista
// (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef } from 'react';
import { tr } from '../../traducir';
import { abrirMezclador, usePublicarMezclador } from '../audio/Mezclador';
import { cerrarDialogo } from '../../dialogo';
import type { FuenteMezclador } from '../audio/Mezclador';
import { limpiarMezcla } from '../audio/mezcla';
import type { ConfigMezcla } from '../audio/mezcla';
import { PreviaVideo } from './previaVideo';
import type { Pista, Proyecto } from './montajeVideo';
import { type Entrada } from './editorVideoMultipista';
import type { LlavePista } from '../audio/mezcla';
import type { InstanciaWam } from '../audio/wam';
import type { Vigia } from '../caja/grabarCurvas';
import type { GrabarPerillas } from '../caja/autoCaja';

export interface EntraMixerEditor {
  grabarPlugin?: (canal: LlavePista, ranura: number, plugin: string, inst: InstanciaWam) => Vigia;
  grabarMixer?: GrabarPerillas;
  prRef: React.MutableRefObject<Proyecto>;
  darPaso: (previo: Proyecto, nuevo: Proyecto) => void;
  setPr: React.Dispatch<React.SetStateAction<Proyecto>>;
  setVersion: React.Dispatch<React.SetStateAction<number>>;
  modoAudio: boolean;
  idea: number;
  titulo: string;
  pr: Proyecto;
  puede: boolean;
  puedeEditar: boolean;
  motor: React.MutableRefObject<PreviaVideo | null>;
  mixerAbajo: boolean;
  mixerOculto: boolean;
  cambiarOpcion: (llave: string, v: boolean, poner: (v: boolean) => void) => void;
  setMixerOculto: React.Dispatch<React.SetStateAction<boolean>>;
  setVueltaMixer: React.Dispatch<React.SetStateAction<number>>;
  entradas: Record<string, Entrada>;
  leerAparatos: () => void;
  setAviso: React.Dispatch<React.SetStateAction<string>>;
  sonando: boolean;
}

export function useMixerEditor(p: EntraMixerEditor) {
  const { prRef, darPaso, setPr, setVersion, modoAudio, idea, titulo, pr, puede, puedeEditar, motor, mixerAbajo, mixerOculto, cambiarOpcion, setMixerOculto, setVueltaMixer, entradas, leerAparatos, setAviso, sonando, grabarPlugin, grabarMixer } = p;
  const cambiarBus = (pista: string, n: number | undefined) => {
    const base = prRef.current;
    const nuevo = { ...base, pistas: base.pistas.map((q) => (q.id === pista ? (n ? { ...q, bus: n } : (({ bus: _b, ...r }) => r)(q) as Pista) : q)) };
    darPaso(base, nuevo);
    prRef.current = nuevo;
    setPr(nuevo);
    setVersion((v) => v + 1);
  };
  const fuenteMixer: FuenteMezclador | null = modoAudio
    ? {
        llave: `multipista_${idea}`,
        titulo: `${titulo || tr('ev_audio', 'Audio')} - ${tr('ritmo_mixer', 'Mixer')}`,
        cfg: limpiarMezcla(pr.mixer),
        filas: pr.pistas
          .filter((p) => p.tipo === 'audio')
          .map((p, i) => ({ llave: p.id, nombre: p.nombre || `${tr('ev_audio', 'Audio')} ${i + 1}`, ...(p.bus ? { pista: p.bus } : {}) })),
        puedeTocar: puede,
        guardar: (m: ConfigMezcla) => {
          if (!puedeEditar) return;
          const base = prRef.current;
          const nuevo = { ...base, mixer: m };
          darPaso(base, nuevo);
          prRef.current = nuevo;
          setPr(nuevo);
          setVersion((v) => v + 1);
        },
        asignarPista: (llave: string, n: number) => cambiarBus(llave, n),
        // Las perillas de la ventana de un plugin quedan grabadas si la pista está en toque o retener
        // (video/grabarAuto.ts).
        grabarPlugin: puede ? grabarPlugin : undefined,
        // Lo mismo con los faders y los paneos de los canales.
        grabar: puede ? grabarMixer : undefined,
        sonido: () => {
          const m = motor.current?.mezcla();
          if (!m) throw new Error('sin sonido');
          return { pistas: m, master: m };
        },
      }
    : null;
  usePublicarMezclador(fuenteMixer);
  // EL BOTÓN DEL MIXER (JP, 2026-09-30): va con los botones de vista y prende o apaga el mixer.
  // Si está puesto abajo, lo muestra o lo esconde ahí; si no, abre o cierra el volador.
  const mixerVolador = () => {
    const v = document.getElementById('ventana_mixer');
    return !!v && v.getClientRects().length > 0;
  };
  const mixerVisible = () => (mixerAbajo ? !mixerOculto : mixerVolador());
  const alternarMixer = () => {
    if (!fuenteMixer) return;
    if (mixerAbajo) cambiarOpcion('pz_mp_mixer_oculto', !mixerOculto, setMixerOculto);
    else if (mixerVolador()) cerrarDialogo('ventana_mixer');
    else abrirMezclador(fuenteMixer);
    setVueltaMixer((n) => n + 1);
  };

  // I: ESCUCHAR LA ENTRADA (2026-09-30, JP, como el «input monitor» de Pro Tools): lo que entra por la
  // entrada de la pista suena por la pista (su volumen, paneo, efectos y canal del mixer) y se ve en
  // su medidor. Con parlantes se acopla: es para audífonos.
  const monitores = useRef(new Map<string, { llave: string; flujo: MediaStream; nodos: AudioNode[] }>());
  const clavesMonitor = modoAudio
    ? pr.pistas
        .filter((p) => p.tipo === 'audio' && entradas[p.id]?.mon)
        .map((p) => `${p.id}|${entradas[p.id]?.d || ''}|${entradas[p.id]?.c || 'e'}`)
        .join(',')
    : '';
  const monitoreando = clavesMonitor !== '';
  useEffect(() => {
    let vivo = true;
    const quiere = new Map(clavesMonitor ? clavesMonitor.split(',').map((x) => [x.split('|')[0], x] as [string, string]) : []);
    const soltar = (id: string) => {
      const m = monitores.current.get(id);
      if (!m) return;
      m.flujo.getTracks().forEach((t) => t.stop());
      m.nodos.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          /* suelto */
        }
      });
      monitores.current.delete(id);
    };
    for (const id of [...monitores.current.keys()]) if (quiere.get(id) !== monitores.current.get(id)?.llave) soltar(id);
    for (const [id, llave] of quiere) {
      if (monitores.current.has(id)) continue;
      const pista = prRef.current.pistas.find((q) => q.id === id);
      const en = entradas[id] || {};
      if (!pista) continue;
      void navigator.mediaDevices
        ?.getUserMedia({ audio: { ...(en.d ? { deviceId: { exact: en.d } } : {}), channelCount: { ideal: 2 }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
        .then((flujo) => {
          const destino = vivo ? motor.current?.entradaDePista(pista) : null;
          const c = motor.current?.contexto();
          if (!destino || !c || monitores.current.has(id)) {
            flujo.getTracks().forEach((t) => t.stop());
            return;
          }
          const fuente = c.createMediaStreamSource(flujo);
          const nodos: AudioNode[] = [fuente];
          if (en.c === 'I' || en.c === 'D') {
            const lados = c.createChannelSplitter(2);
            const uno = c.createGain();
            fuente.connect(lados);
            lados.connect(uno, en.c === 'I' ? 0 : 1);
            uno.connect(destino);
            nodos.push(lados, uno);
          } else fuente.connect(destino);
          monitores.current.set(id, { llave, flujo, nodos });
          leerAparatos();
        })
        .catch(() => setAviso(tr('sinMicrofono', 'No se pudo usar el micrófono')));
    }
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clavesMonitor]);
  useEffect(
    () => () => {
      for (const m of monitores.current.values()) {
        m.flujo.getTracks().forEach((t) => t.stop());
        m.nodos.forEach((n) => n.disconnect());
      }
      monitores.current.clear();
    },
    [],
  );
  // LOS MEDIDORES DE CADA PISTA (2026-09-30): mientras suena, cada cuadro se escribe el alto de cada
  // lado directo en el DOM (sin volver a dibujar el editor).
  useEffect(() => {
    if (!modoAudio) return undefined;
    let id = 0;
    const cero = () =>
      document.querySelectorAll<HTMLElement>('.ev_medidor_lado').forEach((l) => l.style.setProperty('--nivel', '0'));
    if (!sonando && !monitoreando) {
      cero();
      return undefined;
    }
    const mirar = () => {
      document.querySelectorAll<HTMLElement>('.ev_medidor[data-pista]').forEach((m) => {
        const n = motor.current?.niveles(m.dataset.pista || '') || [0, 0];
        const lados = m.querySelectorAll<HTMLElement>('.ev_medidor_lado');
        for (let k = 0; k < 2; k += 1) {
          const db = n[k] > 0 ? 20 * Math.log10(n[k]) : -60;
          const x = Math.max(0, Math.min(1, (db + 48) / 48));
          lados[k]?.style.setProperty('--nivel', x.toFixed(3));
          lados[k]?.classList.toggle('ev_satura', n[k] >= 0.99);
        }
        // La luz roja queda prendida hasta que se le hace clic.
        if (n[0] >= 0.99 || n[1] >= 0.99) m.querySelector('.ev_medidor_pico')?.classList.add('ev_rojo');
      });
      id = requestAnimationFrame(mirar);
    };
    id = requestAnimationFrame(mirar);
    return () => {
      cancelAnimationFrame(id);
      cero();
    };
  }, [sonando, modoAudio, monitoreando]);
  return { cambiarBus, fuenteMixer, mixerVisible, alternarMixer };
}
