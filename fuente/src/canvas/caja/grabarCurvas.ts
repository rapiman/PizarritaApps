import type { MotorRitmo } from './ritmoAudio';
import type { InstanciaWam } from '../audio/wam';
import { acomodar, paramsDe, valorAuto } from '../audio/autoPlugin';
import { curvaDeCanal, grabarTramo, ponerCurva, type AutoCaja, type GrabarPerillas, type PuntosAuto } from './autoCaja';

// GRABAR EL MOVIMIENTO DE UNA PERILLA COMO CURVA DE LA CANCIÓN (2026-11-23, JP: «grabar la perilla
// dale, en la caja, con el rec»). Con el REC puesto y la canción sonando en SONG, agarrar una
// perilla abre una TOMA: cada movimiento deja un punto en el paso por donde va la canción. Al
// soltar, la toma reemplaza la curva solo en ese tramo, y desde ahí la curva vuelve a lo que había
// (o a la perilla, si no había curva): lo que Live y Pro Tools llaman «touch». Mientras dura, el
// motor hace sonar lo que dice la mano y no la curva (`ponerMano`).
//
// Las perillas de la caja (el volumen y el paneo de cada fila, y los del master y las pistas del
// mixer) avisan ellas mismas. Las de la ventana de un plugin, más abajo (`vigiaDePlugin`).
export function grabadorDePerillas(o: {
  activo: () => boolean; // REC puesto y la caja en SONG
  motor: () => MotorRitmo | null;
  auto: () => AutoCaja;
  guardar: (auto: AutoCaja) => void;
}): GrabarPerillas {
  const tomas = new Map<string, { base: number; puntos: PuntosAuto }>();
  const k = (llave: string, que: 'v' | 'p') => `${llave}|${que}`;
  return {
    empezar(llave, que, base) {
      const m = o.motor();
      if (!o.activo() || !m || m.posCancion() < 0) return;
      tomas.set(k(llave, que), { base, puntos: [] });
    },
    mover(llave, que, v) {
      const t = tomas.get(k(llave, que));
      const m = o.motor();
      if (!t || !m) return;
      const p = m.posCancion();
      if (p < 0) return;
      const ultimo = t.puntos[t.puntos.length - 1];
      // La canción dio la vuelta con la perilla en la mano: la toma llega hasta el final.
      if (ultimo && p < ultimo[0]) return;
      t.puntos.push([Math.round(p * 100) / 100, v]);
      m.ponerMano(llave, que, v);
    },
    soltar(llave, que) {
      const t = tomas.get(k(llave, que));
      if (!t) return false;
      tomas.delete(k(llave, que));
      const m = o.motor();
      const fin = m ? m.posCancion() : -1;
      m?.soltarMano(llave, que);
      if (!t.puntos.length) return false;
      const auto = o.auto();
      o.guardar(ponerCurva(auto, llave, que, grabarTramo(curvaDeCanal(auto, llave, que), t.puntos, t.base, fin)));
      return true;
    },
  };
}

// LAS PERILLAS DE LA VENTANA DE UN PLUGIN. Viven dentro del plugin: no avisan que las agarraron.
// Mientras su ventana está abierta, un VIGÍA le pregunta al plugin cuánto vale cada parámetro
// (unas diez veces por segundo) y decide si lo movió una mano:
//   - un parámetro SIN curva que cambió: fue la mano (nadie más lo mueve);
//   - un parámetro CON curva que vale algo que la curva no manda por ahí cerca (se mira un poco
//     antes y un poco después, porque el motor agenda con adelanto): fue la mano.
// Ahí abre una toma, le dice al motor que deje de mandarle la curva a ese parámetro
// (`ponerManoPlugin`) y va anotando. Cuando el valor lleva un rato quieto, la mano soltó: la toma
// entra a la curva con `grabarTramo`, igual que la de una perilla de la caja.
export interface Vigia {
  parar(): void;
  // Los parámetros que una mano está moviendo o acaba de soltar: quien guarda el estado del
  // plugin no los cuenta como cambio (lo movido va a la curva, no al estado).
  enMano(): string[];
}
const CADA_MS = 90;
const QUIETA_MS = 600;
const RECIENTE_MS = 3000;
// Recién soltado, un parámetro no se mira por un momento: el motor tarda un instante en volver a
// mandarle su curva, y mientras tanto su valor (el que dejó la mano) parecería otra mano.
const GRACIA_MS = 1200;
// Mientras se graba, la curva a la vista sostiene lo último de la mano «hasta el final».
export const VIVO_FIN = 1e9;

// Lo que el vigía necesita de quien hace sonar: por dónde va (en pasos en la caja, en segundos en
// Edit Pro; -1 si no suena) y, si lo sabe hacer, dejar de mandarle la curva a un parámetro mientras
// la mano lo tiene. Edit Pro no lo hace: escribe la toma en la curva a medida que llega (`vivo`).
export interface MotorVigia {
  posCancion(): number;
  ponerManoPlugin(inst: InstanciaWam, id: string): void;
  soltarManoPlugin(inst: InstanciaWam, id: string): void;
}

