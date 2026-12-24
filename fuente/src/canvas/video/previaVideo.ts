// LA VISTA PREVIA DE UN MONTAJE DE VIDEO (2026-09-28; JP: «simulada en el navegador»). No se
// arma ningún archivo: se ponen tantos <video>/<audio> como clips hacen falta en este momento,
// uno encima del otro en el orden de las pistas, y un reloj propio los lleva a todos. El
// resultado de verdad lo arma el servidor (el render); esto es para ver y oír mientras se edita.
//
// Cada clip tiene su propio elemento: así, cuando termina uno y empieza el siguiente, el
// siguiente ya estaba cargado y esperando en su primer cuadro (no hay que buscar en el archivo
// justo en el corte). Se crean un poco antes de que les toque y se sueltan cuando pasaron.
//
// Lo que se simula: qué clip se ve en cada pista, dónde (caja) y con qué opacidad, la velocidad,
// los fundidos, el volumen y los efectos de video que el navegador sabe hacer con CSS (blanco y
// negro, sepia, negativo, brillo, contraste, saturación, desenfoque, espejo, viñeta, grano,
// VHS). El sonido pasa por Web Audio desde la primera vez que se aprieta sonar (`sonidoPrevia.ts`):
// ecualizador, paneo, bajar con la voz y casi todos los efectos de sonido. Lo que no se simula (se
// oye y se ve solo en el resultado): estela, eco de cuadros, estabilizar, el tono y quitar ruido.
// Pixelar, bordes, clave de color y los colores de la época se imitan con filtros SVG
// (filtrosPrevia.ts, 2026-09-28): parecidos, no iguales al píxel. Al revés se muestra
// cuadro a cuadro (sin sonido): el navegador no reproduce hacia atrás.

import type HlsTipo from 'hls.js';
import { cargarHls, hlsNativo } from '../audio/cargarHls';
import { avanceTransicion, cuadroEn, esCuadroACuadro, esImagen, estadoMov, finClip, gananciaCurva, largoProyecto, pistaActiva, tiempoFuente, velDe } from './montajeVideo';
import { cajaTitulo, dibujarTitulo, tituloListo } from './tituloVideo';
import { ANCHO_EPOCA, filtroBordes, filtroCroma, filtroEpoca, filtroPixelar } from './filtrosPrevia';

// El alto de lo que se ve, en sus píxeles (para llevar un tamaño del resultado a la pantalla).
function altoFuente(v: HTMLElement): number {
  if (v instanceof HTMLVideoElement && v.videoHeight) return v.videoHeight;
  if (v instanceof HTMLImageElement && v.naturalHeight) return v.naturalHeight;
  return 720;
}
import { cargarCuadros, cuadrosDe, pintarHasta, pintarTrazos } from '../dibujo/dibujoTrazos';
import type { Clip, Efecto, Lado, Pista, Proyecto, Transicion } from './montajeVideo';
import { SonidoPrevia } from '../audio/sonidoPrevia';
import type { Mezcla } from '../audio/mezcla';
import { EscenaModelo } from './modeloVideo';
import { EscenaAnimacion } from './animacionVideo';

interface Puesto {
  clip: Clip;
  pista: Pista;
  capa: number; // z-index
  wrap: HTMLDivElement;
  // El video o audio; null en un título o una imagen (no tienen tiempo propio).
  el: HTMLMediaElement | null;
  // Lo que se ve: el <video>, la <img> o el texto del título.
  vista: HTMLElement;
  velo: HTMLDivElement; // el color de un fundido a blanco, la viñeta, el grano
  hls: HlsTipo | null;
  listo: boolean;
  // Un dibujo animado (que se va dibujando o cuadro a cuadro) se pinta en un lienzo; esto es lo
  // último que se pintó, para no repetirlo.
  pintado?: string;
  // Un modelo 3D: su escena (se dibuja en su lienzo, que es la vista).
  modelo?: EscenaModelo;
  // Una animación de PizarrAnimator (2026-10-13): su escena (se dibuja en su lienzo, que es la vista).
  animacion?: EscenaAnimacion;
}

// ¿Este dibujo se mueve por dentro? (se pinta en un lienzo en vez de mostrar el PNG)
const dibujoAnimado = (c: Clip) => !!c.dibujo && (!!c.dibujo.trazar || esCuadroACuadro(c.dibujo));

// Cuánto antes de su turno se prepara un clip, y cuánto después se suelta.
const ANTES = 4;
const DESPUES = 1;
// Cuánto se deja correr un elemento antes de corregirlo (segundos).
const TOLERANCIA = 0.25;

const esHls = (f: string) => /\.m3u8(\?|$)/i.test(f);

