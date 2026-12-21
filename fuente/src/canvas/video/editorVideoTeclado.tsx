// PIZARRITA EDIT PRO, TECLADO y la ventana del sistema (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef } from 'react';
import { tr } from '../../traducir';
import { PreviaVideo } from './previaVideo';
import {
  clipAnterior,
  maximoTransicion,
  ponerTransicion,
  clipEn,
  finClip,
  largoProyecto,
  recortarBorde,
  esImagen,
  pistaActiva,
  congelar
} from './montajeVideo';
import type { Clip, Pista, Proyecto } from './montajeVideo';
import type { Pintura } from './pinturaVideo';
import { HERRAMIENTAS } from './barraHerramientasVideo';
import type { Herramienta, Vistas } from './barraHerramientasVideo';
import {
  esMagnetica,
  principalDe,
  recorteCadena,
  velocidadClip
} from './lineaMagnetica';
import { cambiarDeIdea } from '../comun/pagina';
import { FuenteVideo, Dialogo } from './editorVideoComun';
import { Rango } from './editorVideoComun';
import type { ModoPintura } from './pinturaVideo';
import type { Trazo } from './montajeVideo';

export interface EntraTecladoEditor {
  alMarcar: ((t: number, texto: string) => void) | undefined;
  setDialogo: React.Dispatch<React.SetStateAction<Dialogo>>;
  cursor: number;
  pintura: Pintura | null;
  irCuadroPintura: (k: number) => void;
  kPintura: number;
  cambiarCuadroPintura: (f: (c: Trazo[]) => Trazo[]) => void;
  herramienta: Herramienta;
  modoAudio: boolean;
  grabarEnPista: () => Promise<void>;
  irA: (t: number) => void;
  tocarEnBucle: () => void;
  cambiarOpcion: (llave: string, v: boolean, poner: (v: boolean) => void) => void;
  metronomo: boolean;
  setMetronomo: React.Dispatch<React.SetStateAction<boolean>>;
  sonando: boolean;
  motor: React.MutableRefObject<PreviaVideo | null>;
  dividirAca: () => void;
  setRetime: React.Dispatch<React.SetStateAction<boolean>>;
  desagrupar: () => void;
  agrupar: () => void;
  rehacer: () => void;
  deshacer: () => void;
  cortar: () => void;
  copiar: () => void;
  pegar: (encima: boolean) => void;
  elegirTodo: () => void;
  borrar: (correr: boolean) => void;
  cambiarVista: (k: keyof Vistas) => void;
  alternarMarca: () => void;
  irAMarca: (dir: 1 | -1) => void;
  setSel: React.Dispatch<React.SetStateAction<Rango | null>>;
  sel: Rango | null;
  pr: Proyecto;
  setClipSel: React.Dispatch<React.SetStateAction<string | null>>;
  clipElegido: { clip: Clip; pista: Pista; } | null;
  puedeEditar: boolean;
  aplicar: (cambiado: Proyecto) => void;
  duraDe: (c: Clip) => number;
  puedeTransicion: boolean;
  setAviso: React.Dispatch<React.SetStateAction<string>>;
  agregarFuente: (fu: FuenteVideo, extra?: Partial<Clip> | undefined, donde?: number) => string;
  setHerramienta: React.Dispatch<React.SetStateAction<Herramienta>>;
  setTextoVivo: React.Dispatch<React.SetStateAction<string | null>>;
  textoVivo: string | null;
  esPrincipal: (p: Pista) => boolean;
  empezarPintura: (modo: ModoPintura, fps?: number) => void;
  ventanaRef: React.RefObject<HTMLDivElement>;
  fuentes: FuenteVideo[];
  alVistaOnda: (() => void) | undefined;
  principal: { f: string; dura: number; };
  idea: number;
}

