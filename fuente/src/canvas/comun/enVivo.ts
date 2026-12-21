// LO QUE OTRO ESTÁ HACIENDO, MIENTRAS LO HACE (2026-09-25).
//
// El aviso de la base llega cuando algo YA se guardó. Para que se vea el cambio mientras
// ocurre —una tarjeta que otro arrastra, gira o agranda; un paso de la caja que otro
// enciende; una perilla que otro gira; un trazo mientras se dibuja— viaja por el mismo
// socket de los punteros un mensaje EFÍMERO: no pasa por la base, no se guarda en ninguna
// parte y solo lo reciben los que están mirando la misma pizarrita. Lo que vale sigue
// siendo lo que se guarda por los procedimientos; esto es solo el «mientras tanto».
//
// Dos clases de mensaje:
//   - `vivo`:  cambios a una fila del tablero (x, y, w, r, config…). Durante el gesto van
//              como una capa encima de la fila; con `fin` se asientan en la fila.
//   - `trazo`: el trazo que alguien está dibujando, para pintarlo antes de que se guarde.
//
// El texto viaja por acá solo como FOTO para los que miran (el HTML, cada tanto): quienes
// lo están editando lo reciben por Yjs (TextoVivo.tsx), que es lo que no se pisa.

export type Cambios = Record<string, unknown>;

/** Un cambio en vivo de otra persona. `superior` null = la idea en todas sus puestas. */
export type Vivo = { pid: number; nombre: string; superior: number | null; idea: number; cambios: Cambios; fin: boolean };

/** Un trazo a medio dibujar. `puntos` es la lista entera hasta ahora; `fin` = se soltó. */
export type TrazoVivo = {
  pid: number;
  nombre: string;
  idea: number;
  color: string;
  grosor: number;
  forma: string;
  herramienta: string;
  puntos: number[][];
  fin: boolean;
};

type Enviar = (m: Record<string, unknown>) => void;

let enviar: Enviar | null = null;

/** El socket del tablero se registra acá al conectarse (y se borra con null). */
export function registrarEmisor(f: Enviar | null): void {
  enviar = f;
  // Al (re)conectar, lo que vive del socket (los textos en vivo) vuelve a entrar.
  if (f) window.dispatchEvent(new CustomEvent(EVENTO_CONECTADO));
}

/** Se disparó una conexión nueva del socket del tablero. */
export const EVENTO_CONECTADO = 'pizarrita:socket';
/** Se dispara cuando cambian los trazos guardados de una idea (detail.idea); lo lanza tablero/tiempoReal.ts. */
export const EVENTO_TRAZOS = 'pizarrita:trazos';

/** ¿Hay socket ahora? */
export function hayConexion(): boolean {
  return enviar !== null;
}

/** Un mensaje tal cual, sin freno (el texto en vivo lleva el suyo). */
export function enviarCrudo(m: Record<string, unknown>): boolean {
  if (!enviar) return false;
  enviar(m);
  return true;
}

// `nuevo` es una marca local de la visita.
const NO_VIAJAN = new Set(['nuevo']);

// FRENO: por fila, un mensaje cada CADA ms como mucho, con la cola final (el último
// estado de la ráfaga sale igual). El `fin` sale enseguida y lleva TODO lo cambiado desde
// el último `fin`: es lo que el otro lado asienta en la fila.
const CADA = 50;
// Un cambio suelto (una perilla, un paso de la caja) no sabe cuándo termina el gesto: se
// da por terminado cuando deja de cambiar este rato.
const QUIETO = 250;
type Pendiente = {
  superior: number | null;
  idea: number;
  cambios: Cambios;
  total: Cambios;
  reloj: number | null;
  quieto: number | null;
  ultimo: number;
};
const pendientes = new Map<string, Pendiente>();

function llave(superior: number | null, idea: number): string {
  return `${superior ?? '*'}:${idea}`;
}

function soltar(k: string, fin: boolean): void {
  const p = pendientes.get(k);
  if (!p) return;
  if (p.reloj !== null) window.clearTimeout(p.reloj);
  p.reloj = null;
  p.ultimo = Date.now();
  if (fin) {
    if (p.quieto !== null) window.clearTimeout(p.quieto);
    enviar?.({ tipo: 'vivo', superior: p.superior, idea: p.idea, cambios: p.total, fin: true });
    pendientes.delete(k);
    return;
  }
  if (Object.keys(p.cambios).length > 0) {
    enviar?.({ tipo: 'vivo', superior: p.superior, idea: p.idea, cambios: p.cambios, fin: false });
  }
  p.cambios = {};
}

function acumular(superior: number | null, idea: number, cambios: Cambios): string | null {
  if (!enviar || !Number.isFinite(idea) || idea <= 0) return null;
  const limpio: Cambios = {};
  for (const [c, v] of Object.entries(cambios)) if (!NO_VIAJAN.has(c) && v !== undefined) limpio[c] = v;
  const k = llave(superior, idea);
  let p = pendientes.get(k);
  if (!p) {
    p = { superior, idea, cambios: {}, total: {}, reloj: null, quieto: null, ultimo: 0 };
    pendientes.set(k, p);
  }
  Object.assign(p.cambios, limpio);
  Object.assign(p.total, limpio);
  return k;
}

