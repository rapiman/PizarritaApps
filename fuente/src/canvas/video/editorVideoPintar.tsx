// PIZARRITA EDIT PRO, PINTAR SOBRE EL VIDEO, sincronizar por la onda, los modelos 3D y el render
// (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { tr } from '../../traducir';
import { aMp3, capturar } from '../comun/mp3';
import type { Picos } from '../audio/picosOnda';
import { PreviaVideo } from './previaVideo';
import {
  finClip,
  largoClip,
  largoProyecto,
  moverClip,
  tiempoFuente,
  esImagen,
  pistaActiva,
  gananciaCurva,
  mejorDesfase,
  esCuadroACuadro
} from './montajeVideo';
import { tieneAuto } from './montajeVideo';
import type { Clip, Dibujo, Trazo, Pista, Proyecto } from './montajeVideo';
import { png } from './herramientasVideo';
import { cajaTitulo, dibujarTitulo, tituloListo } from './tituloVideo';
import type { ModoPintura, Pintura } from './pinturaVideo';
import type { ArchivosDibujo } from './herramientasVideo';
import { cargarCuadros, pintarMapa, pintarTrazos, recordarCuadros } from '../dibujo/dibujoTrazos';
import { EscenaModelo } from './modeloVideo';
import { EscenaAnimacion } from './animacionVideo';
import type { Herramienta } from './barraHerramientasVideo';
import type { ContenedorEditor, ImagenesGuardadas, ImagenesParaGuardar } from './contenedorEditor';
import type { Sonido as SonidoMezclado } from '../anfitrion/anfitrion';
import { avisarAtencion } from '../comun/pagina';
import { FuenteVideo, par, aBase64, estable, tieneWam, aplanarMixer } from './editorVideoComun';
import { antes, despues } from './editorVideoComun';

export interface EntraPintarEditor {
  pintura: Pintura | null;
  cursor: number;
  setPintura: React.Dispatch<React.SetStateAction<Pintura | null>>;
  motor: React.MutableRefObject<PreviaVideo | null>;
  irA: (t: number) => void;
  setClipSel: React.Dispatch<React.SetStateAction<string | null>>;
  aspectoCuadro: () => number;
  setAviso: React.Dispatch<React.SetStateAction<string>>;
  guardarDibujo: (d: Dibujo, archivos: ArchivosDibujo, editar?: string | undefined, lugar?: { en: number; L: number; } | undefined) => void;
  setHerramienta: React.Dispatch<React.SetStateAction<Herramienta>>;
  aplicar: (cambiado: Proyecto) => void;
  pr: Proyecto;
  bolsa: number;
  idea: number;
  agregarFuente: (fu: FuenteVideo, extra?: Partial<Clip> | undefined, donde?: number) => string;
  clipElegido: { clip: Clip; pista: Pista; } | null;
  picos: Map<string, Picos>;
  subirArchivos: (files: File[]) => void;
  formaCuadro: number;
  salida: { w: number; h: number; };
  modoAudio: boolean;
  conSubtitulosGrabados: (p: Proyecto) => Proyecto;
  titulo: string;
  /** Los cuadros por segundo del video que sale (armarMp4.ts). */
  fpsSalida: number;
  /** Quien guarda, sube, arma y entrega (contenedorEditor.ts). */
  contenedor: ContenedorEditor;
}

