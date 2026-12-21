// PIZARRITA EDIT PRO, LOS MENÚS DEL MULTIPISTA, soltar desde el Browser y aceptar los diálogos
// (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { tr } from '../../traducir';
import { abrirMezclador } from '../audio/Mezclador';
import { cerrarDialogo } from '../../dialogo';
import { MenuPrograma } from '../comun/MenuPrograma';
import type { Menu } from '../comun/MenuPrograma';
import {
  CON_LADO,
  ponerTransicion,
  clipEn,
  largoProyecto,
  esImagen,
  pistaActiva,
  congelar
} from './montajeVideo';
import type { Clip, Pista, Proyecto } from './montajeVideo';
import { TIPO_ARRASTRE } from './browserVideo';
import { FuenteVideo, Dialogo } from './editorVideoComun';
import type { FuenteMezclador } from '../audio/Mezclador';
import type { ModoPintura } from './pinturaVideo';

export interface EntraMenusAudioEditor {
  principal: { f: string; dura: number; };
  titulo: string;
  menus: Menu[];
  setDialogo: React.Dispatch<React.SetStateAction<Dialogo>>;
  puede: boolean;
  enviando: boolean;
  pr: Proyecto;
  mezcla: { estado?: string | undefined; mensaje?: string | undefined; } | undefined;
  bajando: boolean;
  bajarMp4: () => void;
  volverAlOriginal: () => void;
  alVistaOnda: (() => void) | undefined;
  terminar: (() => void) | undefined;
  grabandoPista: boolean;
  grabarEnPista: () => Promise<void>;
  elegirArchivos: () => void;
  fuentes: FuenteVideo[];
  agregarFuente: (fu: FuenteVideo, extra?: Partial<Clip> | undefined, donde?: number) => string;
  agregarPista: (tipo: "audio" | "video") => void;
  mixerVisible: () => boolean;
  alternarMixer: () => void;
  fuenteMixer: FuenteMezclador | null;
  latencia: number;
  mixerAbajo: boolean;
  cambiarOpcion: (llave: string, v: boolean, poner: (v: boolean) => void) => void;
  setMixerOculto: React.Dispatch<React.SetStateAction<boolean>>;
  setMixerAbajo: React.Dispatch<React.SetStateAction<boolean>>;
  casetera: boolean;
  setCasetera: React.Dispatch<React.SetStateAction<boolean>>;
  menusArriba: boolean;
  marcoRef: React.RefObject<HTMLDivElement>;
  agregarJuntas: (fus: FuenteVideo[], donde?: number) => void;
  tDeX: (clientX: number, el: HTMLElement) => number;
  cursor: number;
  modoAudio: boolean;
  dialogo: Dialogo;
  empezarPintura: (modo: ModoPintura, fps?: number) => void;
  aplicar: (cambiado: Proyecto) => void;
  crearVersion: () => void;
  clipElegido: { clip: Clip; pista: Pista; } | null;
  alMarcar: ((t: number, texto: string) => void) | undefined;
  fijarLatencia: (ms: number) => void;
  ponerVelocidad: (v: number) => void;
  cambiarClip: (f: (c: Clip) => Clip) => void;
}

