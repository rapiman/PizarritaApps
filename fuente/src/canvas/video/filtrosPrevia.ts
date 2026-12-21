// LOS EFECTOS QUE LA VISTA PREVIA IMITA CON FILTROS SVG (2026-09-28; JP: «1 dale»). CSS no tiene
// pixelar, bordes, clave de color ni paletas; SVG sí, y un filtro SVG se puede nombrar desde el
// `filter` de CSS de un <video> o una <img> (`url(#id)`), junto con los de siempre. Son
// imitaciones: el resultado (Montaje.php) usa pixelize, edgedetect, chromakey y paletteuse con la
// paleta de cada época y trama; aquí se parecen, no son iguales al píxel.

const NS = 'http://www.w3.org/2000/svg';
let defs: SVGDefsElement | null = null;
const hechos = new Set<string>();

function lugar(): SVGDefsElement {
  if (defs && defs.isConnected) return defs;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.style.width = '0';
  svg.style.height = '0';
  svg.style.pointerEvents = 'none';
  defs = document.createElementNS(NS, 'defs');
  svg.appendChild(defs);
  document.body.appendChild(svg);
  hechos.clear();
  return defs;
}

// Un filtro con su id y su contenido (se arma una sola vez).
function filtro(id: string, contenido: string): string {
  if (!hechos.has(id) || !document.getElementById(id)) {
    const f = document.createElementNS(NS, 'filter');
    f.setAttribute('id', id);
    f.setAttribute('x', '0');
    f.setAttribute('y', '0');
    f.setAttribute('width', '1');
    f.setAttribute('height', '1');
    f.setAttribute('color-interpolation-filters', 'sRGB');
    f.innerHTML = contenido;
    lugar().appendChild(f);
    hechos.add(id);
  }
  return `url(#${id})`;
}

// Cuadritos de `lado` px (en pantalla): se toma el punto del medio de cada cuadrito y se agranda.
function cuadritos(lado: number): string {
  const s = Math.max(2, Math.round(lado));
  const m = Math.floor(s / 2);
  return `<feFlood x="${m}" y="${m}" width="1" height="1"/><feComposite width="${s}" height="${s}"/><feTile result="rejilla"/><feComposite in="SourceGraphic" in2="rejilla" operator="in"/><feMorphology operator="dilate" radius="${m}"/>`;
}

export function filtroPixelar(ladoPantalla: number): string {
  const s = Math.max(2, Math.round(ladoPantalla));
  return filtro(`pzev-pix-${s}`, cuadritos(s));
}

// Bordes de colores sobre negro (como edgedetect=mode=colormix).
export function filtroBordes(): string {
  return filtro('pzev-bordes', '<feConvolveMatrix order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true"/><feComponentTransfer><feFuncR type="linear" slope="2"/><feFuncG type="linear" slope="2"/><feFuncB type="linear" slope="2"/></feComponentTransfer>');
}

// Clave de color: lo muy verde se vuelve transparente (alfa = 1 + 2R − 4G + 2B).
export function filtroCroma(): string {
  return filtro('pzev-croma', '<feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  2 -4 2 0 1"/>');
}

const LUMA = '<feColorMatrix type="matrix" values=".299 .587 .114 0 0  .299 .587 .114 0 0  .299 .587 .114 0 0  0 0 0 1 0"/>';
function tabla(r: string, g = r, b = r): string {
  return `<feComponentTransfer><feFuncR type="discrete" tableValues="${r}"/><feFuncG type="discrete" tableValues="${g}"/><feFuncB type="discrete" tableValues="${b}"/></feComponentTransfer>`;
}

// Los colores de la época: la pantalla de entonces (cuadritos del ancho de la época) y pocos colores.
// CGA: negro, cian, magenta y blanco según lo claro; EGA: 4 niveles por color; 256: 6 niveles;
// Mac: blanco y negro.
export function filtroEpoca(t: 'cga' | 'ega' | 'colores256' | 'macbyn', ladoPantalla: number): string {
  const s = Math.max(1, Math.round(ladoPantalla));
  const pix = s >= 2 ? cuadritos(s) : '';
  const color =
    t === 'cga'
      ? LUMA + tabla('0 0 1 1', '0 1 0 1', '0 1 1 1')
      : t === 'ega'
        ? tabla('0 .333 .667 1')
        : t === 'colores256'
          ? tabla('0 .2 .4 .6 .8 1')
          : LUMA + tabla('0 1');
  return filtro(`pzev-${t}-${s}`, pix + color);
}

// El ancho de la pantalla de cada época (como Montaje::PALETAS).
export const ANCHO_EPOCA: Record<string, number> = { cga: 320, ega: 640, colores256: 640, macbyn: 512 };
