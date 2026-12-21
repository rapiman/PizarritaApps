// QUIÉN TIENE ABIERTA CADA IDEA (§11, D2; 2026-10-03). Cada tarjeta abierta (adentro, elegida o
// editando) le dice al servidor de tiempo real que la tiene abierta y cómo (mirando o editando);
// el servidor le cuenta a cada uno quiénes MÁS la tienen: con cuenta, por su nombre; los anónimos,
// solo cuántos son (el ojo de la especificación). Nada se guarda: se va con la conexión.
import { useEffect, useState } from 'react';
import { EVENTO_CONECTADO, enviarCrudo } from './enVivo';

export type Presencia = { quienes: { nombre: string; edita: boolean }[]; anonimos: number };
const NADIE: Presencia = { quienes: [], anonimos: 0 };

const presencias = new Map<number, Presencia>();
const oyentes = new Map<number, Set<() => void>>();

/** Lo llama tiempoReal.ts con cada `idea_presencia`. */
export function recibirPresencia(m: Record<string, unknown>): void {
  const idea = Number(m.idea);
  if (!Number.isFinite(idea)) return;
  const quienes = Array.isArray(m.quienes)
    ? (m.quienes as { nombre?: unknown; edita?: unknown }[]).map((q) => ({ nombre: String(q.nombre || ''), edita: q.edita === true }))
    : [];
  const anonimos = Number(m.anonimos) || 0;
  presencias.set(idea, quienes.length === 0 && anonimos === 0 ? NADIE : { quienes, anonimos });
  oyentes.get(idea)?.forEach((f) => f());
}

export function presenciaDe(idea: number): Presencia {
  return presencias.get(idea) || NADIE;
}

/** Quiénes más tienen abierta esta idea (se actualiza solo). */
export function usePresencia(idea: number): Presencia {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    let s = oyentes.get(idea);
    if (!s) oyentes.set(idea, (s = new Set()));
    s.add(f);
    return () => {
      s!.delete(f);
    };
  }, [idea]);
  return presenciaDe(idea);
}

// Lo que esta página tiene abierto, para volver a decirlo si el socket se reconecta. La misma idea
// puede estar abierta en dos tarjetas: se cuenta cuántas la miran y cuántas la editan.
const cuentas = new Map<number, { mira: number; edita: number }>();
const dicho = new Map<number, 'mira' | 'edita'>();
if (typeof window !== 'undefined') {
  window.addEventListener(EVENTO_CONECTADO, () => {
    for (const [idea, como] of dicho) enviarCrudo({ tipo: 'idea_abierta', idea, como });
  });
}
function decir(idea: number): void {
  const c = cuentas.get(idea);
  const como = c && c.edita > 0 ? 'edita' : c && c.mira > 0 ? 'mira' : null;
  if ((dicho.get(idea) ?? null) === como) return;
  if (como === null) {
    dicho.delete(idea);
    cuentas.delete(idea);
    presencias.delete(idea);
  } else dicho.set(idea, como);
  enviarCrudo({ tipo: 'idea_abierta', idea, como });
}

/** Esta página abre una idea (mirando o editando). Devuelve con qué cerrarla. */
export function abrirIdea(idea: number, como: 'mira' | 'edita'): () => void {
  if (!(idea > 0)) return () => undefined;
  let c = cuentas.get(idea);
  if (!c) cuentas.set(idea, (c = { mira: 0, edita: 0 }));
  c[como] += 1;
  decir(idea);
  let cerrada = false;
  return () => {
    if (cerrada) return;
    cerrada = true;
    const k = cuentas.get(idea);
    if (k) k[como] = Math.max(0, k[como] - 1);
    decir(idea);
  };
}
