import type { ReactNode } from 'react';
import { tr } from '../../traducir';

// LA BARRA DE HERRAMIENTAS DE PIZARRITA EDIT PRO (2026-09-28; JP: «una barra de herramientas,
// puntero, cortador, lo clásico, y botones para ver o no ver cosas»; «más Final Cut»; «solo ícono
// con el tooltip»). Encima de la línea de tiempo: a la izquierda las herramientas (una a la vez, con
// las teclas de Final Cut; mantener apretada la tecla la usa solo mientras dura), a la derecha lo que
// se ve o no se ve. Del mismo gris oscuro de adentro; lo puesto se ve hundido.

export type Herramienta = 'seleccion' | 'recortar' | 'posicion' | 'rango' | 'cuchilla' | 'mano' | 'lupa' | 'lapiz' | 'texto';

export const HERRAMIENTAS: { id: Herramienta; icono: string; tecla: string; nombre: [string, string]; ayuda: [string, string] }[] = [
  { id: 'seleccion', icono: 'bi-cursor-fill', tecla: 'A', nombre: ['ev_h_seleccion', 'Selección'], ayuda: ['ev_h_seleccion_a', 'Elegir y mover. Arrastrar un borde recorta; en la pista principal, lo que sigue se corre.'] },
  { id: 'recortar', icono: 'bi-arrows-expand-vertical', tecla: 'T', nombre: ['ev_h_recortar', 'Recortar'], ayuda: ['ev_h_recortar_a', 'Un borde: recorta y corre lo que sigue. El corte entre dos clips: lo corre (uno se alarga, el otro se acorta). El medio: cambia lo que se ve sin mover el clip; con Alt, mueve el clip entre sus vecinos.'] },
  { id: 'posicion', icono: 'bi-arrows-move', tecla: 'P', nombre: ['ev_h_posicion', 'Posición'], ayuda: ['ev_h_posicion_a', 'Mover sin que nada se corra: deja huecos y tapa lo que haya donde cae.'] },
  { id: 'rango', icono: 'bi-bounding-box', tecla: 'R', nombre: ['ev_h_rango', 'Rango'], ayuda: ['ev_h_rango_a', 'Arrastrar en cualquier pista elige un pedazo de tiempo.'] },
  { id: 'cuchilla', icono: 'bi-scissors', tecla: 'B', nombre: ['ev_h_cuchilla', 'Cuchilla'], ayuda: ['ev_h_cuchilla_a', 'Un clic corta el clip ahí. Con Shift, todas las pistas.'] },
  { id: 'mano', icono: 'bi-hand-index-thumb', tecla: 'H', nombre: ['ev_h_mano', 'Mano'], ayuda: ['ev_h_mano_a', 'Arrastrar corre la línea de tiempo.'] },
  { id: 'lupa', icono: 'bi-zoom-in', tecla: 'Z', nombre: ['ev_h_lupa', 'Lupa'], ayuda: ['ev_h_lupa_a', 'Un clic acerca; con Alt, aleja.'] },
  { id: 'lapiz', icono: 'bi-pencil-fill', tecla: 'D', nombre: ['ev_h_lapiz', 'Lápiz'], ayuda: ['ev_h_lapiz_a', 'Dibujar encima del video, en el visor.'] },
  { id: 'texto', icono: 'bi-fonts', tecla: '⌥T', nombre: ['ev_h_texto', 'Texto'], ayuda: ['ev_h_texto_a', 'Un clic en el visor pone un texto en el cabezal.'] },
];

export interface Vistas {
  browser: boolean;
  visor: boolean;
  lado: boolean;
  miniaturas: boolean;
  onda: boolean;
  iman: boolean;
  skimming: boolean;
}

