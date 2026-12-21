// PIZARRITA EDIT PRO, EL DIBUJO de la línea de tiempo (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { tr } from '../../traducir';
import { rayasCompas } from '../audio/compas';
import type { Tempo } from '../audio/compas';
import type { Picos } from '../audio/picosOnda';
import {
  finClip,
  largoClip,
  tiempoFuente,
  esImagen,
  gananciaCurva,
  estadoMov
} from './montajeVideo';
import type { Pista, Proyecto } from './montajeVideo';
import { colorDe } from './montajeVivo';
import type { Herramienta, Vistas } from './barraHerramientasVideo';
import {
  esMagnetica,
  principalDe,
  puntoDeInsercion
} from './lineaMagnetica';
import { FuenteVideo, ALTO_REGLA, ALTO_VIDEO, ALTO_AUDIO, ALTO_AUDIO_MP, ALTO_SUB, nombreEfecto, Cuadros, pasoRegla, Arrastre, ParamAnim, NOMBRE_ANIM, yDeAnim, yDeGanancia, conSonido, lineaDeFuente, Tamanos, colorResuelto } from './editorVideoComun';
import { curvaDe, yDeCurva } from './autoCurvas';
import { Rango } from './editorVideoComun';
import { alCargarImagen, imagenDe } from './editorVideoComun';
import type { Presente } from './montajeVivo';
import type { Tramo } from './tramosPrevia';
import type { EstadoPrep } from './editorVideoTramos';

export interface EntraDibujoEditor {
  tam: Tamanos;
  modoAudio: boolean;
  clipSel: string | null;
  pr: Proyecto;
  ancho: number;
  desde: number;
  pps: number;
  presentes: Map<number, Presente>;
  altoRegla: number;
  tramosLlave: (Tramo & { llave: string; })[];
  estadosPrep: Map<string, EstadoPrep>;
  sel: Rango | null;
  dosReglas: boolean;
  verCompases: boolean;
  tempoV: Tempo;
  verMinutos: boolean;
  anclas: { t: number; llave: string; tipo: string; rotulo: string; vista?: React.ReactNode; dura?: number | undefined; autor?: string | undefined; }[];
  cursor: number;
  skim: number | null;
  vistas: Vistas;
  cuadros: Map<string, Cuadros>;
  picos: Map<string, Picos>;
  puedeEditar: boolean;
  fuentes: FuenteVideo[];
  principal: { f: string; dura: number; };
  titulo: string;
  retime: boolean;
  animParam: ParamAnim | null;
  herramienta: Herramienta;
  fantasma: { pista: string; en: number; t: number; } | null;
  arrastre: Arrastre;
  enSel: (p: Pista) => boolean;
  verAuto: Record<string, string>;
  lienzoSub: React.RefObject<HTMLCanvasElement>;
  subSel: string | null;
  selPistas: string[] | null;
  marcoRef: React.RefObject<HTMLDivElement>;
  sonando: boolean;
}

