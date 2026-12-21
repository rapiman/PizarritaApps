// PIZARRITA EDIT PRO, MENÚS (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { tr } from '../../traducir';
import { usePerillas } from '../../estilo';
import type { Menu } from '../comun/MenuPrograma';
import {
  EFECTOS_AUDIO,
  EFECTOS_VIDEO,
  maximoTransicion,
  ponerTransicion,
  largoProyecto,
  esImagen
} from './montajeVideo';
import type { Clip, Pista, Proyecto, TipoEfecto } from './montajeVideo';
import type { Pintura } from './pinturaVideo';
import type { Herramienta, Vistas } from './barraHerramientasVideo';
import {
  esMagnetica
} from './lineaMagnetica';
import { FuenteVideo, ZOOM_MAX, nombreEfecto, SIN_PREVIA, Dialogo } from './editorVideoComun';
import { portapapeles, Rango } from './editorVideoComun';
import type { Subtitulo } from './montajeVideo';
import type { ModoPintura } from './pinturaVideo';

export interface EntraMenusEditor {
  puedeEditar: boolean;
  setDialogo: React.Dispatch<React.SetStateAction<Dialogo>>;
  enviando: boolean;
  pr: Proyecto;
  bajando: boolean;
  bajarMp4: () => void;
  sel: Rango | null;
  setPedidosPrep: React.Dispatch<React.SetStateAction<Rango[]>>;
  bajarSrt: () => void;
  subs: Subtitulo[];
  aplicar: (cambiado: Proyecto) => void;
  guardarCuadro: () => void;
  cuadroEnCabezal: () => { f: string; t: number; } | null;
  volverAlOriginal: () => void;
  terminar: (() => void) | undefined;
  deshacer: () => void;
  hayAntes: boolean;
  rehacer: () => void;
  hayDespues: boolean;
  cortar: () => void;
  copiar: () => void;
  pegar: (encima: boolean) => void;
  borrar: (correr: boolean) => void;
  clipSel: string | null;
  dividirAca: () => void;
  elegirTodo: () => void;
  agrupar: () => void;
  clipElegido: { clip: Clip; pista: Pista; } | null;
  desagrupar: () => void;
  alternarMarca: () => void;
  soloLoElegido: () => void;
  editarSonido: (c?: Clip | undefined) => void;
  puedeEditarSonido: boolean;
  alReves: () => void;
  cambiarClip: (f: (c: Clip) => Clip) => void;
  separarSonido: () => void;
  congelarAca: (L: number) => void;
  retime: boolean;
  setRetime: React.Dispatch<React.SetStateAction<boolean>>;
  velocidadDelClip: (v: number) => void;
  girar: (c: Clip, grados: 90 | 270) => Clip;
  editarDibujo: (c: Clip) => void;
  sincronizarPorOnda: () => void;
  transicionPorOmision: () => void;
  puedeTransicion: boolean;
  agregarEfecto: (t: TipoEfecto) => void;
  efectoEnLoElegido: (t: TipoEfecto) => void;
  cambiarPista: (id: string, patch: Partial<Pista>) => void;
  elegirHerramienta: (h: Herramienta) => void;
  pintura: Pintura | null;
  empezarPintura: (modo: ModoPintura, fps?: number) => void;
  ponerSubtitulo: (t: number) => void;
  cursor: number;
  elegirArchivos: () => void;
  fuentes: FuenteVideo[];
  agregarFuente: (fu: FuenteVideo, extra?: Partial<Clip> | undefined, donde?: number) => string;
  agregarPista: (tipo: "video" | "audio") => void;
  cambiarZoom: (k: number | null) => void;
  pps: number;
  zoom: number | null;
  vistas: Vistas;
  cambiarVista: (k: keyof Vistas) => void;
  tamanosComoAlPrincipio: () => void;
}

