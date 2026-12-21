// LO QUE SE TOCÓ Y LO NUEVO ADENTRO DE UNA IDEA (§13: «el programa genera su marca de nuevo»;
// 2026-10-03; migrations/2026-10-03_lugares_nuevos.sql).
//
// · `tocarLugar(idea, lugar)`: el programa avisa qué lugar cambió al guardar (la celda, el día). Se
//   juntan y salen de a 2 segundos a la tanda abierta de quien edita (`guardardato_tanda_lugares`).
// · `useLugaresNuevos(idea, bolsa)`: los lugares que tocaron los OTROS desde la última mirada de
//   quien mira (la visita anterior, de hace más de media hora). El programa los marca.
// Los lugares van como en las citas (citas.ts): `hc=B3`, `dia=2026-10-02`…
import { useEffect, useState } from 'react';
import { consultarServidor, pedirServidor } from './servidor';
import { lugarAHash, lugarDeHash, type Lugar } from './lugares';

type W = { sesion?: string; getIdiomaValido?: () => string };

const pendientes = new Map<number, { lugares: Set<string>; reloj: number }>();

export function tocarLugar(idea: number, lugar: Lugar): void {
  const w = window as unknown as W;
  if (!(idea > 0) || !w.sesion) return;
  let p = pendientes.get(idea);
  if (!p) {
    p = { lugares: new Set(), reloj: 0 };
    pendientes.set(idea, p);
  }
  // Un trozo de texto lleva además el comienzo de lo que dice (`dice`), para encontrarlo aunque el texto
  // haya cambiado después (TextoVivo).
  const dice = lugar.tipo === 'trozo' && lugar.texto ? '&dice=' + encodeURIComponent(lugar.texto.slice(0, 40)) : '';
  p.lugares.add(lugarAHash(lugar) + dice);
  if (p.reloj) return;
  p.reloj = window.setTimeout(() => {
    const q = pendientes.get(idea);
    pendientes.delete(idea);
    if (!q || q.lugares.size === 0) return;
    // Por el servidor que pone quien aloja (servidor.ts): en Pizarrita agrega la sesión y el idioma.
    void pedirServidor('guardardato_tanda_lugares', { idea, lugares: [...q.lugares].slice(0, 100).join('|') }).catch(() => undefined);
  }, 2000);
}

export function useLugaresNuevos(idea: number, bolsa: number): Lugar[] {
  const [lugares, setLugares] = useState<Lugar[]>([]);
  useEffect(() => {
    const w = window as unknown as W;
    if (!(idea > 0) || !w.sesion) return;
    let vale = true;
    consultarServidor<{ lugar?: string }>('consulta_lugares_nuevos', { sesion: w.sesion, idea, bolsa: bolsa || idea }).then(
      (r) => {
        if (!vale) return;
        const ls = (r.rows || []).map((f) => (f && f.lugar ? lugarDeHash(f.lugar) : null)).filter((l): l is Lugar => !!l);
        setLugares(ls);
      },
      () => undefined,
    );
    return () => {
      vale = false;
    };
  }, [idea, bolsa]);
  return lugares;
}
