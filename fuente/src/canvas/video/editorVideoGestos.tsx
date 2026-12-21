// PIZARRITA EDIT PRO, GESTOS: arrastrar, recortar y mover en la línea de tiempo (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef } from 'react';
import { pegarATiempo } from '../audio/compas';
import type { Tempo } from '../audio/compas';
import { PreviaVideo } from './previaVideo';
import {
  clipEn,
  dividir,
  finClip,
  largoClip,
  moverClip,
  recortarBorde,
  tiempoFuente,
  sinTiempo,
  gananciaCurva,
  limpiarCurva,
  estadoMov,
  ponerPunto
} from './montajeVideo';
import { curvaDe, yDeCurva, valorDeCurva } from './autoCurvas';
import type { Clip, Movimiento, Pista, Proyecto } from './montajeVideo';
import type { Pintura } from './pinturaVideo';
import type { Herramienta, Vistas } from './barraHerramientasVideo';
import {
  corteEn,
  deslizarClip,
  deslizarContenido,
  esMagnetica,
  moverMagnetico,
  principalDe,
  recorteCadena,
  recorteRodante,
  velocidadClip,
  seguirAnclas,
} from './lineaMagnetica';
import { FuenteVideo, BORDE, ZOOM_MAX, Arrastre, ParamAnim, RANGO_ANIM, yDeAnim, animDeY, geomOnda, yDeGanancia, gananciaDeY, conSonido, lineaDeFuente } from './editorVideoComun';
import { Rango } from './editorVideoComun';

export interface EntraGestosEditor {
  desde: number;
  pps: number;
  pr: Proyecto;
  lienzos: React.MutableRefObject<Map<string, HTMLCanvasElement>>;
  anclas: { t: number; llave: string; tipo: string; rotulo: string; vista?: React.ReactNode; dura?: number | undefined; autor?: string | undefined; }[];
  irA: (t: number) => void;
  vistas: Vistas;
  verCompases: boolean;
  tempoV: Tempo;
  ventanaRef: React.RefObject<HTMLDivElement>;
  sel: Rango | null;
  selPistas: string[] | null;
  setSelPistas: React.Dispatch<React.SetStateAction<string[] | null>>;
  cursor: number;
  setSel: React.Dispatch<React.SetStateAction<Rango | null>>;
  setArrastre: React.Dispatch<React.SetStateAction<Arrastre>>;
  principal: { f: string; dura: number; };
  fuentes: FuenteVideo[];
  setPr: React.Dispatch<React.SetStateAction<Proyecto>>;
  marcoRef: React.RefObject<HTMLDivElement>;
  ppsTodo: number;
  setZoom: React.Dispatch<React.SetStateAction<number | null>>;
  herramienta: Herramienta;
  puedeEditar: boolean;
  verAuto: Record<string, string>;
  altoDe: (p: Pista) => number;
  aplicar: (cambiado: Proyecto) => void;
  setClipSel: React.Dispatch<React.SetStateAction<string | null>>;
  enSel: (p: Pista) => boolean;
  conPistas: (f: (p: Pista) => Pista) => Proyecto;
  animParam: ParamAnim | null;
  clipSel: string | null;
  retime: boolean;
  arrastre: Arrastre;
  sonando: boolean;
  pintura: Pintura | null;
  setSkim: React.Dispatch<React.SetStateAction<number | null>>;
  motor: React.MutableRefObject<PreviaVideo | null>;
  setFantasma: React.Dispatch<React.SetStateAction<{ pista: string; en: number; t: number; } | null>>;
  skim: number | null;
  confirmarGesto: (previo: Proyecto, actual: Proyecto) => void;
  fantasma: { pista: string; en: number; t: number; } | null;
  clipsDeGrupo: (g?: string | undefined) => { c: Clip; p: Pista; }[];
  moverGrupo: (g: string, d: number) => Proyecto;
  darPaso: (previo: Proyecto, nuevo: Proyecto) => void;
  setVersion: React.Dispatch<React.SetStateAction<number>>;
}

