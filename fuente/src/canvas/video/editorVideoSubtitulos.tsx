// PIZARRITA EDIT PRO, SUBTÍTULOS, SUBIR ARCHIVOS Y GUARDAR EL CUADRO (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { tr } from '../../traducir';
import { PreviaVideo } from './previaVideo';
import type { ContenedorEditor, ImagenesParaGuardar } from './contenedorEditor';
import {
  clipEn,
  nuevoId,
  tiempoFuente,
  esImagen,
  pistaActiva,
  textoSrt,
} from './montajeVideo';
import type { Subtitulo, Clip, Dibujo, Pista, Proyecto } from './montajeVideo';
import type { ArchivosDibujo } from './herramientasVideo';
import { recordarCuadros } from '../dibujo/dibujoTrazos';
import { FuenteVideo, BORDE, Medida, pedirMedida, par, Cuadros, fmtMilis } from './editorVideoComun';
import { imagenDe } from './editorVideoComun';
import { herramientas } from '../comun/herramientas';

export interface EntraSubtitulosEditor {
  clipSel: string | null;
  setSubSel: React.Dispatch<React.SetStateAction<string | null>>;
  pr: Proyecto;
  subSel: string | null;
  puedeEditar: boolean;
  aplicar: (cambiado: Proyecto) => void;
  setClipSel: React.Dispatch<React.SetStateAction<string | null>>;
  titulo: string;
  tDeX: (clientX: number, el: HTMLElement) => number;
  ventanaRef: React.RefObject<HTMLDivElement>;
  pps: number;
  irA: (t: number) => void;
  gestoSub: React.MutableRefObject<{ id: string; modo: "a" | "b" | "mover"; t0: number; base: Proyecto; } | null>;
  setPr: React.Dispatch<React.SetStateAction<Proyecto>>;
  confirmarGesto: (previo: Proyecto, actual: Proyecto) => void;
  clipsDeGrupo: (g?: string | undefined) => { c: Clip; p: Pista; }[];
  ponerEncimaConId: (p: Pista, x: number, c: Clip) => Pista;
  idea: number;
  setAviso: React.Dispatch<React.SetStateAction<string>>;
  cursor: number;
  escenaRef: React.RefObject<HTMLDivElement>;
  bolsa: number;
  agregarFuente: (fu: FuenteVideo, extra?: Partial<Clip> | undefined, donde?: number) => string;
  motor: React.MutableRefObject<PreviaVideo | null>;
  cuadros: Map<string, Cuadros>;
  /** Quien guarda y sube (contenedorEditor.ts). */
  contenedor: ContenedorEditor;
}

