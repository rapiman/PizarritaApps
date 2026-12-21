// PIZARRITA EDIT PRO, OPERACIONES: copiar, cortar, pegar, dividir, velocidad, el clip elegido, su
// movimiento en el visor, efectos, pistas y grupos (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useMemo, useRef } from 'react';
import { tr } from '../../traducir';
import { PreviaVideo } from './previaVideo';
import {
  CON_CUANTO,
  EFECTOS_AUDIO,
  clipAnterior,
  maximoTransicion,
  cambiarRango,
  darVueltaRango,
  dejarSolo,
  dividir,
  finClip,
  insertarEn,
  largoClip,
  largoProyecto,
  nuevoId,
  ponerEncima,
  quitarRango,
  tomarRango,
  velocidadRango,
  esImagen,
  estadoMov,
  ponerPunto
} from './montajeVideo';
import type { Clip, EstadoMov, Movimiento, Efecto, Pista, Proyecto, TipoEfecto, Titulo } from './montajeVideo';
import { diferencias } from './montajeVivo';
import type { Cambios } from './montajeVivo';
import {
  esMagnetica,
  meterCorriendo,
  principalDe
} from './lineaMagnetica';
import { FuenteVideo } from './editorVideoComun';
import { portapapeles, Rango } from './editorVideoComun';

export interface EntraOperacionesEditor {
  sel: Rango | null;
  enSel: (p: Pista) => boolean;
  pr: Proyecto;
  setCursor: React.Dispatch<React.SetStateAction<number>>;
  motor: React.MutableRefObject<PreviaVideo | null>;
  setVersion: React.Dispatch<React.SetStateAction<number>>;
  subSel: string | null;
  quitarSub: (id: string) => void;
  aplicar: (cambiado: Proyecto) => void;
  setSel: React.Dispatch<React.SetStateAction<Rango | null>>;
  clipSel: string | null;
  setClipSel: React.Dispatch<React.SetStateAction<string | null>>;
  cursor: number;
  pps: number;
  modoAudio: boolean;
  anclas: { t: number; llave: string; tipo: string; rotulo: string; vista?: React.ReactNode; dura?: number | undefined; autor?: string | undefined; }[];
  puedeEditar: boolean;
  sonando: boolean;
  escenaRef: React.RefObject<HTMLDivElement>;
  setPr: React.Dispatch<React.SetStateAction<Proyecto>>;
  confirmarGesto: (previo: Proyecto, actual: Proyecto) => void;
  registrar: (cambios: Cambios) => void;
  setAviso: React.Dispatch<React.SetStateAction<string>>;
}

