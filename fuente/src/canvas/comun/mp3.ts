// LA CAJA A MP3 (2026-09-26, JP: «¿se puede grabar sin sonar?»). El motor de la caja, los
// plugins y el mixer viven en un solo contexto de audio en tiempo real, así que la caja se
// toca de verdad pero en silencio: su salida se desvía a esta captura y no a los parlantes.
// Demora lo que dura lo que se graba. Después se codifica a mp3 con lamejs (LGPL, archivo
// aparte en assets/vendor/lamejs.min.js), de a pedazos para no congelar la página.

import { cargarLame } from './vendor';

export type Captura = {
  entrada: AudioNode;
  terminar: () => { izq: Float32Array; der: Float32Array; frecuencia: number };
  soltar: () => void;
};

export function capturar(c: AudioContext): Captura {
  const trozosI: Float32Array[] = [];
  const trozosD: Float32Array[] = [];
  const entrada = c.createGain();
  // ScriptProcessor: viejo, pero anda en todos lados sin cargar un módulo aparte. Para
  // correr tiene que llegar al destino: llega con ganancia cero (no suena nada).
  const proc = c.createScriptProcessor(4096, 2, 2);
  const mudo = c.createGain();
  mudo.gain.value = 0;
  proc.onaudioprocess = (e) => {
    trozosI.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    trozosD.push(new Float32Array(e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : e.inputBuffer.getChannelData(0)));
  };
  entrada.connect(proc);
  proc.connect(mudo).connect(c.destination);
  const juntar = (ts: Float32Array[]) => {
    const n = ts.reduce((s, t) => s + t.length, 0);
    const out = new Float32Array(n);
    let k = 0;
    for (const t of ts) {
      out.set(t, k);
      k += t.length;
    }
    return out;
  };
  const soltar = () => {
    proc.onaudioprocess = null;
    try {
      entrada.disconnect();
      proc.disconnect();
      mudo.disconnect();
    } catch {
      /* ya estaba suelto */
    }
  };
  return {
    entrada,
    terminar: () => {
      soltar();
      return { izq: juntar(trozosI), der: juntar(trozosD), frecuencia: c.sampleRate };
    },
    soltar,
  };
}

// El silencio del principio (lo que tardó en arrancar) se saca; el del final se deja
// hasta medio segundo después del último sonido.
function recortar(izq: Float32Array, der: Float32Array, frecuencia: number): [Float32Array, Float32Array] {
  const umbral = 1e-4;
  let a = 0;
  while (a < izq.length && Math.abs(izq[a]) < umbral && Math.abs(der[a]) < umbral) a++;
  let b = izq.length - 1;
  while (b > a && Math.abs(izq[b]) < umbral && Math.abs(der[b]) < umbral) b--;
  b = Math.min(izq.length, b + Math.round(frecuencia / 2));
  if (a >= b) return [izq, der];
  return [izq.subarray(a, b), der.subarray(a, b)];
}

function aEnteros(f: Float32Array): Int16Array {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export async function aMp3(
  izq: Float32Array,
  der: Float32Array,
  frecuencia: number,
  alAvanzar?: (fraccion: number) => void,
  kbps = 192,
  // Sin recortar el silencio (la mezcla del multipista: el tiempo tiene que quedar donde estaba).
  entero = false,
): Promise<Blob> {
  const { Mp3Encoder } = await cargarLame();
  const [i, d] = entero ? [izq, der] : recortar(izq, der, frecuencia);
  const L = aEnteros(i);
  const R = aEnteros(d);
  const cod = new Mp3Encoder(2, frecuencia, kbps);
  const partes: Uint8Array[] = [];
  const BLOQUE = 1152 * 40;
  for (let k = 0; k < L.length; k += BLOQUE) {
    const buf = cod.encodeBuffer(L.subarray(k, k + BLOQUE), R.subarray(k, k + BLOQUE));
    if (buf.length) partes.push(new Uint8Array(buf));
    if ((k / BLOQUE) % 20 === 0) {
      alAvanzar?.(k / L.length);
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }
  const fin = cod.flush();
  if (fin.length) partes.push(new Uint8Array(fin));
  return new Blob(partes as BlobPart[], { type: 'audio/mpeg' });
}
