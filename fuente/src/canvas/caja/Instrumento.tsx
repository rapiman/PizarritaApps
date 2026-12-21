import { useEffect, useRef, useState } from 'react';
import { tr } from '../../traducir';
import { ctx } from '../audio/contextoAudio';
import { cargarCatalogo, crearPlugin, type InstanciaWam, type PluginCatalogo } from '../audio/wam';
import { abrirPlugin } from '../audio/Mezclador';
import { nombreNota } from './PianoRoll';
import { Perilla } from '../audio/Perilla';
import { usePrograma } from '../comun/programa';

// EL INSTRUMENTO SUELTO (2026-09-24): «funciona como si fuera un programa solo» (JP).
//
// Una idea `instrumento` es un plugin WAM (un sintetizador) con su estado, en
// `ideas.config.instrumento` = {plugin, estado}. Suelta en la pizarra se toca: con el
// teclado del computador como en FL Studio (filas Z–M y Q–U, las flechas cambian la
// octava), con un teclado MIDI conectado (Web MIDI) o con el teclado dibujado. Pegada en
// una caja de ritmos es una fila más y la toca la caja (ver `ritmoAudio.ts`).
//
// El plugin se carga RECIÉN cuando hace falta —al tocar, al encender el teclado o al
// abrir su panel—: una pizarrita con varios instrumentos no baja todos al entrar.

// LAS PIEZAS DE UNA VENTANA PROPIA (la del instrumento, y desde el 2026-09-24 también la
// de la caja de ritmos): el nombre al comienzo de la fila y, al final, minimizar y cerrar.
export interface VentanaPropia {
  nombre: string;
  alMinimizar?: () => void;
  alCerrar?: () => void;
}
export function NombreVentana({ nombre }: { nombre: string }) {
  return (
    <span className="in_nombre" title={nombre}>
      {nombre}
    </span>
  );
}
export function BotonesVentana({ alMinimizar, alCerrar, minDeHoja }: { alMinimizar?: () => void; alCerrar?: () => void; minDeHoja?: boolean }) {
  if (!alMinimizar && !alCerrar) return null;
  return (
    <span className="in_botones_ventana">
      {alMinimizar && (
        <button type="button" className={`in_boton in_min${minDeHoja ? ' in_de_hoja' : ''}`} title={tr('minimizar', 'Minimizar')} onPointerDown={(e) => e.stopPropagation()} onClick={alMinimizar}>
          <i className="bi bi-dash-lg"></i>
        </button>
      )}
      {alCerrar && (
        <button type="button" className="in_boton in_cerrar" title={tr('cerrar', 'Cerrar')} onPointerDown={(e) => e.stopPropagation()} onClick={alCerrar}>
          <i className="bi bi-x-lg"></i>
        </button>
      )}
    </span>
  );
}

export interface ConfigInstrumento {
  plugin: string;
  estado?: unknown;
  // MONO O POLI (JP, 2026-09-24), como el «Voces» de las filas de la caja: en mono, apretar
  // otra tecla corta la que suena; en poli se enciman (si el sintetizador puede).
  voces?: 'mono' | 'poli';
  // Su volumen (0–100), con una perilla en la barra; en una caja se suma al de la fila.
  volumen?: number;
}

export function leerInstrumento(cfg: Record<string, unknown>): ConfigInstrumento {
  const o = (cfg.instrumento && typeof cfg.instrumento === 'object' ? cfg.instrumento : {}) as Record<string, unknown>;
  return {
    plugin: typeof o.plugin === 'string' && o.plugin ? o.plugin : 'synth101',
    estado: o.estado ?? undefined,
    voces: o.voces === 'poli' ? 'poli' : 'mono',
    volumen: Number.isFinite(Number(o.volumen)) && o.volumen !== undefined && o.volumen !== null ? Math.max(0, Math.min(100, Number(o.volumen))) : 100,
  };
}

