// LAS PIELES (§4 de la especificación de los programas, E3; 2026-10-03).
//
// Una piel es el aspecto propio de uno o varios programas, encima del sistema y del tema. Cada
// programa declara las que trae (`pieles` en programas.ts); la idea guarda la elegida en
// `config.piel` (la cambia quien manda, en Configurar la idea); sin elegir, «la del sistema»: la
// decide el tema (en el CSS, `[data-piel="sistema"]` con `data-tema`). La tarjeta lleva
// `data-piel` para el CSS.
//
// Hoy solo PizarrAmp tiene pieles. Antes la elegida vivía en `config.pizarramp.piel`: se sigue
// leyendo de ahí si la idea no tiene `config.piel` (las ideas de antes no se tocan).

export type Piel = { id: string; clave: string; nombre: string };

export type PielesPrograma = {
  /** El rótulo del selector en Configurar la idea (clave de traducción y texto). */
  rotulo: [string, string];
  lista: Piel[];
  /** Dónde estaba guardada antes de `config.piel`, si había (se lee, no se escribe). */
  legado?: (config: Record<string, unknown>) => unknown;
};

// Las de PizarrAmp (temas/pizarramp_pieles.py las arma: mantener iguales).
export const PIELES_PIZARRAMP: Piel[] = [
  { id: 'clasica', clave: 'piel_clasica', nombre: 'Clásica' },
  { id: 'pizarramp5', clave: 'piel_pizarramp5', nombre: 'PizarrAmp 5' },
  { id: 'system', clave: 'piel_system', nombre: 'System (1 bit)' },
  { id: 'unbit', clave: 'piel_unbit', nombre: '1 bit' },
  { id: 'unbit-inv', clave: 'piel_unbit_inv', nombre: '1 bit invertida' },
  { id: 'workbench', clave: 'piel_workbench', nombre: 'Workbench 1.3' },
  { id: 'workbench-inv', clave: 'piel_workbench_inv', nombre: 'Workbench 1.3 invertida' },
  { id: 'workbench2', clave: 'piel_workbench2', nombre: 'Workbench 2' },
  { id: 'palm', clave: 'piel_palm', nombre: 'Palm' },
  // Pocket 3.11 (2026-10-06): a la manera de Pocket CD, la de fábrica de Pizarrita 3.11.
  { id: 'pocket311', clave: 'piel_pocket311', nombre: 'Pocket 3.11' },
  // Pizarrión (2026-09-29): la cara a la manera de Audion del 8, en cualquier sistema.
  { id: 'pizarrion', clave: 'piel_pizarrion', nombre: 'Pizarrión' },
];

/** La piel elegida en la idea, o '' (la del sistema). Una que el programa no trae, también ''. */
export function pielElegida(config: Record<string, unknown> | null | undefined, pieles: PielesPrograma | undefined): string {
  if (!pieles || !config) return '';
  let p: unknown = config.piel;
  if (typeof p !== 'string' && pieles.legado) p = pieles.legado(config);
  return typeof p === 'string' && pieles.lista.some((x) => x.id === p) ? p : '';
}
