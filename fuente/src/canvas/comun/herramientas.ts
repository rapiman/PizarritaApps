// LAS HERRAMIENTAS DEL CONTENEDOR, PUESTAS EN EL KIT (2026-12-10, docs/anfitrion.md, «Qué es del
// programa y qué del contenedor»). Lo genérico que un programa usa para hacer lo suyo (filtros de
// sonido, leer medios, codificar) lo pone quien aloja al arrancar, como el servidor
// (comun/servidor.ts) o el cargador de librerías (comun/vendor.ts): Pizarrita en main.tsx, la página
// suelta en entrega/etiqueta.tsx. El programa pregunta y, si una falta, no ofrece lo que depende de
// ella. Los tipos son del contrato (anfitrion/anfitrion.ts).
import type { HerramientasAnfitrion } from '../anfitrion/anfitrion';

let puestas: HerramientasAnfitrion = {};

/** Lo llama quien aloja, una vez al arrancar. */
export function ponerHerramientas(h: HerramientasAnfitrion): void {
  puestas = { ...puestas, ...h };
}

/** Las herramientas que hay (las que no, faltan). */
export function herramientas(): HerramientasAnfitrion {
  return puestas;
}
