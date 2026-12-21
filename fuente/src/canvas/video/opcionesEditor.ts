// LAS OPCIONES Y LOS TAMAÑOS DE EDIT PRO (2026-11-02, PLAN-CONSOLIDACION §13.7): lo que el REPRODUCTOR
// necesita leer (la casetera y el mixer abajo cambian el alto del MediaPlayer) sin bajar el editor.
// Vivía en editorVideoComun.tsx, que arrastra el montaje, el sonido previo y el motor de animación
// (~30 KB sin comprimir) a quien solo escucha; editorVideoComun re-exporta esto.
import { guardarPref, leerPref } from '../comun/preferencias';
import { guardarDisposicion, leerDisposicion } from '../comun/disposicion';

export interface Tamanos {
  browser: number;
  lado: number;
  cabeceras: number;
  visor: number | null; // alto de la parte de arriba (null = el de siempre)
  pistas: Record<string, number>;
  // El alto del mixer abajo del multipista.
  mixer?: number;
}

export const TAMANOS_INICIO: Tamanos = { browser: 190, lado: 210, cabeceras: 112, visor: null, pistas: {} };

export const OPCIONES: Record<string, string> = {
  pz_mp_casetera: 'casetera',
  pz_mp_mixer_abajo: 'mixerAbajo',
  pz_mp_mixer_oculto: 'mixerOculto',
  pz_metronomo: 'metronomo',
  pz_cuenta: 'cuenta',
  pz_tomas: 'tomas',
};

// LO QUE ES DE LA IDEA (disposicion.ts, 2026-10-08): la casetera y el mixer abajo (o escondido) son
// de cómo está armado ese Edit Pro, igual para todos; el metrónomo, la cuenta y las tomas son de
// cada uno (en su navegador).
const OPCIONES_DE_LA_IDEA = new Set(['casetera', 'mixerAbajo', 'mixerOculto']);

export function leerOpcion(llave: string, idea = 0): boolean {
  const nombre = OPCIONES[llave] || llave;
  if (OPCIONES_DE_LA_IDEA.has(nombre)) return leerDisposicion(idea, `editpro.${nombre}`, false, ['editpro', nombre]);
  return leerPref('editpro', nombre, false);
}

export function guardarOpcion(llave: string, v: boolean, idea = 0): void {
  const nombre = OPCIONES[llave] || llave;
  if (OPCIONES_DE_LA_IDEA.has(nombre)) guardarDisposicion(idea, `editpro.${nombre}`, v);
  else guardarPref('editpro', nombre, v);
}

export function leerTamanos(idea = 0): Tamanos {
  try {
    const g = leerDisposicion<Partial<Tamanos>>(idea, 'editpro.tamanos', {}, ['editpro', 'tamanos']);
    return { ...TAMANOS_INICIO, ...g, pistas: { ...(g.pistas || {}) } };
  } catch {
    return { ...TAMANOS_INICIO };
  }
}
