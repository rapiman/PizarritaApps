// LOS PICOS DE LA ONDA, MEDIDOS EN EL NAVEGADOR (2026-11-23; desde el 2026-12-10 una herramienta del
// contenedor: docs/anfitrion.md, «Qué es del programa y qué del contenedor»). Lo mismo que da
// `picos.php` en Pizarrita: 100 pares (mínimo, máximo) por segundo, de la mezcla a mono.
import type { PicosOnda } from '../anfitrion/anfitrion';

export function picosEnElNavegador(src: string): Promise<PicosOnda | null> {
  const Ctx = typeof OfflineAudioContext !== 'undefined' ? OfflineAudioContext : null;
  if (!Ctx) return Promise.resolve(null);
  return fetch(src)
    .then((r) => r.arrayBuffer())
    .then((b) => new Ctx(1, 1, 44100).decodeAudioData(b))
    .then((buf) => {
      const hz = 100;
      const paso = buf.sampleRate / hz;
      const n = Math.max(1, Math.ceil(buf.length / paso));
      const canales = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
      const p = new Int8Array(n * 2);
      for (let i = 0; i < n; i += 1) {
        let min = 0;
        let max = 0;
        const fin = Math.min(buf.length, Math.floor((i + 1) * paso));
        for (let k = Math.floor(i * paso); k < fin; k += 1) {
          let v = 0;
          for (const c of canales) v += c[k];
          v /= canales.length;
          if (v < min) min = v;
          if (v > max) max = v;
        }
        p[i * 2] = Math.max(-128, Math.round(min * 127));
        p[i * 2 + 1] = Math.min(127, Math.round(max * 127));
      }
      return { hz, dura: buf.duration, p };
    })
    .catch(() => null);
}
