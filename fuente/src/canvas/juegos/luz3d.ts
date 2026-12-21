// LA LUZ 3D DE LA PIZARRITA (2026-09-30, JP): un sol que comparten todos los objetos 3D de una
// pizarra (modelos y títulos), fijo en el mundo: al girar un objeto, el lado que queda lejos del
// sol se ve en sombra. Se elige en «Cómo se ve» (ConfigLuz.tsx) y se hereda a lo de adentro como
// el tema (`bolsas.luz`, `sp_estilo`). Sin elegir en ninguna parte, el de LUZ_POR_DEFECTO.
//
// Mientras se mueven las perillas, la luz nueva se ve en vivo sin guardar (`luzEnVivo`); al
// soltar se guarda y el estilo vuelve con ella.

import { useEffect, useState } from 'react';
import { useEstilo } from '../../estilo';

export type Luz3D = {
  az: number; // de qué lado viene, en grados: 0 de frente, 90 de la derecha, -90 de la izquierda
  alt: number; // altura en grados: 0 al ras, 90 desde arriba
  color: string; // #rrggbb
  intensidad: number; // 0 a 3
  ambiente: number; // la luz pareja que aclara lo que está en sombra: 0 a 1.5
};

// Arriba a la izquierda, un poco de frente: la de las fotos de estudio.
export const LUZ_POR_DEFECTO: Luz3D = { az: -45, alt: 45, color: '#ffffff', intensidad: 1.6, ambiente: 0.5 };

export function leerLuz(texto: string | null | undefined): Luz3D {
  if (!texto) return LUZ_POR_DEFECTO;
  try {
    const o = JSON.parse(texto) as Record<string, unknown>;
    const num = (v: unknown, min: number, max: number, def: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
    };
    return {
      az: num(o.az, -180, 180, LUZ_POR_DEFECTO.az),
      alt: num(o.alt, 0, 90, LUZ_POR_DEFECTO.alt),
      color: typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : LUZ_POR_DEFECTO.color,
      intensidad: num(o.intensidad, 0, 3, LUZ_POR_DEFECTO.intensidad),
      ambiente: num(o.ambiente, 0, 1.5, LUZ_POR_DEFECTO.ambiente),
    };
  } catch {
    return LUZ_POR_DEFECTO;
  }
}

// La dirección desde la que llega (un punto lejos, en esa dirección): el visor pone ahí el sol.
// Mismos ejes que la cámara de Modelo3D: az 0 = el frente (+z), y hacia arriba.
export function direccionLuz(l: Luz3D, distancia = 10): [number, number, number] {
  const a = (l.az * Math.PI) / 180;
  const h = (l.alt * Math.PI) / 180;
  return [distancia * Math.cos(h) * Math.sin(a), distancia * Math.sin(h), distancia * Math.cos(h) * Math.cos(a)];
}

// La que se está probando en la ventana de configurar, antes de guardarla.
let enVivo: Luz3D | null = null;
const oyentes = new Set<() => void>();
export function luzEnVivo(l: Luz3D | null): void {
  enVivo = l;
  oyentes.forEach((f) => f());
}

// La luz que rige en la pizarrita que se mira (la que se está probando gana).
export function useLuz3D(): Luz3D {
  const estilo = useEstilo();
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    oyentes.add(f);
    return () => {
      oyentes.delete(f);
    };
  }, []);
  return enVivo || leerLuz(estilo?.luz);
}
