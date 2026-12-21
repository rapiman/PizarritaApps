// EL CUADRO DE UN MONTAJE, PINTADO EN UN LIENZO (2026-12-10; JP: «armar el mp4 con WebCodecs»,
// «cuadro a cuadro»). Para armar el video cuando el contenedor no lo arma (armarMp4.ts): cada cuadro se
// pinta exacto en su instante, con las MISMAS reglas que el visor (previaVideo.ts), que arma el cuadro
// con elementos de la página. Lo que el visor hace con CSS, acá se hace con el lienzo:
//   · cada pista de video, en su orden, y en cada una el clip que entra encima del que sale;
//   · el lugar del clip (`caja`), el movimiento por puntos clave, la opacidad y los fundidos;
//   · las transiciones (corridas, recortes, máscaras, filtros) y los efectos de color, que el lienzo
//     entiende con la misma escritura que CSS (`ctx.filter`); espejo, girar, dar vuelta, Ken Burns,
//     viñeta, grano, VHS; pixelar, achicando y volviendo a agrandar;
//   · el encuadre y cómo entra en su lugar (encajado, llenando, en su tamaño real);
//   · títulos (la misma función que los dibuja para el render), imágenes, dibujos y modelos 3D.
// El cuadro de cada video sale exacto de su archivo, leído por el contenedor (`abrirVideo`), no de un <video>.
// Lo que el visor imita con filtros SVG (bordes, clave de color, los colores de la época) acá va con
// cuentas sobre los píxeles (efectosPixel.ts, 2026-12-11). No se aplican la estela, el eco de cuadros
// ni estabilizar.
import type { LectorVideo } from '../anfitrion/anfitrion';
import { ANCHO_EPOCA_PIXEL, bordes, croma, epoca, esEpoca, type Pixeles } from './efectosPixel';
import { avanceTransicion, cuadroEn, esCuadroACuadro, esImagen, estadoMov, finClip, pistaActiva, tiempoFuente } from './montajeVideo';
import type { Clip, Efecto, Lado, Pista, Proyecto, Transicion } from './montajeVideo';
import { cajaTitulo, dibujarTitulo, tituloListo } from './tituloVideo';
import { cargarCuadros, cuadrosDe, pintarHasta, pintarTrazos } from '../dibujo/dibujoTrazos';
import { EscenaModelo } from './modeloVideo';
import { EscenaAnimacion } from './animacionVideo';

type Lienzo = HTMLCanvasElement | OffscreenCanvas;
type G = CanvasRenderingContext2D;

function factorFundido(c: Clip, t: number): number {
  let k = 1;
  const dentro = t - c.en;
  const falta = finClip(c) - t;
  if (c.entra && c.entra.d > 0 && dentro < c.entra.d) k = Math.min(k, Math.max(0, dentro / c.entra.d));
  if (c.sale && c.sale.d > 0 && falta < c.sale.d) k = Math.min(k, Math.max(0, falta / c.sale.d));
  return k;
}
function colorFundido(c: Clip, t: number): string {
  const fundido = c.entra && t - c.en < c.entra.d ? c.entra : c.sale;
  return fundido?.color || 'negro';
}
function efectosEn(c: Clip, t: number): Efecto[] {
  if (!c.efectos) return [];
  const d = t - c.en;
  return c.efectos.filter((e) => d >= (e.desde || 0) - 0.001 && (e.dura === undefined || d < (e.desde || 0) + e.dura));
}