// EL TECLADO DE FL (typing keyboard to piano): la fila de abajo es una octava desde Z,
// la de arriba la siguiente desde Q. Por `code`, así no depende de la distribución.
const TECLAS: Record<string, number> = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
  Comma: 12, KeyL: 13, Period: 14, Semicolon: 15, Slash: 16,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21,
  Digit7: 22, KeyU: 23, KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28,
};
const BASE = 48; // la Z es el Do de abajo del central; la Q, el central (60)

const NEGRAS = new Set([1, 3, 6, 8, 10]);

// EL TECLADO CRECE CON LA VENTANA (2026-09-24, JP): a lo alto las teclas se alargan
// (`altoPiano`, lo pone la esquina) y a lo ancho entran más teclas, siempre del mismo
// ancho (`ANCHO_BLANCA`).
import { ALTO_PIANO_MIN, ALTO_PIANO_MAX } from './instrumentoComun';
export { ALTO_PIANO_MIN, ALTO_PIANO_MAX };
const ALTO_PIANO = 64;
const ANCHO_BLANCA = 22;

export function Instrumento({
  alMinimizar,
  alCerrar,
  deHoja,
  altoPiano,
  ventanaPropia = true,
}: {
  // Sin ventana propia (Pizarrita 2000) va en su tarjeta con el estilo de la caja de
  // ritmos (`caja_ritmos`: la letra, la hoja y la marca de la pizarrita) y sin minimizar
  // ni cerrar, que ese tema no tiene.
  ventanaPropia?: boolean;
  altoPiano?: number;
  // Minimizar y cerrar. Suelto en la pizarra, los dos esconden en esta visita, como en
  // cualquier ventana. Adentro (es la principal), cerrar vuelve a la madre y minimizar
  // es el de la ventana de la hoja (`deHoja`: solo lo muestra un tema de ventanas).
  alMinimizar?: () => void;
  alCerrar?: () => void;
  deHoja?: boolean;
}) {
  // Lo que la tarjeta le da (programas.ts, `usePrograma`): antes llegaba en props sueltas.
  // `idea`: el canal por el que los demás oyen lo que se toca acá. `titulo`: su nombre propio
  // (o, si no tiene, el del plugin).
  const { idea, config, permisos, titulo, guardarConfig, canal } = usePrograma();
  const cfg: ConfigInstrumento = leerInstrumento(config);
  const puedeTocar = permisos.tocar;
  const guardar = (c: ConfigInstrumento) => guardarConfig({ instrumento: c });
  const [catalogo, setCatalogo] = useState<PluginCatalogo[]>([]);
  const [cargando, setCargando] = useState(false);
  const [teclado, setTeclado] = useState(false);
  // DÓNDE ESTÁ LA Q, EN SEMITONOS DESDE C5 (JP, 2026-09-24: «que cambie nota a nota y no por
  // octava»). Las flechas ‹ › de la barra suben y bajan de a un semitono; las flechas ↑ ↓ del
  // teclado, de a una octava.
  const [octava, setOctava] = useState(0);
  const octavaRef = useRef(octava);
  octavaRef.current = octava;
  const [sonando, setSonando] = useState<Set<number>>(new Set());
  const inst = useRef<{ plugin: string; inst: InstanciaWam | null; promesa: Promise<InstanciaWam | null>; estado: string } | null>(null);
  const salida = useRef<GainNode | null>(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  useEffect(() => {
    void cargarCatalogo().then((c) => setCatalogo(c.filter((x) => x.tipo === 'instrumento')));
  }, []);

  // La instancia, cuando haga falta; si cambió el plugin, otra.
  const asegurar = (): Promise<InstanciaWam | null> => {
    const c = ctx();
    if (c.state === 'suspended') void c.resume();
    const actual = inst.current;
    if (actual && actual.plugin === cfgRef.current.plugin) return actual.promesa;
    if (actual) soltar();
    if (!salida.current) {
      salida.current = c.createGain();
      salida.current.gain.value = (cfgRef.current.volumen ?? 100) / 100;
      salida.current.connect(c.destination);
    }
    const plugin = cfgRef.current.plugin;
    setCargando(true);
    const promesa = crearPlugin(plugin, cfgRef.current.estado).then((i) => {
      if (inst.current?.promesa !== promesa) {
        i?.audioNode.destroy();
        return null;
      }
      inst.current.inst = i;
      if (i && salida.current) i.audioNode.connect(salida.current);
      setCargando(false);
      return i;
    });
    inst.current = { plugin, inst: null, promesa, estado: JSON.stringify(cfgRef.current.estado ?? null) };
    return promesa;
  };
  const soltar = () => {
    const a = inst.current;
    inst.current = null;
    if (a?.inst) {
      try {
        a.inst.audioNode.disconnect();
        a.inst.audioNode.destroy();
      } catch {
        /* nada */
      }
    }
  };
  useEffect(() => () => soltar(), []);

  // Cambió el plugin en la config: la instancia vieja se va; la nueva nace al tocar.
  // Cambió el estado (otro navegador, o una fila de caja): se le aplica.
  useEffect(() => {
    const a = inst.current;
    if (!a) return;
    if (a.plugin !== cfg.plugin) {
      soltar();
      return;
    }
    const e = JSON.stringify(cfg.estado ?? null);
    if (e !== a.estado) {
      a.estado = e;
      if (a.inst && cfg.estado != null) void a.inst.audioNode.setState(cfg.estado);
    }
  }, [cfg.plugin, cfg.estado]);
  useEffect(() => {
    salida.current?.gain.setTargetAtTime((cfg.volumen ?? 100) / 100, ctx().currentTime, 0.02);
  }, [cfg.volumen]);

  // LO QUE SUENA, al momento (el estado llega un dibujo después). En MONO, una tecla nueva
  // apaga las que sonaban —el Synth-101 se queda si no con la más aguda de las apretadas— y
  // soltar una que ya se cortó no manda nada.
  //
  // TECLA Y NOTA SON DOS COSAS (JP, 2026-09-24: «c5 debería ser el do del medio del
  // teclado»): el teclado dibujado —y el del computador— tiene sus teclas fijas, con el Do
  // central (el 60, C5) en el medio y marcado, y la TRANSPOSICIÓN (‹ › de a semitono, ↑ ↓ de a
  // octava) cambia qué nota suena en cada tecla, como en un sintetizador de verdad. `sonando`
  // guarda las TECLAS (para pintarlas) y cada una recuerda qué nota mandó.
  const sonandoRef = useRef<Map<number, number>>(new Map());
  const midi = (bytes: number[]) =>
    inst.current?.inst?.audioNode.scheduleEvents({ type: 'wam-midi', time: ctx().currentTime, data: { bytes } });
  const encender = (tecla: number, velocidad = 100) => {
    const n = Math.max(0, Math.min(127, tecla + octavaRef.current));
    const mono = (cfgRef.current.voces || 'mono') === 'mono';
    const s = sonandoRef.current;
    if (mono) {
      for (const [t, m] of Array.from(s)) {
        if (t === tecla) continue;
        midi([0x80, m, 0]);
        canal.sonido({ que: 'nota_off', id: `t${t}` });
        s.delete(t);
      }
    }
    s.set(tecla, n);
    // Los demás que miran la pizarrita la oyen (sonidoVivo.ts).
    canal.sonido({ que: 'nota', n, v: velocidad, id: `t${tecla}` });
    void asegurar().then((i) => i?.audioNode.scheduleEvents({ type: 'wam-midi', time: ctx().currentTime, data: { bytes: [0x90, n, velocidad] } }));
    setSonando(new Set(s.keys()));
  };
  const apagar = (tecla: number) => {
    const s = sonandoRef.current;
    const n = s.get(tecla);
    if (n === undefined) return;
    s.delete(tecla);
    midi([0x80, n, 0]);
    canal.sonido({ que: 'nota_off', id: `t${tecla}` });
    setSonando(new Set(s.keys()));
  };

  // LO QUE TOCAN LOS DEMÁS en este mismo instrumento suena acá, con este plugin.
  useEffect(() => {
    const ajenas = new Map<string, number>();
    const dejar = canal.escucharSonido((x) => {
      const k = `${x.pid}:${x.id}`;
      if (x.que === 'nota' && x.n !== undefined && x.id) {
        ajenas.set(k, x.n);
        const n = x.n;
        const v = x.v ?? 100;
        void asegurar().then((i) => i?.audioNode.scheduleEvents({ type: 'wam-midi', time: ctx().currentTime, data: { bytes: [0x90, n, v] } }));
      } else if (x.que === 'nota_off' && x.id) {
        const n = ajenas.get(k);
        ajenas.delete(k);
        if (n !== undefined) midi([0x80, n, 0]);
      } else if (x.que === 'rueda' && x.cual && x.r !== undefined) {
        aplicarRuedaRef.current(x.cual, x.r);
      }
    });
    return () => {
      dejar();
      for (const n of ajenas.values()) midi([0x80, n, 0]);
    };
  }, [idea]);

  // LAS RUEDAS (como las de un Korg X5D, a la izquierda del teclado). La de PITCH vuelve al
  // centro al soltarla; la de MODULACIÓN se queda donde se la deja. Mandan el MIDI de siempre
  // (pitch bend y CC 1) y, si el catálogo lo dice, mueven un parámetro del plugin.
  const ruedas = catalogo.find((c) => c.id === (cfg.plugin === 'sampler' ? 'wirwir' : cfg.plugin))?.ruedas;
  const [pitch, setPitch] = useState(0); // -1..1
  const [mod, setMod] = useState(0); // 0..1
  const [presion, setPresion] = useState(0); // 0..1, vuelve a 0 al soltarla
  // Mover una rueda acá: suena acá y, con freno, en los demás que miran (sonidoVivo.ts).
  const ruedaEnvio = useRef<{ ultimo: number; reloj: number | null; pend: Map<string, number> }>({ ultimo: 0, reloj: null, pend: new Map() });
  const moverRueda = (cual: 'pitch' | 'mod' | 'presion', v: number) => {
    aplicarRueda(cual, v);
    const e = ruedaEnvio.current;
    e.pend.set(cual, v);
    const salir = () => {
      e.reloj = null;
      e.ultimo = Date.now();
      for (const [c, r] of e.pend) canal.sonido({ que: 'rueda', cual: c as 'pitch' | 'mod' | 'presion', r });
      e.pend.clear();
    };
    const falta = 40 - (Date.now() - e.ultimo);
    if (falta <= 0) salir();
    else if (e.reloj === null) e.reloj = window.setTimeout(salir, falta);
  };
  const aplicarRueda = (cual: 'pitch' | 'mod' | 'presion', v: number) => {
    if (cual === 'pitch') {
      setPitch(v);
      const b = Math.max(0, Math.min(16383, Math.round((v + 1) * 8191.5)));
      midi([0xe0, b & 0x7f, b >> 7]);
    } else if (cual === 'presion') {
      // el aftertouch del canal (2026-12-01)
      setPresion(v);
      midi([0xd0, Math.round(v * 127)]);
    } else {
      setMod(v);
      midi([0xb0, 1, Math.round(v * 127)]);
    }
    const r = ruedas?.[cual];
    const nodo = inst.current?.inst?.audioNode as unknown as { setParameterValues?: (p: Record<string, { id: string; value: number; normalized: boolean }>) => Promise<void> } | undefined;
    if (r?.param && nodo?.setParameterValues) {
      const min = r.min ?? 0;
      const max = r.max ?? 1;
      const valor = cual === 'pitch' ? min + ((v + 1) / 2) * (max - min) : min + v * (max - min);
      void nodo.setParameterValues({ [r.param]: { id: r.param, value: valor, normalized: false } });
    }
  };
  const aplicarRuedaRef = useRef(aplicarRueda);
  aplicarRuedaRef.current = aplicarRueda;
  const encenderRef = useRef(encender);
  encenderRef.current = encender;
  const apagarRef = useRef(apagar);
  apagarRef.current = apagar;

  // EL TECLADO DEL COMPUTADOR, mientras esté encendido. Escucha antes que nadie (captura
  // en window) y se queda con las teclas que son notas, para que no disparen los atajos
  // del tablero (T = texto, D = dibujo…). No mira lo que se escribe en un campo.
  useEffect(() => {
    if (!teclado) return;
    const apretadas = new Map<string, number>();
    const escribiendo = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      // (El número de patrón de una caja también usa ↑ ↓: con él elegido, no es del piano.)
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable || !!el.closest?.('.cr_patron_num'));
    };
    const abajo = (e: KeyboardEvent) => {
      if (escribiendo(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOctava((o) => Math.max(-36, Math.min(36, o + (e.code === 'ArrowUp' ? 12 : -12))));
        return;
      }
      const k = TECLAS[e.code];
      if (k === undefined) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || apretadas.has(e.code)) return;
      const n = BASE + k; // la TECLA (la transposición la suma `encender`)
      apretadas.set(e.code, n);
      encenderRef.current(n);
    };
    const arriba = (e: KeyboardEvent) => {
      const n = apretadas.get(e.code);
      if (n === undefined) return;
      apretadas.delete(e.code);
      e.preventDefault();
      e.stopImmediatePropagation();
      apagarRef.current(n);
    };
    window.addEventListener('keydown', abajo, true);
    window.addEventListener('keyup', arriba, true);
    return () => {
      window.removeEventListener('keydown', abajo, true);
      window.removeEventListener('keyup', arriba, true);
      for (const n of apretadas.values()) apagarRef.current(n);
    };
  }, [teclado]);

  // UN TECLADO MIDI (Web MIDI), también mientras el teclado esté encendido: las notas de
  // cualquier entrada van al plugin tal cual (con su velocidad).
  useEffect(() => {
    if (!teclado) return;
    const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };
    if (!nav.requestMIDIAccess) return;
    let acceso: MIDIAccess | null = null;
    const alMensaje = (ev: Event) => {
      const d = (ev as MIDIMessageEvent).data;
      // (2026-12-01: los de dos bytes —aftertouch del canal, cambio de programa— también pasan)
      if (!d || d.length < 2) return;
      const tipo = d[0] & 0xf0;
      if (tipo === 0x90 && d.length >= 3 && d[2] > 0) encenderRef.current(d[1], d[2]);
      else if (tipo === 0x80 || (tipo === 0x90 && d[2] === 0)) apagarRef.current(d[1]);
      else {
        // el aftertouch de una nota va a la nota que suena (la tecla más la transposición)
        const bytes = tipo === 0xd0 || tipo === 0xc0 ? [d[0], d[1]] : [d[0], tipo === 0xa0 ? Math.max(0, Math.min(127, d[1] + octavaRef.current)) : d[1], d[2] ?? 0];
        void asegurar().then((i) => i?.audioNode.scheduleEvents({ type: 'wam-midi', time: ctx().currentTime, data: { bytes } }));
      }
    };
    nav
      .requestMIDIAccess()
      .then((a) => {
        acceso = a;
        a.inputs.forEach((i) => i.addEventListener('midimessage', alMensaje));
      })
      .catch(() => undefined);
    return () => {
      acceso?.inputs.forEach((i) => i.removeEventListener('midimessage', alMensaje));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teclado]);

  const panel = () => {
    void asegurar().then((i) => {
      if (!i) return;
      const nombre = catalogo.find((c) => c.id === cfgRef.current.plugin)?.nombre || cfgRef.current.plugin;
      abrirPlugin({
        titulo: titulo ? `${nombre} — ${titulo}` : nombre,
        inst: i,
        guardar: puedeTocar
          ? (estado) => {
              if (inst.current) inst.current.estado = JSON.stringify(estado ?? null);
              guardar({ ...cfgRef.current, estado });
            }
          : undefined,
      });
    });
  };

  // La tecla que está bajo el puntero (las negras se dibujan con ::before, así que se
  // mira el elemento que recibe el puntero y su `data-nota`).
  const arrastre = useRef<number | null>(null);
  const teclaEn = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const t = el?.closest?.('.in_tecla') as HTMLElement | null;
    const n = t ? Number(t.dataset.nota) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const soltarArrastre = () => {
    if (arrastre.current !== null) apagar(arrastre.current);
    arrastre.current = null;
  };

  // El nombre de la ventana: el propio, o el del sintetizador que tiene puesto.
  const nombre = titulo || catalogo.find((c) => c.id === cfg.plugin)?.nombre || tr('tipoInstrumento', 'instrumento');

  // EL TECLADO DIBUJADO: tantas blancas como entren a lo ancho. Arranca en un Do, de
  // modo que la octava de la Q quede en el primer tercio (con la octava elegida).
  const pianoRef = useRef<HTMLDivElement>(null);
  const [anchoPiano, setAnchoPiano] = useState(0);
  const [anchoBlanca, setAnchoBlanca] = useState(ANCHO_BLANCA);
  useEffect(() => {
    const el = pianoRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // El ancho de una blanca lo puede fijar el tema (perilla `--pz-tecla-blanca`, en px).
    const medir = () => {
      const t = parseFloat(getComputedStyle(el).getPropertyValue('--pz-tecla-blanca'));
      setAnchoBlanca(t > 4 ? t : ANCHO_BLANCA);
      setAnchoPiano(el.clientWidth);
    };
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    medir();
    return () => ro.disconnect();
  }, []);
  const blancas = Math.max(8, Math.floor((anchoPiano || 15 * anchoBlanca) / anchoBlanca));
  const octavasDibujadas = blancas / 7;
  // El Do central (60) en el medio del teclado dibujado.
  const desde = Math.max(12, 60 - 12 * Math.floor(octavasDibujadas / 2));
  const notas: number[] = [];
  for (let n = desde, b = 0; n <= 127 && b < blancas; n += 1) {
    if (!NEGRAS.has(n % 12)) b += 1;
    notas.push(n);
  }

  return (
    // EL PIANO ES SU PROPIA VENTANA: su marco, su barra con el nombre y sus botones, igual
    // en todos los temas (como el PizarrAmp, que trae su piel). La barra va por encima de la
    // tapa; lo vacío de ella deja pasar el puntero a la tapa, así se arrastra de ahí.
    <div className={`instrumento ${ventanaPropia ? 'in_ventana' : 'caja_ritmos in_rustico'}${teclado ? ' in_teclado_on' : ''}`}>
      {/* UNA SOLA FILA (JP): el nombre, el sintetizador, el panel, el teclado, la octava
          y, a la derecha, minimizar y cerrar. */}
      <div className="cr_barra in_barra">
        <NombreVentana nombre={nombre} />
        <select
          className="in_plugin"
          value={cfg.plugin}
          disabled={!puedeTocar}
          onChange={(e) => guardar({ plugin: e.target.value, voces: cfg.voces, volumen: cfg.volumen })}
          title={tr('tipoInstrumento', 'instrumento')}
        >
          {catalogo.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
          {!catalogo.some((c) => c.id === cfg.plugin) && <option value={cfg.plugin}>{cfg.plugin}</option>}
        </select>
        {/* Solo lectura: el panel del instrumento no se abre (JP, 2026-09-24); se toca igual. */}
        {puedeTocar && (
        <button type="button" className={`in_boton${cargando ? ' cr_cargando' : ''}`} title={cargando ? tr('instr_cargando', 'Cargando el instrumento…') : tr('instr_panel', 'Abrir el panel del instrumento')} onClick={panel}>
          <i className={`bi ${cargando ? 'bi-hourglass-split' : 'bi-window'}`}></i>
        </button>
        )}
        <button
          type="button"
          className={`in_boton${teclado ? ' in_on' : ''}`}
          title={tr('instr_teclado', 'Tocar con el teclado (Z–M y Q–U, como en FL; flechas arriba y abajo cambian la octava)')}
          onClick={() => {
            if (!teclado) void asegurar();
            setTeclado((t) => !t);
          }}
        >
          <i className="bi bi-keyboard"></i>
        </button>
        <Perilla
          valor={cfg.volumen ?? 100}
          min={0}
          max={100}
          defecto={100}
          alternar={0}
          disabled={!puedeTocar}
          clase="cr_vol_caja in_vol"
          titulo={tr('instr_volumen', 'Volumen del instrumento')}
          texto={(v) => `${v}%`}
          alCambiar={(v) => guardar({ ...cfgRef.current, volumen: v })}
        />
        <button
          type="button"
          className={`in_boton in_voces${(cfg.voces || 'mono') === 'poli' ? ' in_on' : ''}`}
          disabled={!puedeTocar}
          title={tr('instr_voces', 'Mono: una tecla nueva corta la que suena · Poli: se enciman')}
          onClick={() => guardar({ ...cfg, voces: (cfg.voces || 'mono') === 'mono' ? 'poli' : 'mono' })}
        >
          {(cfg.voces || 'mono') === 'mono' ? 'MONO' : 'POLI'}
        </button>
        {/* LA OCTAVA (JP preguntó si «C5» se apretaba): dónde queda la fila de la Q del
            teclado y el teclado dibujado. Se cambia con las flechas del teclado o con estas. */}
        <span className="in_octavas" title={tr('instr_tono', 'La nota que suena en el Do central: ‹ › de a un semitono; las flechas ↑ ↓ del teclado, de a una octava')}>
          <button type="button" className="in_boton in_oct" onClick={() => setOctava((o) => Math.max(-36, o - 1))} disabled={octava <= -36}>
            <i className="bi bi-chevron-left"></i>
          </button>
          <span className="in_octava">{nombreNota(60 + octava)}</span>
          <button type="button" className="in_boton in_oct" onClick={() => setOctava((o) => Math.min(36, o + 1))} disabled={octava >= 36}>
            <i className="bi bi-chevron-right"></i>
          </button>
        </span>
        {ventanaPropia && <BotonesVentana alMinimizar={alMinimizar} alCerrar={alCerrar} minDeHoja={deHoja} />}
      </div>
      <div className="in_cuerpo">
      {ruedas?.pitch && (
      <Rueda
        tipo="pitch"
        valor={pitch}
        titulo={tr('instr_pitch', 'Pitch (vuelve al centro al soltarla)')}
        sinEfecto={!ruedas?.pitch}
        alMover={(v) => moverRueda('pitch', v)}
        alSoltar={() => moverRueda('pitch', 0)}
        alEmpezar={() => void asegurar()}
      />
      )}
      {ruedas?.mod && (
      <Rueda
        tipo="mod"
        valor={mod}
        titulo={tr('instr_mod', 'Modulación')}
        sinEfecto={!ruedas?.mod}
        alMover={(v) => moverRueda('mod', v)}
        alEmpezar={() => void asegurar()}
      />
      )}
      {ruedas?.presion && (
      <Rueda
        tipo="presion"
        valor={presion}
        titulo={tr('instr_presion', 'Presión (aftertouch; vuelve a cero al soltarla)')}
        sinEfecto={!ruedas?.presion}
        alMover={(v) => moverRueda('presion', v)}
        alSoltar={() => moverRueda('presion', 0)}
        alEmpezar={() => void asegurar()}
      />
      )}
      <div
        ref={pianoRef}
        style={{ height: altoPiano || ALTO_PIANO }}
        className="in_piano"
        // GLISSANDO: con el botón apretado, pasar por encima de otra tecla la toca (y
        // suelta la anterior), como en un teclado de verdad. La captura queda en el
        // teclado entero y la tecla se busca bajo el puntero en cada movimiento.
        onPointerDown={(e) => {
          const n = teclaEn(e.clientX, e.clientY);
          if (n === null) return;
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          arrastre.current = n;
          encender(n);
        }}
        onPointerMove={(e) => {
          if (arrastre.current === null) return;
          const n = teclaEn(e.clientX, e.clientY);
          if (n === null || n === arrastre.current) return;
          apagar(arrastre.current);
          arrastre.current = n;
          encender(n);
        }}
        onPointerUp={soltarArrastre}
        onPointerCancel={soltarArrastre}
      >
        {notas.map((n) => {
          const negra = NEGRAS.has(n % 12);
          // El Do central lleva su marca (y el nombre de lo que suena ahí).
          return (
            <span
              key={n}
              data-nota={n}
              className={`in_tecla${negra ? ' in_negra' : ''}${sonando.has(n) ? ' in_sonando' : ''}${n === 60 ? ' in_do_central' : ''}`}
              title={n === 60 ? nombreNota(60 + octava) : undefined}
            />
          );
        })}
      </div>
      </div>
    </div>
  );
}

