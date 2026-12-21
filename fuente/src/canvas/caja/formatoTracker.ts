// LOS ARCHIVOS DE TRACKER (2026-09-26, JP): .mod (ProTracker y sus parientes de 4 a 32
// canales) y .xm (FastTracker 2). Leer y escribir, con una forma común en el medio:
//
//   Modulo = muestras (sonido mono en −1..1, a qué frecuencia suena la nota de referencia,
//            bucle, volumen) + eventos (fila absoluta, canal, muestra, a qué frecuencia
//            suena esa nota, volumen, efecto) + tempo (bpm y velocidad del tracker).
//
// Al leer se aplana la lista de orden (cada patrón en su lugar, cortado donde haya un
// Dxx); los saltos de posición (Bxx) no se siguen, para no dar vueltas para siempre. Del
// tempo cuenta el primero. Los efectos que la caja entiende (0xy, Cxx, ECx, EDx) pasan
// tal cual; el resto se deja.

export type Muestra = {
  nombre: string;
  pcm: Float32Array; // mono, −1..1
  frecuencia: number; // Hz a la que suena la nota de referencia (C-4 en XM, C-3 en MOD)
  bucle: [number, number] | null; // inicio y largo, en cuadros
  volumen: number; // 0..64
};

export type Evento = {
  fila: number;
  canal: number;
  muestra: number; // índice en `muestras` (−1: sin cambiar de muestra)
  frecuencia: number; // Hz de esta nota (0 = sin nota)
  corte?: boolean; // key off / nota cortada
  volumen?: number; // 0..64
  efecto?: string; // tres cifras hexadecimales, como en la caja (0xy, Cxx, ECx, EDx…)
};

export type Modulo = {
  nombre: string;
  bpm: number; // el BPM del tracker (con 6 ticks por fila, 4 filas por pulso)
  velocidad: number; // ticks por fila
  canales: number;
  filas: number;
  muestras: Muestra[];
  eventos: Evento[];
};

const PAL = 7093789.2;

function texto(b: Uint8Array, desde: number, largo: number): string {
  let s = '';
  for (let i = 0; i < largo; i++) {
    const c = b[desde + i];
    if (!c) break;
    s += String.fromCharCode(c);
  }
  return s.replace(/[\u0000-\u001f]+/g, ' ').trim();
}

function efectoHex(fx: number, p: number): string | undefined {
  // Solo lo que la caja entiende.
  if (fx === 0 && p) return '0' + p.toString(16).padStart(2, '0').toUpperCase();
  if (fx === 0xc) return 'C' + Math.min(0x40, p).toString(16).padStart(2, '0').toUpperCase();
  if (fx === 0xe && (p >> 4 === 0xc || p >> 4 === 0xd)) return 'E' + p.toString(16).padStart(2, '0').toUpperCase();
  return undefined;
}

// ---- MOD --------------------------------------------------------------------------

function canalesMod(tag: string): number {
  if (tag === 'M.K.' || tag === 'M!K!' || tag === 'FLT4' || tag === '4CHN' || tag === 'M&K!' || tag === 'N.T.') return 4;
  if (tag === 'FLT8' || tag === 'OKTA' || tag === 'CD81') return 8;
  let m = /^(\d)CHN$/.exec(tag);
  if (m) return Number(m[1]);
  m = /^(\d\d)C[HN]$/.exec(tag);
  if (m) return Number(m[1]);
  return 0;
}