export function usePintarEditor(p: EntraPintarEditor) {
  const { pintura, cursor, setPintura, motor, irA, setClipSel, aspectoCuadro, setAviso, guardarDibujo, setHerramienta, aplicar, pr, idea, agregarFuente, clipElegido, picos, subirArchivos, formaCuadro, salida, modoAudio, conSubtitulosGrabados, titulo, fpsSalida, contenedor } = p;
  // Guardar imágenes adentro del documento es del contenedor; si no sabe, falla con `porDefecto`.
  const guardarImagenes = (datos: ImagenesParaGuardar, porDefecto: string): Promise<ImagenesGuardadas> =>
    contenedor.guardarImagenes
      ? contenedor.guardarImagenes(datos).catch((e: Error) => Promise.reject(new Error(e?.message || porDefecto)))
      : Promise.reject(new Error(porDefecto));
  const kPintura = !pintura ? -1 : pintura.modo === 'sobre' ? Math.floor((cursor - pintura.en) * pintura.fps + 1e-6) : Math.min(pintura.k, Math.max(0, pintura.cuadros.length - 1));
  const irCuadroPintura = (k: number) => {
    if (!pintura) return;
    if (pintura.modo !== 'sobre') {
      setPintura((x) => (x ? { ...x, k: Math.max(0, Math.min(x.cuadros.length - 1, k)) } : x));
      return;
    }
    motor.current?.parar();
    irA(pintura.en + Math.max(0, k) / pintura.fps + 0.0005);
  };
  // La animación andando en el visor (▶ Ver).
  useEffect(() => {
    if (!pintura?.viendo || pintura.modo !== 'animacion') return undefined;
    const n = pintura.cuadros.length;
    const id = window.setInterval(() => setPintura((x) => (x ? { ...x, k: (x.k + 1) % Math.max(1, n) } : x)), 1000 / Math.max(1, pintura.fps));
    return () => window.clearInterval(id);
  }, [pintura?.viendo, pintura?.modo, pintura?.fps, pintura?.cuadros.length]);
  // Cambiar de manera: el dibujo se queda con el cuadro que se estaba dibujando.
  const cambiarModoPintura = (m: ModoPintura) =>
    setPintura((x) => {
      if (!x || x.modo === m) return x;
      if (m === 'dibujo') return { ...x, modo: m, cuadros: [x.cuadros[Math.max(0, kPintura)] || []], k: 0, viendo: false };
      if (m === 'sobre') {
        irA(x.en + Math.max(0, kPintura) / x.fps + 0.0005);
        return { ...x, modo: m, viendo: false };
      }
      return { ...x, modo: m, cuadros: x.cuadros.length ? x.cuadros : [[]], k: Math.max(0, kPintura), fps: x.fps || 8 };
    });
  const cambiarPintura = (p: Partial<Pintura>) => setPintura((x) => (x ? { ...x, ...p } : x));
  // Cambiar los dibujos por segundo de una pintura empezada: cada dibujo se queda en su momento del
  // video (el cuadro k pasa a round(k · nuevo / viejo)). Si al bajar dos caen en el mismo lugar,
  // queda el primero.
  const cambiarFpsPintura = (nuevo: number) => {
    if (!pintura || !(nuevo > 0) || nuevo === pintura.fps) return;
    if (pintura.modo !== 'sobre') {
      setPintura({ ...pintura, fps: nuevo });
      return;
    }
    const viejo = pintura.fps;
    const cuadros: Trazo[][] = [];
    pintura.cuadros.forEach((c, k) => {
      if (!c || !c.length) return;
      const j = Math.round((k * nuevo) / viejo);
      if (!(cuadros[j] && cuadros[j].length)) cuadros[j] = c;
    });
    for (let j = 0; j < cuadros.length; j += 1) if (!cuadros[j]) cuadros[j] = [];
    setPintura({ ...pintura, fps: nuevo, cuadros });
    // El cabezal, al comienzo del cuadro nuevo en el que cae.
    const k = Math.floor((cursor - pintura.en) * nuevo + 1e-6);
    if (k >= 0) irA(pintura.en + k / nuevo + 0.0005);
  };
  const cambiarCuadroPintura = (f: (c: Trazo[]) => Trazo[]) =>
    setPintura((x) => {
      if (!x || kPintura < 0) return x;
      const cuadros = x.cuadros.slice();
      cuadros[kPintura] = f(cuadros[kPintura] || []);
      return { ...x, cuadros };
    });
  // Empezar: uno nuevo en el cabezal (con sus dibujos por segundo) o repintar el clip elegido.
  const empezarPintura = (modo: ModoPintura, fps = modo === 'sobre' ? 12 : 8) => {
    motor.current?.parar();
    setClipSel(null);
    const en = Math.floor(cursor * 1000) / 1000;
    setPintura({
      id: null,
      en,
      modo,
      dura: 5,
      trazar: 0,
      k: 0,
      viendo: false,
      fps,
      a: aspectoCuadro(),
      cuadros: modo === 'sobre' ? [] : [[]],
      color: '#ff3b30',
      grosor: 6,
      goma: false,
      cebolla: true,
      guardando: false,
    });
    irA(en + 0.0005);
  };
  // Editar un dibujo que ya está (uno solo o una animación): vuelve al visor con sus cuadros.
  const editarDibujo = (c: Clip) => {
    const d = c.dibujo;
    if (!d) return;
    if (d.sincro) {
      repintar(c);
      return;
    }
    const abrir = (cs: Trazo[][]) => {
      motor.current?.parar();
      setPintura({
        id: c.id,
        en: c.en,
        modo: cs.length > 1 ? 'animacion' : 'dibujo',
        dura: Math.round(largoClip(c) * 100) / 100,
        trazar: d.trazar || 0,
        k: 0,
        viendo: false,
        fps: d.fps || 8,
        a: d.a,
        cuadros: cs.map((q) => q.slice()),
        color: '#ff3b30',
        grosor: 6,
        goma: false,
        cebolla: true,
        guardando: false,
      });
      if (cursor < c.en || cursor >= finClip(c)) irA(c.en + 0.0005);
    };
    if (!esCuadroACuadro(d)) {
      abrir([d.t || []]);
      return;
    }
    void cargarCuadros(d, c.f).then((cs) => {
      if (cs) abrir(cs);
      else setAviso(tr('ev_dibujo_noleido', 'No se pudieron leer los cuadros de ese dibujo'));
    });
  };
  const repintar = (c: Clip) => {
    const d = c.dibujo;
    if (!d?.sincro) return;
    void cargarCuadros(d, c.f).then((cs) => {
      if (!cs) {
        setAviso(tr('ev_dibujo_noleido', 'No se pudieron leer los cuadros de ese dibujo'));
        return;
      }
      motor.current?.parar();
      setPintura({ id: c.id, en: c.en, modo: 'sobre', dura: largoClip(c), trazar: 0, k: 0, viendo: false, fps: d.fps || 12, a: d.a, cuadros: cs.map((q) => q.slice()), color: '#ff3b30', grosor: 6, goma: false, cebolla: true, guardando: false });
      if (cursor < c.en || cursor >= finClip(c)) irA(c.en + 0.0005);
    });
  };
  // Terminar: los cuadros pintados van en tandas (como el cuadro a cuadro) y el clip queda en una
  // pista de arriba, desde donde empezó, tan largo como el último cuadro pintado.
  const guardarPintura = () => {
    const pt = pintura;
    if (!pt) return;
    // Un dibujo o una animación: sus cuadros van como PNG (como antes desde el diálogo) y el clip
    // dura lo que se dijo.
    if (pt.modo !== 'sobre') {
      const cs = pt.modo === 'dibujo' ? [pt.cuadros[0] || []] : pt.cuadros.slice();
      if (cs.every((c) => !c.length)) {
        setPintura(null);
        return;
      }
      setPintura({ ...pt, guardando: true, viendo: false });
      const aR = Math.round(pt.a * 1e4) / 1e4;
      void (async () => {
        let d: Dibujo;
        const archivos: ArchivosDibujo = {};
        if (cs.length > 1) {
          const blobs: Blob[] = [];
          for (const c of cs) {
            const b = await png(pt.a, (g, w, h) => pintarTrazos(g, c, w, h));
            if (b) blobs.push(b);
          }
          d = { a: aR, t: cs[0], cuadros: cs, fps: pt.fps };
          archivos.cuadros = blobs;
        } else {
          d = { a: aR, t: cs[0] };
          archivos.dibujo = (await png(pt.a, (g, w, h) => pintarTrazos(g, cs[0], w, h))) || undefined;
          if (pt.trazar > 0) {
            d.trazar = Math.round(Math.min(60, pt.trazar) * 100) / 100;
            archivos.mapa = (await png(pt.a, (g, w, h) => pintarMapa(g, cs[0], w, h))) || undefined;
          }
        }
        guardarDibujo(d, archivos, pt.id || undefined, { en: pt.en, L: Math.max(0.2, pt.dura) });
        setPintura(null);
        setHerramienta('seleccion');
      })();
      return;
    }
    let ultimo = -1;
    pt.cuadros.forEach((c, i) => {
      if (c && c.length) ultimo = i;
    });
    if (ultimo < 0) {
      if (pt.id) aplicar({ ...pr, pistas: pr.pistas.map((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== pt.id) })) });
      setPintura(null);
      return;
    }
    const n = ultimo + 1;
    const todos = Array.from({ length: n }, (_x, i) => pt.cuadros[i] || []);
    setPintura({ ...pt, guardando: true });
    void (async () => {
      let carpeta = '';
      let dir = '';
      let primero = -1;
      const lotes: number[] = [];
      let i = 0;
      while (i < n) {
        const desde = i;
        // SOLO LOS TRAZOS (2026-09-28; JP: «y si se guardan los trazos en vez de las imágenes?»):
        // los cuadros los dibuja el servidor al armar el video (bin/dibujar, con este mismo
        // dibujoTrazos.ts). Las tandas siguen: un envío no pasa de ~5 MB.
        let peso = 0;
        while (i < n && peso < 5e6) {
          if (todos[i].length && primero < 0) primero = i;
          peso += JSON.stringify(todos[i]).length;
          i += 1;
        }
        setAviso(tr('ev_subiendo_cuadros', 'Guardando cuadros: {n} de {total}…').replace('{n}', String(i)).replace('{total}', String(n)));
        const fila = await guardarImagenes({ cuadros: '[]', indices: '[]', trazos: JSON.stringify(todos.slice(desde, i)), desde, ...(carpeta ? { carpeta } : {}) }, '');
        if (!fila.archivo || !fila.carpeta) throw new Error('');
        carpeta = fila.carpeta;
        dir = fila.archivo.replace(/\/[^/]+$/, '');
        lotes.push(desde);
      }
      const f = `${dir}/c_${String(primero).padStart(3, '0')}.png`;
      recordarCuadros(f, todos);
      const dibujo: Dibujo = { a: Math.round(pt.a * 1e4) / 1e4, t: [], sincro: 1, n, fps: pt.fps, lotes, desdeTrazos: 1 };
      const L = Math.round((n / pt.fps) * 1000) / 1000;
      if (pt.id) aplicar({ ...pr, pistas: pr.pistas.map((p) => ({ ...p, clips: p.clips.map((c) => (c.id === pt.id ? { ...c, f, a: 0, b: L, dibujo } : c)) })) });
      else agregarFuente({ f, nombre: tr('ev_pintura', 'Pintura'), tipo: 'imagen', dura: L }, { b: L, dibujo }, pt.en);
      setAviso('');
      setPintura(null);
      setHerramienta('seleccion');
    })().catch((e: Error) => {
      setPintura((x) => (x ? { ...x, guardando: false } : x));
      setAviso(e.message || tr('ev_dibujo_error', 'No se pudo guardar el dibujo'));
    });
  };
  // SINCRONIZAR POR LA ONDA (lista aprobada): el clip elegido se corre para que su sonido caiga
  // encima del sonido de otra pista (el clip de otra pista que más se pisa con él, o el más cercano
  // en 10 s). Se comparan las envolventes de `picos.php` (cien por segundo), hasta 10 s para cada lado.
  const sincronizarPorOnda = () => {
    if (!clipElegido) return;
    const c = clipElegido.clip;
    const pc = picos.get(c.f);
    if (!pc || c.texto || c.quieto || esImagen(c.f)) {
      setAviso(tr('ev_sinc_sinsonido', 'Ese clip no tiene sonido para comparar'));
      return;
    }
    const HZ = 100;
    const VENTANA = 10;
    const envolvente = (q: Clip, pk: typeof pc, t0: number, t1: number): Float32Array => {
      const n = Math.max(0, Math.round((t1 - t0) * HZ));
      const out = new Float32Array(n);
      for (let i = 0; i < n; i += 1) {
        const t = t0 + i / HZ;
        if (t < q.en || t >= finClip(q)) continue;
        const k = Math.floor(tiempoFuente(q, t) * pk.hz);
        if (k < 0 || k * 2 + 1 >= pk.p.length) continue;
        out[i] = Math.log1p(pk.p[k * 2 + 1] - pk.p[k * 2]) * gananciaCurva(q, tiempoFuente(q, t));
      }
      return out;
    };
    let ref: { q: Clip; pisa: number } | null = null;
    for (const p of pr.pistas) {
      if (p.id === clipElegido.pista.id || !pistaActiva(pr, p)) continue;
      for (const q of p.clips) {
        if (q.texto || q.quieto || esImagen(q.f) || q.mudo || !picos.get(q.f)) continue;
        const pisa = Math.min(finClip(q), finClip(c) + VENTANA) - Math.max(q.en, c.en - VENTANA);
        if (pisa > 1 && (!ref || pisa > ref.pisa)) ref = { q, pisa };
      }
    }
    if (!ref) {
      setAviso(tr('ev_sinc_sinref', 'No hay sonido de otra pista cerca (10 s) con qué sincronizar'));
      return;
    }
    const r0 = Math.max(ref.q.en, c.en - VENTANA);
    const r1 = Math.min(finClip(ref.q), finClip(c) + VENTANA);
    const refEnv = envolvente(ref.q, picos.get(ref.q.f)!, r0, r1);
    // Del clip que se mueve, hasta 60 s desde su comienzo.
    const movEnv = envolvente(c, pc, c.en, Math.min(finClip(c), c.en + 60));
    const ahora = Math.round((c.en - r0) * HZ);
    const m = mejorDesfase(refEnv, movEnv, ahora - VENTANA * HZ, ahora + VENTANA * HZ);
    if (m.calidad < 0.35) {
      setAviso(tr('ev_sinc_nada', 'No se encontró una coincidencia clara entre los dos sonidos'));
      return;
    }
    const nuevoEn = Math.max(0, Math.round((r0 + m.lag / HZ) * 1000) / 1000);
    const corrida = nuevoEn - c.en;
    if (Math.abs(corrida) < 0.005) {
      setAviso(tr('ev_sinc_ya', 'Ya estaba sincronizado'));
      return;
    }
    aplicar(moverClip(pr, c.id, clipElegido.pista.id, nuevoEn));
    setAviso(
      tr('ev_sinc_ok', 'Corrido {s} s (coincidencia {q} %)')
        .replace('{s}', (corrida > 0 ? '+' : '') + corrida.toFixed(2))
        .replace('{q}', String(Math.round(m.calidad * 100))),
    );
  };
  const elegirArchivos = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'video/*,audio/*,image/*';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      subirArchivos(input.files ? Array.from(input.files) : []);
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  };
  // EL RENDER: el servidor arma el video del montaje y lo deja como una versión nueva (la de
  // ahora queda sellada en Versiones). Va el montaje tal como se ve, sin esperar al guardado.
  const [enviando, setEnviando] = useState(false);
  // Los títulos van dibujados (tituloVideo.ts): un PNG transparente del cuadro entero por título,
  // armado aquí con la forma del cuadro que sale; se reutiliza mientras no cambie.
  const titulosHechos = useRef(new Map<string, string>());
  // LOS MODELOS 3D PARA EL VIDEO (modeloVideo.ts): cuadro a cuadro en el navegador, subidos como
  // una animación de dibujos (c_000.png…), en tandas de menos de 8 MB. Lo ya subido se recuerda.
  const FPS_MODELO = 24;
  const modelosHechos = useRef(new Map<string, { archivo: string; n: number }>());
  const modeloComoDibujo = async (c: Clip, tam: { w: number; h: number }): Promise<Clip> => {
    const n = Math.max(2, Math.ceil(largoClip(c) * FPS_MODELO));
    const desde0 = c.a || 0;
    const clave = estable({ f: c.f, m: c.modelo, n, a: desde0, w: tam.w, h: tam.h });
    let hecho = modelosHechos.current.get(clave);
    if (!hecho) {
      const esc = new EscenaModelo(c.f, c.modelo!, true);
      try {
        await esc.listo;
        let carpeta = '';
        let archivo = '';
        let lote: string[] = [];
        let bytes = 0;
        let desde = 0;
        const mandar = async () => {
          if (!lote.length) return;
          const fila = await guardarImagenes({ cuadros: JSON.stringify(lote), desde, ...(carpeta ? { carpeta } : {}) }, tr('ev_modelo_error', 'No se pudo dibujar el modelo 3D'));
          if (!fila.carpeta) throw new Error(tr('ev_modelo_error', 'No se pudo dibujar el modelo 3D'));
          carpeta = fila.carpeta;
          if (!archivo) archivo = fila.archivo || '';
          desde += lote.length;
          lote = [];
          bytes = 0;
        };
        for (let k = 0; k < n; k++) {
          esc.pintar(desde0 + k / FPS_MODELO, tam.w, tam.h);
          const b = await new Promise<Blob | null>((r) => esc.canvas.toBlob(r, 'image/png'));
          if (!b) throw new Error(tr('ev_modelo_error', 'No se pudo dibujar el modelo 3D'));
          const s64 = await aBase64(b);
          lote.push(s64);
          bytes += s64.length;
          if (bytes > 5_000_000) await mandar();
          if (k % 12 === 0) setAviso(tr('ev_modelo_dibujando', 'Dibujando el modelo 3D… {k} de {n}').replace('{k}', String(k)).replace('{n}', String(n)));
        }
        await mandar();
        hecho = { archivo, n };
        modelosHechos.current.set(clave, hecho);
      } finally {
        esc.cerrar();
      }
    }
    const { modelo: _m, ...resto } = c;
    return { ...resto, f: hecho.archivo, dibujo: { a: tam.w / tam.h, t: [], n: hecho.n, fps: FPS_MODELO } };
  };
  // LAS ANIMACIONES DE PIZARRANIMATOR PARA EL VIDEO (2026-10-13, animacionVideo.tsx): como los modelos 3D,
  // cuadro a cuadro en el navegador y subidas como una animación de dibujos, a sus cuadros por segundo.
  const animacionComoDibujo = async (c: Clip, tam: { w: number; h: number }): Promise<Clip> => {
    const a = c.animacion!;
    const esc = new EscenaAnimacion(a.idea, a.bolsa, a.config ?? null, { bucle: !a.sinBucle, transparente: !a.conFondo }, a.paquete);
    try {
      await esc.listo;
      // El cuadro entero, como un modelo 3D: la animación va con su forma, centrada (lo de alrededor, transparente).
      const w = tam.w;
      const h = tam.h;
      const fps = esc.cps;
      const n = Math.max(1, Math.ceil(largoClip(c) * fps));
      const desde0 = c.a || 0;
      let carpeta = '';
      let archivo = '';
      let lote: string[] = [];
      let bytes = 0;
      let desde = 0;
      const mandar = async () => {
        if (!lote.length) return;
        const fila = await guardarImagenes({ cuadros: JSON.stringify(lote), desde, ...(carpeta ? { carpeta } : {}) }, tr('ev_animacion_error', 'No se pudo dibujar la animación'));
        if (!fila.carpeta) throw new Error(tr('ev_animacion_error', 'No se pudo dibujar la animación'));
        carpeta = fila.carpeta;
        if (!archivo) archivo = fila.archivo || '';
        desde += lote.length;
        lote = [];
        bytes = 0;
      };
      for (let j = 0; j < n; j++) {
        const lienzo = await esc.cuadro(esc.cuadroEn(desde0 + j / fps), w, h);
        const b = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/png'));
        if (!b) throw new Error(tr('ev_animacion_error', 'No se pudo dibujar la animación'));
        const s64 = await aBase64(b);
        lote.push(s64);
        bytes += s64.length;
        if (bytes > 5_000_000) await mandar();
        if (j % 12 === 0) setAviso(tr('ev_animacion_dibujando', 'Dibujando la animación… {k} de {n}').replace('{k}', String(j)).replace('{n}', String(n)));
      }
      await mandar();
      const { animacion: _a, ...resto } = c;
      return { ...resto, f: archivo, dibujo: { a: w / h, t: [], n, fps } };
    } finally {
      esc.cerrar();
    }
  };
  const conTitulosDibujados = async (p: Proyecto): Promise<Proyecto> => {
    const a = formaCuadro;
    const pistas = [];
    for (const q of p.pistas) {
      const clips = [];
      for (const c of q.clips) {
        if (c.modelo && c.f) {
          clips.push(await modeloComoDibujo(c, p.cuadro ? { w: par(p.cuadro.w), h: par(p.cuadro.h) } : salida));
          continue;
        }
        if (c.animacion) {
          clips.push(await animacionComoDibujo(c, p.cuadro ? { w: par(p.cuadro.w), h: par(p.cuadro.h) } : salida));
          continue;
        }
        if (!c.texto || !c.texto.s.trim()) {
          clips.push(c);
          continue;
        }
        const t = c.texto;
        // Con movimiento (y sin lugar propio), el título va recortado a su texto y puesto en ese
        // lugar: así gira y se agranda alrededor de su centro, como en la vista previa.
        await tituloListo(t);
        const caja = c.mov && !c.caja ? cajaTitulo(t, a) : null;
        const llave = `${a.toFixed(4)}|${estable(t)}|${caja ? estable(caja) : ''}`;
        let img = titulosHechos.current.get(llave);
        if (!img) {
          const b = caja
            ? await png((a * caja.w) / caja.h, (g, w, h) => {
                const W = w / caja.w;
                const H = h / caja.h;
                g.translate(-caja.x * W, -caja.y * H);
                dibujarTitulo(g, t, W, H);
              })
            : await png(a, (g, w, h) => dibujarTitulo(g, t, w, h));
          if (!b) throw new Error(tr('ev_titulo_error', 'No se pudo dibujar un título'));
          img = (await guardarImagenes({ png: await aBase64(b) }, tr('ev_titulo_error', 'No se pudo dibujar un título'))).archivo;
          if (!img) throw new Error(tr('ev_titulo_error', 'No se pudo dibujar un título'));
          titulosHechos.current.set(llave, img);
        }
        clips.push({ ...c, texto: { ...t, img }, ...(caja ? { caja } : {}) });
      }
      pistas.push({ ...q, clips });
    }
    return { ...p, pistas };
  };
  // LA MEZCLA EN EL NAVEGADOR (2026-09-30, JP: «si no, hay que renderear»): con plugins WAM en el
  // mixer el servidor no puede armarla. Se toca el montaje entero, en silencio, por el mismo camino
  // que se oye (pistas → mixer con sus plugins → limitador) y lo que sale se captura y se pasa a mp3.
  // Tarda lo que dura.
  // EL SONIDO DE LA MEZCLA, CAPTURADO (las muestras): lo usan el mp3 de abajo y el video armado aquí (armarMp4.ts).
  const capturarMezcla = async (alAvanzar: (fraccion: number) => void): Promise<SonidoMezclado> => {
    const m = motor.current;
    if (!m) throw new Error(tr('ev_render_error', 'No se pudo armar la mezcla'));
    m.parar();
    const mz = m.mezcla();
    const c = m.contexto();
    if (!c) throw new Error(tr('ev_render_error', 'No se pudo armar la mezcla'));
    await mz?.listo();
    const L = largoProyecto(pr);
    const cap = capturar(c);
    m.desviar(cap.entrada);
    try {
      m.ir(0);
      await new Promise<void>((listo) => {
        const soltar = m.alCambiar((t, suena) => {
          alAvanzar(Math.min(1, t / (L || 1)));
          if (!suena || t >= L - 0.005) {
            soltar();
            listo();
          }
        });
        m.sonar();
      });
      await new Promise((r) => window.setTimeout(r, 250));
    } finally {
      m.parar();
      m.desviar(null);
    }
    return cap.terminar();
  };
  const renderEnNavegador = async (alAvanzar: (fraccion: number) => void): Promise<Blob> => {
    const r = await capturarMezcla((f) => alAvanzar(f * 0.85));
    return aMp3(r.izq, r.der, r.frecuencia, (f) => alAvanzar(0.85 + f * 0.15), 192, true);
  };
  // EL VIDEO ARMADO AQUÍ (2026-12-10, fuera de Pizarrita): primero el sonido de la mezcla (suena en
  // silencio, tarda lo que dura) y después cada cuadro, exacto, con WebCodecs (armarMp4.ts).
  const conSonido = () => pr.pistas.some((q) => pistaActiva(pr, q) && q.clips.some((c) => !c.texto && !c.mudo && !c.quieto && !!c.f && !esImagen(c.f) && !c.modelo && !c.animacion));
  const armarVideoAca = async (alAvanzar: (fraccion: number) => void): Promise<Blob> => {
    const sonido = conSonido() ? await capturarMezcla((f) => alAvanzar(f * 0.35)) : null;
    try {
      const { armarMp4 } = await import('./armarMp4');
      return await armarMp4(pr, { ancho: salida.w, alto: salida.h, fps: fpsSalida, sonido, alQuedarMudo: () => avisarAtencion(tr('ev_mp4_mudo', 'Este navegador no puede guardar el sonido en el video: el .mp4 va sin sonido.')), alAvanzar: (f) => alAvanzar((sonido ? 0.35 : 0) + f * (sonido ? 0.65 : 1)) });
    } catch (e) {
      throw new Error((e as Error)?.message === 'sin_codificador' ? tr('ev_sin_webcodecs', 'Este navegador no puede armar el video (le falta WebCodecs con H.264).') : tr('ev_video_noarmo', 'No se pudo armar el video'));
    }
  };
  const [avanceRender, setAvanceRender] = useState<number | null>(null);
  // LA MEZCLA Y EL VIDEO, ARMADOS AQUÍ (docs/anfitrion.md, «Qué es del programa y qué del contenedor»):
  // cuando el contenedor no arma por su cuenta (contenedorEditor.ts, `armar`), o cuando la mezcla tiene
  // plugins WAM (el servidor de Pizarrita no puede armarla). Lo armado se entrega al contenedor.
  const mezclaLista = () =>
    contenedor.versiones
      ? tr('ev_mezcla_lista', 'Lista: la mezcla reemplaza a este audio (el de antes queda en Versiones).')
      : tr('ev_mezcla_hecha', 'Lista: la mezcla quedó como el audio de este documento.');
  const mezclarAca = () => {
    setEnviando(true);
    setAvanceRender(0);
    setAviso(contenedor.armar ? tr('ev_mezcla_nav', 'Armando la mezcla aquí (tiene plugins): tarda lo que dura…') : tr('ev_mezcla_aca', 'Armando la mezcla aquí: tarda lo que dura…'));
    void renderEnNavegador(setAvanceRender)
      .then((mp3) => contenedor.guardarResultado(mp3, 'mp3', pr))
      .then((ok) => setAviso(ok ? mezclaLista() : tr('ev_render_error', 'No se pudo armar la mezcla')))
      .catch((e: Error) => setAviso(e?.message || tr('ev_render_error', 'No se pudo armar la mezcla')))
      .finally(() => {
        setEnviando(false);
        setAvanceRender(null);
      });
  };
  const videoAca = () => {
    setEnviando(true);
    setAvanceRender(0);
    motor.current?.parar();
    setAviso(tr('ev_video_aca', 'Armando el video aquí, cuadro por cuadro…'));
    void armarVideoAca(setAvanceRender)
      .then((mp4) => contenedor.guardarResultado(mp4, 'mp4', pr))
      .then((ok) => setAviso(ok ? tr('ev_video_hecho', 'Listo: el video quedó como el resultado de este documento.') : tr('ev_video_noarmo', 'No se pudo armar el video')))
      .catch((e: Error) => setAviso(e?.message || tr('ev_video_noarmo', 'No se pudo armar el video')))
      .finally(() => {
        setEnviando(false);
        setAvanceRender(null);
      });
  };
  const crearVersion = () => {
    const armar = contenedor.armar;
    if (modoAudio && (!armar || tieneWam(pr) || tieneAuto(pr))) {
      mezclarAca();
      return;
    }
    if (!armar) {
      videoAca();
      return;
    }
    setEnviando(true);
    motor.current?.parar();
    void conTitulosDibujados(conSubtitulosGrabados(pr))
      .then((proyecto) => armar(proyecto, modoAudio ? aplanarMixer(proyecto) : null))
      .then(() => {
        setEnviando(false);
        if (!modoAudio) {
          antes.delete(idea);
          despues.delete(idea);
        }
        setAviso(
          modoAudio
            ? tr('ev_mezcla_ok', 'Mezclando las pistas: cuando esté lista, la mezcla reemplaza a este audio (el de ahora queda en Versiones).')
            : tr('ev_render_ok', 'Armando el video nuevo: cuando esté listo, reemplaza a este (el de ahora queda en Versiones).'),
        );
      })
      .catch((e: Error) => {
        setEnviando(false);
        setAviso(e?.message || tr('sv_armar_error', 'No se pudo pedir el video nuevo'));
      });
  };
  // BAJAR EL .MP4 (O EL .MP3) DE LO QUE SE VE (2026-09-28, JP): lo arma el contenedor si sabe
  // (Pizarrita: el servidor, el mismo armado que la versión nueva) y si no, el editor; la idea y sus
  // versiones no cambian.
  const [bajando, setBajando] = useState(false);
  const bajarAca = (armado: (alAvanzar: (f: number) => void) => Promise<Blob>, nombre: string, aviso: string) => {
    setBajando(true);
    setAvanceRender(0);
    motor.current?.parar();
    setAviso(aviso);
    void armado(setAvanceRender)
      .then((b) => {
        contenedor.bajar(b, nombre);
        setAviso('');
      })
      .catch((e: Error) => setAviso(e?.message || tr('arch_no_exporto', 'No se pudo exportar')))
      .finally(() => {
        setBajando(false);
        setAvanceRender(null);
      });
  };
  const bajarMp4 = () => {
    if (bajando || largoProyecto(pr) <= 0) return;
    const exportar = contenedor.exportar;
    if (!modoAudio && !exportar) {
      bajarAca(armarVideoAca, `${titulo || 'video'}.mp4`, tr('ev_video_aca', 'Armando el video aquí, cuadro por cuadro…'));
      return;
    }
    if (modoAudio && (!exportar || tieneWam(pr) || tieneAuto(pr))) {
      bajarAca(renderEnNavegador, `${titulo || 'mezcla'}.mp3`, exportar ? tr('ev_mezcla_nav_mp3', 'Armando el .mp3 aquí (tiene plugins): tarda lo que dura…') : tr('ev_mp3_aca', 'Armando el .mp3 aquí: tarda lo que dura…'));
      return;
    }
    if (!exportar) return;
    setBajando(true);
    motor.current?.parar();
    const armando = modoAudio
      ? tr('ev_bajando_mp3', 'Armando el .mp3 de la mezcla; la descarga empieza sola cuando esté lista…')
      : tr('ev_bajando', 'Armando el .mp4 de lo que se ve; la descarga empieza sola cuando esté listo…');
    setAviso(armando);
    void conTitulosDibujados(conSubtitulosGrabados(pr))
      .then((proyecto) => {
        // Dibujar una animación pone su propio aviso («48 de 60») y quedaba ahí mientras armaba el servidor.
        setAviso(armando);
        return exportar(modoAudio ? aplanarMixer(proyecto) : proyecto, { nombre: titulo, ...(modoAudio ? { formato: 'mp3' as const } : {}) });
      })
      .then(() => setAviso(''))
      .catch((e: Error) => setAviso(e?.message || tr('arch_no_exporto', 'No se pudo exportar')))
      .finally(() => setBajando(false));
  };
  return { kPintura, irCuadroPintura, cambiarModoPintura, cambiarPintura, cambiarFpsPintura, cambiarCuadroPintura, empezarPintura, editarDibujo, guardarPintura, sincronizarPorOnda, elegirArchivos, enviando, conTitulosDibujados, avanceRender, crearVersion, bajando, bajarMp4 };
}
