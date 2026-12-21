// EDITAR EL MONTAJE ENTRE VARIOS, EN VIVO (2026-09-28; JP: «6 dale… si dale está bien»).
//
// El montaje ya no se guarda entero: se guardan LOS CAMBIOS, clip por clip. Un cambio es una
// llave con su valor nuevo (null = se quitó):
//   `c:<clip>`   el clip entero y su pista: { p: <pista>, v: <clip> }
//   `p:<pista>`  la pista sin sus clips (silenciada, bloqueada, eq…)
//   `orden`      el orden de las pistas (lista de ids)
//   `s:<sub>`    un subtítulo
//   `g:<clave>`  algo del montaje entero (libre, subsGrabar, marcas, cuadro)
// El servidor (UploadController::cambiosVideo) los aplica sobre lo que tiene guardado, así lo que
// hace cada uno queda aunque los dos guarden a la vez; si dos tocan el mismo clip, gana el último.
// Deshacer aplica los cambios al revés solo de lo propio (no borra lo del otro).
//
// Por el socket de la pizarrita (tipo `montaje`, efímero, no pasa por la base) viaja lo que
// cada uno está haciendo mientras lo hace (`que: 'cambios'`) y dónde está (`que: 'aca'`: su
// cabezal y el clip que tiene elegido), para la presencia.

import { enviarCrudo } from '../comun/enVivo';
import type { Cambios } from './cambiosMontaje';

export { aplicarCambios, diferencias, hayCambios } from './cambiosMontaje';
export type { Cambios } from './cambiosMontaje';

// ---- el socket ----

export type Presente = { pid: number; nombre: string; cursor: number; clip: string | null; visto: number };
export type MensajeMontaje = { pid: number; nombre: string; idea: number; que: string; cambios?: Cambios; fin?: boolean; cursor?: number; clip?: string | null };

const oyentes = new Map<number, Set<(m: MensajeMontaje) => void>>();

export function escucharMontaje(idea: number, f: (m: MensajeMontaje) => void): () => void {
  let s = oyentes.get(idea);
  if (!s) {
    s = new Set();
    oyentes.set(idea, s);
  }
  s.add(f);
  return () => {
    oyentes.get(idea)?.delete(f);
  };
}

/** Manda algo del montaje a los demás que miran la pizarrita. Muy grande no va (tope del socket). */
export function mandarMontaje(idea: number, datos: Record<string, unknown>): boolean {
  const m = { ...datos, tipo: 'montaje', idea };
  if (JSON.stringify(m).length > 60000) return false;
  return enviarCrudo(m);
}

/** Lo llama `tiempoReal` con cada mensaje `montaje` que llega. */
export function recibirMontaje(m: Record<string, unknown>): void {
  const idea = Number(m.idea);
  const pid = Number(m.pid);
  if (!Number.isFinite(idea) || !Number.isFinite(pid)) return;
  const x: MensajeMontaje = {
    pid,
    nombre: typeof m.nombre === 'string' ? m.nombre : '',
    idea,
    que: String(m.que || ''),
    cambios: m.cambios && typeof m.cambios === 'object' && !Array.isArray(m.cambios) ? (m.cambios as Cambios) : undefined,
    fin: m.fin === true,
    cursor: Number.isFinite(Number(m.cursor)) ? Number(m.cursor) : undefined,
    clip: typeof m.clip === 'string' ? m.clip : null,
  };
  oyentes.get(idea)?.forEach((f) => f(x));
}

// El color de cada uno (por su número de conexión) y sus iniciales.
const COLORES = ['#ff7a59', '#4fc3f7', '#aed581', '#ba68c8', '#ffd54f', '#4db6ac', '#f06292', '#9575cd'];
export const colorDe = (pid: number): string => COLORES[Math.abs(pid) % COLORES.length];
export function inicialesDe(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  return (partes.length > 1 ? partes[0][0] + partes[1][0] : partes[0].slice(0, 2)).toUpperCase();
}