export function leerMod(buf: ArrayBuffer): Modulo {
  const b = new Uint8Array(buf);
  if (b.length < 1084) throw new Error('.mod muy corto');
  const canales = canalesMod(String.fromCharCode(b[1080], b[1081], b[1082], b[1083]));
  if (!canales) throw new Error('.mod de un formato que no se conoce');
  const dv = new DataView(buf);
  const cabezas: { nombre: string; largo: number; fino: number; volumen: number; bucleIni: number; bucleLargo: number }[] = [];
  for (let s = 0; s < 31; s++) {
    const o = 20 + s * 30;
    let fino = b[o + 24] & 0x0f;
    if (fino > 7) fino -= 16;
    cabezas.push({
      nombre: texto(b, o, 22),
      largo: dv.getUint16(o + 22) * 2,
      fino,
      volumen: Math.min(64, b[o + 25]),
      bucleIni: dv.getUint16(o + 26) * 2,
      bucleLargo: dv.getUint16(o + 28) * 2,
    });
  }
  const largoOrden = b[950];
  const orden = Array.from(b.subarray(952, 952 + 128));
  const npat = Math.max(...orden) + 1;
  const tamPat = 64 * canales * 4;
  let pos = 1084 + npat * tamPat;
  const muestras: Muestra[] = cabezas.map((c) => {
    const pcm = new Float32Array(c.largo);
    for (let i = 0; i < c.largo && pos + i < b.length; i++) pcm[i] = ((b[pos + i] << 24) >> 24) / 128;
    pos += c.largo;
    // C-3 (período 214) suena a PAL / (2·214); el fino corre en octavos de semitono.
    const frecuencia = (PAL / (2 * 214)) * Math.pow(2, c.fino / 96);
    const bucle: [number, number] | null = c.bucleLargo > 2 ? [c.bucleIni, Math.min(c.bucleLargo, c.largo - c.bucleIni)] : null;
    return { nombre: c.nombre, pcm, frecuencia, bucle, volumen: c.volumen };
  });
  const eventos: Evento[] = [];
  let bpm = 125;
  let velocidad = 6;
  let tempoVisto = false;
  let velVista = false;
  let fila = 0;
  const muestraCanal = new Array(canales).fill(-1);
  for (let k = 0; k < largoOrden; k++) {
    const p = orden[k];
    const base = 1084 + p * tamPat;
    let ultima = 64;
    for (let r = 0; r < 64 && r < ultima; r++) {
      for (let ch = 0; ch < canales; ch++) {
        const o = base + (r * canales + ch) * 4;
        if (o + 3 >= b.length) continue;
        const muestra = (b[o] & 0xf0) | (b[o + 2] >> 4);
        const periodo = ((b[o] & 0x0f) << 8) | b[o + 1];
        const fx = b[o + 2] & 0x0f;
        const par = b[o + 3];
        if (fx === 0xf) {
          if (par > 0 && par < 32 && !velVista) {
            velocidad = par;
            velVista = true;
          } else if (par >= 32 && !tempoVisto) {
            bpm = par;
            tempoVisto = true;
          }
        }
        if (fx === 0xd) ultima = r + 1;
        if (muestra > 0) muestraCanal[ch] = muestra - 1;
        const ev: Evento = { fila: fila + r, canal: ch, muestra: muestra > 0 ? muestra - 1 : -1, frecuencia: 0 };
        if (periodo > 0) {
          const m = muestraCanal[ch];
          const fino = m >= 0 ? cabezas[m].fino : 0;
          ev.frecuencia = (PAL / (2 * periodo)) * Math.pow(2, fino / 96);
          if (ev.muestra < 0) ev.muestra = m;
          if (m >= 0) ev.volumen = cabezas[m].volumen;
        }
        if (fx === 0xc) ev.volumen = Math.min(64, par);
        const e = efectoHex(fx, par);
        if (e && fx !== 0xc) ev.efecto = e;
        if (fx === 0xe && par >> 4 === 0xc && (par & 0xf) === 0) ev.corte = true;
        if (ev.frecuencia || ev.volumen !== undefined || ev.efecto || ev.corte) eventos.push(ev);
      }
    }
    fila += ultima;
  }
  return { nombre: texto(b, 0, 20), bpm, velocidad, canales, filas: fila, muestras, eventos };
}

// ---- XM ---------------------------------------------------------------------------

