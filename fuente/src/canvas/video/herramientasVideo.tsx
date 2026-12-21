import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, PointerEvent as ReactPointerEvent } from 'react';
import { tr } from '../../traducir';
import { PRESETS, ROTULOS_FRECUENCIA } from '../audio/pizarramp';
import { gananciaCurva, largoClip, limpiarCurva, velDe } from './montajeVideo';
import type { Clip, Dibujo, Encuadre, EqPista, Trazo } from './montajeVideo';
import { pintarMapa, pintarTrazos } from '../dibujo/dibujoTrazos';
import type { Picos } from '../audio/picosOnda';

// LAS HERRAMIENTAS GRANDES DE PIZARRITA EDIT PRO PARA VIDEO (2026-09-28, lo que quedaba de la
// lista aprobada): los diálogos que necesitan más que un par de casillas.
//   · DialogoCurva: la curva de volumen de un clip (puntos que se arrastran sobre la onda).
//   · DialogoEq: el ecualizador de una pista, con las diez bandas y los presets de PizarrAmp.
//   · DialogoEncuadre: qué parte de la imagen se ve (un recuadro que se mueve y se agranda).
//   · DialogoDibujo: dibujar a mano alzada un dibujo transparente que va encima del video.
// Todos usan la ventana de diálogo del editor (`.ev_dialogo`), más grande (`.ev_dialogo_grande`).

function Marco({
  titulo,
  children,
  botones,
  cancelar,
}: {
  titulo: string;
  children: ReactNode;
  botones: { texto: string; accion: () => void; deshabilitado?: boolean }[];
  cancelar: () => void;
}) {
  return (
    <div
      className="ev_dialogo ev_dialogo_grande"
      role="dialog"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') cancelar();
      }}
    >
      <div className="ev_dialogo_titulo">{titulo}</div>
      <div className="ev_dialogo_cuerpo">{children}</div>
      <div className="ev_dialogo_botones">
        {botones.map((b) => (
          <button key={b.texto} type="button" className="ev_btn" disabled={b.deshabilitado} onClick={b.accion}>
            {b.texto}
          </button>
        ))}
        <button type="button" className="ev_btn" onClick={cancelar}>
          {tr('cancelar', 'Cancelar')}
        </button>
      </div>
    </div>
  );
}

