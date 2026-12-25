// LA CAJA DE RITMOS, ARCHIVOS Y MENÚS: MIDI, exportar e importar, clonar y borrar filas, la
// playlist y los menús de Logic (salió de CajaRitmos.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import type { IdeaData } from '../idea/types';
import { leerConfig } from '../idea/types';
import { tr } from '../../traducir';
import { abrirMezclador } from '../audio/Mezclador';
import { avisarAtencion } from '../audio/Mezclador';
import { type AccionesPlaylist } from './PlaylistPatrones';
import { bajarMidi, elegirMidi, leerMidi } from './midi';
import { midiDeCaja, planDeMidi } from './cajaMidi';
import { useArchivos } from '../comun/manejadoresArchivo';
import { ctx } from '../audio/contextoAudio';
import { bajarBlob, limpiarNombre } from '../comun/archivoLocal';
import { type Menu } from '../comun/MenuPrograma';
import { abrirDialogo, cerrarDialogo } from '../../dialogo';
import {
  MotorRitmo,
  duracionPaso,
  type Nota,
  conGolpe,
  golpeEn,
  type ConfigRitmo,
  sinAvisar,
  sostiene,
} from './ritmoAudio';
import { ConfigFila, configFila, filaMotor, sonidoEditable, editarSonidoDeFila, editarVideoDeFila, videoEditable, videoConMontaje, prestadaAjena, rotuloFila } from './cajaDatos';
import { portapapelesFila, SIGUIENTE, AccionFila, esMia, esVideoFila, fuenteSonido } from './cajaDatos';
import { hayPadre, recargarTablero, volverAlPadre } from '../comun/pagina';
import { hayServidor } from '../comun/servidor';
import type { FuenteMezclador } from '../audio/Mezclador';

export interface EntraMenusCaja {
  /** Agrega un sonido como fila (abrir un tracker): es de quien contiene la caja. */
  agregarSonidoFila?: (archivo: File, puesta: Record<string, unknown>) => Promise<boolean>;
  /** Una caja vacía adentro, como parte nueva (la caja pasa a ser una canción). */
  crearParte?: () => Promise<void>;
  crearFilas: ((filas: { idea: Record<string, unknown>; puesta: Record<string, unknown>; }[]) => Promise<void>) | undefined;
  crearFilasImportar: ((filas: { idea: Record<string, unknown>; puesta: Record<string, unknown>; }[]) => Promise<void>) | undefined;
  cfg: ConfigRitmo;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  filas: IdeaData[];
  titulo: string | undefined;
  puedeTocar: boolean;
  idCaja: number | undefined;
  motor: React.MutableRefObject<MotorRitmo | null>;
  detener: () => void;
  setSonando: React.Dispatch<React.SetStateAction<boolean>>;
  setAhora: React.Dispatch<React.SetStateAction<number>>;
  setCrudo: React.Dispatch<React.SetStateAction<number>>;
  adentro: boolean | undefined;
  setVerPlaylist: React.Dispatch<React.SetStateAction<boolean>>;
  filaElegida: string | null;
  verPlaylist: boolean;
  panelAfuera: "mixer" | "playlist" | "rack" | "rollo";
  guardarFila: (h: IdeaData, patch: Record<string, unknown>) => void;
  agregarSampler: (() => void) | undefined;
  agregarInstrumento: (() => void) | undefined;
  accionFila: (a: AccionFila) => void;
  reordenarFilas: ((ideas: number[]) => void) | undefined;
  setVerNavegador: React.Dispatch<React.SetStateAction<boolean>>;
  verNavegador: boolean;
  setVerRack: React.Dispatch<React.SetStateAction<boolean>>;
  verRack: boolean;
  abrirRollo: (h: IdeaData, forzar?: boolean) => void;
  claveRollo: string | undefined;
  fuenteMezclador: FuenteMezclador | null;
  /** La ventanita del video (2026-11-08): en el menú Ver, como el mixer. */
  verVideo: boolean;
  alternarVideo: () => void;
  setPanel: React.Dispatch<React.SetStateAction<"opciones" | "ayuda" | "azar" | null>>;
  alternarGrabar: () => void;
  grabando: boolean;
  vista: "pasos" | "tracker" | "pistas";
  conTracker: boolean;
  conArrange: boolean;
  taps: React.MutableRefObject<number[]>;
  guardarLuego: (patch: Partial<ConfigRitmo>) => void;
  ultimoPaso: React.MutableRefObject<number>;
  tocarPaso: (paso: number) => void;
}

