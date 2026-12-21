import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { tr } from '../../traducir';
import { interaccion } from '../comun/interaccion';
import { acomodar, alSaberParams, aprenderParams, paramsDe, valorGuardado, type FormaParam, type ParamPlugin } from '../audio/autoPlugin';
import { cargarCatalogo, visiblesDe } from '../audio/wam';
import type { PistaMezcla } from '../audio/mezclaConfig';
import type { ConfigRitmo, MotorRitmo } from './ritmoAudio';
import { ALTO_FRANJA, MASTER, RANGO_PAN, agregarPunto, curvaDeCanal, llavePista, moverPunto, ponerCurva, ponerCurvaEfecto, rangoVol, type PuntosAuto } from './autoCaja';

// LAS CURVAS DE LA CANCIÓN, DEBAJO DE LA PLAYLIST (2026-11-23, JP: «b», una pista por canal, con
// una curva a la vista elegida de una lista; «que se puedan agrandar»). Ver `autoCaja.ts`.
//
// Cada canal (una fila de la caja, y al final el master) es una franja con la misma escala de
// compases que la playlist: arriba su nombre y la lista de lo que se puede mover; abajo la curva.
// En la lista: el volumen y el paneo, los parámetros del instrumento de la fila (si es una fila
// instrumento) y los de cada efecto de su pista del mixer. Clic en lo vacío pone un punto y lo
// deja en la mano; arrastrar un punto lo mueve (cae en pasos enteros; con Shift, libre); doble
// clic o clic derecho sobre un punto lo saca. El borde de abajo agranda la franja. Se guarda al
// soltar.
//
// Qué parámetros tiene un plugin se le pregunta a su instancia viva (la del motor de la caja) la
// primera vez; mientras tanto la lista dice «cargando».

export interface FilaAuto {
  llave: string;
  nombre: string;
  volumen: number;
  pan: number;
  pista?: number; // la del mixer
  instrumento?: { plugin: string; estado?: unknown };
}
export interface VistaAuto {
  filas: FilaAuto[];
  cfg: ConfigRitmo;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  motor: () => MotorRitmo | null;
  hay: boolean; // alguna curva guardada: la sección abre a la vista
}

interface ParamCanal {
  clave: string;
  nombre: string;
  grupo: string; // '' = lo propio del canal (volumen, paneo)
  min: number;
  max: number;
  forma: FormaParam;
  entero?: boolean; // el volumen y el paneo: en línea recta, pero de a uno
  base: number; // lo que dice la perilla (la raya punteada cuando no hay curva)
  texto: (v: number) => string;
  pts: PuntosAuto;
  guardar: (pts: PuntosAuto) => void;
}
interface CanalAuto {
  llave: string;
  nombre: string;
  params: ParamCanal[];
  cargando: boolean;
}

const ALTO = ALTO_FRANJA.normal;
const ALTO_MIN = ALTO_FRANJA.min;
const ALTO_MAX = ALTO_FRANJA.max;
const MARGEN = 5;
const CERCA = 8;
const raya = 'color-mix(in srgb, currentColor 22%, transparent)';
const escribir = (v: number, decimales: number) => v.toFixed(decimales).replace('-', '−').replace('.', ',');

