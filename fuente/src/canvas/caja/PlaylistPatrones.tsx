import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { tr } from '../../traducir';
import { interaccion } from '../comun/interaccion';
import type { BloquePlaylist, ConfigRitmo, Nota } from './ritmoAudio';
import { AutoPlaylist, type VistaAuto } from './AutoPlaylist';

// LA PLAYLIST DE PATRONES, COMO LA DE FL STUDIO (2026-09-24, JP). Una grilla de pistas por
// compases; cada bloque es un patrón de la caja, que suena desde su compás y por su largo
// (dando la vuelta si es más largo que el patrón). El «pincel» es el patrón elegido arriba.
//
// LAS HERRAMIENTAS, COMO LAS DEL PIANO ROLL (JP, 2026-09-25):
//   - LÁPIZ: clic en lo vacío pone un bloque; arrastrar un bloque lo mueve (con los demás
//     elegidos, si es uno de ellos); desde su borde derecho lo estira; clic derecho lo borra.
//   - GOMA: borra lo que toca.
//   - ELEGIR: clic elige un bloque (Shift/Ctrl suma o quita), arrastrar en lo vacío elige
//     con un rectángulo (también Ctrl + arrastrar con el lápiz).
//   - Doble clic sobre un bloque: elige su patrón (para editarlo arriba).
// El teclado (con la playlist enfocada) y el menú Editar: Ctrl+C / X / V (lo pegado va justo
// después de lo copiado, así pegar seguido encadena repeticiones), Ctrl+D duplica, Supr
// borra, Ctrl+A elige todo, Esc suelta, ← → corren un compás, ↑ ↓ cambian de pista.
// Se guarda al soltar, en la config de la caja (`playlist`, en pasos).
//
// LA VISTA ARRANGE, COMO LA DE LOGIC (PizarritOS 8, 2026-09-25, JP). Con `arrange` (la
// perilla `--pz-ritmo-arrange`) los mismos bloques se ven de otra forma: una fila por
// instrumento de la caja, y cada bloque se corta en una REGIÓN por instrumento que suena en
// ese patrón (lo de esa fila en ese patrón es su piano roll; los pasos, notas en C5). Las
// regiones de un bloque son el mismo bloque: se eligen, mueven, estiran y borran juntas
// (JP: «1 sí»), y cambiar las notas de una cambia las de todas las veces que el patrón
// aparece (JP: «2 sí», como los alias de Logic). Doble clic en una región abre su piano
// roll. No se cambia de pista (la pista de FL se conserva; uno nuevo va en la primera pista
// libre en esos compases). Lo guardado es lo mismo: otro tema lo ve como FL.

export interface VistaArrange {
  pistas: { llave: string; nombre: string }[];
  region: (fila: number, pid: number) => { notas: Nota[]; largo: number } | null;
  abrir: (fila: number, pid: number) => void;
  // EL INSPECTOR (JP, 2026-09-25: «dale sí»): la columna de la izquierda de Logic, con lo de
  // la región elegida y lo de la pista elegida. Lo dibuja la caja; acá solo se dice cuál.
  elegida?: number;
  elegir?: (fila: number) => void;
  inspector?: (fila: number, bloque: BloquePlaylist | null) => ReactNode;
}

type Gesto =
  | { tipo: 'mover' | 'estirar'; i: number; x0: number; y0: number; base: BloquePlaylist[]; cuales: number[] }
  | { tipo: 'rect'; x0: number; y0: number; suma: Set<number> }
  | { tipo: 'goma' };

type Herramienta = 'lapiz' | 'goma' | 'elegir';

// Lo copiado, entre playlists de la página; y dónde cae el próximo pegado.
let portapapeles: BloquePlaylist[] = [];
let proximoPegado = -1;

