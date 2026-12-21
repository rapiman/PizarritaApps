// LOS PICOS DE LA ONDA (sacado de PizarriSound.tsx el 2026-10-26, PLAN-CONSOLIDACION O2): los
// usan la onda que se ve sin editar (OndaSC) y el editor de video; vivían en PizarriSound y por
// eso cualquiera que miraba un audio bajaba también el editor entero. Lo calcula `picos.php`
// (un par mínimo/máximo por centésima, de la mezcla a mono), una vez por archivo en el servidor de Pizarrita.

import type { PicosOnda } from '../anfitrion/anfitrion';
import { herramientas } from '../comun/herramientas';

/** Los picos de un audio: `hz` pares (mínimo, máximo) por segundo, de la mezcla a mono. */
export type Picos = PicosOnda;
const picosPedidos = new Map<string, Promise<Picos | null>>();

// QUIÉN LOS CALCULA es del contenedor (2026-12-10, docs/anfitrion.md, «Qué es del programa y qué del
// contenedor»): comun/herramientas.ts, `medios.picos`. Pizarrita los pide a `picos.php` (o los mide en
// el navegador si es algo recién grabado); la página suelta los mide en el navegador
// (canvas/herramientas/picos.ts). Acá solo se recuerdan.
export function pedirPicos(src: string): Promise<Picos | null> {
  let pr = picosPedidos.get(src);
  if (!pr) {
    const medir = herramientas().medios?.picos;
    pr = medir ? medir(src).catch(() => null) : Promise.resolve(null);
    picosPedidos.set(src, pr);
  }
  return pr;
}
