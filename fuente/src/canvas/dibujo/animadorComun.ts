// LO DEL ANIMADOR QUE NECESITA LA ENTRADA (2026-11-01, PLAN-CONSOLIDACION §13, fugas). El tablero,
// la tarjeta y la lista de programas solo preguntan «¿este dibujo es una animación?»; antes lo
// importaban de animador.ts y eso arrastraba a la entrada el animador entero (capas, huesos,
// claves, animadorCapas: ~21 KB). Acá vive solo esa pregunta; el resto sigue en animador.ts.

export type ConfigAnimacion = {
  cps: number;
  cuadros: number;
  /** 6: el sonido (un archivo subido a la animación) y desde qué cuadro suena. */
  sonido?: { archivo: string; desde: number; nombre?: string } | null;
};

/** ¿Esta idea es una animación? (un dibujo con `config.animacion`). */
export function configAnimacion(config: unknown): ConfigAnimacion | null {
  let c = config;
  if (typeof c === 'string') {
    try {
      c = JSON.parse(c);
    } catch {
      return null;
    }
  }
  if (!c || typeof c !== 'object') return null;
  const a = (c as Record<string, unknown>).animacion;
  if (!a || typeof a !== 'object') return null;
  const o = a as Record<string, unknown>;
  const cps = Number(o.cps) > 0 ? Math.min(60, Number(o.cps)) : 12;
  const cuadros = Number(o.cuadros) > 0 ? Math.min(100000, Math.round(Number(o.cuadros))) : 24;
  const so = o.sonido as Record<string, unknown> | null | undefined;
  const sonido = so && typeof so === 'object' && typeof so.archivo === 'string' && so.archivo ? { archivo: so.archivo, desde: Math.max(0, Number(so.desde) || 0), nombre: typeof so.nombre === 'string' ? so.nombre : undefined } : null;
  return { cps, cuadros, sonido };
}
