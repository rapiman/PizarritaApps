// LO QUE ALGUIEN TOCA, LO OYEN TODOS LOS QUE MIRAN LA PIZARRITA (2026-09-25, JP).
//
// Por el socket del tablero (como los gestos de enVivo.ts, efímero, sin pasar por la base)
// viaja lo que suena: el play, la pausa y el stop de una caja o una canción (con el instante
// en que arranca), el golpe de una fila, y las notas que se tocan en un instrumento, en el
// teclado del computador de la caja o en el piano roll. Cada navegador lo hace sonar con sus
// propios instrumentos y sonidos, así que llega con el retraso de la red (unas decenas de
// milisegundos) y no con el audio de quien toca.
//
// El canal es la IDEA que suena (la caja, la canción o el instrumento), no la tarjeta: se
// oye igual desde adentro que desde afuera.
//
// El navegador no deja sonar nada hasta que la persona toca la página una vez; si llega
// sonido y todavía no se puede, se avisa una vez.

import { enviarCrudo } from '../comun/enVivo';
import { ctx } from './contextoAudio';
import { avisarAtencion } from '../comun/pagina';
import { tr } from '../../traducir';

export type Sonido = {
  pid: number;
  nombre: string;
  idea: number;
  que: 'play' | 'pausa' | 'parar' | 'golpe' | 'nota' | 'nota_off' | 'nota_ya' | 'rueda';
  t?: number; // play/pausa: segundos de la caja
  fila?: string; // golpe/notas de una fila: su llave (bolsa:idea)
  n?: number; // nota MIDI
  v?: number; // intensidad
  id?: string; // nota sostenida: con qué se la suelta
  cual?: 'pitch' | 'mod' | 'presion'; // rueda: cuál
  r?: number; // rueda: dónde quedó (pitch -1..1, mod 0..1)
  s?: number; // play: la semilla del azar de la caja (así todos oyen lo mismo)
  // CAJA MADRE (2026-10-08): play/parar de una madre llevan su tempo y las salas de sus hijas
  // (el servidor se los pasa también a quienes miran cada hija: el celular supeditado).
  bpm?: number;
  hijas?: number[];
};

type SinQuien = Omit<Sonido, 'pid' | 'nombre'>;

/** Cuenta a los demás lo que empezó a sonar acá. */
export function emitirSonido(s: SinQuien): void {
  if (!Number.isFinite(s.idea) || s.idea <= 0) return;
  enviarCrudo({ tipo: 'sonido', ...s });
}

const oyentes = new Map<number, Set<(s: Sonido) => void>>();

export function escucharSonido(idea: number, f: (s: Sonido) => void): () => void {
  if (!Number.isFinite(idea) || idea <= 0) return () => undefined;
  let s = oyentes.get(idea);
  if (!s) {
    s = new Set();
    oyentes.set(idea, s);
  }
  s.add(f);
  return () => {
    const t = oyentes.get(idea);
    if (!t) return;
    t.delete(f);
    if (t.size === 0) oyentes.delete(idea);
  };
}

let avisado = false;

/** Lo llama `tiempoReal` con cada mensaje `sonido` que llega. */
export function recibirSonido(m: Record<string, unknown>): void {
  const idea = Number(m.idea);
  const s = oyentes.get(idea);
  if (!s || s.size === 0) return;
  const c = ctx();
  if (c.state === 'suspended') {
    void c.resume().catch(() => undefined);
    if (!avisado && (m.que === 'play' || m.que === 'nota' || m.que === 'nota_ya' || m.que === 'golpe')) {
      avisado = true;
      const quien = typeof m.nombre === 'string' && m.nombre ? m.nombre : tr('alguien', 'Alguien');
      avisarAtencion(`${quien} ${tr('esta_tocando', 'está tocando: toque la página para escucharlo.')}`);
    }
  }
  const msg: Sonido = {
    pid: Number(m.pid) || 0,
    nombre: typeof m.nombre === 'string' ? m.nombre : '',
    idea,
    que: m.que as Sonido['que'],
    t: m.t === undefined ? undefined : Number(m.t),
    fila: typeof m.fila === 'string' ? m.fila : undefined,
    n: m.n === undefined ? undefined : Math.max(0, Math.min(127, Math.round(Number(m.n)))),
    v: m.v === undefined ? undefined : Math.max(1, Math.min(127, Math.round(Number(m.v)))),
    id: typeof m.id === 'string' ? m.id : undefined,
    cual: m.cual === 'pitch' || m.cual === 'mod' ? m.cual : undefined,
    r: m.r === undefined ? undefined : Math.max(-1, Math.min(1, Number(m.r) || 0)),
    s: m.s === undefined || !Number.isFinite(Number(m.s)) ? undefined : Number(m.s) >>> 0,
    bpm: m.bpm === undefined || !Number.isFinite(Number(m.bpm)) ? undefined : Math.max(20, Math.min(300, Number(m.bpm))),
  };
  s.forEach((f) => f(msg));
}

/** El número de idea que va en una llave `bolsa:idea`. */
export function ideaDeLlave(llave: string | undefined): number {
  if (!llave) return 0;
  const n = Number(llave.split(':').pop());
  return Number.isFinite(n) ? n : 0;
}
