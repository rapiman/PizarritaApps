// UNA ANIMACIÓN DE PIZARRANIMATOR DIBUJADA FUERA DE LA VISTA (2026-10-13, etapa 7; JP: exportar a GIF y
// MP4, y entrar a Director Cut como clip vivo «como los modelos 3D»).
//
// Para que salga IGUAL que en la pizarrita (huesos, flexibles, smart bones, estirar…), no se vuelve a
// programar el dibujo: se monta EL REPRODUCTOR (dibujo/reproductorAnimacion.tsx, 2026-12-21: el mismo armado
// del cuadro y el mismo lienzo que usa PizarrAnimator, sin el editor), en un cuadro fijo, dentro de un div
// escondido; para cada cuadro se le cambia el cuadro y se pasa su SVG a un canvas. Como `EscenaModelo`
// (modeloVideo.ts): `listo`, `cuadro(n)` para el video de verdad y `pintar(t)` para la vista previa de
// Director Cut (con los cuadros ya hechos guardados).
//
// Los datos de la animación los da el contenedor (`herramientas().animaciones`: Pizarrita los pide a su
// servidor) o vienen en el documento (`paquete`: la dirección del JSON, en el `.zip` de Director Cut fuera
// de Pizarrita). Antes se montaba el editor entero y él pedía todo a Pizarrita: afuera no se veía.

import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ReproductorAnimacion } from '../dibujo/reproductorAnimacion';
import { esPaqueteAnimacion, leerPaqueteAnimacion, type DatosAnimacion } from '../dibujo/paqueteAnimacion';
import { herramientas } from '../comun/herramientas';
import { configAnimacion } from '../dibujo/animadorComun';
import { leerLienzo } from '../dibujo/dibujoComun';

let escenas = 0;

export type OpcionesAnimacion = {
  /** Repetir mientras dure (Director Cut); sin esto se queda en el último cuadro. */
  bucle?: boolean;
  /** Fondo transparente; si no, `fondo` (o blanco). */
  transparente?: boolean;
  fondo?: string;
};

const esperarImagen = (url: string) =>
  new Promise<HTMLImageElement>((ok, mal) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error('svg'));
    img.src = url;
  });

export class EscenaAnimacion {
  readonly canvas: HTMLCanvasElement;
  readonly listo: Promise<void>;
  /** Cuadros por segundo y cuántos cuadros (de la config de la animación). */
  readonly cps: number;
  readonly cuadros: number;
  /** El tamaño del lienzo (el viewBox del dibujo), cuando ya está. */
  ancho = 0;
  alto = 0;
  op: OpcionesAnimacion;
  private host: HTMLDivElement;
  private root: Root;
  private hechos = new Map<string, HTMLImageElement>();
  /** 6b: las imágenes de la animación como data: (un SVG pasado a imagen no carga nada de afuera). */
  private datos = new Map<string, Promise<string>>();
  private pidiendo = false;
  private cerrado = false;
  private turno: Promise<unknown> = Promise.resolve();
  /** Para la vista previa: si ya se pudo dibujar algo. */
  cargado = false;

  /** Lo que se mira (cuando llegó). */
  private animacion: DatosAnimacion | null = null;

