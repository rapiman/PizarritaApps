import { useEffect, useState } from 'react';
import type { DragEvent } from 'react';
import { tr } from '../../traducir';
import { pedirApi, huboError } from '../comun/pedirApi';
import type { FuenteVideo } from './editorVideoComun';

// EL BROWSER DE PIZARRITA EDIT PRO (2026-09-28; JP: «que los archivos pegados queden en el
// browser, copiar eso de la caja de ritmos»; «los del montaje, y otra que busque en todas»). A la
// izquierda del editor, como el de PL Studios: lo pegado a este video (lo que antes flotaba en la
// hoja) y, en la otra pestaña, videos, audios e imágenes de todas las pizarritas que se pueden
// ver (`consulta_buscar_media`). Doble clic lo pone en el cabezal; arrastrarlo a la línea, donde
// se suelta.

export const TIPO_ARRASTRE = 'application/x-pz-fuente-video';

type Fila = { idea: number; tipo: string; texto: string; duracion: number | string; nombre: string; nombre_bolsa: string };

const ICONO: Record<string, string> = { video: '▶', audio: '♪', imagen: '▣', texto: 'T' };

function dura(s: number): string {
  if (!(s > 0)) return '';
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

// VARIOS A LA VEZ (2026-09-28; JP: «al importarlos de varios que queden juntitos»): con Ctrl (o ⌘)
// o Shift se eligen varios; doble clic, arrastrarlos o «Agregar juntos» los pone uno detrás del
// otro desde el cabezal (o desde donde se sueltan), sin pisarse.
const llaveDe = (fu: FuenteVideo) => `${fu.tipo}|${fu.f}|${fu.nombre}`;

function Item({
  fu,
  detalle,
  puede,
  elegido,
  alElegir,
  alAgregar,
  losElegidos,
}: {
  fu: FuenteVideo;
  detalle?: string;
  puede: boolean;
  elegido: boolean;
  alElegir: (e: MouseEvent) => void;
  alAgregar: (fus: FuenteVideo[]) => void;
  losElegidos: () => FuenteVideo[];
}) {
  return (
    <div
      className={`ev_browser_item${elegido ? ' elegido' : ''}`}
      draggable={puede}
      title={puede ? tr('ev_browser_ayuda2', 'Clic: elegir (Ctrl o Shift: varios). Doble clic: al cabezal. Arrastrar: a la línea.') : fu.nombre}
      onClick={(e) => alElegir(e.nativeEvent)}
      onDoubleClick={() => puede && alAgregar(elegido ? losElegidos() : [fu])}
      onDragStart={(e: DragEvent) => {
        const van = elegido ? losElegidos() : [fu];
        e.dataTransfer.setData(TIPO_ARRASTRE, JSON.stringify(van.length > 1 ? van : fu));
        e.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <span className="ev_browser_icono">{fu.modelo ? '◆' : fu.animacion ? '▶' : ICONO[fu.tipo] || '·'}</span>
      <span className="ev_browser_nombre">
        {fu.nombre}
        {detalle ? <small> · {detalle}</small> : null}
      </span>
      <span className="ev_browser_dura">{dura(fu.dura)}</span>
    </div>
  );
}

export function BrowserVideo({
  fuentes,
  puede,
  ancho,
  alAgregar,
  soloAudio = false,
}: {
  fuentes: FuenteVideo[];
  puede: boolean;
  ancho?: number;
  alAgregar: (fus: FuenteVideo[]) => void;
  // El multipista de un audio (2026-09-30): «Este audio» y, en «Todas», solo audios.
  soloAudio?: boolean;
}) {
  const [pestana, setPestana] = useState<'aqui' | 'todas'>('aqui');
  // EL FILTRO (2026-09-30, JP: «browser puede filtrar lo que es audio y video o lo que se pueda poner»).
  const [filtro, setFiltro] = useState<'todo' | FuenteVideo['tipo']>('todo');
  const [elegidos, setElegidos] = useState<FuenteVideo[]>([]);
  const [ultimo, setUltimo] = useState(-1);
  const [texto, setTexto] = useState('');
  const [filas, setFilas] = useState<Fila[] | null>(null);
  useEffect(() => {
    if (pestana !== 'todas') return undefined;
    const id = window.setTimeout(() => {
      pedirApi<Fila>('consulta_buscar_media', { texto: texto.trim() })
        .then((r) => setFilas(!huboError(r) && Array.isArray(r.rows) ? (r.rows as Fila[]) : []))
        .catch(() => setFilas([]));
    }, 250);
    return () => window.clearTimeout(id);
  }, [pestana, texto]);
  const deFila = (f: Fila): FuenteVideo => ({
    f: f.texto,
    nombre: f.nombre,
    tipo: f.tipo === 'audio' ? 'audio' : f.tipo === 'imagen' ? 'imagen' : 'video',
    dura: Number(f.duracion) || 0,
    idea: Number(f.idea) || undefined,
  });
  // Solo lo que se puede poner (en el multipista, solo audios) y lo que pide el filtro.
  const sirve = (fu: FuenteVideo) => (!soloAudio || fu.tipo === 'audio') && (filtro === 'todo' || fu.tipo === filtro);
  const filasQueSirven = (filas || []).filter((f) => sirve(deFila(f)));
  const lista: FuenteVideo[] = pestana === 'aqui' ? fuentes.filter(sirve) : filasQueSirven.map(deFila);
  const tiposHay = [...new Set((pestana === 'aqui' ? fuentes : (filas || []).map(deFila)).map((fu) => fu.tipo))];
  const NOMBRE_TIPO: Record<FuenteVideo['tipo'], [string, string]> = {
    audio: ['ev_f_audio', 'Audio'],
    video: ['ev_f_video', 'Video'],
    imagen: ['ev_f_imagen', 'Imagen'],
    texto: ['ev_f_texto', 'Texto'],
  };
  const esElegido = (fu: FuenteVideo) => elegidos.some((x) => llaveDe(x) === llaveDe(fu));
  const elegir = (fu: FuenteVideo, i: number, e: MouseEvent) => {
    if (e.shiftKey && ultimo >= 0) {
      const [a, b] = ultimo < i ? [ultimo, i] : [i, ultimo];
      setElegidos(lista.slice(a, b + 1));
    } else if (e.ctrlKey || e.metaKey) setElegidos(esElegido(fu) ? elegidos.filter((x) => llaveDe(x) !== llaveDe(fu)) : [...elegidos, fu]);
    else setElegidos([fu]);
    setUltimo(i);
  };
  // En el orden de la lista (no en el orden en que se eligieron).
  const losElegidos = () => lista.filter((fu) => esElegido(fu));
  const item = (fu: FuenteVideo, i: number, detalle?: string) => (
    <Item
      key={`${llaveDe(fu)}|${i}`}
      fu={fu}
      detalle={detalle}
      puede={puede}
      elegido={esElegido(fu)}
      alElegir={(e) => elegir(fu, i, e)}
      alAgregar={alAgregar}
      losElegidos={losElegidos}
    />
  );
  return (
    <div className="ev_browser" style={ancho ? { width: ancho } : undefined}>
      <div className="ev_browser_pestanas">
        <button type="button" className={`ev_btn${pestana === 'aqui' ? ' activo' : ''}`} onClick={() => setPestana('aqui')}>
          {soloAudio ? tr('ev_browser_aqui_audio', 'Este audio') : tr('ev_browser_aqui', 'Este video')}
        </button>
        <button type="button" className={`ev_btn${pestana === 'todas' ? ' activo' : ''}`} onClick={() => setPestana('todas')}>
          {tr('ev_browser_todas', 'Todas')}
        </button>
      </div>
      {!soloAudio && tiposHay.length > 1 && (
        <div className="ev_browser_filtro" role="radiogroup" aria-label={tr('ev_filtro', 'Mostrar')}>
          {(['todo', ...(['audio', 'video', 'imagen', 'texto'] as const).filter((t) => tiposHay.includes(t))] as ('todo' | FuenteVideo['tipo'])[]).map((t) => (
            <button key={t} type="button" className={`ev_btn${filtro === t ? ' activo' : ''}`} aria-pressed={filtro === t} onClick={() => setFiltro(t)}>
              {t === 'todo' ? tr('ev_f_todo', 'Todo') : tr(NOMBRE_TIPO[t][0], NOMBRE_TIPO[t][1])}
            </button>
          ))}
        </div>
      )}
      {pestana === 'aqui' ? (
        <div className="ev_browser_lista">
          {lista.length ? (
            lista.map((fu, i) => item(fu, i))
          ) : (
            <div className="ev_nota">{tr('ev_browser_vacio', 'Nada pegado todavía: soltar archivos en el editor, o buscar en «Todas».')}</div>
          )}
        </div>
      ) : (
        <>
          <input className="ev_browser_buscar" value={texto} placeholder={tr('ev_browser_buscar', 'Buscar en todas las pizarritas')} onChange={(e) => setTexto(e.target.value)} />
          <div className="ev_browser_lista">
            {filas === null ? (
              <div className="ev_nota">…</div>
            ) : filasQueSirven.length ? (
              filasQueSirven.map((f, i) => item(deFila(f), i, f.nombre_bolsa || undefined))
            ) : (
              <div className="ev_nota">{tr('ev_browser_nada', 'No hay nada con ese nombre.')}</div>
            )}
          </div>
        </>
      )}
      {puede && losElegidos().length > 1 && (
        <button type="button" className="ev_btn ev_browser_juntos" onClick={() => alAgregar(losElegidos())}>
          {tr('ev_browser_juntos', 'Agregar juntos ({n})').replace('{n}', String(losElegidos().length))}
        </button>
      )}
    </div>
  );
}
