// LA CAJA DE RITMOS Y LOS ARCHIVOS MIDI (2026-09-24). Abrir: cada pista (canal) del
// archivo es una fila instrumento con el TinySynth y su sonido General MIDI; la percusión
// (canal 10) se separa en una fila por golpe (bombo, caja, hi-hat…) con el TinySynth en
// batería. Un archivo largo se corta en patrones de 4 compases, los repetidos se juntan y
// la playlist queda armada con ellos. Guardar: el patrón a la vista (PAT) o la playlist
// entera (SONG), una pista por fila.
import { aPasos, escribirMidi, nombreBateria, notaBateriaDe, type ArchivoMidi, type PistaSalida } from './midi';
import { NOTA_RAIZ, PASOS_MAX_ROLLO, type BloquePlaylist, type ConfigRitmo, type FilaRitmo, type Nota, type PatronCaja } from './ritmoAudio';

type NotaP = { n: number; i: number; l: number; v: number; e?: string };

// ---------- abrir ----------

export interface PlanMidi {
  crear: { idea: Record<string, unknown>; puesta: Record<string, unknown> }[];
  cambios: Partial<ConfigRitmo>;
  patrones: number; // cuántos patrones nuevos (0 = todo en el patrón a la vista)
}

export function planDeMidi(a: ArchivoMidi, cfg: ConfigRitmo, nombreArchivo: string): PlanMidi {
  const sub = cfg.subdivision;
  const voces: { nombre: string; estado: Record<string, unknown>; notas: NotaP[] }[] = [];
  for (const v of a.voces) {
    const notas = aPasos(v.notas, a.ppq, sub);
    if (v.canal === 9) {
      const porGolpe = new Map<number, NotaP[]>();
      for (const x of notas) {
        if (!porGolpe.has(x.n)) porGolpe.set(x.n, []);
        porGolpe.get(x.n)!.push(x);
      }
      for (const n of [...porGolpe.keys()].sort((p, q) => p - q))
        voces.push({ nombre: nombreBateria(n), estado: { programa: 0, bateria: true }, notas: porGolpe.get(n)! });
    } else {
      voces.push({ nombre: v.nombre || `Canal ${v.canal + 1}`, estado: { programa: v.programa }, notas });
    }
  }
  const compas = Math.max(1, Math.round(a.compas * sub));
  const r = repartirVoces(voces, cfg, compas, nombreArchivo);
  const idea = (estado: Record<string, unknown>) => ({ instrumento: { plugin: 'tinySynth', estado } });
  const crear = voces.map((v, j) => ({ idea: idea(v.estado), puesta: r.puestas[j] }));
  r.cambios.bpm = Math.max(20, Math.min(300, Math.round(a.bpm)));
  return { crear, cambios: r.cambios, patrones: r.patrones };
}

// REPARTIR NOTAS EN LA CAJA (lo usan el MIDI y los trackers, archivos/trackerCaja.ts): lo que
// cabe en un patrón va al patrón a la vista; lo largo, en trozos de 4 compases, con los
// repetidos juntos y la playlist armada. Devuelve la puesta de cada voz y los cambios de la
// caja (menos el tempo, que pone quien llama).
export function repartirVoces(
  voces: { nombre: string; notas: NotaP[] }[],
  cfg: ConfigRitmo,
  compas: number,
  nombreArchivo: string,
): { puestas: Record<string, unknown>[]; cambios: Partial<ConfigRitmo>; patrones: number } {
  const total = Math.max(1, ...voces.flatMap((v) => v.notas.map((x) => x.i + x.l)));
  const cambios: Partial<ConfigRitmo> = {};
  const puestaBase = (nombre: string) => ({ rotulo: nombre.slice(0, 40), poli: true });

  // Cabe en un patrón: todo al patrón a la vista.
  if (total <= PASOS_MAX_ROLLO) {
    const largo = Math.min(PASOS_MAX_ROLLO, Math.max(compas, Math.ceil(total / compas) * compas));
    const puestas = voces.map((v) => {
      const datos = { notas: v.notas, largo };
      return cfg.patron === 1 ? { ...puestaBase(v.nombre), ...datos } : { ...puestaBase(v.nombre), pp: { [String(cfg.patron)]: datos } };
    });
    return { puestas, cambios, patrones: 0 };
  }

  // Largo: en trozos de 4 compases (o los que quepan en 128 pasos).
  const L = compas >= PASOS_MAX_ROLLO ? PASOS_MAX_ROLLO : Math.min(4 * compas, Math.floor(PASOS_MAX_ROLLO / compas) * compas);
  const trozos = Math.ceil(total / L);
  const r = (x: number) => Math.round(x * 1000) / 1000;
  const firmas = new Map<string, number>(); // firma -> id del patrón
  const siguiente = Math.max(0, ...cfg.patrones.map((p) => p.id)) + 1;
  const nuevos: PatronCaja[] = [];
  const pp: Record<string, { notas: NotaP[]; largo: number }>[] = voces.map(() => ({}));
  const bloques: BloquePlaylist[] = [];
  const base = Math.max(0, ...cfg.playlist.map((b) => b.inicio + b.largo));
  const corto = (nombreArchivo || 'MIDI').slice(0, 18);
  for (let k = 0; k < trozos; k++) {
    const desde = k * L;
    const deTrozo = voces.map((v) =>
      v.notas.filter((x) => x.i >= desde && x.i < desde + L).map((x) => ({ ...x, i: r(x.i - desde), l: r(Math.min(x.l, desde + L - x.i)) })),
    );
    if (deTrozo.every((ns) => ns.length === 0)) continue; // silencio: sin bloque
    const firma = JSON.stringify(deTrozo);
    let id = firmas.get(firma);
    if (id === undefined) {
      id = siguiente + nuevos.length;
      firmas.set(firma, id);
      nuevos.push({ id, nombre: `${corto} ${nuevos.length + 1}` });
      deTrozo.forEach((ns, j) => {
        if (ns.length) pp[j][String(id)] = { notas: ns, largo: L };
      });
    }
    bloques.push({ p: id, pista: 0, inicio: base + desde, largo: L });
  }
  const puestas = voces.map((v, j) => ({ ...puestaBase(v.nombre), pp: pp[j] }));
  cambios.patrones = [...cfg.patrones, ...nuevos];
  cambios.patron = nuevos[0]?.id ?? cfg.patron;
  cambios.playlist = [...cfg.playlist, ...bloques];
  cambios.modo = 'song';
  return { puestas, cambios, patrones: nuevos.length };
}

