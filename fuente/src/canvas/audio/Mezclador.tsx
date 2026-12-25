import { useEffect, useRef, useState } from 'react';
import type { Vigia } from '../caja/grabarCurvas';
import { gestoDe, llavePista, type GestoPerilla, type GrabarPerillas } from '../caja/autoCaja';
import { tr } from '../../traducir';
import { abrirDialogo, cerrarDialogo } from '../../dialogo';
import { avisarAtencion as avisarPagina } from '../comun/pagina';
import { islaAbierta } from '../comun/islas';
import { interaccion } from '../comun/interaccion';
import { Perilla } from './Perilla';
import { CampoTexto } from '../comun/CampoTexto';
import { cargarCatalogo, equipoChico, type InstanciaWam, type PluginCatalogo } from './wam';
import { PISTAS_MAX, RANURAS, pistaDe, type ConfigMezcla, type LlavePista, type Mezcla, type PistaMezcla, type Ranura } from './mezcla';

// LA VENTANA DEL MIXER (como la de FL Studio) y la VENTANA DE UN PLUGIN (2026-09-24).
//
// Son dos ventanas de la estructura común (`#ventana_mixer`, `#ventana_plugin`, en
// index.html.twig), sin velo: se toca la caja mientras están abiertas. El mixer muestra
// UNA caja por vez —la última que lo abrió— y lo que muestra lo publica esa caja en cada
// dibujo (`usePublicarMezclador`), así se mantiene al día sin guardar nada propio.
//
//   izquierda  las tiras: el master primero, después las pistas (medidor, fader, pan, M, S)
//   derecha    la pista elegida: su nombre, sus 10 ranuras de efectos y qué filas le llegan
//
// El plugin se abre con su propia interfaz (la que trae el WAM, decisión de JP). Su
// estado se guarda cada tanto mientras la ventana está abierta y al cerrarla.

export interface FilaMezclador {
  llave: string;
  nombre: string;
  pista?: number;
}

export interface FuenteMezclador {
  llave: string; // la caja
  titulo: string;
  cfg: ConfigMezcla;
  filas: FilaMezclador[];
  puedeTocar: boolean;
  guardar: (m: ConfigMezcla) => void;
  asignarPista: (llaveFila: string, pista: number) => void;
  // Lo que suena: de dónde salen los medidores y las interfaces de los plugins.
  sonido: () => { pistas: Mezcla; master: Mezcla };
  // La caja, con el REC puesto, graba el movimiento del fader y del paneo como curva de su
  // canción (caja/grabarCurvas.ts). Edit Pro no lo pasa.
  grabar?: GrabarPerillas;
  grabarPlugin?: (canal: LlavePista, ranura: number, plugin: string, inst: InstanciaWam) => Vigia;
}

let fuente: FuenteMezclador | null = null;
const oyentes = new Set<() => void>();
function avisar(): void {
  oyentes.forEach((f) => f());
}

// Abrir el mixer para esta caja. Las filas sin pista se numeran ahora, como hace FL al
// crear un canal: cada una con la suya, en orden, usando los números libres.
export function numerarPistas(f: FuenteMezclador): void {
  if (f.puedeTocar) {
    const usadas = new Set(f.filas.map((x) => x.pista).filter((n): n is number => !!n));
    let n = 1;
    for (const x of f.filas) {
      if (x.pista) continue;
      while (usadas.has(n) && n < PISTAS_MAX) n += 1;
      if (usadas.has(n)) break;
      usadas.add(n);
      f.asignarPista(x.llave, n);
      x.pista = n;
    }
  }
}
export function abrirMezclador(f: FuenteMezclador): void {
  numerarPistas(f);
  fuente = f;
  islaAbierta('mixer');
  avisar();
  abrirDialogo('ventana_mixer');
}

// La caja dueña publica lo nuevo en cada dibujo; las demás no tocan nada.
export function usePublicarMezclador(f: FuenteMezclador | null): void {
  useEffect(() => {
    if (f && fuente && fuente.llave === f.llave) {
      fuente = f;
      avisar();
    }
  });
  const llave = f?.llave;
  useEffect(
    () => () => {
      if (llave && fuente && fuente.llave === llave) {
        fuente = null;
        avisar();
        cerrarDialogo('ventana_mixer');
        cerrarPlugin();
      }
    },
    [llave],
  );
}

function useFuente(): FuenteMezclador | null {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    oyentes.add(f);
    return () => {
      oyentes.delete(f);
    };
  }, []);
  return fuente;
}