function frenar(k: string): void {
  const p = pendientes.get(k);
  if (!p) return;
  const falta = CADA - (Date.now() - p.ultimo);
  if (falta <= 0) soltar(k, false);
  else if (p.reloj === null) p.reloj = window.setTimeout(() => soltar(k, false), falta);
}

/**
 * Un gesto en curso (arrastrar, girar, agrandar): se puede llamar en cada `move`. Con
 * `fin` se asienta del otro lado.
 */
export function emitirVivo(superior: number | null, idea: number, cambios: Cambios, fin = false): void {
  const k = acumular(superior, idea, cambios);
  if (k === null) return;
  if (fin) soltar(k, true);
  else frenar(k);
}

/**
 * Un cambio ya hecho en el estado (lo que pasa por `actualizar`): viaja con freno y se
 * asienta solo cuando deja de cambiar. Así girar una perilla no manda la config entera
 * sesenta veces por segundo.
 */
export function emitirCambio(superior: number | null, idea: number, cambios: Cambios): void {
  const k = acumular(superior, idea, cambios);
  if (k === null) return;
  const p = pendientes.get(k)!;
  if (Object.keys(p.total).length === 0) {
    pendientes.delete(k);
    return;
  }
  frenar(k);
  if (p.quieto !== null) window.clearTimeout(p.quieto);
  p.quieto = window.setTimeout(() => soltar(k, true), QUIETO);
}

// El trazo en curso, con el mismo freno (uno cada CADA ms por idea, y el `fin` enseguida).
const trazosPendientes = new Map<number, { datos: Omit<TrazoVivo, 'pid' | 'nombre'>; reloj: number | null; ultimo: number }>();

export function emitirTrazo(datos: Omit<TrazoVivo, 'pid' | 'nombre'>): void {
  if (!enviar) return;
  let p = trazosPendientes.get(datos.idea);
  if (!p) {
    p = { datos, reloj: null, ultimo: 0 };
    trazosPendientes.set(datos.idea, p);
  }
  p.datos = datos;
  const salir = () => {
    const q = trazosPendientes.get(datos.idea);
    if (!q) return;
    if (q.reloj !== null) window.clearTimeout(q.reloj);
    q.reloj = null;
    q.ultimo = Date.now();
    enviar?.({ tipo: 'trazo', ...q.datos });
    if (q.datos.fin) trazosPendientes.delete(datos.idea);
  };
  if (datos.fin) {
    salir();
    return;
  }
  const falta = CADA - (Date.now() - p.ultimo);
  if (falta <= 0) salir();
  else if (p.reloj === null) p.reloj = window.setTimeout(salir, falta);
}

// ---- Lo que llega --------------------------------------------------------------

const oyentesVivo = new Set<(v: Vivo) => void>();
const oyentesTrazo = new Set<(t: TrazoVivo) => void>();

export function escucharVivo(f: (v: Vivo) => void): () => void {
  oyentesVivo.add(f);
  return () => {
    oyentesVivo.delete(f);
  };
}

export function escucharTrazo(f: (t: TrazoVivo) => void): () => void {
  oyentesTrazo.add(f);
  return () => {
    oyentesTrazo.delete(f);
  };
}

/** Lo llama `tiempoReal` con cada mensaje `vivo` o `trazo` que llega. */
export function recibir(m: Record<string, unknown>): void {
  const pid = Number(m.pid);
  const idea = Number(m.idea);
  if (!Number.isFinite(pid) || !Number.isFinite(idea)) return;
  const nombre = typeof m.nombre === 'string' ? m.nombre : '';
  if (m.tipo === 'vivo') {
    const sup = m.superior === null || m.superior === undefined ? null : Number(m.superior);
    const cambios = m.cambios && typeof m.cambios === 'object' ? (m.cambios as Cambios) : {};
    for (const k of NO_VIAJAN) delete cambios[k];
    const v: Vivo = { pid, nombre, superior: sup !== null && Number.isFinite(sup) ? sup : null, idea, cambios, fin: m.fin === true };
    oyentesVivo.forEach((f) => f(v));
    return;
  }
  if (m.tipo === 'trazo') {
    const puntos = Array.isArray(m.puntos) ? (m.puntos as unknown[]).filter((p): p is number[] => Array.isArray(p)) : [];
    const t: TrazoVivo = {
      pid,
      nombre,
      idea,
      color: String(m.color || '#222222'),
      grosor: Number(m.grosor) || 4,
      forma: String(m.forma || ''),
      herramienta: String(m.herramienta || 'lapiz'),
      puntos,
      fin: m.fin === true,
    };
    oyentesTrazo.forEach((f) => f(t));
  }
}