export function AutoPlaylist({
  vista,
  puedeTocar,
  ancho,
  compas,
  compases,
  cabezal,
}: {
  vista: VistaAuto;
  puedeTocar: boolean;
  ancho: number; // píxeles por compás
  compas: number; // pasos por compás
  compases: number;
  cabezal: number; // px, o -1
}) {
  const { filas, cfg, guardarCaja } = vista;
  const [altos, setAltos] = useState<Record<string, number>>({});
  // Qué curva se ve y el alto de cada franja van con la caja (`autoVista`); quien no puede
  // tocarla los cambia solo para sí.
  const [verMio, setVerMio] = useState<Record<string, string>>({});
  const ver = { ...cfg.autoVista.ver, ...verMio };
  const elegir = (llave: string, k: string) => {
    setVerMio((x) => ({ ...x, [llave]: k }));
    if (puedeTocar) guardarCaja({ autoVista: { ...cfg.autoVista, ver: { ...cfg.autoVista.ver, [llave]: k } } });
  };
  const guardarAlto = (llave: string, a: number) => {
    if (puedeTocar) guardarCaja({ autoVista: { ...cfg.autoVista, alto: { ...cfg.autoVista.alto, [llave]: Math.round(a) } } });
  };
  const [, otraVez] = useState(0);
  const nombres = useRef<Record<string, string>>({});
  const visibles = useRef(new WeakMap<object, string[] | null>());
  const pedidos = useRef(new WeakSet<object>());
  useEffect(() => alSaberParams(() => otraVez((x) => x + 1)), []);

  // Lo que hay que ir a buscar: los nombres del catálogo, y los parámetros de cada plugin puesto.
  const usadas = [...new Set(filas.map((f) => f.pista).filter((n): n is number => !!n))];
  const instrumentos = filas.filter((f) => f.instrumento).map((f) => `${f.llave}=${f.instrumento?.plugin}`).join(' ');
  useEffect(() => {
    void cargarCatalogo().then((cat) => {
      let cambio = false;
      for (const c of cat) {
        if (nombres.current[c.id] !== c.nombre) {
          nombres.current[c.id] = c.nombre;
          cambio = true;
        }
      }
      if (cambio) otraVez((x) => x + 1);
    });
    const motor = vista.motor();
    const canales: [number | 'master', PistaMezcla | undefined][] = [[MASTER, cfg.mixer.master], ...usadas.map((n): [number, PistaMezcla | undefined] => [n, cfg.mixer.pistas[String(n)]])];
    for (const [llave, canal] of canales) {
      (canal?.efectos || []).forEach((r, i) => {
        if (!r) return;
        if (!pedidos.current.has(r)) {
          pedidos.current.add(r);
          void visiblesDe(r.plugin, r.estado).then((v) => {
            visibles.current.set(r, v);
            if (v) otraVez((x) => x + 1);
          });
        }
        if (paramsDe(r.plugin) || !motor) return;
        const mz = motor.mezcla();
        void mz.listo().then(() => {
          const inst = mz.instancia(llave, i);
          if (inst) void aprenderParams(r.plugin, inst);
        });
      });
    }
    for (const f of filas) {
      const plugin = f.instrumento?.plugin;
      if (!plugin || paramsDe(plugin) || !motor) continue;
      void motor.listo().then(() => {
        const inst = motor.instrumentoDe(f.llave);
        if (inst) void aprenderParams(plugin, inst);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.mixer, usadas.join(','), instrumentos]);

  const si = tr('ev_auto_si', 'encendido');
  const no = tr('ev_auto_no', 'apagado');
  const dePlugin = (info: ParamPlugin, estado: unknown, grupo: string, clave: string, pts: PuntosAuto, guardar: (pts: PuntosAuto) => void): ParamCanal => {
    const rango = info.max - info.min;
    const decimales = rango >= 1000 ? 0 : rango >= 20 ? 1 : 2;
    return {
      clave,
      nombre: info.nombre,
      grupo,
      min: info.min,
      max: info.max,
      forma: info.forma,
      base: acomodar(info, valorGuardado(estado, info.id) ?? info.defecto),
      texto: (v) => {
        if (info.forma === 'escalon') {
          const n = Math.round(v);
          if (info.opciones.length) return info.opciones[n - Math.round(info.min)] ?? String(n);
          if (info.min === 0 && info.max === 1) return n ? si : no;
          return String(n);
        }
        return `${escribir(v, info.forma === 'log' && v < 10 ? 2 : decimales)}${info.unidad ? ` ${info.unidad}` : ''}`;
      },
      pts,
      guardar,
    };
  };
  const textoPan = (v: number) => (Math.round(v) === 0 ? tr('ritmo_pan_centro', 'centro') : `${Math.abs(Math.round(v))} ${v < 0 ? '←' : '→'}`);
  const propios = (llave: string, volumen: number, pan: number, grupo = '', pre = ''): ParamCanal[] => [
    { clave: `${pre}v`, nombre: tr('ev_auto_vol', 'Volumen'), grupo, ...rangoVol(llave), forma: 'lineal', entero: true, base: volumen, texto: (v) => `${Math.round(v)} %`, pts: curvaDeCanal(cfg.auto, llave, 'v'), guardar: (pts) => guardarCaja({ auto: ponerCurva(cfg.auto, llave, 'v', pts) }) },
    { clave: `${pre}p`, nombre: tr('ev_auto_pan', 'Paneo'), grupo, ...RANGO_PAN, forma: 'lineal', entero: true, base: pan, texto: textoPan, pts: curvaDeCanal(cfg.auto, llave, 'p'), guardar: (pts) => guardarCaja({ auto: ponerCurva(cfg.auto, llave, 'p', pts) }) },
  ];
  // Los efectos de una pista del mixer (o del master), como parámetros para la lista.
  const deEfectos = (llave: number | 'master', canal: PistaMezcla | undefined): { params: ParamCanal[]; cargando: boolean } => {
    // Primero el fader y el paneo de la pista del mixer (los del master son «lo propio» de su franja).
    const params: ParamCanal[] = llave === MASTER ? [] : propios(llavePista(llave), canal?.volumen ?? 100, canal?.pan ?? 0, `Mixer — ${tr('ev_auto_canal', 'canal')} ${llave}`, 'm');
    let cargando = false;
    (canal?.efectos || []).forEach((r, i) => {
      if (!r) return;
      const sabe = paramsDe(r.plugin);
      if (!sabe) {
        cargando = true;
        return;
      }
      const verSolo = visibles.current.get(r);
      const donde = llave === MASTER ? 'master' : `${tr('ev_auto_canal', 'canal')} ${llave}`;
      const grupo = `${nombres.current[r.plugin] || r.plugin} — ${donde}${r.apagado ? ` (${no})` : ''}`;
      for (const info of sabe) {
        const pts = r.auto?.[info.id] || [];
        if (verSolo && !verSolo.includes(info.id) && !pts.length) continue;
        params.push(dePlugin(info, r.estado, grupo, `e|${llave}|${i}|${r.plugin}|${info.id}`, pts, (nuevos) => guardarCaja({ mixer: ponerCurvaEfecto(cfg.mixer, llave, i, r.plugin, info.id, nuevos) })));
      }
    });
    return { params, cargando };
  };

  const canales: CanalAuto[] = filas.map((f) => {
    const params = propios(f.llave, f.volumen, f.pan);
    let cargando = false;
    if (f.instrumento) {
      const sabe = paramsDe(f.instrumento.plugin);
      if (!sabe) cargando = true;
      const grupo = nombres.current[f.instrumento.plugin] || f.instrumento.plugin;
      for (const info of sabe || []) {
        params.push(dePlugin(info, f.instrumento.estado, grupo, `i|${info.id}`, curvaDeCanal(cfg.auto, f.llave, { i: info.id }), (pts) => guardarCaja({ auto: ponerCurva(cfg.auto, f.llave, { i: info.id }, pts) })));
      }
    }
    if (f.pista) {
      const e = deEfectos(f.pista, cfg.mixer.pistas[String(f.pista)]);
      params.push(...e.params);
      cargando = cargando || e.cargando;
    }
    return { llave: f.llave, nombre: f.nombre, params, cargando };
  });
  const eMaster = deEfectos(MASTER, cfg.mixer.master);
  canales.push({ llave: MASTER, nombre: 'Master', params: [...propios(MASTER, cfg.mixer.master.volumen, cfg.mixer.master.pan), ...eMaster.params], cargando: eMaster.cargando });

  const total = compases * ancho;
  return (
    <div className="plp_auto" style={{ position: 'relative', width: total }}>
      {canales.map((c) => {
        const param = c.params.find((p) => p.clave === ver[c.llave]) || c.params.find((p) => p.pts.length > 0) || c.params[0];
        return (
          <FranjaCanal
            key={c.llave}
            canal={c}
            param={param}
            puedeTocar={puedeTocar}
            total={total}
            ancho={ancho}
            compas={compas}
            alto={altos[c.llave] || cfg.autoVista.alto[c.llave] || ALTO}
            ponerAlto={(a) => setAltos((x) => ({ ...x, [c.llave]: a }))}
            guardarAlto={(a) => guardarAlto(c.llave, a)}
            elegir={(k) => elegir(c.llave, k)}
          />
        );
      })}
      {cabezal >= 0 && <div style={{ position: 'absolute', top: 0, bottom: 0, left: cabezal, width: 1, background: 'currentColor', opacity: 0.75, pointerEvents: 'none' }} />}
    </div>
  );
}

function FranjaCanal({
  canal,
  param,
  puedeTocar,
  total,
  ancho,
  compas,
  alto,
  ponerAlto,
  guardarAlto,
  elegir,
}: {
  canal: CanalAuto;
  param: ParamCanal;
  puedeTocar: boolean;
  total: number;
  ancho: number;
  compas: number;
  alto: number;
  ponerAlto: (a: number) => void;
  guardarAlto: (a: number) => void;
  elegir: (k: string) => void;
}) {
  const guardados = param.pts;
  // Durante un gesto, los puntos en la mano y cuál se lleva (y de qué curva: si cambia, se suelta).
  const [mano, setMano] = useState<{ clave: string; pts: PuntosAuto; i: number } | null>(null);
  const enGesto = useRef(false);
  const estirando = useRef<{ y0: number; alto0: number } | null>(null);
  useEffect(
    () => () => {
      if (enGesto.current) interaccion.fin();
    },
    [],
  );
  const llevando = mano && mano.clave === param.clave ? mano : null;
  const pts = llevando ? llevando.pts : guardados;
  const rango = { min: param.min, max: param.max };
  const log = param.forma === 'log' && param.min > 0;
  const util = Math.max(1, alto - 2 * MARGEN);
  const xDe = (paso: number) => (paso / compas) * ancho;
  const yDe = (v: number) => {
    const x = Math.min(param.max, Math.max(param.min, v));
    const f = log ? Math.log(x / param.min) / Math.log(param.max / param.min) : (x - param.min) / (param.max - param.min || 1);
    return MARGEN + (1 - f) * util;
  };
  const valorDe = (y: number) => {
    const f = 1 - Math.max(0, Math.min(1, (y - MARGEN) / util));
    const v = log ? param.min * (param.max / param.min) ** f : param.min + f * (param.max - param.min);
    return param.forma === 'escalon' || param.entero ? Math.round(v) : Math.round(v * 1000) / 1000;
  };
  const pasoDe = (x: number, libre: boolean) => {
    const p = Math.max(0, (x / ancho) * compas);
    return libre ? Math.round(p * 100) / 100 : Math.round(p);
  };
  const lugar = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const cual = (x: number, y: number) => {
    let mejor = -1;
    let dist = CERCA;
    pts.forEach((p, i) => {
      const d = Math.hypot(xDe(p[0]) - x, yDe(p[1]) - y);
      if (d <= dist) {
        dist = d;
        mejor = i;
      }
    });
    return mejor;
  };
  const sacar = (i: number) => param.guardar(guardados.filter((_, j) => j !== i));

  const bajar = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!puedeTocar) return;
    e.stopPropagation();
    const { x, y } = lugar(e);
    const i = cual(x, y);
    if (e.button === 2) {
      e.preventDefault();
      if (i >= 0) sacar(i);
      return;
    }
    if (e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* sin captura */
    }
    interaccion.inicio();
    enGesto.current = true;
    if (i >= 0) setMano({ clave: param.clave, pts: guardados.map((p) => [p[0], p[1]] as [number, number]), i });
    else setMano({ clave: param.clave, ...agregarPunto(guardados, pasoDe(x, e.shiftKey), valorDe(y), rango) });
  };
  const mover = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!llevando) return;
    const { x, y } = lugar(e);
    setMano({ clave: llevando.clave, pts: moverPunto(llevando.pts, llevando.i, pasoDe(x, e.shiftKey), valorDe(y), rango), i: llevando.i });
  };
  const soltar = () => {
    if (!enGesto.current) return;
    enGesto.current = false;
    interaccion.fin();
    if (llevando) param.guardar(llevando.pts);
    setMano(null);
  };

  // La línea: plana hasta el primer punto y desde el último. Lo que no tiene valores intermedios
  // (encendido, una lista) se dibuja en escalones. Sin puntos, la perilla (punteada).
  let linea = '';
  if (pts.length) {
    const escalones = param.forma === 'escalon';
    const tramos: string[] = [`0,${yDe(pts[0][1])}`];
    pts.forEach((p, i) => {
      if (escalones && i > 0) tramos.push(`${xDe(p[0])},${yDe(pts[i - 1][1])}`);
      tramos.push(`${xDe(p[0])},${yDe(p[1])}`);
    });
    tramos.push(`${Math.max(total, xDe(pts[pts.length - 1][0]))},${yDe(pts[pts.length - 1][1])}`);
    linea = tramos.join(' ');
  }
  const yBase = yDe(param.base);
  const sueltos = canal.params.filter((p) => p.grupo === '');
  const grupos = [...new Set(canal.params.map((p) => p.grupo).filter((g) => g !== ''))];
  const opcion = (p: ParamCanal) => (
    <option key={p.clave} value={p.clave}>{`${p.nombre}${p.pts.length ? ' •' : ''}`}</option>
  );
  return (
    <div style={{ width: total, borderTop: `1px solid ${raya}` }}>
      <div style={{ position: 'sticky', left: 0, width: 'max-content', maxWidth: 340, display: 'flex', alignItems: 'center', gap: 6, height: 18, padding: '0 4px', fontSize: 11, lineHeight: 1 }}>
        <span style={{ fontWeight: 600, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{canal.nombre}</span>
        <select
          value={param.clave}
          onChange={(e) => elegir(e.target.value)}
          onPointerDown={(e) => e.stopPropagation()}
          title={tr('plp_auto_cual', 'Qué curva se ve')}
          style={{ fontSize: 11, padding: 0, height: 16, maxWidth: 170, background: 'transparent', color: 'inherit', border: `1px solid ${raya}` }}
        >
          {sueltos.map(opcion)}
          {grupos.map((g) => (
            <optgroup key={g} label={g}>
              {canal.params.filter((p) => p.grupo === g).map(opcion)}
            </optgroup>
          ))}
          {canal.cargando && <option disabled>{tr('ev_auto_cargando', 'cargando…')}</option>}
        </select>
        {llevando && <span style={{ opacity: 0.8 }}>{param.texto(llevando.pts[llevando.i][1])}</span>}
        {!llevando && puedeTocar && guardados.length > 0 && (
          <button
            type="button"
            title={tr('plp_auto_borrar', 'Borrar esta curva (vuelve a mandar la perilla)')}
            onClick={() => param.guardar([])}
            onPointerDown={(e) => e.stopPropagation()}
            style={{ border: 0, background: 'transparent', color: 'inherit', padding: 0, cursor: 'pointer', fontSize: 11, opacity: 0.7 }}
          >
            <i className="bi bi-x-lg"></i>
          </button>
        )}
      </div>
      <svg
        width={total}
        height={alto}
        style={{
          display: 'block',
          touchAction: 'none',
          cursor: puedeTocar ? 'crosshair' : 'default',
          backgroundImage: `linear-gradient(to right, ${raya} 1px, transparent 1px)`,
          backgroundSize: `${ancho}px 100%`,
        }}
        onPointerDown={bajar}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onDoubleClick={(e) => {
          if (!puedeTocar) return;
          const { x, y } = lugar(e);
          const i = cual(x, y);
          if (i >= 0) sacar(i);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {pts.length === 0 ? (
          <line x1={0} x2={total} y1={yBase} y2={yBase} stroke="currentColor" strokeWidth={1} strokeDasharray="4 4" opacity={0.5} />
        ) : (
          <>
            <polyline points={linea} fill="none" stroke="currentColor" strokeWidth={1.5} />
            {pts.map((p, i) => (
              <circle key={i} cx={xDe(p[0])} cy={yDe(p[1])} r={llevando && llevando.i === i ? 4.5 : 3.5} fill="currentColor">
                <title>{param.texto(p[1])}</title>
              </circle>
            ))}
          </>
        )}
      </svg>
      <div
        title={tr('plp_auto_alto', 'Arrastrar para agrandar o achicar')}
        style={{ height: 5, cursor: 'ns-resize', touchAction: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* sin captura */
          }
          estirando.current = { y0: e.clientY, alto0: alto };
        }}
        onPointerMove={(e) => {
          const g = estirando.current;
          if (g) ponerAlto(Math.min(ALTO_MAX, Math.max(ALTO_MIN, g.alto0 + (e.clientY - g.y0))));
        }}
        onPointerUp={() => {
          if (estirando.current) guardarAlto(alto);
          estirando.current = null;
        }}
        onPointerCancel={() => {
          estirando.current = null;
        }}
      />
    </div>
  );
}
