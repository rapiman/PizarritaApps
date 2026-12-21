// LA CAJA DE RITMOS Y LOS TRACKERS (2026-09-26, JP): abrir .mod/.xm en la caja y guardarla
// como .xm o .mod. Los formatos, en tracker.ts.
//
// ABRIR: cada muestra que suena es una fila de sonido (sampler) de la caja: su sonido se sube
// como .wav a la frecuencia de su nota de referencia, y las notas del tracker quedan en su
// piano roll con su altura (la caja ya toca un sonido más agudo o más grave según la nota:
// 60 = como está el archivo). El volumen de cada nota, su largo (hasta la nota siguiente del
// mismo canal, como en un tracker) y los efectos que la caja entiende (0xy, Cxx, ECx, EDx)
// pasan tal cual. Una fila del tracker es un paso; el tempo sale del BPM y la velocidad.
// Largo: patrones de 4 compases y la playlist armada (repartirVoces, lo mismo que el MIDI).
//
// GUARDAR: las filas de sonido van al .xm/.mod (cada una es una muestra, con sus canales);
// las filas instrumento (sintetizadores) no caben en un tracker: van a un .mid aparte (JP).

import { NOTA_RAIZ, type ConfigRitmo, type FilaRitmo } from './ritmoAudio';
import { repartirVoces, vueltaDe, midiDeCaja, type FilaConNombre } from './cajaMidi';
import { ctx } from '../audio/contextoAudio';
import { avisarAtencion } from '../comun/pagina';
import { tr } from '../../traducir';
import { escribirMod, escribirXm, leerTracker, wavMono, type Modulo, type MuestraSalida, type NotaSalida, type Salida } from './formatoTracker';

const FILAS_MAX = 32; // muestras que se abren como filas

type NotaP = { n: number; i: number; l: number; v: number; e?: string };

// ---- Abrir ------------------------------------------------------------------------

// Un sonido con bucle se desenrolla hasta `segundos` (la caja no hace bucles de muestra).
function conBucle(pcm: Float32Array, bucle: [number, number] | null, frecuencia: number, segundos: number): Float32Array {
  if (!bucle || bucle[1] < 16) return pcm;
  const [ini, largo] = bucle;
  const total = Math.max(pcm.length, Math.min(Math.round(frecuencia * segundos), frecuencia * 8));
  if (total <= ini + largo) return pcm.subarray(0, ini + largo);
  const out = new Float32Array(total);
  out.set(pcm.subarray(0, ini + largo));
  for (let k = ini + largo; k < total; k++) out[k] = pcm[ini + ((k - ini) % largo)];
  return out;
}

export function vocesDeModulo(mod: Modulo): { muestra: number; notas: NotaP[] }[] {
  // Por canal, en orden: cada nota dura hasta lo siguiente que pase en su canal.
  const porCanal = new Map<number, typeof mod.eventos>();
  for (const e of mod.eventos) {
    if (!porCanal.has(e.canal)) porCanal.set(e.canal, []);
    porCanal.get(e.canal)!.push(e);
  }
  const porMuestra = new Map<number, NotaP[]>();
  for (const evs of porCanal.values()) {
    evs.sort((a, b) => a.fila - b.fila);
    for (let k = 0; k < evs.length; k++) {
      const e = evs[k];
      if (!e.frecuencia || e.muestra < 0) continue;
      const m = mod.muestras[e.muestra];
      if (!m || m.pcm.length < 2) continue;
      let fin = mod.filas;
      for (let j = k + 1; j < evs.length; j++) {
        if (evs[j].frecuencia || evs[j].corte) {
          fin = evs[j].fila;
          break;
        }
      }
      const n = Math.round(NOTA_RAIZ + 12 * Math.log2(e.frecuencia / m.frecuencia));
      const vol = e.volumen ?? m.volumen;
      const nota: NotaP = { n: Math.max(0, Math.min(127, n)), i: e.fila, l: Math.max(1, Math.min(64, fin - e.fila)), v: Math.max(1, Math.round((vol / 64) * 127)) };
      if (e.efecto) nota.e = e.efecto;
      if (!porMuestra.has(e.muestra)) porMuestra.set(e.muestra, []);
      porMuestra.get(e.muestra)!.push(nota);
    }
  }
  return [...porMuestra.entries()].map(([muestra, notas]) => ({ muestra, notas: notas.sort((a, b) => a.i - b.i) }));
}

