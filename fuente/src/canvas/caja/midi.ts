// ARCHIVOS MIDI (2026-09-24, JP: «archivos midi abrir y guardar»). Leer y escribir un
// Standard MIDI File (formato 0 o 1) sin librerías: lo justo para la caja de ritmos y el
// piano roll, que piensan en notas `{ n, i, l, v }` con `i` y `l` en pasos.

// Una voz leída: las notas de UN canal de UNA pista (en formato 0 todo viene en una pista y
// se separa por canal). Tiempos en ticks del archivo.
export interface VozMidi {
  nombre: string;
  canal: number; // 0..15; el 9 es la percusión General MIDI (el «canal 10»)
  programa: number; // el último cambio de programa antes de la primera nota (0 si no hay)
  notas: { n: number; t: number; d: number; v: number }[];
}
export interface ArchivoMidi {
  ppq: number; // ticks por negra
  bpm: number; // el primer tempo (120 si no dice)
  compas: number; // negras por compás, del primer compás que diga (4 si no dice)
  voces: VozMidi[];
}

function leerVlq(b: Uint8Array, p: number): [number, number] {
  let v = 0;
  for (let k = 0; k < 4; k++) {
    const x = b[p++];
    v = (v << 7) | (x & 0x7f);
    if (!(x & 0x80)) break;
  }
  return [v, p];
}

export function leerMidi(buf: ArrayBuffer): ArchivoMidi {
  const b = new Uint8Array(buf);
  const txt = (p: number, n: number) => String.fromCharCode(...b.subarray(p, p + n));
  const u32 = (p: number) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
  const u16 = (p: number) => (b[p] << 8) | b[p + 1];
  if (txt(0, 4) !== 'MThd') throw new Error('No es un archivo MIDI');
  const largoCab = u32(4);
  const nPistas = u16(10);
  const division = u16(12);
  if (division & 0x8000) throw new Error('MIDI con tiempo SMPTE: no se soporta');
  const out: ArchivoMidi = { ppq: division || 96, bpm: 120, compas: 4, voces: [] };
  let tempoVisto = false;
  let compasVisto = false;
  let p = 8 + largoCab;
  for (let pi = 0; pi < nPistas && p + 8 <= b.length; pi++) {
    if (txt(p, 4) !== 'MTrk') break;
    const fin = Math.min(b.length, p + 8 + u32(p + 4));
    p += 8;
    let t = 0;
    let estado = 0;
    let nombrePista = '';
    const porCanal = new Map<number, VozMidi>();
    const abiertas = new Map<number, { t: number; v: number }[]>(); // canal*128+nota
    const programas = new Array(16).fill(0);
    const voz = (c: number) => {
      let v = porCanal.get(c);
      if (!v) {
        v = { nombre: '', canal: c, programa: programas[c], notas: [] };
        porCanal.set(c, v);
      }
      return v;
    };
    const cerrar = (c: number, n: number, tt: number) => {
      const pila = abiertas.get(c * 128 + n);
      const a = pila?.shift();
      if (!a) return;
      voz(c).notas.push({ n, t: a.t, d: Math.max(1, tt - a.t), v: a.v });
    };
    while (p < fin) {
      let dt;
      [dt, p] = leerVlq(b, p);
      t += dt;
      let st = b[p];
      if (st & 0x80) p++;
      else st = estado; // running status
      if (st === 0xff) {
        const tipo = b[p++];
        let n;
        [n, p] = leerVlq(b, p);
        if (tipo === 0x03 && !nombrePista) nombrePista = new TextDecoder('latin1').decode(b.subarray(p, p + n)).trim();
        if (tipo === 0x51 && n === 3 && !tempoVisto) {
          const us = (b[p] << 16) | (b[p + 1] << 8) | b[p + 2];
          if (us > 0) out.bpm = Math.round((60000000 / us) * 100) / 100;
          tempoVisto = true;
        }
        if (tipo === 0x58 && n >= 2 && !compasVisto) {
          out.compas = (b[p] * 4) / Math.pow(2, b[p + 1]) || 4;
          compasVisto = true;
        }
        p += n;
        continue;
      }
      if (st === 0xf0 || st === 0xf7) {
        let n;
        [n, p] = leerVlq(b, p);
        p += n;
        continue;
      }
      estado = st;
      const tipo = st & 0xf0;
      const c = st & 0x0f;
      const d1 = b[p++];
      const d2 = tipo === 0xc0 || tipo === 0xd0 ? 0 : b[p++];
      if (tipo === 0x90 && d2 > 0) {
        const k = c * 128 + d1;
        if (!abiertas.has(k)) abiertas.set(k, []);
        abiertas.get(k)!.push({ t, v: d2 });
        voz(c);
      } else if (tipo === 0x80 || tipo === 0x90) cerrar(c, d1, t);
      else if (tipo === 0xc0) {
        programas[c] = d1;
        const vz = porCanal.get(c);
        if (vz && vz.notas.length === 0) vz.programa = d1;
      }
    }
    // Las que quedaron sonando hasta el final de la pista.
    for (const [k, pila] of abiertas) for (const a of pila) voz(Math.floor(k / 128)).notas.push({ n: k % 128, t: a.t, d: Math.max(1, t - a.t), v: a.v });
    for (const v of porCanal.values()) {
      if (v.notas.length === 0) continue;
      v.nombre = nombrePista;
      v.notas.sort((a, z) => a.t - z.t || a.n - z.n);
      out.voces.push(v);
    }
    p = fin;
  }
  return out;
}