// Un lienzo con su tamaño de pantalla y la densidad de píxeles del aparato.
function prepararLienzo(cv: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const g = cv.getContext('2d');
  g?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

// ---------------------------------------------------------------------------------------------
// LA CURVA DE VOLUMEN
// ---------------------------------------------------------------------------------------------

const CURVA_W = 520;
const CURVA_H = 180;
const CURVA_M = 8; // margen de arriba y de abajo

export function DialogoCurva({
  clip,
  picos,
  alAceptar,
  alCancelar,
}: {
  clip: Clip;
  picos?: Picos;
  alAceptar: (k: [number, number][] | null) => void;
  alCancelar: () => void;
}) {
  const L = Math.max(0.01, largoClip(clip));
  const v = velDe(clip);
  // Segundo del clip (0..L) ↔ segundo del archivo.
  const aArchivo = (x: number) => (clip.r ? clip.b - x * v : clip.a + x * v);
  const aClip = (tf: number) => (clip.r ? (clip.b - tf) / v : (tf - clip.a) / v);
  const [puntos, setPuntos] = useState<[number, number][]>(() => (clip.curva ? clip.curva.map((q) => [q[0], q[1]] as [number, number]) : []));
  const [tomado, setTomado] = useState<number | null>(null);
  const [encima, setEncima] = useState<number | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);

  const xDe = (tf: number) => (aClip(tf) / L) * CURVA_W;
  const yDe = (g: number) => CURVA_M + (1 - g / 2) * (CURVA_H - 2 * CURVA_M);
  const gDe = (y: number) => {
    const g = Math.max(0, Math.min(2, (1 - (y - CURVA_M) / (CURVA_H - 2 * CURVA_M)) * 2));
    return Math.abs(g - 1) < 0.04 ? 1 : Math.round(g * 1000) / 1000;
  };
  const ordenados = () => puntos.slice().sort((x, y) => x[0] - y[0]);
  const conCurva = (k: [number, number][]): Clip => ({ ...clip, curva: k.slice().sort((x, y) => x[0] - y[0]) });

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = prepararLienzo(cv, CURVA_W, CURVA_H);
    if (!g) return;
    g.fillStyle = '#16171a';
    g.fillRect(0, 0, CURVA_W, CURVA_H);
    // La onda, como va a sonar con la curva.
    const actual = conCurva(puntos);
    if (picos && picos.p.length > 1) {
      g.fillStyle = 'rgba(120,200,150,.55)';
      const medio = yDe(1);
      for (let x = 0; x < CURVA_W; x += 1) {
        const t1 = aArchivo((x / CURVA_W) * L);
        const t2 = aArchivo(((x + 1) / CURVA_W) * L);
        let i0 = Math.floor(Math.min(t1, t2) * picos.hz);
        let i1 = Math.max(i0 + 1, Math.ceil(Math.max(t1, t2) * picos.hz));
        i0 = Math.max(0, i0);
        i1 = Math.min(picos.p.length / 2, i1);
        let m = 0;
        for (let i = i0; i < i1; i += 1) m = Math.max(m, Math.abs(picos.p[i * 2]), Math.abs(picos.p[i * 2 + 1]));
        const k = gananciaCurva(actual, (t1 + t2) / 2);
        const alto = Math.min(1, (m / 128) * k) * (medio - CURVA_M);
        g.fillRect(x, medio - alto, 1, alto * 2);
      }
    }
    // Las rayas del 100 % y del 200 %.
    g.strokeStyle = 'rgba(255,255,255,.25)';
    g.setLineDash([4, 4]);
    for (const q of [1, 2]) {
      g.beginPath();
      g.moveTo(0, Math.round(yDe(q)) + 0.5);
      g.lineTo(CURVA_W, Math.round(yDe(q)) + 0.5);
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.font = '10px system-ui, sans-serif';
    g.fillText('200 %', 4, yDe(2) + 11);
    g.fillText('100 %', 4, yDe(1) - 3);
    g.fillText('0', 4, yDe(0) - 3);
    // La curva.
    g.strokeStyle = '#f2c14e';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= CURVA_W; x += 2) {
      const y = yDe(gananciaCurva(actual, aArchivo((x / CURVA_W) * L)));
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.lineWidth = 1;
    puntos.forEach((q, i) => {
      const x = xDe(q[0]);
      if (x < -4 || x > CURVA_W + 4) return;
      g.fillStyle = i === tomado || i === encima ? '#fff' : '#f2c14e';
      g.fillRect(x - 4, yDe(q[1]) - 4, 8, 8);
    });
    const i = tomado ?? encima;
    if (i !== null && puntos[i]) {
      const q = puntos[i];
      g.fillStyle = '#fff';
      g.fillText(`${Math.round(q[1] * 100)} % · ${aClip(q[0]).toFixed(2)} s`, Math.min(CURVA_W - 90, Math.max(4, xDe(q[0]) + 8)), Math.max(12, yDe(q[1]) - 8));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puntos, tomado, encima, picos]);

  const posicion = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * CURVA_W, y: ((e.clientY - r.top) / r.height) * CURVA_H };
  };
  const cercano = (x: number, y: number): number | null => {
    let mejor: number | null = null;
    let dist = 9;
    puntos.forEach((q, i) => {
      const d = Math.hypot(xDe(q[0]) - x, yDe(q[1]) - y);
      if (d < dist) {
        dist = d;
        mejor = i;
      }
    });
    return mejor;
  };
  const mover = (i: number, x: number, y: number) => {
    const xc = Math.max(0, Math.min(CURVA_W, x));
    const tf = Math.round(aArchivo((xc / CURVA_W) * L) * 1000) / 1000;
    setPuntos((ps) => ps.map((q, j) => (j === i ? [tf, gDe(y)] : q)));
  };
  // Borrar un punto: doble clic o clic derecho sobre él.
  const borrar = (x: number, y: number) => {
    const i = cercano(x, y);
    if (i === null) return;
    setPuntos((ps) => ps.filter((_q, j) => j !== i));
    setTomado(null);
    setEncima(null);
  };

  return (
    <Marco
      titulo={tr('ev_curva_t', 'Curva de volumen')}
      cancelar={alCancelar}
      botones={[
        { texto: tr('aceptar', 'Aceptar'), accion: () => alAceptar(limpiarCurva(ordenados())) },
        { texto: tr('ev_curva_plana', 'Dejarla plana'), accion: () => setPuntos([]) },
      ]}
    >
      <canvas
        ref={ref}
        className="ev_lienzo_dialogo"
        style={{ width: CURVA_W, height: CURVA_H, touchAction: 'none', cursor: encima !== null ? 'move' : 'crosshair' }}
        onPointerDown={(e) => {
          if (e.button === 2) return;
          const { x, y } = posicion(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          const i = cercano(x, y);
          if (i !== null) {
            setTomado(i);
            return;
          }
          const tf = Math.round(aArchivo((Math.max(0, Math.min(CURVA_W, x)) / CURVA_W) * L) * 1000) / 1000;
          setPuntos((ps) => [...ps, [tf, gDe(y)]]);
          setTomado(puntos.length);
        }}
        onPointerMove={(e) => {
          const { x, y } = posicion(e);
          if (tomado !== null) mover(tomado, x, y);
          else setEncima(cercano(x, y));
        }}
        onPointerUp={() => setTomado(null)}
        onPointerCancel={() => setTomado(null)}
        onDoubleClick={(e) => {
          const { x, y } = posicion(e as unknown as ReactPointerEvent<HTMLCanvasElement>);
          borrar(x, y);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          const { x, y } = posicion(e as unknown as ReactPointerEvent<HTMLCanvasElement>);
          borrar(x, y);
        }}
      />
      <div className="ev_nota">
        {tr(
          'ev_curva_ayuda',
          'Un clic agrega un punto; los puntos se arrastran; doble clic (o clic derecho) sobre uno lo borra. Entre dos puntos el volumen cambia de a poco.',
        )}
      </div>
    </Marco>
  );
}

