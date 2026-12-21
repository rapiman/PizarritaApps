import type { InstanciaWam } from './wam';
import type { ConfigMezcla, PistaMezcla, Ranura } from './mezclaConfig';
import type { LlavePista, Mezcla } from './mezcla';

// LA AUTOMATIZACIÓN DE LOS PARÁMETROS DE UN PLUGIN (2026-11-23; JP: «en teoría podríamos
// automatizar?… primero Edit Pro»).
//
// Una curva vive JUNTO AL PLUGIN, en su ranura del mixer (`Ranura.auto`, mezclaConfig.ts): por id
// de parámetro, puntos [segundo de la línea, valor en las unidades del parámetro]. Si el plugin se
// saca o se cambia, sus curvas se van con él. Vale para el plugin de un canal y para el del master,
// y para CUALQUIER plugin WAM que declare sus parámetros (`getParameterInfo`), no solo los propios.
//
// Acá está lo que no sabe de pantallas: qué parámetros tiene un plugin, cuánto vale una curva en
// un segundo, y mandarle ese valor al plugin mientras suena. Dónde se dibuja y cómo se edita es
// cosa de quien tenga una línea de tiempo (hoy el multipista de Edit Pro: video/autoCurvas.ts).

// Cómo se va de un punto al siguiente:
//   lineal   en línea recta (lo normal);
//   log      en línea recta sobre una escala logarítmica (frecuencias y tiempos: de 100 a 1000 Hz
//            pasa por 316, no por 550), que es también como se dibuja;
//   escalon  no hay camino: vale el punto anterior hasta llegar al siguiente (encendido, tipo de
//            banda: lo que no tiene valores intermedios).
export type FormaParam = 'lineal' | 'log' | 'escalon';

export interface ParamPlugin {
  id: string;
  nombre: string;
  min: number;
  max: number;
  defecto: number;
  unidad: string;
  forma: FormaParam;
  opciones: string[]; // los nombres de cada valor, en los que son una lista
}

// Lo que se sabe de cada plugin del catálogo (por su id): se aprende de la primera instancia que
// haya a mano y sirve para todas, porque los parámetros son del plugin y no de la instancia.
const sabidos = new Map<string, ParamPlugin[]>();
const aprendiendo = new Map<string, Promise<ParamPlugin[]>>();
const oyentes = new Set<() => void>();