export function leerXm(buf: ArrayBuffer): Modulo {
  const b = new Uint8Array(buf);
  const dv = new DataView(buf);
  if (texto(b, 0, 17) !== 'Extended Module:') throw new Error('No es un .xm');
  const nombre = texto(b, 17, 20);
  const cab = 60;
  const tamCab = dv.getUint32(cab, true);
  const largoOrden = dv.getUint16(cab + 4, true);
  const canales = dv.getUint16(cab + 8, true);
  const npat = dv.getUint16(cab + 10, true);
  const ninst = dv.getUint16(cab + 12, true);
  let velocidad = dv.getUint16(cab + 16, true) || 6;
  let bpm = dv.getUint16(cab + 18, true) || 125;
  const orden = Array.from(b.subarray(cab + 20, cab + 20 + largoOrden));
  let pos = cab + tamCab;
  // Los patrones: se leen todos y se guardan sus filas.
  type Celda = { nota: number; inst: number; vol: number; fx: number; par: number };
  const patrones: Celda[][][] = [];
  for (let p = 0; p < npat; p++) {
    const tamH = dv.getUint32(pos, true);
    const filas = dv.getUint16(pos + 5, true);
    const tamDatos = dv.getUint16(pos + 7, true);
    let q = pos + tamH;
    const fin = q + tamDatos;
    const pat: Celda[][] = [];
    for (let r = 0; r < filas; r++) {
      const fila: Celda[] = [];
      for (let ch = 0; ch < canales; ch++) {
        const c: Celda = { nota: 0, inst: 0, vol: 0, fx: 0, par: 0 };
        if (q < fin) {
          const x = b[q];
          if (x & 0x80) {
            q++;
            if (x & 1) c.nota = b[q++];
            if (x & 2) c.inst = b[q++];
            if (x & 4) c.vol = b[q++];
            if (x & 8) c.fx = b[q++];
            if (x & 16) c.par = b[q++];
          } else {
            c.nota = b[q];
            c.inst = b[q + 1];
            c.vol = b[q + 2];
            c.fx = b[q + 3];
            c.par = b[q + 4];
            q += 5;
          }
        }
        fila.push(c);
      }
      pat.push(fila);
    }
    patrones.push(pat);
    pos += tamH + tamDatos;
  }
  // Los instrumentos: cada uno con sus muestras y qué muestra toca cada nota.
  const muestras: Muestra[] = [];
  const instrumentos: { mapa: number[]; muestras: number[]; rel: number[]; fino: number[] }[] = [];
  for (let i = 0; i < ninst; i++) {
    const tamI = dv.getUint32(pos, true);
    const nomI = texto(b, pos + 4, 22);
    const nm = dv.getUint16(pos + 27, true);
    const ins = { mapa: new Array(96).fill(0), muestras: [] as number[], rel: [] as number[], fino: [] as number[] };
    let q = pos + tamI;
    if (nm > 0) {
      const tamS = dv.getUint32(pos + 29, true);
      for (let n = 0; n < 96; n++) ins.mapa[n] = b[pos + 33 + n];
      const cabezas: { largo: number; bIni: number; bLargo: number; vol: number; fino: number; tipo: number; rel: number; nombre: string }[] = [];
      for (let s = 0; s < nm; s++) {
        const o = q + s * tamS;
        cabezas.push({
          largo: dv.getUint32(o, true),
          bIni: dv.getUint32(o + 4, true),
          bLargo: dv.getUint32(o + 8, true),
          vol: Math.min(64, b[o + 12]),
          fino: dv.getInt8(o + 13),
          tipo: b[o + 14],
          rel: dv.getInt8(o + 16),
          nombre: texto(b, o + 18, 22),
        });
      }
      q += nm * tamS;
      for (const c of cabezas) {
        const de16 = (c.tipo & 0x10) !== 0;
        const cuadros = de16 ? c.largo >> 1 : c.largo;
        const pcm = new Float32Array(cuadros);
        let acum = 0;
        for (let k = 0; k < cuadros; k++) {
          if (de16) {
            acum = (acum + dv.getInt16(q + k * 2, true)) << 16 >> 16;
            pcm[k] = acum / 32768;
          } else {
            acum = (acum + ((b[q + k] << 24) >> 24)) << 24 >> 24;
            pcm[k] = acum / 128;
          }
        }
        q += c.largo;
        const div = de16 ? 2 : 1;
        const bucle: [number, number] | null = (c.tipo & 3) && c.bLargo > 0 ? [c.bIni / div, c.bLargo / div] : null;
        ins.muestras.push(muestras.length);
        ins.rel.push(c.rel);
        ins.fino.push(c.fino);
        // C-4 (nota 49) con relativa 0 y fino 0 suena a 8363 Hz (frecuencias lineales).
        muestras.push({
          nombre: c.nombre || nomI || `Muestra ${muestras.length + 1}`,
          pcm,
          frecuencia: 8363 * Math.pow(2, (c.rel + c.fino / 128) / 12),
          bucle,
          volumen: c.vol,
        });
      }
    }
    instrumentos.push(ins);
    pos = q;
  }
  const eventos: Evento[] = [];
  let fila = 0;
  let tempoVisto = false;
  let velVista = false;
  const instCanal = new Array(canales).fill(0);
  for (const p of orden) {
    const pat = patrones[p];
    if (!pat) continue;
    let ultima = pat.length;
    for (let r = 0; r < pat.length && r < ultima; r++) {
      for (let ch = 0; ch < canales; ch++) {
        const c = pat[r][ch];
        if (c.fx === 0xf) {
          if (c.par > 0 && c.par < 32 && !velVista) {
            velocidad = c.par;
            velVista = true;
          } else if (c.par >= 32 && !tempoVisto) {
            bpm = c.par;
            tempoVisto = true;
          }
        }
        if (c.fx === 0xd) ultima = r + 1;
        if (c.inst) instCanal[ch] = c.inst;
        const ev: Evento = { fila: fila + r, canal: ch, muestra: -1, frecuencia: 0 };
        if (c.nota === 97) ev.corte = true;
        else if (c.nota > 0 && c.nota < 97) {
          const ins = instrumentos[instCanal[ch] - 1];
          if (ins && ins.muestras.length) {
            const k = Math.min(ins.muestras.length - 1, ins.mapa[c.nota - 1] || 0);
            const idx = ins.muestras[k];
            ev.muestra = idx;
            ev.frecuencia = 8363 * Math.pow(2, (c.nota - 49 + ins.rel[k] + ins.fino[k] / 128) / 12);
            ev.volumen = muestras[idx].volumen;
          }
        }
        if (c.vol >= 0x10 && c.vol <= 0x50) ev.volumen = c.vol - 0x10;
        if (c.fx === 0xc) ev.volumen = Math.min(64, c.par);
        const e = efectoHex(c.fx, c.par);
        if (e && c.fx !== 0xc) ev.efecto = e;
        if (ev.frecuencia || ev.corte || ev.volumen !== undefined || ev.efecto) eventos.push(ev);
      }
    }
    fila += ultima;
  }
  return { nombre, bpm, velocidad, canales, filas: fila, muestras, eventos };
}