// La parte de un fundido en el instante `t` de la línea: 1 = entero, 0 = nada.
function factorFundido(c: Clip, t: number): number {
  let k = 1;
  const dentro = t - c.en;
  const falta = finClip(c) - t;
  if (c.entra && c.entra.d > 0 && dentro < c.entra.d) k = Math.min(k, Math.max(0, dentro / c.entra.d));
  if (c.sale && c.sale.d > 0 && falta < c.sale.d) k = Math.min(k, Math.max(0, falta / c.sale.d));
  return k;
}
function colorFundido(c: Clip, t: number): string {
  const dentro = t - c.en;
  const fundido = c.entra && dentro < c.entra.d ? c.entra : c.sale;
  return fundido?.color || 'negro';
}

// Los efectos vivos en el instante `t` (desde/dura cuentan desde el comienzo del clip).
function efectosEn(c: Clip, t: number): Efecto[] {
  if (!c.efectos) return [];
  const d = t - c.en;
  return c.efectos.filter((e) => d >= (e.desde || 0) - 0.001 && (e.dura === undefined || d < (e.desde || 0) + e.dura));
}

// CÓMO SE VE UNA TRANSICIÓN a mitad de camino (`q` de 0 a 1), en el clip que entra (`entra`) y
// en el que sale. Es una imitación con CSS: el resultado de verdad lo arma `xfade` en el servidor.
interface Aspecto {
  opacidad?: number;
  recorte?: string;
  mascara?: string;
  mover?: string;
  filtro?: string;
}
function aspectoTransicion(tr: Transicion, q: number, entra: boolean): Aspecto {
  const lado: Lado = tr.lado || 'izq';
  const p = (x: number) => `${(x * 100).toFixed(2)}%`;
  // El recorte que va mostrando lo que entra desde un lado.
  const desdeLado = (k: number) =>
    lado === 'izq' ? `inset(0 0 0 ${p(1 - k)})` : lado === 'der' ? `inset(0 ${p(1 - k)} 0 0)` : lado === 'arriba' ? `inset(${p(1 - k)} 0 0 0)` : `inset(0 0 ${p(1 - k)} 0)`;
  const correr = (k: number) =>
    lado === 'izq' ? `translateX(${p(k)})` : lado === 'der' ? `translateX(${p(-k)})` : lado === 'arriba' ? `translateY(${p(k)})` : `translateY(${p(-k)})`;
  switch (tr.t) {
    case 'negro':
    case 'blanco':
    case 'grises':
      // Primero se va lo que sale, después aparece lo que entra.
      if (entra) return q < 0.5 ? { opacidad: 0 } : { filtro: tr.t === 'negro' ? `brightness(${(2 * q - 1).toFixed(3)})` : tr.t === 'grises' ? `grayscale(${(2 - 2 * q).toFixed(3)})` : '' , opacidad: tr.t === 'blanco' ? 2 * q - 1 : 1 };
      return q < 0.5 ? { filtro: tr.t === 'negro' ? `brightness(${(1 - 2 * q).toFixed(3)})` : tr.t === 'grises' ? `grayscale(${(2 * q).toFixed(3)})` : `brightness(${(1 + 4 * q).toFixed(3)})` } : {};
    case 'cortina':
    case 'revelar':
    case 'viento':
      return entra ? { recorte: desdeLado(q) } : {};
    case 'deslizar':
      return entra ? { mover: correr(-(1 - q)) } : { mover: correr(q) };
    case 'cubrir':
      return entra ? { mover: correr(-(1 - q)) } : {};
    case 'persiana':
    case 'rebanadas':
      return entra ? { mascara: `repeating-linear-gradient(${lado === 'arriba' || lado === 'abajo' ? '90deg' : '0deg'}, #000 0 ${p(q / 10)}, transparent ${p(q / 10)} 10%)` } : {};
    case 'iris':
      return entra ? { recorte: `circle(${p(q * 0.75)} at 50% 50%)` } : {};
    case 'reloj':
      return entra ? { mascara: `conic-gradient(#000 ${(q * 360).toFixed(1)}deg, transparent 0)` } : {};
    case 'diagonal':
      return entra ? { recorte: `polygon(0 0, ${p(q * 2)} 0, 0 ${p(q * 2)})` } : {};
    case 'apretar':
      return entra ? { mover: `scaleX(${q.toFixed(3)})` } : {};
    case 'acercar':
      return entra ? { mover: `scale(${(0.3 + 0.7 * q).toFixed(3)})`, opacidad: q } : {};
    case 'desenfoque':
      return entra ? { opacidad: q, filtro: `blur(${((1 - q) * 8).toFixed(1)}px)` } : { filtro: `blur(${(q * 8).toFixed(1)}px)` };
    case 'parpadeo':
      return entra ? { opacidad: Math.floor(q * 8) % 2 === 0 ? 0 : 1 } : {};
    default:
      // fundido, disolver, cuadritos, pixelar: un fundido cruzado.
      return entra ? { opacidad: q } : {};
  }
}

const GRANO =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E\")";
const LINEAS = 'repeating-linear-gradient(0deg, rgba(0,0,0,.28) 0 1px, transparent 1px 3px)';