// ---------------------------------------------------------------------------------------------
// EL ECUALIZADOR DE LA PISTA
// ---------------------------------------------------------------------------------------------

const deslizadorVertical: CSSProperties = {
  writingMode: 'vertical-lr',
  direction: 'rtl',
  WebkitAppearance: 'slider-vertical',
  width: 22,
  height: 110,
} as CSSProperties;

export function DialogoEq({ eq, alAceptar, alCancelar }: { eq?: EqPista; alAceptar: (eq: EqPista | null) => void; alCancelar: () => void }) {
  const [pre, setPre] = useState(eq?.preamp ?? 0);
  const [bandas, setBandas] = useState<number[]>(eq?.bandas?.slice(0, 10) ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const plano = Math.abs(pre) < 0.05 && bandas.every((b) => Math.abs(b) < 0.05);
  const columna = (rotulo: string, valor: number, cambiar: (v: number) => void) => (
    <div key={rotulo} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
      <span className="ev_nota" style={{ margin: 0 }}>
        {valor > 0 ? '+' : ''}
        {valor.toFixed(1)}
      </span>
      <input type="range" min={-12} max={12} step={0.1} value={valor} style={deslizadorVertical} onChange={(e) => cambiar(Number(e.target.value))} onDoubleClick={() => cambiar(0)} />
      <span style={{ fontSize: 10 }}>{rotulo}</span>
    </div>
  );
  return (
    <Marco
      titulo={tr('ev_eq_t', 'Ecualizador de la pista')}
      cancelar={alCancelar}
      botones={[
        { texto: tr('aceptar', 'Aceptar'), accion: () => alAceptar(plano ? null : { preamp: Math.round(pre * 10) / 10, bandas: bandas.map((b) => Math.round(b * 10) / 10) }) },
        { texto: tr('ev_eq_quitar', 'Sin ecualizador'), accion: () => alAceptar(null) },
      ]}
    >
      <label>
        <span>{tr('ev_eq_preset', 'Preset')}</span>
        <select
          value=""
          style={{ width: 170 }}
          onChange={(e) => {
            const p = PRESETS.find((x) => x.nombre === e.target.value);
            if (!p) return;
            setPre(p.preamp);
            setBandas(p.bandas.slice());
          }}
        >
          <option value="">…</option>
          {PRESETS.map((p) => (
            <option key={p.nombre} value={p.nombre}>
              {p.nombre}
            </option>
          ))}
        </select>
      </label>
      <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end' }}>
        {columna('Pre', pre, setPre)}
        <span style={{ width: 8 }} />
        {bandas.map((b, i) => columna(ROTULOS_FRECUENCIA[i], b, (v) => setBandas((bs) => bs.map((x, j) => (j === i ? v : x)))))}
      </div>
      <div className="ev_nota">{tr('ev_eq_ayuda', 'En decibeles (doble clic vuelve a 0). Vale para todo lo que suena en esta pista.')}</div>
    </Marco>
  );
}

// ---------------------------------------------------------------------------------------------
// EL ENCUADRE
// ---------------------------------------------------------------------------------------------

// Una imagen dibujada girada y volteada como se ve en el clip.
function dibujarGirada(g: CanvasRenderingContext2D, im: HTMLImageElement, w: number, h: number, giro: number, voltear: boolean) {
  g.save();
  g.translate(w / 2, h / 2);
  if (voltear) g.scale(1, -1);
  g.rotate((giro * Math.PI) / 180);
  const deCostado = giro === 90 || giro === 270;
  const dw = deCostado ? h : w;
  const dh = deCostado ? w : h;
  g.drawImage(im, -dw / 2, -dh / 2, dw, dh);
  g.restore();
}

function usarImagen(src: string | null): HTMLImageElement | null {
  const [im, setIm] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) return undefined;
    let vivo = true;
    const i = new Image();
    i.onload = () => vivo && setIm(i);
    i.src = src;
    return () => {
      vivo = false;
    };
  }, [src]);
  return im;
}