export type AccionPlaylist = 'copiar' | 'cortar' | 'pegar' | 'duplicar' | 'borrar' | 'todo' | 'soltar' | 'izquierda' | 'derecha' | 'arriba' | 'abajo';
export interface AccionesPlaylist {
  hacer: (a: AccionPlaylist) => void;
  hayElegidos: () => boolean;
  hayCopiado: () => boolean;
}

function colorDe(id: number): string {
  return `hsl(${(id * 67) % 360} 55% 55%)`;
}

export function PlaylistPatrones({
  cfg,
  puedeTocar,
  guardarCaja,
  largoDePatron,
  pasoCancion,
  acciones,
  arrange,
  auto,
}: {
  cfg: ConfigRitmo;
  puedeTocar: boolean;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  largoDePatron: (id: number) => number; // en pasos
  pasoCancion: number; // dónde va la canción (-1 = no suena en SONG)
  acciones?: MutableRefObject<AccionesPlaylist | null>; // para el menú Editar de la caja
  arrange?: VistaArrange;
  auto?: VistaAuto; // las curvas de la canción, debajo de la grilla (AutoPlaylist.tsx)
}) {
  const ANCHO = arrange ? 32 : 28; // píxeles por compás
  const ALTO = arrange ? 36 : 22; // píxeles por fila
  const nFilas = arrange ? arrange.pistas.length : cfg.pistasPlaylist;
  const compas = Math.max(1, cfg.subdivision * 4);
  const [bloques, setBloques] = useState<BloquePlaylist[] | null>(null); // durante un gesto
  const lista = bloques ?? cfg.playlist;
  const [elegidos, setElegidos] = useState<Set<number>>(new Set());
  const [herramienta, setHerramienta] = useState<Herramienta>('lapiz');
  // Las curvas se abren y se pliegan; parten a la vista si la caja ya tiene alguna.
  // Abierta o plegada va con la caja (`autoVista.abierta`); quien no puede tocarla, solo para sí.
  const [verAutoMio, setVerAutoMio] = useState<boolean | null>(null);
  const verAuto = verAutoMio ?? cfg.autoVista.abierta ?? !!auto?.hay;
  const alternarAuto = () => {
    setVerAutoMio(!verAuto);
    if (puedeTocar) guardarCaja({ autoVista: { ...cfg.autoVista, abierta: !verAuto } });
  };
  const [rect, setRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const gesto = useRef<Gesto | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const fin = Math.max(0, ...lista.map((b) => b.inicio + b.largo));
  const compases = Math.max(16, Math.ceil(fin / compas) + 4);
  // Si la playlist se va en medio de un gesto (se entró o se salió de la caja), el bloqueo
  // del refresco del tablero se suelta igual.
  useEffect(
    () => () => {
      if (gesto.current) {
        gesto.current = null;
        interaccion.fin();
      }
    },
    [],
  );
  // Lo elegido que ya no existe (otro cambió la playlist) se suelta.
  useEffect(() => {
    setElegidos((s) => {
      const n = new Set([...s].filter((i) => i < cfg.playlist.length));
      return n.size === s.size ? s : n;
    });
  }, [cfg.playlist]);

  const nombre = (id: number) => cfg.patrones.find((p) => p.id === id)?.nombre || String(id);
  const enGrilla = (e: { clientX: number; clientY: number; currentTarget: HTMLElement }) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left + e.currentTarget.scrollLeft, y: e.clientY - r.top };
  };
  const guardar = (l: BloquePlaylist[]) => guardarCaja({ playlist: l });
  // El bloque bajo el puntero. En Arrange, el de más arriba que tenga región en esa fila.
  const cualEn = (l: BloquePlaylist[], x: number, y: number) => {
    const fila = Math.floor(y / ALTO);
    const paso = (x / ANCHO) * compas;
    if (arrange) {
      for (let i = l.length - 1; i >= 0; i -= 1) {
        const b = l[i];
        if (paso >= b.inicio && paso < b.inicio + b.largo && arrange.region(fila, b.p)) return i;
      }
      return -1;
    }
    return l.findIndex((b) => b.pista === fila && paso >= b.inicio && paso < b.inicio + b.largo);
  };
  const cual = (x: number, y: number) => cualEn(lista, x, y);
  const enRect = (r: { x0: number; y0: number; x1: number; y1: number }) => {
    const [xa, xb] = [Math.min(r.x0, r.x1), Math.max(r.x0, r.x1)];
    const [ya, yb] = [Math.min(r.y0, r.y1), Math.max(r.y0, r.y1)];
    const out = new Set<number>();
    lista.forEach((b, i) => {
      const bx0 = (b.inicio / compas) * ANCHO;
      const bx1 = ((b.inicio + b.largo) / compas) * ANCHO;
      if (!(bx1 > xa && bx0 < xb)) return;
      if (arrange) {
        for (let f = Math.max(0, Math.floor(ya / ALTO)); f <= Math.min(nFilas - 1, Math.floor(yb / ALTO)); f += 1) {
          if (arrange.region(f, b.p)) {
            out.add(i);
            return;
          }
        }
        return;
      }
      const by0 = b.pista * ALTO;
      const by1 = by0 + ALTO;
      if (by1 > ya && by0 < yb) out.add(i);
    });
    return out;
  };

  // ---- lo que se hace con lo elegido (teclado y menú) ----
  const hacer = (a: AccionPlaylist) => {
    if (!puedeTocar) return;
    const l = cfg.playlist;
    const sel = [...elegidos].filter((i) => i < l.length).sort((p, q) => p - q);
    const deSel = sel.map((i) => l[i]);
    const finDe = (bs: BloquePlaylist[]) => Math.ceil(Math.max(...bs.map((b) => b.inicio + b.largo)) / compas) * compas;
    const iniDe = (bs: BloquePlaylist[]) => Math.floor(Math.min(...bs.map((b) => b.inicio)) / compas) * compas;
    const agregar = (nuevos: BloquePlaylist[]) => {
      const r = [...l, ...nuevos];
      guardar(r);
      setElegidos(new Set(nuevos.map((_, k) => l.length + k)));
    };
    if (a === 'todo') return setElegidos(new Set(l.map((_, i) => i)));
    if (a === 'soltar') return setElegidos(new Set());
    if (a === 'pegar') {
      if (portapapeles.length === 0) return;
      const desde = proximoPegado >= 0 ? proximoPegado : finDe(portapapeles);
      const base = iniDe(portapapeles);
      const nuevos = portapapeles.map((b) => ({ ...b, inicio: desde + (b.inicio - base) }));
      proximoPegado = desde + (finDe(portapapeles) - base);
      return agregar(nuevos.filter((b) => b.pista < cfg.pistasPlaylist));
    }
    if (sel.length === 0) return;
    if (a === 'copiar' || a === 'cortar') {
      portapapeles = deSel.map((b) => ({ ...b }));
      proximoPegado = finDe(deSel); // pegar seguido: justo después, y encadenando
      if (a === 'cortar') {
        guardar(l.filter((_, i) => !elegidos.has(i)));
        setElegidos(new Set());
      }
      return;
    }
    if (a === 'borrar') {
      guardar(l.filter((_, i) => !elegidos.has(i)));
      return setElegidos(new Set());
    }
    if (a === 'duplicar') {
      const d = finDe(deSel) - iniDe(deSel);
      return agregar(deSel.map((b) => ({ ...b, inicio: b.inicio + d })));
    }
    // Correr un compás o cambiar de pista (sin salirse de la grilla).
    const dx = a === 'izquierda' ? -compas : a === 'derecha' ? compas : 0;
    const dp = arrange ? 0 : a === 'arriba' ? -1 : a === 'abajo' ? 1 : 0;
    if (dx === 0 && dp === 0) return;
    if (deSel.some((b) => b.inicio + dx < 0 || b.pista + dp < 0 || b.pista + dp >= cfg.pistasPlaylist)) return;
    guardar(l.map((b, i) => (elegidos.has(i) ? { ...b, inicio: b.inicio + dx, pista: b.pista + dp } : b)));
  };
  const hacerRef = useRef(hacer);
  hacerRef.current = hacer;
  if (acciones) {
    acciones.current = {
      hacer: (a) => hacerRef.current(a),
      hayElegidos: () => elegidos.size > 0,
      hayCopiado: () => portapapeles.length > 0,
    };
  }
  useEffect(
    () => () => {
      if (acciones) acciones.current = null;
    },
    [acciones],
  );

  // El teclado, con la playlist enfocada. Escucha nativa: la tarjeta corta las teclas antes
  // de que lleguen a React, y así tampoco las toma el channel rack.
  useEffect(() => {
    const el = raiz.current;
    if (!el || !puedeTocar) return;
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      let a: AccionPlaylist | null = null;
      if (ctrl && k === 'c') a = 'copiar';
      else if (ctrl && k === 'x') a = 'cortar';
      else if (ctrl && k === 'v') a = 'pegar';
      else if (ctrl && k === 'd') a = 'duplicar';
      else if (ctrl && k === 'a') a = 'todo';
      else if (e.key === 'Delete' || e.key === 'Backspace') a = 'borrar';
      else if (e.key === 'Escape') a = 'soltar';
      else if (!ctrl && e.key === 'ArrowLeft') a = 'izquierda';
      else if (!ctrl && e.key === 'ArrowRight') a = 'derecha';
      else if (!ctrl && e.key === 'ArrowUp') a = 'arriba';
      else if (!ctrl && e.key === 'ArrowDown') a = 'abajo';
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      hacerRef.current(a);
    };
    el.addEventListener('keydown', tecla);
    return () => el.removeEventListener('keydown', tecla);
  }, [puedeTocar]);

  // ---- el mouse ----
  const bajar = (e: ReactPointerEvent<HTMLDivElement>) => {
    raiz.current?.focus({ preventScroll: true });
    if (!puedeTocar) return;
    const { x, y } = enGrilla(e);
    const pista = Math.floor(y / ALTO);
    if (pista < 0 || pista >= nFilas) return;
    if (arrange && pista !== arrange.elegida) arrange.elegir?.(pista);
    const paso = (x / ANCHO) * compas;
    const i = cual(x, y);
    const capturar = () => {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* sin captura */
      }
    };
    if (e.button === 2) {
      e.preventDefault();
      if (i >= 0) {
        guardar(lista.filter((_, j) => j !== i));
        setElegidos(new Set());
      }
      return;
    }
    if (e.button !== 0) return;
    const sumar = e.shiftKey || e.ctrlKey || e.metaKey;
    // GOMA: borra lo que toca, y sigue borrando mientras se arrastra.
    if (herramienta === 'goma') {
      capturar();
      interaccion.inicio();
      gesto.current = { tipo: 'goma' };
      setBloques(i >= 0 ? lista.filter((_, j) => j !== i) : [...lista]);
      setElegidos(new Set());
      return;
    }
    // RECTÁNGULO: con elegir en lo vacío, o Ctrl + arrastrar con el lápiz.
    if (i < 0 && (herramienta === 'elegir' || e.ctrlKey || e.metaKey)) {
      capturar();
      interaccion.inicio();
      gesto.current = { tipo: 'rect', x0: x, y0: y, suma: sumar ? new Set(elegidos) : new Set() };
      setRect({ x0: x, y0: y, x1: x, y1: y });
      if (!sumar) setElegidos(new Set());
      return;
    }
    if (i < 0) {
      // Uno nuevo, del patrón elegido, en el compás del clic.
      const largo = Math.max(compas, Math.ceil(largoDePatron(cfg.patron) / compas) * compas);
      const inicio = Math.floor(paso / compas) * compas;
      if (arrange) {
        // En Arrange no hay pistas a la vista: la primera de FL libre en esos compases.
        let p = 0;
        while (p < cfg.pistasPlaylist && lista.some((b) => b.pista === p && b.inicio < inicio + largo && inicio < b.inicio + b.largo)) p += 1;
        const nueva = [...lista, { p: cfg.patron, pista: p, inicio, largo }];
        guardarCaja(p < cfg.pistasPlaylist ? { playlist: nueva } : { playlist: nueva, pistasPlaylist: p + 1 });
        setElegidos(new Set());
        return;
      }
      guardar([...lista, { p: cfg.patron, pista, inicio, largo }]);
      setElegidos(new Set());
      return;
    }
    // Sobre un bloque: elegirlo (Shift/Ctrl suma o quita) y, si se arrastra, moverlo o estirarlo
    // con los demás elegidos.
    let sel = elegidos;
    if (sumar) {
      sel = new Set(elegidos);
      if (sel.has(i)) sel.delete(i);
      else sel.add(i);
      setElegidos(sel);
      if (!sel.has(i)) return;
    } else if (!elegidos.has(i)) {
      sel = new Set([i]);
      setElegidos(sel);
    }
    const b = lista[i];
    const borde = ((b.inicio + b.largo) / compas) * ANCHO - x <= 6;
    capturar();
    interaccion.inicio();
    const cuales = [...sel];
    gesto.current = { tipo: borde ? 'estirar' : 'mover', i, x0: e.clientX, y0: e.clientY, base: [...lista], cuales };
    setBloques([...lista]);
  };
  const mover = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    if (!g) return;
    if (g.tipo === 'rect') {
      const { x, y } = enGrilla(e);
      const r = { x0: g.x0, y0: g.y0, x1: x, y1: y };
      setRect(r);
      setElegidos(new Set([...g.suma, ...enRect(r)]));
      return;
    }
    if (g.tipo === 'goma') {
      const { x, y } = enGrilla(e);
      if (!bloques) return;
      const i = cualEn(bloques, x, y);
      if (i >= 0) setBloques(bloques.filter((_, j) => j !== i));
      return;
    }
    const dc = Math.round((e.clientX - g.x0) / ANCHO) * compas;
    const nueva = [...g.base];
    if (g.tipo === 'mover') {
      let dp = arrange ? 0 : Math.round((e.clientY - g.y0) / ALTO);
      // Todos juntos, sin salirse de la grilla.
      const minInicio = Math.min(...g.cuales.map((k) => g.base[k].inicio));
      const minPista = Math.min(...g.cuales.map((k) => g.base[k].pista));
      const maxPista = Math.max(...g.cuales.map((k) => g.base[k].pista));
      const dx = Math.max(-minInicio, dc);
      dp = Math.max(-minPista, Math.min(cfg.pistasPlaylist - 1 - maxPista, dp));
      for (const k of g.cuales) nueva[k] = { ...g.base[k], inicio: g.base[k].inicio + dx, pista: g.base[k].pista + dp };
    } else {
      for (const k of g.cuales) nueva[k] = { ...g.base[k], largo: Math.max(compas, g.base[k].largo + dc) };
    }
    setBloques(nueva);
  };
  const soltar = () => {
    const g = gesto.current;
    if (!g) return;
    gesto.current = null;
    interaccion.fin();
    if (g.tipo === 'rect') {
      setRect(null);
      return;
    }
    if (bloques) guardar(bloques);
    setBloques(null);
  };
  const dobleClic = (e: React.MouseEvent<HTMLDivElement>) => {
    const { x, y } = enGrilla(e);
    const i = cual(x, y);
    if (i >= 0 && arrange) arrange.abrir(Math.floor(y / ALTO), lista[i].p);
    else if (i >= 0 && lista[i].p !== cfg.patron) guardarCaja({ patron: lista[i].p });
  };

  const cabezal = pasoCancion >= 0 ? (pasoCancion / compas) * ANCHO : -1;
  const botonHerr = (h: Herramienta, icono: string, titulo: string) => (
    <button type="button" className={`cr_patron_boton${herramienta === h ? ' cr_on' : ''}`} title={titulo} onClick={() => setHerramienta(h)}>
      <i className={`bi ${icono}`}></i>
    </button>
  );
  // Un bloque en FL; en Arrange, sus regiones (una por fila que suena en ese patrón).
  const dibujarBloque = (b: BloquePlaylist, i: number) => {
    const clase = `${b.p === cfg.patron ? ' plp_bloque_elegido' : ''}${elegidos.has(i) ? ' plp_bloque_sel' : ''}`;
    const left = (b.inicio / compas) * ANCHO;
    const width = (b.largo / compas) * ANCHO - 1;
    if (!arrange) {
      return (
        <div key={i} className={`plp_bloque${clase}`} style={{ left, width, top: b.pista * ALTO + 1, height: ALTO - 2, background: colorDe(b.p) }} title={nombre(b.p)}>
          {nombre(b.p)}
        </div>
      );
    }
    return arrange.pistas.map((_, f) => {
      const r = arrange.region(f, b.p);
      if (!r) return null;
      return (
        <div
          key={`${i}-${f}`}
          className={`plp_bloque plp_region${clase}`}
          style={{ left, width, top: f * ALTO + 1, height: ALTO - 2, ['--plp_color' as string]: colorDe(b.p) }}
          title={`${nombre(b.p)} · ${arrange.pistas[f].nombre}`}
        >
          <span className="plp_region_nombre">{nombre(b.p)}</span>
          <NotasRegion notas={r.notas} largo={r.largo} total={b.largo} />
        </div>
      );
    });
  };
  const cuerpo = (
    <div className="plp_cuerpo">
      <div className="plp_regla" style={{ width: compases * ANCHO }}>
        {Array.from({ length: compases }, (_, k) => (
          <span key={k} style={{ left: k * ANCHO, width: ANCHO }}>
            {k + 1}
          </span>
        ))}
      </div>
      <div
        className={`plp_grilla plp_herr_${herramienta}`}
        style={{ width: compases * ANCHO, height: nFilas * ALTO, ['--plp_ancho' as string]: `${ANCHO}px`, ['--plp_alto' as string]: `${ALTO}px` }}
        onPointerDown={bajar}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onDoubleClick={dobleClic}
        onContextMenu={(e) => e.preventDefault()}
      >
        {lista.map(dibujarBloque)}
        {rect && (
          <div
            className="plp_rect"
            style={{
              left: Math.min(rect.x0, rect.x1),
              top: Math.min(rect.y0, rect.y1),
              width: Math.abs(rect.x1 - rect.x0),
              height: Math.abs(rect.y1 - rect.y0),
            }}
          />
        )}
        {cabezal >= 0 && <div className="plp_cabezal" style={{ left: cabezal }} />}
      </div>
      {auto && verAuto && <AutoPlaylist vista={auto} puedeTocar={puedeTocar} ancho={ANCHO} compas={compas} compases={compases} cabezal={cabezal} />}
    </div>
  );
  return (
    <div className={`plp_playlist${arrange ? ' plp_arrange' : ''}`} ref={raiz} tabIndex={-1}>
      <div className="plp_barra">
        <span className="plp_titulo">{arrange ? tr('plp_arrange', 'Arrange') : tr('ritmo_playlist', 'Playlist')}</span>
        {puedeTocar && (
          <span className="plp_herramientas">
            {botonHerr('lapiz', 'bi-pencil-fill', tr('plp_lapiz', 'Lápiz: poner, mover y estirar'))}
            {botonHerr('goma', 'bi-eraser-fill', tr('plp_goma', 'Goma: borrar lo que toca'))}
            {botonHerr('elegir', 'bi-cursor-fill', tr('plp_elegir', 'Elegir (también Ctrl + arrastrar)'))}
          </span>
        )}
        <span className="plp_ayuda">
          {arrange
            ? tr('plp_arrange_ayuda', 'Ctrl+C / X / V · Ctrl+D duplicar · Supr borrar · ← → mover · doble clic: su piano roll')
            : tr('ritmo_playlist_ayuda2', 'Ctrl+C / X / V · Ctrl+D duplicar · Supr borrar · ← → ↑ ↓ mover · doble clic: su patrón')}
        </span>
        {auto && (
          <button
            type="button"
            className={`cr_patron_boton${verAuto ? ' cr_on' : ''}`}
            title={tr('plp_auto2', 'Automatización: las curvas de cada fila y del master a lo largo de la canción (suenan en SONG)')}
            onClick={alternarAuto}
          >
            <i className="bi bi-bezier2"></i>
          </button>
        )}
        {puedeTocar && !arrange && (
          <button type="button" className="cr_patron_boton" title={tr('ritmo_playlist_pista', 'Agregar una pista')} onClick={() => guardarCaja({ pistasPlaylist: cfg.pistasPlaylist + 1 })}>
            <i className="bi bi-plus-lg"></i>
          </button>
        )}
      </div>
      {arrange ? (
        <div className="plp_arrange_marco">
        {arrange.inspector && (
          <div className="plp_inspector">
            {arrange.inspector(arrange.elegida ?? -1, (() => {
              const k = [...elegidos].filter((i) => i < lista.length).sort((p, q) => p - q)[0];
              return k === undefined ? null : lista[k];
            })())}
          </div>
        )}
        <div className="plp_arrange_cuerpo">
          <div className="plp_pistas">
            <div className="plp_pistas_esquina" />
            {arrange.pistas.map((p, f) => (
              <div
                key={p.llave}
                className={`plp_pista${f === arrange.elegida ? ' plp_pista_elegida' : ''}`}
                style={{ height: ALTO }}
                onClick={() => arrange.elegir?.(f)}
              >
                <span className="plp_pista_num">{f + 1}</span>
                <span className="plp_pista_nombre">{p.nombre}</span>
              </div>
            ))}
          </div>
          {cuerpo}
        </div>
        </div>
      ) : (
        cuerpo
      )}
    </div>
  );
}

