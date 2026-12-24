import { initializeWamHost } from '@webaudiomodules/sdk';
import { ctx } from './contextoAudio';
import { herramientas } from '../comun/herramientas';

// EL ANFITRIÓN DE WEB AUDIO MODULES (WAM 2.0), 2026-09-24.
//
// Los plugins (efectos, y después instrumentos) son módulos de JavaScript que viven en
// la carpeta `wam/` del repo —una LISTA FIJA, `wam/catalogo.json`—, nunca direcciones
// de afuera: un plugin corre con los mismos permisos que la página y no se puede aislar
// en un iframe, porque tiene que compartir el AudioContext de la caja.
//
// Se inicializa UNA vez sobre el contexto único de `ritmoAudio.ts` (el mismo de la caja):
// `initializeWamHost` instala el entorno WAM en el hilo de audio y devuelve el grupo al
// que se suman todas las instancias. Sin SharedArrayBuffer el SDK se comunica por
// mensajes (verificado el 2026-09-24), así que la página no necesita COOP/COEP.

// Lo mínimo de la API que se usa acá (el paquete trae tipos que arrastran otro paquete).
export interface NodoWam extends AudioNode {
  instanceId: string;
  getState(): Promise<unknown>;
  // Cuánto vale cada parámetro ahora (el SDK de WAM): para grabar el movimiento de sus perillas.
  getParameterValues?(normalized?: boolean, ...ids: string[]): Promise<Record<string, { value?: unknown } | undefined> | undefined>;
  // Lo que el plugin declara de cada parámetro (autoPlugin.ts lo lee para automatizarlos).
  getParameterInfo?(...ids: string[]): Promise<Record<string, unknown>>;
  setState(estado: unknown): Promise<void>;
  scheduleEvents(...eventos: { type: string; time?: number; data: unknown }[]): void;
  clearEvents(): void;
  destroy(): void;
}
export interface InstanciaWam {
  audioNode: NodoWam;
  createGui(): Promise<Element>;
  destroyGui(gui: Element): void;
}
interface ClaseWam {
  createInstance(grupo: string, contexto: BaseAudioContext, estado?: unknown): Promise<InstanciaWam>;
}

export type TipoPlugin = 'efecto' | 'instrumento';
export interface PluginCatalogo {
  id: string; // la carpeta en `wam/`
  nombre: string;
  tipo: TipoPlugin;
  // Pesa en el procesador o en la descarga: en equipos chicos se avisa al ponerlo.
  pesado?: boolean;
  // LAS RUEDAS DE PITCH Y MODULACIÓN (2026-09-24), para los instrumentos: a qué parámetro
  // del plugin va cada una (y entre qué valores), porque Synth-101 y Modal no entienden los
  // mensajes MIDI de pitch bend ni el CC 1. Sin esto, la rueda solo manda el MIDI de siempre.
  // (2026-12-01) `presion`: una tercera rueda que manda el aftertouch del canal (0xD0) y vuelve a
  // cero al soltarla; para los instrumentos que lo usan (Wirwir).
  ruedas?: { pitch?: RuedaParam; mod?: RuedaParam; presion?: RuedaParam };
}
// Sin `param` (p. ej. `{}`), la rueda se muestra y manda solo el MIDI: para los plugins que
// sí entienden pitch bend y CC 1 (OB-Xd, TinySynth).
export interface RuedaParam {
  param?: string;
  min?: number;
  max?: number;
}

// La dirección de la carpeta, contra el <base> de la página (la pizarrita puede estar
// en /pizarrita/ o en la raíz de su subdominio).
// Quien contiene el programa puede decir otra (comun/herramientas.ts, `plugins`; 2026-12-11).
function base(): string {
  const puesta = herramientas().plugins;
  return puesta ? new URL(puesta, document.baseURI).href : new URL('wam/', document.baseURI).href;
}

