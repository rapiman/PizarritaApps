// LEER MEDIOS EN EL NAVEGADOR (2026-12-10, docs/anfitrion.md, «Qué es del programa y qué del
// contenedor»): la medida y la tira de cuadros de un video, y sus cuadros uno a uno, con Mediabunny
// (MPL-2.0). Es una herramienta que un contenedor puede poner (la página suelta la pone); en
// Pizarrita lo mismo lo da el servidor (cuadros.php). La tira es la misma hoja que arma el servidor.
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import type { LectorVideo, MediosContenedor, MedidaVideo, TiraCuadros } from '../anfitrion/anfitrion';
import { picosEnElNavegador } from './picos';

async function abrir(contenido: Blob) {
  const input = new Input({ source: new BlobSource(contenido), formats: ALL_FORMATS });
  const pista = await input.getPrimaryVideoTrack();
  if (!pista) {
    input.dispose();
    return null;
  }
  return { input, pista };
}

// Un video suele empezar un poco después de 0 (en un mp4 de ffmpeg, a los 0,023 s): pedido antes de su
// primer cuadro, Mediabunny no da ninguno. Antes del primero se muestra el primero, como el <video>.
async function desdeElPrimero(pista: { getFirstTimestamp(): Promise<number> }, t: number): Promise<number> {
  const primero = await pista.getFirstTimestamp().catch(() => 0);
  return Math.max(0, primero, t);
}

async function bajar(direccion: string): Promise<Blob | null> {
  const r = await fetch(direccion);
  return r.ok ? r.blob() : null;
}

async function medida(direccion: string): Promise<MedidaVideo | null> {
  try {
    const b = await bajar(direccion);
    const a = b ? await abrir(b) : null;
    if (!a) return null;
    const stats = await a.pista.computePacketStats(100).catch(() => null);
    const fps = stats && Number.isFinite(stats.averagePacketRate) && stats.averagePacketRate > 0 ? Math.round(stats.averagePacketRate) : 30;
    const m = { w: a.pista.displayWidth, h: a.pista.displayHeight, fps };
    a.input.dispose();
    return m.w > 0 && m.h > 0 ? m : null;
  } catch {
    return null;
  }
}

const MAXIMO = 120; // cuadros en la tira, como mucho
const ALTO = 72;
const COLUMNAS = 10;

async function tira(direccion: string): Promise<TiraCuadros | null> {
  try {
    const b = await bajar(direccion);
    const a = b ? await abrir(b) : null;
    if (!a) return null;
    const dura = await a.input.computeDuration();
    const w = a.pista.displayWidth || 16;
    const h = a.pista.displayHeight || 9;
    const ancho = Math.max(8, Math.round((ALTO * w) / h));
    const cada = Math.max(1, dura / MAXIMO);
    const n = Math.max(1, Math.min(MAXIMO, Math.floor(dura / cada) + 1));
    const filas = Math.ceil(n / COLUMNAS);
    const hoja = document.createElement('canvas');
    hoja.width = ancho * COLUMNAS;
    hoja.height = ALTO * filas;
    const g = hoja.getContext('2d');
    if (!g) return null;
    const sink = new CanvasSink(a.pista, { width: ancho, height: ALTO, fit: 'contain', poolSize: 1 });
    const primero = await desdeElPrimero(a.pista, 0);
    const tiempos = Array.from({ length: n }, (_x, i) => Math.max(primero, Math.min(dura, i * cada)));
    let i = 0;
    for await (const c of sink.canvasesAtTimestamps(tiempos)) {
      if (c) g.drawImage(c.canvas as CanvasImageSource, (i % COLUMNAS) * ancho, Math.floor(i / COLUMNAS) * ALTO);
      i += 1;
    }
    a.input.dispose();
    const jpg = await new Promise<Blob | null>((r) => hoja.toBlob(r, 'image/jpeg', 0.8));
    if (!jpg) return null;
    const img = new Image();
    await new Promise<void>((listo, falla) => {
      img.onload = () => listo();
      img.onerror = () => falla(new Error('tira'));
      img.src = URL.createObjectURL(jpg);
    });
    return { cada, n, ancho, alto: ALTO, columnas: COLUMNAS, img };
  } catch {
    return null;
  }
}

async function abrirVideo(contenido: Blob): Promise<LectorVideo | null> {
  try {
    const a = await abrir(contenido);
    if (!a) return null;
    const sink = new CanvasSink(a.pista, { poolSize: 2 });
    return {
      cuadro: async (t) => {
        const c = await sink.getCanvas(await desdeElPrimero(a.pista, t));
        return c ? (c.canvas as HTMLCanvasElement | OffscreenCanvas) : null;
      },
      cerrar: () => a.input.dispose(),
    };
  } catch {
    return null;
  }
}

async function cuadroEn(direccion: string, t: number): Promise<Blob | null> {
  try {
    const b = await bajar(direccion);
    const a = b ? await abrir(b) : null;
    if (!a) return null;
    const c = await new CanvasSink(a.pista, { poolSize: 1 }).getCanvas(await desdeElPrimero(a.pista, t));
    const lienzo = c?.canvas;
    let jpg: Blob | null = null;
    if (lienzo instanceof HTMLCanvasElement) jpg = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/jpeg', 0.92));
    else if (lienzo) jpg = await lienzo.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    a.input.dispose();
    return jpg;
  } catch {
    return null;
  }
}

export const MEDIOS_NAVEGADOR: MediosContenedor = { picos: picosEnElNavegador, medida, tira, abrirVideo, cuadroEn };
