// LA CONFIGURACIÓN DEL MIXER, SIN EL SONIDO (2026-10-21, PLAN-CONSOLIDACION §13.2): los tipos
// y `limpiarMezcla`, que necesita `limpiarConfig` de la caja (ritmoConfig.ts) desde la entrada.
// Lo que suena (la clase Mezcla, los plugins) sigue en mezcla.ts, que re-exporta esto.
export const RANURAS = 10;
export const PISTAS_MAX = 32;

export interface Ranura {
  plugin: string;
  estado?: unknown; // lo que devuelve getState() del plugin
  apagado?: boolean;
  // LA AUTOMATIZACIÓN DE SUS PARÁMETROS (2026-11-23, autoPlugin.ts): por id de parámetro del plugin,
  // puntos [segundo de la línea, valor]. Vive con el plugin: se va si el plugin se saca o se cambia.
  // En el multipista de Edit Pro los puntos van en segundos; en la caja (autoCaja.ts), en pasos
  // de la canción.
  auto?: Record<string, [number, number][]>;
}
export interface PistaMezcla {
  nombre?: string;
  volumen: number; // 0..125 (%)
  pan: number; // -100..100
  mudo: boolean;
  solo: boolean;
  efectos: (Ranura | null)[];
  // LAS CURVAS DEL FADER Y DEL PANEO DEL CANAL (2026-11-23, multipista de Edit Pro): puntos
  // [segundo de la línea, valor], en las mismas unidades que `volumen` (0..125) y `pan` (−100..100).
  // Con puntos, mandan sobre el fader y el paneo (autoPlugin.ts, `AutoPlugins`). La caja guarda las
  // suyas aparte (caja/autoCaja.ts).
  auto?: { v?: [number, number][]; p?: [number, number][] };
}
export interface ConfigMezcla {
  pistas: Record<string, PistaMezcla>;
  master: PistaMezcla;
}

export const PISTA_VACIA: PistaMezcla = { volumen: 100, pan: 0, mudo: false, solo: false, efectos: [] };

// Las curvas de una ranura: ids de parámetro razonables, puntos con dos números, en orden.
function limpiarAuto(a: unknown): Record<string, [number, number][]> | undefined {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return undefined;
  const sal: Record<string, [number, number][]> = {};
  for (const [id, pts] of Object.entries(a as Record<string, unknown>)) {
    if (!/^[\w.:-]{1,64}$/.test(id) || !Array.isArray(pts)) continue;
    const limpios = pts
      .filter((x): x is [number, number] => Array.isArray(x) && x.length >= 2 && Number.isFinite(Number(x[0])) && Number.isFinite(Number(x[1])))
      .slice(0, 2000)
      .map((x) => [Math.max(0, Number(x[0])), Number(x[1])] as [number, number])
      .sort((x, y) => x[0] - y[0]);
    if (limpios.length) sal[id] = limpios;
  }
  return Object.keys(sal).length ? sal : undefined;
}

function limpiarPista(p: unknown): PistaMezcla {
  const o = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
  const n = (v: unknown, def: number, min: number, max: number) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def;
  };
  const efectos = Array.isArray(o.efectos) ? o.efectos.slice(0, RANURAS) : [];
  // Las curvas del canal: las de siempre, acotadas a lo que admite cada una.
  const crudas = limpiarAuto(o.auto);
  const acotar = (pts: [number, number][] | undefined, min: number, max: number) => pts?.map(([t, v]) => [t, Math.min(max, Math.max(min, v))] as [number, number]);
  const autoCanal = crudas && (crudas.v || crudas.p) ? { ...(crudas.v ? { v: acotar(crudas.v, 0, 125) } : {}), ...(crudas.p ? { p: acotar(crudas.p, -100, 100) } : {}) } : undefined;
  return {
    ...(autoCanal ? { auto: autoCanal } : {}),
    nombre: typeof o.nombre === 'string' && o.nombre ? o.nombre.slice(0, 16) : undefined,
    volumen: n(o.volumen, 100, 0, 125),
    pan: n(o.pan, 0, -100, 100),
    mudo: !!o.mudo,
    solo: !!o.solo,
    efectos: efectos.map((r) => {
      const x = (r && typeof r === 'object' ? r : null) as Record<string, unknown> | null;
      if (!x || typeof x.plugin !== 'string' || !x.plugin) return null;
      const auto = limpiarAuto(x.auto);
      return { plugin: x.plugin, estado: x.estado, apagado: !!x.apagado, ...(auto ? { auto } : {}) };
    }),
  };
}

export function limpiarMezcla(m: unknown): ConfigMezcla {
  const o = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
  const pistas: Record<string, PistaMezcla> = {};
  const crudas = (o.pistas && typeof o.pistas === 'object' ? o.pistas : {}) as Record<string, unknown>;
  for (const k of Object.keys(crudas)) {
    const n = Number(k);
    if (Number.isInteger(n) && n >= 1 && n <= PISTAS_MAX) pistas[String(n)] = limpiarPista(crudas[k]);
  }
  return { pistas, master: limpiarPista(o.master) };
}

export function pistaDe(m: ConfigMezcla, n: number): PistaMezcla {
  return m.pistas[String(n)] || PISTA_VACIA;
}

// El master sin nada: para el patrón propio de una canción, cuyo master es el de la
// canción entera (lo pone MotorCancion) y no tiene que sonar dos veces.
export function sinMaster(m: ConfigMezcla): ConfigMezcla {
  return { ...m, master: PISTA_VACIA };
}

// ===== EL SONIDO =====