// Las notas de una región en miniatura, como las de Logic: repetidas si el bloque dura más
// que el patrón (las vueltas, más tenues).
function NotasRegion({ notas, largo, total }: { notas: Nota[]; largo: number; total: number }) {
  if (notas.length === 0 || largo <= 0) return <span className="plp_region_notas" />;
  const lo = Math.min(...notas.map((x) => x.n));
  const hi = Math.max(...notas.map((x) => x.n));
  const rango = hi - lo + 1;
  // Una sola altura (los pasos son todos C5): una rayita al medio, no la región entera.
  const alto = rango === 1 ? 0.3 : Math.max(1 / rango, 0.14);
  const vueltas = Math.max(1, Math.ceil(total / largo));
  return (
    <svg className="plp_region_notas" viewBox={`0 0 ${total} 1`} preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: vueltas }, (_, k) =>
        notas.map((x, j) => {
          const i = x.i + k * largo;
          if (i >= total) return null;
          const y = hi === lo ? 0.5 - alto / 2 : ((hi - x.n) / rango) * (1 - alto) * (rango / Math.max(1, rango - 1));
          return <rect key={`${k}-${j}`} x={i} y={Math.min(1 - alto, y)} width={Math.max(0.5, Math.min(x.l, total - i) - 0.15)} height={alto} opacity={k === 0 ? 1 : 0.55} />;
        }),
      )}
    </svg>
  );
}
