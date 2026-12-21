// LA MESA DE JUEGO POR EL SOCKET (2026-09-25). La partida vive en el servidor de tiempo real
// (`tiempo-real/mesas.js`); acá solo se pide mirar una mesa, se mandan las jugadas y se
// reparte lo que llega (`mesa_estado`, `mesa_records`, `mesa_error`) a quien la esté
// mostrando: la tarjeta de afuera (el mazo) o el programa de adentro.

import { enviarCrudo } from '../comun/enVivo';

export type Oyente = (m: Record<string, unknown>) => void;

const oyentes = new Map<number, Set<Oyente>>();

/** Mira una mesa: pide su estado y recibe todo lo que llegue de ella. Devuelve con qué dejar. */
export function verMesa(idea: number, f: Oyente): () => void {
  if (!Number.isFinite(idea) || idea <= 0) return () => undefined;
  let s = oyentes.get(idea);
  if (!s) {
    s = new Set();
    oyentes.set(idea, s);
  }
  s.add(f);
  // Aunque ya la mirara otro componente, se pide de nuevo: el que llega necesita el estado.
  enviarCrudo({ tipo: 'mesa_ver', idea });
  return () => {
    const t = oyentes.get(idea);
    if (!t) return;
    t.delete(f);
    if (t.size === 0) {
      oyentes.delete(idea);
      enviarCrudo({ tipo: 'mesa_dejar', idea });
    }
  };
}

/** Manda algo a la mesa (`mesa_sentar`, `mesa_jugar`…). false si no hay socket. */
export function mandarMesa(tipo: string, idea: number, datos: Record<string, unknown> = {}): boolean {
  return enviarCrudo({ ...datos, tipo, idea });
}

/** Lo llama `tiempoReal` con cada mensaje `mesa_*` que llega. */
export function recibirMesa(m: Record<string, unknown>): void {
  oyentes.get(Number(m.idea))?.forEach((f) => f(m));
}

/** Al (re)conectar el socket: se vuelve a pedir cada mesa que se está mostrando. */
export function reengancharMesas(): void {
  for (const idea of oyentes.keys()) enviarCrudo({ tipo: 'mesa_ver', idea });
}