export function useMenusEditor(p: EntraMenusEditor) {
  const { puedeEditar, setDialogo, enviando, pr, bajando, bajarMp4, sel, setPedidosPrep, bajarSrt, subs, aplicar, guardarCuadro, cuadroEnCabezal, volverAlOriginal, terminar, deshacer, hayAntes, rehacer, hayDespues, cortar, copiar, pegar, borrar, clipSel, dividirAca, elegirTodo, agrupar, clipElegido, desagrupar, alternarMarca, soloLoElegido, editarSonido, puedeEditarSonido, alReves, cambiarClip, separarSonido, congelarAca, retime, setRetime, velocidadDelClip, girar, editarDibujo, sincronizarPorOnda, transicionPorOmision, puedeTransicion, agregarEfecto, efectoEnLoElegido, cambiarPista, elegirHerramienta, pintura, empezarPintura, ponerSubtitulo, cursor, elegirArchivos, fuentes, agregarFuente, agregarPista, cambiarZoom, pps, zoom, vistas, cambiarVista, tamanosComoAlPrincipio } = p;
  const { menusArriba } = usePerillas();
  const puede = puedeEditar;
  const hayPegado = !!portapapeles.valor;
  const menus: Menu[] = [
    {
      nombre: tr('ps_m_archivo', 'Archivo'),
      items: [
        {
          texto: tr('ev_render', 'Crear la versión nueva del video…'),
          accion: () => setDialogo({ tipo: 'render' }),
          deshabilitado: !puede || enviando || largoProyecto(pr) <= 0,
        },
        {
          texto: bajando ? tr('ev_bajando_menu', 'Armando el .mp4…') : tr('ev_bajarmp4', 'Bajar como .mp4 (lo que se ve)'),
          accion: bajarMp4,
          deshabilitado: bajando || largoProyecto(pr) <= 0,
        },
        {
          texto: tr('ev_prep_elegido', 'Preparar la vista previa de lo elegido'),
          accion: () => sel && setPedidosPrep((l) => [...l, { a: sel.a, b: sel.b }]),
          deshabilitado: !puede || !sel,
        },
        { texto: tr('ev_bajarsrt', 'Bajar los subtítulos (.srt)'), accion: bajarSrt, deshabilitado: !subs.some((x) => x.s.trim()) },
        {
          texto: tr('ev_subsgrabar', 'Grabar los subtítulos en el video'),
          marcado: !!pr.subsGrabar,
          accion: () => aplicar((({ subsGrabar: _s, ...r }) => (pr.subsGrabar ? r : { ...r, subsGrabar: 1 as const }))(pr)),
          deshabilitado: !puede,
        },
        { separador: true },
        { texto: tr('ev_guardarcuadro', 'Guardar este cuadro como imagen'), accion: guardarCuadro, deshabilitado: !puede || !cuadroEnCabezal() },
        { texto: tr('ev_original', 'Volver al video tal cual'), accion: volverAlOriginal, deshabilitado: !puede },
        ...(terminar ? [{ separador: true }, { texto: tr('ps_terminar', 'Terminar de editar'), accion: terminar }] : []),
      ],
    },
    {
      nombre: tr('ps_m_edicion', 'Edición'),
      items: [
        { texto: tr('deshacer', 'Deshacer'), atajo: 'Mod+Z', accion: deshacer, deshabilitado: !hayAntes || !puede },
        { texto: tr('rehacer', 'Rehacer'), atajo: 'Mayús+Mod+Z', accion: rehacer, deshabilitado: !hayDespues || !puede },
        { separador: true },
        { texto: tr('cortar', 'Cortar'), atajo: 'Mod+X', accion: cortar, deshabilitado: !sel || !puede },
        { texto: tr('copiar', 'Copiar'), atajo: 'Mod+C', accion: copiar, deshabilitado: !sel },
        { texto: tr('pegar', 'Pegar'), atajo: 'Mod+V', accion: () => pegar(false), deshabilitado: !hayPegado || !puede },
        { texto: tr('ev_pegarencima', 'Pegar encima (sin correr)'), atajo: 'Mayús+Mod+V', accion: () => pegar(true), deshabilitado: !hayPegado || !puede },
        { separador: true },
        { texto: tr('ev_borrarcorriendo', 'Borrar (lo que sigue se corre)'), atajo: 'Supr', accion: () => borrar(true), deshabilitado: (!sel && !clipSel) || !puede },
        { texto: tr('ev_borrarhueco', 'Borrar dejando el hueco'), atajo: 'Mayús+Supr', accion: () => borrar(false), deshabilitado: (!sel && !clipSel) || !puede },
        { texto: tr('ev_dividir', 'Dividir en el cabezal'), atajo: 'Mod+B', accion: dividirAca, deshabilitado: !puede },
        { separador: true },
        { texto: tr('elegirTodo', 'Elegir todo'), atajo: 'Mod+A', accion: elegirTodo },
        { texto: tr('ev_agrupar', 'Agrupar lo elegido'), atajo: 'Alt+G', accion: agrupar, deshabilitado: !puede || (!sel && !clipElegido) },
        { texto: tr('ev_desagrupar', 'Desagrupar'), atajo: 'Mayús+Alt+G', accion: desagrupar, deshabilitado: !puede || !clipElegido?.clip.grupo },
        { texto: tr('ev_marca', 'Poner o quitar un marcador'), atajo: 'M', accion: alternarMarca, deshabilitado: !puede },
        { texto: tr('ps_recortar', 'Dejar solo lo elegido'), accion: soloLoElegido, deshabilitado: !sel || !puede },
      ],
    },
    {
      nombre: tr('ev_m_clip', 'Clip'),
      items: [
        { texto: tr('ev_editar_sonido', 'Editar este sonido en Pizarrita Edit Pro'), accion: () => editarSonido(), deshabilitado: !puedeEditarSonido },
        { separador: true },
        { texto: tr('ps_invertir', 'Al revés'), accion: alReves, deshabilitado: !sel || !puede },
        { texto: tr('ev_velocidad', 'Velocidad…'), accion: () => setDialogo({ tipo: 'velocidad', v: '2' }), deshabilitado: !sel || !puede },
        { separador: true },
        { texto: tr('ev_quitarsonido', 'Sin sonido'), accion: () => cambiarClip((c) => (c.mudo ? (({ mudo: _m, ...r }) => r)(c) : { ...c, mudo: 1 })), marcado: !!clipElegido?.clip.mudo, deshabilitado: !clipElegido || !puede },
        { texto: tr('ev_volumen', 'Volumen…'), accion: () => setDialogo({ tipo: 'volumen', v: String(Math.round((clipElegido?.clip.vol ?? 1) * 100)) }), deshabilitado: !clipElegido || !puede },
        {
          texto: tr('ev_separar', 'Separar el sonido a una pista de audio'),
          accion: separarSonido,
          deshabilitado: !puede || !clipElegido || clipElegido.pista.tipo !== 'video' || !!clipElegido.clip.texto || esImagen(clipElegido.clip.f) || !!clipElegido.clip.mudo,
        },
        { separador: true },
        { texto: tr('ps_fundidoentrada', 'Fundido de entrada…'), accion: () => setDialogo({ tipo: 'fundido', lado: 'entra', d: String(clipElegido?.clip.entra?.d ?? 1), color: clipElegido?.clip.entra?.color || 'negro' }), deshabilitado: !clipElegido || !puede },
        { texto: tr('ps_fundidosalida', 'Fundido de salida…'), accion: () => setDialogo({ tipo: 'fundido', lado: 'sale', d: String(clipElegido?.clip.sale?.d ?? 1), color: clipElegido?.clip.sale?.color || 'negro' }), deshabilitado: !clipElegido || !puede },
        { separador: true },
        { texto: tr('ev_congelar', 'Congelar este cuadro…'), accion: () => setDialogo({ tipo: 'congelar', d: '2' }), deshabilitado: !puede || !cuadroEnCabezal() },
        { texto: tr('ev_congelar2', 'Cuadro congelado (2 s)'), atajo: 'Mayús+H', accion: () => congelarAca(2), deshabilitado: !puede || !cuadroEnCabezal() },
        { separador: true },
        { texto: tr('ev_barravel', 'Barra de velocidad'), atajo: 'Mod+R', marcado: retime, accion: () => setRetime(!retime) },
        ...[0.25, 0.5, 1, 2, 4].map((v) => ({
          texto: v === 1 ? tr('ev_vel_normal', 'Velocidad normal') : tr('ev_vel_x', 'Velocidad {v}').replace('{v}', v < 1 ? `×${v === 0.5 ? '½' : '¼'}` : `×${v}`),
          marcado: !!clipElegido && Math.abs((clipElegido.clip.vel || 1) - v) < 0.001,
          accion: () => velocidadDelClip(v),
          deshabilitado: !puede || !clipElegido,
        })),
        {
          texto: tr('ev_reversa', 'Reversa'),
          marcado: !!clipElegido?.clip.r,
          accion: () => cambiarClip((c) => (c.r ? (({ r: _r, ...x }) => x)(c) : { ...c, r: 1 as const })),
          deshabilitado: !puede || !clipElegido || !!clipElegido.clip.texto || esImagen(clipElegido.clip.f),
        },
        {
          texto: tr('ev_girar_der', 'Girar 90° a la derecha'),
          accion: () => cambiarClip((c) => girar(c, 90)),
          deshabilitado: !puede || !clipElegido || clipElegido.pista.tipo !== 'video' || !!clipElegido.clip.texto,
        },
        {
          texto: tr('ev_girar_izq', 'Girar 90° a la izquierda'),
          accion: () => cambiarClip((c) => girar(c, 270)),
          deshabilitado: !puede || !clipElegido || clipElegido.pista.tipo !== 'video' || !!clipElegido.clip.texto,
        },
        {
          texto: tr('ev_voltear', 'Dar vuelta de arriba a abajo'),
          accion: () => cambiarClip((c) => (c.voltear ? (({ voltear: _v, ...r }) => r)(c) : { ...c, voltear: 1 as const })),
          marcado: !!clipElegido?.clip.voltear,
          deshabilitado: !puede || !clipElegido || clipElegido.pista.tipo !== 'video' || !!clipElegido.clip.texto,
        },
        {
          texto: tr('ev_encuadre', 'Encuadre…'),
          accion: () => setDialogo({ tipo: 'encuadre' }),
          marcado: !!clipElegido?.clip.encuadre,
          deshabilitado: !puede || !clipElegido || clipElegido.pista.tipo !== 'video' || !!clipElegido.clip.texto,
        },
        ...(clipElegido?.clip.dibujo
          ? [
              {
                texto: clipElegido.clip.dibujo?.sincro ? tr('ev_pintar_otra', 'Seguir pintando sobre el video') : tr('ev_dibujo_editar', 'Editar el dibujo…'),
                accion: () => editarDibujo(clipElegido.clip),
                deshabilitado: !puede,
              },
            ]
          : []),
        { separador: true },
        {
          texto: tr('ev_sincronizar', 'Sincronizar por el sonido con otra pista'),
          accion: sincronizarPorOnda,
          deshabilitado: !puede || !clipElegido || !!clipElegido.clip.texto || esImagen(clipElegido.clip.f) || !!clipElegido.clip.quieto,
        },
        { separador: true },
        { texto: tr('ev_transicion_omision', 'Fundido cruzado (1 s)'), atajo: 'Mod+D', accion: transicionPorOmision, deshabilitado: !puede },
        {
          texto: tr('ev_transicion', 'Transición con el anterior…'),
          accion: () =>
            setDialogo({
              tipo: 'transicion',
              t: clipElegido?.clip.trans?.t || 'fundido',
              d: String(clipElegido?.clip.trans?.d ?? Math.min(1, puedeTransicion ? maximoTransicion(clipElegido!.pista, clipElegido!.clip) : 1)),
              lado: clipElegido?.clip.trans?.lado || 'izq',
            }),
          deshabilitado: !puede || !puedeTransicion,
        },
        {
          texto: tr('ev_sintransicion', 'Quitar la transición'),
          accion: () => clipElegido && aplicar({ ...pr, pistas: pr.pistas.map((p) => (p.id === clipElegido.pista.id ? ponerTransicion(p, clipElegido.clip.id, null) : p)) }),
          deshabilitado: !puede || !clipElegido?.clip.trans,
        },
      ],
    },
    {
      nombre: tr('ps_m_efectos', 'Efectos'),
      items: [
        ...EFECTOS_VIDEO.map((t) => ({
          texto: nombreEfecto(t) + (SIN_PREVIA.includes(t) ? ' *' : ''),
          accion: () => (clipElegido ? agregarEfecto(t) : efectoEnLoElegido(t)),
          deshabilitado: !puede || (!clipElegido && !sel) || (!!clipElegido && clipElegido.pista.tipo !== 'video'),
        })),
      ],
    },
    {
      // Los efectos de sonido: en el clip elegido, en lo elegido o (sin nada de eso) en la pista.
      nombre: tr('ev_m_sonido', 'Sonido'),
      items: [
        {
          texto: tr('ev_curva', 'Curva de volumen…'),
          accion: () => setDialogo({ tipo: 'curva' }),
          marcado: !!clipElegido?.clip.curva,
          deshabilitado: !puede || !clipElegido || !!clipElegido.clip.texto || esImagen(clipElegido.clip.f) || !!clipElegido.clip.quieto,
        },
        {
          texto: tr('ev_eq', 'Ecualizador de la pista…'),
          accion: () => clipElegido && setDialogo({ tipo: 'eq', pista: clipElegido.pista.id }),
          marcado: !!clipElegido?.pista.eq,
          deshabilitado: !puede || !clipElegido,
        },
        {
          texto: tr('ev_baja', 'Bajar esta pista cuando hay voz'),
          accion: () => clipElegido && cambiarPista(clipElegido.pista.id, { baja: clipElegido.pista.baja ? undefined : 0.6 }),
          marcado: !!clipElegido?.pista.baja,
          deshabilitado: !puede || !clipElegido,
        },
        { separador: true },
        ...EFECTOS_AUDIO.map((t) => ({
          texto: nombreEfecto(t) + (SIN_PREVIA.includes(t) ? ' *' : ''),
          accion: () => (clipElegido ? agregarEfecto(t) : efectoEnLoElegido(t)),
          deshabilitado: !puede || (!clipElegido && !sel) || (!!clipElegido && !!clipElegido.clip.texto),
        })),
      ],
    },
    {
      nombre: tr('ev_m_agregar', 'Agregar'),
      items: [
        { texto: `T ${tr('ev_titulo', 'Título…')}`, accion: () => setDialogo({ tipo: 'titulo', s: '', d: '4' }), deshabilitado: !puede },
        { texto: `✎ ${tr('ev_dibujo2', 'Dibujo (lápiz en el visor)')}`, atajo: 'D', accion: () => elegirHerramienta('lapiz'), deshabilitado: !puede || !!pintura },
        { texto: `🎞 ${tr('ev_animacion', 'Animación cuadro a cuadro')}`, accion: () => empezarPintura('animacion'), deshabilitado: !puede || !!pintura },
        { texto: `🖌 ${tr('ev_pintar2', 'Pintar sobre el video, cuadro a cuadro')}`, accion: () => empezarPintura('sobre'), deshabilitado: !puede || !!pintura },
        { texto: `▭ ${tr('ev_sub_poner', 'Subtítulo en el cabezal')}`, accion: () => ponerSubtitulo(cursor), deshabilitado: !puede },
        { texto: `⤒ ${tr('ev_subir', 'Subir un archivo…')}`, accion: elegirArchivos, deshabilitado: !puede },
        { separador: true },
        ...(fuentes.length
          ? fuentes.map((fu) => ({
              texto: `${fu.modelo ? '◆' : fu.animacion ? '▶' : fu.tipo === 'video' ? '🎞' : fu.tipo === 'audio' ? '♪' : fu.tipo === 'imagen' ? '🖼' : 'T'} ${fu.nombre}`,
              accion: () => agregarFuente(fu),
              deshabilitado: !puede,
            }))
          : [{ texto: tr('ev_sinfuentes', 'Pegar videos, audios, imágenes o textos a esta idea para agregarlos'), deshabilitado: true }]),
      ],
    },
    {
      nombre: tr('ev_m_pistas', 'Pistas'),
      items: [
        { texto: tr('ev_pistavideo', 'Agregar pista de video'), accion: () => agregarPista('video'), deshabilitado: !puede },
        { texto: tr('ev_pistaaudio', 'Agregar pista de audio'), accion: () => agregarPista('audio'), deshabilitado: !puede },
      ],
    },
    {
      nombre: tr('ps_m_ver', 'Ver'),
      items: [
        { texto: tr('acercar', 'Acercar'), accion: () => cambiarZoom(2), deshabilitado: pps >= ZOOM_MAX },
        { texto: tr('alejar', 'Alejar'), accion: () => cambiarZoom(0.5), deshabilitado: zoom === null },
        { texto: tr('verTodo', 'Ver todo'), accion: () => cambiarZoom(null), deshabilitado: zoom === null },
        { separador: true },
        { texto: tr('ev_v_browser', 'Browser'), marcado: vistas.browser, accion: () => cambiarVista('browser') },
        { texto: tr('ev_v_visor', 'Visor'), marcado: vistas.visor, accion: () => cambiarVista('visor') },
        { texto: tr('ev_v_lado2', 'Panel lateral'), marcado: vistas.lado, accion: () => cambiarVista('lado') },
        { texto: tr('ev_v_miniaturas2', 'Miniaturas'), marcado: vistas.miniaturas, accion: () => cambiarVista('miniaturas') },
        { texto: tr('ev_v_onda2', 'Forma de onda'), marcado: vistas.onda, accion: () => cambiarVista('onda') },
        { texto: tr('ev_tamanos_inicio', 'Paneles y pistas de su tamaño de siempre'), accion: tamanosComoAlPrincipio },
        { separador: true },
        { texto: tr('ev_v_skimming2', 'Skimming'), atajo: 'S', marcado: vistas.skimming, accion: () => cambiarVista('skimming') },
        { texto: tr('ev_v_iman2', 'Imán'), atajo: 'N', marcado: vistas.iman, accion: () => cambiarVista('iman') },
        { texto: tr('ev_v_magnetica2', 'Línea magnética'), marcado: esMagnetica(pr), accion: () => aplicar({ ...pr, libre: pr.libre ? undefined : 1 }), deshabilitado: !puede },
      ],
    },
  ];
  return { menusArriba, puede, menus };
}