// Lo que se escribe: una pista por voz, con las notas en pasos.
export interface PistaSalida {
  nombre: string;
  canal: number;
  programa?: number;
  notas: { n: number; i: number; l: number; v: number }[];
}

function vlq(v: number): number[] {
  v = Math.max(0, Math.round(v));
  const out = [v & 0x7f];
  while ((v >>= 7)) out.unshift((v & 0x7f) | 0x80);
  return out;
}
function pistaBytes(eventos: { t: number; b: number[] }[]): number[] {
  // En el mismo tick: primero lo meta y el programa, después apagar y al final prender.
  const orden = (b: number[]) => (b[0] === 0xff ? 0 : (b[0] & 0xf0) === 0xc0 ? 1 : (b[0] & 0xf0) === 0x80 ? 2 : 3);
  eventos.sort((a, z) => a.t - z.t || orden(a.b) - orden(z.b));
  const out: number[] = [];
  let t = 0;
  for (const e of eventos) {
    out.push(...vlq(e.t - t), ...e.b);
    t = e.t;
  }
  out.push(0, 0xff, 0x2f, 0);
  const n = out.length;
  return [0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...out];
}
function textoMeta(tipo: number, s: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(s.slice(0, 60)));
  return [0xff, tipo, ...vlq(bytes.length), ...bytes];
}

// `subdivision`: pasos por negra (la de la caja).
export function escribirMidi(pistas: PistaSalida[], bpm: number, subdivision: number): Uint8Array {
  const ppq = 96;
  const tick = ppq / Math.max(1, subdivision);
  const us = Math.round(60000000 / Math.max(1, bpm));
  const cero = pistaBytes([
    { t: 0, b: [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] },
    { t: 0, b: [0xff, 0x58, 4, 4, 2, 24, 8] },
  ]);
  const resto = pistas.map((ps) => {
    const c = ps.canal & 15;
    const ev: { t: number; b: number[] }[] = [{ t: 0, b: textoMeta(0x03, ps.nombre) }];
    if (ps.programa !== undefined && c !== 9) ev.push({ t: 0, b: [0xc0 | c, ps.programa & 127] });
    for (const x of ps.notas) {
      const t0 = Math.round(x.i * tick);
      const t1 = Math.max(t0 + 1, Math.round((x.i + x.l) * tick));
      const v = Math.max(1, Math.min(127, Math.round(x.v)));
      ev.push({ t: t0, b: [0x90 | c, x.n & 127, v] }, { t: t1, b: [0x80 | c, x.n & 127, 0] });
    }
    return pistaBytes(ev);
  });
  const n = 1 + resto.length;
  const cab = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, (n >> 8) & 255, n & 255, 0, ppq];
  return new Uint8Array([...cab, ...cero, ...resto.flat()]);
}