export function leerTracker(nombreArchivo: string, buf: ArrayBuffer): Modulo {
  return /\.xm$/i.test(nombreArchivo) ? leerXm(buf) : leerMod(buf);
}

// ---- Escribir ---------------------------------------------------------------------

// Una nota para escribir: fila, canal, muestra (1..n), semitonos desde la nota de
// referencia de la muestra (0 = suena a su frecuencia), volumen 0..64, efecto.
export type NotaSalida = { fila: number; canal: number; muestra: number; semis: number; volumen: number; efecto?: string; retraso?: number; corte?: boolean };
export type MuestraSalida = { nombre: string; pcm: Float32Array; frecuencia: number; panorama: number };
export type Salida = { nombre: string; bpm: number; velocidad: number; canales: number; filas: number; muestras: MuestraSalida[]; notas: NotaSalida[] };

class Escritor {
  private partes: Uint8Array[] = [];
  private actual = new Uint8Array(1 << 16);
  private k = 0;
  private asegurar(n: number) {
    if (this.k + n > this.actual.length) {
      this.partes.push(this.actual.subarray(0, this.k));
      this.actual = new Uint8Array(Math.max(1 << 16, n));
      this.k = 0;
    }
  }
  u8(v: number) {
    this.asegurar(1);
    this.actual[this.k++] = v & 0xff;
  }
  u16le(v: number) {
    this.u8(v);
    this.u8(v >> 8);
  }
  u32le(v: number) {
    this.u16le(v);
    this.u16le(v >>> 16);
  }
  u16be(v: number) {
    this.u8(v >> 8);
    this.u8(v);
  }
  txt(s: string, largo: number) {
    for (let i = 0; i < largo; i++) this.u8(i < s.length ? s.charCodeAt(i) & 0x7f : 0);
  }
  bytes(a: Uint8Array) {
    this.asegurar(a.length);
    this.actual.set(a, this.k);
    this.k += a.length;
  }
  fin(): Uint8Array {
    this.partes.push(this.actual.subarray(0, this.k));
    const n = this.partes.reduce((s, p) => s + p.length, 0);
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of this.partes) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }
}