// CÓMO SE VE UNA TRANSICIÓN a mitad de camino, como en el visor (aspectoTransicion), pero dicho en
// cosas que el lienzo sabe hacer.
interface Aspecto {
  opacidad?: number;
  filtro?: string;
  /** Corrida en fracciones de su lugar, y escala alrededor del centro. */
  correr?: { x: number; y: number };
  escala?: { x: number; y: number };
  /** Recorte o máscara, en coordenadas de su lugar (ancho w, alto h). */
  recortar?: (g: G, w: number, h: number) => void;
}
function aspectoTransicion(tr: Transicion, q: number, entra: boolean): Aspecto {
  const lado: Lado = tr.lado || 'izq';
  const correr = (k: number) => (lado === 'izq' ? { x: k, y: 0 } : lado === 'der' ? { x: -k, y: 0 } : lado === 'arriba' ? { x: 0, y: k } : { x: 0, y: -k });
  // Lo que entra se va mostrando desde un lado (inset del visor).
  const desdeLado = (k: number) => (g: G, w: number, h: number) => {
    g.beginPath();
    if (lado === 'izq') g.rect(w * (1 - k), 0, w * k, h);
    else if (lado === 'der') g.rect(0, 0, w * k, h);
    else if (lado === 'arriba') g.rect(0, h * (1 - k), w, h * k);
    else g.rect(0, 0, w, h * k);
    g.clip();
  };
  switch (tr.t) {
    case 'negro':
    case 'blanco':
    case 'grises':
      if (entra) return q < 0.5 ? { opacidad: 0 } : { filtro: tr.t === 'negro' ? `brightness(${(2 * q - 1).toFixed(3)})` : tr.t === 'grises' ? `grayscale(${(2 - 2 * q).toFixed(3)})` : '', opacidad: tr.t === 'blanco' ? 2 * q - 1 : 1 };
      return q < 0.5 ? { filtro: tr.t === 'negro' ? `brightness(${(1 - 2 * q).toFixed(3)})` : tr.t === 'grises' ? `grayscale(${(2 * q).toFixed(3)})` : `brightness(${(1 + 4 * q).toFixed(3)})` } : {};
    case 'cortina':
    case 'revelar':
    case 'viento':
      return entra ? { recortar: desdeLado(q) } : {};
    case 'deslizar':
      return entra ? { correr: correr(-(1 - q)) } : { correr: correr(q) };
    case 'cubrir':
      return entra ? { correr: correr(-(1 - q)) } : {};
    case 'persiana':
    case 'rebanadas':
      return entra
        ? {
            recortar: (g, w, h) => {
              g.beginPath();
              const vertical = lado === 'arriba' || lado === 'abajo';
              for (let i = 0; i < 10; i += 1) {
                if (vertical) g.rect((i / 10) * w, 0, (q / 10) * w, h);
                else g.rect(0, (i / 10) * h, w, (q / 10) * h);
              }
              g.clip();
            },
          }
        : {};
    case 'iris':
      return entra
        ? {
            recortar: (g, w, h) => {
              g.beginPath();
              g.arc(w / 2, h / 2, q * 0.75 * Math.hypot(w, h) / Math.SQRT2, 0, Math.PI * 2);
              g.clip();
            },
          }
        : {};
    case 'reloj':
      return entra
        ? {
            recortar: (g, w, h) => {
              g.beginPath();
              g.moveTo(w / 2, h / 2);
              g.arc(w / 2, h / 2, Math.hypot(w, h), -Math.PI / 2, -Math.PI / 2 + q * Math.PI * 2);
              g.closePath();
              g.clip();
            },
          }
        : {};
    case 'diagonal':
      return entra
        ? {
            recortar: (g, w, h) => {
              g.beginPath();
              g.moveTo(0, 0);
              g.lineTo(w * q * 2, 0);
              g.lineTo(0, h * q * 2);
              g.closePath();
              g.clip();
            },
          }
        : {};
    case 'apretar':
      return entra ? { escala: { x: Math.max(0.001, q), y: 1 } } : {};
    case 'acercar':
      return entra ? { escala: { x: 0.3 + 0.7 * q, y: 0.3 + 0.7 * q }, opacidad: q } : {};
    case 'desenfoque':
      return entra ? { opacidad: q, filtro: `blur(${((1 - q) * 8).toFixed(1)}px)` } : { filtro: `blur(${(q * 8).toFixed(1)}px)` };
    case 'parpadeo':
      return entra ? { opacidad: Math.floor(q * 8) % 2 === 0 ? 0 : 1 } : {};
    default:
      return entra ? { opacidad: q } : {};
  }
}

/** Un lienzo de la medida pedida (en un hilo aparte no hay `document`). */
function lienzo(w: number, h: number): Lienzo {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}
const ctx2d = (c: Lienzo) => c.getContext('2d') as G | null;

/** El grano: un ruido fijo, pintado una vez. */
let grano: Lienzo | null = null;
function ruido(): Lienzo {
  if (grano) return grano;
  const c = lienzo(160, 160);
  const g = ctx2d(c);
  if (g) {
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 90;
    }
    g.putImageData(img, 0, 0);
  }
  grano = c;
  return c;
}

type Fuente = { ancho: number; alto: number; pintable: CanvasImageSource };

export type OpcionesCompositor = {
  /** El contenido de un archivo del proyecto (por su `f`), para leer sus cuadros. */
  leer: (f: string) => Promise<Blob | null>;
  /** Abrir un video para leer sus cuadros: es del contenedor (comun/herramientas.ts). Sin esto, los
   *  clips de video no se pintan. */
  abrirVideo?: (contenido: Blob) => Promise<LectorVideo | null>;
};