export const VISTAS: { id: keyof Vistas | 'magnetica'; icono: string; tecla?: string; nombre: [string, string] }[] = [
  { id: 'browser', icono: 'bi-layout-sidebar', nombre: ['ev_v_browser', 'Browser'] },
  { id: 'visor', icono: 'bi-display', nombre: ['ev_v_visor', 'Visor'] },
  { id: 'lado', icono: 'bi-layout-sidebar-inset-reverse', nombre: ['ev_v_lado', 'Panel lateral (propiedades del clip)'] },
  { id: 'miniaturas', icono: 'bi-film', nombre: ['ev_v_miniaturas', 'Miniaturas en los clips de video'] },
  { id: 'onda', icono: 'bi-soundwave', nombre: ['ev_v_onda', 'Forma de onda en los clips'] },
  { id: 'skimming', icono: 'bi-eye', tecla: 'S', nombre: ['ev_v_skimming', 'Skimming: el visor sigue al mouse sobre la línea'] },
  { id: 'iman', icono: 'bi-magnet', tecla: 'N', nombre: ['ev_v_iman', 'Imán: pegarse a los bordes y al cabezal'] },
  { id: 'magnetica', icono: 'bi-link-45deg', nombre: ['ev_v_magnetica', 'Línea magnética: la pista principal sin huecos y lo de arriba enganchado'] },
];

export function BarraHerramientasVideo({
  herramienta,
  elegir,
  vistas,
  cambiarVista,
  magnetica,
  cambiarMagnetica,
  puede,
  acciones = [],
  extra,
  sin = [],
  izquierda,
  vistasExtra,
}: {
  herramienta: Herramienta;
  elegir: (h: Herramienta) => void;
  vistas: Vistas;
  cambiarVista: (v: keyof Vistas) => void;
  magnetica: boolean;
  cambiarMagnetica: () => void;
  puede: boolean;
  // Botones que hacen algo en el momento (no son herramientas), como poner un marcador.
  acciones?: { id: string; icono: string; titulo: string; hacer: () => void; deshabilitado?: boolean; activo?: boolean }[];
  extra?: ReactNode;
  // Lo que no va (el multipista de un audio no tiene lápiz, texto, visor ni miniaturas).
  sin?: string[];
  // Lo que va primero, antes de las herramientas (en el multipista: onda | multipista).
  izquierda?: ReactNode;
  // Más botones de vista, después de los de siempre (en el multipista: el mixer).
  vistasExtra?: ReactNode;
}) {
  const soloMirar: Herramienta[] = ['seleccion', 'rango', 'mano', 'lupa'];
  return (
    <div className="ev_herramientas" role="toolbar" aria-label={tr('ev_herramientas', 'Herramientas')}>
      {izquierda}
      {HERRAMIENTAS.filter((h) => !sin.includes(h.id)).map((h) => (
        <button
          key={h.id}
          type="button"
          className={`ev_btn ev_herr${herramienta === h.id ? ' puesto' : ''}`}
          title={`${tr(h.nombre[0], h.nombre[1])} (${h.tecla})\n${tr(h.ayuda[0], h.ayuda[1])}`}
          aria-pressed={herramienta === h.id}
          disabled={!puede && !soloMirar.includes(h.id)}
          onClick={() => elegir(h.id)}
        >
          <i className={`bi ${h.icono}`} aria-hidden="true"></i>
        </button>
      ))}
      {acciones.length > 0 && <span className="ev_herr_raya" />}
      {acciones.map((a) => (
        <button key={a.id} type="button" className={`ev_btn ev_herr${a.activo ? ' puesto activo' : ''}`} aria-pressed={a.activo} title={a.titulo} disabled={a.deshabilitado} onClick={a.hacer}>
          <i className={`bi ${a.icono}`} aria-hidden="true"></i>
        </button>
      ))}
      {extra}
      <span className="ev_espacio" />
      {VISTAS.filter((v) => !sin.includes(v.id)).map((v) => {
        const activo = v.id === 'magnetica' ? magnetica : vistas[v.id];
        return (
          <button
            key={v.id}
            type="button"
            className={`ev_btn ev_herr${activo ? ' puesto' : ''}`}
            title={tr(v.nombre[0], v.nombre[1]) + (v.tecla ? ` (${v.tecla})` : '')}
            aria-pressed={activo}
            disabled={v.id === 'magnetica' && !puede}
            onClick={() => (v.id === 'magnetica' ? cambiarMagnetica() : cambiarVista(v.id))}
          >
            <i className={`bi ${v.icono}`} aria-hidden="true"></i>
          </button>
        );
      })}
      {vistasExtra}
    </div>
  );
}
