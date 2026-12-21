// BORDES, CLAVE DE COLOR Y LOS COLORES DE LA ÉPOCA, COMO CUENTAS SOBRE LOS PÍXELES (2026-12-11; JP:
// «bordes, croma y época: al programa»; docs/anfitrion.md, «Qué es del programa y qué del
// contenedor»). Son el significado de esos efectos, escrito una vez: lo usa el armado del video
// (componerCuadro.ts) y puede correr igual en el servidor. Hacen lo mismo que los filtros SVG con que
// el visor los imita (filtrosPrevia.ts), sobre RGBA de 8 bits, sin navegador.

/** Unos píxeles RGBA (como ImageData). */
export type Pixeles = { data: Uint8ClampedArray; width: number; height: number };

export type Epoca = 'cga' | 'ega' | 'colores256' | 'macbyn';

/** El ancho de la pantalla de cada época (como Montaje::PALETAS): da el tamaño de sus cuadritos. */
export const ANCHO_EPOCA_PIXEL: Record<Epoca, number> = { cga: 320, ega: 640, colores256: 640, macbyn: 512 };

export const esEpoca = (t: string): t is Epoca => t === 'cga' || t === 'ega' || t === 'colores256' || t === 'macbyn';

const recortar = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Bordes de colores sobre negro (como edgedetect=mode=colormix): el contorno, al doble. */
export function bordes(p: Pixeles): void {
  const { data, width: w, height: h } = p;
  const src = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        let s = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          const yy = y + dy < 0 ? 0 : y + dy >= h ? h - 1 : y + dy;
          for (let dx = -1; dx <= 1; dx += 1) {
            const xx = x + dx < 0 ? 0 : x + dx >= w ? w - 1 : x + dx;
            const v = src[(yy * w + xx) * 4 + c];
            s += dx === 0 && dy === 0 ? 8 * v : -v;
          }
        }
        data[i + c] = recortar(2 * s);
      }
    }
  }
}

/** Clave de color: lo muy verde se vuelve transparente (alfa = 1 + 2R − 4G + 2B, en 0..1). */
export function croma(p: Pixeles): void {
  const d = p.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = 255 + 2 * d[i] - 4 * d[i + 1] + 2 * d[i + 2];
    d[i + 3] = Math.min(d[i + 3], recortar(a));
  }
}

// Un valor de 0..255 llevado a uno de `n` niveles parejos (como feFuncX type="discrete").
const nivel = (v: number, n: number) => Math.round((Math.min(n - 1, Math.floor((v / 256) * n)) / (n - 1)) * 255);
const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Los pocos colores de la época. CGA: negro, cian, magenta y blanco según lo claro; EGA: 4 niveles
 *  por color; 256: 6 niveles; Mac: blanco y negro. (Los cuadritos de su pantalla, aparte.) */
export function epoca(p: Pixeles, t: Epoca): void {
  const d = p.data;
  const CGA = [
    [0, 0, 0],
    [0, 255, 255],
    [255, 0, 255],
    [255, 255, 255],
  ];
  for (let i = 0; i < d.length; i += 4) {
    if (t === 'cga') {
      const k = Math.min(3, Math.floor((luma(d[i], d[i + 1], d[i + 2]) / 256) * 4));
      [d[i], d[i + 1], d[i + 2]] = CGA[k];
    } else if (t === 'macbyn') {
      const v = luma(d[i], d[i + 1], d[i + 2]) >= 128 ? 255 : 0;
      d[i] = d[i + 1] = d[i + 2] = v;
    } else {
      const n = t === 'ega' ? 4 : 6;
      d[i] = nivel(d[i], n);
      d[i + 1] = nivel(d[i + 1], n);
      d[i + 2] = nivel(d[i + 2], n);
    }
  }
}