export async function abrirTrackerEnCaja(
  f: File,
  cfg: ConfigRitmo,
  /** Agrega un sonido como fila de la caja, con su puesta: es de quien contiene la caja. */
  agregarSonido: (archivo: File, puesta: Record<string, unknown>) => Promise<boolean>,
): Promise<{ cambios: Partial<ConfigRitmo>; filas: number; aviso?: string }> {
  const mod = leerTracker(f.name, await f.arrayBuffer());
  let voces = vocesDeModulo(mod);
  if (!voces.length) throw new Error(tr('trk_vacio', 'El archivo no trae notas'));
  let aviso: string | undefined;
  if (voces.length > FILAS_MAX) {
    voces = voces.sort((a, b) => b.notas.length - a.notas.length).slice(0, FILAS_MAX);
    aviso = tr('trk_tope', 'Entraron las {n} muestras que más suenan').replace('{n}', String(FILAS_MAX));
  }
  voces.sort((a, b) => a.muestra - b.muestra);
  // Una fila del tracker = un paso. Fila = 2,5·velocidad/BPM s; paso = 60/(bpm·sub) s.
  const sub = cfg.subdivision;
  const bpm = Math.max(20, Math.min(300, Math.round((24 * mod.bpm) / (mod.velocidad * sub))));
  const dur = 60 / (bpm * sub);
  const nombreDe = (i: number) => mod.muestras[i].nombre || `Muestra ${i + 1}`;
  const r = repartirVoces(
    voces.map((v) => ({ nombre: nombreDe(v.muestra), notas: v.notas })),
    cfg,
    4 * sub,
    (mod.nombre || f.name.replace(/\.[^.]+$/, '')).slice(0, 18),
  );
  r.cambios.bpm = bpm;
  // Los sonidos, de a uno: subir, pegar como fila y ponerle sus notas.
  let hechas = 0;
  for (let j = 0; j < voces.length; j++) {
    const v = voces[j];
    const m = mod.muestras[v.muestra];
    const largoMax = Math.max(...v.notas.map((x) => x.l)) * dur;
    const pcm = conBucle(m.pcm, m.bucle, m.frecuencia, largoMax + 0.2);
    const nombre = nombreDe(v.muestra).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40) || `muestra${v.muestra + 1}`;
    const archivo = new File([wavMono(pcm, m.frecuencia) as unknown as BlobPart], nombre + '.wav', { type: 'audio/wav' });
    avisarAtencion(tr('trk_subiendo', 'Subiendo los sonidos: {k} de {n}').replace('{k}', String(j + 1)).replace('{n}', String(voces.length)));
    if (await agregarSonido(archivo, r.puestas[j] as Record<string, unknown>)) hechas++;
  }
  return { cambios: r.cambios, filas: hechas, aviso };
}

// ---- Guardar ----------------------------------------------------------------------