function efectoNum(e?: string): [number, number] {
  if (!e || !/^[0-9A-F]{3}$/i.test(e)) return [0, 0];
  return [parseInt(e[0], 16), parseInt(e.slice(1), 16)];
}

// Las filas en patrones de 64, y los patrones iguales, una sola vez.
function enPatrones<T>(s: Salida, celda: (n: NotaSalida | undefined) => T, vacio: T, clave: (t: T) => string) {
  const FILAS = 64;
  const total = Math.max(1, Math.ceil(s.filas / FILAS));
  const porFila = new Map<string, NotaSalida>();
  for (const n of s.notas) porFila.set(n.fila + ':' + n.canal, n);
  const patrones: T[][][] = [];
  const firmas = new Map<string, number>();
  const orden: number[] = [];
  for (let p = 0; p < total && orden.length < 255; p++) {
    const pat: T[][] = [];
    const filasDe = Math.min(FILAS, s.filas - p * FILAS);
    for (let r = 0; r < filasDe; r++) {
      const fila: T[] = [];
      for (let ch = 0; ch < s.canales; ch++) {
        const n = porFila.get(p * FILAS + r + ':' + ch);
        fila.push(n ? celda(n) : vacio);
      }
      pat.push(fila);
    }
    const firma = pat.map((f) => f.map(clave).join(',')).join('|');
    let id = firmas.get(firma);
    if (id === undefined) {
      id = patrones.length;
      firmas.set(firma, id);
      patrones.push(pat);
    }
    orden.push(id);
  }
  return { patrones, orden };
}