export function useMenusCaja(p: EntraMenusCaja) {
  const { agregarSonidoFila, crearParte, verVideo, alternarVideo, crearFilas, crearFilasImportar, cfg, guardarCaja, filas, titulo, puedeTocar, idCaja, motor, detener, setSonando, setAhora, setCrudo, adentro, setVerPlaylist, filaElegida, verPlaylist, panelAfuera, guardarFila, agregarSampler, agregarInstrumento, accionFila, reordenarFilas, setVerNavegador, verNavegador, setVerRack, verRack, abrirRollo, claveRollo, fuenteMezclador, setPanel, alternarGrabar, grabando, vista, conTracker, conArrange, taps, guardarLuego, ultimoPaso, tocarPaso } = p;
  const [midiOcupado, setMidiOcupado] = useState(false);
  // `archivo`: uno ya elegido (el menú de archivo de la tarjeta, o soltado en el tablero).
  const crearFilasMidi = crearFilas || crearFilasImportar;
  const abrirMidi = async (archivo?: File) => {
    if (!crearFilasMidi || midiOcupado) return;
    const f = archivo ? { nombre: archivo.name.replace(/\.(mid|midi)$/i, ''), datos: await archivo.arrayBuffer() } : await elegirMidi();
    if (!f) return;
    let plan;
    try {
      plan = planDeMidi(leerMidi(f.datos), cfg, f.nombre);
    } catch (e) {
      avisarAtencion(tr('ritmo_midi_malo', 'No se pudo leer el archivo MIDI') + ': ' + (e as Error).message);
      return;
    }
    if (plan.crear.length === 0) {
      avisarAtencion(tr('ritmo_midi_vacio', 'El archivo MIDI no trae notas'));
      return;
    }
    setMidiOcupado(true);
    try {
      guardarCaja(plan.cambios);
      await crearFilasMidi(plan.crear);
    } catch {
      /* el puente ya avisó */
    } finally {
      setMidiOcupado(false);
    }
  };
  const nombreFila = (h: IdeaData, i: number) => rotuloFila(h, i);
  const guardarMidi = () => {
    const conNombre = (pid: number) => filas.map((h, i) => ({ nombre: nombreFila(h, i), fila: filaMotor(h, { ...cfg, patron: pid }) }));
    let tramos;
    if (cfg.modo === 'song' && cfg.playlist.length > 0) {
      tramos = [...cfg.playlist].sort((a, b) => a.inicio - b.inicio).map((b) => ({ inicio: b.inicio, largo: b.largo, filas: conNombre(b.p) }));
    } else {
      const fs = conNombre(cfg.patron);
      tramos = [{ inicio: 0, largo: Math.max(cfg.pasos, ...fs.map((x) => x.fila.largo)), filas: fs }];
    }
    const pat = cfg.patrones.find((p) => p.id === cfg.patron)?.nombre || '';
    bajarMidi(midiDeCaja(cfg, tramos), (titulo || 'caja') + (cfg.modo === 'song' ? '' : ' - ' + pat));
  };  // LOS TRACKERS (.mod, .xm; caja/trackerCaja.ts). Abrir sube cada muestra como una fila
  // de sonido con sus notas; guardar lleva las filas de sonido al tracker y las de
  // sintetizador a un .mid aparte.
  const [trackerOcupado, setTrackerOcupado] = useState(false);
  const abrirTracker = async (archivo?: File) => {
    if (!puedeTocar || !agregarSonidoFila || trackerOcupado) return;
    const f = archivo || (await (await import('../comun/archivoLocal')).elegirArchivo('.mod,.xm'));
    if (!f) return;
    setTrackerOcupado(true);
    try {
      const { abrirTrackerEnCaja } = await import('./trackerCaja');
      const r = await abrirTrackerEnCaja(f, cfg, agregarSonidoFila);
      guardarCaja(r.cambios);
      recargarTablero();
      avisarAtencion(r.aviso || tr('trk_abierto', 'Listo: {n} sonidos como filas').replace('{n}', String(r.filas)));
    } catch (e) {
      avisarAtencion(tr('trk_malo', 'No se pudo leer el tracker') + ': ' + (e as Error).message);
    } finally {
      setTrackerOcupado(false);
    }
  };
  const guardarTracker = async (ext: 'xm' | 'mod', nombreArchivo?: string) => {
    const conNombre = (pid: number) => filas.map((h, i) => ({ nombre: nombreFila(h, i), fila: filaMotor(h, { ...cfg, patron: pid }) }));
    let tramos;
    if (cfg.modo === 'song' && cfg.playlist.length > 0) {
      tramos = [...cfg.playlist].sort((a, b) => a.inicio - b.inicio).map((b) => ({ inicio: b.inicio, largo: b.largo, filas: conNombre(b.p) }));
    } else {
      const fs = conNombre(cfg.patron);
      tramos = [{ inicio: 0, largo: Math.max(cfg.pasos, ...fs.map((x) => x.fila.largo)), filas: fs }];
    }
    const pat = cfg.patrones.find((p) => p.id === cfg.patron)?.nombre || '';
    const nombre = limpiarNombre((nombreArchivo || titulo || 'caja') + (cfg.modo === 'song' ? '' : ' - ' + pat));
    try {
      const { trackerDeCaja } = await import('./trackerCaja');
      const r = await trackerDeCaja(ext, cfg, tramos, nombre);
      if (r.archivo) bajarBlob(new Blob([r.archivo as unknown as BlobPart], { type: 'application/octet-stream' }), nombre + '.' + ext);
      if (r.midi) bajarMidi(r.midi, nombre + ' - sintetizadores');
      if (!r.archivo && !r.midi) avisarAtencion(tr('trk_nada', 'La caja no tiene nada que suene'));
      else if (r.aviso) avisarAtencion(r.aviso);
      else if (!r.archivo) avisarAtencion(tr('trk_solo_midi', 'La caja no tiene sonidos: los sintetizadores van en el .mid'));
    } catch (e) {
      avisarAtencion(tr('trk_fallo', 'No se pudo guardar el tracker') + ': ' + (e as Error).message);
    }
  };

  // A MP3 (2026-09-26, JP): la caja suena en silencio hacia una captura (archivos/mp3.ts) y
  // después se codifica. En PAT, una vuelta del patrón a la vista; en SONG, la playlist
  // entera. Demora lo que dura; mientras, la caja está ocupada. El avance va en los mensajes
  // de la página; el menú Archivo cambia a «Cancelar el mp3».
  const [mp3, setMp3] = useState(false);
  const cancelarMp3 = useRef(false);
  const grabarMp3 = async (nombreArchivo?: string) => {
    const m = motor.current;
    if (!m || mp3 || mp4 || filas.length === 0) return;
    const { capturar, aMp3 } = await import('../comun/mp3');
    if (m.sonando) detener();
    const dur = duracionPaso(cfg);
    const pasos =
      cfg.modo === 'song' && cfg.playlist.length > 0
        ? Math.max(1, ...cfg.playlist.map((b) => b.inicio + b.largo))
        : Math.max(cfg.pasos, ...filas.map((h) => filaMotor(h, cfg).largo));
    const segundos = pasos * dur + 2; // lo último que suena se deja apagar
    const c = ctx();
    if (c.state === 'suspended') await c.resume();
    const cap = capturar(c);
    setMp3(true);
    cancelarMp3.current = false;
    const t0 = performance.now();
    try {
      sinAvisar(m, () => {
        m.desviarA(cap.entrada);
        m.programar(0, c.currentTime + 0.15, pasos);
      });
      setSonando(true);
      let ultimo = -1;
      while (!cancelarMp3.current) {
        const t = (performance.now() - t0) / 1000;
        if (t >= segundos + 0.2) break;
        const pc = Math.floor((t / segundos) * 10) * 10;
        if (pc !== ultimo) {
          ultimo = pc;
          avisarAtencion(tr('mp3_grabando', 'Grabando el mp3 en silencio: {p} %').replace('{p}', String(pc)));
        }
        await new Promise((r) => window.setTimeout(r, 250));
      }
      sinAvisar(m, () => m.parar());
      m.desviarA(null);
      setSonando(false);
      setAhora(-1);
      setCrudo(-1);
      const r = cap.terminar();
      if (cancelarMp3.current) {
        avisarAtencion(tr('mp3_cancelado', 'Se canceló el mp3'));
        return;
      }
      avisarAtencion(tr('mp3_codificando', 'Armando el mp3…'));
      const blob = await aMp3(r.izq, r.der, r.frecuencia);
      const pat = cfg.patrones.find((x) => x.id === cfg.patron)?.nombre || '';
      bajarBlob(blob, limpiarNombre((nombreArchivo || titulo || 'caja') + (cfg.modo === 'song' ? '' : ' - ' + pat)) + '.mp3');
      avisarAtencion(tr('mp3_listo', 'El mp3 está listo'), true);
    } catch (e) {
      avisarAtencion(tr('mp3_fallo', 'No se pudo hacer el mp3') + ': ' + (e as Error).message);
    } finally {
      cap.soltar();
      try {
        m.desviarA(null);
      } catch {
        /* ya volvió */
      }
      setMp3(false);
    }
  };

  // A VIDEO (2026-10-26, JP: «exportar el video generado por la caja»): como el mp3, en silencio
  // y en tiempo real, pero se pregunta cuántas vueltas; lo que se ve es el escenario de las filas
  // de video (cajaVideo.ts). Sale MP4 donde el navegador sabe (Chrome, Safari); en Firefox, WebM.
  const [mp4, setMp4] = useState(false);
  const cancelarMp4 = useRef(false);
  const grabarMp4 = async (nombreArchivo?: string) => {
    const m = motor.current;
    if (!m || mp4 || mp3 || filas.length === 0) return;
    const videos = new Map<string, string>();
    for (const h of filas) if (esVideoFila(h)) videos.set(`${h.superior}:${h.idea}`, fuenteSonido(h));
    if (!videos.size) {
      avisarAtencion(tr('ritmo_mp4_sin_video', 'Esta caja no tiene filas de video'));
      return;
    }
    const { tipoVideo, pedirVueltas, prepararVideo } = await import('./cajaVideo');
    const tipo = tipoVideo();
    if (!tipo) {
      avisarAtencion(tr('ritmo_mp4_no_puede', 'Este navegador no sabe grabar video'));
      return;
    }
    const dur = duracionPaso(cfg);
    const pasosVuelta =
      cfg.modo === 'song' && cfg.playlist.length > 0
        ? Math.max(1, ...cfg.playlist.map((b) => b.inicio + b.largo))
        : Math.max(cfg.pasos, ...filas.map((h) => filaMotor(h, cfg).largo));
    const vueltas = await pedirVueltas(pasosVuelta * dur);
    if (!vueltas) return;
    if (m.sonando) detener();
    const c = ctx();
    if (c.state === 'suspended') await c.resume();
    setMp4(true);
    cancelarMp4.current = false;
    avisarAtencion(tr('ritmo_mp4_cargando', 'Bajando los videos…'));
    let grab: Awaited<ReturnType<typeof prepararVideo>> | null = null;
    try {
      grab = await prepararVideo(m, videos, tipo.mime);
      const g = grab;
      // Primero «sonando» (el escenario de la página se cuelga del motor) y después la
      // grabación se cuelga encima, pasándole los disparos.
      setSonando(true);
      await new Promise((r) => window.setTimeout(r, 60));
      const segundos = pasosVuelta * dur * vueltas;
      const inicio = c.currentTime + 0.3;
      g.empezar();
      sinAvisar(m, () => {
        m.desviarA(g.entrada);
        m.programar(0, inicio, pasosVuelta * vueltas);
      });
      let ultimo = -1;
      let escondida = false;
      while (!cancelarMp4.current) {
        const t = c.currentTime - inicio;
        if (t >= segundos + 0.3) break;
        const pc = Math.max(0, Math.floor((t / segundos) * 10) * 10);
        // Con la pestaña escondida el navegador frena los videos y el dibujo: el video sale cortado.
        if (document.hidden) escondida = true;
        if (pc !== ultimo) {
          ultimo = pc;
          avisarAtencion(tr('ritmo_mp4_grabando', 'Grabando el video en silencio: {p} %').replace('{p}', String(pc)));
        }
        await new Promise((r) => window.setTimeout(r, 250));
      }
      sinAvisar(m, () => m.parar());
      const blob = await g.terminar();
      m.desviarA(null);
      setSonando(false);
      setAhora(-1);
      setCrudo(-1);
      if (cancelarMp4.current) {
        avisarAtencion(tr('ritmo_mp4_cancelado', 'Se canceló el video'));
        return;
      }
      const pat = cfg.patrones.find((x) => x.id === cfg.patron)?.nombre || '';
      bajarBlob(blob, limpiarNombre((nombreArchivo || titulo || 'caja') + (cfg.modo === 'song' ? '' : ' - ' + pat)) + '.' + tipo.ext);
      avisarAtencion(
        escondida
          ? tr('ritmo_mp4_listo_escondida', 'El video está listo, pero la pestaña quedó escondida mientras grababa: puede salir cortado')
          : tr('ritmo_mp4_listo', 'El video está listo'),
      );
    } catch (e) {
      sinAvisar(m, () => m.parar());
      setSonando(false);
      avisarAtencion(tr('ritmo_mp4_fallo', 'No se pudo hacer el video') + ': ' + (e as Error).message);
    } finally {
      grab?.soltar();
      try {
        m.desviarA(null);
      } catch {
        /* ya volvió */
      }
      setMp4(false);
    }
  };

  // EXPORTAR E IMPORTAR DESDE LA TARJETA (archivos/registro.ts): la caja principal de la
  // idea se anota; el menú de archivo llama a lo mismo que el menú Archivo de adentro.
  useArchivos(idCaja || 0, {
    exportar: (ext, nombre) =>
      ext === 'mp3'
        ? grabarMp3(nombre)
        : ext === 'mp4'
          ? grabarMp4(nombre)
          : ext === 'xm' || ext === 'mod'
            ? guardarTracker(ext, nombre)
            : guardarMidi(),
    importar: async (f) => {
      if (/\.(mod|xm)$/i.test(f.name)) await abrirTracker(f);
      else await abrirMidi(f);
    },
  });

  // Una ventana de la página (mixer, piano roll…) a la vista: su botón la cierra (JP, 2026-09-25).
  const dialogoAbierto = (id: string) => {
    const v = document.getElementById(id);
    return !!v && v.getClientRects().length > 0;
  };
  // LA PLAYLIST: adentro es la ventana `#ventana_playlist`; afuera, se muestra debajo.
  const playlistAbierta = () => {
    const v = document.getElementById('ventana_playlist');
    return !!v && v.getClientRects().length > 0;
  };
  const alternarPlaylist = () => {
    // Fuera de Pizarrita no está esa ventana en la página: la muestra la caja misma (CajaRitmos.tsx).
    if (!adentro || !document.getElementById('ventana_playlist')) {
      setVerPlaylist((v) => !v);
      return;
    }
    if (playlistAbierta()) {
      cerrarDialogo('ventana_playlist');
      setVerPlaylist(false);
    } else {
      abrirDialogo('ventana_playlist');
      setVerPlaylist(true);
    }
  };
  useEffect(() => {
    if (!adentro) return;
    // El botón queda encendido mientras la ventana esté abierta (también si se cierra con su ×).
    const v = document.getElementById('ventana_playlist');
    if (!v) return;
    const obs = new MutationObserver(() => setVerPlaylist(playlistAbierta()));
    obs.observe(v, { attributes: true, attributeFilter: ['class', 'style'] });
    return () => {
      obs.disconnect();
      cerrarDialogo('ventana_playlist');
    };
  }, [adentro]);

  // CLONAR Y BORRAR LA FILA ELEGIDA (menú Canales). Clonar hace otro instrumento igual, con
  // su sonido y su ritmo; un sonido suelto no se clona (sería el mismo archivo dos veces).
  const clonarFila = () => {
    if (!hayElegida || !crearFilas) return;
    const h = filas.find((x) => `${x.superior}:${x.idea}` === filaElegida);
    if (!h || (h.tipo || '') !== 'instrumento') return;
    const puesta = { ...leerConfig(h.configcopia) } as Record<string, unknown>;
    const i = filas.indexOf(h);
    puesta.rotulo = `${nombreFila(h, i)} (2)`.slice(0, 40);
    void crearFilas([{ idea: leerConfig(h.config), puesta }]);
  };
  const borrarFila = () => {
    const h = filas.find((x) => `${x.superior}:${x.idea}` === filaElegida);
    if (!h) return;
    (window as unknown as { __pedirBorrarIdea?: (idea: number) => void }).__pedirBorrarIdea?.(Number(h.idea));
  };
  const hayElegida = puedeTocar && !!filaElegida && filas.some((x) => `${x.superior}:${x.idea}` === filaElegida);
  const hElegidaMenu = hayElegida ? filas.find((x) => `${x.superior}:${x.idea}` === filaElegida) || null : null;
  const elegidaEsInstrumento = hayElegida && (filas.find((x) => `${x.superior}:${x.idea}` === filaElegida)?.tipo || '') === 'instrumento';
  // EDITAR EL SONIDO DE LA FILA ELEGIDA en Pizarrita Edit Pro (2026-10-06; ver `editarSonidoDeFila`).
  // Una fila de video (2026-11-03): su sonido en Edit Pro (el video sigue los cortes) o el video en
  // Director Cut; con un montaje de Director Cut a medio hacer, solo Director Cut.
  const elegidaVideo = !!hElegidaMenu && esVideoFila(hElegidaMenu);
  const itemsEditarSonido = [
    {
      texto: elegidaVideo
        ? tr('ritmo_m_editar_sonido_video', 'Editar el sonido del video en Pizarrita Edit Pro')
        : tr('ritmo_m_editar_sonido', 'Editar el sonido de la fila en Pizarrita Edit Pro'),
      accion: () => hElegidaMenu && editarSonidoDeFila(hElegidaMenu),
      deshabilitado:
        !adentro || !hElegidaMenu || !sonidoEditable(hElegidaMenu) || prestadaAjena(hElegidaMenu) || (elegidaVideo && videoConMontaje(hElegidaMenu)),
    },
    ...(elegidaVideo && hElegidaMenu
      ? [
          {
            texto: tr('ritmo_m_editar_video_director', 'Editar el video de la fila en Pizarrita Director Cut'),
            accion: () => editarVideoDeFila(hElegidaMenu, 'director'),
            deshabilitado: !adentro || !videoEditable(hElegidaMenu) || prestadaAjena(hElegidaMenu),
          },
        ]
      : []),
  ];

  // CON LA PLAYLIST A LA VISTA, el menú Editar es de la playlist (JP, 2026-09-25).
  const accionesPlaylist = useRef<AccionesPlaylist | null>(null);
  const plAbierta = adentro ? verPlaylist : panelAfuera === 'playlist';
  const pl = (a: Parameters<AccionesPlaylist['hacer']>[0]) => () => accionesPlaylist.current?.hacer(a);
  const editarPlaylist = [
    { texto: tr('plp_m_copiar', 'Copiar los bloques'), atajo: 'Mod+C', accion: pl('copiar') },
    { texto: tr('plp_m_cortar', 'Cortar los bloques'), atajo: 'Mod+X', accion: pl('cortar') },
    { texto: tr('plp_m_pegar', 'Pegar los bloques'), atajo: 'Mod+V', accion: pl('pegar') },
    { texto: tr('plp_m_duplicar', 'Duplicar'), atajo: 'Mod+D', accion: pl('duplicar') },
    { texto: tr('plp_m_borrar', 'Borrar'), atajo: 'Supr', accion: pl('borrar') },
    { separador: true },
    { texto: tr('plp_m_todo', 'Elegir todo'), atajo: 'Mod+A', accion: pl('todo') },
    { texto: tr('plp_m_soltar', 'Soltar la elección'), atajo: 'Esc', accion: pl('soltar') },
    { separador: true },
    { texto: tr('plp_m_izq', 'Correr un compás a la izquierda'), atajo: '←', accion: pl('izquierda') },
    { texto: tr('plp_m_der', 'Correr un compás a la derecha'), atajo: '→', accion: pl('derecha') },
    { texto: tr('plp_m_arriba', 'Subir de pista'), atajo: '↑', accion: pl('arriba') },
    { texto: tr('plp_m_abajo', 'Bajar de pista'), atajo: '↓', accion: pl('abajo') },
  ];

  // LO QUE ESCRIBE EL TRACKER en un canal: si todo sigue siendo de pasos (golpes de un paso en
  // la raíz, al volumen normal o de acento, sin efecto), queda como pasos; si no, como notas.
  const guardarColumnaTracker = (h: IdeaData, notas: Nota[]) => {
    const f = filaMotor(h, cfg);
    const dePasos =
      !f.notas &&
      !sostiene(f.disparo) &&
      notas.every((x) => x.n === 60 && Number.isInteger(x.i) && x.i < f.largo && x.l === 1 && !x.e && (x.v === 100 || x.v === 127));
    if (dePasos) {
      const letras = Array.from({ length: f.largo }, () => '-');
      for (const x of notas) letras[x.i] = x.v === 127 ? 'X' : 'x';
      guardarFila(h, { patron: letras.join('') });
    } else guardarFila(h, { notas, largo: f.notas ? f.largo : cfg.pasos });
  };
  const nombreParaTracker = (h: IdeaData) =>
    (leerConfig(h.configcopia) as ConfigFila).rotulo || String(leerConfig(h.config).nombre || '');

  // El Browser muestra las cajas de las pizarritas: sin servidor (fuera de Pizarrita) no hay cuáles.
  const itemNavegador = hayServidor() ? [{ texto: tr('ritmo_navegador', 'Browser'), accion: () => setVerNavegador((v) => !v), marcado: verNavegador }] : [];
  // EL MENÚ DE ARRIBA (adentro): lo que antes era un dibujo del tema, ahora de verdad.
  const menus: Menu[] = [
    {
      nombre: tr('ritmo_m_archivo', 'Archivo'),
      items: [
        { texto: tr('ritmo_m_abrir_midi', 'Abrir MIDI…'), accion: () => void abrirMidi(), deshabilitado: !crearFilas || midiOcupado },
        { texto: tr('ritmo_m_guardar_midi', 'Guardar como MIDI'), accion: guardarMidi, deshabilitado: filas.length === 0 },
        { texto: tr('ritmo_m_abrir_tracker', 'Abrir tracker (.mod, .xm)…'), accion: () => void abrirTracker(), deshabilitado: !puedeTocar || !agregarSonidoFila || trackerOcupado },
        { texto: tr('ritmo_m_guardar_xm', 'Guardar como tracker (.xm)'), accion: () => void guardarTracker('xm'), deshabilitado: filas.length === 0 },
        { texto: tr('ritmo_m_guardar_mod', 'Guardar como .mod'), accion: () => void guardarTracker('mod'), deshabilitado: filas.length === 0 },
        mp3
          ? { texto: tr('ritmo_m_cancelar_mp3', 'Cancelar el mp3'), accion: () => (cancelarMp3.current = true) }
          : { texto: tr('ritmo_m_mp3', 'Exportar a mp3 (en silencio, demora lo que dura)'), accion: () => void grabarMp3(), deshabilitado: filas.length === 0 || mp4 },
        mp4
          ? { texto: tr('ritmo_m_cancelar_mp4', 'Cancelar el video'), accion: () => (cancelarMp4.current = true) }
          : { texto: tr('ritmo_m_mp4', 'Exportar a video mp4 (en silencio, demora lo que dura)'), accion: () => void grabarMp4(), deshabilitado: filas.length === 0 || mp3 },
        { separador: true },
        { texto: tr('ritmo_sampler', 'Agregar un sampler: un sonido como fila'), accion: agregarSampler, deshabilitado: !agregarSampler },
        { texto: tr('ritmo_instrumento', 'Agregar un instrumento como fila'), accion: agregarInstrumento, deshabilitado: !agregarInstrumento },
        ...(hayPadre() ? [{ separador: true }, { texto: tr('ritmo_m_salir', 'Salir de la caja'), accion: () => volverAlPadre() }] : []),
      ],
    },
    {
      nombre: tr('ritmo_m_editar', 'Editar'),
      items: plAbierta ? editarPlaylist : [
        { texto: tr('ritmo_m_copiar', 'Copiar el ritmo'), atajo: 'Mod+C', accion: () => accionFila('copiar'), deshabilitado: !hayElegida },
        { texto: tr('ritmo_m_cortar', 'Cortar el ritmo'), atajo: 'Mod+X', accion: () => accionFila('cortar'), deshabilitado: !hayElegida },
        { texto: tr('ritmo_m_pegar', 'Pegar el ritmo'), atajo: 'Mod+V', accion: () => accionFila('pegar'), deshabilitado: !hayElegida || !portapapelesFila.valor },
        { separador: true },
        { texto: tr('ritmo_m_correr_izq', 'Correr el ritmo a la izquierda'), atajo: 'Mayús+Mod+←', accion: () => accionFila('izquierda'), deshabilitado: !hayElegida },
        { texto: tr('ritmo_m_correr_der', 'Correr el ritmo a la derecha'), atajo: 'Mayús+Mod+→', accion: () => accionFila('derecha'), deshabilitado: !hayElegida },
        { separador: true },
        { texto: tr('ritmo_m_subir', 'Subir la fila'), atajo: 'Alt+↑', accion: () => accionFila('subir'), deshabilitado: !hayElegida || !reordenarFilas },
        { texto: tr('ritmo_m_bajar', 'Bajar la fila'), atajo: 'Alt+↓', accion: () => accionFila('bajar'), deshabilitado: !hayElegida || !reordenarFilas },
      ],
    },
    {
      nombre: tr('ritmo_m_canales', 'Canales'),
      items: [
        { texto: tr('ritmo_instrumento', 'Agregar un instrumento como fila'), accion: agregarInstrumento, deshabilitado: !agregarInstrumento },
        ...(crearParte ? [{ texto: tr('cancion_parte_nueva', 'Una caja vacía como parte nueva'), accion: () => void crearParte() }] : []),
        { texto: tr('ritmo_sampler', 'Agregar un sampler: un sonido como fila'), accion: agregarSampler, deshabilitado: !agregarSampler },
        { separador: true },
        { texto: tr('ritmo_m_clonar_fila', 'Clonar la fila elegida'), accion: clonarFila, deshabilitado: !elegidaEsInstrumento || !crearFilas },
        { texto: tr('ritmo_m_borrar_fila', 'Borrar la fila elegida…'), accion: borrarFila, deshabilitado: !hayElegida },
        { separador: true },
        ...itemsEditarSonido,
      ],
    },
    {
      nombre: tr('ritmo_m_ver', 'Ver'),
      items: [
        ...itemNavegador,
        { texto: tr('ritmo_playlist', 'Playlist'), accion: alternarPlaylist, marcado: verPlaylist },
        { texto: tr('ritmo_rack', 'Channel rack'), accion: () => setVerRack((v) => !v), marcado: verRack },
        { texto: tr('rollo_abrir', 'Piano roll'), accion: () => hElegidaMenu && abrirRollo(hElegidaMenu), deshabilitado: !hElegidaMenu || !claveRollo },
        { texto: tr('ritmo_mixer', 'Mixer'), accion: () => fuenteMezclador && abrirMezclador(fuenteMezclador), deshabilitado: !fuenteMezclador || !puedeTocar },
        { texto: tr('ritmo_video', 'Video'), accion: alternarVideo, marcado: verVideo, deshabilitado: !adentro },
      ],
    },
    {
      nombre: tr('ritmo_m_opciones', 'Opciones'),
      items: [
        { texto: tr('ritmo_m_swing', 'Swing y volúmenes del golpe…'), accion: () => setPanel('opciones') },
        { texto: tr('ritmo_m_azar', 'Azar: tempo, filas y patrones…'), accion: () => setPanel('azar') },
      ],
    },
    {
      nombre: tr('ritmo_m_herramientas', 'Herramientas'),
      items: [
        { texto: tr('ritmo_tap', 'Tap: marcar el tempo con varios toques'), accion: () => tap(), deshabilitado: !puedeTocar },
        { texto: tr('ritmo_m_grabar', 'Grabar'), accion: alternarGrabar, marcado: grabando, deshabilitado: !puedeTocar || filas.length === 0 },
      ],
    },
    {
      nombre: tr('ritmo_m_ayuda', 'Ayuda'),
      items: [{ texto: tr('ritmo_m_atajos', 'Atajos de teclado'), accion: () => setPanel('ayuda') }],
    },
  ];
  // LOS MENÚS DE LOGIC (PizarritOS 8, con la vista Arrange): lo mismo ordenado como en
  // Logic Audio: Archivo, Edición, Audio (las filas), Opciones (con tap y grabar) y Ventanas
  // (Arrange, Matrix, Hyper Editor, Mixer, Browser), y la Ayuda.
  // Las tres vistas, en el menú de ver de todos los temas; la elegida queda en la caja.
  const itemsVista = [
    { texto: tr('ritmo_vista_pasos', 'Vista de pasos'), accion: () => guardarCaja({ vista: 'pasos' }), marcado: vista === 'pasos', deshabilitado: !puedeTocar },
    { texto: tr('ritmo_vista_tracker', 'Vista de tracker'), accion: () => guardarCaja({ vista: 'tracker' }), marcado: vista === 'tracker', deshabilitado: !puedeTocar },
    { texto: tr('ritmo_vista_pistas', 'Vista de pistas'), accion: () => guardarCaja({ vista: 'pistas' }), marcado: vista === 'pistas', deshabilitado: !puedeTocar },
  ];
  menus[3] = { ...menus[3], items: [...menus[3].items, { separador: true }, ...itemsVista] };
  const menusVistos: Menu[] = conTracker
    ? [
        menus[0],
        { nombre: tr('ritmo_m_edicion', 'Edición'), items: plAbierta ? menus[1].items : [...menus[1].items, { separador: true }, ...itemsEditarSonido] },
        { nombre: menus[4].nombre, items: [...menus[4].items, { separador: true }, ...menus[5].items] },
        {
          nombre: tr('ritmo_m_ventanas', 'Ventanas'),
          items: [
            { texto: 'Tracker', accion: () => setVerRack((v) => !v), marcado: verRack },
            { texto: tr('ritmo_playlist', 'Playlist'), accion: alternarPlaylist, marcado: verPlaylist },
            { texto: tr('ritmo_mixer', 'Mixer'), accion: () => fuenteMezclador && abrirMezclador(fuenteMezclador), deshabilitado: !fuenteMezclador || !puedeTocar },
        { texto: tr('ritmo_video', 'Video'), accion: alternarVideo, marcado: verVideo, deshabilitado: !adentro },
            ...(itemNavegador.length ? [{ separador: true }, ...itemNavegador] : []),
            { separador: true },
            ...itemsVista,
          ],
        },
        menus[6],
      ]
    : conArrange
    ? [
        menus[0],
        { nombre: tr('ritmo_m_edicion', 'Edición'), items: menus[1].items },
        { nombre: tr('ritmo_m_audio', 'Audio'), items: menus[2].items },
        { nombre: menus[4].nombre, items: [...menus[4].items, { separador: true }, ...menus[5].items] },
        {
          nombre: tr('ritmo_m_ventanas', 'Ventanas'),
          items: [
            { texto: 'Arrange', accion: alternarPlaylist, marcado: verPlaylist },
            { texto: 'Matrix', accion: () => hElegidaMenu && abrirRollo(hElegidaMenu), deshabilitado: !hElegidaMenu || !claveRollo },
            { texto: 'Hyper Editor', accion: () => setVerRack((v) => !v), marcado: verRack },
            { texto: tr('ritmo_mixer', 'Mixer'), accion: () => fuenteMezclador && abrirMezclador(fuenteMezclador), deshabilitado: !fuenteMezclador || !puedeTocar },
        { texto: tr('ritmo_video', 'Video'), accion: alternarVideo, marcado: verVideo, deshabilitado: !adentro },
            ...(itemNavegador.length ? [{ separador: true }, ...itemNavegador] : []),
            { separador: true },
            ...itemsVista,
          ],
        },
        menus[6],
      ]
    : menus;
  const tap = () => {
    const t = performance.now();
    if (taps.current.length > 0 && t - taps.current[taps.current.length - 1] > 2000) taps.current = [];
    taps.current.push(t);
    if (taps.current.length > 8) taps.current.shift();
    if (taps.current.length >= 2) {
      const primero = taps.current[0];
      const intervalo = (t - primero) / (taps.current.length - 1);
      const v = Math.min(300, Math.max(20, Math.round(60000 / intervalo)));
      guardarLuego({ bpm: v });
    }
  };

  const tocarCelda = (h: IdeaData, paso: number) => {
    ultimoPaso.current = paso;
    if (!puedeTocar && !esMia(h)) return;
    const { largo, patron } = configFila(h, cfg.pasos, cfg.patron);
    if (paso >= largo) return;
    const actual = golpeEn(patron, paso);
    guardarFila(h, { patron: conGolpe(patron, paso, SIGUIENTE[actual], largo) });
    tocarPaso(paso);
  };
  return { dialogoAbierto, alternarPlaylist, accionesPlaylist, guardarColumnaTracker, nombreParaTracker, menusVistos, tap, tocarCelda };
}