// ---------- guardar ----------

// Una fila de la caja, como la ve el motor, con su nombre.
export interface FilaConNombre {
  nombre: string;
  fila: FilaRitmo;
}

function esBateria(f: FilaRitmo): boolean {
  if (!f.instrumento) return true; // un sonido (sampler): percusión
  const e = f.instrumento.estado as { bateria?: boolean } | undefined;
  return f.instrumento.plugin === 'tinySynth' && !!e?.bateria;
}

// Las notas de UNA vuelta de la fila (su largo).
export function vueltaDe(f: FilaRitmo, cfg: ConfigRitmo): NotaP[] {
  if (f.notas) return f.notas.filter((x: Nota) => x.i < f.largo).map((x: Nota) => ({ n: x.n, i: x.i, l: x.l, v: x.v, ...(x.e ? { e: x.e } : {}) }));
  const out: NotaP[] = [];
  for (let p = 0; p < f.largo; p++) {
    const g = f.patron[p] || '-';
    if (g === '-') continue;
    out.push({ n: NOTA_RAIZ, i: p, l: 1, v: Math.round((127 * (g === 'X' ? cfg.acento : cfg.normal)) / 100) });
  }
  return out;
}

// `tramos`: dónde suena cada juego de filas (el patrón a la vista una vez, o cada bloque de
// la playlist) — desde qué paso y por cuántos; la fila da las vueltas que quepan.
export function midiDeCaja(cfg: ConfigRitmo, tramos: { inicio: number; largo: number; filas: FilaConNombre[] }[]): Uint8Array {
  const pistas = new Map<string, PistaSalida>();
  let melodico = 0;
  let percusion = 0;
  const hayUnSolo = tramos.some((t) => t.filas.some((x) => x.fila.solo));
  for (const t of tramos) {
    for (const { nombre, fila: f } of t.filas) {
      if (f.silenciada || (hayUnSolo && !f.solo)) continue;
      let ps = pistas.get(f.llave);
      if (!ps) {
        const bat = esBateria(f);
        let canal = 9;
        if (!bat) {
          canal = melodico % 15;
          if (canal >= 9) canal += 1; // el 10 es de la percusión
          melodico += 1;
        }
        const e = f.instrumento?.estado as { programa?: number } | undefined;
        ps = { nombre, canal, programa: bat ? undefined : f.instrumento?.plugin === 'tinySynth' ? Number(e?.programa) || 0 : 0, notas: [] };
        // Un sonido suelto no tiene altura: va a la nota de percusión que su nombre sugiere.
        (ps as PistaSalida & { golpe?: number }).golpe = f.instrumento ? undefined : notaBateriaDe(nombre, percusion++);
        pistas.set(f.llave, ps);
      }
      const golpe = (ps as PistaSalida & { golpe?: number }).golpe;
      const vuelta = vueltaDe(f, cfg);
      const largoFila = Math.max(1, f.largo);
      for (let off = 0; off < t.largo; off += largoFila)
        for (const x of vuelta) if (off + x.i < t.largo) ps.notas.push({ ...x, n: golpe ?? x.n, i: t.inicio + off + x.i });
    }
  }
  return escribirMidi([...pistas.values()].filter((p) => p.notas.length > 0), cfg.bpm, cfg.subdivision);
}