  constructor(
    private idea: number,
    private bolsa: number,
    private config: string | null,
    op: OpcionesAnimacion = {},
    /** La dirección del paquete de la animación, si viene en el documento (fuera de Pizarrita). */
    private paquete?: string,
  ) {
    this.canvas = document.createElement('canvas');
    this.op = op;
    const a = configAnimacion(config) || { cps: 12, cuadros: 24 };
    this.cps = a.cps;
    this.cuadros = a.cuadros;
    this.host = document.createElement('div');
    this.host.className = 'pa_fuera_de_vista';
    this.host.setAttribute('aria-hidden', 'true');
    Object.assign(this.host.style, { position: 'fixed', left: '-20000px', top: '0', width: '640px', pointerEvents: 'none', opacity: '0' });
    document.body.appendChild(this.host);
    // Con su prefijo: los `id` de React (useId: los recortes de una imagen doblada) no chocan con los de
    // la página ni con los de otra escena, que son otras raíces (2026-12-21).
    this.root = createRoot(this.host, { identifierPrefix: `esc${++escenas}-` });
    this.listo = new Promise<void>((ok) => {
      let hecho = false;
      const fin = () => {
        if (hecho) return;
        hecho = true;
        // 6: que el dibujo ya tenga algo pintado (a veces el aviso llega un momento antes que los trazos
        // en pantalla, y el primer cuadro salía vacío); a lo sumo 3 s más.
        const t0 = performance.now();
        const esperar = () => {
          const s = this.svg();
          if ((s && s.querySelector('path, image, text')) || performance.now() - t0 > 3000) seguir();
          else window.setTimeout(esperar, 100);
        };
        window.setTimeout(esperar, 50);
      };
      const seguir = () => {
        const svg = this.svg();
        const vb = svg?.viewBox?.baseVal;
        this.ancho = vb?.width || 400;
        this.alto = vb?.height || 300;
        ok();
      };
      // Si algo no avisa (una animación sin nada), igual se sigue a los 15 s.
      window.setTimeout(fin, 15000);
      void this.cargar().then((d) => {
        this.animacion = d;
        flushSync(() => this.montar(0));
        fin();
      });
    });
  }

  /** Los datos: del documento (`paquete`) o del contenedor. Sin ellos, una animación vacía. */
  private async cargar(): Promise<DatosAnimacion> {
    let pq: unknown = null;
    try {
      if (this.paquete) pq = await fetch(this.paquete).then((r) => (r.ok ? r.json() : null));
      else pq = (await herramientas().animaciones?.paquete(this.idea, this.bolsa, this.config)) ?? null;
    } catch {
      pq = null;
    }
    if (esPaqueteAnimacion(pq)) return leerPaqueteAnimacion(pq);
    return {
      anim: { cps: this.cps, cuadros: this.cuadros },
      lienzo: leerLienzo(this.config),
      capas: [],
      clavesTodas: new Map(),
      acciones: [],
      huesos: [],
      pegas: new Map(),
      trazos: [],
    };
  }

  private montar(cuadro: number) {
    if (!this.animacion) return;
    this.root.render(<ReproductorAnimacion datos={this.animacion} cuadro={cuadro} />);
  }

  private svg(): SVGSVGElement | null {
    return this.host.querySelector('svg.dibujo_lienzo');
  }

  /** El número de cuadro que toca en el segundo `t` (en bucle o quedándose en el último). */
  cuadroEn(t: number): number {
    const k = Math.floor(Math.max(0, t) * this.cps + 1e-6);
    return this.op.bucle === false ? Math.min(this.cuadros - 1, k) : k % this.cuadros;
  }