export function escribirXm(s: Salida): Uint8Array {
  const w = new Escritor();
  type C = [number, number, number, number, number];
  const vacio: C = [0, 0, 0, 0, 0];
  const { patrones, orden } = enPatrones<C>(
    s,
    (n) => {
      if (!n) return vacio;
      if (n.corte) return [97, 0, 0, 0, 0];
      // C-4 (49) suena a la frecuencia de la muestra (la relativa y el fino se ajustan abajo).
      const nota = Math.max(1, Math.min(96, 49 + Math.round(n.semis)));
      let [fx, par] = efectoNum(n.efecto);
      if (n.retraso && !fx) {
        fx = 0xe;
        par = 0xd0 | Math.min(15, n.retraso);
      }
      return [nota, n.muestra, 0x10 + Math.max(0, Math.min(64, Math.round(n.volumen))), fx, par];
    },
    vacio,
    (c) => c.join('.'),
  );
  w.txt('Extended Module: ', 17);
  w.txt(s.nombre.slice(0, 20), 20);
  w.u8(0x1a);
  w.txt('Pizarrita', 20);
  w.u16le(0x0104);
  w.u32le(276);
  w.u16le(orden.length);
  w.u16le(0);
  w.u16le(s.canales);
  w.u16le(patrones.length);
  w.u16le(s.muestras.length);
  w.u16le(1); // frecuencias lineales
  w.u16le(s.velocidad);
  w.u16le(s.bpm);
  for (let i = 0; i < 256; i++) w.u8(orden[i] ?? 0);
  for (const pat of patrones) {
    const datos = new Escritor();
    for (const fila of pat)
      for (const c of fila) {
        if (c === vacio || c.every((x) => x === 0)) datos.u8(0x80);
        else for (const x of c) datos.u8(x);
      }
    const d = datos.fin();
    w.u32le(9);
    w.u8(0);
    w.u16le(pat.length);
    w.u16le(d.length);
    w.bytes(d);
  }
  for (const m of s.muestras) {
    // Instrumento con una muestra, de 263 bytes de cabeza (lo que escriben los demás).
    const ini = new Escritor();
    ini.txt(m.nombre.slice(0, 22), 22);
    ini.u8(0);
    ini.u16le(1);
    ini.u32le(40);
    for (let i = 0; i < 96; i++) ini.u8(0);
    for (let i = 0; i < 48 + 48; i++) ini.u8(0);
    for (let i = 0; i < 16; i++) ini.u8(0); // puntos, sostenido, bucles, tipos, vibrato
    ini.u16le(0); // fadeout
    const cab = ini.fin();
    w.u32le(263);
    w.bytes(cab);
    for (let i = 4 + cab.length; i < 263; i++) w.u8(0);
    // La muestra, de 16 bits en deltas. Relativa y fino: que C-4 suene a su frecuencia.
    const rel = 12 * Math.log2(m.frecuencia / 8363);
    const relEntera = Math.max(-96, Math.min(95, Math.round(rel)));
    const fino = Math.max(-128, Math.min(127, Math.round((rel - relEntera) * 128)));
    const n = m.pcm.length;
    w.u32le(n * 2);
    w.u32le(0);
    w.u32le(0);
    w.u8(64);
    w.u8(fino & 0xff);
    w.u8(0x10);
    w.u8(Math.max(0, Math.min(255, Math.round(128 + m.panorama * 127))));
    w.u8(relEntera & 0xff);
    w.u8(0);
    w.txt(m.nombre.slice(0, 22), 22);
    const datos = new Uint8Array(n * 2);
    const dvd = new DataView(datos.buffer);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const v = Math.max(-32768, Math.min(32767, Math.round(m.pcm[i] * 32767)));
      dvd.setInt16(i * 2, (v - prev) << 16 >> 16, true);
      prev = v;
    }
    w.bytes(datos);
  }
  return w.fin();
}

// Los períodos de ProTracker, de C-0 a B-4 (las octavas 0 y 4 las leen los trackers de
// después; ProTracker original solo 1 a 3).
const PERIODOS: number[] = (() => {
  const base = [1712, 1616, 1525, 1440, 1357, 1281, 1209, 1141, 1077, 1017, 961, 907];
  const out: number[] = [];
  for (let o = 0; o < 5; o++) for (const p of base) out.push(Math.round(p / Math.pow(2, o)));
  return out;
})();

