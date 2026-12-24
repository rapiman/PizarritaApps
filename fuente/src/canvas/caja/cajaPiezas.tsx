// LAS PIEZAS DE LA CAJA DE RITMOS: la fila y los elegidores (salieron de CajaRitmos.tsx el 2026-10-05).

import { OndaSonido, BotonBorrar } from './tallerPiezas';
import { raizFuera } from '../comun/raizFuera';
import { gestoDe, type GrabarPerillas } from './autoCaja';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { IdeaData } from '../idea/types';
import { leerConfig } from '../idea/types';
import { tr } from '../../traducir';
import { useArrastrarFila } from './arrastrarFila';
import { CampoNumero } from '../comun/CampoNumero';
import { CampoTexto } from '../comun/CampoTexto';
import { Perilla } from '../audio/Perilla';
import { PISTAS_MAX } from '../audio/mezcla';
import { cargarCatalogo, sonidosDe, type PluginCatalogo, type SonidoPlugin } from '../audio/wam';
import { FIGURAS, Figura } from './ritmoComun';
import { createPortal } from 'react-dom';
import { VentanaFlotante } from '../comun/VentanaFlotante';
import { MENU } from '../comun/frente';
import { useMenusCaja, enEscritorio } from '../comun/escritorio';
import {
  PASOS_MAX_ROLLO,
  type Nota,
  golpeEn,
  type ConfigRitmo,
  type BloquePlaylist,
  DESFASE_MAX_PCT,
  sostiene,
} from './ritmoAudio';
import { limpiarProbPasos, probSiguiente } from './cajaDatos';
import { ConfigFila, esPrestada, prestadaAjena, sonidoEditable, videoConMontaje, datosPatron, patchDePatron, huecoAntesDe, configFila, filaMotor, ESTIRADOS, rotuloFila, sorteoDeFila, golpesAzarDe, esVideoFila, fuenteSonido } from './cajaDatos';
import { useCerrarAfuera } from '../comun/cerrarAfuera';

// LA MINIATURA DE UNA FILA CON PIANO ROLL (como el canal de FL que tiene notas: en vez de
// los botones de paso, un dibujito de sus notas). Tocarla abre el piano roll.
export function Miniatura({ notas, largo, ahora }: { notas: Nota[]; largo: number; ahora: number }) {
  const alturas = notas.map((x) => x.n);
  const alta = alturas.length ? Math.max(...alturas) : 61;
  const baja = alturas.length ? Math.min(...alturas) : 59;
  const rango = Math.max(4, alta - baja + 1);
  return (
    <svg className="cr_mini_svg" viewBox={`0 0 ${largo} ${rango}`} preserveAspectRatio="none" aria-hidden="true">
      {notas.map((x, j) => (
        <rect key={j} x={x.i} y={alta - x.n} width={Math.max(0.3, x.l - 0.1)} height={0.9} />
      ))}
      {ahora >= 0 && <rect className="cr_mini_cabezal" x={ahora} y={0} width={0.15} height={rango} />}
    </svg>
  );
}