  /** La imagen de un cuadro (el SVG del dibujo en ese cuadro), a ese tamaño. De a uno por vez. */
  private imagen(n: number, w: number, h: number): Promise<HTMLImageElement> {
    const llave = `${n}:${w}x${h}`;
    const ya = this.hechos.get(llave);
    if (ya) return Promise.resolve(ya);
    const p = this.turno.then(async () => {
      const ya2 = this.hechos.get(llave);
      if (ya2) return ya2;
      flushSync(() => this.montar(n));
      const svg = this.svg();
      if (!svg) throw new Error('sin dibujo');
      const copia = svg.cloneNode(true) as SVGSVGElement;
      copia.setAttribute('width', String(w));
      copia.setAttribute('height', String(h));
      copia.removeAttribute('class');
      copia.removeAttribute('style');
      // Una imagen doblada son muchas <image> iguales (una por triángulo): la imagen va UNA vez, en <defs>,
      // y cada una pasa a ser un <use> de ella (si no, el SVG del cuadro llevaría la imagen cientos de veces).
      const NS = 'http://www.w3.org/2000/svg';
      const unicas = new Map<string, string>();
      let defs: SVGDefsElement | null = null;
      for (const im of [...copia.querySelectorAll('image')]) {
        const href = im.getAttribute('href') || '';
        if (!href) continue;
        const datos = href.startsWith('data:') ? href : await this.aDatos(href);
        const llaveIm = [href, im.getAttribute('x'), im.getAttribute('y'), im.getAttribute('width'), im.getAttribute('height'), im.getAttribute('preserveAspectRatio')].join('|');
        let id = unicas.get(llaveIm);
        if (!id) {
          id = `pz_im${unicas.size}`;
          unicas.set(llaveIm, id);
          if (!defs) {
            defs = document.createElementNS(NS, 'defs') as SVGDefsElement;
            copia.insertBefore(defs, copia.firstChild);
          }
          const base = im.cloneNode(false) as SVGImageElement;
          base.removeAttribute('transform');
          base.setAttribute('id', id);
          base.setAttribute('href', datos);
          defs.appendChild(base);
        }
        const uso = document.createElementNS(NS, 'use');
        uso.setAttribute('href', `#${id}`);
        const tf = im.getAttribute('transform');
        if (tf) uso.setAttribute('transform', tf);
        im.replaceWith(uso);
      }
      const texto = new XMLSerializer().serializeToString(copia);
      const url = URL.createObjectURL(new Blob([texto], { type: 'image/svg+xml' }));
      try {
        const img = await esperarImagen(url);
        this.hechos.set(llave, img);
        return img;
      } finally {
        URL.revokeObjectURL(url);
      }
    });
    this.turno = p.catch(() => undefined);
    return p;
  }

  private aDatos(url: string): Promise<string> {
    let p = this.datos.get(url);
    if (!p) {
      p = fetch(url, { credentials: 'same-origin' })
        .then((r) => r.blob())
        .then(
          (b) =>
            new Promise<string>((ok) => {
              const fr = new FileReader();
              fr.onload = () => ok(String(fr.result || ''));
              fr.onerror = () => ok('');
              fr.readAsDataURL(b);
            }),
        )
        .catch(() => '');
      this.datos.set(url, p);
    }
    return p;
  }

  /** Dónde va el dibujo dentro de un canvas de w × h: con su forma, centrado (sin deformarlo). */
  private encaje(w: number, h: number): { x: number; y: number; w: number; h: number } {
    const a = (this.ancho || 4) / (this.alto || 3);
    const ww = Math.min(w, h * a);
    const hh = ww / a;
    return { x: Math.round((w - ww) / 2), y: Math.round((h - hh) / 2), w: Math.max(1, Math.round(ww)), h: Math.max(1, Math.round(hh)) };
  }

  private dibujarEn(img: HTMLImageElement | null, w: number, h: number) {
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    const e = this.encaje(w, h);
    if (!this.op.transparente) {
      ctx.fillStyle = this.op.fondo || '#ffffff';
      ctx.fillRect(e.x, e.y, e.w, e.h);
    }
    if (img) ctx.drawImage(img, e.x, e.y, e.w, e.h);
  }

  /** El cuadro `n` en el canvas, a ese tamaño (para el video de verdad). */
  async cuadro(n: number, w: number, h: number): Promise<HTMLCanvasElement> {
    await this.listo;
    const e = this.encaje(w, h);
    const img = await this.imagen(n, e.w, e.h);
    this.dibujarEn(img, w, h);
    this.cargado = true;
    return this.canvas;
  }

  /** Vista previa (Director Cut): el cuadro del segundo `t`; si todavía no está hecho, el que haya y se pide. */
  pintar(t: number, w: number, h: number): void {
    if (this.cerrado || !w || !h) return;
    const n = this.cuadroEn(t);
    const e = this.encaje(w, h);
    const img = this.hechos.get(`${n}:${e.w}x${e.h}`) || null;
    if (img) {
      this.dibujarEn(img, w, h);
      this.cargado = true;
      return;
    }
    if (this.pidiendo) return;
    this.pidiendo = true;
    void this.listo
      .then(() => {
        const e2 = this.encaje(w, h);
        return this.imagen(n, e2.w, e2.h);
      })
      .then((im) => {
        if (!this.cerrado) {
          this.dibujarEn(im, w, h);
          this.cargado = true;
        }
      })
      .catch(() => undefined)
      .finally(() => {
        this.pidiendo = false;
      });
  }

