import type { Pista, Proyecto } from './montajeVideo';
import { autoEn } from './montajeVideo';
import { acomodar, paramDe, paramsDe, valorAuto, valorGuardado } from '../audio/autoPlugin';
import type { FormaParam } from '../audio/autoPlugin';
import { PISTA_VACIA } from '../audio/mezclaConfig';
import type { ConfigMezcla, PistaMezcla, Ranura } from '../audio/mezclaConfig';
import type { LlavePista } from '../audio/mezcla';

// LAS CURVAS DE AUTOMATIZACIÓN DEL MULTIPISTA, TODAS POR EL MISMO CAMINO (2026-11-23).
//
// Antes había dos, el volumen y el paneo de la pista, y el dibujo y los gestos preguntaban «¿es
// vol o es pan?». Ahora se suman los parámetros de los plugins (del canal por donde sale la pista
// y del master), así que cada curva se describe una vez acá —sus puntos, su escala, cómo se
// escribe un valor y cómo se guardan sus puntos— y el dibujo y los gestos no saben de cuál se trata.
//
// LA CLAVE de la curva que se ve en una pista (`verAuto[pista.id]`):
//   'vol' | 'pan'                               las de la pista (Pista.auto)
//   'w|<canal o m>|<ranura>|<plugin>|<param>'   la de un parámetro de un plugin (Ranura.auto)
//   'mv|<canal o m>' | 'mp|<canal o m>'         el fader y el paneo de un canal del mixer
//                                               (PistaMezcla.auto, 0..125 y −100..100)
// La de un plugin es DEL PLUGIN: dos pistas que salen por el mismo canal ven la misma curva, y las
// del master se ven desde cualquier pista.
//
// Este archivo no importa React ni WAM (se prueba con Node: pruebas/autoPlugin.prueba.ts); lo que
// hay que ir a buscar para armar la lista está en autoCurvasLista.ts.

// LOS TEXTOS, en el idioma de la persona: este archivo no conoce `tr` (se prueba con Node), así
// que quien dibuja la lista se los pone con `textosAuto` (EditorVideo.tsx). Sin eso, en castellano.
const T = { vol: 'Volumen', pan: 'Paneo', centro: 'centro', si: 'encendido', no: 'apagado', canal: 'canal', mixer: 'Mixer' };
export function textosAuto(t: Partial<typeof T>): void {
  Object.assign(T, t);
}

export const claveWam = (canal: LlavePista, ranura: number, plugin: string, param: string): string => `w|${canal === 'master' ? 'm' : canal}|${ranura}|${plugin}|${param}`;

export function partirClave(clave: string): { canal: LlavePista; ranura: number; plugin: string; param: string } | null {
  const x = clave.split('|');
  if (x.length !== 5 || x[0] !== 'w') return null;
  const canal: LlavePista = x[1] === 'm' ? 'master' : Number(x[1]);
  const ranura = Number(x[2]);
  if ((canal !== 'master' && !(canal >= 1)) || !Number.isInteger(ranura) || ranura < 0) return null;
  return { canal, ranura, plugin: x[3], param: x[4] };
}

export const claveCanal = (que: 'v' | 'p', canal: LlavePista): string => `m${que}|${canal === 'master' ? 'm' : canal}`;
export function partirClaveCanal(clave: string): { que: 'v' | 'p'; canal: LlavePista } | null {
  const m = /^m([vp])\|(m|\d{1,2})$/.exec(clave);
  if (!m) return null;
  return { que: m[1] as 'v' | 'p', canal: m[2] === 'm' ? 'master' : Number(m[2]) };
}

const canalDe = (m: ConfigMezcla | undefined, llave: LlavePista): PistaMezcla | undefined => (m ? (llave === 'master' ? m.master : m.pistas?.[String(llave)]) : undefined);

export interface CurvaAuto {
  pts: [number, number][];
  min: number;
  max: number;
  forma: FormaParam;
  base: number; // lo que vale mientras no tiene puntos
  color: string;
  nombre: string;
  valorEn(t: number): number;
  redondear(v: number): number;
  texto(v: number): string;
  poner(pr: Proyecto, pts: [number, number][]): Proyecto;
}

const mil = (v: number) => Math.round(v * 1000) / 1000;
const escribir = (v: number, decimales: number) => v.toFixed(decimales).replace('-', '−').replace('.', ',');