// EL AVISO de la página, con nivel «atención» (el mismo que usa sesion.js); `bien` cuando lo que se
// avisa es que algo salió.
export function avisarAtencion(texto: string, bien = false): void {
  const el = document.getElementById('mensaje_error');
  if (!el) {
    // Fuera de Pizarrita no está esa ventana: avisa quien aloja (comun/pagina.ts).
    avisarPagina(texto);
    return;
  }
  el.classList.remove('todomal', 'todobien', 'todoaviso');
  el.classList.add(bien ? 'todobien' : 'todoaviso');
  const t = el.querySelector('.texto');
  if (t) t.textContent = texto;
  abrirDialogo('mensaje_error');
}

function cambiarPista(m: ConfigMezcla, p: LlavePista, patch: Partial<PistaMezcla>): ConfigMezcla {
  if (p === 'master') return { ...m, master: { ...m.master, ...patch } };
  return { ...m, pistas: { ...m.pistas, [String(p)]: { ...pistaDe(m, p), ...patch } } };
}

function cambiarRanura(m: ConfigMezcla, p: LlavePista, i: number, r: Ranura | null): ConfigMezcla {
  const pista = p === 'master' ? m.master : pistaDe(m, p);
  const efectos = Array.from({ length: RANURAS }, (_, k) => pista.efectos[k] || null);
  efectos[i] = r;
  // Sin colas vacías al final: lo guardado queda corto.
  while (efectos.length > 0 && !efectos[efectos.length - 1]) efectos.pop();
  return cambiarPista(m, p, { efectos });
}

// Un fader vertical: muestra lo que se arrastra y guarda al soltar, como la perilla.
function Fader({ valor, disabled, alCambiar, gesto }: { valor: number; disabled: boolean; alCambiar: (v: number) => void; gesto?: GestoPerilla }) {
  const [arrastre, setArrastre] = useState<number | null>(null);
  const soltar = () => {
    if (arrastre !== null) {
      // Si quien graba se quedó con el gesto (la caja con el REC), el fader vuelve a su valor.
      if (!gesto?.soltar()) alCambiar(arrastre);
      setArrastre(null);
      interaccion.fin();
    }
  };
  return (
    <input
      type="range"
      className="mx_fader"
      min={0}
      max={125}
      value={arrastre ?? valor}
      disabled={disabled}
      title={`${arrastre ?? valor}%`}
      onDoubleClick={() => !disabled && alCambiar(100)}
      onChange={(e) => {
        if (arrastre === null) {
          interaccion.inicio();
          gesto?.empezar(valor);
        }
        setArrastre(Number(e.target.value));
        gesto?.mover(Number(e.target.value));
      }}
      onPointerUp={soltar}
      onKeyUp={soltar}
      onBlur={soltar}
    />
  );
}

function Medidor({ nivel }: { nivel: number }) {
  // Pico en decibeles, de -48 a +6 dB.
  const db = nivel > 0 ? 20 * Math.log10(nivel) : -100;
  const alto = Math.max(0, Math.min(1, (db + 48) / 54));
  return (
    <span className={`mx_medidor${db > 0 ? ' mx_satura' : ''}`}>
      <span className="mx_medidor_nivel" style={{ height: `${alto * 100}%` }} />
    </span>
  );
}

