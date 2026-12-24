// LO QUE LOS PROGRAMAS LE PIDEN A LA PÁGINA QUE LOS ALOJA (2026-12-10, docs/anfitrion.md).
//
// Recargar el tablero, ir a otra pizarrita, volver a la madre, mostrar un aviso o el resultado de
// una escritura. Eran llamadas a la página de Pizarrita (`puente.ts`, `api/mensajes.ts`); para que
// los programas puedan viajar fuera de ella, la página les instala al arrancar cómo se hace
// (main.tsx: `ponerPagina`). Sin página instalada: navegar no hace nada, y los avisos van a la
// consola.

export interface Pagina {
  /** Volver a pedir el tablero (después de crear, mover o borrar). */
  recargarTablero(): void;
  /** Volver a pedir las ideas de la pizarrita que se está viendo. */
  rellenarIdeas(): void;
  /** Subir a la pizarrita madre. */
  volverAlPadre(): void;
  /** Ir a otra pizarrita (o idea). */
  cambiarDeIdea(idea: number): void;
  /** Un aviso para quien está mirando. */
  avisarAtencion(texto: string): void;
  /** La respuesta de una escritura: con error, el aviso de error. Devuelve si salió bien. */
  resolvererror(error: unknown, mensaje?: unknown): boolean;
}

const sinError = (error: unknown) => error === undefined || error === null || error === '' || String(error) === '0';

const sinPagina: Pagina = {
  recargarTablero: () => undefined,
  rellenarIdeas: () => undefined,
  volverAlPadre: () => undefined,
  cambiarDeIdea: () => undefined,
  avisarAtencion: (texto) => console.warn(texto),
  resolvererror: (error, mensaje) => {
    if (sinError(error)) return true;
    console.error('Error:', error, mensaje ?? '');
    return false;
  },
};

let pagina: Pagina = sinPagina;

/** Lo llama quien aloja los programas al arrancar (lo que no ponga queda como sin página); `null` vuelve a «sin página». */
export function ponerPagina(p: Partial<Pagina> | null): void {
  pagina = { ...sinPagina, ...p };
}
/** ¿Hay una pizarrita madre a la que volver? (Fuera de Pizarrita, no.) */
export const hayPadre = (): boolean => pagina.volverAlPadre !== sinPagina.volverAlPadre;

export const recargarTablero = (): void => pagina.recargarTablero();
export const rellenarIdeas = (): void => pagina.rellenarIdeas();
export const volverAlPadre = (): void => pagina.volverAlPadre();
export const cambiarDeIdea = (idea: number): void => pagina.cambiarDeIdea(idea);
export const avisarAtencion = (texto: string): void => pagina.avisarAtencion(texto);
export const resolvererror = (error: unknown, mensaje?: unknown): boolean => pagina.resolvererror(error, mensaje);