  cerrar(): void {
    if (this.cerrado) return;
    this.cerrado = true;
    window.setTimeout(() => {
      this.root.unmount();
      this.host.remove();
    }, 0);
    this.hechos.clear();
  }
}

/** Una medida con el lado mayor `lado` y la forma del lienzo, en pares (lo piden los códecs). */
export function medidaDe(ancho: number, alto: number, lado: number): { w: number; h: number } {
  const par = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const k = lado / Math.max(1, ancho, alto);
  return { w: par(ancho * k), h: par(alto * k) };
}

/** Grabar los cuadros como video, en tiempo real (MediaRecorder sobre un canvas). Prefiere MP4 (Chrome
 *  y Safari lo graban); si el navegador solo sabe WebM, devuelve WebM (y quien llama lo convierte). */
export async function grabarAnimacion(lista: { lienzo: HTMLCanvasElement; ms: number }[]): Promise<{ blob: Blob; mp4: boolean } | null> {
  if (!lista.length || typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  // MP4 solo con H.264 (avc1): Chromium graba «video/mp4» con VP9 adentro, y eso no lo abren muchos
  // reproductores; en ese caso va WebM y el servidor lo pasa a H.264.
  const tipo = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!tipo) return null;
  const c = document.createElement('canvas');
  c.width = lista[0].lienzo.width;
  c.height = lista[0].lienzo.height;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const pintar = (l: HTMLCanvasElement) => {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(l, 0, 0);
  };
  pintar(lista[0].lienzo);
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: tipo, videoBitsPerSecond: 6_000_000 });
  const partes: Blob[] = [];
  rec.ondataavailable = (ev) => {
    if (ev.data.size) partes.push(ev.data);
  };
  const fin = new Promise<void>((ok) => {
    rec.onstop = () => ok();
  });
  const esperar = (ms: number) => new Promise<void>((ok) => window.setTimeout(ok, ms));
  rec.start(500);
  for (const f of lista) {
    pintar(f.lienzo);
    await esperar(Math.max(20, f.ms));
  }
  // El último cuadro un rato más: MediaRecorder a veces corta lo último.
  await esperar(Math.max(20, lista[lista.length - 1].ms));
  rec.stop();
  await fin;
  stream.getTracks().forEach((t) => t.stop());
  const mp4 = tipo.startsWith('video/mp4');
  return partes.length ? { blob: new Blob(partes, { type: mp4 ? 'video/mp4' : 'video/webm' }), mp4 } : null;
}

/** Bajar un archivo hecho en el navegador. */
export function bajarArchivo(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Un WebM a MP4 en el servidor (animacion_mp4.php, con la sesión). */
export async function webmAMp4(webm: Blob, nombre: string, sonido?: { archivo: string; retraso: number } | null): Promise<Blob | null> {
  const w = window as unknown as { sesion?: string };
  if (!w.sesion) return null;
  const fd = new FormData();
  fd.append('sesion', w.sesion);
  fd.append('nombre', nombre);
  fd.append('video', webm, 'animacion.webm');
  // 6: con el sonido de la animación (y desde qué segundo suena).
  if (sonido) {
    fd.append('sonido', sonido.archivo);
    fd.append('retraso', String(sonido.retraso));
  }
  try {
    const r = await fetch('animacion_mp4.php', { method: 'POST', body: fd, credentials: 'same-origin' });
    if (!r.ok) return null;
    return await r.blob();
  } catch {
    return null;
  }
}

// Para las pruebas (probar_moho.mjs): dibujar un cuadro de una animación sin abrirla.
if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__escenaAnimacion = EscenaAnimacion;