export function DialogoEncuadre({
  fondo,
  giro,
  voltear,
  encuadre,
  alAceptar,
  alCancelar,
}: {
  fondo: string | null;
  giro: number;
  voltear: boolean;
  encuadre?: Encuadre;
  alAceptar: (e: Encuadre | null) => void;
  alCancelar: () => void;
}) {
  const im = usarImagen(fondo);
  const [e, setE] = useState<Encuadre>(encuadre ?? { x: 0, y: 0, z: 1 });
  const ref = useRef<HTMLCanvasElement>(null);
  const arrastre = useRef<{ x: number; y: number; e: Encuadre } | null>(null);
  const deCostado = giro === 90 || giro === 270;
  const nw = im ? (deCostado ? im.naturalHeight : im.naturalWidth) : 16;
  const nh = im ? (deCostado ? im.naturalWidth : im.naturalHeight) : 9;
  const escala = Math.min(420 / nw, 280 / nh);
  const W = Math.round(nw * escala);
  const H = Math.round(nh * escala);
  const acotar = (q: Encuadre): Encuadre => {
    const z = Math.max(0.2, Math.min(1, q.z));
    return { z, x: Math.max(0, Math.min(1 - z, q.x)), y: Math.max(0, Math.min(1 - z, q.y)) };
  };
  const zoomA = (z: number) => setE((q) => acotar({ z, x: q.x + q.z / 2 - z / 2, y: q.y + q.z / 2 - z / 2 }));

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = prepararLienzo(cv, W, H);
    if (!g) return;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    if (im) dibujarGirada(g, im, W, H, giro, voltear);
    // Lo que queda afuera, oscuro.
    const rx = e.x * W;
    const ry = e.y * H;
    const rw = e.z * W;
    const rh = e.z * H;
    g.fillStyle = 'rgba(0,0,0,.6)';
    g.fillRect(0, 0, W, ry);
    g.fillRect(0, ry + rh, W, H - ry - rh);
    g.fillRect(0, ry, rx, rh);
    g.fillRect(rx + rw, ry, W - rx - rw, rh);
    g.strokeStyle = '#f2c14e';
    g.lineWidth = 2;
    g.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);
    g.lineWidth = 1;
  }, [im, e, W, H, giro, voltear]);

  return (
    <Marco
      titulo={tr('ev_encuadre_t', 'Encuadre')}
      cancelar={alCancelar}
      botones={[
        { texto: tr('aceptar', 'Aceptar'), accion: () => alAceptar(e.z >= 0.999 ? null : { x: Math.round(e.x * 1e4) / 1e4, y: Math.round(e.y * 1e4) / 1e4, z: Math.round(e.z * 1e4) / 1e4 }) },
        { texto: tr('ev_encuadre_entera', 'La imagen entera'), accion: () => alAceptar(null) },
      ]}
    >
      <canvas
        ref={ref}
        className="ev_lienzo_dialogo"
        style={{ width: W, height: H, touchAction: 'none', cursor: 'move', alignSelf: 'center' }}
        onPointerDown={(ev) => {
          ev.currentTarget.setPointerCapture(ev.pointerId);
          arrastre.current = { x: ev.clientX, y: ev.clientY, e };
        }}
        onPointerMove={(ev) => {
          const a = arrastre.current;
          if (!a) return;
          setE(acotar({ z: a.e.z, x: a.e.x + (ev.clientX - a.x) / W, y: a.e.y + (ev.clientY - a.y) / H }));
        }}
        onPointerUp={() => (arrastre.current = null)}
        onPointerCancel={() => (arrastre.current = null)}
        onWheel={(ev) => zoomA(e.z * (ev.deltaY > 0 ? 1.1 : 1 / 1.1))}
      />
      <label>
        <span>{tr('ev_encuadre_cerca', 'Cuánto más cerca')}</span>
        <input type="range" min={100} max={500} value={Math.round(100 / e.z)} style={{ width: 160 }} onChange={(ev) => zoomA(100 / Number(ev.target.value))} />
        <b style={{ width: 40 }}>{Math.round(100 / e.z)} %</b>
      </label>
      <div className="ev_nota">{tr('ev_encuadre_ayuda', 'El recuadro es lo que se va a ver: se arrastra para moverlo y la barra (o la rueda) lo agranda o achica.')}</div>
    </Marco>
  );
}