// `propia`: el mixer de UNA caja dibujado adentro de ella (la caja vista desde afuera, JP
// 2026-09-25: los paneles se turnan en la tarjeta). Sin `propia`, es la ventana del mixer.
export function Mezclador({ propia }: { propia?: FuenteMezclador | null } = {}) {
  const deLaVentana = useFuente();
  const f = propia !== undefined ? propia : deLaVentana;
  const fRef = useRef(f);
  fRef.current = f;
  const raiz = useRef<HTMLDivElement>(null);
  const [elegida, setElegida] = useState<LlavePista>('master');
  const [catalogo, setCatalogo] = useState<PluginCatalogo[]>([]);
  const [niveles, setNiveles] = useState<Record<string, number>>({});
  useEffect(() => {
    void cargarCatalogo().then(setCatalogo);
  }, []);
  // Al cambiar de caja, se vuelve al master.
  useEffect(() => setElegida('master'), [f?.llave]);

  // LAS PISTAS QUE SE MUESTRAN: las que tienen filas o algo puesto, y una libre al final
  // para poder mandar ahí.
  const numeros = new Set<number>();
  if (f) {
    for (const x of f.filas) if (x.pista) numeros.add(x.pista);
    for (const k of Object.keys(f.cfg.pistas)) numeros.add(Number(k));
  }
  const maximo = Math.min(PISTAS_MAX, Math.max(0, ...numeros) + 1);
  const pistas = Array.from({ length: maximo }, (_, i) => i + 1);

  // Los medidores, mientras la ventana está a la vista.
  const pistasRef = useRef(pistas);
  pistasRef.current = pistas;
  useEffect(() => {
    if (!f) return;
    let id = 0;
    const cuadro = () => {
      const el = raiz.current;
      if (el && el.getClientRects().length > 0) {
        const s = f.sonido();
        const n: Record<string, number> = { master: s.master.nivel('master') };
        for (const p of pistasRef.current) n[p] = s.pistas.nivel(p);
        setNiveles(n);
      }
      id = window.requestAnimationFrame(cuadro);
    };
    id = window.requestAnimationFrame(cuadro);
    return () => window.cancelAnimationFrame(id);
  }, [f]);

  if (!f) return <div className="pz-nota">{tr('mixer_sin_caja', 'Abra el mixer desde una caja de ritmos.')}</div>;

  const guardar = (m: ConfigMezcla) => f.puedeTocar && f.guardar(m);
  const nombreDe = (p: LlavePista): string => {
    if (p === 'master') return 'Master';
    const propio = pistaDe(f.cfg, p).nombre;
    if (propio) return propio;
    const llegan = f.filas.filter((x) => x.pista === p).map((x) => x.nombre);
    return llegan.length > 0 ? llegan.join(', ') : `${tr('mixer_pista', 'Pista')} ${p}`;
  };

  const tira = (p: LlavePista) => {
    const pista = p === 'master' ? f.cfg.master : pistaDe(f.cfg, p);
    return (
      <div
        key={String(p)}
        className={`mx_tira${elegida === p ? ' mx_elegida' : ''}${p === 'master' ? ' mx_master' : ''}${pista.mudo ? ' mx_muda' : ''}`}
        onClick={() => setElegida(p)}
      >
        <span className="mx_numero">{p === 'master' ? 'M' : p}</span>
        <span className="mx_nombre" title={nombreDe(p)}>
          {nombreDe(p)}
        </span>
        <Perilla
          valor={pista.pan}
          min={-100}
          max={100}
          defecto={0}
          disabled={!f.puedeTocar}
          clase="mx_pan"
          titulo={tr('ritmo_pan', 'Pan')}
          texto={(v) => (v === 0 ? tr('ritmo_pan_centro', 'centro') : `${v < 0 ? 'I' : 'D'} ${Math.abs(v)}`)}
          alCambiar={(v) => guardar(cambiarPista(f.cfg, p, { pan: v }))}
          gesto={gestoDe(f.grabar, p === 'master' ? 'master' : llavePista(p), 'p')}
        />
        <div className="mx_fader_y_medidor">
          <Fader valor={pista.volumen} disabled={!f.puedeTocar} alCambiar={(v) => guardar(cambiarPista(f.cfg, p, { volumen: v }))} gesto={gestoDe(f.grabar, p === 'master' ? 'master' : llavePista(p), 'v')} />
          <Medidor nivel={niveles[String(p)] || 0} />
        </div>
        <span className="mx_ms">
          <button
            type="button"
            className={`cr_ms${pista.mudo ? ' cr_ms_on' : ''}`}
            title={tr('ritmo_silenciar', 'Silenciar')}
            disabled={!f.puedeTocar}
            onClick={(e) => {
              e.stopPropagation();
              guardar(cambiarPista(f.cfg, p, { mudo: !pista.mudo }));
            }}
          >
            M
          </button>
          {p !== 'master' && (
            <button
              type="button"
              className={`cr_ms${pista.solo ? ' cr_ms_on cr_solo_on' : ''}`}
              title={tr('ritmo_solo', 'Solo')}
              disabled={!f.puedeTocar}
              onClick={(e) => {
                e.stopPropagation();
                guardar(cambiarPista(f.cfg, p, { solo: !pista.solo }));
              }}
            >
              S
            </button>
          )}
        </span>
        {pista.efectos.some(Boolean) && <span className="mx_con_efectos" title={tr('mixer_con_efectos', 'Tiene efectos')} />}
      </div>
    );
  };

  const pistaElegida = elegida === 'master' ? f.cfg.master : pistaDe(f.cfg, elegida);
  const efectos = catalogo.filter((c) => c.tipo === 'efecto');
  const ponerPlugin = (i: number, id: string) => {
    if (!id) {
      guardar(cambiarRanura(f.cfg, elegida, i, null));
      return;
    }
    const c = catalogo.find((x) => x.id === id);
    if (c?.pesado && equipoChico()) avisarAtencion(tr('mixer_pesado', '«{n}» es pesado: en este equipo puede cortar el sonido.').replace('{n}', c.nombre));
    guardar(cambiarRanura(f.cfg, elegida, i, { plugin: id }));
  };

  return (
    <div className="mx" ref={raiz}>
      <div className="mx_tiras">
        {tira('master')}
        {pistas.map((p) => tira(p))}
      </div>
      <div className="mx_panel">
        <div className="mx_panel_titulo">
          <span className="mx_numero">{elegida === 'master' ? 'M' : elegida}</span>
          {elegida === 'master' ? (
            <span>Master</span>
          ) : (
            <CampoTexto
              valor={pistaElegida.nombre || ''}
              maxLargo={16}
              marcador={nombreDe(elegida)}
              disabled={!f.puedeTocar}
              alCambiar={(v) => guardar(cambiarPista(f.cfg, elegida, { nombre: v || undefined }))}
            />
          )}
        </div>
        <ol className="mx_ranuras">
          {Array.from({ length: RANURAS }, (_, i) => {
            const r = pistaElegida.efectos[i] || null;
            return (
              <li key={i} className={`mx_ranura${r ? ' mx_ocupada' : ''}${r?.apagado ? ' mx_apagada' : ''}`}>
                <button
                  type="button"
                  className="mx_encendido"
                  title={r?.apagado ? tr('mixer_encender', 'Encender') : tr('mixer_apagar', 'Apagar')}
                  disabled={!r || !f.puedeTocar}
                  onClick={() => r && guardar(cambiarRanura(f.cfg, elegida, i, { ...r, apagado: !r.apagado }))}
                >
                  <i className="bi bi-power"></i>
                </button>
                <select value={r?.plugin || ''} disabled={!f.puedeTocar} onChange={(e) => ponerPlugin(i, e.target.value)}>
                  <option value="">{`${i + 1}. ${tr('mixer_vacia', '(vacía)')}`}</option>
                  {efectos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {`${i + 1}. ${c.nombre}`}
                    </option>
                  ))}
                  {r && !efectos.some((c) => c.id === r.plugin) && <option value={r.plugin}>{`${i + 1}. ${r.plugin}`}</option>}
                </select>
                <button
                  type="button"
                  className="mx_abrir"
                  title={tr('mixer_abrir_plugin', 'Abrir el plugin')}
                  disabled={!r}
                  onClick={() => {
                    if (!r) return;
                    const s = f.sonido();
                    const mezcla = elegida === 'master' ? s.master : s.pistas;
                    const p = elegida;
                    const nombre = catalogo.find((c) => c.id === r.plugin)?.nombre || r.plugin;
                    void mezcla.listo().then(() => {
                      const inst = mezcla.instancia(p, i);
                      if (!inst) return;
                      abrirPlugin({
                        deCaja: true,
                        titulo: `${nombre} — ${nombreDe(p)}`,
                        inst,
                        vigilar: f.puedeTocar && f.grabarPlugin ? (x) => f.grabarPlugin!(p, i, r.plugin, x) : undefined,
                        automatizados: () => {
                          const vivo = propia !== undefined ? fRef.current : fuente;
                          const actual = vivo && vivo.llave === f.llave ? vivo.cfg : f.cfg;
                          const pista = p === 'master' ? actual.master : pistaDe(actual, p);
                          return Object.keys(pista.efectos[i]?.auto || {});
                        },
                        guardar: f.puedeTocar
                          ? (estado) => {
                              mezcla.marcarEstado(p, i, estado);
                              const vivo = propia !== undefined ? fRef.current : fuente;
                              const actual = vivo && vivo.llave === f.llave ? vivo.cfg : f.cfg;
                              const pista = p === 'master' ? actual.master : pistaDe(actual, p);
                              const ranura = pista.efectos[i];
                              if (ranura && ranura.plugin === r.plugin) guardar(cambiarRanura(actual, p, i, { ...ranura, estado }));
                            }
                          : undefined,
                      });
                    });
                  }}
                >
                  <i className="bi bi-window"></i>
                </button>
              </li>
            );
          })}
        </ol>
        {elegida !== 'master' && (
          <div className="mx_llegan">
            <span>{tr('mixer_llegan', 'Llegan:')}</span>{' '}
            {f.filas.filter((x) => x.pista === elegida).map((x) => x.nombre).join(', ') || tr('mixer_ninguna', 'ninguna fila')}
          </div>
        )}
      </div>
    </div>
  );
}

