// PIZARRITA EDIT PRO EN VIVO: el gesto propio mientras se hace, lo de los demás y quién está
// (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Proyecto } from './montajeVideo';
import { diferencias, hayCambios } from './montajeVivo';
import type { Cambios, Presente } from './montajeVivo';
import type { CanalIdea } from '../comun/canal';

export interface EntraEnVivoEditor {
  prRef: React.MutableRefObject<Proyecto>;
  pr: Proyecto;
  ventanaRef: React.RefObject<HTMLDivElement>;
  apretado: React.MutableRefObject<boolean>;
  prAlApretar: React.MutableRefObject<Proyecto>;
  canal: CanalIdea;
  recomponerLuego: React.MutableRefObject<boolean>;
  recomponerRef: React.MutableRefObject<() => void>;
  idea: number;
  puedeEditar: boolean;
  ajenos: React.MutableRefObject<Map<string, { c: Cambios; hasta: number; }>>;
  cursor: number;
  clipSel: string | null;
}

export function useEnVivoEditor(p: EntraEnVivoEditor) {
  const { prRef, pr, ventanaRef, apretado, prAlApretar, canal, recomponerLuego, recomponerRef, idea, puedeEditar, ajenos, cursor, clipSel } = p;
  prRef.current = pr;
  const gestoMandado = useRef(false);
  const ultimoGesto = useRef(0);
  const timerGesto = useRef(0);
  useEffect(() => {
    const baja = (e: PointerEvent) => {
      if (!ventanaRef.current?.contains(e.target as Node)) return;
      apretado.current = true;
      prAlApretar.current = prRef.current;
    };
    const sube = () => {
      if (!apretado.current) return;
      apretado.current = false;
      // Después de que el gesto se asiente (sus oyentes corren después de este).
      window.setTimeout(() => {
        window.clearTimeout(timerGesto.current);
        if (gestoMandado.current) {
          gestoMandado.current = false;
          canal.montaje({ que: 'suelto' });
        }
        if (recomponerLuego.current) {
          recomponerLuego.current = false;
          recomponerRef.current();
        }
      }, 0);
    };
    document.addEventListener('pointerdown', baja, true);
    document.addEventListener('pointerup', sube, true);
    document.addEventListener('pointercancel', sube, true);
    return () => {
      document.removeEventListener('pointerdown', baja, true);
      document.removeEventListener('pointerup', sube, true);
      document.removeEventListener('pointercancel', sube, true);
    };
  }, [idea]);
  // Mientras se arrastra, los demás ven el gesto (uno cada 60 ms como mucho).
  useEffect(() => {
    if (!apretado.current || !puedeEditar) return;
    const mandar = () => {
      if (!apretado.current) return;
      ultimoGesto.current = Date.now();
      const c = diferencias(prAlApretar.current, prRef.current);
      if (!hayCambios(c) && !gestoMandado.current) return;
      gestoMandado.current = true;
      canal.montaje({ que: 'cambios', cambios: c });
    };
    window.clearTimeout(timerGesto.current);
    const falta = 60 - (Date.now() - ultimoGesto.current);
    if (falta <= 0) mandar();
    else timerGesto.current = window.setTimeout(mandar, falta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pr]);
  // Lo que llega de los demás.
  const [presentes, setPresentes] = useState<Map<number, Presente>>(new Map());
  useEffect(
    () =>
      canal.escucharMontaje((m) => {
        const ahora = Date.now();
        if (m.que === 'cambios' && m.cambios) {
          if (m.fin) {
            const k = `${m.pid}:f`;
            const viejo = ajenos.current.get(k);
            ajenos.current.set(k, { c: { ...(viejo && viejo.hasta >= ahora ? viejo.c : {}), ...m.cambios }, hasta: ahora + 5000 });
            ajenos.current.delete(`${m.pid}:g`);
          } else ajenos.current.set(`${m.pid}:g`, { c: m.cambios, hasta: ahora + 4000 });
          recomponerRef.current();
          return;
        }
        if (m.que === 'suelto') {
          if (ajenos.current.delete(`${m.pid}:g`)) recomponerRef.current();
          return;
        }
        if (m.que === 'aca') {
          setPresentes((prev) => new Map(prev).set(m.pid, { pid: m.pid, nombre: m.nombre, cursor: m.cursor ?? 0, clip: m.clip ?? null, visto: ahora }));
          return;
        }
        if (m.que === 'chau') {
          setPresentes((prev) => {
            const n = new Map(prev);
            n.delete(m.pid);
            return n;
          });
          if (ajenos.current.delete(`${m.pid}:g`)) recomponerRef.current();
        }
      }),
    [idea],
  );
  // Lo de los demás que venció y quién dejó de estar (sin noticias en 8 s).
  useEffect(() => {
    const t = window.setInterval(() => {
      const ahora = Date.now();
      if ([...ajenos.current.values()].some((a) => a.hasta < ahora)) recomponerRef.current();
      setPresentes((prev) => {
        if (![...prev.values()].some((x) => ahora - x.visto > 8000)) return prev;
        const n = new Map(prev);
        for (const [k, x] of n) if (ahora - x.visto > 8000) n.delete(k);
        return n;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, []);
  // Dónde estoy: el cabezal y el clip elegido (con freno), y un pulso cada 3 s.
  const acaRef = useRef({ cursor: 0, clip: null as string | null });
  acaRef.current = { cursor, clip: clipSel };
  const ultimoAca = useRef(0);
  const timerAca = useRef(0);
  const mandarAca = () => {
    ultimoAca.current = Date.now();
    canal.montaje({ que: 'aca', cursor: Math.round(acaRef.current.cursor * 1000) / 1000, clip: acaRef.current.clip });
  };
  useEffect(() => {
    window.clearTimeout(timerAca.current);
    const falta = 250 - (Date.now() - ultimoAca.current);
    if (falta <= 0) mandarAca();
    else timerAca.current = window.setTimeout(mandarAca, falta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, clipSel]);
  useEffect(() => {
    const t = window.setInterval(mandarAca, 3000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idea]);
  return { presentes };
}