// ---------------------------------------------------------------------------------------------
// EL DIBUJO (y «que se vaya dibujando» y CUADRO A CUADRO)
// ---------------------------------------------------------------------------------------------

// Lo que sale del diálogo: los PNG que hay que guardar (el dibujo, su mapa del «cuándo» si se va
// dibujando, o un PNG por cuadro).
export interface ArchivosDibujo {
  dibujo?: Blob;
  mapa?: Blob;
  cuadros?: Blob[];
}


// Un PNG de a × 1080 (1080 del lado corto) pintado con `pintar`.
export function png(a: number, pintar: (g: CanvasRenderingContext2D, w: number, h: number) => void): Promise<Blob | null> {
  const w = a >= 1 ? Math.round(1080 * a) : 1080;
  const h = a >= 1 ? 1080 : Math.round(1080 / a);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (!g) return Promise.resolve(null);
  pintar(g, w, h);
  return new Promise((r) => cv.toBlob((b) => r(b), 'image/png'));
}

export function DialogoDibujo({
  aspecto,
  fondo,
  dibujo,
  alAceptar,
  alCancelar,
}: {
  aspecto: number;
  fondo: string | null;
  dibujo?: Dibujo;
  alAceptar: (d: Dibujo, archivos: ArchivosDibujo) => void;
  alCancelar: () => void;
}) {
  const a = dibujo?.a || aspecto || 16 / 9;
  const escala = Math.min(520 / a, 320);
  const H = Math.round(escala);
  const W = Math.round(escala * a);
  const im = usarImagen(fondo);
  // Un dibujo solo es una lista de cuadros de uno.
  const [cuadros, setCuadros] = useState<Trazo[][]>(dibujo?.cuadros?.length ? dibujo.cuadros : [dibujo?.t ?? []]);
  const [actualI, setActualI] = useState(0);
  const animado = cuadros.length > 1 || !!dibujo?.cuadros;
  const [cuadroACuadro, setCuadroACuadro] = useState(animado);
  const [fps, setFps] = useState(String(dibujo?.fps ?? 8));
  const [trazar, setTrazar] = useState(!!dibujo?.trazar);
  const [segundosTrazar, setSegundosTrazar] = useState(String(dibujo?.trazar ?? 2));
  const [color, setColor] = useState('#ff3b30');
  const [grosor, setGrosor] = useState(6);
  const [goma, setGoma] = useState(false);
  const [verFondo, setVerFondo] = useState(true);
  const [viendo, setViendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const actual = useRef<Trazo | null>(null);
  const [pulso, setPulso] = useState(0);
  const ref = useRef<HTMLCanvasElement>(null);
  const i = Math.min(actualI, cuadros.length - 1);
  const trazos = cuadros[i];
  const ponerTrazos = (f: (ts: Trazo[]) => Trazo[]) => setCuadros((cs) => cs.map((c, j) => (j === i ? f(c) : c)));
  const fpsN = Math.max(1, Math.min(30, Number(String(fps).replace(',', '.')) || 8));

  // Ver la animación adentro del diálogo.
  useEffect(() => {
    if (!viendo) return undefined;
    const id = window.setInterval(() => setActualI((x) => (x + 1) % cuadros.length), 1000 / fpsN);
    return () => window.clearInterval(id);
  }, [viendo, cuadros.length, fpsN]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = prepararLienzo(cv, W, H);
    if (!g) return;
    // Cuadriculado (lo transparente) y, de guía, el cuadro del video.
    for (let y = 0; y < H; y += 12)
      for (let x = 0; x < W; x += 12) {
        g.fillStyle = (x / 12 + y / 12) % 2 ? '#3a3a3a' : '#2c2c2c';
        g.fillRect(x, y, 12, 12);
      }
    if (im && verFondo) {
      g.globalAlpha = 0.55;
      const s = Math.min(W / im.naturalWidth, H / im.naturalHeight);
      g.drawImage(im, (W - im.naturalWidth * s) / 2, (H - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
      g.globalAlpha = 1;
    }
    // Papel cebolla: el cuadro anterior, tenue, para dibujar encima.
    if (cuadroACuadro && !viendo && i > 0) {
      g.globalAlpha = 0.3;
      pintarTrazos(g, cuadros[i - 1], W, H);
      g.globalAlpha = 1;
    }
    pintarTrazos(g, actual.current ? [...trazos, actual.current] : trazos, W, H);
  }, [im, verFondo, cuadros, i, trazos, cuadroACuadro, viendo, pulso, W, H]);

  const punto = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 1e4) / 1e4, Math.round(((e.clientY - r.top) / r.height) * 1e4) / 1e4];
  };
  const terminarTrazo = () => {
    const t = actual.current;
    actual.current = null;
    if (t) ponerTrazos((ts) => [...ts, t]);
  };
  const vacio = cuadros.every((c) => c.length === 0);
  const aceptar = () => {
    setEnviando(true);
    const aR = Math.round(a * 1e4) / 1e4;
    void (async () => {
      if (cuadroACuadro && cuadros.length > 1) {
        const blobs: Blob[] = [];
        for (const c of cuadros) {
          const b = await png(a, (g, w, h) => pintarTrazos(g, c, w, h));
          if (b) blobs.push(b);
        }
        alAceptar({ a: aR, t: cuadros[0], cuadros, fps: fpsN }, { cuadros: blobs });
        return;
      }
      const solo = cuadros[0];
      const d: Dibujo = { a: aR, t: solo };
      const archivos: ArchivosDibujo = {};
      archivos.dibujo = (await png(a, (g, w, h) => pintarTrazos(g, solo, w, h))) || undefined;
      const seg = Number(String(segundosTrazar).replace(',', '.'));
      if (trazar && seg > 0) {
        d.trazar = Math.round(Math.min(60, seg) * 100) / 100;
        archivos.mapa = (await png(a, (g, w, h) => pintarMapa(g, solo, w, h))) || undefined;
      }
      alAceptar(d, archivos);
    })();
  };

  return (
    <Marco
      titulo={tr('ev_dibujo_t', 'Dibujo')}
      cancelar={alCancelar}
      botones={[
        { texto: enviando ? '…' : tr('aceptar', 'Aceptar'), accion: aceptar, deshabilitado: vacio || enviando },
        { texto: tr('ev_dibujo_deshacer', 'Deshacer el trazo'), accion: () => ponerTrazos((ts) => ts.slice(0, -1)), deshabilitado: trazos.length === 0 },
        { texto: tr('ev_dibujo_borrar', 'Borrar todo'), accion: () => ponerTrazos(() => []), deshabilitado: trazos.length === 0 },
      ]}
    >
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label>
          <span>{tr('ev_color', 'Color')}</span>
          <input type="color" value={color} style={{ width: 40 }} onChange={(e) => setColor(e.target.value)} />
        </label>
        <label>
          <span>{tr('ev_dibujo_grosor', 'Grosor')}</span>
          <input type="range" min={1} max={40} value={grosor} style={{ width: 100 }} onChange={(e) => setGrosor(Number(e.target.value))} />
        </label>
        <button type="button" className={`ev_btn${goma ? ' activo' : ''}`} title={tr('ev_goma_ayuda', 'Borrar con el dedo o el mouse lo pintado (el grosor es el de la goma)')} onClick={() => setGoma(!goma)}>
          🧽 {tr('ev_goma', 'Goma')}
        </button>
        {fondo && (
          <label>
            <span>{tr('ev_dibujo_guia', 'Ver el video de guía')}</span>
            <input type="checkbox" checked={verFondo} style={{ width: 'auto' }} onChange={(e) => setVerFondo(e.target.checked)} />
          </label>
        )}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`ev_btn${cuadroACuadro ? ' activo' : ''}`}
          title={tr('ev_cuadroacuadro_ayuda', 'Una animación de varios dibujos: cada cuadro se dibuja encima del anterior, que se ve tenue.')}
          onClick={() => {
            setViendo(false);
            if (cuadroACuadro) {
              setCuadros((cs) => [cs[i]]);
              setActualI(0);
            }
            setCuadroACuadro(!cuadroACuadro);
          }}
        >
          🎞 {tr('ev_cuadroacuadro', 'Cuadro a cuadro')}
        </button>
        {cuadroACuadro ? (
          <>
            <button type="button" className="ev_btn" disabled={viendo || i === 0} onClick={() => setActualI(i - 1)}>
              ◀
            </button>
            <b>
              {i + 1} / {cuadros.length}
            </b>
            <button type="button" className="ev_btn" disabled={viendo || i >= cuadros.length - 1} onClick={() => setActualI(i + 1)}>
              ▶
            </button>
            <button
              type="button"
              className="ev_btn"
              disabled={viendo}
              onClick={() => {
                setCuadros((cs) => [...cs.slice(0, i + 1), [], ...cs.slice(i + 1)]);
                setActualI(i + 1);
              }}
            >
              + {tr('ev_cuadro_nuevo', 'Cuadro nuevo')}
            </button>
            <button
              type="button"
              className="ev_btn"
              disabled={viendo}
              onClick={() => {
                setCuadros((cs) => [...cs.slice(0, i + 1), cs[i].map((t) => ({ ...t, p: t.p.slice() })), ...cs.slice(i + 1)]);
                setActualI(i + 1);
              }}
            >
              {tr('ev_cuadro_duplicar', 'Repetir este')}
            </button>
            <button
              type="button"
              className="ev_btn"
              disabled={viendo || cuadros.length <= 1}
              onClick={() => {
                setCuadros((cs) => cs.filter((_c, j) => j !== i));
                setActualI(Math.max(0, i - 1));
              }}
            >
              {tr('ev_cuadro_borrar', 'Quitar este cuadro')}
            </button>
            <label>
              <span>{tr('ev_cuadros_seg', 'Cuadros por segundo')}</span>
              <input value={fps} style={{ width: 40 }} onChange={(e) => setFps(e.target.value)} />
            </label>
            <button type="button" className={`ev_btn${viendo ? ' activo' : ''}`} disabled={cuadros.length < 2} onClick={() => setViendo(!viendo)}>
              {viendo ? '■' : '▶'} {tr('ev_cuadro_ver', 'Ver')}
            </button>
          </>
        ) : (
          <>
            <label title={tr('ev_trazar_ayuda', 'Los trazos aparecen de a poco, en el orden en que se hicieron, desde el comienzo del clip.')}>
              <span>{tr('ev_trazar', 'Que se vaya dibujando')}</span>
              <input type="checkbox" checked={trazar} style={{ width: 'auto' }} onChange={(e) => setTrazar(e.target.checked)} />
            </label>
            {trazar && (
              <label>
                <span>{tr('ev_trazar_en', 'en (segundos)')}</span>
                <input value={segundosTrazar} style={{ width: 50 }} onChange={(e) => setSegundosTrazar(e.target.value)} />
              </label>
            )}
          </>
        )}
      </div>
      <canvas
        ref={ref}
        className="ev_lienzo_dialogo"
        style={{ width: W, height: H, touchAction: 'none', cursor: goma ? 'cell' : 'crosshair', alignSelf: 'center' }}
        onPointerDown={(e) => {
          if (viendo) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          actual.current = { c: color, g: Math.round((grosor / H) * 1e4) / 1e4, p: punto(e), ...(goma ? { b: 1 as const } : {}) };
          setPulso((n) => n + 1);
        }}
        onPointerMove={(e) => {
          const t = actual.current;
          if (!t) return;
          const [x, y] = punto(e);
          const n = t.p.length;
          // Sin puntos casi encima del anterior (menos peso, mismo dibujo).
          if (Math.hypot((x - t.p[n - 2]) * W, (y - t.p[n - 1]) * H) < 1.5) return;
          t.p.push(x, y);
          setPulso((q) => q + 1);
        }}
        onPointerUp={terminarTrazo}
        onPointerCancel={terminarTrazo}
      />
      <div className="ev_nota">
        {cuadroACuadro
          ? tr('ev_cuadro_nota', 'Cada cuadro se dibuja encima del anterior (tenue). La animación se repite mientras dure el clip.')
          : tr('ev_dibujo_ayuda', 'Lo cuadriculado queda transparente: el dibujo va encima del video. Se puede volver a editar desde el menú Clip.')}
      </div>
    </Marco>
  );
}