// Las notas de un archivo pasadas a pasos (`subdivision` pasos por negra), con 3 decimales.
export function aPasos(notas: VozMidi['notas'], ppq: number, subdivision: number): { n: number; i: number; l: number; v: number }[] {
  const k = subdivision / ppq;
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return notas.map((x) => ({ n: x.n, i: r(x.t * k), l: Math.max(0.05, r(x.d * k)), v: x.v }));
}

// LA PERCUSIÓN GENERAL MIDI (canal 10): el nombre de cada nota, 35..81.
const BATERIA: Record<number, string> = {
  35: 'Bombo acústico', 36: 'Bombo', 37: 'Aro', 38: 'Caja', 39: 'Palmas', 40: 'Caja eléctrica',
  41: 'Tom de piso grave', 42: 'Hi-hat cerrado', 43: 'Tom de piso', 44: 'Hi-hat de pedal', 45: 'Tom grave',
  46: 'Hi-hat abierto', 47: 'Tom medio grave', 48: 'Tom medio agudo', 49: 'Platillo crash', 50: 'Tom agudo',
  51: 'Platillo ride', 52: 'Platillo china', 53: 'Campana del ride', 54: 'Pandereta', 55: 'Platillo splash',
  56: 'Cencerro', 57: 'Crash 2', 58: 'Vibraslap', 59: 'Ride 2', 60: 'Bongó agudo', 61: 'Bongó grave',
  62: 'Conga apagada', 63: 'Conga abierta', 64: 'Conga grave', 65: 'Timbal agudo', 66: 'Timbal grave',
  67: 'Agogó agudo', 68: 'Agogó grave', 69: 'Cabasa', 70: 'Maracas', 71: 'Silbato corto', 72: 'Silbato largo',
  73: 'Güiro corto', 74: 'Güiro largo', 75: 'Claves', 76: 'Bloque agudo', 77: 'Bloque grave',
  78: 'Cuíca apagada', 79: 'Cuíca abierta', 80: 'Triángulo apagado', 81: 'Triángulo abierto',
};
export function nombreBateria(n: number): string {
  return BATERIA[n] || `Percusión ${n}`;
}
// Al revés, para guardar: una fila de sonido (sampler) va al canal 10 con la nota que su
// nombre sugiere; si no sugiere nada, una de la lista por orden.
const PISTAS_NOMBRE: [RegExp, number][] = [
  [/bomb|kick|bd\b|bass ?drum/i, 36],
  [/caja|snare|sd\b/i, 38],
  [/palma|clap/i, 39],
  [/(hat|hh).*(abiert|open)|open.*(hat|hh)|oh\b/i, 46],
  [/hat|hh|charles/i, 42],
  [/crash/i, 49],
  [/ride/i, 51],
  [/tom/i, 45],
  [/cencerr|cowbell/i, 56],
  [/pander|tamb/i, 54],
  [/maraca|shaker/i, 70],
  [/rim|aro/i, 37],
];
const DE_RESERVA = [36, 38, 42, 46, 39, 49, 45, 50, 51, 56, 54, 70, 75, 37];
export function notaBateriaDe(nombre: string, indice: number): number {
  for (const [re, n] of PISTAS_NOMBRE) if (re.test(nombre)) return n;
  return DE_RESERVA[indice % DE_RESERVA.length];
}

// Elegir un archivo .mid del computador.
export function elegirMidi(): Promise<{ nombre: string; datos: ArrayBuffer } | null> {
  return new Promise((listo) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.mid,.midi,audio/midi,audio/x-midi';
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return listo(null);
      void f.arrayBuffer().then((datos) => listo({ nombre: f.name.replace(/\.(mid|midi)$/i, ''), datos }));
    };
    inp.click();
  });
}
// Bajar un .mid al computador.
export function bajarMidi(bytes: Uint8Array, nombre: string): void {
  const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: 'audio/midi' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = (nombre.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'pizarrita') + '.mid';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
