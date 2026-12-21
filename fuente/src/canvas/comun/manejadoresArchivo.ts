// LO QUE REGISTRA UN PROGRAMA ABIERTO PARA EXPORTAR E IMPORTAR (sacado de archivos/registro.ts el
// 2026-12-11, docs/anfitrion.md): un programa (la caja, una presentación) anota cómo exporta e importa
// su documento, y quien lo contiene (en Pizarrita, el menú de archivo de la tarjeta) lo llama. Es solo
// un registro: no sabe de Pizarrita.
import { useEffect, useRef } from 'react';

export type Manejador = {
  exportar?: (ext: string, nombre: string) => void | Promise<void>;
  importar?: (f: File) => Promise<string | void>;
};
const manejadores = new Map<number, Manejador>();

/** El manejador que anotó el programa abierto de ese documento, si hay. */
export function manejadorDe(idea: number): Manejador | undefined {
  return manejadores.get(idea);
}

export function useArchivos(idea: number, m: Manejador): void {
  const ref = useRef(m);
  ref.current = m;
  useEffect(() => {
    if (!(idea > 0)) return;
    const envoltura: Manejador = {
      exportar: (ext, nombre) => ref.current.exportar?.(ext, nombre),
      importar: (f) => (ref.current.importar ? ref.current.importar(f) : Promise.resolve()),
    };
    manejadores.set(idea, envoltura);
    // Un archivo que se soltó en el tablero antes de que la app existiera.
    const p = pendientes.get(idea);
    if (p) {
      pendientes.delete(idea);
      window.setTimeout(() => void envoltura.importar?.(p), 300);
    }
    return () => {
      if (manejadores.get(idea) === envoltura) manejadores.delete(idea);
    };
  }, [idea]);
}

// Una idea recién creada al soltar un archivo: la app lo toma al montarse.
const pendientes = new Map<number, File>();
export function dejarPendiente(idea: number, f: File): void {
  pendientes.set(idea, f);
}