export function useTecladoEditor(p: EntraTecladoEditor) {
  const { alMarcar, setDialogo, cursor, pintura, irCuadroPintura, kPintura, cambiarCuadroPintura, herramienta, modoAudio, grabarEnPista, irA, tocarEnBucle, cambiarOpcion, metronomo, setMetronomo, sonando, motor, dividirAca, setRetime, desagrupar, agrupar, rehacer, deshacer, cortar, copiar, pegar, elegirTodo, borrar, cambiarVista, alternarMarca, irAMarca, setSel, sel, pr, setClipSel, clipElegido, puedeEditar, aplicar, duraDe, puedeTransicion, setAviso, agregarFuente, setHerramienta, setTextoVivo, textoVivo, esPrincipal, empezarPintura, ventanaRef, fuentes, alVistaOnda, principal, idea } = p;
  const deSistema = typeof document !== 'undefined' && getComputedStyle(document.documentElement).getPropertyValue('--w-cara').trim() !== '';
  const alTeclear = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const cmd = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    const hacer = (f: () => void) => {
      e.preventDefault();
      e.stopPropagation();
      f();
    };
    // F8: una marca en el cabezal (como el «cue» de Cool Edit).
    if (e.key === 'F8' && alMarcar) {
      hacer(() => setDialogo({ tipo: 'marca', t: cursor, texto: '' }));
      return;
    }
    // Pintando: ← → pasan de cuadro y ⌘Z deshace el último trazo del cuadro.
    if (pintura && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      hacer(() => irCuadroPintura(kPintura + (e.key === 'ArrowLeft' ? -1 : 1)));
      return;
    }
    if (pintura && cmd && k === 'z') {
      hacer(() => cambiarCuadroPintura((c) => c.slice(0, -1)));
      return;
    }
    // LAS HERRAMIENTAS, con las teclas de Final Cut. Mantener apretada la tecla la usa mientras
    // dura: al soltarla se vuelve a la de antes.
    if (!cmd && !e.repeat) {
      const hh = e.altKey ? (e.code === 'KeyT' ? 'texto' : null) : HERRAMIENTAS.find((x) => x.tecla.length === 1 && x.tecla.toLowerCase() === k)?.id || null;
      if (hh && !e.shiftKey) {
        hacer(() => {
          teclaHerramienta.current = { code: e.code, antes: herramienta, t: performance.now() };
          elegirHerramienta(hh);
        });
        return;
      }
    }
    // ATAJOS DEL MULTIPISTA (2026-09-30, JP; como los de Pro Tools y Cool Edit): ⌘/Ctrl+Espacio o ⇧R
    // graba; Enter vuelve al comienzo; ⌘/Ctrl+⇧L suena en bucle; ⇧C prende el metrónomo.
    if (modoAudio && ((cmd && e.key === ' ') || (!cmd && e.shiftKey && k === 'r'))) {
      hacer(() => void grabarEnPista());
      return;
    }
    if (modoAudio && !cmd && e.key === 'Enter') {
      hacer(() => irA(0));
      return;
    }
    if (modoAudio && cmd && e.shiftKey && k === 'l') {
      hacer(tocarEnBucle);
      return;
    }
    if (modoAudio && !cmd && e.shiftKey && k === 'c') {
      hacer(() => cambiarOpcion('pz_metronomo', !metronomo, setMetronomo));
      return;
    }
    if (e.key === ' ') hacer(() => (sonando ? motor.current?.parar() : motor.current?.sonar()));
    else if (cmd && k === 'b') hacer(dividirAca);
    else if (cmd && k === 'r') hacer(() => setRetime((v) => !v));
    else if (e.altKey && !cmd && e.code === 'KeyG') hacer(e.shiftKey ? desagrupar : agrupar);
    else if (cmd && k === 'd') hacer(transicionPorOmision);
    else if (!cmd && e.shiftKey && k === 'h') hacer(() => congelarAca(2));
    else if (e.altKey && !cmd && (e.code === 'BracketLeft' || e.code === 'BracketRight')) hacer(() => recortarHastaCabezal(e.code === 'BracketLeft' ? 'a' : 'b'));
    else if (!cmd && k === 'k') hacer(() => motor.current?.parar());
    else if (!cmd && k === 'l') hacer(() => motor.current?.sonar());
    else if (cmd && ((k === 'z' && e.shiftKey) || k === 'y')) hacer(rehacer);
    else if (cmd && k === 'z') hacer(deshacer);
    else if (cmd && k === 'x') hacer(cortar);
    else if (cmd && k === 'c') hacer(copiar);
    else if (cmd && k === 'v') hacer(() => pegar(e.shiftKey));
    else if (cmd && k === 'a') hacer(elegirTodo);
    else if (!cmd && (e.key === 'Delete' || e.key === 'Backspace')) hacer(() => borrar(!e.shiftKey));
    else if (!cmd && k === 's') hacer(() => cambiarVista('skimming'));
    else if (!cmd && k === 'n') hacer(() => cambiarVista('iman'));
    else if (!cmd && k === 'm') hacer(alternarMarca);
    else if (!cmd && e.key === '[') hacer(() => irAMarca(-1));
    else if (!cmd && e.key === ']') hacer(() => irAMarca(1));
    else if (!cmd && k === 'i') hacer(() => setSel({ a: cursor, b: Math.max(cursor + 0.04, sel?.b ?? largoProyecto(pr)) }));
    else if (!cmd && k === 'o') hacer(() => setSel({ a: Math.min(sel?.a ?? 0, cursor - 0.04), b: cursor }));
    else if (e.key === 'ArrowLeft') hacer(() => irA(cursor - (e.shiftKey ? 1 : 1 / 25)));
    else if (e.key === 'ArrowRight') hacer(() => irA(cursor + (e.shiftKey ? 1 : 1 / 25)));
    else if (e.key === 'Home') hacer(() => irA(0));
    else if (e.key === 'End') hacer(() => irA(largoProyecto(pr)));
    else if (e.key === 'Escape') hacer(() => {
      setSel(null);
      setClipSel(null);
    });
  };
  const teclaHerramienta = useRef<{ code: string; antes: Herramienta; t: number } | null>(null);
  const alSoltarTecla = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const th = teclaHerramienta.current;
    if (!th || th.code !== e.code) return;
    teclaHerramienta.current = null;
    if (performance.now() - th.t > 350) elegirHerramienta(th.antes);
  };
  // Alt+[ y Alt+]: el comienzo o el final del clip elegido (o del de la principal en el cabezal)
  // hasta el cabezal, corriendo lo que sigue.
  const recortarHastaCabezal = (lado: 'a' | 'b') => {
    let hallado: { c: Clip; p: Pista } | null = clipElegido ? { c: clipElegido.clip, p: clipElegido.pista } : null;
    if (!hallado || cursor <= hallado.c.en || cursor >= finClip(hallado.c)) {
      const prin = principalDe(pr);
      const c = prin ? clipEn(prin, cursor) : null;
      hallado = prin && c ? { c, p: prin } : null;
    }
    if (!hallado || hallado.p.bloq || !puedeEditar) return;
    const { c, p } = hallado;
    const t = lado === 'a' ? cursor : cursor;
    aplicar({ ...pr, pistas: pr.pistas.map((q) => (q.id === p.id ? recorteCadena(q, c.id, lado, t, duraDe(c)) : q)) });
    if (lado === 'a') irA(c.en);
  };
  // ⌘D: la transición de siempre (un fundido de 1 s) en el clip elegido o, si no se puede, en el
  // corte de la principal más cercano al cabezal. (⌘T, el de Final Cut, lo toma el navegador.)
  const transicionPorOmision = () => {
    if (!puedeEditar) return;
    let objetivo: { p: Pista; c: Clip } | null = clipElegido && puedeTransicion ? { p: clipElegido.pista, c: clipElegido.clip } : null;
    if (!objetivo) {
      const prin = principalDe(pr);
      let mejor: { c: Clip; d: number } | null = null;
      for (const c of prin?.clips || []) {
        const ant = prin ? clipAnterior(prin, c) : null;
        if (!ant || c.caja || c.mov || ant.caja || c.trans) continue;
        const d = Math.abs(c.en - cursor);
        if (!mejor || d < mejor.d) mejor = { c, d };
      }
      if (prin && mejor) objetivo = { p: prin, c: mejor.c };
    }
    if (!objetivo) {
      setAviso(tr('ev_sintransicion_aca', 'No hay un corte entre dos clips donde poner la transición'));
      return;
    }
    const d = Math.min(1, maximoTransicion(objetivo.p, objetivo.c));
    if (d < 0.05) return;
    const o = objetivo;
    aplicar({ ...pr, pistas: pr.pistas.map((q) => (q.id === o.p.id ? ponerTransicion(q, o.c.id, { t: 'fundido', d }) : q)) });
  };
  // ⇧H: un cuadro congelado de `L` segundos en el cabezal (en la pista de video de más arriba que
  // tenga un video ahí), corriendo lo que sigue.
  const congelarAca = (L: number) => {
    if (!puedeEditar) return;
    const vs = pr.pistas.filter((p) => p.tipo === 'video' && pistaActiva(pr, p) && !p.bloq);
    const destino = [...vs].reverse().find((p) => {
      const c = clipEn(p, cursor);
      return !!c && !c.texto && !esImagen(c.f) && !c.quieto;
    });
    if (destino) aplicar({ ...pr, pistas: pr.pistas.map((p) => (p.id === destino.id ? congelar(p, cursor, L) : p)) });
  };
  // La velocidad del clip elegido, desde el menú (lo que sigue se corre).
  const velocidadDelClip = (v: number) => {
    if (!clipElegido) return;
    const ce0 = clipElegido;
    aplicar({ ...pr, pistas: pr.pistas.map((q) => (q.id === ce0.pista.id ? velocidadClip(q, ce0.clip.id, v) : q)) });
  };
  // Elegir una herramienta. El lápiz empieza a pintar en el visor; al dejarlo, sigue la pintura
  // hasta «Terminar y guardar» o «Cancelar».
  // El Texto: un clic en el visor pone un título en el cabezal (y queda elegido).
  const ponerTextoEnVisor = () => {
    motor.current?.parar();
    const s0 = tr('ev_texto_nuevo', 'Texto');
    const id = agregarFuente({ f: '', nombre: s0, tipo: 'texto', dura: 4, texto: s0 });
    setHerramienta('seleccion');
    setTextoVivo(id);
  };
  // Escribir en el visor el título que se ve en el cabezal (el de más arriba), o el que se diga.
  const escribirTitulo = (id?: string) => {
    let c: Clip | null = null;
    if (id) c = pr.pistas.flatMap((p) => p.clips).find((q) => q.id === id) || null;
    else {
      const vs = pr.pistas.filter((p) => p.tipo === 'video' && pistaActiva(pr, p));
      for (let i = vs.length - 1; i >= 0 && !c; i -= 1) {
        const q = clipEn(vs[i], cursor);
        if (q?.texto) c = q;
      }
    }
    if (!c || !puedeEditar) return false;
    motor.current?.parar();
    if (cursor < c.en || cursor >= finClip(c)) irA(c.en + 0.001);
    setClipSel(c.id);
    setTextoVivo(c.id);
    return true;
  };
  const terminarTitulo = () => {
    const id = textoVivo;
    setTextoVivo(null);
    const c = id ? pr.pistas.flatMap((p) => p.clips).find((q) => q.id === id) : null;
    // Sin nada escrito, el título se va.
    if (c?.texto && !c.texto.s.trim()) aplicar({ ...pr, pistas: pr.pistas.map((p) => ({ ...p, clips: p.clips.filter((q) => q.id !== c.id) })) });
  };
  // Cuánto dura el clip elegido: su final se corre (en la principal magnética, corriendo lo que sigue).
  const cambiarDuracion = (v: number) => {
    if (!clipElegido || !(v > 0)) return;
    const { clip: c, pista: p } = clipElegido;
    const t = c.en + Math.max(0.1, v);
    const nueva = esMagnetica(pr) && esPrincipal(p) ? recorteCadena(p, c.id, 'b', t, duraDe(c)) : recortarBorde(p, c.id, 'b', t, duraDe(c));
    aplicar({ ...pr, pistas: pr.pistas.map((q) => (q.id === p.id ? nueva : q)) });
  };
  const elegirHerramienta = (h: Herramienta) => {
    setHerramienta(h);
    if (h === 'lapiz' && puedeEditar && !pintura) empezarPintura('dibujo');
  };
  // Los gestos no pasan a la tarjeta (que se arrastra con interact.js, escuchando en el DOM).
  useEffect(() => {
    const v = ventanaRef.current;
    if (!v) return undefined;
    const parar = (e: Event) => e.stopPropagation();
    v.addEventListener('mousedown', parar);
    v.addEventListener('touchstart', parar);
    return () => {
      v.removeEventListener('mousedown', parar);
      v.removeEventListener('touchstart', parar);
    };
  }, []);

  // EDITAR UN SONIDO EN PIZARRITA EDIT PRO (2026-09-30; JP: «si se puede editar un audio de Director
  // Cut lleve a editar en Cool Edit»): el clip de audio abre su idea en la vista de onda. En el
  // multipista, el audio mismo vuelve a la onda; otro audio se abre (entrando a su idea, que al llegar
  // se pone en edición: `pz_editar_al_entrar`).
  const ideaDelSonido = (c: Clip | undefined): number => {
    if (!c || c.texto || esImagen(c.f) || !c.f) return 0;
    return c.idea || fuentes.find((fu) => fu.f === c.f && fu.idea)?.idea || 0;
  };
  const sonidoElegido = clipElegido && clipElegido.pista.tipo === 'audio' ? clipElegido.clip : undefined;
  // En el multipista, un sonido de esta misma idea (el audio de ahora, una versión de antes que quedó
  // en las pistas después de mezclar, o una grabación) vuelve a la vista de onda; uno de otra idea
  // entra a esa idea con Edit Pro abierto.
  const esDeAqui = (c: Clip) => modoAudio && !!alVistaOnda && (c.f === principal.f || !ideaDelSonido(c) || ideaDelSonido(c) === idea);
  const puedeEditarElSonido = (c: Clip) => esDeAqui(c) || ideaDelSonido(c) > 0;
  const puedeEditarSonido = !!sonidoElegido && puedeEditarElSonido(sonidoElegido);
  const editarSonido = (c: Clip | undefined = sonidoElegido) => {
    if (!c) return;
    if (esDeAqui(c) && alVistaOnda) {
      alVistaOnda();
      return;
    }
    const otra = ideaDelSonido(c);
    if (!otra) return;
    motor.current?.parar();
    try {
      sessionStorage.setItem('pz_editar_al_entrar', String(otra));
    } catch {
      /* sin sessionStorage: se entra igual */
    }
    cambiarDeIdea(otra);
  };
  return { deSistema, alTeclear, alSoltarTecla, transicionPorOmision, congelarAca, velocidadDelClip, ponerTextoEnVisor, escribirTitulo, terminarTitulo, cambiarDuracion, elegirHerramienta, puedeEditarElSonido, puedeEditarSonido, editarSonido };
}