export function armarMenusAudio(p: EntraMenusAudioEditor) {
  const { principal, titulo, menus, setDialogo, puede, enviando, pr, mezcla, bajando, bajarMp4, volverAlOriginal, alVistaOnda, terminar, grabandoPista, grabarEnPista, elegirArchivos, fuentes, agregarFuente, agregarPista, mixerVisible, alternarMixer, fuenteMixer, latencia, mixerAbajo, cambiarOpcion, setMixerOculto, setMixerAbajo, casetera, setCasetera, menusArriba, marcoRef, agregarJuntas, tDeX, cursor, modoAudio, dialogo, empezarPintura, aplicar, crearVersion, clipElegido, alMarcar, fijarLatencia, ponerVelocidad, cambiarClip } = p;
  const bajarVigente = () => {
    const a = document.createElement('a');
    a.href = principal.f;
    a.download = `${titulo || 'audio'}${(principal.f.match(/\.[a-z0-9]+$/i) || [''])[0]}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const sinSeparadoresDeMas = (items: Menu['items']): Menu['items'] =>
    items.filter((x, i, l) => !('separador' in x && x.separador) || (i > 0 && i < l.length - 1 && !('separador' in l[i - 1] && l[i - 1].separador)));
  const deLaImagen = new Set(
    [
      tr('ev_quitarsonido', 'Sin sonido'),
      tr('ev_separar', 'Separar el sonido a una pista de audio'),
      tr('ev_congelar', 'Congelar este cuadro…'),
      tr('ev_congelar2', 'Cuadro congelado (2 s)'),
      tr('ev_girar_der', 'Girar 90° a la derecha'),
      tr('ev_girar_izq', 'Girar 90° a la izquierda'),
      tr('ev_voltear', 'Dar vuelta de arriba a abajo'),
      tr('ev_encuadre', 'Encuadre…'),
      tr('ev_pintar_otra', 'Seguir pintando sobre el video'),
      tr('ev_dibujo_editar', 'Editar el dibujo…'),
      tr('ev_v_visor', 'Visor'),
      tr('ev_v_miniaturas2', 'Miniaturas'),
      tr('ev_v_magnetica2', 'Línea magnética'),
    ],
  );
  const menuDe = (k: number) => menus[k] || { nombre: '', items: [] };
  const menusAudio: Menu[] = [
    {
      nombre: tr('ps_m_archivo', 'Archivo'),
      items: [
        {
          texto: tr('ev_mezclar', 'Mezclar las pistas en una versión nueva del audio…'),
          accion: () => setDialogo({ tipo: 'render' }),
          deshabilitado: !puede || enviando || largoProyecto(pr) <= 0 || mezcla?.estado === 'armando',
        },
        {
          texto: bajando ? tr('ev_bajando_menu_mp3', 'Armando el .mp3…') : tr('ev_bajarmp3', 'Bajar la mezcla como .mp3'),
          accion: bajarMp4,
          deshabilitado: bajando || largoProyecto(pr) <= 0,
        },
        { texto: tr('ev_bajarvigente', 'Bajar el audio de ahora (la última versión)'), accion: bajarVigente, deshabilitado: !principal.f },
        { separador: true },
        { texto: tr('ev_empezar_audio', 'Empezar de nuevo, con el audio solo'), accion: volverAlOriginal, deshabilitado: !puede },
        ...(alVistaOnda ? [{ texto: tr('ev_vista_onda', 'Vista de onda'), accion: alVistaOnda }] : []),
        ...(terminar ? [{ separador: true }, { texto: tr('ps_terminar', 'Terminar de editar'), accion: terminar }] : []),
      ],
    },
    menuDe(1),
    { ...menuDe(2), items: sinSeparadoresDeMas(menuDe(2).items.filter((x) => !('texto' in x) || !deLaImagen.has(String(x.texto)))) },
    menuDe(4),
    {
      nombre: tr('ev_m_agregar', 'Agregar'),
      items: [
        {
          texto: grabandoPista ? `■ ${tr('ev_grabar_parar', 'Terminar de grabar')}` : `● ${tr('ev_grabar_pista', 'Grabar desde el cabezal')}`,
          accion: () => void grabarEnPista(),
          deshabilitado: !puede,
        },
        { texto: `⤒ ${tr('ev_subir', 'Subir un archivo…')}`, accion: elegirArchivos, deshabilitado: !puede },
        { separador: true },
        ...(fuentes.some((fu) => fu.tipo === 'audio')
          ? fuentes
              .filter((fu) => fu.tipo === 'audio')
              .map((fu) => ({ texto: `♪ ${fu.nombre}`, accion: () => agregarFuente(fu), deshabilitado: !puede }))
          : [{ texto: tr('ev_sinfuentes_audio', 'Pegar audios a esta idea (o subirlos) para agregarlos'), deshabilitado: true }]),
      ],
    },
    { nombre: tr('ev_m_pistas', 'Pistas'), items: [{ texto: tr('ev_pistaaudio', 'Agregar pista de audio'), accion: () => agregarPista('audio'), deshabilitado: !puede }] },
    {
      ...menuDe(7),
      items: [
        ...(alVistaOnda ? [{ texto: tr('ev_vista_onda', 'Vista de onda'), accion: alVistaOnda }] : []),
        { texto: tr('ritmo_mixer', 'Mixer'), marcado: mixerVisible(), accion: alternarMixer, deshabilitado: !fuenteMixer },
        { texto: `${tr('ev_latencia', 'Latencia de la grabación…')} (${latencia} ms)`, accion: () => setDialogo({ tipo: 'latencia', ms: String(latencia) }) },
        { texto: tr('ev_mixer_abajo', 'Mixer abajo'), marcado: mixerAbajo, accion: () => {
            // Al pasarlo abajo se cierra el volador (y queda a la vista abajo); al sacarlo, se abre volando.
            if (!mixerAbajo) cerrarDialogo('ventana_mixer');
            else if (fuenteMixer) abrirMezclador(fuenteMixer);
            cambiarOpcion('pz_mp_mixer_oculto', false, setMixerOculto);
            cambiarOpcion('pz_mp_mixer_abajo', !mixerAbajo, setMixerAbajo);
          }, deshabilitado: !fuenteMixer },
        { texto: tr('ev_casetera_abajo', 'Controles abajo'), marcado: casetera, accion: () => cambiarOpcion('pz_mp_casetera', !casetera, setCasetera) },
        { separador: true },
        ...sinSeparadoresDeMas(menuDe(7).items.filter((x) => !('texto' in x) || !deLaImagen.has(String(x.texto)))),
      ],
    },
  ];
  const lugarMenus = menusArriba ? document.getElementById('pz-nav-programa') : null;
  // Soltar algo del Browser en el editor: en la línea, donde se suelta; en otra parte, en el cabezal.
  const soltarDelBrowser = (e: React.DragEvent): boolean => {
    const dato = e.dataTransfer.getData(TIPO_ARRASTRE);
    if (!dato || !puede) return false;
    let fus: FuenteVideo[];
    try {
      const x = JSON.parse(dato) as FuenteVideo | FuenteVideo[];
      fus = Array.isArray(x) ? x : [x];
    } catch {
      return false;
    }
    const m = marcoRef.current;
    const r = m?.getBoundingClientRect();
    const enLinea = !!m && !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    agregarJuntas(fus, enLinea && m ? Math.round(tDeX(e.clientX, m) * 1000) / 1000 : cursor);
    return true;
  };
  // (El panel del lado se arma más abajo, en el cuerpo; se declara acá para poder ponerlo en otro
  // lugar en el multipista.)
  // EL MENÚ DE EDIT PRO ES EL DE LA ONDA (JP, 2026-09-30: «ocupa lo de PL Studios; debería ser el
  // que le corresponde al tema»): las mismas clases que PizarriSound, que cada tema ya viste.
  const barraMenus = <MenuPrograma menus={modoAudio ? menusAudio : menus} clase={modoAudio ? 'ev ps_menu ps_menu_cooledit' : 'ev'} />;

  const aceptarDialogo = () => {
    const d = dialogo;
    if (!d) return;
    setDialogo(null);
    if (d.tipo === 'pintar') {
      empezarPintura('sobre', Math.max(1, Math.min(60, Math.round(Number(String(d.fps).replace(',', '.')) || 12))));
    } else if (d.tipo === 'congelar') {
      const L = Math.max(0.1, Number(String(d.d).replace(',', '.')) || 2);
      const vs = pr.pistas.filter((p) => p.tipo === 'video' && pistaActiva(pr, p) && !p.bloq);
      const destino = [...vs].reverse().find((p) => {
        const c = clipEn(p, cursor);
        return !!c && !c.texto && !esImagen(c.f);
      });
      if (destino) aplicar({ ...pr, pistas: pr.pistas.map((p) => (p.id === destino.id ? congelar(p, cursor, L) : p)) });
    } else if (d.tipo === 'titulo') {
      const s = d.s.trim();
      if (!s) return;
      agregarFuente({ f: '', nombre: s, tipo: 'texto', dura: Math.max(0.5, Number(String(d.d).replace(',', '.')) || 4), texto: s });
    } else if (d.tipo === 'render') crearVersion();
    else if (d.tipo === 'transicion') {
      if (!clipElegido) return;
      const s = Math.max(0.04, Number(String(d.d).replace(',', '.')) || 1);
      aplicar({
        ...pr,
        pistas: pr.pistas.map((p) =>
          p.id === clipElegido.pista.id ? ponerTransicion(p, clipElegido.clip.id, { t: d.t, d: s, ...(CON_LADO.includes(d.t) ? { lado: d.lado } : {}) }) : p,
        ),
      });
    }
    else if (d.tipo === 'marca') alMarcar?.(d.t, d.texto.trim());
    else if (d.tipo === 'latencia') fijarLatencia(Number(String(d.ms).replace(',', '.')) || 0);
    else if (d.tipo === 'velocidad') ponerVelocidad(Number(String(d.v).replace(',', '.')));
    else if (d.tipo === 'volumen') {
      const v = Math.max(0, Math.min(400, Number(d.v))) / 100;
      cambiarClip((c) => {
        const n: Clip = { ...c, vol: v };
        if (Math.abs(v - 1) < 0.001) delete n.vol;
        return n;
      });
    } else if (d.tipo === 'fundido') {
      const s = Math.max(0, Number(String(d.d).replace(',', '.')));
      cambiarClip((c) => {
        const n: Clip = { ...c };
        if (s > 0) n[d.lado] = { d: s, color: d.color };
        else delete n[d.lado];
        return n;
      });
    }
  };
  return { lugarMenus, soltarDelBrowser, barraMenus, aceptarDialogo };
}
