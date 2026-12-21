// EL PROGRAMA EN LA PIZARRA (§5 y §18 de la especificación de los programas; pasó de
// canvas/tablero/programas.ts al kit el 2026-12-10, docs/anfitrion.md): los permisos, lo que la tarjeta
// le da al programa que dibuja adentro (`usePrograma`) y sus preferencias. El registro de los programas
// (qué declara cada tipo) sigue en tablero/programas.ts, que reexporta esto.
import { createContext, useContext } from 'react';
import type { IdeaData } from '../idea/types';
import type { CanalIdea } from './canal';
import type { AccesoPizarra } from './pizarraAcceso';
import { usePreferencia, type Dueno } from './preferencias';

// LOS PERMISOS (§5): ver / tocar / editar / mandar. Un solo vocabulario para todos los
// programas; antes eran cuatro nombres para casi lo mismo.
export type Permisos = {
  /** Se ve. */
  ver: boolean;
  /** Se usan sus controles (play, pasos, perillas) y se guarda lo que se toca. */
  tocar: boolean;
  /** Se cambia el contenido. */
  editar: boolean;
  /** Se mueve, se gira, se agranda, se configura. */
  mandar: boolean;
};

// EL PROGRAMA EN LA PIZARRA (2026-10-02, §18 de la especificación): lo que cada programa necesita
// saber de la idea que muestra y lo que puede hacer con ella, dado por la tarjeta (Idea.tsx) a lo
// que dibuja adentro. Reemplaza las props sueltas que cada uno pedía con su propio nombre
// (puedeEditar, puedeTocar, puedeGuardar, puedeConfigurar; principal, adentro, deHoja, activa).
export type LugarPrograma = 'principal' | 'pegada' | 'voladora' | 'fija';

export type EnPizarra = {
  idea: number;
  /** La bolsa donde está puesta (la que contiene la idea). */
  bolsa: number;
  /** bolsa:idea, la que identifica la tarjeta. */
  llave: string;
  tipo: string;
  lugar: LugarPrograma;
  /** Es la principal: se está adentro de ella. */
  adentro: boolean;
  /** Se edita ahí mismo (F2 / «Editar»). */
  editando: boolean;
  /** Está elegida (el clic): sus acciones van a la barra; el texto ya prepara su editor. */
  elegida: boolean;
  /** Se usa con todo: adentro, o editando afuera. */
  activa: boolean;
  permisos: Permisos;
  /** El nombre propio de la idea (`config.nombre`), o ''. */
  titulo: string;
  /** La configuración de la idea y de su puesta, juntas, como la lee la tarjeta. */
  config: Record<string, unknown>;
  /** Cambia claves de la configuración (cada una va a la tabla que le toca) y la guarda. */
  guardarConfig: (parche: Record<string, unknown>) => void;
  /** La idea entera, para exportar e importar (archivos/registro.ts). */
  dato: IdeaData;
  /** La piel elegida en la idea, o '' (la del sistema) (pieles.ts, §4). */
  piel: string;
  /** El juego de la idea (§5, D5): lo guardado (`config.juego`) y con qué guardarlo (null = volver
   *  a la base). Lo puede guardar cualquiera que vea la pizarrita, con cuenta o sin ella. */
  juego: { estado: unknown; guardar: (j: unknown) => void };
  /** Crear, mover y sacar ideas adentro de esta (como pizarrita), con los permisos de quien usa el
   *  programa (pizarraAcceso.ts, §14, F5). */
  pizarra: AccesoPizarra;
  /** Mandar un parche a la operación de mezcla del programa (`mezcla`); false si no tiene o falló. */
  mezclar: (cambios: Record<string, unknown>) => Promise<boolean>;
  /** El canal en vivo de esta idea (canal.ts, §11): campos, trazos, sonido, vista, jugadas, texto. */
  canal: CanalIdea;
  /** La ventana de la tarjeta (§7): su estado y los botones del marco, para el menú del programa. */
  ventana: {
    enrollada: boolean;
    agrandada: boolean;
    minimizada: boolean;
    enrollar: (si: boolean) => void;
    agrandar: () => void;
    minimizar: () => void;
    cerrar: () => void;
  };
};

export const ContextoPrograma = createContext<EnPizarra | null>(null);

/** Lo que la tarjeta le da al programa que dibuja adentro. Solo vale dentro de una `Idea`. */
export function usePrograma(): EnPizarra {
  const c = useContext(ContextoPrograma);
  if (!c) throw new Error('usePrograma: fuera de una idea');
  return c;
}

/** Una preferencia DE ESTE PROGRAMA (preferencias.ts, §15): la llave lleva el tipo de la idea y, con
 *  `porIdea`, también su número (la vista de ESTA caja). `dueno: 'cuenta'` la hace viajar entre
 *  equipos. Solo vale dentro de una `Idea`. */
export function usePreferenciaDelPrograma<T>(clave: string, def: T, op: { porIdea?: boolean; dueno?: Dueno } = {}): [T, (v: T | null) => void] {
  const p = usePrograma();
  return usePreferencia<T>(p.tipo || 'texto', clave, def, { dueno: op.dueno, idea: op.porIdea ? p.idea : undefined });
}