export function paramsDe(plugin: string): ParamPlugin[] | null {
  return sabidos.get(plugin) || null;
}
export function paramDe(plugin: string, id: string): ParamPlugin | null {
  return sabidos.get(plugin)?.find((p) => p.id === id) || null;
}
// Avisa cuando se aprende un plugin nuevo (para volver a dibujar). Devuelve cómo dejar de oír.
export function alSaberParams(f: () => void): () => void {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

export function aprenderParams(plugin: string, inst: InstanciaWam): Promise<ParamPlugin[]> {
  const ya = sabidos.get(plugin);
  if (ya) return Promise.resolve(ya);
  let p = aprendiendo.get(plugin);
  if (!p) {
    p = (async () => {
      let info: Record<string, InfoWam> = {};
      try {
        info = ((await inst.audioNode.getParameterInfo?.()) as Record<string, InfoWam>) || {};
      } catch {
        /* un plugin que no declara parámetros: no se puede automatizar */
      }
      const lista = Object.keys(info).map((id) => leerInfo(id, info[id] || {}));
      sabidos.set(plugin, lista);
      aprendiendo.delete(plugin);
      oyentes.forEach((f) => f());
      return lista;
    })();
    aprendiendo.set(plugin, p);
  }
  return p;
}

interface InfoWam {
  label?: string;
  type?: string;
  defaultValue?: number;
  minValue?: number;
  maxValue?: number;
  units?: string;
  choices?: string[];
}
export function leerInfo(id: string, x: InfoWam): ParamPlugin {
  const min = Number.isFinite(Number(x.minValue)) ? Number(x.minValue) : 0;
  let max = Number.isFinite(Number(x.maxValue)) ? Number(x.maxValue) : 1;
  if (!(max > min)) max = min + 1;
  const discreto = x.type === 'boolean' || x.type === 'choice' || x.type === 'int';
  // Lo que va de un número chico a uno cien veces más grande (20 a 20 000 Hz, 0,1 a 250 ms) se
  // maneja en escala logarítmica, como su perilla.
  const forma: FormaParam = discreto ? 'escalon' : min > 0 && max / min >= 100 ? 'log' : 'lineal';
  const defecto = Number.isFinite(Number(x.defaultValue)) ? Math.min(max, Math.max(min, Number(x.defaultValue))) : min;
  return { id, nombre: x.label || id, min, max, defecto, unidad: x.units || '', forma, opciones: Array.isArray(x.choices) ? x.choices.map(String) : [] };
}

// Cuánto vale una curva en el segundo `t`. Antes del primer punto y después del último, su valor.
// Sin puntos, null (manda lo que tenga puesto el plugin).
export function valorAuto(pts: readonly (readonly [number, number])[] | undefined, t: number, forma: FormaParam = 'lineal'): number | null {
  if (!pts || !pts.length) return null;
  if (t <= pts[0][0]) return pts[0][1];
  const n = pts.length;
  if (t >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 1;
  while (i < n - 1 && pts[i][0] <= t) i += 1;
  const [t0, v0] = pts[i - 1];
  const [t1, v1] = pts[i];
  if (forma === 'escalon' || t1 - t0 < 1e-6) return v0;
  const f = (t - t0) / (t1 - t0);
  if (forma === 'log' && v0 > 0 && v1 > 0) return v0 * (v1 / v0) ** f;
  return v0 + (v1 - v0) * f;
}

// El valor acomodado a lo que el parámetro acepta: entre su mínimo y su máximo, y entero si es
// de los que no tienen valores intermedios.
export function acomodar(p: ParamPlugin | null, v: number): number {
  if (!p) return v;
  const x = Math.min(p.max, Math.max(p.min, v));
  return p.forma === 'escalon' ? Math.round(x) : x;
}

// El valor de un parámetro en el estado guardado de un plugin, si el plugin guarda como el SDK
// de WAM (`{ parameterValues: { id: { value } } }`); si no, null.
export function valorGuardado(estado: unknown, id: string): number | null {
  const pv = (estado as { parameterValues?: Record<string, { value?: unknown }> } | null | undefined)?.parameterValues;
  const v = pv && typeof pv === 'object' ? Number(pv[id]?.value) : NaN;
  return Number.isFinite(v) ? v : null;
}

export const tieneCurvas = (r: Ranura | null | undefined): boolean => !!r && !r.apagado && !!r.auto && Object.keys(r.auto).some((id) => (r.auto?.[id]?.length || 0) > 0);

// MANDAR LAS CURVAS A LOS PLUGINS. `aplicar` se llama en cada cuadro con el segundo de la línea,
// suene o no (parado, las perillas siguen al cursor). Manda solo lo que cambió desde la última
// vez; cada medio segundo lo manda todo de nuevo, para que una perilla movida a mano vuelva a su
// curva (JP: «sí, que vuelva»), que es el «read» de Pro Tools: con curva, manda la curva.
export class AutoPlugins {
  private mandado = new WeakMap<InstanciaWam, Map<string, number>>();
  private vueltas = 0;
  private llevados = new Set<LlavePista>(); // los canales cuyo fader o paneo lleva una curva

  aplicar(mezcla: Mezcla, cfg: ConfigMezcla | undefined | null, t: number): void {
    if (!cfg) return;
    this.vueltas += 1;
    const todo = this.vueltas % 30 === 0;
    this.deCanal(mezcla, 'master', cfg.master?.efectos, t, todo);
    for (const k of Object.keys(cfg.pistas || {})) this.deCanal(mezcla, Number(k), cfg.pistas[k]?.efectos, t, todo);
    // EL FADER Y EL PANEO DE LOS CANALES (2026-11-23): con curva, la curva; sin, lo guardado.
    const ahora = mezcla.ahora();
    const siguen = new Set<LlavePista>();
    const canales: [LlavePista, PistaMezcla | undefined][] = [['master', cfg.master], ...Object.keys(cfg.pistas || {}).map((k): [LlavePista, PistaMezcla | undefined] => [Number(k), cfg.pistas[k]])];
    for (const [llave, canal] of canales) {
      const v = valorAuto(canal?.auto?.v, t);
      const p = valorAuto(canal?.auto?.p, t);
      if (v === null && p === null) continue;
      siguen.add(llave);
      if (v !== null) mezcla.llevar(llave, 'v', v, v, ahora, 0.03);
      if (p !== null) mezcla.llevar(llave, 'p', p, p, ahora, 0.03);
    }
    for (const llave of this.llevados) if (!siguen.has(llave)) mezcla.soltarCanal(llave);
    this.llevados = siguen;
  }

  private deCanal(mezcla: Mezcla, llave: LlavePista, efectos: (Ranura | null)[] | undefined, t: number, todo: boolean): void {
    if (!Array.isArray(efectos)) return;
    for (let i = 0; i < efectos.length; i += 1) {
      const r = efectos[i];
      if (!tieneCurvas(r) || !r?.auto) continue;
      const inst = mezcla.instancia(llave, i);
      if (!inst) continue;
      const sabe = paramsDe(r.plugin);
      if (!sabe) void aprenderParams(r.plugin, inst);
      let antes = this.mandado.get(inst);
      if (!antes) {
        antes = new Map();
        this.mandado.set(inst, antes);
      }
      const eventos: { type: string; time: number; data: unknown }[] = [];
      const ahora = inst.audioNode.context.currentTime;
      for (const id of Object.keys(r.auto)) {
        const info = sabe?.find((p) => p.id === id) || null;
        const crudo = valorAuto(r.auto[id], t, info?.forma);
        if (crudo === null) continue;
        const v = acomodar(info, crudo);
        if (!todo && antes.get(id) === v) continue;
        antes.set(id, v);
        eventos.push({ type: 'wam-automation', time: ahora, data: { id, value: v, normalized: false } });
      }
      if (!eventos.length) continue;
      try {
        inst.audioNode.scheduleEvents(...eventos);
      } catch {
        /* el plugin se fue */
      }
    }
  }
}
