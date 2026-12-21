import { useEffect, useState } from 'react';

// LAS TARJETAS COMO VENTANAS (2026-09-22). Pieza de la estructura común de los temas:
// minimizar y agrandar una tarjeta, y la lista de «ventanas» de la pizarrita para una
// bandeja o barra de tareas. Es SOLO de este navegador y de esta visita: no se guarda
// en ningún lado —ni en la base ni en el navegador— y al recargar todo vuelve a verse
// (decisión de JP). Pizarrita 2000 no muestra los botones, así que ahí nunca pasa.
// CAMBIO (2026-10-03, JP: el estado de la ventana se guarda «de todos», menos minimizar): agrandada
// y enrollada van en la puesta de la idea (`configcopia.ventana`, Idea.tsx) y las ve todo el que
// entra; esto sigue siendo lo de la visita (minimizada, cerrada) y quién está agrandada ahora.

// `lugar`: 1 pegada, 2 voladora. Un tema decide cuáles van a la bandeja (Ventanas 95:
// solo las voladoras, que son las ventanas; las pegadas son parte del documento).
// `editando`: un audio en PizarriEdit (Pizarrita 95), que en la barra lleva ese icono.
export type Ventana = { llave: string; idea: number; nombre: string; tipo: string; lugar: number; editando?: boolean; forma?: string };

// LOS PROGRAMAS EN LA BARRA (JP, 2026-10-01: «que Pizarrita Edit Pro se muestre en la barra de
// tareas»): una ventana de programa (la `VentanaFlotante` que lo pide, como Edit Pro) tiene su botón
// en la bandeja, después de las tarjetas. Clic: si está escondida la muestra; si está atrás la trae
// adelante; si ya está adelante, la esconde (como en Windows 95).
export type Programa = { llave: string; nombre: string; icono: string };
let programas: Programa[] = [];
export function ponerPrograma(p: Programa): void {
  const i = programas.findIndex((x) => x.llave === p.llave);
  if (i >= 0 && programas[i].nombre === p.nombre && programas[i].icono === p.icono) return;
  programas = i >= 0 ? programas.map((x, k) => (k === i ? p : x)) : [...programas, p];
  avisar();
}
export function quitarPrograma(llave: string): void {
  if (!programas.some((x) => x.llave === llave)) return;
  programas = programas.filter((x) => x.llave !== llave);
  if (minimizadas.has(llave)) {
    const n = new Set(minimizadas);
    n.delete(llave);
    minimizadas = n;
  }
  avisar();
}

let minimizadas = new Set<string>();
// CERRAR NO ES MINIMIZAR (§7, 2026-10-03, JP aprobó la tabla): cerrar una voladora la esconde en
// esta visita y no deja botón en la barra de tareas; minimizar la manda a la barra. Ninguna de las
// dos se guarda (al recargar, todo se ve).
let cerradas = new Set<string>();
export function cerrar(llave: string): void {
  if (cerradas.has(llave)) return;
  cerradas = new Set(cerradas).add(llave);
  visibles = ventanas.filter((v) => !cerradas.has(v.llave));
  if (agrandada === llave) agrandada = null;
  avisar();
}
let agrandada: string | null = null;
let ventanas: Ventana[] = [];
// Las que van a la barra de tareas: todas menos las cerradas.
let visibles: Ventana[] = [];
const oyentes = new Set<() => void>();
function avisar(): void {
  oyentes.forEach((f) => f());
}

export function minimizar(llave: string, si = true): void {
  const n = new Set(minimizadas);
  if (si) n.add(llave);
  else n.delete(llave);
  minimizadas = n;
  if (si && agrandada === llave) agrandada = null;
  avisar();
}
/** Agranda (o restaura) solo si no está ya así: para poner lo guardado sin alternar. */
export function ponerAgrandada(llave: string, si: boolean): void {
  if ((agrandada === llave) !== si) agrandar(llave);
}
export function agrandar(llave: string): void {
  agrandada = agrandada === llave ? null : llave;
  if (agrandada) minimizar(llave, false);
  else avisar();
}
export function estaMinimizada(llave: string): boolean {
  return minimizadas.has(llave);
}
export function estaAgrandada(llave: string): boolean {
  return agrandada === llave;
}
// El Tablero publica las ventanas que hay (las tarjetas de primer nivel). Al cambiar de
// pizarrita se olvida lo minimizado.
export function publicarVentanas(lista: Ventana[], donde: number): void {
  const firma = donde + '|' + lista.map((v) => v.llave + ':' + v.nombre + ':' + v.lugar + (v.editando ? ':e' : '') + (v.forma ? ':' + v.forma : '')).join(',');
  if (firma === firmaAnterior) return;
  if (donde !== dondeAnterior) {
    minimizadas = new Set([...minimizadas].filter((k) => programas.some((p) => p.llave === k)));
    cerradas = new Set();
    agrandada = null;
    dondeAnterior = donde;
  }
  firmaAnterior = firma;
  ventanas = lista;
  visibles = lista.filter((v) => !cerradas.has(v.llave));
  avisar();
}
let firmaAnterior = '';
let dondeAnterior = -1;

export function useVentanas(): { ventanas: Ventana[]; minimizadas: Set<string>; cerradas: Set<string>; agrandada: string | null; programas: Programa[] } {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    oyentes.add(f);
    return () => {
      oyentes.delete(f);
    };
  }, []);
  return { ventanas: visibles, minimizadas, cerradas, agrandada, programas };
}