// El elegidor de la figura: un botón con el dibujo, que despliega los ocho.
export function ElegirFigura({ sub, disabled, alElegir }: { sub: number; disabled: boolean; alElegir: (v: number) => void }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useCerrarAfuera(abierto, [ref], () => setAbierto(false));
  const nombre = (v: number) => {
    const f = FIGURAS.find((x) => x[0] === v);
    return f ? tr(f[1], f[2]) : '';
  };
  return (
    <span className="cr_figura" ref={ref}>
      <button
        type="button"
        className="cr_figura_boton"
        disabled={disabled}
        title={`${tr('ritmo_figura', 'Cada paso es una…')} ${nombre(sub)}`}
        onClick={() => setAbierto((a) => !a)}
      >
        <Figura sub={sub} />
      </button>
      {abierto && (
        <span className="cr_figura_lista">
          {FIGURAS.map(([v]) => (
            <button
              type="button"
              key={v}
              className={`cr_figura_boton${v === sub ? ' cr_figura_actual' : ''}`}
              title={nombre(v)}
              onClick={() => {
                setAbierto(false);
                if (v !== sub) alElegir(v);
              }}
            >
              <Figura sub={v} />
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

// QUÉ WAM ES Y SU SONIDO (2026-09-24, JP: «que en la caja de ritmo tenga para configurar
// qué wam es y su sonido»), en el panel de una fila instrumento. El sonido sale de la lista
// que trae el plugin (`sonidosDe`); los que no traen lista (Synth-101, Modal) no muestran
// elegidor: su sonido se arma en su panel. Si el estado guardado no es uno de la lista (se
// movieron perillas), se ve «(propio)».
export function ElegirInstrumento({
  cfg,
  disabled,
  alCambiar,
}: {
  cfg: { plugin: string; estado?: unknown };
  disabled: boolean;
  alCambiar: (patch: { plugin?: string; estado?: unknown }) => void;
}) {
  const [catalogo, setCatalogo] = useState<PluginCatalogo[]>([]);
  const [sonidos, setSonidos] = useState<{ plugin: string; lista: SonidoPlugin[]; cual: (e: unknown) => string | null } | null>(null);
  useEffect(() => {
    void cargarCatalogo().then((c) => setCatalogo(c.filter((x) => x.tipo === 'instrumento')));
  }, []);
  useEffect(() => {
    let vigente = true;
    void sonidosDe(cfg.plugin).then((s) => {
      if (vigente) setSonidos({ plugin: cfg.plugin, ...s });
    });
    return () => {
      vigente = false;
    };
  }, [cfg.plugin]);
  const lista = sonidos && sonidos.plugin === cfg.plugin ? sonidos.lista : [];
  const actual = sonidos && sonidos.plugin === cfg.plugin ? sonidos.cual(cfg.estado) : null;
  const enLista = actual !== null && lista.some((s) => s.id === actual);
  return (
    <>
      <label>
        <span>{tr('ritmo_wam', 'Instrumento')}</span>
        <select value={cfg.plugin} disabled={disabled} onChange={(e) => alCambiar({ plugin: e.target.value })}>
          {!catalogo.some((c) => c.id === cfg.plugin) && <option value={cfg.plugin}>{cfg.plugin}</option>}
          {catalogo.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      {lista.length > 0 && (
        <label>
          <span>{tr('ritmo_sonido', 'Sonido')}</span>
          <select
            value={enLista ? (actual as string) : ''}
            disabled={disabled}
            onChange={(e) => {
              const s = lista.find((x) => x.id === e.target.value);
              if (s) alCambiar({ estado: s.estado });
            }}
          >
            {!enLista && <option value="">{tr('ritmo_sonido_propio', '(propio)')}</option>}
            {lista.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

// EL INSPECTOR DE LOGIC (PizarritOS 8, 2026-09-25, JP: «dale sí»): la columna de la
// izquierda de la ventana Arrange. Arriba, la región elegida (su patrón, dónde empieza y
// cuánto dura); abajo, la pista elegida con lo que la caja ya tiene: volumen, pan, canal del
// mixer, mudo y solo, y cómo suena (golpe o sostenido). Los números se cambian con las
// flechas o escribiéndolos, como los parámetros de Logic.
export function InspectorLogic({
  h,
  indice,
  cfg,
  bloque,
  puedeTocar,
  guardar,
}: {
  h: IdeaData | null;
  indice: number;
  cfg: ConfigRitmo;
  bloque: BloquePlaylist | null;
  puedeTocar: boolean;
  guardar: (h: IdeaData, patch: Record<string, unknown>) => void;
}) {
  const compas = Math.max(1, cfg.subdivision * 4);
  const nombrePatron = (id: number) => cfg.patrones.find((p) => p.id === id)?.nombre || String(id);
  const fila = (etiqueta: string, valor: ReactNode) => (
    <div className="insp_fila">
      <span className="insp_etiqueta">{etiqueta}</span>
      <span className="insp_valor">{valor}</span>
    </div>
  );
  let pista: ReactNode = <div className="insp_nada">{tr('insp_sin_pista', 'Elija una pista')}</div>;
  if (h) {
    const c = leerConfig(h.configcopia) as ConfigFila;
    const f = filaMotor(h, cfg);
    const poner = (clave: keyof ConfigFila, v: unknown) => guardar(h, { [clave]: v });
    pista = (
      <>
        <div className="insp_titulo">{rotuloFila(h, indice)}</div>
        {fila('Vol', <CampoNumero flechas valor={f.volumen} min={0} max={100} salto={10} disabled={!puedeTocar} clase="insp_numero" alCambiar={(v) => poner('volumen', v)} />)}
        {fila('Pan', <CampoNumero flechas valor={f.pan} min={-100} max={100} salto={10} disabled={!puedeTocar} clase="insp_numero" alCambiar={(v) => poner('pan', v)} />)}
        {fila(tr('insp_canal', 'Canal'), <CampoNumero flechas valor={Number(c.pista) || 0} min={0} max={PISTAS_MAX} disabled={!puedeTocar} clase="insp_numero" alCambiar={(v) => poner('pista', v || undefined)} />)}
        {fila(
          'M / S',
          <span className="insp_ms">
            <button type="button" className={`cr_ms${f.silenciada ? ' cr_ms_on' : ''}`} disabled={!puedeTocar} title={tr('ritmo_silenciar', 'Silenciar')} onClick={() => poner('silenciada', !f.silenciada)}>
              M
            </button>
            <button type="button" className={`cr_ms${f.solo ? ' cr_ms_on cr_solo_on' : ''}`} disabled={!puedeTocar} title={tr('ritmo_solo', 'Solo')} onClick={() => poner('solo', !f.solo)}>
              S
            </button>
          </span>,
        )}
        {fila(tr('insp_disparo', 'Suena'), f.notas ? tr('insp_notas', 'notas') : sostiene(c.disparo) ? tr('insp_sostenido', 'sostenido') : tr('insp_golpe', 'golpe'))}
      </>
    );
  }
  return (
    <div className="insp">
      <div className="insp_seccion">
        {bloque ? (
          <>
            <div className="insp_titulo">{nombrePatron(bloque.p)}</div>
            {fila(tr('insp_compas', 'Compás'), Math.floor(bloque.inicio / compas) + 1)}
            {fila(tr('insp_largo', 'Largo'), `${Math.round((bloque.largo / compas) * 100) / 100}`)}
          </>
        ) : (
          <div className="insp_nada">{tr('insp_sin_region', 'Ninguna región elegida')}</div>
        )}
      </div>
      <div className="insp_seccion">{pista}</div>
    </div>
  );
}

// EL ELEGIDOR DE PATRONES (como el de FL): cuál se ve y suena, uno nuevo (vacío), clonar el
// actual, renombrar y borrar (el 1 no se borra: sus datos son los de siempre de cada fila).
export function ElegirPatron({
  cfg,
  filas,
  disabled,
  guardarCaja,
  guardarFilaBase,
  completo,
}: {
  // Adentro, completo (◂ lista, ▴ ▾, nombre, +); afuera, solo el número y + (JP, 2026-09-25):
  // con el número elegido, ↑ ↓ del teclado pasan de patrón.
  completo: boolean;
  cfg: ConfigRitmo;
  filas: IdeaData[];
  disabled: boolean;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  guardarFilaBase: (h: IdeaData, patch: Record<string, unknown>) => void;
}) {
  const siguiente = () => Math.max(...cfg.patrones.map((p) => p.id)) + 1;
  const nuevo = (clonar: boolean) => {
    const id = siguiente();
    if (clonar) {
      for (const h of filas) {
        const c = leerConfig(h.configcopia) as ConfigFila;
        const d = datosPatron(c, cfg.patron);
        const patch: Record<string, unknown> = {};
        if (d.patron) patch.patron = d.patron;
        if (d.notas) patch.notas = d.notas;
        if (d.largo !== undefined && d.largo !== null) patch.largo = d.largo;
        if (d.pitch) patch.pitch = d.pitch;
        if (Object.keys(patch).length) guardarFilaBase(h, patchDePatron(h, id, patch));
      }
    }
    const actual = cfg.patrones.find((p) => p.id === cfg.patron);
    const nombre = clonar && actual ? `${actual.nombre} (2)`.slice(0, 24) : `Patrón ${id}`;
    guardarCaja({ patrones: [...cfg.patrones, { id, nombre }], patron: id });
  };
  // El nombre se pide en una ventanita del tema (JP, 2026-09-25), no con el prompt del navegador.
  const [nombrando, setNombrando] = useState<string | null>(null);
  const renombrar = () => {
    const actual = cfg.patrones.find((p) => p.id === cfg.patron);
    setNombrando(actual?.nombre || '');
  };
  const ponerNombre = () => {
    const n = (nombrando || '').trim();
    setNombrando(null);
    if (!n) return;
    guardarCaja({ patrones: cfg.patrones.map((p) => (p.id === cfg.patron ? { ...p, nombre: n.slice(0, 24) } : p)) });
  };
  const borrar = () => {
    if (cfg.patron === 1) return;
    const id = cfg.patron;
    for (const h of filas) {
      const c = leerConfig(h.configcopia) as ConfigFila;
      if (c.pp && c.pp[String(id)]) {
        const pp = { ...c.pp };
        delete pp[String(id)];
        guardarFilaBase(h, { pp });
      }
    }
    guardarCaja({ patrones: cfg.patrones.filter((p) => p.id !== id), patron: 1 });
  };
  // COMO EL DE FL (JP, 2026-09-24): ◂ abre la lista (con clonar, renombrar y borrar), el
  // número con ▴ ▾ pasa al patrón anterior o siguiente, y + crea uno vacío.
  const [lista, setLista] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  // La lista va colgada del cuerpo de la página, arriba de todo (como el menú).
  const [donde, setDonde] = useState({ x: 0, y: 0 });
  const escP = useMenusCaja();
  const alternarLista = () => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setDonde(escP ? enEscritorio(escP, r.left, r.bottom) : { x: Math.round(r.left), y: Math.round(r.bottom) });
    setLista((v) => !v);
  };
  useCerrarAfuera(lista, [ref, listaRef], () => setLista(false));
  const i = Math.max(0, cfg.patrones.findIndex((p) => p.id === cfg.patron));
  const actual = cfg.patrones[i];
  const pasar = (d: number) => {
    const j = i + d;
    if (j >= 0 && j < cfg.patrones.length) guardarCaja({ patron: cfg.patrones[j].id });
  };
  const hacer = (f: () => void) => () => {
    setLista(false);
    f();
  };
  // ↑ ↓ con el número elegido. Escucha nativa en el número mismo: la tarjeta corta la tecla
  // antes de que llegue a React.
  const numRef = useRef<HTMLSpanElement>(null);
  const pasarRef = useRef(pasar);
  pasarRef.current = pasar;
  useEffect(() => {
    const el = numRef.current;
    if (!el || disabled) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      e.stopPropagation();
      pasarRef.current(e.key === 'ArrowUp' ? 1 : -1);
    };
    el.addEventListener('keydown', tecla);
    return () => el.removeEventListener('keydown', tecla);
  }, [disabled, completo]);
  const num = (
    <span ref={numRef} className="cr_patron_num" tabIndex={disabled ? -1 : 0} title={`${tr('ritmo_patron', 'Patrón')}: ${actual?.nombre || ''} (↑ ↓)`}>
      {i + 1}
    </span>
  );
  if (!completo) {
    return (
      <span className="cr_patron cr_patron_corto">
        {num}
        {!disabled && (
          <button type="button" className="cr_patron_boton" title={tr('ritmo_patron_nuevo', 'Patrón nuevo (vacío)')} onClick={() => nuevo(false)}>
            <i className="bi bi-plus-lg"></i>
          </button>
        )}
      </span>
    );
  }
  return (
    <span className="cr_patron" ref={ref} title={`${tr('ritmo_patron', 'Patrón')}: ${actual?.nombre || ''}`}>
      <button type="button" className="cr_patron_lista" disabled={disabled} onClick={alternarLista} title={tr('ritmo_patron_lista', 'Elegir el patrón')}>
        <i className="bi bi-caret-left-fill"></i>
      </button>
      {num}
      <span className="cr_patron_flechas">
        <button type="button" disabled={disabled || i >= cfg.patrones.length - 1} onClick={() => pasar(1)} title={tr('ritmo_patron_siguiente', 'Patrón siguiente')}>
          <i className="bi bi-caret-up-fill"></i>
        </button>
        <button type="button" disabled={disabled || i === 0} onClick={() => pasar(-1)} title={tr('ritmo_patron_anterior', 'Patrón anterior')}>
          <i className="bi bi-caret-down-fill"></i>
        </button>
      </span>
      <span className="cr_patron_nombre">{actual?.nombre}</span>
      {!disabled && (
        <button type="button" className="cr_patron_boton" title={tr('ritmo_patron_nuevo', 'Patrón nuevo (vacío)')} onClick={() => nuevo(false)}>
          <i className="bi bi-plus-lg"></i>
        </button>
      )}
      {lista && createPortal(
        <div className="caja_ritmos cr_adentro cr_portal">
        <div className={`cr_menu_lista cr_patron_menu cr_menu_suelta${escP ? ' cr_en_escritorio' : ''}`} role="menu" ref={listaRef} style={{ left: donde.x, top: donde.y, zIndex: MENU }}>
          {cfg.patrones.map((p, k) => (
            <button key={p.id} type="button" className="cr_menu_item" onClick={hacer(() => guardarCaja({ patron: p.id }))}>
              <span className="cr_menu_marca">{p.id === cfg.patron ? '✓' : ''}</span>
              <span className="cr_menu_texto">
                {k + 1}. {p.nombre}
              </span>
              <span className="cr_menu_atajo" />
            </button>
          ))}
          <div className="cr_menu_raya" />
          <button type="button" className="cr_menu_item" onClick={hacer(() => nuevo(true))}>
            <span className="cr_menu_marca" />
            <span className="cr_menu_texto">{tr('ritmo_patron_clonar', 'Clonar este patrón')}</span>
            <span className="cr_menu_atajo" />
          </button>
          <button type="button" className="cr_menu_item" onClick={hacer(renombrar)}>
            <span className="cr_menu_marca" />
            <span className="cr_menu_texto">{tr('ritmo_patron_renombrar', 'Renombrar el patrón')}</span>
            <span className="cr_menu_atajo" />
          </button>
          <button type="button" className="cr_menu_item" disabled={cfg.patron === 1} onClick={hacer(borrar)}>
            <span className="cr_menu_marca" />
            <span className="cr_menu_texto">{tr('ritmo_patron_borrar', 'Borrar este patrón')}</span>
            <span className="cr_menu_atajo" />
          </button>
        </div>
        </div>,
        escP || raizFuera(),
      )}
      {nombrando !== null && (
        <VentanaFlotante titulo={tr('ritmo_patron_nombre', 'Nombre del patrón')} alCerrar={() => setNombrando(null)} clase="cr_flotante_nombre" ancho={280}>
          <form
            className="cr_nombrar"
            onSubmit={(e) => {
              e.preventDefault();
              ponerNombre();
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') setNombrando(null);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <input type="text" autoFocus maxLength={24} value={nombrando} onChange={(e) => setNombrando(e.target.value)} onFocus={(e) => e.target.select()} />
            <span className="cr_nombrar_botones">
              <button type="submit">{tr('aceptar', 'Aceptar')}</button>
              <button type="button" onClick={() => setNombrando(null)}>
                {tr('cancelar', 'Cancelar')}
              </button>
            </span>
          </form>
        </VentanaFlotante>
      )}
    </span>
  );
}

// Una fila: la manija, el nombre (que abre su panel), silenciar, solo y las celdas.
export function Fila({
  h,
  grabar,
  indice,
  cfg,
  crudo,
  puedeTocar,
  abierta,
  alAbrir,
  tocarCelda,
  guardarFila,
  oir,
  soltarFila,
  abrirInstrumento,
  abrirRollo,
  editarSonido,
  apagadaAzar,
  conAzar,
  cambiarInstrumento,
  elegida,
  copiada,
  enVentana,
  citado = -1,
  nuevos,
  taller,
}: {
  /** LA CAJA SIMPLE DEL TALLER (2026-10-08): en la línea del nombre, el botón para oírlo, el
   *  nombre (tocarlo lo cambia), su onda y el de borrar, todo en una línea. */
  taller?: { alNombre: () => void; alBorrar?: () => void };
  /** El paso que dice una cita abierta (C6d), si es del patrón que se ve; -1, ninguno. */
  citado?: number;
  /** Los pasos de este patrón que tocaron los demás desde la última mirada (tocados.ts). */
  nuevos?: Set<number>;
  enVentana?: boolean; // lo de la fila en una ventanita (adentro)
  elegida?: boolean; // la fila elegida para copiar y pegar
  copiada?: boolean; // destello al copiar o pegar
  // Una fila instrumento abre el panel de SU plugin (el que suena en la caja).
  abrirInstrumento?: (h: IdeaData) => void;
  // …y en su panel se elige qué plugin es y su sonido.
  cambiarInstrumento?: (h: IdeaData, patch: { plugin?: string; estado?: unknown }) => void;
  // El piano roll de la fila (si no tiene notas, sus pasos pasan a ser notas en la raíz).
  abrirRollo?: (h: IdeaData) => void;
  // Un sonido se edita en Pizarrita Edit Pro (adentro de la caja; `editarSonidoDeFila`).
  editarSonido?: (h: IdeaData) => void;
  // EL AZAR (2026-10-06): si está prendido en la caja, y si en este tramo la fila calla.
  conAzar?: boolean;
  apagadaAzar?: boolean;
  h: IdeaData;
  indice: number;
  cfg: ConfigRitmo;
  crudo: number; // el contador sin vuelta; el paso vivo de ESTA fila es `crudo % largo`
  grabar?: GrabarPerillas; // con el REC, sus perillas quedan grabadas como curvas (grabarCurvas.ts)
  puedeTocar: boolean;
  abierta: boolean;
  alAbrir: () => void;
  tocarCelda: (h: IdeaData, paso: number) => void;
  guardarFila: (h: IdeaData, patch: Record<string, unknown>) => void;
  oir: (h: IdeaData) => void;
  soltarFila?: (h: IdeaData, pos: { x: number; y: number }) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const conManija = !!soltarFila && puedeTocar;
  // La fila se saca arrastrándola desde la manija (ver `arrastrarFila.ts`). Sacar es
  // gratis, como con cualquier tarjeta; meter (pegar un clip) sigue siendo cosa del
  // arrastre de la tarjeta del clip.
  useArrastrarFila(ref, conManija, soltarFila ? (pos) => soltarFila(h, pos) : undefined);

  const { c, largo, patron } = configFila(h, cfg.pasos, cfg.patron);
  const f = filaMotor(h, cfg);
  const columnas = Array.from({ length: cfg.pasos }, (_, i) => i);
  // EL PASO VIVO DE ESTA FILA. Con un largo más corto que el de la caja, la fila da
  // la vuelta antes: lo que suena es `crudo % largo`, no el paso de la caja, que era
  // lo que se resaltaba y quedaba señalando una celda que no era la que sonaba.
  const ahora = crudo >= 0 ? crudo % largo : -1;
  const campo = (clave: keyof ConfigFila, valor: unknown) => guardarFila(h, { [clave]: valor });
  // LA PROBABILIDAD DE CADA GOLPE (azar): el botón derecho sobre un paso encendido la baja
  // 100 → 75 → 50 → 25 → 100 (del patrón que se ve).
  const probPasos = limpiarProbPasos(datosPatron(c, cfg.patron).pr) || {};
  const cambiarProb = (p: number) => {
    const nueva = probSiguiente(probPasos[p]);
    const pr: Record<string, number> = {};
    for (const [k, v] of Object.entries(probPasos)) if (Number(k) !== p) pr[k] = v;
    if (nueva < 100) pr[String(p)] = nueva;
    guardarFila(h, { pr: Object.keys(pr).length ? pr : null });
  };
  return (
    <>
      <div
        className={`cr_fila${conManija ? ' cr_con_manija' : ''}${f.silenciada ? ' cr_muda' : ''}${apagadaAzar ? ' cr_azar_off' : ''}${conAzar ? ' cr_con_azar' : ''}${abierta ? ' cr_abierta' : ''}${elegida ? ' cr_elegida' : ''}${copiada ? ' cr_copiada' : ''}${esVideoFila(h) ? ' cr_video' : ''}`}
        ref={ref}
      >
        {conManija && (
          <span className="cr_manija" title={tr('ritmo_manija', 'Arrastrar fuera de la hoja para sacar el sonido')} />
        )}
        {taller ? (
          <>
            <div className="cr_taller_fila_cabeza">
              {/* Sin botón de play: se oye tocando la onda (2026-10-22, taller). */}
              <button type="button" className="cr_nombre" title={tr('ritmo_taller_nombre', 'Nombre del sonido')} disabled={!puedeTocar} onClick={taller.alNombre}>
                {esVideoFila(h) && <i className="bi bi-camera-video-fill" aria-hidden="true"></i>}
                {rotuloFila(h, indice)}
              </button>
              <OndaSonido src={fuenteSonido(h)} alTocar={() => oir(h)} />
              {taller.alBorrar && <BotonBorrar alBorrar={taller.alBorrar} />}
            </div>
          </>
        ) : (
          <button type="button" className="cr_nombre" title={tr('ritmo_fila_ayuda', 'Lo de esta fila')} disabled={!puedeTocar} onClick={alAbrir}>
            {esVideoFila(h) && <i className="bi bi-camera-video-fill" aria-hidden="true"></i>}
            {rotuloFila(h, indice)}
          </button>
        )}
        {/* PAN Y VOLUMEN A LA VISTA, como en cualquier mesa: son lo que más se toca
            mientras se arma un ritmo, y tenerlos que buscar adentro del panel de la
            fila era una vuelta de más. El volumen se fue de ahí: vive acá. */}
        <Perilla
          valor={f.pan}
          min={-100}
          max={100}
          defecto={0}
          disabled={!puedeTocar}
          clase="cr_pan"
          titulo={tr('ritmo_pan', 'Pan')}
          texto={(v) => (v === 0 ? tr('ritmo_pan_centro', 'centro') : `${v < 0 ? 'I' : 'D'} ${Math.abs(v)}`)}
          alCambiar={(v) => campo('pan', v)}
          gesto={gestoDe(grabar, `${h.superior}:${h.idea}`, 'p')}
        />
        <Perilla
          valor={f.volumen}
          min={0}
          max={100}
          defecto={100}
          disabled={!puedeTocar}
          clase="cr_vol"
          alternar={0}
          titulo={tr('ritmo_volumen', 'Volumen')}
          texto={(v) => `${v}%`}
          alCambiar={(v) => campo('volumen', v)}
          gesto={gestoDe(grabar, `${h.superior}:${h.idea}`, 'v')}
        />
        <button
          type="button"
          className={`cr_ms${f.silenciada ? ' cr_ms_on' : ''}`}
          title={tr('ritmo_silenciar', 'Silenciar')}
          disabled={!puedeTocar}
          onClick={() => campo('silenciada', !f.silenciada)}
        >
          M
        </button>
        <button
          type="button"
          className={`cr_ms${f.solo ? ' cr_ms_on cr_solo_on' : ''}`}
          title={tr('ritmo_solo', 'Solo')}
          disabled={!puedeTocar}
          onClick={() => campo('solo', !f.solo)}
        >
          S
        </button>
        {f.notas ? (
          // Con piano roll, en vez de las celdas, la miniatura de sus notas.
          <button
            type="button"
            className="cr_mini"
            style={{ gridColumn: `span ${cfg.pasos + Math.max(0, Math.ceil(cfg.pasos / cfg.subdivision) - 1)}` }}
            title={tr('rollo_abrir', 'Piano roll')}
            disabled={!abrirRollo}
            onClick={() => abrirRollo?.(h)}
          >
            <Miniatura notas={f.notas} largo={f.largo} ahora={crudo >= 0 ? crudo % f.largo : -1} />
          </button>
        ) : (
          <>
          {columnas.map((p) => {
            const g = golpeEn(patron, p);
            const clases = ['cr_celda'];
            if (g === 'x') clases.push('cr_x');
            if (g === 'X') clases.push('cr_X');
            if (p % cfg.subdivision === 0) clases.push('cr_tiempo');
            if (p >= largo) clases.push('cr_fuera');
            if (p === ahora) clases.push('cr_ahora');
            if (p === citado) clases.push('cr_citado');
            if (nuevos?.has(p)) clases.push('cr_nuevo');
            const prob = g !== '-' ? probPasos[p] : undefined;
            if (prob !== undefined) clases.push('cr_prob');
            // EL HUECO ENTRE GRUPOS va delante de la celda que abre cada tiempo, y no
            // sobre ella: la rejilla tiene una columna para eso (ver `columnasDePasos`).
            const celda = (
              <button
                type="button"
                key={p}
                className={clases.join(' ')}
                disabled={!puedeTocar || p >= largo}
                onClick={() => tocarCelda(h, p)}
                style={prob !== undefined ? ({ ['--cr_prob' as string]: prob / 100 } as CSSProperties) : undefined}
                title={prob !== undefined ? tr('ritmo_prob_golpe', 'Este golpe suena el {n} % de las veces (con el azar prendido)').replace('{n}', String(prob)) : undefined}
                onContextMenu={(e) => {
                  if (!puedeTocar || g === '-' || p >= largo) return;
                  e.preventDefault();
                  e.stopPropagation();
                  cambiarProb(p);
                }}
              />
            );
            if (!huecoAntesDe(p, cfg)) return celda;
            return (
              <Fragment key={p}>
                <span className="cr_hueco" />
                {celda}
              </Fragment>
            );
          })}
          </>
        )}
      </div>
      {abierta && (() => {
        const panel = (
        <div className="cr_panel">
          {esPrestada(h) && (
            <span className="cr_prestada" title={tr('ritmo_prestada', 'Prestada: se toca y se arma su ritmo acá, pero su sonido lo cambia solo quien manda sobre ella')}>
              <i className="bi bi-link-45deg"></i>
            </span>
          )}
          <button type="button" className="cr_oir" title={tr('ritmo_oir', 'Oír (y grabar, si está grabando)')} onClick={() => oir(h)}>
            <i className="bi bi-play-fill"></i> {indice + 1}
          </button>
          {abrirRollo && (
            <button type="button" className="cr_oir" title={tr('rollo_abrir', 'Piano roll')} onClick={() => abrirRollo(h)}>
              <i className="bi bi-music-note-list"></i>
            </button>
          )}
          {/* EDITAR EL SONIDO EN PIZARRITA EDIT PRO (2026-10-06): sale de la caja y vuelve al cerrar. */}
          {!f.instrumento && editarSonido && sonidoEditable(h) && (
            <button
              type="button"
              className="cr_oir"
              disabled={prestadaAjena(h)}
              title={
                prestadaAjena(h)
                  ? tr('ritmo_editar_sonido_prestada', 'Prestada: su sonido lo edita solo quien manda sobre ella')
                  : esVideoFila(h) && videoConMontaje(h)
                    ? tr('ritmo_editar_video_director', 'Editar el video en Pizarrita Director Cut')
                    : esVideoFila(h)
                      ? tr('ritmo_editar_sonido_video', 'Editar el sonido del video en Pizarrita Edit Pro (el video sigue los cortes)')
                      : tr('ritmo_editar_sonido', 'Editar el sonido en Pizarrita Edit Pro')
              }
              onClick={() => editarSonido(h)}
            >
              <i className={`bi ${esVideoFila(h) && videoConMontaje(h) ? 'bi-film' : 'bi-soundwave'}`}></i>
            </button>
          )}
          {f.instrumento && abrirInstrumento && (
            <button type="button" className="cr_oir" title={tr('instr_panel', 'Abrir el panel del instrumento')} onClick={() => abrirInstrumento(h)}>
              <i className="bi bi-window"></i>
            </button>
          )}
          {f.instrumento && (
            <ElegirInstrumento
              cfg={f.instrumento}
              disabled={!puedeTocar || !cambiarInstrumento}
              alCambiar={(p) => cambiarInstrumento?.(h, p)}
            />
          )}
          <label>
            <span>{tr('ritmo_rotulo', 'Nombre')}</span>
            <CampoTexto
              valor={c.rotulo || ''}
              maxLargo={12}
              disabled={!puedeTocar}
              alCambiar={(v) => campo('rotulo', v)}
            />
          </label>
          <label>
            <span>{tr('ritmo_largo', 'Largo')}</span>
            <CampoNumero flechas
              valor={f.notas ? f.largo : largo}
              min={1}
              max={f.notas ? PASOS_MAX_ROLLO : cfg.pasos}
              salto={4}
              disabled={!puedeTocar}
              alCambiar={(v) => campo('largo', v)}
            />
          </label>
          {/* A QUÉ PISTA DEL MIXER sale, como el «Mixer track» de un canal en FL. 0 = directo
              al master. Varias filas pueden ir a la misma (un bus). */}
          <label>
            <span>{tr('ritmo_pista', 'Pista del mixer')}</span>
            <CampoNumero flechas
              valor={f.pista || 0}
              min={0}
              max={PISTAS_MAX}
              disabled={!puedeTocar}
              alCambiar={(v) => campo('pista', v)}
            />
          </label>
          {/* LAS OPCIONES DE LA FILA, ORDENADAS (JP, 2026-10-07): la fila, el sonido, el disparo,
              el tiempo y la soltura, el azar. */}
          {(!f.instrumento || f.notas) && <span className="cr_panel_titulo">{tr('ritmo_sec_sonido', 'Sonido')}</span>}
          {/* El volumen se fue a la fila, con el pan: acá quedaba escondido. */}
          {/* UN SONIDO: ESTIRARLO AL TEMPO Y SU TONO (JP, 2026-09-25). */}
          {!f.instrumento && (
            <>
              <label>
                <input type="checkbox" checked={!!c.alReves} disabled={!puedeTocar} onChange={(e) => campo('alReves', e.target.checked)} />
                <span>{tr('ritmo_al_reves', 'Al revés')}</span>
              </label>
              <label>
                <span>{tr('ritmo_estirar', 'Estirar a')}</span>
                <select value={String(c.estirar || 0)} disabled={!puedeTocar} onChange={(e) => campo('estirar', Number(e.target.value) || null)}>
                  {ESTIRADOS.map(([v, t, def]) => (
                    <option key={v} value={String(v)}>
                      {tr(t, def)}
                    </option>
                  ))}
                </select>
              </label>
              {Number(c.estirar) > 0 && (
                <label>
                  <input type="checkbox" checked={c.mantener !== false} disabled={!puedeTocar} onChange={(e) => campo('mantener', e.target.checked)} />
                  <span>{tr('ritmo_mantener_tono', 'Mantener el tono')}</span>
                </label>
              )}
              <label>
                <span>{tr('ritmo_tono', 'Tono (semitonos)')}</span>
                <CampoNumero flechas valor={Number(c.tono) || 0} min={-24} max={24} salto={12} disabled={!puedeTocar} alCambiar={(v) => campo('tono', v)} />
              </label>
              <label>
                <span>{tr('ritmo_fino', 'Fino (cents)')}</span>
                <CampoNumero flechas valor={Number(c.fino) || 0} min={-100} max={100} salto={10} disabled={!puedeTocar} alCambiar={(v) => campo('fino', v)} />
              </label>
            </>
          )}
          {f.notas && (
            <label title={tr('ritmo_rango_pitch_ayuda', 'Cuántos semitonos sube o baja la curva de pitch del piano roll en su punta')}>
              <span>{tr('ritmo_rango_pitch', 'Rango del pitch')}</span>
              <CampoNumero flechas valor={f.pitchRango || 2} min={1} max={24} salto={12} disabled={!puedeTocar} alCambiar={(v) => campo('rangoPitch', v)} />
            </label>
          )}
          <span className="cr_panel_titulo">{tr('ritmo_sec_disparo', 'Disparo y voces')}</span>
          <label>
            <span>{tr('ritmo_disparo', 'Disparo')}</span>
            <select value={f.disparo} disabled={!puedeTocar} onChange={(e) => campo('disparo', e.target.value)}>
              <option value="golpe">{tr('ritmo_golpe', 'Golpe: suena entero')}</option>
              <option value="sostenido">{tr('ritmo_sostenido', 'Sostenido: dura los pasos seguidos')}</option>
              <option value="entero">{tr('ritmo_entero', 'Entero: no se repite mientras suena')}</option>
            </select>
          </label>
          {sostiene(f.disparo) && (
            <label>
              <span>{tr('ritmo_cola', 'Cola (ms)')}</span>
              <CampoNumero flechas
                valor={f.cola}
                min={0}
                max={2000}
                paso={10}
                salto={100}
                disabled={!puedeTocar}
                alCambiar={(v) => campo('cola', v)}
              />
            </label>
          )}
          <label>
            <span>{tr('ritmo_voces', 'Voces')}</span>
            <select value={f.poli ? 'poli' : 'mono'} disabled={!puedeTocar} onChange={(e) => campo('poli', e.target.value === 'poli')}>
              <option value="mono">{tr('ritmo_mono', 'Mono: cada golpe corta al anterior')}</option>
              <option value="poli">{tr('ritmo_poli', 'Poli: los golpes se enciman')}</option>
            </select>
          </label>
          <label>
            <span>{tr('ritmo_grupo', 'Grupo de corte')}</span>
            <select value={f.grupo} disabled={!puedeTocar} onChange={(e) => campo('grupo', Number(e.target.value))}>
              <option value={0}>{tr('ritmo_grupo_ninguno', 'ninguno')}</option>
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
              <option value={4}>4</option>
            </select>
          </label>
          <span className="cr_panel_titulo">{tr('ritmo_sec_tiempo', 'Tiempo y soltura')}</span>
          {/* EL DESFASE (2026-10-06, JP): corre los golpes de la fila; negativo, antes del paso. */}
          <label title={tr('ritmo_desfase_ayuda', 'Corre los golpes de la fila: negativo, suenan antes del paso')}>
            <span>{tr('ritmo_desfase_pct', 'Desfase (% del paso)')}</span>
            <CampoNumero flechas
              valor={Number(c.desfasePct) || 0}
              min={-DESFASE_MAX_PCT}
              max={DESFASE_MAX_PCT}
              paso={1}
              salto={10}
              disabled={!puedeTocar}
              alCambiar={(v) => campo('desfasePct', v || null)}
            />
          </label>
          {/* LA SOLTURA, POR FILA (JP, 2026-10-07: «la soltura de golpe dejémosla a la fila y
              soltura al volumen»): cada golpe se corre al azar hasta tantos ms, y su volumen
              sube o baja al azar hasta tanto %. */}
          <label title={tr('ritmo_soltura_fila_ayuda', 'Cada golpe se corre al azar, para adelante o para atrás, hasta esta cantidad de milisegundos')}>
            <span>{tr('ritmo_soltura', 'Soltura (ms al azar)')}</span>
            <CampoNumero flechas valor={Number(c.soltura) || 0} min={0} max={30} salto={5} disabled={!puedeTocar} alCambiar={(v) => campo('soltura', v || null)} />
          </label>
          <label title={tr('ritmo_soltura_vol_ayuda', 'El volumen de cada golpe sube o baja al azar hasta este porcentaje')}>
            <span>{tr('ritmo_soltura_vol', 'Soltura del volumen (%)')}</span>
            <CampoNumero flechas valor={Number(c.solturaVol) || 0} min={0} max={100} salto={10} disabled={!puedeTocar} alCambiar={(v) => campo('solturaVol', v || null)} />
          </label>
          <label title={tr('ritmo_soltura_pan_ayuda', 'El paneo de cada golpe se corre al azar, a la izquierda o a la derecha, hasta esta cantidad (el paneo va de −100 a 100)')}>
            <span>{tr('ritmo_soltura_pan', 'Soltura del paneo')}</span>
            <CampoNumero flechas valor={Number(c.solturaPan) || 0} min={0} max={100} salto={10} disabled={!puedeTocar} alCambiar={(v) => campo('solturaPan', v || null)} />
          </label>
          <span className="cr_panel_titulo">{tr('ritmo_sec_azar', 'Azar')}</span>
          {/* EL AZAR DE LA FILA (2026-10-06): cuánto suena en cada tramo, con el azar prendido. */}
          <label title={tr('ritmo_prob_fila_ayuda', 'Con el azar prendido: la probabilidad de que la fila suene en cada tramo (se sortea cada tantas vueltas)')}>
            <span>{tr('ritmo_prob_fila', 'Probabilidad (%)')}</span>
            <CampoNumero flechas
              valor={c.prob !== undefined ? Number(c.prob) : 100}
              min={0}
              max={100}
              decimales={1}
              paso={5}
              salto={25}
              disabled={!puedeTocar}
              alCambiar={(v) => campo('prob', v >= 100 ? null : v)}
            />
          </label>
          {/* CUÁNDO SE SORTEA (JP, 2026-10-07: «una sola configuración»): por vuelta, por patrón
              (si gana suena el patrón entero) o por tiempo. */}
          <label title={tr('ritmo_sorteo_fila_ayuda2', 'Cuándo se sortea si esta fila suena, con su probabilidad: en cada vuelta, una vez por patrón (si gana, suena el patrón entero) o en cada tiempo')}>
            <span>{tr('ritmo_sorteo_fila', 'Se sortea')}</span>
            <select
              value={sorteoDeFila(c)}
              disabled={!puedeTocar}
              onChange={(e) => guardarFila(h, { sorteo: e.target.value === 'vuelta' ? null : e.target.value, sorteoUnidad: null, sorteoCada: null })}
            >
              <option value="vuelta">{tr('ritmo_sorteo_vuelta', 'por vuelta')}</option>
              <option value="patron">{tr('ritmo_sorteo_patron', 'por patrón')}</option>
              <option value="tiempo">{tr('ritmo_sorteo_tiempo', 'por tiempo')}</option>
            </select>
          </label>
          {/* GOLPES AL AZAR (JP, 2026-10-07): de tantos a tantos golpes por tramo, en pasos al
              azar, en vez del patrón de la fila. 0 a 0: no. */}
          {!f.notas && (() => {
            const [ga, gb] = golpesAzarDe(c) || [0, 0];
            const poner = (a: number, b: number) => guardarFila(h, { golpesAzar: Math.max(a, b) > 0 ? [Math.min(a, b), Math.max(a, b)] : null });
            return (
              <label title={tr('ritmo_golpes_azar_ayuda', 'Con el azar prendido: cuántos golpes (de tantos a tantos) caen en pasos al azar en cada sorteo, en vez del patrón de la fila. En sostenido, cada golpe dura al azar. 0 a 0: se toca el patrón')}>
                <span>{tr('ritmo_golpes_azar', 'Golpes al azar')}</span>
                <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <CampoNumero flechas valor={ga} min={0} max={999} salto={10} disabled={!puedeTocar} alCambiar={(v) => poner(v, Math.max(v, gb))} />
                  <span>–</span>
                  <CampoNumero flechas valor={gb} min={0} max={999} salto={10} disabled={!puedeTocar} alCambiar={(v) => poner(Math.min(ga, v), v)} />
                </span>
              </label>
            );
          })()}
        </div>
        );
        // ADENTRO, lo de la fila es una ventanita que vuela (JP, 2026-09-25), libre por la página y
        // no encerrada en el escritorio de la caja (JP, 2026-10-07).
        return enVentana ? (
          <VentanaFlotante titulo={rotuloFila(h, indice)} alCerrar={alAbrir} clase="cr_panel_ventana" libre>
            {panel}
          </VentanaFlotante>
        ) : (
          panel
        );
      })()}
    </>
  );
}