export function useDibujoEditor(p: EntraDibujoEditor) {
  const { tam, modoAudio, clipSel, pr, ancho, desde, pps, presentes, altoRegla, tramosLlave, estadosPrep, sel, dosReglas, verCompases, tempoV, verMinutos, anclas, cursor, skim, vistas, cuadros, picos, puedeEditar, fuentes, principal, titulo, retime, animParam, herramienta, fantasma, arrastre, enSel, verAuto, lienzoSub, subSel, selPistas, marcoRef, sonando } = p;
  const reglaRef = useRef<HTMLCanvasElement>(null);
  const lienzos = useRef(new Map<string, HTMLCanvasElement>());
  // En el multipista la cabecera lleva cuatro filas (nombre; R I S M; la entrada; paneo y canal).
  const altoDe = (p: Pista) => tam.pistas[p.id] || (p.tipo === 'video' ? ALTO_VIDEO : modoAudio ? ALTO_AUDIO_MP : ALTO_AUDIO);

  const grupoElegido = clipSel ? pr.pistas.flatMap((p) => p.clips).find((c) => c.id === clipSel)?.grupo : undefined;
  const pintar = useCallback(() => {
    const dpr = window.devicePixelRatio || 1;
    // Los colores de la línea salen de la ventana (`--ev-*`): en los temas de ventanas, los del sistema.
    const csv = getComputedStyle(reglaRef.current?.closest('.ev_ventana') || document.documentElement);
    const col = (n: string, d: string) => colorResuelto(csv.getPropertyValue(n).trim()) || d;
    const cRegla = col('--ev-regla', '#26282c');
    const cReglaTinta = col('--ev-regla-tinta', '#9aa0a8');
    const cReglaRaya = col('--ev-regla-raya', '#5a5f66');
    const cPista = col('--ev-pista', '#202226');
    const cPistaBloq = col('--ev-pista-bloq', '#1a1b1e');
    const cSub = col('--ev-sub', '#1c1d21');
    const cClipV = col('--ev-clip-v', '#3f6fb5');
    const cClipA = col('--ev-clip-a', '#3f9a6a');
    const w = ancho;
    const x0 = desde;
    const aX = (t: number) => t * pps - x0;
    // Los demás: su cabezal (una raya de su color) y, en su pista, el clip que tienen elegido.
    const lineasAjenas = (g: CanvasRenderingContext2D, h: number, p: Pista | null) => {
      for (const x of presentes.values()) {
        const col = colorDe(x.pid);
        const c = p && x.clip ? p.clips.find((q) => q.id === x.clip) : undefined;
        if (c) {
          g.strokeStyle = col;
          g.lineWidth = 2;
          g.strokeRect(aX(c.en) + 1, 2, Math.max(2, (finClip(c) - c.en) * pps - 2), h - 4);
          g.lineWidth = 1;
        }
        g.fillStyle = col;
        g.fillRect(Math.round(aX(x.cursor)), 0, 1, h);
      }
    };
    // La regla.
    const rg = reglaRef.current;
    if (rg) {
      rg.width = Math.round(w * dpr);
      rg.height = Math.round(altoRegla * dpr);
      const g = rg.getContext('2d');
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, altoRegla);
        g.fillStyle = cRegla;
        g.fillRect(0, 0, w, altoRegla);
        // La franja de los tramos pesados: rojo, amarillo, gris (pedido) o verde (preparado).
        for (const x of tramosLlave) {
          const e = estadosPrep.get(x.llave);
          g.fillStyle = e === 'listo' ? '#3fb950' : x.clase === 'rojo' ? '#e5484d' : x.clase === 'amarillo' ? '#f2c14e' : '#8b949e';
          g.globalAlpha = e === 'pendiente' || e === 'pidiendo' ? 0.55 : 1;
          g.fillRect(aX(x.a), 0, Math.max(1, (x.b - x.a) * pps - 1), 3);
          g.globalAlpha = 1;
        }
        if (sel) {
          g.fillStyle = 'rgba(120,170,255,.45)';
          g.fillRect(aX(sel.a), 0, (sel.b - sel.a) * pps, altoRegla);
        }
        const paso = pasoRegla(pps);
        g.fillStyle = cReglaTinta;
        g.strokeStyle = cReglaRaya;
        g.font = '10px ui-monospace, monospace';
        // En compases: el número de cada compás y rayitas en los tiempos.
        // Con las dos, compases arriba (su fila) y minutos abajo.
        const filaM = dosReglas ? ALTO_REGLA : 0;
        if (verCompases) {
          for (const r of rayasCompas(x0 / pps, (x0 + w) / pps, tempoV, pps)) {
            const x = Math.round(aX(r.t)) + 0.5;
            g.beginPath();
            g.moveTo(x, r.grande ? 0 : ALTO_REGLA - 5);
            g.lineTo(x, ALTO_REGLA);
            g.stroke();
            if (r.rotulo) g.fillText(r.rotulo, x + 3, 10);
          }
          if (dosReglas) g.fillRect(0, ALTO_REGLA - 0.5, w, 1);
        }
        const t0 = Math.floor(x0 / pps / paso) * paso;
        for (let t = t0; verMinutos && t * pps - x0 < w; t += paso) {
          const x = Math.round(aX(t)) + 0.5;
          g.beginPath();
          g.moveTo(x, filaM + ALTO_REGLA - 7);
          g.lineTo(x, filaM + ALTO_REGLA);
          g.stroke();
          const m = Math.floor(t / 60);
          const s = t - m * 60;
          g.fillText(paso < 1 ? `${m}:${s.toFixed(2).padStart(5, '0')}` : `${m}:${String(Math.round(s)).padStart(2, '0')}`, x + 3, filaM + 10);
        }
        // Los marcadores de la línea.
        for (const m of pr.marcas || []) {
          const x = Math.round(aX(m)) + 0.5;
          if (x < -2 || x > w + 2) continue;
          g.strokeStyle = '#7fd1ff';
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, altoRegla);
          g.stroke();
          g.fillStyle = '#7fd1ff';
          g.fillRect(x - 3, 0, 6, 5);
        }
        // Las anclas de los comentarios.
        for (const a of anclas) {
          const x = aX(a.t);
          if (x < -4 || x > w + 4) continue;
          g.fillStyle = '#f2c14e';
          g.beginPath();
          g.moveTo(x - 4, altoRegla - 6);
          g.lineTo(x + 4, altoRegla - 6);
          g.lineTo(x, altoRegla);
          g.fill();
        }
        lineasAjenas(g, altoRegla, null);
        g.fillStyle = '#ff4d4d';
        g.fillRect(Math.round(aX(cursor)), 0, 1, altoRegla);
        if (skim !== null) {
          g.fillStyle = 'rgba(255,110,200,.9)';
          g.fillRect(Math.round(aX(skim)), 0, 1, altoRegla);
        }
      }
    }
    // Las pistas.
    for (const p of pr.pistas) {
      const cv = lienzos.current.get(p.id);
      if (!cv) continue;
      const h = altoDe(p);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      const g = cv.getContext('2d');
      if (!g) continue;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.fillStyle = p.bloq ? cPistaBloq : cPista;
      g.fillRect(0, 0, w, h);
      // Los compases, de fondo (con la regla en compases).
      if (verCompases) {
        g.fillStyle = 'rgba(127,127,127,.28)';
        for (const r of rayasCompas(x0 / pps, (x0 + w) / pps, tempoV, pps)) if (r.grande) g.fillRect(Math.round(aX(r.t)), 0, 1, h);
      }
      for (const c of p.clips) {
        const xa = aX(c.en);
        const xb = aX(finClip(c));
        if (xb < 0 || xa > w) continue;
        const cw = xb - xa;
        g.save();
        g.beginPath();
        g.rect(xa, 1, cw, h - 2);
        g.clip();
        g.fillStyle = c.texto ? '#8a4fb5' : esImagen(c.f) ? '#b5864f' : p.tipo === 'video' ? cClipV : p.color || cClipA;
        g.fillRect(xa, 1, cw, h - 2);
        // Una imagen: su miniatura repetida a lo largo del clip.
        const im = esImagen(c.f) ? imagenDe(c.f) : null;
        if (im && im.complete && im.naturalHeight > 0) {
          const ah = h - 4;
          const aw = (im.naturalWidth * ah) / im.naturalHeight;
          for (let x = Math.max(xa, xa + Math.floor((0 - xa) / aw) * aw); x < Math.min(xb, w); x += aw) g.drawImage(im, x, 2, aw, ah);
        }
        // Los cuadros (de lo que se ve en cada lugar del clip).
        const cu = p.tipo === 'video' && vistas.miniaturas ? cuadros.get(c.f) : undefined;
        const altoTira = p.tipo === 'video' ? h - 18 : 0;
        if (cu && altoTira > 0) {
          const wt = (cu.ancho * altoTira) / cu.alto;
          const desdeX = Math.max(xa, 0);
          const primero = xa + Math.floor((desdeX - xa) / wt) * wt;
          for (let x = primero; x < Math.min(xb, w); x += wt) {
            const tl = (x + x0) / pps;
            const tf = tiempoFuente(c, Math.min(tl + (wt / pps) / 2, finClip(c) - 0.001));
            const k = Math.max(0, Math.min(cu.n - 1, Math.floor(tf / cu.cada)));
            const sx = (k % cu.columnas) * cu.ancho;
            const sy = Math.floor(k / cu.columnas) * cu.alto;
            g.drawImage(cu.img, sx, sy, cu.ancho, cu.alto, x, 2, wt, altoTira);
          }
        }
        // La onda (el sonido del clip, o de la fuente de audio).
        const pk = picos.get(c.f);
        const oy = p.tipo === 'video' ? h - 16 : 3;
        const oh = p.tipo === 'video' ? 14 : h - 6;
        if (vistas.onda && pk && pk.p.length > 1) {
          g.fillStyle = c.mudo ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.75)';
          const xi = Math.max(0, Math.floor(xa));
          const xf = Math.min(w, Math.ceil(xb));
          const vol = (c.vol ?? 1);
          for (let x = xi; x < xf; x += 1) {
            const t1 = tiempoFuente(c, (x + x0) / pps);
            const t2 = tiempoFuente(c, (x + 1 + x0) / pps);
            let i0 = Math.floor(Math.min(t1, t2) * pk.hz);
            let i1 = Math.max(i0 + 1, Math.ceil(Math.max(t1, t2) * pk.hz));
            i0 = Math.max(0, i0);
            i1 = Math.min(pk.p.length / 2, i1);
            let mn = 0;
            let mx = 0;
            for (let i = i0; i < i1; i += 1) {
              mn = Math.min(mn, pk.p[i * 2]);
              mx = Math.max(mx, pk.p[i * 2 + 1]);
            }
            const y0 = oy + oh / 2 - (Math.min(127, mx * vol) / 128) * (oh / 2);
            const y1 = oy + oh / 2 - (Math.max(-128, mn * vol) / 128) * (oh / 2);
            g.fillRect(x, y0, 1, Math.max(1, y1 - y0));
          }
        } else if (p.tipo === 'video') {
          g.fillStyle = 'rgba(0,0,0,.25)';
          g.fillRect(xa, oy, cw, oh);
        }
        // LA LÍNEA DE VOLUMEN (como Final Cut): sobre la onda (arriba = 200 %, al medio = 100 %),
        // con sus puntos; se arrastra entera o de un punto, y ⌥clic pone o saca un punto.
        if (conSonido(p.tipo, c)) {
          const vol = c.vol ?? 1;
          g.strokeStyle = c.curva || Math.abs(vol - 1) > 0.001 ? '#f2c14e' : 'rgba(242,193,78,.55)';
          g.beginPath();
          const xi = Math.max(xa, 0);
          const xf = Math.min(xb, w);
          for (let x = xi; x <= xf; x += 2) {
            const gk = vol * gananciaCurva(c, tiempoFuente(c, (x + x0) / pps));
            const y = yDeGanancia(gk, oy, oh);
            if (x === xi) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
          g.fillStyle = '#f2c14e';
          for (const q of c.curva || []) {
            if (q[0] < Math.min(c.a, c.b) - 0.001 || q[0] > Math.max(c.a, c.b) + 0.001) continue;
            const x = aX(lineaDeFuente(c, q[0]));
            g.fillRect(x - 2.5, yDeGanancia(vol * q[1], oy, oh) - 2.5, 5, 5);
          }
        }
        // Los fundidos: un triángulo en cada punta.
        g.fillStyle = 'rgba(0,0,0,.45)';
        if (c.entra && c.entra.d > 0) {
          g.beginPath();
          g.moveTo(xa, 1);
          g.lineTo(xa + c.entra.d * pps, 1);
          g.lineTo(xa, h - 1);
          g.fill();
        }
        if (c.sale && c.sale.d > 0) {
          g.beginPath();
          g.moveTo(xb, 1);
          g.lineTo(xb - c.sale.d * pps, 1);
          g.lineTo(xb, h - 1);
          g.fill();
        }
        // Los tiradores del desvanecido: cuadraditos arriba, en cada punta (se arrastran).
        if (cw > 24 && puedeEditar && !p.bloq) {
          g.fillStyle = 'rgba(255,255,255,.85)';
          g.fillRect(Math.min(xa + (c.entra?.d || 0) * pps, xb - 12), 2, 6, 6);
          g.fillRect(Math.max(xb - (c.sale?.d || 0) * pps - 6, xa + 6), 2, 6, 6);
        }
        // La transición: una cruz en el tramo donde se pisa con el anterior.
        if (c.trans && c.trans.d > 0) {
          const tb = xa + c.trans.d * pps;
          g.strokeStyle = 'rgba(255,255,255,.85)';
          g.beginPath();
          g.moveTo(xa, 1);
          g.lineTo(tb, h - 1);
          g.moveTo(xa, h - 1);
          g.lineTo(tb, 1);
          g.stroke();
        }
        // Los efectos: una raya con su nombre donde valen.
        (c.efectos || []).forEach((e, j) => {
          const ea = xa + (e.desde || 0) * pps;
          const eb = e.dura !== undefined ? ea + e.dura * pps : xb;
          const y = 2 + j * 9;
          g.fillStyle = 'rgba(242,193,78,.85)';
          g.fillRect(ea, y, Math.max(2, eb - ea), 7);
          g.fillStyle = '#111';
          g.font = '8px system-ui, sans-serif';
          g.fillText(nombreEfecto(e.t), ea + 2, y + 6);
        });
        // Los puntos clave del movimiento: rombos.
        (c.mov?.p || []).forEach((q) => {
          const x = xa + q.t * pps;
          const y = p.tipo === 'video' ? h - 24 : h / 2;
          g.fillStyle = '#7fd1ff';
          g.beginPath();
          g.moveTo(x, y - 4);
          g.lineTo(x + 4, y);
          g.lineTo(x, y + 4);
          g.lineTo(x - 4, y);
          g.fill();
        });
        // Nombre y marcas del clip.
        const marcasClip = `${c.grupo ? '⛓ ' : ''}${c.mov ? '↝ ' : ''}${c.dibujo ? '✎ ' : ''}${c.encuadre ? '⛶ ' : ''}${c.quieto ? '❄ ' : ''}${c.giro ? '↻' + c.giro + ' ' : ''}${c.r ? '⟲ ' : ''}${c.vel && c.vel !== 1 ? c.vel + '× ' : ''}${c.mudo ? '🔇 ' : ''}`;
        const nombre = (c.texto ? `T ${c.texto.s.split('\n')[0]}` : c.dibujo ? tr('ev_dibujo_t', 'Dibujo') : c.n || fuentes.find((f) => f.f === c.f)?.nombre || (c.f === principal.f ? titulo : /_g\d+_/.test(c.f) ? tr('ev_grabacion', 'Grabación') : c.f.split('/').pop() || '')) as string;
        g.fillStyle = 'rgba(0,0,0,.55)';
        g.font = '10px system-ui, sans-serif';
        const txt = marcasClip + nombre;
        const tw = Math.min(cw - 4, g.measureText(txt).width + 6);
        if (tw > 12) {
          // Abajo a la izquierda de la tira de cuadros (arriba de la onda), o arriba en el audio.
          const ly = p.tipo === 'video' ? h - 31 : 3;
          g.fillRect(Math.max(xa, 0) + 2, ly, tw, 12);
          g.fillStyle = '#fff';
          g.fillText(txt, Math.max(xa, 0) + 5, ly + 9);
        }
        // La barra de velocidad (⌘R) del clip elegido: arriba, con su porcentaje; el tirador de la
        // derecha estira o encoge el clip.
        if (retime && c.id === clipSel) {
          const vv = c.vel && c.vel > 0 ? c.vel : 1;
          g.fillStyle = Math.abs(vv - 1) < 0.001 ? 'rgba(80,170,90,.9)' : vv > 1 ? 'rgba(60,120,220,.9)' : 'rgba(230,140,40,.9)';
          g.fillRect(xa, 1, cw, 12);
          g.fillStyle = '#fff';
          g.font = '9px system-ui, sans-serif';
          g.fillText(`${Math.round(vv * 100)} %${c.r ? ' ⟲' : ''}`, Math.max(xa, 0) + 4, 10);
          g.fillRect(xb - 5, 1, 4, 12);
        }
        // La animación elegida del clip elegido: su línea y sus puntos (cuadraditos celestes).
        if (animParam && c.id === clipSel && p.tipo === 'video') {
          g.fillStyle = 'rgba(0,0,0,.35)';
          g.fillRect(xa, 12, cw, h - 14);
          g.strokeStyle = '#7fd1ff';
          g.lineWidth = 1.5;
          g.beginPath();
          const xi = Math.max(xa, 0);
          const xf = Math.min(xb, w);
          for (let x = xi; x <= xf; x += 2) {
            const v = estadoMov(c.mov, (x + x0) / pps - c.en)[animParam];
            const y = yDeAnim(animParam, v, h);
            if (x === xi) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
          g.lineWidth = 1;
          g.fillStyle = '#7fd1ff';
          for (const q of c.mov?.p || []) g.fillRect(aX(c.en + q.t) - 3, yDeAnim(animParam, q[animParam], h) - 3, 6, 6);
          g.fillStyle = '#fff';
          g.font = '9px system-ui, sans-serif';
          g.fillText(tr(NOMBRE_ANIM[animParam][0], NOMBRE_ANIM[animParam][1]), Math.max(xa, 0) + 4, 22);
        }
        g.restore();
        // Borde (el elegido, en color).
        const delGrupo = !!c.grupo && c.id !== clipSel && !!grupoElegido && c.grupo === grupoElegido;
        g.strokeStyle = c.id === clipSel || delGrupo ? '#f2c14e' : 'rgba(255,255,255,.35)';
        g.lineWidth = c.id === clipSel ? 2 : 1;
        if (delGrupo) g.setLineDash([4, 3]);
        g.strokeRect(Math.round(xa) + 0.5, 1.5, Math.round(cw) - 1, h - 3);
        g.lineWidth = 1;
        g.setLineDash([]);
      }
      // Los efectos de sonido de la pista que valen en un tramo: una raya abajo.
      (p.efectos || []).forEach((e, j) => {
        if (e.desde === undefined && e.dura === undefined) return;
        const ea = aX(e.desde || 0);
        const eb = e.dura !== undefined ? aX((e.desde || 0) + e.dura) : w;
        g.fillStyle = 'rgba(242,140,40,.9)';
        g.fillRect(ea, h - 4 - j * 5, Math.max(2, eb - ea), 3);
      });
      // Dónde caería un clip que se está moviendo. En la principal magnética, la raya donde entra.
      const magneticoAca = herramienta === 'seleccion' && esMagnetica(pr) && principalDe(pr)?.id === p.id;
      if (fantasma && fantasma.pista === p.id && arrastre && arrastre.tipo === 'mover' && magneticoAca) {
        const sin = { ...p, clips: p.clips.filter((q) => q.id !== arrastre.id) };
        const c = p.clips.find((q) => q.id === arrastre.id);
        const tt = c && fantasma.t >= finClip(c) ? fantasma.t - largoClip(c) : c && fantasma.t > c.en ? c.en : fantasma.t;
        const x = Math.round(aX(puntoDeInsercion(sin, tt)));
        g.fillStyle = '#f2c14e';
        g.fillRect(x - 1, 0, 3, h);
      } else if (fantasma && fantasma.pista === p.id && arrastre && arrastre.tipo === 'mover') {
        const c = pr.pistas.flatMap((q) => q.clips).find((q) => q.id === arrastre.id);
        if (c) {
          g.strokeStyle = '#f2c14e';
          g.setLineDash([4, 3]);
          g.strokeRect(aX(fantasma.en) + 0.5, 1.5, largoClip(c) * pps, h - 3);
          g.setLineDash([]);
        }
      }
      for (const m of pr.marcas || []) {
        g.fillStyle = 'rgba(127,209,255,.45)';
        g.fillRect(Math.round(aX(m)), 0, 1, h);
      }
      // Lo elegido y el cabezal.
      if (sel && !p.bloq && enSel(p)) {
        g.fillStyle = 'rgba(120,170,255,.28)';
        g.fillRect(aX(sel.a), 0, (sel.b - sel.a) * pps, h);
      }
      // La automatización a la vista (volumen amarillo, paneo celeste, un parámetro de un plugin
      // verde), encima de los clips. Qué curva es y su escala: autoCurvas.ts.
      const curva = curvaDe(pr, p, verAuto[p.id]);
      if (curva) {
        const pts = curva.pts;
        const yv = (v: number) => yDeCurva(curva, v, h);
        g.strokeStyle = curva.color;
        g.fillStyle = g.strokeStyle;
        g.lineWidth = 1.5;
        g.beginPath();
        if (pts.length === 0) {
          g.moveTo(0, yv(curva.base));
          g.lineTo(w, yv(curva.base));
        } else {
          g.moveTo(0, yv(pts[0][1]));
          let yAntes = yv(pts[0][1]);
          for (const [tp, v] of pts) {
            // lo que no tiene valores intermedios (encendido, tipo) se dibuja en escalones
            if (curva.forma === 'escalon') g.lineTo(aX(tp), yAntes);
            yAntes = yv(v);
            g.lineTo(aX(tp), yAntes);
          }
          g.lineTo(w, yAntes);
        }
        g.stroke();
        g.lineWidth = 1;
        for (const [tp, v] of pts) g.fillRect(Math.round(aX(tp)) - 2.5, Math.round(yv(v)) - 2.5, 5, 5);
        // El valor del punto que se está moviendo, escrito al lado.
        const tomado = arrastre && arrastre.tipo === 'auto' && arrastre.pista === p.id ? pts[arrastre.k] : undefined;
        if (tomado) {
          const texto = curva.texto(tomado[1]);
          g.font = '11px system-ui, sans-serif';
          const ancho = g.measureText(texto).width + 8;
          const x = Math.min(w - ancho - 2, Math.max(2, aX(tomado[0]) + 8));
          const y = Math.min(h - 16, Math.max(2, yv(tomado[1]) - 8));
          g.fillStyle = 'rgba(0,0,0,.75)';
          g.fillRect(x, y, ancho, 14);
          g.fillStyle = curva.color;
          g.textBaseline = 'middle';
          g.fillText(texto, x + 4, y + 7.5);
          g.textBaseline = 'alphabetic';
        }
      }
      lineasAjenas(g, h, p);
      g.fillStyle = '#ff4d4d';
      g.fillRect(Math.round(aX(cursor)), 0, 1, h);
      if (skim !== null) {
        g.fillStyle = 'rgba(255,110,200,.9)';
        g.fillRect(Math.round(aX(skim)), 0, 1, h);
      }
    }
    // La pista de subtítulos.
    const cs = lienzoSub.current;
    if (cs) {
      const h = ALTO_SUB;
      cs.width = Math.round(w * dpr);
      cs.height = Math.round(h * dpr);
      const g = cs.getContext('2d');
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
        g.fillStyle = cSub;
        g.fillRect(0, 0, w, h);
        g.font = '11px system-ui, sans-serif';
        g.textBaseline = 'middle';
        for (const x of pr.subtitulos || []) {
          const xa = aX(x.en);
          const xb = aX(x.fin);
          if (xb < 0 || xa > w) continue;
          g.save();
          g.beginPath();
          g.rect(xa, 2, xb - xa, h - 4);
          g.clip();
          g.fillStyle = x.id === subSel ? '#c9a227' : '#5b5f68';
          g.fillRect(xa, 2, xb - xa, h - 4);
          g.fillStyle = x.id === subSel ? '#1a1a1a' : '#f0f0f0';
          g.fillText(x.s.replace(/\s+/g, ' ') || '…', xa + 4, h / 2);
          g.restore();
          g.strokeStyle = 'rgba(0,0,0,.5)';
          g.strokeRect(Math.round(xa) + 0.5, 2.5, Math.max(1, xb - xa - 1), h - 5);
        }
        if (sel) {
          g.fillStyle = 'rgba(120,170,255,.2)';
          g.fillRect(aX(sel.a), 0, (sel.b - sel.a) * pps, h);
        }
        lineasAjenas(g, h, null);
        g.fillStyle = '#ff4d4d';
        g.fillRect(Math.round(aX(cursor)), 0, 1, h);
        if (skim !== null) {
          g.fillStyle = 'rgba(255,110,200,.9)';
          g.fillRect(Math.round(aX(skim)), 0, 1, h);
        }
      }
    }
  }, [tramosLlave, estadosPrep, presentes, subSel, vistas, skim, herramienta, retime, animParam, puedeEditar, tam, ancho, desde, pps, pr, sel, selPistas, cursor, clipSel, picos, cuadros, anclas, fuentes, principal.f, titulo, fantasma, arrastre, verCompases, verMinutos, tempoV, verAuto]);
  useEffect(() => {
    pintar();
    alCargarImagen.fn = pintar;
  }, [pintar]);

  // Mientras suena, el cabezal no se va de la vista.
  useEffect(() => {
    const m = marcoRef.current;
    if (!m || !sonando) return;
    const x = cursor * pps;
    if (x < m.scrollLeft || x > m.scrollLeft + m.clientWidth - 20) m.scrollLeft = Math.max(0, x - 40);
  }, [cursor, sonando, pps]);
  return { reglaRef, lienzos, altoDe };
}
