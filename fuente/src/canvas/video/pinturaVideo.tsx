import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { tr } from '../../traducir';
import { pintarTrazos } from '../dibujo/dibujoTrazos';
import type { Trazo } from './montajeVideo';

// PINTAR SOBRE EL VIDEO (2026-09-28; JP: «si yo quiero pintar todo el video»; 1 cuadro a cuadro en
// su momento, 2 que se pueda definir cuántos por segundo, 4 sobre el visor grande, 5 un cuadro
// sin dibujo queda vacío). Mientras se pinta, el visor muestra el video en el cabezal y encima un
// lienzo transparente con el cuadro que toca (y el anterior tenue, de papel cebolla); ← → pasan de
// cuadro. El estado vive en el editor (`EditorVideo`); aquí están el lienzo y la barra.

// EL LÁPIZ EN EL VISOR (2026-09-28; JP: «el dibujo quedó en otra ventana; ahora que tenemos
// herramientas puede ser en la misma, lo mismo con texto, cuánto dura»): todo se dibuja aquí, en el
// visor, de tres maneras:
//   · 'dibujo': uno solo, que dura `dura` segundos (y puede irse dibujando en `trazar` segundos);
//   · 'animacion': varios cuadros que se repiten a `fps` mientras dura el clip;
//   · 'sobre': cuadro a cuadro sobre el video, cada uno en su momento (lo de antes).
export type ModoPintura = 'dibujo' | 'animacion' | 'sobre';
export interface Pintura {
  id: string | null; // el clip que se está repintando (null = uno nuevo)
  en: number; // dónde empieza en la línea
  modo: ModoPintura;
  dura: number; // cuánto dura el clip (dibujo y animación)
  trazar: number; // segundos en que se va dibujando (0 = aparece entero; solo el dibujo)
  k: number; // el cuadro que se dibuja (dibujo y animación; en 'sobre' manda el cabezal)
  viendo: boolean; // la animación andando en el visor
  fps: number; // dibujos por segundo
  a: number; // forma del cuadro (ancho / alto)
  cuadros: Trazo[][];
  color: string;
  grosor: number; // px en el visor
  goma: boolean; // lo que se pinta borra (2026-09-28)
  cebolla: boolean;
  guardando: boolean;
}

// El lienzo encima del visor (del mismo tamaño que la escena).
export function LienzoPintura({
  cuadro,
  anterior,
  color,
  grosor,
  goma,
  activo,
  alTrazo,
}: {
  cuadro: Trazo[];
  anterior: Trazo[] | null;
  color: string;
  grosor: number;
  goma: boolean;
  activo: boolean;
  alTrazo: (t: Trazo) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const actual = useRef<Trazo | null>(null);
  const [pulso, setPulso] = useState(0);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return undefined;
    const ro = new ResizeObserver(() => setTam({ w: cv.clientWidth, h: cv.clientHeight }));
    ro.observe(cv);
    setTam({ w: cv.clientWidth, h: cv.clientHeight });
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !tam.w || !tam.h) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(tam.w * dpr);
    cv.height = Math.round(tam.h * dpr);
    const g = cv.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, tam.w, tam.h);
    if (anterior && anterior.length) {
      g.globalAlpha = 0.3;
      pintarTrazos(g, anterior, tam.w, tam.h);
      g.globalAlpha = 1;
    }
    pintarTrazos(g, actual.current ? [...cuadro, actual.current] : cuadro, tam.w, tam.h);
  }, [cuadro, anterior, tam, pulso]);

  const punto = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 1e4) / 1e4, Math.round(((e.clientY - r.top) / r.height) * 1e4) / 1e4];
  };
  const terminar = () => {
    const t = actual.current;
    actual.current = null;
    if (t) alTrazo(t);
  };
  return (
    <canvas
      ref={ref}
      className="ev_pintura"
      style={{ cursor: activo ? (goma ? 'cell' : 'crosshair') : 'not-allowed' }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (!activo) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        actual.current = { c: color, g: Math.round((grosor / Math.max(1, tam.h)) * 1e4) / 1e4, p: punto(e), ...(goma ? { b: 1 as const } : {}) };
        setPulso((n) => n + 1);
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        const t = actual.current;
        if (!t) return;
        const [x, y] = punto(e);
        const n = t.p.length;
        if (Math.hypot((x - t.p[n - 2]) * tam.w, (y - t.p[n - 1]) * tam.h) < 1.5) return;
        t.p.push(x, y);
        setPulso((q) => q + 1);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        terminar();
      }}
      onPointerCancel={terminar}
    />
  );
}