export function escribirMod(s: Salida): Uint8Array {
  const canales = Math.max(4, Math.min(32, s.canales % 2 ? s.canales + 1 : s.canales));
  const sal = { ...s, canales };
  type C = [number, number, number, number];
  const vacio: C = [0, 0, 0, 0];
  // Las muestras de un .mod son de 8 bits y de hasta 128 KB: se bajan a 16574 Hz (C-3 en
  // PAL) y se cortan; la nota de referencia pasa a ser C-3.
  const FREC = PAL / (2 * 214);
  const muestras = s.muestras.slice(0, 31).map((m) => {
    const paso = m.frecuencia / FREC;
    const largo = Math.min(131070, Math.floor(m.pcm.length / paso)) & ~1;
    const pcm = new Int8Array(largo);
    for (let i = 0; i < largo; i++) pcm[i] = Math.max(-128, Math.min(127, Math.round(m.pcm[Math.floor(i * paso)] * 127)));
    return { nombre: m.nombre, pcm };
  });
  const { patrones, orden } = enPatrones<C>(
    sal,
    (n) => {
      if (!n) return vacio;
      if (n.corte) return [0, 0, 0x0e, 0xc0];
      if (n.muestra > 31) return vacio;
      const idx = Math.max(0, Math.min(PERIODOS.length - 1, 36 + Math.round(n.semis))); // 36 = C-3
      const per = PERIODOS[idx];
      let [fx, par] = efectoNum(n.efecto);
      if (!n.efecto) {
        if (n.retraso) {
          fx = 0xe;
          par = 0xd0 | Math.min(15, n.retraso);
        } else if (n.volumen < 64) {
          fx = 0xc;
          par = Math.max(0, Math.round(n.volumen));
        }
      }
      return [(n.muestra & 0xf0) | ((per >> 8) & 0x0f), per & 0xff, ((n.muestra & 0x0f) << 4) | fx, par];
    },
    vacio,
    (c) => c.join('.'),
  );
  // Un patrón de .mod tiene siempre 64 filas: el más corto se completa y se corta (Dxx).
  for (const pat of patrones) {
    if (pat.length >= 64) continue;
    const ultima = pat.length - 1;
    while (pat.length < 64) pat.push(new Array(canales).fill(vacio));
    if (ultima >= 0) {
      const fila = pat[ultima];
      let k = fila.findIndex((c) => (c[2] & 0x0f) === 0 && c[3] === 0);
      if (k < 0) k = fila.findIndex((c) => (c[2] & 0x0f) === 0xc);
      if (k >= 0) fila[k] = [fila[k][0], fila[k][1], (fila[k][2] & 0xf0) | 0xd, 0];
    }
  }
  // El tempo, en la primera fila: Fxx de velocidad y de BPM donde no haya otro efecto (si
  // no hay lugar, en vez de un volumen).
  const primero = patrones[orden[0]]?.[0];
  const pedidos: number[] = [];
  if (s.velocidad !== 6) pedidos.push(Math.max(1, Math.min(31, s.velocidad)));
  if (s.bpm !== 125) pedidos.push(Math.max(32, Math.min(255, s.bpm)));
  if (primero && pedidos.length) {
    const orden2 = primero
      .map((c, i) => [c, i] as const)
      .filter(([c]) => ((c[2] & 0x0f) === 0 && c[3] === 0) || (c[2] & 0x0f) === 0xc)
      .sort((a, b) => (a[0][2] & 0x0f) - (b[0][2] & 0x0f));
    pedidos.forEach((par, j) => {
      const x = orden2[j];
      if (!x) return;
      const c = primero[x[1]];
      primero[x[1]] = [c[0], c[1], (c[2] & 0xf0) | 0xf, par];
    });
  }
  const w = new Escritor();
  w.txt(s.nombre.slice(0, 20), 20);
  for (let i = 0; i < 31; i++) {
    const m = muestras[i];
    w.txt(m ? m.nombre.slice(0, 22) : '', 22);
    w.u16be(m ? m.pcm.length / 2 : 0);
    w.u8(0);
    w.u8(m ? 64 : 0);
    w.u16be(0);
    w.u16be(1);
  }
  w.u8(Math.min(128, orden.length));
  w.u8(127);
  for (let i = 0; i < 128; i++) w.u8(orden[i] ?? 0);
  w.txt(canales === 4 ? 'M.K.' : canales < 10 ? `${canales}CHN` : `${canales}CH`, 4);
  for (const pat of patrones.slice(0, 128)) for (const fila of pat) for (const c of fila) for (const x of c) w.u8(x);
  for (const m of muestras) w.bytes(new Uint8Array(m.pcm.buffer, m.pcm.byteOffset, m.pcm.length));
  return w.fin();
}

// ---- WAV ----------------------------------------------------------------------------

// Un sonido mono de 16 bits. `frecuencia` puede ser cualquiera: el navegador lo pasa a la
// del contexto al decodificarlo, y así la muestra suena a su altura sin recalcularla.
export function wavMono(pcm: Float32Array, frecuencia: number): Uint8Array {
  const f = Math.max(3000, Math.min(192000, Math.round(frecuencia)));
  const n = pcm.length;
  const out = new Uint8Array(44 + n * 2);
  const dv = new DataView(out.buffer);
  const t = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  t(0, 'RIFF');
  dv.setUint32(4, 36 + n * 2, true);
  t(8, 'WAVE');
  t(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, f, true);
  dv.setUint32(28, f * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  t(36, 'data');
  dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(pcm[i] * 32767))), true);
  return out;
}