export function vigiaDePlugin(o: {
  inst: InstanciaWam;
  plugin: string;
  activo: () => boolean; // en la caja: REC puesto y en SONG; en Edit Pro: sonando y la pista en toque o retener
  motor: () => MotorVigia | null;
  curvas: () => Record<string, PuntosAuto>; // las de este plugin, hoy
  guardar: (id: string, pts: PuntosAuto) => void;
  // LA TOMA A LA VISTA MIENTRAS SE GRABA (Edit Pro): la curva como va quedando (con lo último que
  // dejó la mano sostenido hasta el final).
  vivo?: (id: string, pts: PuntosAuto) => void;
  // RETENER («latch» de Pro Tools): soltar la perilla no cierra la toma; lo último que dejó la mano
  // sigue hasta que se para. Sin esto, «toque»: al soltar, la curva vuelve a lo que había.
  retener?: () => boolean;
}): Vigia {
  let antes: Record<string, number> | null = null;
  // Cada toma recuerda la curva que había al empezar (`orig`): con `vivo` la curva va cambiando.
  const tomas = new Map<string, { base: number; orig: PuntosAuto; puntos: PuntosAuto; ultimoMs: number; fin: number }>();
  const recientes = new Map<string, number>();
  let ocupado = false;
  let vivo = true;
  const cerrar = (id: string) => {
    const t = tomas.get(id);
    if (!t) return;
    tomas.delete(id);
    recientes.set(id, Date.now());
    o.motor()?.soltarManoPlugin(o.inst, id);
    if (t.puntos.length) o.guardar(id, grabarTramo(t.orig, t.puntos, t.base, t.fin));
  };
  const mirar = async () => {
    if (ocupado || !vivo) return;
    ocupado = true;
    try {
      const m = o.motor();
      const pos = m ? m.posCancion() : -1;
      const leido = await o.inst.audioNode.getParameterValues?.(false);
      if (!leido || !vivo) return;
      const ahora: Record<string, number> = {};
      for (const id of Object.keys(leido)) {
        const v = Number(leido[id]?.value);
        if (Number.isFinite(v)) ahora[id] = v;
      }
      if (!m || !o.activo() || pos < 0) {
        for (const id of [...tomas.keys()]) cerrar(id);
        antes = ahora;
        return;
      }
      const ms = Date.now();
      const curvas = o.curvas();
      const sabe = paramsDe(o.plugin);
      for (const id of Object.keys(ahora)) {
        const v = ahora[id];
        const info = sabe?.find((x) => x.id === id) || null;
        const rango = info ? info.max - info.min : Math.max(1, Math.abs(v));
        const escalon = info?.forma === 'escalon';
        const t = tomas.get(id);
        if (t) {
          const ultimo = t.puntos[t.puntos.length - 1];
          if (Math.abs(v - ultimo[1]) > (escalon ? 0.5 : rango * 0.004)) {
            // (Si la canción dio la vuelta con la perilla en la mano, la toma llega hasta el final.)
            if (pos >= ultimo[0]) {
              t.puntos.push([Math.round(pos * 100) / 100, v]);
              t.fin = pos;
              o.vivo?.(id, grabarTramo(t.orig, t.puntos, t.base, VIVO_FIN));
            }
            t.ultimoMs = ms;
          } else if (o.retener?.()) t.fin = Math.max(t.fin, pos);
          else if (ms - t.ultimoMs > QUIETA_MS) cerrar(id);
          continue;
        }
        if (ms - (recientes.get(id) ?? -Infinity) < GRACIA_MS) continue;
        const curva = curvas[id];
        let mano = false;
        if (curva && curva.length) {
          const cerca = [-0.75, -0.4, 0, 0.4, 0.75].map((d) => acomodar(info, valorAuto(curva, Math.max(0, pos + d), info?.forma) ?? v));
          const holgura = escalon ? 0.5 : rango * 0.02;
          mano = v < Math.min(...cerca) - holgura || v > Math.max(...cerca) + holgura;
        } else if (antes && antes[id] !== undefined) mano = Math.abs(v - antes[id]) > (escalon ? 0.5 : rango * 0.004);
        if (mano) {
          const nueva = { base: antes?.[id] ?? v, orig: (curvas[id] || []).map((x) => [x[0], x[1]] as [number, number]), puntos: [[Math.round(pos * 100) / 100, v]] as PuntosAuto, ultimoMs: ms, fin: pos };
          tomas.set(id, nueva);
          m.ponerManoPlugin(o.inst, id);
          o.vivo?.(id, grabarTramo(nueva.orig, nueva.puntos, nueva.base, VIVO_FIN));
        }
      }
      antes = ahora;
    } catch {
      /* el plugin se fue */
    } finally {
      ocupado = false;
    }
  };
  const reloj = setInterval(() => void mirar(), CADA_MS);
  return {
    parar() {
      vivo = false;
      clearInterval(reloj);
      for (const id of [...tomas.keys()]) cerrar(id);
    },
    enMano() {
      const ms = Date.now();
      for (const [id, cuando] of recientes) if (ms - cuando > RECIENTE_MS) recientes.delete(id);
      return [...tomas.keys(), ...recientes.keys()];
    },
  };
}