// UNA RUEDA (pitch o modulación): se arrastra hacia arriba o hacia abajo. La de pitch va de
// -1 a 1 con el centro marcado; la de modulación, de 0 a 1.
function Rueda({
  tipo,
  valor,
  titulo,
  sinEfecto,
  alMover,
  alSoltar,
  alEmpezar,
}: {
  tipo: 'pitch' | 'mod' | 'presion';
  valor: number;
  titulo: string;
  sinEfecto: boolean;
  alMover: (v: number) => void;
  alSoltar?: () => void;
  alEmpezar?: () => void;
}) {
  const gesto = useRef<{ y: number; alto: number; desde: number } | null>(null);
  const min = tipo === 'pitch' ? -1 : 0;
  const acotar = (v: number) => Math.max(min, Math.min(1, v));
  // Dónde va la marca, de 0 (abajo) a 1 (arriba).
  const alto01 = tipo === 'pitch' ? (valor + 1) / 2 : valor;
  return (
    <span
      className={`in_rueda in_rueda_${tipo}${sinEfecto ? ' in_rueda_sin' : ''}`}
      title={sinEfecto ? `${titulo} — ${tr('instr_rueda_sin', 'este sintetizador no la usa (manda el MIDI igual)')}` : titulo}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* sin captura */
        }
        alEmpezar?.();
        gesto.current = { y: e.clientY, alto: e.currentTarget.clientHeight || 60, desde: valor };
      }}
      onPointerMove={(e) => {
        const g = gesto.current;
        if (!g) return;
        const d = ((g.y - e.clientY) / g.alto) * (1 - min);
        alMover(acotar(g.desde + d));
      }}
      onPointerUp={() => {
        gesto.current = null;
        alSoltar?.();
      }}
      onPointerCancel={() => {
        gesto.current = null;
        alSoltar?.();
      }}
      onDoubleClick={() => alMover(tipo === 'pitch' ? 0 : 0)}
    >
      <span className="in_rueda_estrias" style={{ backgroundPositionY: `${-alto01 * 40}px` }} />
      <span className="in_rueda_marca" style={{ bottom: `calc(${alto01 * 100}% - 2px)` }} />
    </span>
  );
}
