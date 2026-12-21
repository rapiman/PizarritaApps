import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from '../../traducir';
import type { IdeaData } from '../idea/types';
import { TECLAS_PC } from './PianoRoll';
import type { BloquePlaylist, ConfigRitmo, FilaRitmo, MotorRitmo, Nota } from './ritmoAudio';
import { filaMotor, notasDePasos } from './cajaDatos';

// PIZARRITRACKER (2026-09-26, JP: «pasemos al tracker del System… que lo reemplace… lo más
// trackers que se pueda… hermoso… en MS-DOS sí»): la caja de ritmos vista como un tracker de
// los de antes (SoundTrecker en el Mac, ProTracker en el Amiga, FastTracker en el PC). Lo pide
// el tema con `--pz-ritmo-vista: tracker`. Los datos son los mismos de la caja: cada fila es un
// canal (una columna), cada paso una línea, y el tiempo corre hacia abajo.
//
//   LÍNEA │ C-5 01 40 C20 │ --- 02 .. ... │
//          nota, instrumento (la fila), volumen (00–40, hexadecimal) y efecto (letra y dos
//          cifras hexadecimales; suenan 0xy arpegio, Cxx volumen, ECx cortar, EDx retrasar)
//
// Una fila de pasos se ve con sus golpes en C-5 (el acento, a volumen 40) y sigue siendo de
// pasos mientras lo escrito lo sea; si no, pasa a notas (el piano roll de siempre). A la
// izquierda, la lista de orden: los patrones de la canción en fila (la playlist).
//
// El teclado es el de los trackers: Z S X D C V G B H N J M es una octava y Q 2 W 3 E R 5 T 6 Y
// 7 U la de arriba; 1 corta la nota (===); Supr borra; en volumen y efecto, las cifras 0–F;
// flechas, Tab, Re Pág / Av Pág, Inicio / Fin; F1–F8 eligen la octava; + y − el salto de edición.

const NOMBRES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).toUpperCase().padStart(2, '0');
const nombreNota = (n: number) => `${NOMBRES[n % 12]}${Math.floor(n / 12)}`;
const volDe = (v: number) => Math.round((v / 127) * 64);
const vDeVol = (vol: number) => Math.max(1, Math.min(127, Math.round((Math.min(64, vol) / 64) * 127)));
const EPS = 1e-6;

// Las subcolumnas de un canal: nota, volumen (2 cifras), efecto (letra + 2 cifras).
type Sub = 0 | 1 | 2 | 3 | 4 | 5;
interface Cursor {
  r: number;
  c: number;
  s: Sub;
}

interface Columna {
  h: IdeaData;
  f: FilaRitmo;
  notas: Nota[];
  esInstrumento: boolean;
}