// La curva que se ve en la pista `p` con esa clave, o null si no hay (sin clave, o el plugin ya
// no está en esa ranura, o la pista ya no sale por ese canal).
export function curvaDe(pr: Proyecto, p: Pista, clave: string | undefined): CurvaAuto | null {
  if (!clave) return null;
  if (clave === 'vol' || clave === 'pan') {
    const esVol = clave === 'vol';
    const pts = p.auto?.[clave] || [];
    const base = esVol ? (p.vol ?? 1) : (p.pan ?? 0);
    return {
      pts,
      min: esVol ? 0 : -1,
      max: esVol ? 2 : 1,
      forma: 'lineal',
      base,
      color: esVol ? '#ffd000' : '#66ccff',
      nombre: esVol ? T.vol : T.pan,
      valorEn: (t) => autoEn(pts, t) ?? base,
      redondear: mil,
      texto: (v) => (esVol ? `${Math.round(v * 100)} %` : Math.abs(v) < 0.005 ? T.centro : `${v < 0 ? 'I' : 'D'} ${Math.round(Math.abs(v) * 100)}`),
      poner: (proyecto, nuevos) => ({ ...proyecto, pistas: proyecto.pistas.map((q) => (q.id === p.id ? { ...q, auto: { ...(q.auto || {}), [clave]: nuevos } } : q)) }),
    };
  }
  // El fader o el paneo de un canal del mixer (el de la pista o el master).
  const kc = partirClaveCanal(clave);
  if (kc) {
    if (kc.canal !== 'master' && kc.canal !== p.bus) return null;
    const canal = canalDe(pr.mixer, kc.canal) || PISTA_VACIA;
    const esVol = kc.que === 'v';
    const pts = canal.auto?.[kc.que] || [];
    const base = esVol ? canal.volumen : canal.pan;
    return {
      pts,
      min: esVol ? 0 : -100,
      max: esVol ? 125 : 100,
      forma: 'lineal',
      base,
      color: esVol ? '#ffb347' : '#8fb8ff',
      nombre: `${kc.canal === 'master' ? 'Master' : `${T.canal} ${kc.canal}`} · ${esVol ? T.vol : T.pan}`,
      valorEn: (t) => valorAuto(pts, t) ?? base,
      redondear: (v) => Math.round(Math.min(esVol ? 125 : 100, Math.max(esVol ? 0 : -100, v))),
      texto: (v) => (esVol ? `${Math.round(v)} %` : Math.round(v) === 0 ? T.centro : `${v < 0 ? 'I' : 'D'} ${Math.abs(Math.round(v))}`),
      poner: (proyecto, nuevos) => {
        const m: ConfigMezcla = proyecto.mixer || { pistas: {}, master: PISTA_VACIA };
        const c = canalDe(m, kc.canal) || PISTA_VACIA;
        const auto = { ...(c.auto || {}) };
        if (nuevos.length) auto[kc.que] = nuevos;
        else delete auto[kc.que];
        const { auto: _antes, ...sin } = c;
        const c2: PistaMezcla = Object.keys(auto).length ? { ...sin, auto } : sin;
        return { ...proyecto, mixer: kc.canal === 'master' ? { ...m, master: c2 } : { ...m, pistas: { ...m.pistas, [String(kc.canal)]: c2 } } };
      },
    };
  }
  const k = partirClave(clave);
  if (!k) return null;
  if (k.canal !== 'master' && k.canal !== p.bus) return null;
  const r = canalDe(pr.mixer, k.canal)?.efectos?.[k.ranura];
  if (!r || r.plugin !== k.plugin) return null;
  const info = paramDe(k.plugin, k.param);
  const pts = r.auto?.[k.param] || [];
  const min = info ? info.min : 0;
  const max = info ? info.max : 1;
  const forma: FormaParam = info ? info.forma : 'lineal';
  const base = acomodar(info, valorGuardado(r.estado, k.param) ?? (info ? info.defecto : 0));
  const rango = max - min;
  const decimales = rango >= 1000 ? 0 : rango >= 20 ? 1 : 2;
  return {
    pts,
    min,
    max,
    forma,
    base,
    color: '#7dff9a',
    nombre: info ? info.nombre : k.param,
    valorEn: (t) => acomodar(info, valorAuto(pts, t, forma) ?? base),
    redondear: (v) => (forma === 'escalon' ? Math.round(Math.min(max, Math.max(min, v))) : mil(Math.min(max, Math.max(min, v)))),
    texto: (v) => {
      if (forma === 'escalon') {
        const n = Math.round(v);
        if (info?.opciones.length) return info.opciones[n - Math.round(min)] ?? String(n);
        if (min === 0 && max === 1) return n ? T.si : T.no;
        return String(n);
      }
      return `${escribir(v, forma === 'log' && v < 10 ? 2 : decimales)}${info?.unidad ? ` ${info.unidad}` : ''}`;
    },
    poner: (proyecto, nuevos) => {
      const m: ConfigMezcla = proyecto.mixer || { pistas: {}, master: PISTA_VACIA };
      const canal = canalDe(m, k.canal);
      const actual = canal?.efectos?.[k.ranura];
      if (!canal || !actual || actual.plugin !== k.plugin) return proyecto;
      const auto = { ...(actual.auto || {}) };
      if (nuevos.length) auto[k.param] = nuevos;
      else delete auto[k.param];
      const { auto: _antes, ...sin } = actual;
      const efectos = canal.efectos.slice();
      efectos[k.ranura] = Object.keys(auto).length ? { ...sin, auto } : sin;
      const canal2: PistaMezcla = { ...canal, efectos };
      return { ...proyecto, mixer: k.canal === 'master' ? { ...m, master: canal2 } : { ...m, pistas: { ...m.pistas, [String(k.canal)]: canal2 } } };
    },
  };
}

