import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Pista, Proyecto } from './montajeVideo';
import { colorResuelto } from './editorVideoComun';
import { curvaDe, valorDeCurva, yDeCurva } from './autoCurvas';

// LOS CARRILES DE AUTOMATIZACIÓN DE EDIT PRO (2026-11-23, JP: «2 dale», ver varias curvas a la
// vez como en Pro Tools y Live). Debajo de una pista, un carril por curva: el volumen, el paneo o
// un parámetro de un plugin (las mismas claves que el botón A, autoCurvas.ts). Cada carril tiene
// su propio lienzo y sus propios gestos, así la pista no cambia.
//
// Los carriles viven en el proyecto (`Proyecto.carriles`, montajeVideo.ts): se ven igual para
// todos y quedan al volver a abrir.
//
// Gestos: clic pone un punto donde se hizo (en el carril no hace falta acertarle a la línea) y lo
// deja tomado; arrastrar un punto lo mueve; ⌥clic en un punto lo saca.

export const ALTO_CARRIL = { min: 28, max: 220, normal: 48 };

export function CarrilAuto({
  pr,
  pista,
  clave,
  alto,
  ancho,
  desde,
  pps,
  cursor,
  puede,
  setPr,
  aplicar,
  confirmarGesto,
}: {
  pr: Proyecto;
  pista: Pista;
  clave: string;
  alto: number;
  ancho: number;
  desde: number;
  pps: number;
  cursor: number;
  puede: boolean;
  setPr: (p: Proyecto) => void;
  aplicar: (p: Proyecto) => void;
  confirmarGesto: (previo: Proyecto, actual: Proyecto) => void;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  // El gesto: el proyecto de antes, el último que se mostró y el punto que se lleva.
  const gesto = useRef<{ base: Proyecto; ultimo: Proyecto; k: number } | null>(null);
  const curva = curvaDe(pr, pista, clave);
  const aX = (t: number) => t * pps - desde;

  useEffect(() => {
    const c = lienzo.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(ancho * dpr);
    c.height = Math.round(alto * dpr);
    const g = c.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const csv = getComputedStyle(c.closest('.ev_ventana') || document.documentElement);
    const fondo = colorResuelto(csv.getPropertyValue('--ev-pista').trim()) || '#202226';
    g.fillStyle = fondo;
    g.fillRect(0, 0, ancho, alto);
    // Una raya tenue arriba, para separarlo de lo de encima.
    g.fillStyle = 'rgba(255,255,255,.08)';
    g.fillRect(0, 0, ancho, 1);
    if (!curva) {
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.font = '11px system-ui, sans-serif';
      g.fillText('—', 6, alto / 2 + 4);
    } else {
      const yv = (v: number) => yDeCurva(curva, v, alto);
      // La línea del medio (el valor del medio de la escala), tenue.
      g.fillStyle = 'rgba(255,255,255,.06)';
      g.fillRect(0, Math.round(alto / 2), ancho, 1);
      const pts = curva.pts;
      g.strokeStyle = curva.color;
      g.fillStyle = curva.color;
      g.lineWidth = 1.5;
      g.beginPath();
      if (pts.length === 0) {
        g.setLineDash([4, 4]);
        g.moveTo(0, yv(curva.base));
        g.lineTo(ancho, yv(curva.base));
      } else {
        g.moveTo(0, yv(pts[0][1]));
        let yAntes = yv(pts[0][1]);
        for (const [tp, v] of pts) {
          if (curva.forma === 'escalon') g.lineTo(aX(tp), yAntes);
          yAntes = yv(v);
          g.lineTo(aX(tp), yAntes);
        }
        g.lineTo(ancho, yAntes);
      }
      g.stroke();
      g.setLineDash([]);
      g.lineWidth = 1;
      for (const [tp, v] of pts) g.fillRect(Math.round(aX(tp)) - 2.5, Math.round(yv(v)) - 2.5, 5, 5);
      const k = gesto.current?.k;
      const tomado = k !== undefined ? pts[k] : undefined;
      if (tomado) {
        const texto = curva.texto(tomado[1]);
        g.font = '11px system-ui, sans-serif';
        const w = g.measureText(texto).width + 8;
        const x = Math.min(ancho - w - 2, Math.max(2, aX(tomado[0]) + 8));
        const y = Math.min(alto - 16, Math.max(2, yv(tomado[1]) - 8));
        g.fillStyle = 'rgba(0,0,0,.75)';
        g.fillRect(x, y, w, 14);
        g.fillStyle = curva.color;
        g.textBaseline = 'middle';
        g.fillText(texto, x + 4, y + 7.5);
        g.textBaseline = 'alphabetic';
      }
    }
    g.fillStyle = '#ff4d4d';
    g.fillRect(Math.round(aX(cursor)), 0, 1, alto);
  });

  const lugar = (e: { clientX: number; clientY: number }) => {
    const r = lienzo.current!.getBoundingClientRect();
    const px = e.clientX - r.left;
    return { px, py: e.clientY - r.top, t: Math.max(0, (px + desde) / pps) };
  };
  const bajar = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!puede || !curva || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const { px, py, t } = lugar(e);
    const pts = curva.pts;
    const cerca = pts.findIndex(([tp, v]) => Math.abs(aX(tp) - px) <= 5 && Math.abs(yDeCurva(curva, v, alto) - py) <= 5);
    if (cerca >= 0 && e.altKey) {
      aplicar(curva.poner(pr, pts.filter((_x, i) => i !== cerca)));
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* sin captura */
    }
    if (cerca >= 0) {
      gesto.current = { base: pr, ultimo: pr, k: cerca };
      return;
    }
    const tt = Math.round(t * 1000) / 1000;
    const v = curva.redondear(valorDeCurva(curva, py, alto));
    const nuevos = [...pts.filter((x) => x[0] !== tt), [tt, v] as [number, number]].sort((x, y) => x[0] - y[0]);
    const k = nuevos.findIndex((x) => x[0] === tt);
    const ahora = curva.poner(pr, nuevos);
    gesto.current = { base: pr, ultimo: ahora, k };
    setPr(ahora);
  };
  const mover = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const gs = gesto.current;
    if (!gs) return;
    const p = gs.ultimo.pistas.find((q) => q.id === pista.id);
    const cv = p ? curvaDe(gs.ultimo, p, clave) : null;
    if (!cv || !cv.pts[gs.k]) return;
    const { py, t } = lugar(e);
    const pts = cv.pts.slice();
    const lo = gs.k > 0 ? pts[gs.k - 1][0] + 0.001 : 0;
    const hi = gs.k < pts.length - 1 ? pts[gs.k + 1][0] - 0.001 : Infinity;
    pts[gs.k] = [Math.round(Math.max(lo, Math.min(hi, t)) * 1000) / 1000, cv.redondear(valorDeCurva(cv, py, alto))];
    gs.ultimo = cv.poner(gs.ultimo, pts);
    setPr(gs.ultimo);
  };
  const soltar = () => {
    const gs = gesto.current;
    if (!gs) return;
    gesto.current = null;
    if (gs.ultimo !== gs.base) confirmarGesto(gs.base, gs.ultimo);
  };

  return (
    <canvas
      ref={lienzo}
      className="ev_lienzo ev_lienzo_carril"
      style={{ width: ancho, height: alto, display: 'block', cursor: puede && curva ? 'crosshair' : 'default', touchAction: 'none' }}
      onPointerDown={bajar}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    />
  );
}