export function Tracker({
  filas,
  cfg,
  puedeTocar,
  motor,
  sonando,
  ahora,
  crudo = -1,
  guardarCaja,
  guardarColumna,
  nombreDe,
}: {
  filas: IdeaData[];
  cfg: ConfigRitmo;
  puedeTocar: boolean;
  motor: MotorRitmo;
  sonando: boolean;
  ahora: number;
  // El contador sin vuelta del motor: una columna más corta suena en `crudo % largo`.
  crudo?: number;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  guardarColumna: (h: IdeaData, notas: Nota[]) => void;
  nombreDe: (h: IdeaData) => string;
}) {
  const columnas: Columna[] = useMemo(
    () =>
      filas.map((h) => {
        const f = filaMotor(h, cfg);
        return { h, f, notas: (f.notas ?? notasDePasos(f)).slice().sort((a, b) => a.i - b.i), esInstrumento: (h.tipo || '') === 'instrumento' };
      }),
    [filas, cfg],
  );
  const lineas = Math.max(cfg.pasos, ...columnas.map((c) => (c.f.notas ? c.f.largo : 0)));

  const [cur, setCur] = useState<Cursor>({ r: 0, c: 0, s: 0 });
  const [octava, setOctava] = useState(4);
  const [salto, setSalto] = useState(1);
  const [edicion, setEdicion] = useState(true); // el «EDIT» de los trackers: sin él, las teclas solo suenan
  const raiz = useRef<HTMLDivElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const cabeza = useRef<HTMLDivElement>(null);
  const cursor = { ...cur, c: Math.min(cur.c, Math.max(0, columnas.length - 1)), r: Math.min(cur.r, lineas - 1) };

  // ---- dónde suena: en PAT, el paso; en SONG, la posición de la lista y su línea ----
  const orden = useMemo(() => cfg.playlist.slice().sort((a, b) => a.inicio - b.inicio || a.pista - b.pista), [cfg.playlist]);
  const [enCancion, setEnCancion] = useState<{ pos: number; linea: number } | null>(null);
  useEffect(() => {
    if (!sonando || cfg.modo !== 'song') {
      setEnCancion(null);
      return undefined;
    }
    let id = 0;
    const mirar = () => {
      const p = motor.pasoAhora();
      const c = p >= 0 ? motor.pasoCancion(p) : -1;
      if (c >= 0) {
        const pos = orden.findIndex((b) => c >= b.inicio && c < b.inicio + b.largo);
        setEnCancion((x) => {
          const linea = pos >= 0 ? Math.floor(c - orden[pos].inicio) : -1;
          return x && x.pos === pos && x.linea === linea ? x : { pos, linea };
        });
      }
      id = requestAnimationFrame(mirar);
    };
    id = requestAnimationFrame(mirar);
    return () => cancelAnimationFrame(id);
  }, [sonando, cfg.modo, orden, motor]);
  const lineaSonando =
    cfg.modo === 'song' ? (enCancion && enCancion.pos >= 0 && orden[enCancion.pos]?.p === cfg.patron ? enCancion.linea : -1) : sonando ? ahora : -1;

  // Seguir lo que suena (como el «follow» de los trackers), o el cursor.
  const lineaVista = lineaSonando >= 0 ? lineaSonando : cursor.r;
  useEffect(() => {
    const cont = cuerpo.current;
    const tr0 = cont?.querySelector<HTMLElement>(`[data-linea="${lineaVista}"]`);
    if (!cont || !tr0) return;
    const arriba = tr0.offsetTop - cont.clientHeight / 2 + tr0.offsetHeight / 2;
    if (lineaSonando >= 0) cont.scrollTop = Math.max(0, arriba);
    else if (tr0.offsetTop < cont.scrollTop || tr0.offsetTop + tr0.offsetHeight > cont.scrollTop + cont.clientHeight) cont.scrollTop = Math.max(0, arriba);
  }, [lineaVista, lineaSonando]);
  // Con muchos canales el patrón se corre de lado: el canal del cursor queda a la vista, y los
  // nombres de arriba se corren con las celdas (2026-09-28).
  useEffect(() => {
    const cont = cuerpo.current;
    const fila = cont?.querySelector<HTMLElement>(`[data-linea="${cursor.r}"]`);
    const cel = fila?.children[cursor.c + 1] as HTMLElement | undefined;
    const num = fila?.firstElementChild as HTMLElement | null | undefined;
    if (!cont || !cel) return;
    const izq = cel.offsetLeft - (num?.offsetWidth || 0);
    if (izq < cont.scrollLeft) cont.scrollLeft = Math.max(0, izq);
    else if (cel.offsetLeft + cel.offsetWidth > cont.scrollLeft + cont.clientWidth) cont.scrollLeft = cel.offsetLeft + cel.offsetWidth - cont.clientWidth;
  }, [cursor.c, cursor.r]);

  // ---- lo que muestra una celda ----
  const celda = (col: Columna, r: number) => {
    const aca = col.notas.filter((x) => Math.floor(x.i + EPS) === r);
    const n0 = aca[0];
    let nota = '---';
    let corte = false;
    if (n0) nota = nombreNota(n0.n) + (aca.length > 1 ? '+' : '');
    else if (col.esInstrumento) {
      // «===»: una nota que termina justo acá (y no porque empiece otra).
      corte = col.notas.some((x) => Math.abs(x.i + x.l - r) < EPS && x.l > 0 && x.i < r);
      if (corte) nota = '===';
    }
    return {
      nota,
      corte,
      fina: !!n0 && Math.abs(n0.i - Math.round(n0.i)) > EPS,
      inst: n0 ? hex2(filas.indexOf(col.h) + 1) : '..',
      vol: n0 ? hex2(volDe(n0.v)) : '..',
      ef: n0?.e || '...',
    };
  };

  // ---- editar ----
  const guardar = (col: Columna, notas: Nota[]) => {
    if (!puedeTocar) return;
    guardarColumna(
      col.h,
      notas.slice().sort((a, b) => a.i - b.i),
    );
  };
  const hasta = (col: Columna, r: number) => {
    // Hasta dónde dura una nota de instrumento puesta en r: hasta la próxima o el final.
    const prox = col.notas.filter((x) => x.i > r + EPS).map((x) => x.i);
    return (prox.length ? Math.min(...prox) : lineas) - r;
  };
  const ponerNota = (col: Columna, r: number, n: number) => {
    const antes = col.notas.find((x) => Math.floor(x.i + EPS) === r);
    const resto = col.notas
      .filter((x) => Math.floor(x.i + EPS) !== r)
      // En un canal de instrumento, la anterior que seguía sonando se corta acá (un canal toca
      // una nota a la vez, como en los trackers).
      .map((x) => (col.esInstrumento && x.i < r && x.i + x.l > r ? { ...x, l: r - x.i } : x));
    const nueva: Nota = { n, i: r, l: col.esInstrumento ? hasta(col, r) : 1, v: antes?.v ?? 100, ...(antes?.e ? { e: antes.e } : {}) };
    guardar(col, [...resto, nueva]);
    motor.tocarNota(col.f, n, nueva.v);
  };
  const cortarAca = (col: Columna, r: number) => {
    const notas = col.notas
      .filter((x) => Math.floor(x.i + EPS) !== r)
      .map((x) => (x.i < r && x.i + x.l > r ? { ...x, l: r - x.i } : x));
    guardar(col, notas);
  };
  const borrar = (col: Columna, r: number, s: Sub) => {
    if (s === 0) guardar(col, col.notas.filter((x) => Math.floor(x.i + EPS) !== r));
    else if (s <= 2) guardar(col, col.notas.map((x) => (Math.floor(x.i + EPS) === r ? { ...x, v: 100 } : x)));
    else guardar(col, col.notas.map((x) => (Math.floor(x.i + EPS) === r ? sinEfecto(x) : x)));
  };
  const sinEfecto = (x: Nota): Nota => {
    const { e: _e, ...resto } = x;
    return resto;
  };
  const cifra = (col: Columna, r: number, s: Sub, d: number) => {
    const aca = col.notas.filter((x) => Math.floor(x.i + EPS) === r);
    if (aca.length === 0) return false;
    const notas = col.notas.map((x) => {
      if (Math.floor(x.i + EPS) !== r) return x;
      if (s === 1 || s === 2) {
        const vol = volDe(x.v).toString(16).toUpperCase().padStart(2, '0').split('');
        vol[s - 1] = d.toString(16).toUpperCase();
        return { ...x, v: vDeVol(parseInt(vol.join(''), 16)) };
      }
      const e = (x.e || '000').split('');
      e[s - 3] = d.toString(16).toUpperCase();
      const nuevo = e.join('');
      return nuevo === '000' ? sinEfecto(x) : { ...x, e: nuevo };
    });
    guardar(col, notas);
    return true;
  };

  // ---- la lista de orden (la canción) ----
  const [posElegida, setPosElegida] = useState(0);
  const guardarOrden = (ids: number[]) => {
    let inicio = 0;
    const playlist: BloquePlaylist[] = ids.map((p) => {
      const b = { p, pista: 0, inicio, largo: cfg.pasos };
      inicio += cfg.pasos;
      return b;
    });
    guardarCaja({ playlist });
  };
  const ids = orden.map((b) => b.p);
  const idsPatrones = cfg.patrones.map((p) => p.id);
  const cambiarEnOrden = (d: number) => {
    if (!puedeTocar || ids.length === 0) return;
    const k = Math.min(posElegida, ids.length - 1);
    const j = idsPatrones.indexOf(ids[k]);
    const nuevo = idsPatrones[(j + d + idsPatrones.length) % idsPatrones.length];
    const otros = ids.slice();
    otros[k] = nuevo;
    guardarOrden(otros);
    guardarCaja({ patron: nuevo });
  };

  // ---- el teclado ----
  const mover = (dr: number, dc = 0, ds = 0) => {
    setCur((c0) => {
      let { r, c, s } = { ...c0, c: Math.min(c0.c, Math.max(0, columnas.length - 1)) };
      if (ds) {
        let s2 = s + ds;
        if (s2 < 0) {
          if (c > 0) {
            c -= 1;
            s2 = 5;
          } else s2 = 0;
        } else if (s2 > 5) {
          if (c < columnas.length - 1) {
            c += 1;
            s2 = 0;
          } else s2 = 5;
        }
        s = s2 as Sub;
      }
      c = Math.max(0, Math.min(columnas.length - 1, c + dc));
      r = (((r + dr) % lineas) + lineas) % lineas;
      return { r, c, s };
    });
  };
  const alTeclear = (e: KeyboardEvent) => {
    const k = e.key;
    const hecho = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'ArrowUp') return hecho(), mover(-1);
    if (k === 'ArrowDown') return hecho(), mover(1);
    if (k === 'ArrowLeft') return hecho(), mover(0, 0, -1);
    if (k === 'ArrowRight') return hecho(), mover(0, 0, 1);
    if (k === 'Tab') return hecho(), mover(0, e.shiftKey ? -1 : 1);
    if (k === 'PageUp') return hecho(), mover(-16);
    if (k === 'PageDown') return hecho(), mover(16);
    if (k === 'Home') return hecho(), setCur((c) => ({ ...c, r: 0 }));
    if (k === 'End') return hecho(), setCur((c) => ({ ...c, r: lineas - 1 }));
    const f = /^F([1-8])$/.exec(k);
    if (f) return hecho(), setOctava(Number(f[1]));
    if (k === '+') return hecho(), setSalto((x) => Math.min(16, x + 1));
    if (k === '-') return hecho(), setSalto((x) => Math.max(0, x - 1));
    if (k === 'Escape') return hecho(), setEdicion((x) => !x);
    const col = columnas[cursor.c];
    if (!col) return;
    if (cursor.s === 0) {
      const t = TECLAS_PC[e.code];
      if (t !== undefined && !e.shiftKey) {
        hecho();
        if (e.repeat) return;
        const n = Math.max(0, Math.min(127, octava * 12 + t));
        if (edicion && puedeTocar) {
          ponerNota(col, cursor.r, n);
          mover(salto);
        } else motor.tocarNota(col.f, n, 100);
        return;
      }
      if (e.code === 'Digit1' && edicion && puedeTocar) {
        hecho();
        cortarAca(col, cursor.r);
        mover(salto);
        return;
      }
    } else if (/^[0-9a-fA-F]$/.test(k) && edicion && puedeTocar) {
      hecho();
      if (cifra(col, cursor.r, cursor.s, parseInt(k, 16))) {
        if (cursor.s === 2 || cursor.s === 5) mover(salto, 0, cursor.s === 2 ? -1 : -2);
        else mover(0, 0, 1);
      }
      return;
    }
    if ((k === 'Delete' || k === 'Backspace' || k === '.') && edicion && puedeTocar) {
      hecho();
      borrar(col, cursor.r, cursor.s);
      mover(salto);
    }
  };

  // Nativo: la tarjeta de la caja corta las teclas antes de que lleguen a React.
  const alTeclearRef = useRef(alTeclear);
  alTeclearRef.current = alTeclear;
  useEffect(() => {
    const el = raiz.current;
    if (!el) return undefined;
    const f = (e: KeyboardEvent) => alTeclearRef.current(e);
    el.addEventListener('keydown', f);
    return () => el.removeEventListener('keydown', f);
  }, []);

  const hayCanales = columnas.length > 0;
  const posSonando = enCancion?.pos ?? -1;
  return (
    <div className={`tk${edicion ? ' tk_edicion' : ''}`} ref={raiz} tabIndex={0} onPointerDown={() => raiz.current?.focus({ preventScroll: true })}>
      <div className="tk_lado">
        <div className="tk_caja">
          <div className="tk_rotulo">{tr('tk_orden', 'Orden')}</div>
          <div className="tk_orden">
            {ids.length === 0 && <div className="tk_vacio">{tr('tk_sin_orden', '(sin canción)')}</div>}
            {ids.map((p, k) => (
              <button
                type="button"
                key={k}
                className={`tk_orden_pos${k === posElegida ? ' tk_elegida' : ''}${k === posSonando ? ' tk_sonando' : ''}`}
                onClick={() => {
                  setPosElegida(k);
                  if (puedeTocar && p !== cfg.patron) guardarCaja({ patron: p });
                }}
              >
                <span>{hex2(k)}</span>
                <span>{hex2(p)}</span>
              </button>
            ))}
          </div>
          {puedeTocar && (
            <div className="tk_orden_botones">
              <button type="button" className="tk_btn" title={tr('tk_insertar', 'Insertar el patrón a la vista')} onClick={() => {
                const otros = ids.slice();
                otros.splice(Math.min(posElegida + 1, otros.length), 0, cfg.patron);
                guardarOrden(otros);
                setPosElegida(Math.min(posElegida + 1, otros.length - 1));
              }}>
                Ins
              </button>
              <button type="button" className="tk_btn" title={tr('tk_quitar', 'Quitar esta posición')} disabled={ids.length === 0} onClick={() => {
                const otros = ids.slice();
                otros.splice(posElegida, 1);
                guardarOrden(otros);
                setPosElegida(Math.max(0, Math.min(posElegida, otros.length - 1)));
              }}>
                Del
              </button>
              <button type="button" className="tk_btn" title={tr('tk_anterior', 'Patrón anterior en esta posición')} disabled={ids.length === 0} onClick={() => cambiarEnOrden(-1)}>
                −
              </button>
              <button type="button" className="tk_btn" title={tr('tk_siguiente', 'Patrón siguiente en esta posición')} disabled={ids.length === 0} onClick={() => cambiarEnOrden(1)}>
                +
              </button>
            </div>
          )}
        </div>
        <div className="tk_caja tk_datos">
          <div>
            <span>{tr('tk_patron', 'Patrón')}</span>
            <b>{hex2(cfg.patron)}</b>
          </div>
          <div>
            <span>{tr('tk_largo', 'Largo')}</span>
            <b>{hex2(lineas)}</b>
          </div>
          <div>
            <span>{tr('tk_tempo', 'Tempo')}</span>
            <b>{Math.round(cfg.bpm)}</b>
          </div>
          <div>
            <span>{tr('tk_octava', 'Octava')}</span>
            <b>{octava}</b>
          </div>
          <div>
            <span>{tr('tk_salto', 'Salto')}</span>
            <b>{salto}</b>
          </div>
          <div className={`tk_modo${edicion ? ' tk_modo_on' : ''}`}>{edicion ? tr('tk_edit', 'EDICIÓN') : tr('tk_toca', 'TOCAR')}</div>
        </div>
      </div>
      <div className="tk_patron">
        <div className="tk_cabeza" ref={cabeza}>
          <span className="tk_num" />
          {columnas.map((col, k) => (
            <span key={col.f.llave} className={`tk_canal_nombre${k === cursor.c ? ' tk_canal_actual' : ''}`} title={nombreDe(col.h)}>
              {/* El número y el nombre por separado: afuera, con el canal angosto, va solo el
                  nombre, y el número si no tiene (JP, 2026-09-29). */}
              <span className="tk_canal_num">{hex2(k + 1)}</span>
              {nombreDe(col.h) ? <span className="tk_canal_texto">{nombreDe(col.h)}</span> : null}
            </span>
          ))}
        </div>
        <div
          className="tk_cuerpo"
          ref={cuerpo}
          onScroll={(e) => {
            if (cabeza.current) cabeza.current.scrollLeft = e.currentTarget.scrollLeft;
          }}
        >
          {!hayCanales && <div className="tk_vacio">{tr('tk_sin_canales', 'La caja no tiene filas todavía.')}</div>}
          {hayCanales &&
            Array.from({ length: lineas }, (_, r) => {
              const compas = cfg.subdivision * 4;
              const clase = `tk_linea${r % compas === 0 ? ' tk_compas' : r % cfg.subdivision === 0 ? ' tk_tiempo' : ''}${r === lineaSonando ? ' tk_sonando' : ''}${r === cursor.r ? ' tk_linea_cursor' : ''}${r >= cfg.pasos ? ' tk_mas_alla' : ''}`;
              return (
                <div key={r} className={clase} data-linea={r}>
                  <span className="tk_num">{hex2(r)}</span>
                  {columnas.map((col, c) => {
                    // UNA COLUMNA MÁS CORTA que el patrón (JP: «que se quede loopeado en esos
                    // pasos, en su columna»): se ven solo sus pasos, lo de más abajo queda
                    // fuera, y lo que suena recorre esos pasos dando la vuelta.
                    const largoCol = Math.max(1, Math.round(col.f.largo) || 1);
                    const fuera = r >= largoCol;
                    const corta = largoCol < lineas;
                    const suenaAca =
                      corta && lineaSonando >= 0 && r === (cfg.modo !== 'song' && crudo >= 0 ? crudo : lineaSonando) % largoCol;
                    const x = celda(col, r);
                    const aqui = r === cursor.r && c === cursor.c;
                    const sub = (s: Sub) => (aqui && cursor.s === s ? ' tk_cursor' : '');
                    const clic = (s: Sub) => () => setCur({ r, c, s });
                    return (
                      <span key={col.f.llave} className={`tk_celda${x.nota === '---' && !x.corte ? ' tk_celda_vacia' : ''}${fuera ? ' tk_fuera' : ''}${suenaAca ? ' tk_celda_sonando' : ''}`}>
                        <span className={`tk_nota${x.corte ? ' tk_corte' : ''}${x.fina ? ' tk_fina' : ''}${sub(0)}`} onClick={clic(0)}>
                          {x.nota}
                        </span>
                        <span className="tk_inst">{x.inst}</span>
                        <span className="tk_vol">
                          <span className={sub(1)} onClick={clic(1)}>{x.vol[0]}</span>
                          <span className={sub(2)} onClick={clic(2)}>{x.vol[1]}</span>
                        </span>
                        <span className="tk_ef">
                          <span className={sub(3)} onClick={clic(3)}>{x.ef[0]}</span>
                          <span className={sub(4)} onClick={clic(4)}>{x.ef[1]}</span>
                          <span className={sub(5)} onClick={clic(5)}>{x.ef[2]}</span>
                        </span>
                      </span>
                    );
                  })}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
