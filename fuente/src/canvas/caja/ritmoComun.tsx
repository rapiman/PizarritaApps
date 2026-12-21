// LO DE LA CAJA DE RITMOS QUE SE NECESITA SIN LA CAJA (2026-10-01).
//
// La caja (CajaRitmos.tsx) llega diferida: se baja cuando hay una en pantalla
// (diferidos.tsx). Pero Idea.tsx pregunta `esFilaDeCaja` para cualquier tarjeta, y el piano
// roll —que se monta siempre, desde main.tsx— dibuja las figuras. Si lo importaran de
// CajaRitmos.tsx, la caja entera volvería al bundle principal; por eso vive acá.

import type { IdeaData } from '../idea/types';
import { tr } from '../../traducir';

// ¿Esta hija pegada es una FILA de la caja? Los sonidos, y desde el 2026-09-24 los
// instrumentos (un plugin WAM que la caja toca con notas).
export function esFilaDeCaja(h: IdeaData): boolean {
  const t = h.tipo || 'texto';
  // Un video también (2026-10-08): suena su audio (ver `fuenteSonido`, cajaDatos.ts).
  return t === 'audio' || t === 'instrumento' || t === 'video';
}

// LAS FIGURAS: cuántos pasos hay en un tiempo (la subdivisión) y cómo se llama cada paso.
// EL DIBUJO DE UNA FIGURA (JP, 2026-09-24: «que sea el dibujo de la figura»): cabeza,
// plica y tantos corchetes como pida (negra 0, corchea 1, semicorchea 2, fusa 3), y el
// número del grupo arriba en los irregulares (tresillo, quintillo…).
const DIBUJO_FIGURA: Record<number, { corchetes: number; grupo?: number }> = {
  1: { corchetes: 0 },
  2: { corchetes: 1 },
  3: { corchetes: 1, grupo: 3 },
  4: { corchetes: 2 },
  5: { corchetes: 2, grupo: 5 },
  6: { corchetes: 2, grupo: 6 },
  7: { corchetes: 2, grupo: 7 },
  8: { corchetes: 3 },
  16: { corchetes: 4 }, // la semifusa: solo en el imán del piano roll
};
export function nombreFigura(v: number): string {
  if (v === 16) return tr('figura_semifusa', 'semifusas');
  const f = FIGURAS.find((x) => x[0] === v);
  return f ? tr(f[1], f[2]) : '';
}
export function Figura({ sub }: { sub: number }) {
  const d = DIBUJO_FIGURA[sub] || DIBUJO_FIGURA[4];
  const entre = d.corchetes > 3 ? 2.5 : 3.2;
  return (
    <svg className="cr_figura_svg" viewBox="0 0 16 20" aria-hidden="true">
      <ellipse cx="6" cy="16" rx="4" ry="2.8" transform="rotate(-20 6 16)" fill="currentColor" />
      <rect x="9.3" y="3" width="1.3" height="13" fill="currentColor" />
      {Array.from({ length: d.corchetes }, (_, k) => (
        <path key={k} d={`M10.6 ${3 + k * entre} q4 1.6 3.4 5.2 q-0.8-2.6-3.4-3.2 z`} fill="currentColor" />
      ))}
      {d.grupo && (
        <text x="3" y="6.5" fontSize="6.5" fontWeight="bold" fill="currentColor">
          {d.grupo}
        </text>
      )}
    </svg>
  );
}

export const FIGURAS: [number, string, string][] = [
  [1, 'figura_negra', 'negras'],
  [2, 'figura_corchea', 'corcheas'],
  [3, 'figura_tresillo', 'tresillos'],
  [4, 'figura_semicorchea', 'semicorcheas'],
  [5, 'figura_quintillo', 'quintillos'],
  [6, 'figura_seisillo', 'seisillos'],
  [7, 'figura_septillo', 'septillos'],
  [8, 'figura_fusa', 'fusas'],
];