/** Pinta los cuadros de un proyecto. Se crea una vez por video que se arma; `cerrar` al terminar. */
export class Compositor {
  readonly ancho: number;
  readonly alto: number;
  readonly lienzo: Lienzo;
  private pr: Proyecto;
  private op: OpcionesCompositor;
  private videos = new Map<string, Promise<LectorVideo | null>>();
  private imagenes = new Map<string, Promise<ImageBitmap | null>>();
  private modelos = new Map<string, EscenaModelo | null>();
  // Las animaciones de PizarrAnimator, una escena por clip (cada uno con su bucle y su fondo).
  private animaciones = new Map<Clip, EscenaAnimacion>();
  private aux: Lienzo;

  constructor(pr: Proyecto, ancho: number, alto: number, op: OpcionesCompositor) {
    this.pr = pr;
    this.ancho = Math.max(2, Math.round(ancho / 2) * 2);
    this.alto = Math.max(2, Math.round(alto / 2) * 2);
    this.lienzo = lienzo(this.ancho, this.alto);
    this.aux = lienzo(this.ancho, this.alto);
    this.op = op;
  }

  /** Deja listo lo que no depende del instante: las fuentes de los títulos y los trazos de los dibujos. */
  async preparar(): Promise<void> {
    const esperas: Promise<unknown>[] = [];
    for (const p of this.pr.pistas) {
      if (p.tipo !== 'video') continue;
      for (const c of p.clips) {
        if (c.texto) esperas.push(tituloListo(c.texto).catch(() => undefined));
        if (c.dibujo && esCuadroACuadro(c.dibujo)) esperas.push(cargarCuadros(c.dibujo, c.f).catch(() => null));
      }
    }
    await Promise.all(esperas);
  }

  cerrar(): void {
    for (const v of this.videos.values()) void v.then((x) => x?.cerrar()).catch(() => undefined);
    for (const m of this.modelos.values()) m?.cerrar();
    for (const a of this.animaciones.values()) a.cerrar();
    this.animaciones.clear();
    for (const i of this.imagenes.values()) void i.then((b) => b?.close()).catch(() => undefined);
    this.videos.clear();
    this.modelos.clear();
    this.imagenes.clear();
  }

  private video(f: string) {
    let v = this.videos.get(f);
    if (!v) {
      const abrir = this.op.abrirVideo;
      v = abrir
        ? this.op
            .leer(f)
            .then((blob) => (blob ? abrir(blob) : null))
            .catch(() => null)
        : Promise.resolve(null);
      this.videos.set(f, v);
    }
    return v;
  }

  private imagen(f: string) {
    let i = this.imagenes.get(f);
    if (!i) {
      i = this.op
        .leer(f)
        .then((b) => (b ? createImageBitmap(b) : null))
        .catch(() => null);
      this.imagenes.set(f, i);
    }
    return i;
  }