export class PreviaVideo {
  private escena: HTMLDivElement;
  private pr: Proyecto = { v: 1, pistas: [] };
  // El tamaño del video que sale (para el «tamaño real» de un clip).
  private salida = { w: 1280, h: 720 };
  ponerSalida(w: number, h: number) {
    if (this.salida.w === w && this.salida.h === h) return;
    this.salida = { w: Math.max(2, w), h: Math.max(2, h) };
    this.actualizar(true);
  }
  // LOS TRAMOS PREPARADOS EN EL SERVIDOR (tramosPrevia.ts, 2026-09-28): adentro de uno se ve y se
  // oye ese video (armado como el resultado) en vez de las capas sueltas, que esperan quietas.
  private preparados: { a: number; b: number; url: string }[] = [];
  private prep: HTMLVideoElement | null = null;
  private tapado = false;
  ponerPreparados(l: { a: number; b: number; url: string }[]) {
    this.preparados = l;
    this.actualizar(true);
  }
  private sincronizarPreparado(t: number, forzar: boolean): boolean {
    const tr = this.preparados.find((x) => t >= x.a - 0.001 && t < x.b - 0.001);
    // El que viene se empieza a cargar un poco antes.
    const cerca = tr || this.preparados.find((x) => x.a > t && x.a - t < ANTES);
    let v = this.prep;
    if (cerca) {
      if (!v) {
        v = document.createElement('video');
        v.className = 'ev_preparado';
        v.preload = 'auto';
        v.playsInline = true;
        Object.assign(v.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'contain', zIndex: '900000', background: '#000', visibility: 'hidden' });
        this.escena.appendChild(v);
        this.prep = v;
      }
      if (v.dataset.url !== cerca.url) {
        const el = v;
        el.dataset.url = cerca.url;
        el.dataset.listo = '';
        el.addEventListener(
          'loadedmetadata',
          () => {
            if (el.dataset.url !== cerca.url) return;
            el.dataset.listo = '1';
            this.actualizar(true);
          },
          { once: true },
        );
        el.src = cerca.url;
      }
    }
    if (!v) return false;
    if (!tr || v.dataset.url !== tr.url || !v.dataset.listo) {
      if (!v.paused) v.pause();
      v.style.visibility = 'hidden';
      return false;
    }
    v.style.visibility = 'visible';
    v.volume = this.volumen;
    v.muted = !this.sonando;
    const esperado = t - tr.a;
    if (this.sonando) {
      if (Math.abs(v.currentTime - esperado) > TOLERANCIA) v.currentTime = esperado;
      if (v.paused) void v.play().catch(() => undefined);
    } else {
      if (!v.paused) v.pause();
      if (forzar || Math.abs(v.currentTime - esperado) > 0.04) {
        try {
          v.currentTime = esperado;
        } catch {
          /* todavía sin datos */
        }
      }
    }
    return true;
  }
  private puestos = new Map<string, Puesto>();
  private tActual = 0;
  private sonando = false;
  private t0 = 0;
  private reloj0 = 0;
  private cuadro = 0;
  private ultimoAlReves = 0;
  private escuchas = new Set<(t: number, sonando: boolean) => void>();
  private Hls: typeof HlsTipo | null = null;
  private volumen = 1;
  private sonido = new SonidoPrevia();

  constructor(escena: HTMLDivElement) {
    this.escena = escena;
  }
  // hls.js se pide recién con el primer clip que lo necesita (un `.m3u8`): fuera de Pizarrita no hay
  // ninguno ni está el archivo, y era un pedido perdido en la página que aloja.
  private pideHls = false;
  private traerHls() {
    if (this.pideHls) return;
    this.pideHls = true;
    void cargarHls().then((H) => {
      this.Hls = H;
      this.actualizar(true);
    });
  }

  alCambiar(f: (t: number, sonando: boolean) => void): () => void {
    this.escuchas.add(f);
    return () => this.escuchas.delete(f);
  }
  private avisar() {
    for (const f of this.escuchas) f(this.tActual, this.sonando);
  }

  get t(): number {
    return this.tActual;
  }
  get estaSonando(): boolean {
    return this.sonando;
  }
  get dura(): number {
    return largoProyecto(this.pr);
  }

  ponerProyecto(pr: Proyecto) {
    this.pr = pr;
    // Los clips que cambiaron (otra fuente u otro pedazo) se rearman; los demás siguen.
    for (const [id, p] of this.puestos) {
      const nuevo = this.buscarClip(id);
      if (!nuevo || nuevo.clip.f !== p.clip.f) this.soltar(id);
      else {
        p.clip = nuevo.clip;
        p.pista = nuevo.pista;
        p.capa = nuevo.capa;
        if (nuevo.clip.texto) this.pintarTitulo(p.vista, nuevo.clip);
      }
    }
    this.actualizar(true);
  }

  ponerVolumen(v: number) {
    this.volumen = Math.max(0, Math.min(1, v));
    this.actualizar(false);
  }

  // SKIMMING (2026-09-28, como Final Cut): el visor muestra el cuadro de `t` sin mover el cabezal;
  // con null vuelve a donde estaba. No avisa (el cabezal no se entera).
  private asomado: number | null = null;
  asomar(t: number | null) {
    if (this.sonando) return;
    if (t === null) {
      if (this.asomado === null) return;
      this.tActual = this.asomado;
      this.asomado = null;
      this.actualizar(true);
      return;
    }
    if (this.asomado === null) this.asomado = this.tActual;
    this.tActual = Math.max(0, Math.min(t, this.dura));
    this.actualizar(true);
  }

  ir(t: number) {
    this.asomado = null;
    this.tActual = Math.max(0, Math.min(t, this.dura));
    if (this.sonando) {
      this.t0 = this.tActual;
      this.reloj0 = performance.now();
    }
    this.actualizar(true);
    this.avisar();
  }

  sonar() {
    if (this.sonando) return;
    if (this.asomado !== null) {
      this.tActual = this.asomado;
      this.asomado = null;
    }
    // El sonido por Web Audio nace con el primer «sonar» (un gesto de la persona).
    this.encenderSonido();
    if (this.tActual >= this.dura - 0.01) this.tActual = 0;
    this.sonando = true;
    this.t0 = this.tActual;
    this.reloj0 = performance.now();
    this.actualizar(true);
    const paso = () => {
      if (!this.sonando) return;
      this.tActual = this.t0 + (performance.now() - this.reloj0) / 1000;
      if (this.tActual >= this.dura) {
        this.tActual = this.dura;
        this.parar();
        return;
      }
      this.actualizar(false);
      this.avisar();
      this.cuadro = requestAnimationFrame(paso);
    };
    this.cuadro = requestAnimationFrame(paso);
    this.avisar();
  }

  private encenderSonido() {
    if (!this.sonido.activo && this.sonido.encender()) {
      for (const [id, p] of this.puestos) if (p.el) this.sonido.enganchar(id, p.el, p.clip, p.pista);
    } else this.sonido.encender();
  }
  // El mixer del multipista (lo que muestra la ventana del mixer: medidores y plugins).
  mezcla(): Mezcla | null {
    this.encenderSonido();
    this.sonido.ajustarPistas(this.pr, this.tActual, false);
    return this.sonido.mezclaViva();
  }
  // Lo que sale, a otro nodo (el render en el navegador) o, con null, a los parlantes.
  desviar(nodo: AudioNode | null) {
    this.encenderSonido();
    this.sonido.desviar(nodo);
  }
  // Por dónde entra el sonido de una pista (lo que se escucha de su entrada, la I del multipista).
  entradaDePista(p: Pista): AudioNode | null {
    this.encenderSonido();
    return this.sonido.entradaDePista(p);
  }
  contexto(): AudioContext | null {
    return this.sonido.ctx;
  }

  // Lo que suena en cada lado de una pista (los medidores del multipista).
  niveles(pista: string): [number, number] | null {
    return this.sonido.niveles(pista);
  }

  parar() {
    this.sonando = false;
    cancelAnimationFrame(this.cuadro);
    for (const p of this.puestos.values()) p.el?.pause();
    this.prep?.pause();
    this.actualizar(true);
    this.avisar();
  }

  destruir() {
    this.sonando = false;
    cancelAnimationFrame(this.cuadro);
    for (const id of [...this.puestos.keys()]) this.soltar(id);
    if (this.prep) {
      this.prep.pause();
      this.prep.removeAttribute('src');
      this.prep.load();
      this.prep.remove();
      this.prep = null;
    }
    this.escuchas.clear();
    this.sonido.cerrar();
  }

  private buscarClip(id: string): { clip: Clip; pista: Pista; capa: number } | null {
    let capa = 0;
    for (const p of this.pr.pistas) {
      capa += 1;
      const c = p.clips.find((q) => q.id === id);
      if (c) return { clip: c, pista: p, capa: p.tipo === 'video' ? capa : 0 };
    }
    return null;
  }

  private soltar(id: string) {
    const p = this.puestos.get(id);
    if (!p) return;
    if (p.el) {
      p.el.pause();
      p.hls?.destroy();
      p.el.removeAttribute('src');
      p.el.load();
    }
    p.modelo?.cerrar();
    p.animacion?.cerrar();
    p.wrap.remove();
    this.sonido.soltar(id);
    this.puestos.delete(id);
  }

  private armar(clip: Clip, pista: Pista, capa: number): Puesto {
    const wrap = document.createElement('div');
    wrap.className = 'ev_capa';
    // Un modelo 3D: su lienzo WebGL, que se dibuja en cada instante.
    if (clip.modelo && clip.f) {
      const esc = new EscenaModelo(clip.f, clip.modelo);
      esc.canvas.className = 'ev_modelo_capa';
      const velo0 = document.createElement('div');
      velo0.className = 'ev_velo';
      wrap.appendChild(esc.canvas);
      wrap.appendChild(velo0);
      this.escena.appendChild(wrap);
      void esc.listo.then(() => this.actualizar(true)).catch(() => undefined);
      return { clip, pista, capa, wrap, el: null, vista: esc.canvas, velo: velo0, hls: null, listo: true, modelo: esc };
    }
    // Una animación de PizarrAnimator: su lienzo, con el cuadro que toca en cada instante.
    if (clip.animacion) {
      const a = clip.animacion;
      const esc = new EscenaAnimacion(a.idea, a.bolsa, a.config ?? null, { bucle: !a.sinBucle, transparente: !a.conFondo }, a.paquete);
      esc.canvas.className = 'ev_modelo_capa';
      const velo0 = document.createElement('div');
      velo0.className = 'ev_velo';
      wrap.appendChild(esc.canvas);
      wrap.appendChild(velo0);
      this.escena.appendChild(wrap);
      void esc.listo.then(() => this.actualizar(true)).catch(() => undefined);
      return { clip, pista, capa, wrap, el: null, vista: esc.canvas, velo: velo0, hls: null, listo: true, animacion: esc };
    }
    // Un título o una imagen: sin elemento de tiempo.
    if (clip.texto || esImagen(clip.f)) {
      const velo0 = document.createElement('div');
      velo0.className = 'ev_velo';
      let vista: HTMLElement;
      if (clip.texto) {
        vista = document.createElement('canvas');
        vista.className = 'ev_titulo_lienzo';
        this.pintarTitulo(vista, clip);
      } else if (dibujoAnimado(clip)) {
        vista = document.createElement('canvas');
        vista.className = 'ev_dibujo_capa';
      } else {
        const img = document.createElement('img');
        img.src = clip.f;
        img.alt = '';
        vista = img;
      }
      wrap.appendChild(vista);
      wrap.appendChild(velo0);
      this.escena.appendChild(wrap);
      return { clip, pista, capa, wrap, el: null, vista, velo: velo0, hls: null, listo: true };
    }
    const el = document.createElement(pista.tipo === 'video' ? 'video' : 'audio');
    el.preload = 'auto';
    (el as HTMLVideoElement).playsInline = true;
    el.muted = true;
    wrap.appendChild(el);
    const velo = document.createElement('div');
    velo.className = 'ev_velo';
    wrap.appendChild(velo);
    if (pista.tipo === 'video') this.escena.appendChild(wrap);
    const p: Puesto = { clip, pista, capa, wrap, el, vista: el, velo, hls: null, listo: false };
    if (this.sonido.activo) this.sonido.enganchar(clip.id, el, clip, pista);
    const alListo = () => {
      p.listo = true;
      this.sincronizar(p, this.tActual, true);
    };
    el.addEventListener('loadedmetadata', alListo, { once: true });
    if (esHls(clip.f) && this.Hls && this.Hls.isSupported()) {
      // La calidad más baja: esto es una vista previa y puede haber varios a la vez.
      const h = new this.Hls({ enableWorker: true, startLevel: 0, capLevelToPlayerSize: true, maxBufferLength: 10 });
      h.loadSource(clip.f);
      h.attachMedia(el as HTMLVideoElement);
      p.hls = h;
    } else {
      el.src = clip.f;
    }
    return p;
  }

  // Un dibujo animado en su instante: cuánto se dibujó, o qué cuadro toca (la animación se repite).
  private pintarDibujo(p: Puesto, t: number) {
    const d = p.clip.dibujo;
    const cv = p.vista as HTMLCanvasElement;
    if (!d) return;
    const tl = Math.max(0, t - p.clip.en);
    const animado = esCuadroACuadro(d);
    const cuadros = animado ? cuadrosDe(d, p.clip.f) : null;
    if (animado && (!cuadros || !cuadros.length)) {
      if (p.pintado === 'esperando') return;
      p.pintado = 'esperando';
      // Los trazos están guardados aparte: se leen una vez y se pinta cuando llegan.
      void cargarCuadros(d, p.clip.f).then((cs) => {
        if (!cs) return; // no se pudieron leer: el lienzo queda vacío
        p.pintado = undefined;
        this.actualizar(false);
      });
      return;
    }
    const que = cuadros ? `c${cuadroEn(d, tl, cuadros.length)}` : `t${Math.min(1, d.trazar ? tl / d.trazar : 1).toFixed(3)}`;
    const W = p.wrap.clientWidth;
    const H = p.wrap.clientHeight;
    const clave = `${que}|${W}x${H}`;
    if (p.pintado === clave || !W || !H) return;
    p.pintado = clave;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d');
    if (!g) return;
    // El lienzo del dibujo encajado (su forma `a`) en el lugar del clip.
    const s = Math.min(W / d.a, H);
    const dw = d.a * s;
    const dh = s;
    g.setTransform(dpr, 0, 0, dpr, dpr * ((W - dw) / 2), dpr * ((H - dh) / 2));
    g.clearRect(0, 0, dw, dh);
    if (cuadros) pintarTrazos(g, cuadros[Number(que.slice(1))] || [], dw, dh);
    else pintarHasta(g, d.t, dw, dh, d.trazar ? tl / d.trazar : 1);
  }

  // El título, dibujado con la misma función que arma su imagen para el render (tituloVideo.ts).
  private pintarTitulo(v: HTMLElement, c: Clip) {
    const t = c.texto;
    if (!t || !(v instanceof HTMLCanvasElement)) return;
    const dibujar = () => {
      const w = v.clientWidth || this.escena.clientWidth;
      const h = v.clientHeight || this.escena.clientHeight;
      if (!w || !h) return;
      const dpr = window.devicePixelRatio || 1;
      v.width = Math.round(w * dpr);
      v.height = Math.round(h * dpr);
      const g = v.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      dibujarTitulo(g, t, w, h);
    };
    dibujar();
    // Otra vez cuando la fuente llega (y si ya está en la escena y aún no tenía tamaño).
    void tituloListo(t).then(() => requestAnimationFrame(dibujar));
  }

  // Poner cada elemento donde tiene que estar en el instante actual.
  private actualizar(forzar: boolean) {
    const t = this.tActual;
    this.tapado = this.sincronizarPreparado(t, forzar);
    const hlsFaltante = !this.Hls;
    const quedan = new Set<string>();
    let capa = 0;
    for (const pista of this.pr.pistas) {
      capa += 1;
      const activa = pistaActiva(this.pr, pista);
      if (!activa) continue;
      for (const c of pista.clips) {
        if (hlsFaltante && esHls(c.f)) this.traerHls();
        if (c.en > t + ANTES || finClip(c) < t - DESPUES) continue;
        if (esHls(c.f) && hlsFaltante && !this.soportaHlsNativo()) continue; // espera a hls.js
        quedan.add(c.id);
        if (!this.puestos.has(c.id)) this.puestos.set(c.id, this.armar(c, pista, pista.tipo === 'video' ? capa : 0));
      }
    }
    for (const id of [...this.puestos.keys()]) if (!quedan.has(id)) this.soltar(id);
    for (const p of this.puestos.values()) this.sincronizar(p, t, forzar);
    this.sonido.ajustarPistas(this.pr, t, this.sonando && !this.tapado);
  }

  private soportaHlsNativo(): boolean {
    return hlsNativo(document.createElement('video'));
  }

  // EL ENCUADRE en la vista previa: se agranda lo que se ve (1/z) y se corre para que el centro del
  // recorte quede al centro del lugar del clip, igual que el render (recortar y encajar). El
  // recorte se mide sobre la imagen como se ve (ya girada, encajada en su lugar).
  private encuadrar(p: Puesto, _cuadro: number): string {
    const e = p.clip.encuadre;
    if (!e || !(e.z > 0) || e.z >= 0.999) return '';
    const W = p.wrap.clientWidth;
    const H = p.wrap.clientHeight;
    if (!W || !H) return '';
    const m = p.vista as HTMLVideoElement & HTMLImageElement;
    let nw = m.videoWidth || m.naturalWidth || W;
    let nh = m.videoHeight || m.naturalHeight || H;
    if (p.clip.giro === 90 || p.clip.giro === 270) [nw, nh] = [nh, nw];
    // La imagen encajada (contain) en el lugar.
    const s = Math.min(W / nw, H / nh);
    const iw = nw * s;
    const ih = nh * s;
    const ix = (W - iw) / 2;
    const iy = (H - ih) / 2;
    const cx = ix + (e.x + e.z / 2) * iw - W / 2;
    const cy = iy + (e.y + e.z / 2) * ih - H / 2;
    const k = 1 / e.z;
    return `translate(${(-cx * k).toFixed(2)}px, ${(-cy * k).toFixed(2)}px) scale(${k.toFixed(4)})`;
  }

  private sincronizar(p: Puesto, t: number, forzar: boolean) {
    const c = p.clip;
    const enTurno = t >= c.en - 0.001 && t < finClip(c) - 0.001;
    const el = p.el;
    // Dónde y cómo se ve.
    if (p.pista.tipo === 'video') {
      const w = p.wrap.style;
      const caja = c.caja;
      w.left = caja ? `${caja.x * 100}%` : '0';
      w.top = caja ? `${caja.y * 100}%` : '0';
      w.width = caja ? `${caja.w * 100}%` : '100%';
      w.height = caja ? `${caja.h * 100}%` : '100%';
      w.visibility = enTurno && !this.tapado ? 'visible' : 'hidden';
      // Lo que entra va encima de lo que sale (y cada pista encima de las anteriores).
      w.zIndex = String(p.capa * 1000 + p.pista.clips.indexOf(c));
      let asp: Aspecto = {};
      const qEntra = enTurno ? avanceTransicion(c, t) : null;
      if (qEntra !== null && c.trans) asp = aspectoTransicion(c.trans, qEntra, true);
      else if (enTurno) {
        const sig = p.pista.clips.find((n) => n.trans && n.en > c.en && n.en < finClip(c) && t >= n.en && t < n.en + n.trans.d);
        if (sig && sig.trans) asp = aspectoTransicion(sig.trans, (t - sig.en) / sig.trans.d, false);
      }
      w.clipPath = asp.recorte || '';
      // EL MOVIMIENTO por puntos clave: se corre, se gira y se agranda todo el lugar del clip.
      const mv = c.mov ? estadoMov(c.mov, Math.max(0, Math.min(t, finClip(c))) - c.en) : null;
      const moverMov = mv
        ? `translate(${(mv.x * this.escena.clientWidth).toFixed(1)}px, ${(mv.y * this.escena.clientHeight).toFixed(1)}px) rotate(${mv.r.toFixed(2)}deg) scale(${Math.max(0.01, mv.s).toFixed(4)})`
        : '';
      w.transform = `${asp.mover || ''} ${moverMov}`.trim();
      // Un título gira y se agranda alrededor de su texto (2026-09-28), igual que en el render.
      if (mv && c.texto && !caja) {
        const ct = cajaTitulo(c.texto, this.escena.clientWidth / Math.max(1, this.escena.clientHeight));
        w.transformOrigin = `${((ct.x + ct.w / 2) * 100).toFixed(2)}% ${((ct.y + ct.h / 2) * 100).toFixed(2)}%`;
      } else w.transformOrigin = '';
      (w as unknown as Record<string, string>).webkitMaskImage = asp.mascara || '';
      w.maskImage = asp.mascara || '';
      const k = enTurno ? factorFundido(c, t) : 1;
      const color = colorFundido(c, t);
      const op = c.op !== undefined ? c.op : 1;
      w.opacity = String((color === 'nada' ? op * k : op) * (asp.opacidad !== undefined ? Math.max(0, Math.min(1, asp.opacidad)) : 1) * (mv ? Math.max(0, Math.min(1, mv.o)) : 1));
      if (p.modelo) {
        if (enTurno && p.modelo.cargado) {
          p.modelo.cfg = c.modelo || p.modelo.cfg;
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          p.modelo.pintar(t - c.en + (c.a || 0), p.wrap.clientWidth * dpr, p.wrap.clientHeight * dpr);
        }
      } else if (p.animacion) {
        if (enTurno) {
          const a = c.animacion;
          p.animacion.op = { bucle: !a?.sinBucle, transparente: !a?.conFondo };
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          p.animacion.pintar(t - c.en + (c.a || 0), p.wrap.clientWidth * dpr, p.wrap.clientHeight * dpr);
        }
      } else if (p.vista instanceof HTMLCanvasElement) this.pintarDibujo(p, t);
      const filtros: string[] = [];
      if (color === 'negro' && k < 1) filtros.push(`brightness(${k.toFixed(3)})`);
      if (asp.filtro) filtros.push(asp.filtro);
      const efs = enTurno ? efectosEn(c, t) : [];
      let espejo = false;
      let escala = 1;
      const fondos: string[] = [];
      for (const e of efs) {
        const q = e.p !== undefined ? e.p : 1;
        if (e.t === 'byn') filtros.push(`grayscale(${q})`);
        else if (e.t === 'sepia') filtros.push(`sepia(${q})`);
        else if (e.t === 'negativo') filtros.push(`invert(${q})`);
        else if (e.t === 'brillo') filtros.push(`brightness(${(0.4 + q * 1.2).toFixed(2)})`);
        else if (e.t === 'contraste') filtros.push(`contrast(${(0.4 + q * 1.2).toFixed(2)})`);
        else if (e.t === 'saturacion') filtros.push(`saturate(${(q * 2).toFixed(2)})`);
        else if (e.t === 'desenfoque') filtros.push(`blur(${Math.round(1 + q * 7)}px)`);
        else if (e.t === 'espejo') espejo = true;
        // Imitados con filtros SVG (filtrosPrevia.ts): parecidos al resultado, no iguales.
        else if (e.t === 'pixelar') filtros.push(filtroPixelar((4 + q * 28) * (p.vista.clientHeight / altoFuente(p.vista))));
        else if (e.t === 'bordes') filtros.push(filtroBordes());
        else if (e.t === 'croma') filtros.push(filtroCroma());
        else if (e.t === 'cga' || e.t === 'ega' || e.t === 'colores256' || e.t === 'macbyn') filtros.push(filtroEpoca(e.t, p.vista.clientWidth / ANCHO_EPOCA[e.t]));
        else if (e.t === 'vineta') fondos.push(`radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,${(0.4 + q * 0.5).toFixed(2)}) 100%)`);
        else if (e.t === 'grano') fondos.push(GRANO);
        else if (e.t === 'antiguo') filtros.push('sepia(.45) contrast(1.1) brightness(.95)');
        else if (e.t === 'procesado') filtros.push('saturate(1.5) hue-rotate(15deg) contrast(1.2)');
        else if (e.t === 'fuerte') filtros.push('contrast(1.5) saturate(1.25)');
        else if (e.t === 'kenburns') {
          const d0 = e.desde || 0;
          const largo = (e.dura !== undefined ? e.dura : finClip(c) - c.en - d0) || 1;
          const avance = Math.max(0, Math.min(1, (t - c.en - d0) / largo));
          escala = 1 + (0.05 + q * 0.35) * avance;
        } else if (e.t === 'vhs') {
          filtros.push('contrast(1.15) saturate(1.35) hue-rotate(-8deg)');
          fondos.push(LINEAS);
        }
      }
      p.vista.style.filter = filtros.join(' ');
      // Girado: de costado, se achica para que entre en el cuadro.
      const giro = c.giro || 0;
      const cuadro = this.escena.clientHeight / Math.max(1, this.escena.clientWidth);
      const deCostado = giro === 90 || giro === 270 ? `rotate(${giro}deg) scale(${Math.min(cuadro, 1 / cuadro).toFixed(4)})` : giro === 180 ? 'rotate(180deg)' : '';
      p.vista.style.transform = `${this.encuadrar(p, cuadro)} ${deCostado} ${c.voltear ? 'scaleY(-1) ' : ''}${espejo ? 'scaleX(-1) ' : ''}${escala !== 1 ? `scale(${escala.toFixed(4)})` : ''}`.trim();
      // Cómo entra en su lugar: encajado (lo de siempre), llenándolo o en su tamaño real.
      if (!(p.vista instanceof HTMLCanvasElement)) {
        const vs = p.vista.style;
        const m = p.vista as HTMLVideoElement & HTMLImageElement;
        const nw = m.videoWidth || m.naturalWidth || 0;
        const nh = m.videoHeight || m.naturalHeight || 0;
        if (c.ajuste === 'real' && nw && nh) {
          const s = this.escena.clientWidth / this.salida.w;
          vs.objectFit = 'fill';
          vs.flex = 'none';
          vs.alignSelf = 'center';
          vs.width = `${(nw * s).toFixed(1)}px`;
          vs.height = `${(nh * s).toFixed(1)}px`;
        } else {
          vs.objectFit = c.ajuste === 'llenar' ? 'cover' : '';
          vs.flex = vs.alignSelf = vs.width = vs.height = '';
        }
      }
      if (color === 'blanco' && k < 1) fondos.push(`rgba(255,255,255,${(1 - k).toFixed(3)})`);
      p.velo.style.background = fondos.join(',');
    }
    if (!el) return; // un título o una imagen: nada más que hacer
    // El sonido.
    const k = enTurno ? factorFundido(c, t) : 0;
    const curva = c.curva ? gananciaCurva(c, tiempoFuente(c, Math.max(c.en, Math.min(t, finClip(c))))) : 1;
    const volClip = (c.vol !== undefined ? c.vol : 1) * curva * this.volumen * k;
    if (this.sonido.tiene(c.id)) {
      // Por Web Audio: el volumen de la pista, el ecualizador y los efectos van en su cadena.
      el.volume = 1;
      this.sonido.ajustarClip(c.id, c, p.pista, t, volClip);
    } else el.volume = Math.max(0, Math.min(1, volClip * (p.pista.vol !== undefined ? p.pista.vol : 1)));
    const sonando = this.sonando && !this.tapado;
    el.muted = !enTurno || !!c.mudo || !sonando || !!c.r || !!c.quieto;
    if (!p.listo) return;
    // El tiempo.
    const esperado = tiempoFuente(c, enTurno ? t : Math.max(c.en, Math.min(t, finClip(c))));
    const v = velDe(c);
    if (sonando && enTurno && !c.r && !c.quieto) {
      if (Math.abs(el.playbackRate - v) > 0.001) el.playbackRate = Math.max(0.0625, Math.min(16, v));
      if (Math.abs(el.currentTime - esperado) > TOLERANCIA) el.currentTime = esperado;
      if (el.paused) void el.play().catch(() => undefined);
      return;
    }
    if (!el.paused) el.pause();
    // En pausa, o al revés (cuadro a cuadro, no más de diez por segundo), o esperando su turno
    // en el primer cuadro.
    if (c.r && sonando && enTurno) {
      const ahora = performance.now();
      if (ahora - this.ultimoAlReves < 100) return;
      this.ultimoAlReves = ahora;
    }
    if (forzar || Math.abs(el.currentTime - esperado) > 0.04) {
      try {
        el.currentTime = esperado;
      } catch {
        /* todavía sin datos */
      }
    }
  }
}
