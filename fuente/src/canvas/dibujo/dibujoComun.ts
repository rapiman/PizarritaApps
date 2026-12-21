// LO DEL DIBUJO QUE SE LEE SIN DIBUJAR (2026-10-21, PLAN-CONSOLIDACION §13.2): los tipos (trazo,
// lienzo, herramienta, forma de la punta), los valores por defecto y los `leer*`, que usan la
// esquina de agrandar, el tablero, la barra de herramientas y los archivos. Viven acá para que
// importarlos no traiga Dibujo.tsx (perfect-freehand, curvas, animador) a la entrada: el dibujo
// es un trozo aparte. Dibujo.tsx re-exporta todo esto.
import type { Mat } from './animador';

export type EstiloCapa = { alfa?: number; filtro?: string; copias?: { m: Mat; alfa: number }[]; sinOriginal?: boolean; mascara?: string; enMascara?: string };

export interface TrazoData {
  trazo: number;
  color?: string | null;
  grosor?: number | string | null;
  puntos?: string | number[][] | null; // jsonb: llega como texto JSON
  // La punta (2026-09-23): vacía o NULL es la redonda de siempre. Ver `FormaTrazo`.
  forma?: string | null;
  // La curva (2026-10-04, curvas.ts): pocos puntos de control con manijas. `puntos` queda como el
  // original. Sin curva (trazos de antes, de la terminal, escalados) se calcula al vuelo.
  curva?: unknown;
  version?: number;
  // En una respuesta incremental, 0 = este trazo se borro (viene sin puntos: el
  // cliente solo necesita el id para sacarlo de pantalla).
  vive?: number | string;
  autor_trazo?: number;
  nombre_autor?: string;
  // PizarrAnimator (2026-10-05, animador.ts): la capa (null = la de más abajo) y la pieza (la
  // identidad que sigue al trazo cuando se edita; sin pieza, el trazo mismo).
  capa?: number | string | null;
  pieza?: number | string | null;
  // 6a (como Moho): el color del relleno, parte del trazo (null = sin relleno). Grosor 0 = sin línea.
  relleno?: string | null;
  // Solo para pintar (no se guarda): una imagen doblada por los huesos, los puntos de su malla ya
  // corridos (`verticesDeImagen`, en el mismo orden).
  malla?: number[][] | null;
}

// El lienzo (la hoja) se mide en PIXELES: mide lo que mide. Los puntos y el
// grosor van en esos mismos pixeles, y la tarjeta nace del ancho de la hoja, asi
// que a tamano natural un pixel de la hoja es un pixel en pantalla — y el grosor
// que dice la barra es el que se dibuja.
//
// Antes la hoja era una fraccion del ancho de la tarjeta (ancho 1 = "toda la
// tarjeta"). Se veia bien, pero mentia: la barra decia 17 y sobre una tarjeta de
// 300 px se dibujaban unos 5.
//
// Estirar la hoja agrega pixeles; el ancho de la tarjeta (w/wp) sigue siendo el
// zoom, como en cualquier idea.

export interface Lienzo {
  ancho: number;
  alto: number;
}

export type Herramienta =
  | 'lapiz'
  | 'goma'
  | 'relleno'
  | 'recta'
  | 'flecha'
  | 'rectangulo'
  | 'elipse'
  | 'marcador'
  | 'poligono'
  | 'seleccionar'
  | 'texto'
  // `puntos` (2026-10-04, curvas.ts): se toca un trazo y se ven los puntos de su curva y sus
  // manijas; arrastrarlos cambia la curva (el original no se toca). Doble toque en un punto: suave
  // ↔ esquina. «Volver al original» rehace la curva desde el trazo original.
  | 'puntos';

export interface TextoDeTrazo {
  texto: string;
  x: number;
  y: number;
}

export function leerTexto(t: TrazoData): TextoDeTrazo | null {
  let v: unknown = t.puntos;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as TextoDeTrazo).texto === 'string') {
    const o = v as TextoDeTrazo;
    return { texto: o.texto, x: Number(o.x) || 0, y: Number(o.y) || 0 };
  }
  return null;
}

export const LIENZO_DEFECTO: Lienzo = { ancho: 800, alto: 600 };
// Una hoja mas chica que esto no es una hoja.
export const LIENZO_MINIMO = 40;

export const GROSOR_DEFECTO = 12;
export const COLOR_DEFECTO = '#222222';

export function leerLienzo(config?: string | null): Lienzo {
  try {
    if (!config) return LIENZO_DEFECTO;
    const cfg = JSON.parse(config) as { dibujo?: { ancho?: number; alto?: number } } | null;
    const d = cfg?.dibujo;
    if (!d) return LIENZO_DEFECTO;
    // El minimo tambien atrapa el formato viejo, cuando la hoja se guardaba como
    // fraccion (ancho 1): un 1 no es una hoja de un pixel, es un dato de antes.
    const ancho = Number(d.ancho) >= LIENZO_MINIMO ? Number(d.ancho) : LIENZO_DEFECTO.ancho;
    const alto = Number(d.alto) >= LIENZO_MINIMO ? Number(d.alto) : LIENZO_DEFECTO.alto;
    return { ancho, alto };
  } catch {
    return LIENZO_DEFECTO;
  }
}

export function leerPuntos(p: TrazoData['puntos']): number[][] {
  if (!p) return [];
  if (Array.isArray(p)) return p as number[][];
  try {
    const arr = JSON.parse(p);
    // Un texto guarda un objeto (`{texto, x, y}`), no una lista: no tiene puntos.
    return Array.isArray(arr) ? (arr as number[][]) : [];
  } catch {
    return [];
  }
}

export type FormaTrazo = 'redonda' | 'cuadrada' | 'barra' | 'contrabarra' | 'aerosol';
export const FORMAS_TRAZO: readonly FormaTrazo[] = ['redonda', 'cuadrada', 'barra', 'contrabarra', 'aerosol'];
export function leerForma(f: unknown): FormaTrazo {
  return FORMAS_TRAZO.includes(f as FormaTrazo) ? (f as FormaTrazo) : 'redonda';
}
