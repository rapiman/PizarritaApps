// LOS TÍTULOS DEL EDITOR DE VIDEO, DIBUJADOS (2026-09-28; JP: fuente del texto «en este»; «ok que
// sea una imagen que se arma desde un texto»). El título sigue siendo texto (se escribe y se
// cambia como texto); lo que se ve en la vista previa y lo que va al render se dibuja con ESTA
// función, así que salen iguales: con cualquier fuente del fondo común (también woff2), negrita,
// cursiva, subrayado y alineación. Para el render se arma un PNG transparente del cuadro entero.
import { cargarFuentesComunes, familiaDe, fuenteLista } from '../../fuentesComunes';
import type { FuenteComun } from '../../fuentesComunes';
import type { Titulo } from './montajeVideo';

// La fuente de siempre (si nadie eligió): «Sin serifa» del fondo común, igual en todas partes.
let porDefecto: number | null = null;
export function recordarFuentes(l: FuenteComun[]) {
  porDefecto = l.find((f) => f.archivo === 'comun-liberation-sans.ttf')?.fuente ?? null;
}
const fuenteDe = (t: Titulo): number | null => t.fuente || porDefecto;

export function letraDe(t: Titulo, px: number): string {
  const id = fuenteDe(t);
  const familia = id ? `'${familiaDe(id)}', 'DejaVu Sans', sans-serif` : `'DejaVu Sans', sans-serif`;
  return `${t.cursiva ? 'italic ' : ''}${t.negrita === 0 ? 400 : 700} ${px.toFixed(1)}px ${familia}`;
}

// Que la fuente del título esté cargada antes de dibujar.
export async function tituloListo(t: Titulo): Promise<void> {
  recordarFuentes(await cargarFuentesComunes());
  await fuenteLista(fuenteDe(t), t.s.slice(0, 40) || 'Aa');
}

// Partir en renglones: los saltos que puso quien escribe y, si no cabe, entre palabras.
function renglones(g: CanvasRenderingContext2D, s: string, ancho: number): string[] {
  const out: string[] = [];
  for (const parrafo of s.split('\n')) {
    const palabras = parrafo.split(/(\s+)/);
    let linea = '';
    for (const p of palabras) {
      const prueba = linea + p;
      if (linea.trim() && g.measureText(prueba.trimEnd()).width > ancho) {
        out.push(linea.trimEnd());
        linea = p.trimStart();
      } else linea = prueba;
    }
    out.push(linea.trimEnd());
  }
  return out;
}

// Dibujar el título en un cuadro de w × h (transparente alrededor).
export function dibujarTitulo(g: CanvasRenderingContext2D, t: Titulo, w: number, h: number) {
  const px = Math.max(4, (t.tam || 0.08) * h);
  g.save();
  g.font = letraDe(t, px);
  g.textBaseline = 'alphabetic';
  const margenX = w * 0.05;
  const lineas = renglones(g, t.s, w - margenX * 2 - px);
  const paso = px * 1.15;
  const alto = paso * lineas.length;
  const y0 = t.donde === 'arriba' ? h * 0.05 : t.donde === 'centro' ? (h - alto) / 2 : h - alto - h * 0.06;
  const anchos = lineas.map((l) => g.measureText(l).width);
  const alinear = t.alinear || 'centro';
  const xDe = (a: number) => (alinear === 'izquierda' ? margenX : alinear === 'derecha' ? w - margenX - a : (w - a) / 2);
  if (t.fondo) {
    const pad = px * 0.3;
    const mayor = Math.max(...anchos, 1);
    const x = alinear === 'izquierda' ? margenX : alinear === 'derecha' ? w - margenX - mayor : (w - mayor) / 2;
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(x - pad, y0 - pad, mayor + pad * 2, alto + pad * 2);
  }
  const color = t.color || '#ffffff';
  const sombra = () => {
    if (t.fondo || t.sombra === 0) return;
    g.shadowColor = 'rgba(0,0,0,.6)';
    g.shadowOffsetX = g.shadowOffsetY = Math.max(1, h / 540);
    g.shadowBlur = Math.max(1, h / 270);
  };
  const sinSombra = () => {
    g.shadowColor = 'transparent';
  };
  const grueso = px * 0.12;
  lineas.forEach((l, i) => {
    const x = xDe(anchos[i]);
    const base = y0 + i * paso + px * 0.92;
    const raya = Math.max(1, px * 0.06);
    // El contorno va debajo de la letra (la mitad de su grosor queda afuera), con la sombra.
    if (t.contorno) {
      sombra();
      g.lineJoin = 'round';
      g.lineWidth = grueso;
      g.strokeStyle = t.contorno;
      g.strokeText(l, x, base);
      if (t.subrayado && anchos[i] > 0) g.strokeRect(x, base + px * 0.1, anchos[i], raya);
      sinSombra();
    } else sombra();
    g.fillStyle = color;
    g.fillText(l, x, base);
    if (t.subrayado && anchos[i] > 0) g.fillRect(x, base + px * 0.1, anchos[i], raya);
    sinSombra();
  });
  g.restore();
}

// DÓNDE QUEDA EL TEXTO (2026-09-28; JP: «el giro de un título no se hace a su centro»): el
// rectángulo que ocupa el título en el cuadro (fracciones), con un margen para el fondo, el contorno
// y la sombra. Con él, girar o agrandar un título es alrededor de su texto y no del cuadro: la
// vista previa pone ahí el centro del giro y el render manda solo ese pedazo, en ese lugar.
let medidor: CanvasRenderingContext2D | null = null;
export function cajaTitulo(t: Titulo, a: number): { x: number; y: number; w: number; h: number } {
  const h = 1000;
  const w = Math.max(1, Math.round(h * (a > 0 ? a : 16 / 9)));
  if (!medidor) medidor = document.createElement('canvas').getContext('2d');
  const g = medidor;
  if (!g) return { x: 0, y: 0, w: 1, h: 1 };
  const px = Math.max(4, (t.tam || 0.08) * h);
  g.font = letraDe(t, px);
  const margenX = w * 0.05;
  const lineas = renglones(g, t.s || ' ', w - margenX * 2 - px);
  const paso = px * 1.15;
  const alto = paso * lineas.length;
  const y0 = t.donde === 'arriba' ? h * 0.05 : t.donde === 'centro' ? (h - alto) / 2 : h - alto - h * 0.06;
  const mayor = Math.max(1, ...lineas.map((l) => g.measureText(l).width));
  const alinear = t.alinear || 'centro';
  const x0 = alinear === 'izquierda' ? margenX : alinear === 'derecha' ? w - margenX - mayor : (w - mayor) / 2;
  const m = px * 0.45;
  const xa = Math.max(0, x0 - m);
  const ya = Math.max(0, y0 - m);
  const xb = Math.min(w, x0 + mayor + m);
  const yb = Math.min(h, y0 + alto + m);
  return { x: xa / w, y: ya / h, w: Math.max(0.01, (xb - xa) / w), h: Math.max(0.01, (yb - ya) / h) };
}
