import { useEffect, useMemo, useRef, useState } from 'react';
import { avisarAtencion } from '../audio/Mezclador';
import { tr } from '../../traducir';
import { leerConfig, type IdeaData } from '../idea/types';
import { pedirApi, huboError } from '../comun/pedirApi';
import { patchDePatron } from './cajaDatos';

// EL BROWSER DE PL STUDIOS (2026-09-25, JP: «browser por otros archivos agregados por PL
// Studios»). Como el de FL, a la izquierda: todas las cajas de ritmos de todas las
// pizarritas que la persona puede ver, agrupadas por pizarrita y por caja, con sus sonidos,
// sus instrumentos y sus patrones.
//
// LO QUE SE TRAE ES LA MISMA IDEA (JP): un sonido con su archivo, sus ediciones y versiones;
// un instrumento con su sonido. Si no se manda sobre ella queda PRESTADA: acá se le arma el
// ritmo (la puesta es de esta caja), pero la idea la cambia solo quien manda sobre ella, y ese
// cambio se oye en todas partes. Un patrón trae las filas que suenan en él y entra como patrón
// nuevo de esta caja; las que ya estaban acá solo reciben sus pasos.
//
// MIDI no aparece: un archivo MIDI se abre (Archivo → Abrir MIDI) y se vuelve filas; no queda
// guardado como MIDI en ninguna parte.

export type Traida = { idea: number; puesta: Record<string, unknown> };

interface Cosa {
  tipo: 'caja' | 'sonido' | 'instrumento' | 'patron';
  caja: number;
  caja_nombre: string;
  raiz: number | null;
  raiz_nombre: string;
  idea: number;
  nombre: string;
  src: string | null;
  config: string | null;
  puesta: string | null;
  patron: number | null;
  duracion: number | null;
}

// Lo que es del patrón (se deja afuera al traer una fila suelta) y lo que es del mixer de la
// otra caja (su pista no quiere decir nada acá).
const DEL_PATRON = ['patron', 'notas', 'largo', 'pitch', 'pp', 'pista', 'solo', 'silenciada', 'prestada'];

function ajustes(puesta: string | null): Record<string, unknown> {
  const p = { ...leerConfig(puesta) } as Record<string, unknown>;
  for (const k of DEL_PATRON) delete p[k];
  return p;
}

// Lo que una fila toca en el patrón `pid` de su caja (el 1 en los campos de siempre).
function enPatron(puesta: string | null, pid: number): Record<string, unknown> | null {
  const c = leerConfig(puesta) as Record<string, unknown>;
  const d = (pid === 1 ? c : ((c.pp as Record<string, Record<string, unknown>>) || {})[String(pid)]) || {};
  const patron = typeof d.patron === 'string' ? d.patron : '';
  const notas = Array.isArray(d.notas) ? d.notas : null;
  const suena = /[^-]/.test(patron) || (notas !== null && notas.length > 0);
  if (!suena) return null;
  const out: Record<string, unknown> = {};
  if (patron) out.patron = patron;
  if (notas) out.notas = notas;
  if (d.largo !== undefined && d.largo !== null) out.largo = d.largo;
  if (d.pitch) out.pitch = d.pitch;
  return out;
}