// La altura de un valor de la curva en una pista de alto `h` (el máximo arriba), y la vuelta.
export function yDeCurva(c: CurvaAuto, v: number, h: number): number {
  const x = Math.min(c.max, Math.max(c.min, v));
  const f = c.forma === 'log' && c.min > 0 ? Math.log(x / c.min) / Math.log(c.max / c.min) : (x - c.min) / (c.max - c.min);
  return 4 + (1 - f) * (h - 8);
}
export function valorDeCurva(c: CurvaAuto, y: number, h: number): number {
  const f = 1 - Math.max(0, Math.min(1, (y - 4) / Math.max(1, h - 8)));
  return c.forma === 'log' && c.min > 0 ? c.min * (c.max / c.min) ** f : c.min + f * (c.max - c.min);
}

// ¿La pista tiene algo automatizado? (lo suyo, o un plugin del canal por donde sale).
export function pistaConCurvas(pr: Proyecto, p: Pista): boolean {
  if (p.auto?.vol?.length || p.auto?.pan?.length) return true;
  const canal = p.bus ? canalDe(pr.mixer, p.bus) : undefined;
  if (canal?.auto?.v?.length || canal?.auto?.p?.length) return true;
  return !!canal?.efectos?.some((r) => r && r.auto && Object.keys(r.auto).some((id) => (r.auto?.[id]?.length || 0) > 0));
}

// LA LISTA para elegir qué curva ver en una pista: después de Volumen y Paneo, un grupo por
// plugin del canal de la pista y del master, con sus parámetros.
export interface GrupoAuto {
  titulo: string;
  cargando: boolean; // todavía no se sabe qué parámetros tiene
  opciones: { clave: string; texto: string; conPuntos: boolean }[];
}

export function gruposAuto(pr: Proyecto, p: Pista, nombres: Record<string, string>, visibles: (r: Ranura) => string[] | null | undefined): GrupoAuto[] {
  const grupos: GrupoAuto[] = [];
  const llaves: LlavePista[] = p.bus ? [p.bus, 'master'] : ['master'];
  for (const llave of llaves) {
    const canal = canalDe(pr.mixer, llave);
    // Primero el fader y el paneo del canal.
    const donde = llave === 'master' ? 'Master' : `${T.mixer} — ${T.canal} ${llave}`;
    grupos.push({
      titulo: donde,
      cargando: false,
      opciones: (['v', 'p'] as const).map((que) => ({ clave: claveCanal(que, llave), texto: que === 'v' ? T.vol : T.pan, conPuntos: (canal?.auto?.[que]?.length || 0) > 0 })),
    });
    (canal?.efectos || []).forEach((r, i) => {
      if (!r) return;
      const params = paramsDe(r.plugin);
      const ver = visibles(r);
      const donde = llave === 'master' ? 'master' : `${T.canal} ${llave}`;
      grupos.push({
        titulo: `${nombres[r.plugin] || r.plugin} — ${donde}${r.apagado ? ` (${T.no})` : ''}`,
        cargando: !params,
        opciones: (params || [])
          .filter((x) => !ver || ver.includes(x.id) || (r.auto?.[x.id]?.length || 0) > 0)
          .map((x) => ({ clave: claveWam(llave, i, r.plugin, x.id), texto: x.nombre, conPuntos: (r.auto?.[x.id]?.length || 0) > 0 })),
      });
    });
  }
  return grupos;
}
