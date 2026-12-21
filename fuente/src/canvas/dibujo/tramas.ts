// LAS TRAMAS DE MACPAINT (2026-09-29, JP: «en el 6, tramas de 1 bit… si se puede, sí»): además de
// los colores, un trazo se puede pintar con una trama de 8×8 (ladrillos, diagonales, puntos…).
// El color del trazo se guarda como `trama:<n>` (entra en los 9 caracteres de `trazos.color`) y al
// pintarlo es `url(#pz-trama-<n>)`: un <pattern> de un <svg> escondido que se pone una sola vez en
// la página. Negro sobre blanco, como MacPaint. Lo que no sabe de tramas (el dibujo que arma un
// video en el servidor, lo que se baja) lo pinta de negro.
// Cada trama: 8 filas de 8 bits en hexadecimal (el bit alto es el pixel de la izquierda).
export const TRAMAS: [string, string][] = [
  ['aa55aa55aa55aa55', 'Gris'],
  ['8822882288228822', 'Gris claro'],
  ['77dd77dd77dd77dd', 'Gris oscuro'],
  ['ff808080ff080808', 'Ladrillos'],
  ['0102040810204080', 'Diagonal'],
  ['8040201008040201', 'Diagonal al revés'],
  ['ff888888ff888888', 'Cuadriculado'],
  ['8000080080000800', 'Puntos'],
  ['ff00ff00ff00ff00', 'Rayas'],
  ['8080413e080814e3', 'Escamas'],
];

const PREFIJO = 'trama:';
export function esTrama(c: string | null | undefined): boolean {
  return typeof c === 'string' && c.startsWith(PREFIJO);
}
function numeroDe(c: string): number {
  const n = Number(c.slice(PREFIJO.length));
  return Number.isInteger(n) && n >= 0 && n < TRAMAS.length ? n : 0;
}
export function colorDeTrama(n: number): string {
  return PREFIJO + n;
}

function rects(hexa: string): string {
  let r = '';
  for (let y = 0; y < 8; y++) {
    const fila = parseInt(hexa.slice(2 * y, 2 * y + 2), 16);
    for (let x = 0; x < 8; x++) if (fila & (0x80 >> x)) r += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  return r;
}

let puestas = false;
function asegurarTramas(): void {
  if (puestas || typeof document === 'undefined') return;
  puestas = true;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.innerHTML =
    '<defs>' +
    TRAMAS.map(
      ([h], i) =>
        `<pattern id="pz-trama-${i}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#ffffff"/><g fill="#000000" shape-rendering="crispEdges">${rects(h)}</g></pattern>`,
    ).join('') +
    '</defs>';
  document.body.appendChild(svg);
}

// Lo que va en `fill` de un trazo: el color tal cual, o la trama.
export function pinturaDe(c: string): string {
  if (!esTrama(c)) return c;
  asegurarTramas();
  return `url(#pz-trama-${numeroDe(c)})`;
}

// Para un cuadro de la paleta (CSS): la trama como imagen.
export function fondoDeTrama(c: string): string {
  const h = TRAMAS[numeroDe(c)][0];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" shape-rendering="crispEdges"><rect width="8" height="8" fill="#ffffff"/><g fill="#000000">${rects(h)}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