export function useGestosEditor(p: EntraGestosEditor) {
  const { desde, pps, pr, lienzos, anclas, irA, vistas, verCompases, tempoV, ventanaRef, sel, selPistas, setSelPistas, cursor, setSel, setArrastre, principal, fuentes, setPr, marcoRef, ppsTodo, setZoom, herramienta, puedeEditar, verAuto, altoDe, aplicar, setClipSel, enSel, conPistas, animParam, clipSel, retime, arrastre, sonando, pintura, setSkim, motor, setFantasma, skim, confirmarGesto, fantasma, clipsDeGrupo, moverGrupo, darPaso, setVersion } = p;
  const tDeX = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, (clientX - r.left + desde) / pps);
  };
  const pistaDeY = (clientY: number, tipo: 'video' | 'audio'): Pista | null => {
    for (const p of pr.pistas) {
      const cv = lienzos.current.get(p.id);
      if (!cv) continue;
      const r = cv.getBoundingClientRect();
      if (clientY >= r.top && clientY < r.bottom) return p.tipo === tipo ? p : null;
    }
    return null;
  };
  const alBajarRegla = (e: React.PointerEvent<HTMLCanvasElement>, pista?: string) => {
    const t0 = tDeX(e.clientX, e.currentTarget);
    // En la regla, un clic en una marca lleva el cabezal a ella.
    if (!pista && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const m = anclas.find((a) => Math.abs(a.t - t0) * pps <= 5);
      if (m) {
        irA(m.t);
        return;
      }
    }
    const t = vistas.iman && verCompases ? pegarATiempo(t0, tempoV, 8 / pps) : t0;
    e.currentTarget.setPointerCapture(e.pointerId);
    ventanaRef.current?.focus();
    // Ctrl (⌘) en una pista, con algo elegido: la suma o la saca de lo elegido.
    if (pista && sel && (e.ctrlKey || e.metaKey)) {
      const base = selPistas || pr.pistas.map((q) => q.id);
      const nuevas = base.includes(pista) ? base.filter((x) => x !== pista) : [...base, pista];
      setSelPistas(nuevas.length ? nuevas : null);
      return;
    }
    if (e.shiftKey) {
      const ancla = sel ? (Math.abs(t - sel.a) < Math.abs(t - sel.b) ? sel.b : sel.a) : cursor;
      setSel({ a: Math.min(ancla, t), b: Math.max(ancla, t) });
      if (pista && selPistas && !selPistas.includes(pista)) setSelPistas([...selPistas, pista]);
      setArrastre({ tipo: 'elegir', desde: ancla });
      return;
    }
    // LAS ORILLAS DE LO ELEGIDO (2026-09-30, JP: «la selección se tiene que poder agrandar en ancho
    // desde las orillas»): tomar una orilla la corre; la otra queda donde está.
    const orilla = orillaDeSel(t);
    if (orilla !== null) {
      setArrastre({ tipo: 'elegir', desde: orilla });
      return;
    }
    setSel(null);
    setSelPistas(pista ? [pista] : null);
    irA(t);
    setArrastre({ tipo: 'elegir', desde: t });
  };
  // Si `t` cae en una orilla de lo elegido, la OTRA orilla (la que queda fija); si no, null.
  const orillaDeSel = (t: number): number | null => {
    if (!sel) return null;
    const tol = BORDE / pps;
    if (Math.abs(t - sel.a) <= tol) return sel.b;
    if (Math.abs(t - sel.b) <= tol) return sel.a;
    return null;
  };
  // Cuánto archivo tiene un clip (0 = sin tope: títulos, imágenes, dibujos).
  const duraDe = (c: Clip): number => {
    if (sinTiempo(c)) return 0;
    if (c.f === principal.f) return principal.dura;
    return fuentes.find((f) => f.f === c.f)?.dura || 0;
  };
  const esPrincipal = (p: Pista) => principalDe(pr)?.id === p.id;
  // Un gesto de herramienta: cada movimiento rearma desde lo de antes (`base`) y lo muestra.
  const verGesto = (base: Proyecto, pista: string, f: (p: Pista) => Pista) => {
    const nuevo = { ...base, pistas: base.pistas.map((q) => (q.id === pista ? f(q) : q)) };
    setPr(seguirAnclas(base, nuevo));
  };
  const zoomEn = (t: number, k: number) => {
    const m = marcoRef.current;
    const nuevo = Math.min(ZOOM_MAX, Math.max(ppsTodo, pps * k));
    setZoom(Math.abs(nuevo - ppsTodo) < 0.01 ? null : nuevo);
    const x = m ? t * pps - m.scrollLeft : 0;
    requestAnimationFrame(() => {
      if (m) m.scrollLeft = Math.max(0, t * nuevo - x);
    });
  };
  const alBajarPista = (p: Pista, e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget;
    const t = tDeX(e.clientX, el);
    el.setPointerCapture(e.pointerId);
    ventanaRef.current?.focus();
    const h = herramienta;
    const edita = puedeEditar && !p.bloq;
    const c = clipEn(p, t);
    const tol = BORDE / pps;
    // Las que no miran los clips.
    if (h === 'mano') {
      setArrastre({ tipo: 'mano', x0: e.clientX, s0: marcoRef.current?.scrollLeft || 0 });
      return;
    }
    if (h === 'lupa') {
      zoomEn(t, e.altKey ? 0.5 : 2);
      return;
    }
    // LA AUTOMATIZACIÓN (si se ve en esta pista): tomar un punto lo mueve (⌥clic lo saca); tocar la
    // línea pone uno ahí y lo deja tomado.
    // La curva es la de la pista (volumen, paneo) o la de un parámetro de un plugin: autoCurvas.ts.
    const pa = verAuto[p.id];
    const cv = curvaDe(pr, p, pa);
    if (pa && cv && edita && (h === 'seleccion' || h === 'posicion' || h === 'recortar')) {
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      const hh = altoDe(p);
      const pts = cv.pts;
      const cerca = pts.findIndex(([tp, v]) => Math.abs(tp * pps - desde - px) <= 5 && Math.abs(yDeCurva(cv, v, hh) - py) <= 5);
      if (cerca >= 0) {
        if (e.altKey) {
          aplicar(cv.poner(pr, pts.filter((_x, i) => i !== cerca)));
          return;
        }
        setArrastre({ tipo: 'auto', pista: p.id, param: pa, k: cerca, base: pr });
        return;
      }
      const actual = cv.valorEn(t);
      if (Math.abs(yDeCurva(cv, actual, hh) - py) <= 5) {
        const tt = Math.round(t * 1000) / 1000;
        const nuevos = [...pts.filter((x) => x[0] !== tt), [tt, cv.redondear(actual)] as [number, number]].sort((x, y) => x[0] - y[0]);
        const k = nuevos.findIndex((x) => x[0] === tt);
        setPr(cv.poner(pr, nuevos));
        setArrastre({ tipo: 'auto', pista: p.id, param: pa, k, base: pr });
        return;
      }
    }
    if (h === 'rango' || h === 'lapiz' || h === 'texto') {
      setClipSel(null);
      alBajarRegla(e, p.id);
      return;
    }
    // Una orilla de lo elegido gana sobre los clips que haya debajo; Ctrl suma o saca la pista.
    if (h !== 'cuchilla' && !e.shiftKey && ((orillaDeSel(t) !== null && enSel(p)) || (sel && (e.ctrlKey || e.metaKey)))) {
      alBajarRegla(e, p.id);
      return;
    }
    if (h === 'cuchilla') {
      if (!edita) return;
      if (e.shiftKey) aplicar(conPistas((q) => dividir(q, t)));
      else aplicar({ ...pr, pistas: pr.pistas.map((q) => (q.id === p.id ? dividir(q, t) : q)) });
      return;
    }
    // EN EL CLIP MISMO (con Selección, Posición o Recortar): la barra de velocidad, los tiradores
    // del desvanecido (arriba, en las puntas) y la línea de volumen (⌥clic pone o saca un punto).
    if (c && edita && (h === 'seleccion' || h === 'posicion' || h === 'recortar')) {
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      const xa = c.en * pps - desde;
      const xb = finClip(c) * pps - desde;
      if (animParam && c.id === clipSel && p.tipo === 'video') {
        const h0 = altoDe(p);
        const pts = (c.mov?.p || []).map((q, i) => ({ i, x: (c.en + q.t) * pps - desde, y: yDeAnim(animParam, q[animParam], h0) }));
        const cerca = pts.find((q) => Math.abs(q.x - px) <= 5 && Math.abs(q.y - py) <= 5);
        const tl = Math.round(Math.max(0, Math.min(largoClip(c), t - c.en)) * 1000) / 1000;
        const cambiarMovDe = (m: Movimiento | null) =>
          aplicar({ ...pr, pistas: pr.pistas.map((q) => (q.id !== p.id ? q : { ...q, clips: q.clips.map((x) => (x.id !== c.id ? x : m && m.p.length ? { ...x, mov: m } : (({ mov: _m, ...r }) => r)(x))) })) });
        if (cerca) {
          if (e.altKey) cambiarMovDe(c.mov ? { ...c.mov, p: c.mov.p.filter((_q, i) => i !== cerca.i) } : null);
          else setArrastre({ tipo: 'animPunto', id: c.id, pista: p.id, k: cerca.i, base: pr });
          return;
        }
        const yl = yDeAnim(animParam, estadoMov(c.mov, tl)[animParam], h0);
        if (Math.abs(py - yl) <= 4) {
          if (e.altKey) cambiarMovDe(ponerPunto(c.mov, tl, {}));
          else setArrastre({ tipo: 'animLinea', id: c.id, pista: p.id, y0: py, base: pr });
          return;
        }
      }
      if (retime && c.id === clipSel && py <= 13 && Math.abs(px - xb) <= 9) {
        setArrastre({ tipo: 'retime', id: c.id, pista: p.id, base: pr });
        return;
      }
      if (py <= 10 && xb - xa > 24) {
        const xe = xa + (c.entra?.d || 0) * pps;
        const xs = xb - (c.sale?.d || 0) * pps;
        const lado = Math.abs(px - (xe + 3)) <= 6 ? 'entra' : Math.abs(px - (xs - 3)) <= 6 ? 'sale' : null;
        if (lado) {
          setClipSel(c.id);
          setArrastre({ tipo: 'fundido', id: c.id, pista: p.id, lado, base: pr });
          return;
        }
      }
      if (conSonido(p.tipo, c) && px - xa > BORDE && xb - px > BORDE) {
        const { oy, oh } = geomOnda(p.tipo, altoDe(p));
        const vol = c.vol ?? 1;
        const puntos = (c.curva || []).map((q, i) => ({ i, x: lineaDeFuente(c, q[0]) * pps - desde, y: yDeGanancia(vol * q[1], oy, oh) }));
        const cerca = puntos.find((q) => Math.abs(q.x - px) <= 5 && Math.abs(q.y - py) <= 5);
        const cambiarCurva = (k: [number, number][] | null) =>
          aplicar({
            ...pr,
            pistas: pr.pistas.map((q) =>
              q.id !== p.id
                ? q
                : {
                    ...q,
                    clips: q.clips.map((x) => {
                      if (x.id !== c.id) return x;
                      const n: Clip = { ...x };
                      const l = k ? limpiarCurva(k) : null;
                      if (l) n.curva = l;
                      else delete n.curva;
                      return n;
                    }),
                  },
            ),
          });
        if (cerca) {
          setClipSel(c.id);
          if (e.altKey) cambiarCurva((c.curva || []).filter((_q, i) => i !== cerca.i));
          else setArrastre({ tipo: 'punto', id: c.id, pista: p.id, k: cerca.i, base: pr });
          return;
        }
        const tf = tiempoFuente(c, t);
        const g = vol * gananciaCurva(c, tf);
        if (Math.abs(py - yDeGanancia(g, oy, oh)) <= 3) {
          setClipSel(c.id);
          if (e.altKey) cambiarCurva([...(c.curva || []), [Math.round(tf * 1000) / 1000, gananciaCurva(c, tf)]]);
          else setArrastre({ tipo: 'volumen', id: c.id, pista: p.id, g0: g, base: pr });
          return;
        }
      }
    }
    // ¿En un borde? (del clip que está ahí, o del que termina justo ahí)
    const borde = p.clips.find((q) => Math.abs(q.en - t) <= tol) || p.clips.find((q) => Math.abs(finClip(q) - t) <= tol);
    if (h === 'recortar' && edita) {
      const corte = corteEn(p, borde ? (Math.abs(borde.en - t) <= tol ? borde.en : finClip(borde)) : t, tol);
      if (corte && Math.abs(corte.der.en - t) <= tol * 0.6) {
        setClipSel(corte.der.id);
        setArrastre({ tipo: 'rodar', izq: corte.izq.id, der: corte.der.id, pista: p.id, base: pr });
        return;
      }
      if (borde) {
        // Del lado del borde donde está el mouse: el final del de la izquierda o el comienzo del de la derecha.
        const lado: 'a' | 'b' = corte ? (t < corte.der.en ? 'b' : 'a') : Math.abs(borde.en - t) <= tol ? 'a' : 'b';
        const id = corte ? (lado === 'b' ? corte.izq.id : corte.der.id) : borde.id;
        setClipSel(id);
        setArrastre({ tipo: 'cadena', id, pista: p.id, lado, base: pr });
        return;
      }
      if (c) {
        setClipSel(c.id);
        setArrastre(e.altKey ? { tipo: 'slide', id: c.id, pista: p.id, t0: t, base: pr } : { tipo: 'slip', id: c.id, pista: p.id, t0: t, base: pr });
        return;
      }
    }
    if (borde && edita && !e.shiftKey && h !== 'recortar') {
      const lado = Math.abs(borde.en - t) <= tol ? 'a' : 'b';
      setClipSel(borde.id);
      // En la principal magnética, la Selección recorta en cadena (como Final Cut).
      if (h === 'seleccion' && esMagnetica(pr) && esPrincipal(p)) setArrastre({ tipo: 'cadena', id: borde.id, pista: p.id, lado, base: pr });
      else setArrastre({ tipo: 'borde', id: borde.id, pista: p.id, lado });
      return;
    }
    if (c && !e.shiftKey) {
      setClipSel(c.id);
      if (edita && h !== 'recortar') setArrastre({ tipo: 'mover', id: c.id, tipoPista: p.tipo, dx: t - c.en, x0: e.clientX, y0: e.clientY, movio: false });
      irA(t);
      return;
    }
    setClipSel(null);
    alBajarRegla(e, p.id);
  };
  // El cursor dice qué va a pasar con cada herramienta.
  const cursorPara = (p: Pista, t: number, alt: boolean): string => {
    const h = herramienta;
    if (h === 'mano') return 'grab';
    if (h === 'lupa') return alt ? 'zoom-out' : 'zoom-in';
    if (h !== 'cuchilla' && orillaDeSel(t) !== null && enSel(p)) return 'ew-resize';
    if (h === 'rango' || h === 'lapiz' || h === 'texto') return 'text';
    if (!puedeEditar || p.bloq) return 'default';
    if (h === 'cuchilla') return 'crosshair';
    const tol = BORDE / pps;
    const enBorde = p.clips.some((q) => Math.abs(q.en - t) <= tol || Math.abs(finClip(q) - t) <= tol);
    if (h === 'recortar') {
      const corte = corteEn(p, t, tol);
      if (corte && Math.abs(corte.der.en - t) <= tol * 0.6) return 'col-resize';
      if (enBorde) return 'ew-resize';
      return clipEn(p, t) ? (alt ? 'move' : 'grab') : 'default';
    }
    return enBorde ? 'ew-resize' : clipEn(p, t) ? 'grab' : 'text';
  };
  const alMover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget;
    if (!arrastre) {
      const idp = el.dataset.pista;
      const p = pr.pistas.find((q) => q.id === idp);
      const t = tDeX(e.clientX, el);
      if (p) el.style.cursor = cursorPara(p, t, e.altKey);
      // Skimming: el visor muestra lo que hay bajo el mouse, sin mover el cabezal.
      if (vistas.skimming && !sonando && !pintura) {
        setSkim(t);
        motor.current?.asomar(t);
      }
      return;
    }
    const t = tDeX(e.clientX, el);
    if (arrastre.tipo === 'mano') {
      const m = marcoRef.current;
      if (m) m.scrollLeft = Math.max(0, arrastre.s0 - (e.clientX - arrastre.x0));
      return;
    }
    if (arrastre.tipo === 'auto') {
      const a = arrastre;
      const p0 = a.base.pistas.find((q) => q.id === a.pista);
      const pNow = pr.pistas.find((q) => q.id === a.pista);
      const cv = pNow ? curvaDe(pr, pNow, a.param) : null;
      if (!p0 || !pNow || !cv) return;
      const pts = cv.pts.slice();
      if (!pts[a.k]) return;
      const r = el.getBoundingClientRect();
      const v = cv.redondear(valorDeCurva(cv, e.clientY - r.top, altoDe(pNow)));
      const lo = a.k > 0 ? pts[a.k - 1][0] + 0.001 : 0;
      const hi = a.k < pts.length - 1 ? pts[a.k + 1][0] - 0.001 : Infinity;
      pts[a.k] = [Math.round(Math.max(lo, Math.min(hi, t)) * 1000) / 1000, v];
      setPr(cv.poner(pr, pts));
      return;
    }
    if (arrastre.tipo === 'cadena') {
      const a = arrastre;
      const c = a.base.pistas.flatMap((q) => q.clips).find((q) => q.id === a.id);
      if (c) verGesto(a.base, a.pista, (q) => recorteCadena(q, a.id, a.lado, t, duraDe(c)));
      return;
    }
    if (arrastre.tipo === 'rodar') {
      const a = arrastre;
      const cs = a.base.pistas.flatMap((q) => q.clips);
      const izq = cs.find((q) => q.id === a.izq);
      const der = cs.find((q) => q.id === a.der);
      if (izq && der) verGesto(a.base, a.pista, (q) => recorteRodante(q, a.izq, a.der, t, duraDe(izq), duraDe(der)));
      return;
    }
    if (arrastre.tipo === 'slip') {
      const a = arrastre;
      const c = a.base.pistas.flatMap((q) => q.clips).find((q) => q.id === a.id);
      if (c) verGesto(a.base, a.pista, (q) => deslizarContenido(q, a.id, t - a.t0, duraDe(c)));
      return;
    }
    if (arrastre.tipo === 'slide') {
      const a = arrastre;
      verGesto(a.base, a.pista, (q) => deslizarClip(q, a.id, t - a.t0, duraDe));
      return;
    }
    if ((arrastre.tipo === 'animPunto' || arrastre.tipo === 'animLinea') && animParam) {
      const a = arrastre;
      const k = animParam;
      const pista = a.base.pistas.find((q) => q.id === a.pista);
      const c0 = pista?.clips.find((q) => q.id === a.id);
      if (!pista || !c0) return;
      const h0 = altoDe(pista);
      const y = e.clientY - el.getBoundingClientRect().top;
      const v = animDeY(k, y, h0);
      let m: Movimiento;
      if (a.tipo === 'animPunto') {
        const p = (c0.mov?.p || []).slice();
        if (!p[a.k]) return;
        const lo = a.k > 0 ? p[a.k - 1].t + 0.02 : 0;
        const hi = a.k < p.length - 1 ? p[a.k + 1].t - 0.02 : largoClip(c0);
        const tl = Math.round(Math.max(lo, Math.min(hi, t - c0.en)) * 1000) / 1000;
        p[a.k] = { ...p[a.k], t: tl, [k]: v };
        m = { ...(c0.mov as Movimiento), p };
      } else {
        // La línea entera: todos sus puntos se corren lo mismo (sin puntos, queda un valor fijo).
        const d = v - animDeY(k, a.y0, h0);
        m = c0.mov?.p.length
          ? { ...c0.mov, p: c0.mov.p.map((q) => ({ ...q, [k]: Math.max(RANGO_ANIM[k][0], Math.min(RANGO_ANIM[k][1], Math.round((q[k] + d) * 1000) / 1000)) })) }
          : ponerPunto(undefined, 0, { [k]: v });
      }
      verGesto(a.base, a.pista, (q) => ({ ...q, clips: q.clips.map((x) => (x.id === a.id ? { ...x, mov: m } : x)) }));
      return;
    }
    if (arrastre.tipo === 'fundido' || arrastre.tipo === 'volumen' || arrastre.tipo === 'punto' || arrastre.tipo === 'retime') {
      const a = arrastre;
      const c0 = a.base.pistas.find((q) => q.id === a.pista)?.clips.find((q) => q.id === a.id);
      const pista = a.base.pistas.find((q) => q.id === a.pista);
      if (!c0 || !pista) return;
      if (a.tipo === 'retime') {
        const L = Math.max(0.05, t - c0.en);
        const vel = Math.max(0.05, Math.min(20, (c0.b - c0.a) / L));
        verGesto(a.base, a.pista, (q) => velocidadClip(q, a.id, vel));
        return;
      }
      const cambiar = (f: (c: Clip) => Clip) => verGesto(a.base, a.pista, (q) => ({ ...q, clips: q.clips.map((x) => (x.id === a.id ? f(x) : x)) }));
      if (a.tipo === 'fundido') {
        const L = largoClip(c0);
        const otro = a.lado === 'entra' ? c0.sale?.d || 0 : c0.entra?.d || 0;
        const d = Math.round(Math.max(0, Math.min(L - otro, a.lado === 'entra' ? t - c0.en : finClip(c0) - t)) * 100) / 100;
        cambiar((c) => {
          const n: Clip = { ...c };
          if (d < 0.04) delete n[a.lado];
          else n[a.lado] = { d, color: c[a.lado]?.color || 'negro' };
          return n;
        });
        return;
      }
      const r = el.getBoundingClientRect();
      const { oy, oh } = geomOnda(pista.tipo, altoDe(pista));
      const g = gananciaDeY(e.clientY - r.top, oy, oh);
      const vol = c0.vol ?? 1;
      if (a.tipo === 'volumen') {
        cambiar((c) => {
          const n: Clip = { ...c };
          if (!c0.curva) {
            const v = Math.round(g * 100) / 100;
            if (Math.abs(v - 1) < 0.01) delete n.vol;
            else n.vol = v;
          } else {
            // Con puntos, sube o baja la curva entera.
            const dd = (g - a.g0) / (vol || 1);
            n.curva = c0.curva.map((q) => [q[0], Math.max(0, Math.min(2, Math.round((q[1] + dd) * 1000) / 1000))] as [number, number]);
          }
          return n;
        });
        return;
      }
      // Un punto: se mueve entre sus vecinos (en el tiempo) y hacia arriba o abajo.
      const k = (c0.curva || []).slice();
      if (!k[a.k]) return;
      const lo = Math.max(Math.min(c0.a, c0.b), a.k > 0 ? k[a.k - 1][0] + 0.01 : -Infinity);
      const hi = Math.min(Math.max(c0.a, c0.b), a.k < k.length - 1 ? k[a.k + 1][0] - 0.01 : Infinity);
      const tf = Math.max(lo, Math.min(hi, tiempoFuente(c0, t)));
      k[a.k] = [Math.round(tf * 1000) / 1000, Math.max(0, Math.min(2, Math.round((g / (vol || 1)) * 1000) / 1000))];
      cambiar((c) => ({ ...c, curva: k }));
      return;
    }
    if (arrastre.tipo === 'elegir') {
      const tp = vistas.iman && verCompases ? pegarATiempo(t, tempoV, 8 / pps) : t;
      const a = Math.min(arrastre.desde, tp);
      const b = Math.max(arrastre.desde, tp);
      setSel(b - a > 0.02 ? { a, b } : null);
      return;
    }
    if (arrastre.tipo === 'borde') {
      const p = pr.pistas.find((q) => q.id === arrastre.pista);
      const c = p?.clips.find((q) => q.id === arrastre.id);
      if (!p || !c) return;
      const nueva = recortarBorde(p, c.id, arrastre.lado, t, duraDe(c));
      setPr({ ...pr, pistas: pr.pistas.map((q) => (q.id === p.id ? nueva : q)) });
      return;
    }
    if (arrastre.tipo === 'mover') {
      if (!arrastre.movio && Math.abs(e.clientX - arrastre.x0) + Math.abs(e.clientY - arrastre.y0) < 4) return;
      if (!arrastre.movio) setArrastre({ ...arrastre, movio: true });
      const destino = pistaDeY(e.clientY, arrastre.tipoPista);
      let en = Math.max(0, t - arrastre.dx);
      // Imán: a los bordes de los otros clips, al cabezal y al 0.
      const c = pr.pistas.flatMap((q) => q.clips).find((q) => q.id === arrastre.id);
      if (c && vistas.iman) {
        const iman = 8 / pps;
        const L = largoClip(c);
        const puntos = [0, cursor, ...pr.pistas.flatMap((q) => q.clips.filter((x) => x.id !== c.id).flatMap((x) => [x.en, finClip(x)]))];
        let pegado = false;
        for (const pt of puntos) {
          if (Math.abs(en - pt) < iman) {
            en = pt;
            pegado = true;
            break;
          }
          if (Math.abs(en + L - pt) < iman) {
            en = pt - L;
            pegado = true;
            break;
          }
        }
        // Con la regla en compases, también a los tiempos (JP: «si»).
        if (!pegado && verCompases) {
          const a = pegarATiempo(en, tempoV, iman);
          if (a !== en) en = a;
          else {
            const b = pegarATiempo(en + L, tempoV, iman);
            if (b !== en + L) en = b - L;
          }
        }
      }
      if (destino && !destino.bloq) setFantasma({ pista: destino.id, en: Math.max(0, en), t });
    }
  };
  const alSalirDeLinea = () => {
    if (skim === null) return;
    setSkim(null);
    motor.current?.asomar(null);
  };
  const alSoltar = () => {
    const a = arrastre;
    setArrastre(null);
    if (!a) return;
    if (a.tipo === 'borde') {
      aplicarDesdeArrastre();
      return;
    }
    if (a.tipo === 'auto' || a.tipo === 'cadena' || a.tipo === 'rodar' || a.tipo === 'slip' || a.tipo === 'slide' || a.tipo === 'fundido' || a.tipo === 'volumen' || a.tipo === 'punto' || a.tipo === 'retime' || a.tipo === 'animPunto' || a.tipo === 'animLinea') {
      confirmarGesto(a.base, pr);
      return;
    }
    if (a.tipo === 'mover') {
      const f = fantasma;
      setFantasma(null);
      if (!a.movio || !f) return;
      // Con la Selección y la línea magnética, la principal se corre (sacar e insertar); con
      // Posición (o la línea libre), el clip tapa lo que haya donde cae.
      const movido = pr.pistas.flatMap((p) => p.clips).find((q) => q.id === a.id);
      if (movido?.grupo && clipsDeGrupo(movido.grupo).length > 1) {
        aplicar(moverGrupo(movido.grupo, f.en - movido.en));
        return;
      }
      const magnetico = herramienta === 'seleccion' && esMagnetica(pr);
      const prin = principalDe(pr);
      const desdePrin = !!prin && prin.clips.some((q) => q.id === a.id);
      if (magnetico && prin && (f.pista === prin.id || desdePrin)) aplicar(moverMagnetico(pr, a.id, f.pista, f.t, f.en));
      else aplicar(moverClip(pr, a.id, f.pista, f.en));
    }
  };
  // El recorte se fue mostrando sin guardar en la historia; al soltar se guarda, y lo de antes
  // es lo que había al empezar el gesto.
  const antesDelGesto = useRef<Proyecto | null>(null);
  useEffect(() => {
    if (arrastre && arrastre.tipo === 'borde' && !antesDelGesto.current) antesDelGesto.current = pr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrastre]);
  const aplicarDesdeArrastre = () => {
    const previo = antesDelGesto.current;
    antesDelGesto.current = null;
    if (!previo || previo === pr) return;
    darPaso(previo, pr);
    setVersion((v) => v + 1);
  };
  return { tDeX, alBajarRegla, duraDe, esPrincipal, alBajarPista, alMover, alSalirDeLinea, alSoltar };
}
