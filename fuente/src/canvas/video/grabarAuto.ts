import type { InstanciaWam } from '../audio/wam';
import type { LlavePista } from '../audio/mezcla';
import type { GestoPerilla, GrabarPerillas, PuntosAuto } from '../caja/autoCaja';
import { grabarTramo, pistaDeLlave, ponerCurvaEfecto } from '../caja/autoCaja';
import { VIVO_FIN, vigiaDePlugin, type Vigia } from '../caja/grabarCurvas';
import type { ModoAuto, Pista, Proyecto } from './montajeVideo';
import { claveCanal, curvaDe } from './autoCurvas';

// GRABAR EL MOVIMIENTO DE UNA PERILLA EN EDIT PRO (2026-11-23, JP: «b me parece bien, 2 sí,
// 3 configurar»). Como en Pro Tools, cada pista tiene su MODO de automatización (`Pista.modoAuto`):
//   leer      (sin modo) la curva manda; mover una perilla no graba nada;
//   toque 't' con la línea sonando, agarrar una perilla graba su movimiento; al soltarla la curva
//             vuelve a lo que había («touch»);
//   retener 'l' igual, pero al soltar lo último de la mano sigue hasta que se para («latch»).
// No hace falta el REC de audio: basta con dar play.
//
// Qué perillas: el volumen y el paneo de la cabecera de la pista, y las de la ventana de un plugin
// del canal de la pista o del master. Los puntos van en segundos de la línea, como las curvas que
// se dibujan. La toma se va escribiendo en la curva mientras llega (así suena la mano y se ve), y
// al terminar entra a la historia como un solo paso (deshacer la saca entera).
//
// El cálculo de la toma (`grabarTramo`) y el vigía de los plugins son los de la caja
// (caja/autoCaja.ts, caja/grabarCurvas.ts).

export interface GrabarEditPro {
  // El gesto de la perilla de volumen ('vol', 0..125 %) o de paneo ('pan', −100..100) de una pista.
  gesto(p: Pista, clave: 'vol' | 'pan'): GestoPerilla;
  // El vigía de la ventana de un plugin (mientras está abierta).
  plugin(canal: LlavePista, ranura: number, plugin: string, inst: InstanciaWam): Vigia;
  // Los faders y paneos del mixer (llaves 'master' y 'pista:<n>', como los pasa el Mezclador).
  mixer: GrabarPerillas;
  // La línea se paró: las tomas en «retener» se cierran ahí.
  alParar(t: number): void;
}