// ===== LA VENTANA DE UN PLUGIN =====

// El estado sin los parámetros que mueve una curva, para comparar (los plugins que guardan como el
// SDK de WAM: `{ parameterValues }`; los demás, tal cual).
function sinAutomatizados(estado: unknown, ids: string[]): unknown {
  const pv = (estado as { parameterValues?: Record<string, unknown> } | null | undefined)?.parameterValues;
  if (!ids.length || !pv || typeof pv !== 'object') return estado;
  const copia = { ...pv };
  for (const id of ids) delete copia[id];
  return { ...(estado as object), parameterValues: copia };
}

export interface PluginAbierto {
  titulo: string;
  inst: InstanciaWam;
  guardar?: (estado: unknown) => void;
  // Los parámetros que hoy tienen una curva de automatización (2026-11-23): los mueve la curva,
  // no la persona, así que sus cambios no cuentan como «el estado cambió» y no se guardan solos.
  automatizados?: () => string[];
  // Quien graba el movimiento de sus perillas (la caja con el REC, caja/grabarCurvas.ts): vive
  // mientras la ventana está abierta.
  vigilar?: (inst: InstanciaWam) => Vigia;
  // Abierta desde PL Studios (la caja o su mixer): la ventana lleva su marco (Pizarrita 95).
  deCaja?: boolean;
}
let pluginAbierto: PluginAbierto | null = null;
const oyentesPlugin = new Set<() => void>();