let catalogo: Promise<PluginCatalogo[]> | null = null;
export function cargarCatalogo(): Promise<PluginCatalogo[]> {
  if (!catalogo) {
    // Sin caché: el catálogo cambia cuando se suma un plugin o sus ruedas.
    catalogo = fetch(base() + 'catalogo.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : []))
      .then((x) => (Array.isArray(x) ? (x as PluginCatalogo[]) : []))
      .catch(() => []);
  }
  return catalogo;
}

let grupo: Promise<string> | null = null;
function anfitrion(): Promise<string> {
  if (!grupo) grupo = initializeWamHost(ctx()).then(([id]: [string, string]) => id);
  return grupo;
}

// LOS SONIDOS DE UN PLUGIN (2026-09-24, JP: «que en la caja se configure qué wam es y su
// sonido»). Los que armamos nosotros (`frontend/wam-fuentes/`) exportan, además de la clase,
//   sonidosPz(): Promise<SonidoPlugin[]>   la lista (nombre y el estado que lo pone)
//   sonidoPz(estado): string | null        cuál de la lista es un estado guardado
// Los demás no traen lista y la caja no muestra elegidor.
export interface SonidoPlugin {
  id: string;
  nombre: string;
  estado: unknown;
}
interface ModuloWam {
  default: ClaseWam;
  sonidosPz?: () => Promise<SonidoPlugin[]>;
  sonidoPz?: (estado: unknown) => string | null;
  paramsVisiblesPz?: (estado: unknown) => string[] | null;
}

const modulos = new Map<string, Promise<ModuloWam>>();
// LOS NOMBRES DE ANTES (2026-12-01): el sampler propio se llama Wirwir desde el 2026-11-30; una caja
// guardada con «sampler» abre Wirwir (que también lee sus estados y presets).
const ANTES: Record<string, string> = { sampler: 'wirwir' };
function moduloDe(id: string): Promise<ModuloWam> {
  id = ANTES[id] || id;
  let p = modulos.get(id);
  if (!p) {
    // Solo nombres de carpeta del catálogo: nada de rutas.
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return Promise.reject(new Error('plugin inválido'));
    p = import(/* @vite-ignore */ base() + id + '/index.js') as Promise<ModuloWam>;
    modulos.set(id, p);
  }
  return p;
}
function claseDe(id: string): Promise<ClaseWam> {
  return moduloDe(id).then((m) => m.default);
}

// La lista de sonidos de un plugin y cuál corresponde a un estado (vacía si no tiene).
export async function sonidosDe(id: string): Promise<{ lista: SonidoPlugin[]; cual: (estado: unknown) => string | null }> {
  try {
    const m = await moduloDe(id);
    if (!m.sonidosPz) return { lista: [], cual: () => null };
    const lista = await m.sonidosPz();
    return { lista, cual: (e) => (m.sonidoPz ? m.sonidoPz(e) : null) };
  } catch {
    return { lista: [], cual: () => null };
  }
}

// QUÉ PARÁMETROS VALE LA PENA MOSTRAR (2026-11-23), para la lista de la automatización: un plugin
// con muchos (el ecualizador propio: 49) puede exportar
//   paramsVisiblesPz(estado): string[] | null    los ids que importan con ese estado
// (en el ecualizador, los de las bandas encendidas). Sin eso, o con null, se muestran todos.
export async function visiblesDe(id: string, estado: unknown): Promise<string[] | null> {
  try {
    const m = await moduloDe(id);
    const v = m.paramsVisiblesPz ? m.paramsVisiblesPz(estado) : null;
    return Array.isArray(v) ? v.map(String) : null;
  } catch {
    return null;
  }
}

/** Quien aloja puede avisar que un plugin no cargó (fuera de Pizarrita no viajan: entrega/ventanas.tsx). */
let avisoPlugin: ((id: string) => void) | null = null;
export function ponerAvisoPlugin(f: ((id: string) => void) | null): void {
  avisoPlugin = f;
}

// Una instancia nueva del plugin, con su estado si lo hay. Si el plugin no carga, null
// (la cadena lo saltea y el sonido pasa seco).
export async function crearPlugin(id: string, estado?: unknown): Promise<InstanciaWam | null> {
  try {
    const [g, C] = await Promise.all([anfitrion(), claseDe(id)]);
    const inst = await C.createInstance(g, ctx());
    if (estado !== undefined && estado !== null) await inst.audioNode.setState(estado);
    return inst;
  } catch (e) {
    console.warn('[wam] no cargó', id, e);
    avisoPlugin?.(id);
    return null;
  }
}

// EL TEMPO A UN PLUGIN (2026-11-25, JP: «dale», para que el sampler propio estire al tempo): el
// evento `wam-transport` del SDK de WAM 2.0. Un plugin que no lo usa lo ignora.
export function avisarTempo(inst: InstanciaWam | null, bpm: number, compas: [number, number] = [4, 4]): void {
  if (!inst || !(bpm > 0)) return;
  try {
    const t = ctx().currentTime;
    inst.audioNode.scheduleEvents({
      type: 'wam-transport',
      time: t,
      data: { currentBar: 0, currentBarStarted: t, tempo: bpm, timeSigNumerator: compas[0], timeSigDenominator: compas[1], playing: false },
    });
  } catch {
    /* ya no está */
  }
}

// ¿Es un equipo chico? Lo que el navegador informa: núcleos y memoria (esta última solo
// en Chrome). Sirve para avisar antes de poner un plugin pesado; no bloquea nada.
export function equipoChico(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency || 8) <= 4 || (n.deviceMemory !== undefined && n.deviceMemory <= 4);
}
