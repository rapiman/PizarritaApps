// GUARDAR CON ESPERA (2026-10-03, bloque G3 del progreso de los programas). Varias piezas guardaban
// «cuando se queda quieto» con su propio reloj a mano (el estado de PizarrAmp, el juego de la caja,
// el color del título 3D…). Acá, una sola manera: `conEspera(ms, fn)` llama a `fn` con lo ÚLTIMO que
// se le puso, `ms` después del último `poner`. `ya()` lo manda ahora (si había algo); `cancelar()`
// lo descarta.
export type ConEspera<T> = { poner: (v: T) => void; ya: () => void; cancelar: () => void; pendiente: () => boolean };

export function conEspera<T>(ms: number, fn: (v: T) => void): ConEspera<T> {
  let reloj = 0;
  let hay = false;
  let ultimo: T;
  const ya = () => {
    window.clearTimeout(reloj);
    reloj = 0;
    if (!hay) return;
    hay = false;
    fn(ultimo);
  };
  return {
    poner: (v) => {
      ultimo = v;
      hay = true;
      window.clearTimeout(reloj);
      reloj = window.setTimeout(ya, ms);
    },
    ya,
    cancelar: () => {
      window.clearTimeout(reloj);
      reloj = 0;
      hay = false;
    },
    pendiente: () => hay,
  };
}
