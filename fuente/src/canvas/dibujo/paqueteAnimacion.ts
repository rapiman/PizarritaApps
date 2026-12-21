// EL PAQUETE DE UNA ANIMACIÓN (2026-12-21; JP: «una versión de animador que sea play no más»). Todo lo que
// hace falta para mirarla, en un JSON: su config (cuadros por segundo, cuántos cuadros, el lienzo) y las
// filas tal como las manda el servidor de Pizarrita (capas, claves, huesos, pegas, acciones y trazos).
// Se leen con las mismas funciones que usa PizarrAnimator (leerCapas, leerClaves…), así que no hay otra
// forma de entenderlas. Lo da el contenedor (`herramientas().animaciones`: en Pizarrita, de su servidor) o
// viaja dentro de un documento (el `.zip` de Director Cut fuera de Pizarrita: `AnimacionClip.paquete`).
import { leerAcciones, leerCapas, leerClaves, leerHuesos, leerPegas, type Accion, type CapaAnim, type ClavesAnim, type Hueso, type Pegas } from './animador';
import { configAnimacion, type ConfigAnimacion } from './animadorComun';
import { leerLienzo, type Lienzo, type TrazoData } from './dibujoComun';

export const VERSION_PAQUETE_ANIMACION = 1;

export type PaqueteAnimacion = {
  pz: 'animacion';
  v: number;
  /** La config de la idea (el texto JSON o el objeto). */
  config: unknown;
  capas: unknown[];
  claves: unknown[];
  huesos: unknown[];
  pegas: unknown[];
  acciones: unknown[];
  trazos: TrazoData[];
};

export type DatosAnimacion = {
  anim: ConfigAnimacion;
  lienzo: Lienzo;
  capas: CapaAnim[];
  /** Las claves de la animación (0) y de cada acción. */
  clavesTodas: Map<number, ClavesAnim>;
  acciones: Accion[];
  huesos: Hueso[];
  pegas: Pegas;
  trazos: TrazoData[];
};

const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

export function esPaqueteAnimacion(x: unknown): x is PaqueteAnimacion {
  return !!x && typeof x === 'object' && (x as { pz?: unknown }).pz === 'animacion';
}

export function leerPaqueteAnimacion(p: PaqueteAnimacion): DatosAnimacion {
  const config = typeof p.config === 'string' || p.config == null ? (p.config as string | null) : JSON.stringify(p.config);
  const filas = lista(p.claves);
  const ids = new Set<number>([0, ...filas.map((f) => Number((f as Record<string, unknown>).accion) || 0)]);
  return {
    anim: configAnimacion(config) || { cps: 12, cuadros: 24 },
    lienzo: leerLienzo(config),
    capas: leerCapas(lista(p.capas)),
    clavesTodas: new Map([...ids].map((a) => [a, leerClaves(filas, a)])),
    acciones: leerAcciones(lista(p.acciones)),
    huesos: leerHuesos(lista(p.huesos)),
    pegas: leerPegas(lista(p.pegas)),
    trazos: lista(p.trazos).filter((r) => r && (r as TrazoData).trazo !== undefined && (r as TrazoData).trazo !== null) as TrazoData[],
  };
}