export function useOperacionesEditor(p: EntraOperacionesEditor) {
  const { sel, enSel, pr, setCursor, motor, setVersion, subSel, quitarSub, aplicar, setSel, clipSel, setClipSel, cursor, pps, modoAudio, anclas, puedeEditar, sonando, escenaRef, setPr, confirmarGesto, registrar, setAviso } = p;
  const libres = (p: Pista) => !p.bloq && (!sel || enSel(p));
  const conPistas = (f: (p: Pista) => Pista): Proyecto => ({ ...pr, pistas: pr.pistas.map((p) => (libres(p) ? f(p) : p)) });
  const irA = (t: number) => {
    const x = Math.max(0, Math.min(t, largoProyecto(pr)));
    setCursor(x);
    motor.current?.ir(x);
  };
  const copiar = () => {
    if (!sel) return;
    const vs = pr.pistas.filter((p) => p.tipo === 'video');
    const as = pr.pistas.filter((p) => p.tipo === 'audio');
    portapapeles.valor = {
      largo: sel.b - sel.a,
      video: vs.map((p) => (libres(p) ? tomarRango(p, sel.a, sel.b) : [])),
      audio: as.map((p) => (libres(p) ? tomarRango(p, sel.a, sel.b) : [])),
    };
    setVersion((v) => v + 1);
  };
  const borrar = (correr: boolean) => {
    if (subSel && !sel) {
      quitarSub(subSel);
      return;
    }
    if (sel) {
      aplicar(conPistas((p) => quitarRango(p, sel.a, sel.b, correr)));
      if (correr) {
        setSel(null);
        irA(sel.a);
      }
      return;
    }
    if (clipSel) {
      // Un clip elegido: se saca dejando su lugar vacío (o corriendo lo que sigue). Si está en un
      // grupo, se va el grupo entero.
      const g = pr.pistas.flatMap((p) => p.clips).find((q) => q.id === clipSel)?.grupo;
      const nuevo = {
        ...pr,
        pistas: pr.pistas.map((p) => {
          if (p.bloq) return p;
          const cs = p.clips.filter((q) => q.id === clipSel || (!!g && q.grupo === g)).sort((x, y) => y.en - x.en);
          let q = p;
          for (const c of cs) q = quitarRango(q, c.en, finClip(c), correr);
          return q;
        }),
      };
      setClipSel(null);
      aplicar(nuevo);
    }
  };
  const cortar = () => {
    copiar();
    borrar(true);
  };
  const pegar = (encima: boolean) => {
    const pp = portapapeles.valor;
    if (!pp) return;
    let iv = 0;
    let ia = 0;
    const nuevo: Proyecto = {
      ...pr,
      pistas: pr.pistas.map((p) => {
        const piezas = p.tipo === 'video' ? pp.video[iv++] : pp.audio[ia++];
        if (!libres(p)) return p;
        if (encima) return piezas && piezas.length ? ponerEncima(p, cursor, piezas, pp.largo) : p;
        return insertarEn(p, cursor, piezas || [], pp.largo);
      }),
    };
    aplicar(nuevo);
    setSel({ a: cursor, b: cursor + pp.largo });
  };
  const dividirAca = () => aplicar(conPistas((p) => dividir(p, cursor)));
  const soloLoElegido = () => {
    if (!sel) return;
    aplicar(conPistas((p) => dejarSolo(p, sel.a, sel.b)));
    setSel({ a: 0, b: sel.b - sel.a });
    irA(0);
  };
  const alReves = () => {
    if (!sel) return;
    aplicar(conPistas((p) => darVueltaRango(p, sel.a, sel.b)));
  };
  const ponerVelocidad = (v: number) => {
    if (!sel || !(v > 0)) return;
    let largo = sel.b - sel.a;
    const nuevo = conPistas((p) => {
      const r = velocidadRango(p, sel.a, sel.b, v);
      largo = r.largoNuevo;
      return r.pista;
    });
    aplicar(nuevo);
    setSel({ a: sel.a, b: sel.a + largo });
  };
  const elegirTodo = () => setSel({ a: 0, b: largoProyecto(pr) });

  // Lo que cambia un clip elegido.
  const clipElegido: { clip: Clip; pista: Pista } | null = useMemo(() => {
    if (!clipSel) return null;
    for (const p of pr.pistas) {
      const c = p.clips.find((q) => q.id === clipSel);
      if (c) return { clip: c, pista: p };
    }
    return null;
  }, [pr, clipSel]);
  // Una transición: solo en video, con un clip antes en la misma pista y los dos a cuadro entero.
  const puedeTransicion =
    !!clipElegido &&
    clipElegido.pista.tipo === 'video' &&
    !clipElegido.clip.caja &&
    !clipElegido.clip.mov &&
    !!clipAnterior(clipElegido.pista, clipElegido.clip) &&
    !clipAnterior(clipElegido.pista, clipElegido.clip)!.caja &&
    maximoTransicion(clipElegido.pista, clipElegido.clip) > 0.05;
  const cambiarClip = (f: (c: Clip) => Clip) => {
    if (!clipSel) return;
    aplicar({ ...pr, pistas: pr.pistas.map((p) => ({ ...p, clips: p.clips.map((c) => (c.id === clipSel ? f(c) : c)) })) });
  };
  // SEPARAR EL SONIDO de un clip de video: va como clip propio a una pista de audio libre (o a
  // una nueva), en el mismo lugar, y el video queda sin sonido. Así se lo puede mover o cortar
  // aparte (JP: «audio y video enlazados o separados»).
  const separarSonido = () => {
    if (!clipElegido || clipElegido.pista.tipo !== 'video' || clipElegido.clip.texto || esImagen(clipElegido.clip.f)) return;
    const c = clipElegido.clip;
    const sonido: Clip = { id: nuevoId('c'), f: c.f, a: c.a, b: c.b, en: c.en, ...(c.r ? { r: 1 as const } : {}), ...(c.vel ? { vel: c.vel } : {}), ...(c.vol !== undefined ? { vol: c.vol } : {}), ...(c.curva ? { curva: c.curva } : {}) };
    const fin = finClip(c);
    const libre = pr.pistas.find((p) => p.tipo === 'audio' && !p.bloq && !p.clips.some((q) => q.en < fin && finClip(q) > c.en));
    let pistas = pr.pistas.map((p) => (p.id === clipElegido.pista.id ? { ...p, clips: p.clips.map((q) => (q.id === c.id ? { ...q, mudo: 1 as const } : q)) } : p));
    if (libre) pistas = pistas.map((p) => (p.id === libre.id ? { ...p, clips: [...p.clips, sonido].sort((x, y) => x.en - y.en) } : p));
    else pistas = [...pistas, { id: nuevoId('pa'), tipo: 'audio', clips: [sonido] }];
    aplicar({ ...pr, pistas });
  };
  // Los marcadores de la línea (M): para ubicarse; un clic en la regla sobre uno lleva ahí.
  const alternarMarca = () => {
    const marcas = pr.marcas || [];
    const cerca = marcas.find((m) => Math.abs(m - cursor) < 6 / pps);
    const nuevas = cerca !== undefined ? marcas.filter((m) => m !== cerca) : [...marcas, Math.round(cursor * 1000) / 1000].sort((a, b) => a - b);
    aplicar({ ...pr, marcas: nuevas.length ? nuevas : undefined });
  };
  const irAMarca = (dir: 1 | -1) => {
    // Los marcadores de la línea y, en el multipista, las marcas (los mensajes pegados).
    const marcas = [...(pr.marcas || []), ...(modoAudio ? anclas.map((a) => a.t) : [])].sort((x, y) => x - y);
    const m = dir > 0 ? marcas.find((x) => x > cursor + 0.01) : [...marcas].reverse().find((x) => x < cursor - 0.01);
    if (m !== undefined) irA(m);
  };
  const girar = (c: Clip, grados: 90 | 270): Clip => {
    const g = (((c.giro || 0) + grados) % 360) as 0 | 90 | 180 | 270;
    const n: Clip = { ...c };
    if (g) n.giro = g;
    else delete n.giro;
    return n;
  };
  // EL MOVIMIENTO del clip elegido (JP: «que se mueva»): puntos clave en el cabezal. Arrastrar el
  // clip en el visor pone (o corre) el punto de ese instante; el panel cambia tamaño, giro y opacidad.
  const tlCabezal = (c: Clip) => Math.round(Math.max(0, Math.min(largoClip(c), cursor - c.en)) * 1000) / 1000;
  const cabezalEnClip = !!clipElegido && cursor >= clipElegido.clip.en - 0.001 && cursor <= finClip(clipElegido.clip) + 0.001;
  const puedeMover = puedeEditar && !!clipElegido && clipElegido.pista.tipo === 'video' && cabezalEnClip;
  const cambiarMov = (f: (m: Movimiento | undefined, c: Clip) => Movimiento | undefined) =>
    cambiarClip((c) => {
      const m = f(c.mov, c);
      const n: Clip = { ...c };
      if (m && m.p.length) n.mov = m;
      else delete n.mov;
      return n;
    });
  const ponerEnCabezal = (cambio: Partial<EstadoMov> & { suave?: 1 | undefined }) => cambiarMov((m, c) => ponerPunto(m, tlCabezal(c), cambio));
  const gestoVisor = useRef<{ x0: number; y0: number; movio: boolean; antes: Proyecto; ultimo?: Proyecto; base: EstadoMov; id: string; tl: number } | null>(null);
  // Cuándo terminó el último arrastre en el visor: el clic que lo sigue (a veces dos) no es «sonar».
  const finArrastreVisor = useRef(0);
  const alBajarVisor = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!puedeMover || !clipElegido || sonando) return;
    const c = clipElegido.clip;
    const tl = tlCabezal(c);
    gestoVisor.current = { x0: e.clientX, y0: e.clientY, movio: false, antes: pr, base: estadoMov(c.mov, tl), id: c.id, tl };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const alMoverVisor = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestoVisor.current;
    if (!g) return;
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    if (!g.movio && Math.abs(dx) + Math.abs(dy) < 4) return;
    g.movio = true;
    const r = escenaRef.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    const x = Math.round((g.base.x + dx / r.width) * 1e4) / 1e4;
    const y = Math.round((g.base.y + dy / r.height) * 1e4) / 1e4;
    g.ultimo = { ...g.antes, pistas: g.antes.pistas.map((p) => ({ ...p, clips: p.clips.map((c) => (c.id === g.id ? { ...c, mov: ponerPunto(c.mov, g.tl, { x, y }) } : c)) })) };
    setPr(g.ultimo);
  };
  const alSoltarVisor = () => {
    const g = gestoVisor.current;
    gestoVisor.current = null;
    if (!g || !g.movio) return;
    finArrastreVisor.current = performance.now();
    if (g.ultimo) confirmarGesto(g.antes, g.ultimo);
  };
  // El camino del clip elegido en el visor (en % del cuadro).
  const camino = useMemo(() => {
    const c = clipElegido?.clip;
    if (!c || !c.mov || clipElegido?.pista.tipo !== 'video') return null;
    const cx = c.caja ? (c.caja.x + c.caja.w / 2) * 100 : 50;
    const cy = c.caja ? (c.caja.y + c.caja.h / 2) * 100 : 50;
    const p = c.mov.p;
    const t0 = p[0].t;
    const t1 = p[p.length - 1].t;
    const linea: string[] = [];
    for (let k = 0; k <= 60; k += 1) {
      const e = estadoMov(c.mov, t0 + ((t1 - t0) * k) / 60);
      linea.push(`${(cx + e.x * 100).toFixed(2)},${(cy + e.y * 100).toFixed(2)}`);
    }
    return { linea: linea.join(' '), puntos: p.map((q) => ({ x: cx + q.x * 100, y: cy + q.y * 100, t: q.t })) };
  }, [clipElegido]);
  // Cambiar el título del clip elegido (sin pasar por deshacer cada tecla: se junta en el guardado).
  const cambiarTitulo = (patch: Partial<Titulo>) =>
    cambiarClip((c) => {
      if (!c.texto) return c;
      const t: Titulo = { ...c.texto, ...patch };
      for (const k of Object.keys(patch) as (keyof Titulo)[]) if (patch[k] === undefined) delete t[k];
      return { ...c, texto: t };
    });
  // Un efecto nuevo en el clip elegido: sobre lo elegido si lo elegido lo cruza, si no, entero.
  const agregarEfecto = (t: TipoEfecto) => {
    if (!clipElegido) return;
    const c = clipElegido.clip;
    const e: Efecto = { t };
    if (sel) {
      const x = Math.max(sel.a, c.en);
      const y = Math.min(sel.b, finClip(c));
      if (y - x > 0.05) {
        if (x - c.en > 0.001) e.desde = Math.round((x - c.en) * 1000) / 1000;
        if (finClip(c) - y > 0.001) e.dura = Math.round((y - x) * 1000) / 1000;
      }
    }
    if (CON_CUANTO.includes(t)) e.p = 0.5;
    cambiarClip((q) => ({ ...q, efectos: [...(q.efectos || []), e] }));
  };
  // Lo mismo, pero en el rango elegido de todas las pistas libres (efectos por pedazo).
  const efectoEnLoElegido = (t: TipoEfecto) => {
    if (!sel) return;
    const esAudio = EFECTOS_AUDIO.includes(t);
    aplicar(
      conPistas((p) =>
        esAudio === (p.tipo === 'audio') || (esAudio && p.tipo === 'video')
          ? cambiarRango(p, sel.a, sel.b, (c) => ({ ...c, efectos: [...(c.efectos || []), { t, ...(CON_CUANTO.includes(t) ? { p: 0.5 } : {}) }] }))
          : p,
      ),
    );
  };
  const agregarPista = (tipo: 'video' | 'audio') => {
    const nueva: Pista = { id: nuevoId(tipo === 'video' ? 'pv' : 'pa'), tipo, clips: [] };
    // Las de video van arriba de las de video (tapan); las de audio al final.
    const pistas = pr.pistas.slice();
    const ultimaVideo = pistas.map((p) => p.tipo).lastIndexOf('video');
    if (tipo === 'video') pistas.splice(ultimaVideo + 1, 0, nueva);
    else pistas.push(nueva);
    aplicar({ ...pr, pistas });
  };
  const quitarPista = (id: string) => {
    const p = pr.pistas.find((q) => q.id === id);
    if (!p || p.clips.length > 0) return;
    if (p.tipo === 'video' && pr.pistas.filter((q) => q.tipo === 'video').length <= 1) return;
    aplicar({ ...pr, pistas: pr.pistas.filter((q) => q.id !== id) });
  };
  const cambiarPista = (id: string, patch: Partial<Pista>) => {
    const nuevo = {
      ...pr,
      pistas: pr.pistas.map((p) => {
        if (p.id !== id) return p;
        const n: Pista = { ...p, ...patch };
        for (const k of Object.keys(patch) as (keyof Pista)[]) if (patch[k] === undefined) delete n[k];
        return n;
      }),
    };
    // Mute, solo y bloqueo no pasan por deshacer: son de cómo se mira.
    setPr(nuevo);
    registrar(diferencias(pr, nuevo));
  };
  // Poner una fuente (un video o audio pegado) en el cabezal, en su primera pista libre de su tipo.
  const agregarFuente = (fu: FuenteVideo, extra?: Partial<Clip>, donde: number = cursor): string => {
    const quieto = fu.tipo === 'imagen' || fu.tipo === 'texto';
    const L = extra?.b !== undefined ? extra.b : quieto ? (fu.tipo === 'texto' ? 4 : 5) : fu.dura > 0 ? fu.dura : 5;
    const clip: Clip = {
      id: nuevoId('c'),
      f: fu.tipo === 'texto' ? '' : fu.f,
      a: 0,
      b: Math.round(L * 1000) / 1000,
      en: 0,
      ...(fu.tipo === 'texto' ? { texto: { s: fu.texto || fu.nombre, tam: 0.08, color: '#ffffff', donde: 'abajo' as const, fondo: 1 as const } } : {}),
      ...(fu.modelo ? { modelo: fu.modelo } : {}),
      ...(fu.animacion ? { animacion: fu.animacion } : {}),
      ...(fu.idea ? { idea: fu.idea } : {}),
      ...(fu.tipo !== 'texto' && fu.nombre ? { n: fu.nombre } : {}),
      ...(extra || {}),
    };
    const tipoPista: 'video' | 'audio' = fu.tipo === 'audio' ? 'audio' : 'video';
    // Un título o una imagen van encima: en una pista de video que no sea la de abajo.
    const candidatas = pr.pistas.filter((p, i) => p.tipo === tipoPista && !p.bloq && !(quieto && i === pr.pistas.findIndex((q) => q.tipo === 'video')));
    // La primera que esté vacía en ese tramo; si ninguna, una pista nueva.
    const libre = candidatas.find((p) => !p.clips.some((c) => c.en < donde + L && finClip(c) > donde));
    if (libre) {
      const nuevaLibre = ponerEncima(libre, donde, [clip], L);
      aplicar({ ...pr, pistas: pr.pistas.map((p) => (p.id === libre.id ? nuevaLibre : p)) });
      // `ponerEncima` le da un id nuevo: se elige ese (antes quedaba sin elegir nada).
      const puesto = nuevaLibre.clips.find((c) => c.f === clip.f && Math.abs(c.en - donde) < 0.002 && !libre.clips.some((v) => v.id === c.id));
      setClipSel(puesto ? puesto.id : clip.id);
      return puesto ? puesto.id : clip.id;
    } else {
      const nueva: Pista = { id: nuevoId(tipoPista === 'video' ? 'pv' : 'pa'), tipo: tipoPista, clips: [{ ...clip, en: Math.round(donde * 1000) / 1000 }] };
      const pistas = pr.pistas.slice();
      const ultimaVideo = pistas.map((p) => p.tipo).lastIndexOf('video');
      if (tipoPista === 'video') pistas.splice(ultimaVideo + 1, 0, nueva);
      else pistas.push(nueva);
      aplicar({ ...pr, pistas });
    }
    setClipSel(clip.id);
    return clip.id;
  };
  // VARIOS JUNTOS (2026-09-28; JP: «al importarlos de varios que queden juntitos»): uno detrás del
  // otro desde `donde`. Los videos y las imágenes van a la pista principal (con la línea magnética,
  // metiéndose y corriendo lo que sigue); los audios, seguidos en una pista de audio; los textos,
  // seguidos en una pista de arriba. Quedan agrupados, así se mueven juntos.
  const agregarJuntas = (fus: FuenteVideo[], donde: number = cursor) => {
    if (!fus.length || !puedeEditar) return;
    if (fus.length === 1) {
      agregarFuente(fus[0], undefined, donde);
      return;
    }
    const grupo = nuevoId('g');
    let pistas = pr.pistas.slice();
    const prin = principalDe(pr);
    const magnetica = esMagnetica(pr);
    const t = { video: Math.round(donde * 1000) / 1000, audio: Math.round(donde * 1000) / 1000, texto: Math.round(donde * 1000) / 1000 };
    // La pista (del tipo) libre en [x, x+L), o una nueva.
    const libre = (tipo: 'video' | 'audio', x: number, L: number, sinPrincipal: boolean): string => {
      const p = pistas.find((q) => q.tipo === tipo && !q.bloq && !(sinPrincipal && prin && q.id === prin.id) && !q.clips.some((c) => c.en < x + L - 0.001 && finClip(c) > x + 0.001));
      if (p) return p.id;
      const nueva: Pista = { id: nuevoId(tipo === 'video' ? 'pv' : 'pa'), tipo, clips: [] };
      const ultimaVideo = pistas.map((q) => q.tipo).lastIndexOf('video');
      if (tipo === 'video') pistas.splice(ultimaVideo + 1, 0, nueva);
      else pistas.push(nueva);
      return nueva.id;
    };
    let primero = '';
    const largoDe = (fu: FuenteVideo) => Math.round((fu.tipo === 'imagen' || fu.tipo === 'texto' ? (fu.tipo === 'texto' ? 4 : 5) : fu.dura > 0 ? fu.dura : 5) * 1000) / 1000;
    // Todos los del mismo tipo van a UNA pista, libre en todo el tramo que ocupan juntos.
    const total = (tipo: string) => fus.filter((fu) => fu.tipo === tipo).reduce((s0, fu) => s0 + largoDe(fu), 0);
    const pistaAudio = fus.some((fu) => fu.tipo === 'audio') ? libre('audio', t.audio, total('audio'), false) : '';
    const pistaTexto = fus.some((fu) => fu.tipo === 'texto') ? libre('video', t.texto, total('texto'), true) : '';
    for (const fu of fus) {
      const L = largoDe(fu);
      const clip: Clip = {
        id: nuevoId('c'),
        f: fu.tipo === 'texto' ? '' : fu.f,
        a: 0,
        b: L,
        en: 0,
        grupo,
        ...(fu.tipo === 'texto' ? { texto: { s: fu.texto || fu.nombre, tam: 0.08, color: '#ffffff', donde: 'abajo' as const, fondo: 1 as const } } : {}),
      };
      if (!primero) primero = clip.id;
      if (fu.tipo === 'audio') {
        const id = pistaAudio;
        pistas = pistas.map((q) => (q.id === id ? { ...q, clips: [...q.clips, { ...clip, en: t.audio }].sort((x, y) => x.en - y.en) } : q));
        t.audio = Math.round((t.audio + L) * 1000) / 1000;
      } else if (fu.tipo === 'texto') {
        const id = pistaTexto;
        pistas = pistas.map((q) => (q.id === id ? { ...q, clips: [...q.clips, { ...clip, en: t.texto }].sort((x, y) => x.en - y.en) } : q));
        t.texto = Math.round((t.texto + L) * 1000) / 1000;
      } else if (prin) {
        pistas = pistas.map((q) => {
          if (q.id !== prin.id) return q;
          if (magnetica) return meterCorriendo(q, t.video, clip);
          return ponerEncimaConId(q, t.video, clip);
        });
        t.video = Math.round((t.video + L) * 1000) / 1000;
      }
    }
    aplicar({ ...pr, pistas });
    setClipSel(primero);
  };
  // Poner un clip en x tapando lo que haya, sin cambiarle el id.
  const ponerEncimaConId = (p: Pista, x: number, c: Clip): Pista => {
    const L = largoClip(c);
    const sin = quitarRango(p, x, x + L, false);
    return { ...sin, clips: [...sin.clips, { ...c, en: Math.round(x * 1000) / 1000 }].sort((a, b) => a.en - b.en) };
  };
  // AGRUPAR (2026-09-28; JP: «agrupar clips»): los clips que caen enteros en lo elegido (de las
  // pistas libres) quedan en un grupo: elegido uno, se mueven y se borran todos juntos.
  const clipsDeGrupo = (g?: string) => (g ? pr.pistas.flatMap((p) => p.clips.filter((c) => c.grupo === g).map((c) => ({ c, p }))) : []);
  const agrupar = () => {
    if (!puedeEditar) return;
    const rango = sel || (clipElegido ? { a: clipElegido.clip.en, b: finClip(clipElegido.clip) } : null);
    if (!rango) return;
    const ids = pr.pistas.filter((p) => !p.bloq).flatMap((p) => p.clips.filter((c) => c.en >= rango.a - 0.01 && finClip(c) <= rango.b + 0.01).map((c) => c.id));
    if (ids.length < 2) {
      setAviso(tr('ev_agrupar_poco', 'Para agrupar, elegir (con Rango o arrastrando en la regla) un pedazo donde quepan enteros al menos dos clips'));
      return;
    }
    const g = nuevoId('g');
    aplicar({ ...pr, pistas: pr.pistas.map((p) => ({ ...p, clips: p.clips.map((c) => (ids.includes(c.id) ? { ...c, grupo: g } : c)) })) });
  };
  const desagrupar = () => {
    const g = clipElegido?.clip.grupo;
    if (!g || !puedeEditar) return;
    aplicar({ ...pr, pistas: pr.pistas.map((p) => ({ ...p, clips: p.clips.map((c) => (c.grupo === g ? (({ grupo: _g, ...r }) => r)(c) : c)) })) });
  };
  return { conPistas, irA, copiar, borrar, cortar, pegar, dividirAca, soloLoElegido, alReves, ponerVelocidad, elegirTodo, clipElegido, puedeTransicion, cambiarClip, separarSonido, alternarMarca, irAMarca, girar, tlCabezal, cabezalEnClip, puedeMover, cambiarMov, ponerEnCabezal, finArrastreVisor, alBajarVisor, alMoverVisor, alSoltarVisor, camino, cambiarTitulo, agregarEfecto, efectoEnLoElegido, agregarPista, quitarPista, cambiarPista, agregarFuente, agregarJuntas, ponerEncimaConId, clipsDeGrupo, agrupar, desagrupar };
}