  /** Lo que se ve de un clip en el instante `t`, en su lugar de `w`×`h`, o null si no hay nada. */
  private async fuente(c: Clip, t: number, w: number, h: number): Promise<Fuente | null> {
    if (c.texto) {
      const cv = lienzo(w, h);
      const g = ctx2d(cv);
      if (!g) return null;
      dibujarTitulo(g, c.texto, w, h);
      return { ancho: w, alto: h, pintable: cv };
    }
    if (c.modelo && c.f) {
      let esc = this.modelos.get(c.f);
      if (esc === undefined) {
        try {
          esc = new EscenaModelo(c.f, c.modelo);
          await esc.listo;
        } catch {
          esc = null;
        }
        this.modelos.set(c.f, esc);
      }
      if (!esc) return null;
      esc.cfg = c.modelo;
      esc.pintar(t - c.en + (c.a || 0), w, h);
      return { ancho: w, alto: h, pintable: esc.canvas };
    }
    if (c.dibujo && (c.dibujo.trazar || esCuadroACuadro(c.dibujo))) {
      const d = c.dibujo;
      const tl = Math.max(0, t - c.en);
      const cuadros = esCuadroACuadro(d) ? cuadrosDe(d, c.f) : null;
      const cv = lienzo(w, h);
      const g = ctx2d(cv);
      if (!g) return null;
      const s = Math.min(w / d.a, h);
      g.translate((w - d.a * s) / 2, (h - s) / 2);
      if (cuadros) pintarTrazos(g, cuadros[cuadroEn(d, tl, cuadros.length)] || [], d.a * s, s);
      else pintarHasta(g, d.t, d.a * s, s, d.trazar ? tl / d.trazar : 1);
      return { ancho: w, alto: h, pintable: cv };
    }
    // Una animación de PizarrAnimator: la dibuja el reproductor (animacionVideo.tsx), con los datos del
    // contenedor (en Pizarrita) o con su paquete del documento (afuera: `animacion.paquete`).
    if (c.animacion) {
      const a = c.animacion;
      let esc = this.animaciones.get(c);
      if (!esc) {
        esc = new EscenaAnimacion(a.idea, a.bolsa, a.config ?? null, { bucle: !a.sinBucle, transparente: !a.conFondo }, a.paquete);
        this.animaciones.set(c, esc);
      }
      const cv = await esc.cuadro(esc.cuadroEn(t - c.en + (c.a || 0)), w, h);
      return { ancho: w, alto: h, pintable: cv };
    }
    if (esImagen(c.f)) {
      const b = await this.imagen(c.f);
      return b ? { ancho: b.width, alto: b.height, pintable: b } : null;
    }
    const v = await this.video(c.f);
    if (!v) return null;
    const cuadro = await v.cuadro(Math.max(0, tiempoFuente(c, Math.max(c.en, Math.min(t, finClip(c) - 1e-6)))));
    return cuadro ? { ancho: cuadro.width, alto: cuadro.height, pintable: cuadro } : null;
  }

  /** Pinta el cuadro del instante `t` y devuelve el lienzo (el mismo cada vez). */
  async cuadro(t: number): Promise<Lienzo> {
    const W = this.ancho;
    const H = this.alto;
    const g = ctx2d(this.lienzo);
    if (!g) return this.lienzo;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.filter = 'none';
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    // Lo que se ve ahora, en el orden del visor: la pista (capa) y, adentro, el orden de sus clips.
    const turnos: { c: Clip; p: Pista; z: number }[] = [];
    let capa = 0;
    for (const p of this.pr.pistas) {
      capa += 1;
      if (p.tipo !== 'video' || !pistaActiva(this.pr, p)) continue;
      p.clips.forEach((c, i) => {
        if (t >= c.en - 0.001 && t < finClip(c) - 0.001) turnos.push({ c, p, z: capa * 1000 + i });
      });
    }
    turnos.sort((a, b) => a.z - b.z);
    for (const { c, p } of turnos) await this.pintarClip(g, c, p, t);
    return this.lienzo;
  }

