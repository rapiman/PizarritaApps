// CODIFICAR UN MP4 EN EL NAVEGADOR (2026-12-10; JP: «armar el mp4 con WebCodecs», «Mediabunny»;
// docs/anfitrion.md, «Qué es del programa y qué del contenedor»). El programa pinta cada cuadro en su
// lienzo (`pedido.pintar(t)`) y trae el sonido ya mezclado; esto lo codifica en H.264 con WebCodecs, el
// sonido en AAC (en Opus si el navegador no tiene AAC, como Chrome en Linux), y Mediabunny (MPL-2.0) arma el .mp4. Es una herramienta que un contenedor puede poner
// (la página suelta la pone). No depende de lo que tarde el equipo en pintar: el video queda igual.
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import type { CodificarContenedor, PedidoVideo, Sonido } from '../anfitrion/anfitrion';

async function puede(ancho: number, alto: number): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  try {
    return await canEncodeVideo('avc', { width: ancho, height: alto });
  } catch {
    return false;
  }
}

/** Un segundo de sonido (o lo que quede) desde la muestra `desde`; devuelve hasta dónde llegó. */
async function agregarSonido(audio: AudioBufferSource, son: Sonido, desde: number): Promise<number> {
  const n = Math.min(son.frecuencia, son.izq.length - desde);
  const b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: son.frecuencia });
  b.copyToChannel(new Float32Array(son.izq.subarray(desde, desde + n)), 0);
  b.copyToChannel(new Float32Array(son.der.subarray(desde, desde + n)), 1);
  await audio.add(b);
  return desde + n;
}

/** El códec de sonido que este navegador sabe codificar, o null. */
async function codecSonido(frecuencia: number): Promise<'aac' | 'opus' | null> {
  for (const codec of ['aac', 'opus'] as const) {
    if (await canEncodeAudio(codec, { numberOfChannels: 2, sampleRate: frecuencia }).catch(() => false)) return codec;
  }
  return null;
}

async function mp4(p: PedidoVideo): Promise<Blob> {
  if (!(p.duracion > 0)) throw new Error('vacio');
  const fps = Math.max(1, Math.min(60, Math.round(p.fps) || 25));
  if (!(await puede(p.lienzo.width, p.lienzo.height))) throw new Error('sin_codificador');
  const con = p.sonido && p.sonido.izq.length > 0 ? p.sonido : null;
  const codec = con ? await codecSonido(con.frecuencia) : null;
  const son = codec ? con : null;
  if (con && !codec) p.alQuedarMudo?.();

  const salida = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(p.lienzo, { codec: 'avc', quality: QUALITY_HIGH });
  salida.addVideoTrack(video, { frameRate: fps });
  const audio = son && codec ? new AudioBufferSource({ codec, quality: QUALITY_HIGH }) : null;
  if (audio) salida.addAudioTrack(audio);
  await salida.start();

  try {
    const total = Math.max(1, Math.ceil(p.duracion * fps - 1e-6));
    let sonidoHasta = 0; // en muestras
    for (let i = 0; i < total; i += 1) {
      if (p.cancelado?.()) throw new Error('cancelado');
      const t = i / fps;
      await p.pintar(t);
      await video.add(t, 1 / fps);
      // El sonido va entrando de a un segundo, un poco adelante del video.
      if (audio && son) {
        const hasta = Math.min(son.izq.length, Math.ceil((t + 1) * son.frecuencia));
        while (sonidoHasta < hasta) sonidoHasta = await agregarSonido(audio, son, sonidoHasta);
      }
      p.alAvanzar?.((i + 1) / total);
    }
    // Lo que quede del sonido (si dura un poco más que el último cuadro).
    if (audio && son) while (sonidoHasta < son.izq.length) sonidoHasta = await agregarSonido(audio, son, sonidoHasta);
    await salida.finalize();
  } catch (e) {
    await salida.cancel().catch(() => undefined);
    throw e;
  }
  const buf = (salida.target as BufferTarget).buffer;
  if (!buf) throw new Error('sin_archivo');
  return new Blob([buf], { type: 'video/mp4' });
}

export const CODIFICAR_NAVEGADOR: CodificarContenedor = { mp4 };