export function NavegadorCaja({
  idCaja,
  patrones,
  traer,
  nuevoPatron,
  filas,
  guardarFila,
}: {
  // Las filas de esta caja: un patrón traído le agrega sus pasos a las que ya están.
  filas: IdeaData[];
  guardarFila: (h: IdeaData, patch: Record<string, unknown>) => void;
  idCaja: number;
  patrones: { id: number; nombre: string }[];
  traer?: (filas: Traida[]) => Promise<void>;
  // Agrega el patrón (id, nombre) a esta caja y lo deja a la vista.
  nuevoPatron: (id: number, nombre: string) => void;
}) {
  const [cosas, setCosas] = useState<Cosa[] | null>(null);
  const [error, setError] = useState('');
  const [buscar, setBuscar] = useState('');
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set());
  const [ocupado, setOcupado] = useState(false);
  const [sonando, setSonando] = useState<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const cargar = () => {
    setError('');
    pedirApi<Cosa>('consulta_navegador', {})
      .then((r) => {
        if (huboError(r)) throw new Error(r.mensaje || 'error');
        setCosas(
          (r.rows || []).map((x) => ({
            ...x,
            caja: Number(x.caja),
            raiz: x.raiz === null ? null : Number(x.raiz),
            idea: Number(x.idea),
            patron: x.patron === null ? null : Number(x.patron),
          })),
        );
      })
      .catch((e: Error) => setError(e.message === 'sin sesion' ? tr('nav_sin_sesion', 'Entre con su cuenta para ver las cajas') : e.message));
  };
  useEffect(cargar, []);
  useEffect(() => () => audio.current?.pause(), []);

  // pizarrita → caja → cosas, filtradas por la búsqueda (nombre, caja o pizarrita).
  const arbol = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    const raices = new Map<string, { nombre: string; cajas: Map<number, { nombre: string; cosas: Cosa[] }> }>();
    for (const c of cosas || []) {
      const kr = String(c.raiz ?? 0);
      if (!raices.has(kr)) raices.set(kr, { nombre: c.raiz_nombre, cajas: new Map() });
      const r = raices.get(kr)!;
      if (!r.cajas.has(c.caja)) r.cajas.set(c.caja, { nombre: c.caja_nombre, cosas: [] });
      if (c.tipo === 'caja') continue;
      if (q && ![c.nombre, c.caja_nombre, c.raiz_nombre].some((t) => (t || '').toLowerCase().includes(q))) continue;
      r.cajas.get(c.caja)!.cosas.push(c);
    }
    const out = [...raices.entries()].map(([k, r]) => ({
      k,
      nombre: r.nombre,
      cajas: [...r.cajas.entries()].map(([id, v]) => ({ id, ...v })).filter((v) => !q || v.cosas.length > 0),
    }));
    return out.filter((r) => r.cajas.length > 0);
  }, [cosas, buscar]);

  const abierto = (k: string) => !!buscar.trim() || abiertos.has(k);
  const alternar = (k: string) =>
    setAbiertos((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const oir = (c: Cosa) => {
    if (!c.src) return;
    if (sonando === c.idea) {
      audio.current?.pause();
      setSonando(null);
      return;
    }
    audio.current?.pause();
    const a = new Audio(c.src);
    a.onended = () => setSonando((s) => (s === c.idea ? null : s));
    audio.current = a;
    setSonando(c.idea);
    void a.play().catch(() => setSonando(null));
  };

  const hacer = async (f: () => Promise<void>) => {
    if (ocupado || !traer) return;
    setOcupado(true);
    try {
      await f();
    } catch (e) {
      avisarAtencion(tr('nav_no_se_pudo', 'No se pudo traer') + ': ' + (e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const fila = (c: Cosa, puesta: Record<string, unknown>): Traida => ({
    idea: c.idea,
    puesta: { ...puesta, rotulo: (puesta.rotulo as string) || c.nombre },
  });

  const agregar = (c: Cosa) =>
    hacer(async () => {
      if (c.tipo === 'patron') {
        const pid = c.patron || 1;
        const fuentes = (cosas || []).filter((x) => x.caja === c.caja && (x.tipo === 'sonido' || x.tipo === 'instrumento'));
        const id = Math.max(0, ...patrones.map((p) => p.id)) + 1;
        const traidas: Traida[] = [];
        const yaEstan: { h: IdeaData; d: Record<string, unknown> }[] = [];
        for (const x of fuentes) {
          const d = enPatron(x.puesta, pid);
          if (!d) continue;
          const h = filas.find((f) => Number(f.idea) === x.idea);
          if (h) {
            yaEstan.push({ h, d });
            continue;
          }
          const base = ajustes(x.puesta);
          traidas.push(fila(x, id === 1 ? { ...base, ...d } : { ...base, pp: { [String(id)]: d } }));
        }
        if (traidas.length === 0 && yaEstan.length === 0) {
          avisarAtencion(tr('nav_patron_vacio', 'Ese patrón no tiene nada que suene'));
          return;
        }
        nuevoPatron(id, `${c.nombre}`.slice(0, 24));
        for (const { h, d } of yaEstan) guardarFila(h, patchDePatron(h, id, d));
        if (traidas.length) await traer!(traidas);
      } else {
        await traer!([fila(c, ajustes(c.puesta))]);
      }
    });

  const icono = (t: Cosa['tipo']) => (t === 'sonido' ? 'bi-soundwave' : t === 'instrumento' ? 'bi-music-note-beamed' : 'bi-grid-3x3');

  return (
    // La ventana vive en un portal, pero React hace subir sus eventos por el árbol de la
    // caja: sin cortarlos, un doble clic acá lo tomaba la tarjeta de afuera.
    <div
      className="nav_caja"
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="nav_barra">
        <input
          type="search"
          className="nav_buscar"
          placeholder={tr('nav_buscar', 'Buscar…')}
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
        />
        <button type="button" className="nav_recargar" title={tr('nav_recargar', 'Volver a leer')} onClick={cargar}>
          <i className="bi bi-arrow-clockwise" />
        </button>
      </div>
      {error ? <div className="nav_aviso">{error}</div> : null}
      {cosas === null && !error ? <div className="nav_aviso">{tr('nav_cargando', 'Cargando…')}</div> : null}
      {cosas !== null && arbol.length === 0 ? <div className="nav_aviso">{tr('nav_nada', 'No hay nada que mostrar')}</div> : null}
      <ul className="nav_arbol">
        {arbol.map((r) => (
          <li key={r.k}>
            <button type="button" className="nav_rama nav_raiz" onClick={() => alternar('r' + r.k)}>
              <i className={'bi ' + (abierto('r' + r.k) ? 'bi-folder2-open' : 'bi-folder2')} /> {r.nombre}
            </button>
            {abierto('r' + r.k) ? (
              <ul>
                {r.cajas.map((cj) => (
                  <li key={cj.id}>
                    <button type="button" className="nav_rama nav_cajita" onClick={() => alternar('c' + cj.id)}>
                      <i className={'bi ' + (abierto('c' + cj.id) ? 'bi-caret-down-fill' : 'bi-caret-right-fill')} /> {cj.nombre}
                      {cj.id === idCaja ? <span className="nav_esta"> ({tr('nav_esta', 'esta')})</span> : null}
                    </button>
                    {abierto('c' + cj.id) ? (
                      <ul>
                        {cj.cosas.length === 0 ? <li className="nav_aviso">{tr('nav_vacia', 'vacía')}</li> : null}
                        {cj.cosas.map((c) => (
                          <li
                            key={c.tipo + c.idea + ':' + (c.patron ?? '')}
                            className={'nav_cosa nav_' + c.tipo + (sonando === c.idea && c.tipo === 'sonido' ? ' nav_sonando' : '')}
                            onDoubleClick={() => void agregar(c)}
                            title={tr('nav_doble', 'Doble clic: traer a esta caja')}
                          >
                            <i className={'bi ' + icono(c.tipo)} />
                            {c.tipo === 'sonido' ? (
                              <button type="button" className="nav_oir" onClick={() => oir(c)} title={tr('nav_oir', 'Oír')}>
                                {c.nombre}
                              </button>
                            ) : (
                              <span className="nav_nombre">{c.nombre}</span>
                            )}
                            {traer ? (
                              <button
                                type="button"
                                className="nav_traer"
                                disabled={ocupado}
                                title={c.tipo === 'patron' ? tr('nav_traer_patron', 'Traer como patrón nuevo, con sus filas') : tr('nav_traer', 'Traer como fila (la misma idea)')}
                                onClick={() => void agregar(c)}
                              >
                                +
                              </button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