  private async pintarClip(g: G, c: Clip, p: Pista, t: number): Promise<void> {
    const W = this.ancho;
    const H = this.alto;
    const bx = c.caja ? c.caja.x * W : 0;
    const by = c.caja ? c.caja.y * H : 0;
    const bw = Math.max(1, Math.round(c.caja ? c.caja.w * W : W));
    const bh = Math.max(1, Math.round(c.caja ? c.caja.h * H : H));
    const f = await this.fuente(c, t, bw, bh);
    if (!f) return;

    // La transición: la de este clip si está entrando, o la del que entra encima si este sale.
    let asp: Aspecto = {};
    const qEntra = avanceTransicion(c, t);
    if (qEntra !== null && c.trans) asp = aspectoTransicion(c.trans, qEntra, true);
    else {
      const sig = p.clips.find((n) => n.trans && n.en > c.en && n.en < finClip(c) && t >= n.en && t < n.en + n.trans.d);
      if (sig && sig.trans) asp = aspectoTransicion(sig.trans, (t - sig.en) / sig.trans.d, false);
    }
    const mv = c.mov ? estadoMov(c.mov, Math.max(0, Math.min(t, finClip(c))) - c.en) : null;
    const k = factorFundido(c, t);
    const color = colorFundido(c, t);
    const op = c.op !== undefined ? c.op : 1;
    const alfa = (color === 'nada' ? op * k : op) * (asp.opacidad !== undefined ? Math.max(0, Math.min(1, asp.opacidad)) : 1) * (mv ? Math.max(0, Math.min(1, mv.o)) : 1);
    if (alfa <= 0.001) return;

    // Los filtros y los arreglos de la vista (como `p.vista.style` del visor).
    const filtros: string[] = [];
    if (color === 'negro' && k < 1) filtros.push(`brightness(${k.toFixed(3)})`);
    if (asp.filtro) filtros.push(asp.filtro);
    let espejo = false;
    let escalaKb = 1;
    let pixel = 0;
    const velos: ((g: G, w: number, h: number) => void)[] = [];
    // Bordes, clave de color y época: cuentas sobre los píxeles de la vista (efectosPixel.ts).
    const pixeles: ((p: Pixeles) => void)[] = [];
    for (const e of efectosEn(c, t)) {
      const q = e.p !== undefined ? e.p : 1;
      if (e.t === 'byn') filtros.push(`grayscale(${q})`);
      else if (e.t === 'sepia') filtros.push(`sepia(${q})`);
      else if (e.t === 'negativo') filtros.push(`invert(${q})`);
      else if (e.t === 'brillo') filtros.push(`brightness(${(0.4 + q * 1.2).toFixed(2)})`);
      else if (e.t === 'contraste') filtros.push(`contrast(${(0.4 + q * 1.2).toFixed(2)})`);
      else if (e.t === 'saturacion') filtros.push(`saturate(${(q * 2).toFixed(2)})`);
      else if (e.t === 'desenfoque') filtros.push(`blur(${Math.round((1 + q * 7) * (H / 360))}px)`);
      else if (e.t === 'espejo') espejo = true;
      else if (e.t === 'pixelar') pixel = (4 + q * 28) * (bh / Math.max(1, f.alto));
      else if (e.t === 'bordes') pixeles.push(bordes);
      else if (e.t === 'croma') pixeles.push(croma);
      else if (esEpoca(e.t)) {
        const ep = e.t;
        pixeles.push((p) => epoca(p, ep));
        // La pantalla de entonces: cuadritos del ancho de la época.
        pixel = Math.max(pixel, W / ANCHO_EPOCA_PIXEL[ep]);
      }
      else if (e.t === 'antiguo') filtros.push('sepia(.45) contrast(1.1) brightness(.95)');
      else if (e.t === 'procesado') filtros.push('saturate(1.5) hue-rotate(15deg) contrast(1.2)');
      else if (e.t === 'fuerte') filtros.push('contrast(1.5) saturate(1.25)');
      else if (e.t === 'vineta')
        velos.push((v, w, h) => {
          const r = v.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
          r.addColorStop(0.45, 'rgba(0,0,0,0)');
          r.addColorStop(1, `rgba(0,0,0,${(0.4 + q * 0.5).toFixed(2)})`);
          v.fillStyle = r;
          v.fillRect(0, 0, w, h);
        });
      else if (e.t === 'grano')
        velos.push((v, w, h) => {
          const pat = v.createPattern(ruido() as CanvasImageSource, 'repeat');
          if (!pat) return;
          v.fillStyle = pat;
          v.fillRect(0, 0, w, h);
        });
      else if (e.t === 'kenburns') {
        const d0 = e.desde || 0;
        const largo = (e.dura !== undefined ? e.dura : finClip(c) - c.en - d0) || 1;
        escalaKb = 1 + (0.05 + q * 0.35) * Math.max(0, Math.min(1, (t - c.en - d0) / largo));
      } else if (e.t === 'vhs') {
        filtros.push('contrast(1.15) saturate(1.35) hue-rotate(-8deg)');
        velos.push((v, w, h) => {
          v.fillStyle = 'rgba(0,0,0,.28)';
          for (let y = 0; y < h; y += 3) v.fillRect(0, y, w, 1);
        });
      }
    }
    if (color === 'blanco' && k < 1)
      velos.push((v, w, h) => {
        v.fillStyle = `rgba(255,255,255,${(1 - k).toFixed(3)})`;
        v.fillRect(0, 0, w, h);
      });

    g.save();
    g.globalAlpha = alfa;
    // El lugar del clip, con el movimiento y la corrida de la transición (como `wrap.style.transform`).
    g.translate(bx, by);
    const origen = (() => {
      if (mv && c.texto && !c.caja) {
        const ct = cajaTitulo(c.texto, W / Math.max(1, H));
        return { x: (ct.x + ct.w / 2) * bw, y: (ct.y + ct.h / 2) * bh };
      }
      return { x: bw / 2, y: bh / 2 };
    })();
    g.translate(origen.x, origen.y);
    if (asp.correr) g.translate(asp.correr.x * bw, asp.correr.y * bh);
    if (asp.escala) g.scale(asp.escala.x, asp.escala.y);
    if (mv) {
      g.translate(mv.x * W, mv.y * H);
      g.rotate((mv.r * Math.PI) / 180);
      g.scale(Math.max(0.01, mv.s), Math.max(0.01, mv.s));
    }
    g.translate(-origen.x, -origen.y);
    asp.recortar?.(g, bw, bh);
    // Todo lo que pinta la vista queda dentro de su lugar.
    g.beginPath();
    g.rect(0, 0, bw, bh);
    g.clip();

    // La vista: encajada, llenando o en su tamaño real, con el encuadre, el giro y los espejos.
    const giro = c.giro || 0;
    let nw = f.ancho;
    let nh = f.alto;
    const deCostado = giro === 90 || giro === 270;
    if (deCostado) [nw, nh] = [nh, nw];
    let s = c.ajuste === 'llenar' ? Math.max(bw / nw, bh / nh) : c.ajuste === 'real' && !c.texto ? 1 : Math.min(bw / nw, bh / nh);
    if (c.texto || (c.dibujo && (c.dibujo.trazar || esCuadroACuadro(c.dibujo))) || (c.modelo && c.f)) s = 1; // ya vienen de la medida del lugar
    const e = c.encuadre;
    let zoom = 1;
    let cx = 0;
    let cy = 0;
    if (e && e.z > 0 && e.z < 0.999) {
      // El centro del recorte, al centro del lugar (sobre la imagen ya encajada).
      const iw = nw * Math.min(bw / nw, bh / nh);
      const ih = nh * Math.min(bw / nw, bh / nh);
      cx = (bw - iw) / 2 + (e.x + e.z / 2) * iw - bw / 2;
      cy = (bh - ih) / 2 + (e.y + e.z / 2) * ih - bh / 2;
      zoom = 1 / e.z;
    }
    g.translate(bw / 2, bh / 2);
    if (zoom !== 1) {
      g.translate(-cx * zoom, -cy * zoom);
      g.scale(zoom, zoom);
    }
    if (giro) g.rotate((giro * Math.PI) / 180);
    if (c.voltear) g.scale(1, -1);
    if (espejo) g.scale(-1, 1);
    if (escalaKb !== 1) g.scale(escalaKb, escalaKb);
    g.filter = filtros.length ? filtros.join(' ') : 'none';
    const dw = f.ancho * s;
    const dh = f.alto * s;
    // Con efectos de píxel: una copia del tamaño en que se ve (o de los cuadritos, si se pixela).
    let copia: Lienzo | null = null;
    if (pixeles.length) {
      const tw = Math.max(1, Math.min(2 * W, Math.round(pixel > 1.5 ? dw / pixel : dw)));
      const th = Math.max(1, Math.min(2 * H, Math.round(pixel > 1.5 ? dh / pixel : dh)));
      const c2 = lienzo(tw, th);
      const t2 = ctx2d(c2);
      if (t2) {
        t2.drawImage(f.pintable, 0, 0, tw, th);
        const px = t2.getImageData(0, 0, tw, th);
        for (const op of pixeles) op(px);
        t2.putImageData(px, 0, 0);
        copia = c2;
      }
    }
    if (copia) {
      g.imageSmoothingEnabled = !(pixel > 1.5);
      g.drawImage(copia as CanvasImageSource, -dw / 2, -dh / 2, dw, dh);
      g.imageSmoothingEnabled = true;
    } else if (pixel > 1.5) {
      // Pixelar: se achica y se vuelve a agrandar sin suavizar.
      const pw = Math.max(1, Math.round(dw / pixel));
      const ph = Math.max(1, Math.round(dh / pixel));
      const a = ctx2d(this.aux);
      if (a) {
        a.setTransform(1, 0, 0, 1, 0, 0);
        a.clearRect(0, 0, pw, ph);
        a.imageSmoothingEnabled = true;
        a.drawImage(f.pintable, 0, 0, pw, ph);
        g.imageSmoothingEnabled = false;
        g.drawImage(this.aux as CanvasImageSource, 0, 0, pw, ph, -dw / 2, -dh / 2, dw, dh);
        g.imageSmoothingEnabled = true;
      }
    } else g.drawImage(f.pintable, -dw / 2, -dh / 2, dw, dh);
    g.restore();

    // Los velos (viñeta, grano, VHS, el fundido a blanco): encima de la vista, en su lugar.
    if (velos.length) {
      g.save();
      g.globalAlpha = alfa;
      g.translate(bx, by);
      g.beginPath();
      g.rect(0, 0, bw, bh);
      g.clip();
      for (const v of velos) v(g, bw, bh);
      g.restore();
    }
  }
}