export function useSubtitulosEditor(p: EntraSubtitulosEditor) {
  const { clipSel, setSubSel, pr, subSel, puedeEditar, aplicar, setClipSel, titulo, tDeX, ventanaRef, pps, irA, gestoSub, setPr, confirmarGesto, clipsDeGrupo, ponerEncimaConId, setAviso, cursor, escenaRef, agregarFuente, motor, cuadros, contenedor } = p;
  useEffect(() => {
    if (clipSel) setSubSel(null);
  }, [clipSel]);
  const subs = pr.subtitulos || [];
  const subElegido = subSel ? subs.find((x) => x.id === subSel) || null : null;
  const conSubs = (base: Proyecto, lista: Subtitulo[]): Proyecto => {
    const n: Proyecto = { ...base, subtitulos: lista.slice().sort((a, b) => a.en - b.en) };
    if (!n.subtitulos!.length) delete n.subtitulos;
    return n;
  };
  const ponerSubtitulo = (t: number) => {
    if (!puedeEditar) return;
    const en = Math.round(t * 1000) / 1000;
    const sig = subs.filter((x) => x.en > en).sort((a, b) => a.en - b.en)[0];
    const fin = Math.round(Math.min(en + 2, sig ? sig.en : en + 2) * 1000) / 1000;
    if (fin - en < 0.2) return;
    const id = nuevoId('s');
    aplicar(conSubs(pr, [...subs, { id, en, fin, s: '' }]));
    setSubSel(id);
    setClipSel(null);
    window.setTimeout(() => document.querySelector<HTMLTextAreaElement>('.ev_lado textarea.ev_sub_texto')?.focus(), 60);
  };
  const cambiarSub = (id: string, patch: Partial<Subtitulo>) => aplicar(conSubs(pr, subs.map((x) => (x.id === id ? { ...x, ...patch } : x))));
  const quitarSub = (id: string) => {
    aplicar(conSubs(pr, subs.filter((x) => x.id !== id)));
    setSubSel(null);
  };
  const bajarSrt = () => {
    const txt = textoSrt(subs);
    if (!txt) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'application/x-subrip' }));
    a.download = `${titulo || 'video'}.srt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  // Grabados en el video: van como títulos (abajo, con fondo) en una pista de arriba del render.
  const conSubtitulosGrabados = (p: Proyecto): Proyecto => {
    if (!p.subsGrabar || !p.subtitulos?.length) return p;
    const clips: Clip[] = p.subtitulos
      .filter((x) => x.s.trim() && x.fin - x.en > 0.05)
      .map((x) => ({ id: `sub_${x.id}`, f: '', a: 0, b: Math.round((x.fin - x.en) * 1000) / 1000, en: x.en, texto: { s: x.s.trim(), tam: 0.055, color: '#ffffff', donde: 'abajo' as const, fondo: 1 as const } }));
    const pistas = p.pistas.slice();
    const ultimaVideo = pistas.map((q) => q.tipo).lastIndexOf('video');
    pistas.splice(ultimaVideo + 1, 0, { id: 'pv_subtitulos', tipo: 'video', clips });
    return { ...p, pistas };
  };
  const alBajarSub = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget;
    const t = tDeX(e.clientX, el);
    ventanaRef.current?.focus();
    const tol = BORDE / pps;
    const x = subs.find((q) => t >= q.en - tol && t <= q.fin + tol);
    if (!x) {
      setSubSel(null);
      irA(t);
      return;
    }
    setSubSel(x.id);
    setClipSel(null);
    if (!puedeEditar) return;
    el.setPointerCapture(e.pointerId);
    const modo = Math.abs(t - x.en) <= tol ? 'a' : Math.abs(t - x.fin) <= tol ? 'b' : 'mover';
    gestoSub.current = { id: x.id, modo, t0: t, base: pr };
  };
  const alMoverSub = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gestoSub.current;
    const t = tDeX(e.clientX, e.currentTarget);
    if (!g) {
      const tol = BORDE / pps;
      const x = subs.find((q) => t >= q.en - tol && t <= q.fin + tol);
      e.currentTarget.style.cursor = !x ? 'default' : Math.abs(t - x.en) <= tol || Math.abs(t - x.fin) <= tol ? 'ew-resize' : 'grab';
      return;
    }
    const lista = g.base.subtitulos || [];
    const x0 = lista.find((q) => q.id === g.id);
    if (!x0) return;
    const d = t - g.t0;
    const r = (v: number) => Math.round(Math.max(0, v) * 1000) / 1000;
    const nuevo = g.modo === 'mover' ? { ...x0, en: r(x0.en + d), fin: r(x0.fin + d) } : g.modo === 'a' ? { ...x0, en: r(Math.min(x0.fin - 0.2, x0.en + d)) } : { ...x0, fin: r(Math.max(x0.en + 0.2, x0.fin + d)) };
    setPr(conSubs(g.base, lista.map((q) => (q.id === g.id ? nuevo : q))));
  };
  const alSoltarSub = () => {
    const g = gestoSub.current;
    gestoSub.current = null;
    if (g) confirmarGesto(g.base, pr);
  };
  // Mover un grupo entero `d` segundos: cada clip en su pista, tapando lo que haya donde cae.
  const moverGrupo = (g: string, d: number): Proyecto => {
    const miembros = clipsDeGrupo(g);
    const dd = Math.max(d, -Math.min(...miembros.map((m) => m.c.en)));
    return {
      ...pr,
      pistas: pr.pistas.map((p) => {
        const mios = p.clips.filter((c) => c.grupo === g);
        if (!mios.length) return p;
        let q: Pista = { ...p, clips: p.clips.filter((c) => c.grupo !== g) };
        for (const c of mios) q = ponerEncimaConId(q, c.en + dd, c);
        return q;
      }),
    };
  };
  // SUBIR ARCHIVOS AL EDITOR (JP, 2026-09-28: «arrastrar un archivo al editor»): entran adentro
  // de esta idea (como cualquier archivo soltado en ella) y desde ahí aparecen en «Agregar». Un
  // video tarda lo que tarda su HLS.
  const [subiendo, setSubiendo] = useState(0);
  const subirArchivos = (files: File[]) => {
    const validos = files.filter((f) => /^(video|audio|image)\//.test(f.type) || /\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a|aac|jpe?g|png|webp|gif)$/i.test(f.name));
    if (!validos.length || !puedeEditar) return;
    setSubiendo((n) => n + validos.length);
    void contenedor
      .agregarArchivos(validos)
      .catch(() => 0)
      .then((bien) => {
        setSubiendo((n) => n - validos.length);
        if (bien > 0)
          setAviso(
            (contenedor.preparaVideos
              ? tr('ev_subido', 'Subido: {n}. Los audios y las imágenes ya están en «Agregar»; un video aparece cuando termina de prepararse.')
              : tr('ev_agregados', 'Agregados: {n}. Ya están en «Agregar».')
            ).replace('{n}', String(bien)),
          );
      });
  };
  // GUARDAR ESTE CUADRO COMO IMAGEN: el cuadro del video que se ve arriba en el cabezal, en su
  // tamaño real (sin títulos ni efectos), queda como una imagen adentro de esta idea.
  const cuadroEnCabezal = (): { f: string; t: number } | null => {
    const vs = pr.pistas.filter((p) => p.tipo === 'video' && pistaActiva(pr, p));
    for (let i = vs.length - 1; i >= 0; i -= 1) {
      const c = clipEn(vs[i], cursor);
      if (c && !c.texto && !esImagen(c.f) && c.f) return { f: c.f, t: tiempoFuente(c, cursor) };
    }
    return null;
  };
  const guardarCuadro = () => {
    const q = cuadroEnCabezal();
    if (!q) return;
    setSubiendo((n) => n + 1);
    void cuadroDe(q)
      .then(async (b) => {
        if (!b || b.size === 0) throw new Error('sin cuadro');
        const archivo = new File([b], `cuadro_${fmtMilis(cursor).replace(/[:.]/g, '-')}.jpg`, { type: 'image/jpeg' });
        const n = await contenedor.agregarArchivos([archivo]);
        setSubiendo((x) => x - 1);
        if (n > 0) setAviso(tr('ev_cuadro_ok', 'El cuadro quedó como imagen adentro de este video (también está en «Agregar»).'));
      })
      .catch(() => {
        setSubiendo((x) => x - 1);
        setAviso(tr('ev_cuadro_error', 'No se pudo sacar ese cuadro'));
      });
  };
  // La forma del cuadro (ancho / alto): la del visor, que sigue al video principal.
  const aspectoCuadro = (): number => {
    const e = escenaRef.current;
    return e && e.clientWidth > 0 && e.clientHeight > 0 ? e.clientWidth / e.clientHeight : 16 / 9;
  };
  // Un cuadro de un video, como imagen: lo saca el contenedor (comun/herramientas.ts).
  const cuadroDe = (q: { f: string; t: number }): Promise<Blob | null> => herramientas().medios?.cuadroEn?.(q.f, q.t) ?? Promise.resolve(null);
  // UN DIBUJO (JP, lista aprobada: «dibujos como clips»): el PNG transparente se guarda en la carpeta
  // de esta idea (`dibujos/`, sin crear otra idea) y va como clip de imagen encima; sus trazos
  // quedan en el clip para volver a editarlo.
  const guardarDibujo = (d: Dibujo, archivos: ArchivosDibujo, editar?: string, lugar?: { en: number; L: number }) => {
    setSubiendo((n) => n + 1);
    const b64 = (b: Blob) =>
      new Promise<string>((r) => {
        const lector = new FileReader();
        lector.onload = () => r(String(lector.result || '').replace(/^data:[^,]*,/, ''));
        lector.readAsDataURL(b);
      });
    // Guardar imágenes es del contenedor (contenedorEditor.ts).
    const guardarImagenes = (datos: ImagenesParaGuardar) => (contenedor.guardarImagenes ? contenedor.guardarImagenes(datos) : Promise.reject(new Error('')));
    const subir = async (datos: ImagenesParaGuardar): Promise<string> => {
      const { archivo } = await guardarImagenes(datos);
      if (!archivo) throw new Error('');
      return archivo;
    };
    void (async () => {
      let archivo = '';
      if (archivos.cuadros?.length && d.cuadros) {
        // Cuadro a cuadro, sin tope: en tandas de ~5 MB (el servidor no acepta envíos de más de 8),
        // a una carpeta (`c_000.png`, `c_001.png`…) con los trazos de cada tanda al lado.
        const todos = d.cuadros;
        const pngs = archivos.cuadros;
        let carpeta = '';
        const lotes: number[] = [];
        let i = 0;
        while (i < pngs.length) {
          const desde = i;
          const lote: string[] = [];
          let peso = 0;
          while (i < pngs.length && (lote.length === 0 || peso < 5e6)) {
            const x = await b64(pngs[i]);
            lote.push(x);
            peso += x.length + JSON.stringify(todos[i] || []).length;
            i += 1;
          }
          setAviso(tr('ev_subiendo_cuadros', 'Guardando cuadros: {n} de {total}…').replace('{n}', String(i)).replace('{total}', String(pngs.length)));
          const fila = await guardarImagenes({ cuadros: JSON.stringify(lote), trazos: JSON.stringify(todos.slice(desde, i)), desde, ...(carpeta ? { carpeta } : {}) });
          if (!fila.archivo || !fila.carpeta) throw new Error('');
          archivo = fila.archivo;
          carpeta = fila.carpeta;
          lotes.push(desde);
        }
        setAviso('');
        recordarCuadros(archivo, todos);
        // En el montaje solo va dónde están: los trazos quedan en la carpeta.
        delete d.cuadros;
        d.t = [];
        d.n = todos.length;
        d.lotes = lotes;
      } else if (archivos.dibujo) {
        archivo = await subir({ png: await b64(archivos.dibujo) });
        if (archivos.mapa) d.mapa = await subir({ png: await b64(archivos.mapa) });
      }
      return archivo;
    })()
      .then((archivo) => {
        setSubiendo((n) => n - 1);
        if (!archivo) return;
        if (editar) {
          const largo = lugar ? { a: 0, b: Math.round(lugar.L * 1000) / 1000 } : {};
          aplicar({ ...pr, pistas: pr.pistas.map((p) => ({ ...p, clips: p.clips.map((c) => (c.id === editar ? { ...c, f: archivo, dibujo: d, ...largo } : c)) })) });
        } else if (lugar) {
          agregarFuente({ f: archivo, nombre: tr('ev_dibujo_t', 'Dibujo'), tipo: 'imagen', dura: lugar.L }, { b: Math.round(lugar.L * 1000) / 1000, dibujo: d }, lugar.en);
        } else {
          agregarFuente({ f: archivo, nombre: tr('ev_dibujo_t', 'Dibujo'), tipo: 'imagen', dura: 5 }, { dibujo: d });
        }
      })
      .catch((e: Error) => {
        setSubiendo((n) => n - 1);
        setAviso(e.message || tr('ev_dibujo_error', 'No se pudo guardar el dibujo'));
      });
  };
  // LA FORMA DEL CUADRO: la del video que sale (la del primer clip de la primera pista de video,
  // como el render). El visor la toma, así lo que se pinta o se mueve encima calza con el resultado
  // (un video vertical se ve vertical).
  // EL TAMAÑO DEL VIDEO QUE SALE: el elegido o, si no, el del primer clip (hasta 1080 de alto),
  // como el armado del servidor.
  const [medidaPrimero, setMedidaPrimero] = useState<Medida | null>(null);
  const primerClip = pr.pistas.find((q) => q.tipo === 'video' && q.clips.length)?.clips[0];
  const archivoPrimero = primerClip && !primerClip.texto ? primerClip.f : '';
  useEffect(() => {
    let vivo = true;
    setMedidaPrimero(null);
    if (!archivoPrimero) return;
    if (esImagen(archivoPrimero)) {
      const im = new Image();
      im.onload = () => vivo && setMedidaPrimero({ w: im.naturalWidth, h: im.naturalHeight, fps: 0 });
      im.src = archivoPrimero;
    } else void pedirMedida(archivoPrimero).then((m) => vivo && setMedidaPrimero(m));
    return () => {
      vivo = false;
    };
  }, [archivoPrimero]);
  const salida = useMemo(() => {
    if (pr.cuadro) return { w: par(pr.cuadro.w), h: par(pr.cuadro.h) };
    if (medidaPrimero) {
      const h = Math.min(1080, medidaPrimero.h);
      return { w: Math.round((medidaPrimero.w * h) / medidaPrimero.h / 2) * 2, h: Math.round(h / 2) * 2 };
    }
    return { w: 1280, h: 720 };
  }, [pr.cuadro, medidaPrimero]);
  useEffect(() => {
    motor.current?.ponerSalida(salida.w, salida.h);
  }, [salida.w, salida.h]);
  const fpsSalida = medidaPrimero?.fps ? Math.min(60, medidaPrimero.fps) : 30;
  const cambiarCuadro = (c: { w: number; h: number } | null) => {
    if (!puedeEditar) return;
    const n: Proyecto = { ...pr };
    if (c) n.cuadro = { w: par(c.w), h: par(c.h) };
    else delete n.cuadro;
    aplicar(n);
  };
  const formaCuadro = useMemo(() => {
    if (pr.cuadro) return par(pr.cuadro.w) / par(pr.cuadro.h);
    const p = pr.pistas.find((q) => q.tipo === 'video' && q.clips.length);
    const c = p?.clips[0];
    if (!c || c.texto) return 16 / 9;
    if (esImagen(c.f)) {
      const im = imagenDe(c.f);
      return im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 16 / 9;
    }
    const cu = cuadros.get(c.f);
    return cu && cu.alto ? cu.ancho / cu.alto : 16 / 9;
  }, [pr, cuadros]);
  return { subs, subElegido, ponerSubtitulo, cambiarSub, quitarSub, bajarSrt, conSubtitulosGrabados, alBajarSub, alMoverSub, alSoltarSub, moverGrupo, subiendo, setSubiendo, subirArchivos, cuadroEnCabezal, guardarCuadro, aspectoCuadro, cuadroDe, guardarDibujo, salida, fpsSalida, cambiarCuadro, formaCuadro };
}