async function sonidoDe(src: string): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(new URL(src, document.baseURI).href);
    if (!res.ok) return null;
    return await ctx().decodeAudioData(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export type TramoCaja = { inicio: number; largo: number; filas: FilaConNombre[] };

export async function trackerDeCaja(
  ext: 'xm' | 'mod',
  cfg: ConfigRitmo,
  tramos: TramoCaja[],
  nombre: string,
): Promise<{ archivo: Uint8Array | null; midi: Uint8Array | null; aviso?: string }> {
  const hayUnSolo = tramos.some((t) => t.filas.some((x) => x.fila.solo));
  const suena = (f: FilaRitmo) => !f.silenciada && (!hayUnSolo || f.solo);
  const deSonido = (f: FilaRitmo) => !f.instrumento && !!f.src;
  // Los sintetizadores, a un MIDI aparte.
  const tramosInst = tramos.map((t) => ({ ...t, filas: t.filas.filter((x) => !!x.fila.instrumento) }));
  const midi = tramosInst.some((t) => t.filas.some((x) => suena(x.fila))) ? midiDeCaja(cfg, tramosInst) : null;

  // Las muestras: una por fila de sonido.
  const llaves: string[] = [];
  const filaPorLlave = new Map<string, FilaConNombre>();
  for (const t of tramos)
    for (const x of t.filas)
      if (deSonido(x.fila) && suena(x.fila) && !filaPorLlave.has(x.fila.llave)) {
        filaPorLlave.set(x.fila.llave, x);
        llaves.push(x.fila.llave);
      }
  if (!llaves.length) return { archivo: null, midi };
  let aviso: string | undefined;
  const tope = ext === 'mod' ? 31 : 128;
  if (llaves.length > tope) {
    llaves.length = tope;
    aviso = tr('trk_muestras_tope', 'El formato admite {n} muestras: el resto quedó fuera').replace('{n}', String(tope));
  }
  const muestras: MuestraSalida[] = [];
  const numero = new Map<string, number>();
  for (const ll of llaves) {
    const x = filaPorLlave.get(ll)!;
    const b = await sonidoDe(x.fila.src);
    if (!b) continue;
    const pcm = new Float32Array(b.length);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < b.length; i++) pcm[i] += d[i] / b.numberOfChannels;
    }
    if (x.fila.alReves) pcm.reverse();
    numero.set(ll, muestras.length + 1);
    muestras.push({ nombre: x.nombre || `Muestra ${muestras.length + 1}`, pcm, frecuencia: b.sampleRate, panorama: Math.max(-1, Math.min(1, (x.fila.pan || 0) / 100)) });
  }

  // El tempo: 6 ticks por fila y un paso por fila; si el BPM no entra, otra velocidad.
  const sub = cfg.subdivision;
  let velocidad = 6;
  let bpm = (cfg.bpm * sub * velocidad) / 24;
  for (let s = 1; s <= 31 && (bpm < 32 || bpm > 255); s++) {
    const b2 = (cfg.bpm * sub * s) / 24;
    if (b2 >= 32 && b2 <= 255) {
      velocidad = s;
      bpm = b2;
    }
  }
  bpm = Math.max(32, Math.min(255, Math.round(bpm)));

  // Las notas, con sus canales: una fila de patrón (golpes) usa un canal; una con piano
  // roll, los que haga falta para las que se enciman.
  const notas: NotaSalida[] = [];
  const canalesDe = new Map<string, { fin: number }[]>();
  let canales = 0;
  let total = 0;
  let sinCanal = false;
  const nuevoCanal = () => {
    if (canales >= 32) return -1;
    return canales++;
  };
  const lugaresDe = new Map<string, number[]>();
  for (const t of tramos) {
    total = Math.max(total, t.inicio + t.largo);
    for (const x of t.filas) {
      const f = x.fila;
      const num = numero.get(f.llave);
      if (!num || !deSonido(f) || !suena(f)) continue;
      const vuelta = vueltaDe(f, cfg);
      const largoFila = Math.max(1, f.largo);
      if (!lugaresDe.has(f.llave)) lugaresDe.set(f.llave, []);
      if (!canalesDe.has(f.llave)) canalesDe.set(f.llave, []);
      const propios = canalesDe.get(f.llave)!;
      const indices = lugaresDe.get(f.llave)!;
      for (let off = 0; off < t.largo; off += largoFila) {
        for (const nt of vuelta) {
          if (off + nt.i >= t.largo) continue;
          const i = t.inicio + off + nt.i;
          const fila = Math.floor(i + 1e-6);
          const conPiano = !!f.notas;
          const fin = conPiano ? i + nt.l : i + 1e-3;
          // El canal: el primero de esta fila que ya terminó; si no hay, uno nuevo.
          let k = propios.findIndex((c) => c.fin <= i + 1e-6);
          if (k < 0) {
            const ch = nuevoCanal();
            if (ch < 0) {
              sinCanal = true;
              continue;
            }
            propios.push({ fin: 0 });
            indices.push(ch);
            k = propios.length - 1;
          }
          propios[k].fin = fin;
          const canal = indices[k];
          const retraso = Math.max(0, Math.min(velocidad - 1, Math.round((i - fila) * velocidad)));
          notas.push({
            fila,
            canal,
            muestra: num,
            semis: nt.n - NOTA_RAIZ + (f.tono || 0),
            volumen: (nt.v / 127) * 64 * ((f.volumen ?? 100) / 100),
            efecto: nt.e,
            retraso: retraso || undefined,
          });
          // Con piano roll, la nota se corta donde termina (si ahí no empieza otra).
          if (conPiano) {
            const filaFin = Math.round(i + nt.l);
            notas.push({ fila: filaFin, canal, muestra: 0, semis: 0, volumen: 0, corte: true });
          }
        }
      }
    }
  }
  // Un corte no pisa a una nota que empieza en la misma fila y canal.
  const ocupadas = new Set(notas.filter((n) => !n.corte).map((n) => n.fila + ':' + n.canal));
  const finales = notas.filter((n) => !n.corte || !ocupadas.has(n.fila + ':' + n.canal));
  if (sinCanal) aviso = tr('trk_canales_tope', 'Había más de 32 canales: algunas notas quedaron fuera');
  const salida: Salida = { nombre, bpm, velocidad, canales: Math.max(1, canales), filas: Math.max(1, total), muestras, notas: finales };
  return { archivo: ext === 'mod' ? escribirMod(salida) : escribirXm(salida), midi, aviso };
}