export function grabadorEditPro(o: {
  pr: () => Proyecto;
  setPr: (p: Proyecto) => void; // mostrar sin pasar por la historia
  confirmar: (previo: Proyecto, actual: Proyecto) => void; // el paso de la historia
  tiempo: () => number; // segundos de la línea; −1 si no suena
}): GrabarEditPro {
  const modoDe = (id: string): ModoAuto | undefined => o.pr().pistas.find((q) => q.id === id)?.modoAuto;
  const tomas = new Map<string, { base: Proyecto; orig: PuntosAuto; valorBase: number; puntos: PuntosAuto; abierta: boolean }>();

  // Poner una curva de la pista en el proyecto de ahora (solo esa curva cambia).
  const ponerEnPista = (id: string, clave: 'vol' | 'pan', pts: PuntosAuto): Proyecto | null => {
    const pr = o.pr();
    const p = pr.pistas.find((q) => q.id === id);
    const cv = p ? curvaDe(pr, p, clave) : null;
    if (!cv) return null;
    const nuevo = cv.poner(pr, pts);
    o.setPr(nuevo);
    return nuevo;
  };
  const cerrar = (llave: string, fin: number) => {
    const t = tomas.get(llave);
    if (!t) return;
    tomas.delete(llave);
    if (!t.puntos.length) return;
    const [id, clave] = llave.split('|') as [string, 'vol' | 'pan'];
    const final = ponerEnPista(id, clave, grabarTramo(t.orig, t.puntos, t.valorBase, fin));
    if (final) o.confirmar(t.base, final);
  };

  const gesto = (p: Pista, clave: 'vol' | 'pan'): GestoPerilla => {
    const llave = `${p.id}|${clave}`;
    const enUnidades = (v: number) => Math.round(v * 10) / 1000; // 100 % → 1; 50 → 0,5
    return {
      empezar() {
        const modo = modoDe(p.id);
        const t = o.tiempo();
        if (!modo || t < 0) return;
        const ya = tomas.get(llave);
        if (ya) {
          // Agarrar otra vez una perilla en «retener»: sigue la misma toma.
          ya.abierta = true;
          return;
        }
        const pr = o.pr();
        const q = pr.pistas.find((x) => x.id === p.id);
        if (!q) return;
        tomas.set(llave, {
          base: pr,
          orig: ((q.auto?.[clave] || []) as PuntosAuto).map((x) => [x[0], x[1]] as [number, number]),
          valorBase: clave === 'vol' ? (q.vol ?? 1) : (q.pan ?? 0),
          puntos: [],
          abierta: true,
        });
      },
      mover(v) {
        const tm = tomas.get(llave);
        const t = o.tiempo();
        if (!tm || !tm.abierta || t < 0) return;
        const ultimo = tm.puntos[tm.puntos.length - 1];
        if (ultimo && t < ultimo[0]) return; // la línea volvió atrás: la toma no retrocede
        tm.puntos.push([Math.round(t * 1000) / 1000, enUnidades(v)]);
        ponerEnPista(p.id, clave, grabarTramo(tm.orig, tm.puntos, tm.valorBase, VIVO_FIN));
      },
      soltar() {
        const tm = tomas.get(llave);
        if (!tm) return false;
        tm.abierta = false;
        if (!tm.puntos.length) {
          tomas.delete(llave);
          return false;
        }
        if (modoDe(p.id) !== 'l') cerrar(llave, Math.max(0, o.tiempo()));
        return true;
      },
    };
  };

  // Un plugin: graba si alguna pista que sale por ese canal (o cualquiera, para el master) está en
  // toque o retener. El modo es el de la primera de esas pistas.
  const modoDelCanal = (canal: LlavePista): ModoAuto | undefined => {
    const pistas = o.pr().pistas.filter((q) => q.tipo === 'audio' && (canal === 'master' || q.bus === canal));
    return pistas.find((q) => q.modoAuto)?.modoAuto;
  };
  const plugin = (canal: LlavePista, ranura: number, nombre: string, inst: InstanciaWam): Vigia => {
    const bases = new Map<string, Proyecto>();
    const curvas = () => {
      const m = o.pr().mixer;
      const r = (canal === 'master' ? m?.master : m?.pistas?.[String(canal)])?.efectos?.[ranura];
      return (r && r.plugin === nombre && r.auto) || {};
    };
    const poner = (id: string, pts: PuntosAuto): Proyecto | null => {
      const pr = o.pr();
      if (!pr.mixer) return null;
      const mixer = ponerCurvaEfecto(pr.mixer, canal, ranura, nombre, id, pts);
      if (mixer === pr.mixer) return null;
      const nuevo = { ...pr, mixer };
      o.setPr(nuevo);
      return nuevo;
    };
    return vigiaDePlugin({
      inst,
      plugin: nombre,
      activo: () => o.tiempo() >= 0 && !!modoDelCanal(canal),
      retener: () => modoDelCanal(canal) === 'l',
      motor: () => ({ posCancion: o.tiempo, ponerManoPlugin: () => undefined, soltarManoPlugin: () => undefined }),
      curvas,
      vivo: (id, pts) => {
        if (!bases.has(id)) bases.set(id, o.pr());
        poner(id, pts);
      },
      guardar: (id, pts) => {
        const base = bases.get(id) ?? o.pr();
        bases.delete(id);
        const final = poner(id, pts);
        if (final) o.confirmar(base, final);
      },
    });
  };

  // EL FADER Y EL PANEO DE UN CANAL DEL MIXER: la curva es la del canal (`claveCanal`), en sus
  // unidades (0..125 y −100..100). Graba si alguna pista que sale por ese canal está en toque o
  // retener (para el master, cualquiera).
  const tomasMixer = new Map<string, { base: Proyecto; orig: PuntosAuto; valorBase: number; puntos: PuntosAuto; abierta: boolean; canal: LlavePista; que: 'v' | 'p' }>();
  const canalDeLlave = (llave: string): LlavePista | null => (llave === 'master' ? 'master' : pistaDeLlave(llave));
  const ponerEnCanal = (canal: LlavePista, que: 'v' | 'p', pts: PuntosAuto): Proyecto | null => {
    const pr = o.pr();
    // Cualquier pista sirve para pedir la curva: la del master se ve desde todas, la de un canal
    // desde las que salen por él.
    const p = pr.pistas.find((q) => q.tipo === 'audio' && (canal === 'master' || q.bus === canal));
    const cv = p ? curvaDe(pr, p, claveCanal(que, canal)) : null;
    if (!cv) return null;
    const nuevo = cv.poner(pr, pts);
    o.setPr(nuevo);
    return nuevo;
  };
  const cerrarMixer = (k: string, fin: number) => {
    const t = tomasMixer.get(k);
    if (!t) return;
    tomasMixer.delete(k);
    if (!t.puntos.length) return;
    const final = ponerEnCanal(t.canal, t.que, grabarTramo(t.orig, t.puntos, t.valorBase, fin));
    if (final) o.confirmar(t.base, final);
  };
  const mixer: GrabarPerillas = {
    empezar(llave, que, base) {
      const canal = canalDeLlave(llave);
      if (canal === null || !modoDelCanal(canal) || o.tiempo() < 0) return;
      const k = `${llave}|${que}`;
      const ya = tomasMixer.get(k);
      if (ya) {
        ya.abierta = true;
        return;
      }
      const pr = o.pr();
      const c = canal === 'master' ? pr.mixer?.master : pr.mixer?.pistas?.[String(canal)];
      tomasMixer.set(k, { base: pr, orig: ((c?.auto?.[que] || []) as PuntosAuto).map((x) => [x[0], x[1]] as [number, number]), valorBase: base, puntos: [], abierta: true, canal, que });
    },
    mover(llave, que, v) {
      const tm = tomasMixer.get(`${llave}|${que}`);
      const t = o.tiempo();
      if (!tm || !tm.abierta || t < 0) return;
      const ultimo = tm.puntos[tm.puntos.length - 1];
      if (ultimo && t < ultimo[0]) return;
      tm.puntos.push([Math.round(t * 1000) / 1000, v]);
      ponerEnCanal(tm.canal, tm.que, grabarTramo(tm.orig, tm.puntos, tm.valorBase, VIVO_FIN));
    },
    soltar(llave, que) {
      const k = `${llave}|${que}`;
      const tm = tomasMixer.get(k);
      if (!tm) return false;
      tm.abierta = false;
      if (!tm.puntos.length) {
        tomasMixer.delete(k);
        return false;
      }
      if (modoDelCanal(tm.canal) !== 'l') cerrarMixer(k, Math.max(0, o.tiempo()));
      return true;
    },
  };

  return {
    gesto,
    plugin,
    mixer,
    alParar(t) {
      for (const llave of [...tomas.keys()]) cerrar(llave, t);
      for (const k of [...tomasMixer.keys()]) cerrarMixer(k, t);
    },
  };
}