export function abrirPlugin(p: PluginAbierto): void {
  pluginAbierto = p;
  islaAbierta('plugin');
  oyentesPlugin.forEach((f) => f());
  document.getElementById('ventana_plugin')?.classList.toggle('pl_studios', !!p.deCaja);
  const t = document.querySelector('#ventana_plugin .pz-dialogo-titulo');
  if (t) t.textContent = p.titulo;
  abrirDialogo('ventana_plugin', p.titulo);
}
function cerrarPlugin(): void {
  pluginAbierto = null;
  oyentesPlugin.forEach((f) => f());
  cerrarDialogo('ventana_plugin');
}
// Cerrar la ventana si muestra ESA instancia (la caja, al cambiarle el plugin a una fila).
export function cerrarPluginSi(inst: InstanciaWam | null): void {
  if (inst && pluginAbierto && pluginAbierto.inst === inst) cerrarPlugin();
}
// ¿La ventana del plugin está a la vista mostrando ESA instancia? (su botón la cierra)
export function pluginVisible(inst: InstanciaWam | null): boolean {
  const v = document.getElementById('ventana_plugin');
  return !!inst && !!pluginAbierto && pluginAbierto.inst === inst && !!v && v.getClientRects().length > 0;
}

export function VentanaPlugin() {
  const [p, setP] = useState<PluginAbierto | null>(pluginAbierto);
  const lugar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = () => setP(pluginAbierto);
    oyentesPlugin.add(f);
    const alCerrar = (e: Event) => {
      if ((e as CustomEvent).detail === 'ventana_plugin') {
        pluginAbierto = null;
        setP(null);
      }
    };
    window.addEventListener('pz-dialogo-cerrado', alCerrar);
    return () => {
      oyentesPlugin.delete(f);
      window.removeEventListener('pz-dialogo-cerrado', alCerrar);
    };
  }, []);

  useEffect(() => {
    if (!p || !lugar.current) return;
    const donde = lugar.current;
    let gui: Element | null = null;
    let vigente = true;
    let ultimo = '';
    const vigia = p.vigilar?.(p.inst);
    const guardarSiCambio = async () => {
      if (!p.guardar) return;
      try {
        const estado = await p.inst.audioNode.getState();
        const txt = JSON.stringify(sinAutomatizados(estado, [...(p.automatizados?.() || []), ...(vigia?.enMano() || [])]) ?? null);
        if (ultimo && txt !== ultimo) p.guardar(estado);
        ultimo = txt;
      } catch {
        /* el plugin se fue */
      }
    };
    void p.inst.createGui().then((el) => {
      if (!vigente) {
        p.inst.destroyGui(el);
        return;
      }
      gui = el;
      donde.appendChild(el);
      void guardarSiCambio();
    });
    const id = window.setInterval(() => void guardarSiCambio(), 1500);
    return () => {
      vigente = false;
      vigia?.parar();
      window.clearInterval(id);
      void guardarSiCambio();
      if (gui) {
        try {
          p.inst.destroyGui(gui);
        } catch {
          /* nada */
        }
        gui.remove();
      }
    };
  }, [p]);

  return <div className="mx_plugin" ref={lugar} />;
}

