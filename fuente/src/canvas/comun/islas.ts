// LAS ISLAS QUE SE MONTAN AL ABRIRSE (2026-10-21, PLAN-CONSOLIDACION §13.1). El mixer, el piano
// roll y la ventana de plugin tienen su <div> en la página SIEMPRE, pero su módulo es de la caja
// de ritmos: si main.tsx los montara al cargar, bajaría el motor de audio en toda visita. Así
// que la isla (diferidos.tsx) espera a que alguien la ABRA —`abrirMezclador`, `abrirPianoRoll`,
// `abrirPlugin`, que viven en esos módulos y se llaman desde la caja, ya cargada— y recién ahí
// pide el trozo y monta. Este archivo es el puente: chico y sin importar nada.
const abiertas = new Set<string>();
const oyentes = new Map<string, Set<() => void>>();

/** Lo llama el módulo al abrir su ventana: la isla se entera y monta (una vez). */
export function islaAbierta(nombre: string): void {
  if (abiertas.has(nombre)) return;
  abiertas.add(nombre);
  oyentes.get(nombre)?.forEach((f) => f());
}
export function islaEstaAbierta(nombre: string): boolean {
  return abiertas.has(nombre);
}
export function alAbrirIsla(nombre: string, f: () => void): () => void {
  if (!oyentes.has(nombre)) oyentes.set(nombre, new Set());
  oyentes.get(nombre)!.add(f);
  return () => oyentes.get(nombre)?.delete(f);
}

// EL AVISO DE ATRASO de la caja: la página lo define al arrancar (main.tsx) y el motor de audio
// (ritmoAudio.ts), cuando llega, lo toma de acá. Antes main importaba el motor solo para esto.
let avisoAtraso: (() => void) | null = null;
export function definirAvisoAtraso(f: () => void): void {
  avisoAtraso = f;
}
export function avisoAtrasoDefinido(): (() => void) | null {
  return avisoAtraso;
}