// LOS FOTOGRAMAS: una tira con cada cuadro en chico (el que se dibuja, marcado). En la animación
// están todos; sobre el video, los de alrededor del cabezal.
function Fotograma({ trazos, a, activo, n, alElegir }: { trazos: Trazo[]; a: number; activo: boolean; n: number; alElegir: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const H = 30;
  const W = Math.max(20, Math.round(H * a));
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#141518';
    g.fillRect(0, 0, W, H);
    pintarTrazos(g, trazos, W, H);
  }, [trazos, W]);
  return (
    <button type="button" className={`ev_fotograma${activo ? ' puesto' : ''}${trazos.length ? '' : ' vacio'}`} title={String(n + 1)} onClick={alElegir}>
      <canvas ref={ref} style={{ width: W, height: H }} />
      <span>{n + 1}</span>
    </button>
  );
}

// La barra del lápiz (debajo del visor).
export function BarraPintura({
  pintura,
  k,
  cambiar,
  cambiarFps,
  cambiarModo,
  ir,
  deshacer,
  borrarCuadro,
  copiarAnterior,
  cuadroNuevo,
  quitarCuadro,
  guardar,
  cancelar,
}: {
  pintura: Pintura;
  k: number;
  cambiar: (p: Partial<Pintura>) => void;
  cambiarFps: (fps: number) => void;
  cambiarModo: (m: ModoPintura) => void;
  ir: (k: number) => void;
  deshacer: () => void;
  borrarCuadro: () => void;
  copiarAnterior: () => void;
  cuadroNuevo: () => void;
  quitarCuadro: () => void;
  guardar: () => void;
  cancelar: () => void;
}) {
  const pintados = pintura.cuadros.filter((c) => c && c.length).length;
  const actual = k >= 0 ? pintura.cuadros[k] || [] : [];
  const conCuadros = pintura.modo !== 'dibujo';
  const ocupado = pintura.guardando || pintura.viendo;
  const ventana = pintura.modo === 'animacion' ? [0, pintura.cuadros.length] : [Math.max(0, k - 6), Math.max(k + 9, 15)];
  const num = (v: string, def: number) => {
    const n = Number(String(v).replace(',', '.'));
    return isFinite(n) && n > 0 ? n : def;
  };
  return (
    <div className="ev_pintar_barra">
      <b>✎</b>
      <select value={pintura.modo} disabled={ocupado} title={tr('ev_lapiz_modo', 'Qué se dibuja')} onChange={(e) => cambiarModo(e.target.value as ModoPintura)}>
        <option value="dibujo">{tr('ev_lapiz_dibujo', 'Un dibujo')}</option>
        <option value="animacion">{tr('ev_lapiz_animacion', 'Animación (se repite)')}</option>
        <option value="sobre">{tr('ev_lapiz_sobre', 'Cuadro a cuadro sobre el video')}</option>
      </select>
      <input type="color" value={pintura.color} title={tr('ev_color', 'Color')} onChange={(e) => cambiar({ color: e.target.value })} />
      <input type="range" min={1} max={40} value={pintura.grosor} title={tr('ev_dibujo_grosor', 'Grosor')} style={{ width: 80 }} onChange={(e) => cambiar({ grosor: Number(e.target.value) })} />
      <button type="button" className={`ev_btn${pintura.goma ? ' activo' : ''}`} title={tr('ev_goma_ayuda', 'Borrar con el dedo o el mouse lo pintado (el grosor es el de la goma)')} onClick={() => cambiar({ goma: !pintura.goma })}>
        <i className="bi bi-eraser" aria-hidden="true"></i> {tr('ev_goma', 'Goma')}
      </button>
      <button type="button" className="ev_btn" disabled={!actual.length || ocupado} onClick={deshacer}>
        {tr('ev_dibujo_deshacer', 'Deshacer el trazo')}
      </button>
      <button type="button" className="ev_btn" disabled={!actual.length || ocupado} onClick={borrarCuadro}>
        {conCuadros ? tr('ev_pintar_borrar', 'Vaciar este cuadro') : tr('ev_dibujo_borrar', 'Borrar todo')}
      </button>
      {pintura.modo !== 'sobre' && (
        <label title={tr('ev_lapiz_dura_ayuda', 'Cuánto dura en la línea de tiempo (después se puede estirar el clip)')}>
          {tr('ev_dura', 'Dura')}
          <input type="number" min={0.2} step={0.5} value={pintura.dura} disabled={pintura.guardando} style={{ width: 52 }} onChange={(e) => cambiar({ dura: num(e.target.value, pintura.dura) })} /> s
        </label>
      )}
      {pintura.modo === 'dibujo' && (
        <label title={tr('ev_trazar_ayuda_pintura', 'Que el dibujo aparezca trazo a trazo, en el orden en que se hizo')}>
          <input type="checkbox" checked={pintura.trazar > 0} disabled={pintura.guardando} onChange={(e) => cambiar({ trazar: e.target.checked ? 2 : 0 })} /> {tr('ev_trazar_pintura', 'Que se vaya dibujando en')}
          {pintura.trazar > 0 && <input type="number" min={0.2} step={0.5} value={pintura.trazar} style={{ width: 46 }} onChange={(e) => cambiar({ trazar: num(e.target.value, 2) })} />}
          {pintura.trazar > 0 && ' s'}
        </label>
      )}
      {conCuadros && (
        <>
          <select
            value={pintura.fps}
            disabled={pintura.guardando}
            title={tr('ev_pintar_fps_ayuda', 'Dibujos por segundo. Al cambiarlo, cada dibujo queda en el mismo momento del video.')}
            onChange={(e) => cambiarFps(Number(e.target.value))}
          >
            {[...new Set([1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 25, 30, 60, pintura.fps])]
              .sort((x, y) => x - y)
              .map((f) => (
                <option key={f} value={f}>
                  {tr('ev_pintar_fps_n', '{fps} por segundo').replace('{fps}', String(f))}
                </option>
              ))}
          </select>
          <label title={tr('ev_pintar_cebolla_ayuda', 'Ver tenue el cuadro anterior')}>
            <input type="checkbox" checked={pintura.cebolla} onChange={(e) => cambiar({ cebolla: e.target.checked })} /> {tr('ev_pintar_cebolla', 'Anterior')}
          </label>
          {pintura.modo === 'animacion' && (
            <button type="button" className={`ev_btn${pintura.viendo ? ' activo' : ''}`} disabled={pintura.guardando || pintura.cuadros.length < 2} onClick={() => cambiar({ viendo: !pintura.viendo })}>
              {pintura.viendo ? '⏸' : '▶'} {tr('ev_lapiz_ver', 'Ver')}
            </button>
          )}
          <span className="ev_nota" style={{ margin: 0 }}>
            {pintura.modo === 'sobre' ? tr('ev_pintar_cuenta2', '{n} pintados ·').replace('{n}', String(pintados)) : ''}
          </span>
        </>
      )}
      <span className="ev_espacio" />
      <button type="button" className="ev_btn" disabled={pintura.guardando} onClick={guardar}>
        {pintura.guardando ? '…' : tr('ev_pintar_guardar', 'Terminar y guardar')}
      </button>
      <button type="button" className="ev_btn" disabled={pintura.guardando} onClick={cancelar}>
        {tr('cancelar', 'Cancelar')}
      </button>
      {conCuadros && (
        <div className="ev_fotogramas">
          <button type="button" className="ev_btn" title="←" disabled={k <= 0 || ocupado} onClick={() => ir(k - 1)}>
            ◀
          </button>
          {Array.from({ length: Math.max(0, ventana[1] - ventana[0]) }, (_x, j) => ventana[0] + j).map((n) => (
            <Fotograma key={n} n={n} a={pintura.a} trazos={pintura.cuadros[n] || []} activo={n === k} alElegir={() => !ocupado && ir(n)} />
          ))}
          <button type="button" className="ev_btn" title="→" disabled={ocupado || (pintura.modo === 'animacion' && k >= pintura.cuadros.length - 1)} onClick={() => ir(k + 1)}>
            ▶
          </button>
          {pintura.modo === 'animacion' && (
            <>
              <button type="button" className="ev_btn" disabled={ocupado} title={tr('ev_cuadro_nuevo', 'Cuadro nuevo')} onClick={cuadroNuevo}>
                + {tr('ev_cuadro_nuevo', 'Cuadro nuevo')}
              </button>
              <button type="button" className="ev_btn" disabled={ocupado || pintura.cuadros.length < 2} onClick={quitarCuadro}>
                − {tr('ev_cuadro_quitar', 'Quitar este cuadro')}
              </button>
            </>
          )}
          <button type="button" className="ev_btn" disabled={ocupado || k <= 0 || !(pintura.cuadros[k - 1] || []).length} onClick={copiarAnterior}>
            {tr('ev_pintar_copiar', 'Copiar el anterior')}
          </button>
        </div>
      )}
    </div>
  );
}
