// UN MODELO 3D QUE ALGUIEN GIRA, LO VEN GIRAR TODOS (2026-09-27, JP: «ojalá»).
//
// Como el sonido (sonidoVivo.ts): efímero, por el socket del tablero, sin pasar por la
// base. El canal es la IDEA del modelo, no la tarjeta: se ve igual desde afuera que desde
// adentro. Dos cosas viajan:
//   - `vista`: dónde quedó la cámara (az, pol, zoom) mientras alguien arrastra; con `fin`
//              se soltó.
//   - `anim`:  alguien disparó la animación (clic o pasar por encima).
// Si el último giro queda guardado lo decide la idea (`config.modelo.guardarGiro`); eso lo
// guarda quien gira, si puede, por los procedimientos de siempre.

import { enviarCrudo } from '../comun/enVivo';

export type VistaModelo = { az: number; pol: number; zoom: number };

export type MensajeModelo = {
  pid: number;
  nombre: string;
  idea: number;
  que: 'vista' | 'anim';
  vista?: VistaModelo;
  fin?: boolean;
};

// FRENO: un mensaje cada CADA ms por idea, con la cola final; el `fin` sale enseguida.
const CADA = 50;
const pendientes = new Map<number, { vista: VistaModelo; reloj: number | null; ultimo: number }>();

/** Cuenta a los demás cómo quedó la cámara de este modelo. */
export function emitirVista(idea: number, vista: VistaModelo, fin = false): void {
  if (!Number.isFinite(idea) || idea <= 0) return;
  let p = pendientes.get(idea);
  if (!p) {
    p = { vista, reloj: null, ultimo: 0 };
    pendientes.set(idea, p);
  }
  p.vista = vista;
  const salir = (esFin: boolean) => {
    const q = pendientes.get(idea);
    if (!q) return;
    if (q.reloj !== null) window.clearTimeout(q.reloj);
    q.reloj = null;
    q.ultimo = Date.now();
    enviarCrudo({ tipo: 'modelo', idea, que: 'vista', vista: q.vista, fin: esFin });
    if (esFin) pendientes.delete(idea);
  };
  if (fin) {
    salir(true);
    return;
  }
  const falta = CADA - (Date.now() - p.ultimo);
  if (falta <= 0) salir(false);
  else if (p.reloj === null) p.reloj = window.setTimeout(() => salir(false), falta);
}

/** Alguien disparó la animación de este modelo. */
export function emitirAnimacion(idea: number): void {
  if (!Number.isFinite(idea) || idea <= 0) return;
  enviarCrudo({ tipo: 'modelo', idea, que: 'anim' });
}

const oyentes = new Map<number, Set<(m: MensajeModelo) => void>>();

export function escucharModelo(idea: number, f: (m: MensajeModelo) => void): () => void {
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

const numero = (v: unknown, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : def);

/** Lo llama `tiempoReal` con cada mensaje `modelo` que llega. */
export function recibirModelo(m: Record<string, unknown>): void {
  const idea = Number(m.idea);
  const s = oyentes.get(idea);
  if (!s || s.size === 0) return;
  const que = m.que === 'anim' ? 'anim' : m.que === 'vista' ? 'vista' : null;
  if (!que) return;
  const msg: MensajeModelo = {
    pid: Number(m.pid) || 0,
    nombre: typeof m.nombre === 'string' ? m.nombre : '',
    idea,
    que,
    fin: m.fin === true,
  };
  if (que === 'vista') {
    const v = (m.vista || {}) as Record<string, unknown>;
    msg.vista = { az: numero(v.az, 0), pol: numero(v.pol, 1.2), zoom: numero(v.zoom, 1) };
  }
  s.forEach((f) => f(msg));
}

// LAS ANIMACIONES QUE TRAE CADA MODELO. Las sabe el visor al cargar el archivo; la
// ventana de configurar las lista para elegir cuál se usa.
const clips = new Map<number, string[]>();
export function anotarClips(idea: number, nombres: string[]): void {
  clips.set(idea, nombres);
}
export function clipsDe(idea: number): string[] {
  return clips.get(idea) || [];
}
