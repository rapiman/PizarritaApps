// EL MOTOR DE LA CAJA DE RITMOS.
//
// Un secuenciador de pasos sobre Web Audio. No usa elementos <audio>: con ellos el
// tempo tiembla (cada play() tarda lo que tarde) y dos golpes seguidos del mismo
// sonido se pisan. Acá cada archivo se decodifica UNA vez a un AudioBuffer y cada
// golpe es un BufferSource nuevo agendado con precisión de muestra.
//
// EL RELOJ ES EL DE AUDIO, NO EL DEL NAVEGADOR. Un setInterval corto (25 ms) mira
// cuánto falta y agenda por adelantado todo lo que cae dentro de una ventana de
// 100 ms; así un tirón del hilo principal no se oye —los golpes ya estaban en la
// cola del audio— y el tempo no depende de que el timer sea puntual. Es el esquema
// clásico («A tale of two clocks»).
//
// LA CUENTA NO SE REINICIA. Cada fila puede ser más corta que la caja (su `largo`,
// como el último paso de la 909 por pista), y para que dos filas de distinto largo
// se crucen en polirritmia hace falta un contador que corra sin volver a cero: cada
// fila mira `n % largo`, la lucecita mira `n % pasos`.

import { avisoAtrasoDefinido } from '../comun/islas';
import { ctx } from '../audio/contextoAudio';
import { Mezcla, limpiarMezcla, type ConfigMezcla } from '../audio/mezcla';
import { avisarTempo, crearPlugin, type InstanciaWam } from '../audio/wam';
import { acomodar, aprenderParams, paramsDe, tieneCurvas, valorAuto } from '../audio/autoPlugin';
import { pistaDeLlave } from './autoCaja';

export * from './ritmoConfig';
import { VUELTAS_SIN_PATRONES, REP_DEFECTO, azar01, RITMO_DEFECTO, PASOS_MAX_ROLLO, golpeEn, sostiene, DESFASE_MAX_PCT, NOTA_RAIZ, duracionPaso, duracionVuelta, hashTexto, paneo, corrimiento, vaiven } from './ritmoConfig';
import type { AzarVivo, ConfigAzar, ConfigRitmo, FilaRitmo, Golpe, PatronCaja } from './ritmoConfig';

// Lo vivo de una fila instrumento: su instancia del plugin y su volumen y pan (que en
// una fila de audio van en cada golpe, y acá, como el plugin suena todo el tiempo, en
// una cadena fija).
interface VozInstrumento {
  plugin: string;
  estado: string;
  inst: InstanciaWam | null;
  listo: Promise<void>;
  gan: GainNode;
  pan: StereoPannerNode | null;
  destino: AudioNode | null;
  // el último tempo que se le avisó (`avisarTempo`: el sampler propio estira a ese tempo)
  tempo: number;
}

function nota(inst: InstanciaWam | null, cuando: number, n: number, velocidad: number, dura: number): void {
  if (!inst) return;
  const v = Math.max(1, Math.min(127, Math.round(velocidad)));
  inst.audioNode.scheduleEvents(
    { type: 'wam-midi', time: cuando, data: { bytes: [0x90, n, v] } },
    { type: 'wam-midi', time: cuando + Math.max(0.01, dura), data: { bytes: [0x80, n, 0] } },
  );
}

function callar(inst: InstanciaWam | null): void {
  if (!inst) return;
  try {
    inst.audioNode.clearEvents();
    const t = ctx().currentTime;
    // «All notes off» y, por si el plugin no lo entiende, la raíz apagada.
    inst.audioNode.scheduleEvents(
      { type: 'wam-midi', time: t, data: { bytes: [0xe0, 0, 64] } },
      { type: 'wam-midi', time: t, data: { bytes: [0xb0, 123, 0] } },
      { type: 'wam-midi', time: t, data: { bytes: [0x80, NOTA_RAIZ, 0] } },
    );
  } catch {
    /* ya no está */
  }
}

// su mixer y los plugins WAM.
export { ctx };
import { estirado, invertido } from '../audio/estirar';

// Los archivos decodificados, compartidos entre todas las cajas de la página: el
// mismo bombo en dos cajas se baja y se decodifica una sola vez.
const buffers = new Map<string, Promise<AudioBuffer | null>>();
export function cargarSonido(src: string): Promise<AudioBuffer | null> {
  let p = buffers.get(src);
  if (!p) {
    p = fetch(src)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((datos) => ctx().decodeAudioData(datos))
      .catch(() => null);
    buffers.set(src, p);
  }
  return p;
}
const listos = new Map<string, AudioBuffer>();
function bufferListo(src: string): AudioBuffer | undefined {
  const b = listos.get(src);
  if (b) return b;
  void cargarSonido(src).then((ab) => {
    if (ab) listos.set(src, ab);
  });
  return undefined;
}

// EL AVISO DE ATRASO (2026-09-24, último paso de los instrumentos): si el reloj llega a
// agendar un paso cuando su momento YA PASÓ, ese golpe sale tarde —se oye—. Tres atrasos en
// ocho segundos (con la pestaña a la vista: escondida, el navegador frena los timers a
// propósito) dicen que el equipo no alcanza; se avisa una vez, y no otra vez en cinco minutos.
// Quién avisa y cómo lo pone la página (`alAtrasarse`, en main.tsx).
let avisoAtraso: (() => void) | null = avisoAtrasoDefinido();
export function alAtrasarse(f: () => void): void {
  avisoAtraso = f;
}
const atrasos: number[] = [];
let ultimoAvisoAtraso = -Infinity;
function anotarAtraso(): void {
  if (typeof document !== 'undefined' && document.hidden) return;
  const ahora = performance.now();
  atrasos.push(ahora);
  while (atrasos.length > 0 && ahora - atrasos[0] > 8000) atrasos.shift();
  if (atrasos.length >= 3 && ahora - ultimoAvisoAtraso > 5 * 60 * 1000) {
    ultimoAvisoAtraso = ahora;
    atrasos.length = 0;
    avisoAtraso?.();
  }
}

const RELOJ_MS = 25; // cada cuánto mira el timer
// Cuánto agenda por adelantado. En Firefox más (2026-10-23): se traba más seguido y con
// 0,1 s los pasos se le atrasaban; a cambio, lo que se cambia mientras suena tarda más en oírse.
const VENTANA_S = typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent) ? 0.3 : 0.1;
const ATRASO_MAX_S = 0.03; // un paso más atrasado que esto no se toca (ver agendar)
// CON LA PESTAÑA ESCONDIDA (2026-10-26) el navegador frena los timers a uno por segundo (salvo
// que la pestaña esté sonando: el mp3 y el video se graban en silencio). Con 0,1 s de adelanto
// casi todos los pasos llegaban tarde y se saltaban; escondida se agenda 1,5 s por adelantado.
const VENTANA_OCULTA_S = 1.5;
const CORTE_S = 0.005; // un corte «seco» baja en 5 ms, para que no haga clic

// Un golpe vivo: la fuente y su ganancia, para poder cortarlo.
interface Voz {
  fuente: AudioBufferSourceNode;
  gan: GainNode;
  fila?: string; // de qué fila es (para doblarla con su curva de pitch)
  base?: number; // su velocidad sin el pitch de la curva
}

function cortar(v: Voz, cuando: number, colaMs: number): void {
  const c = ctx();
  const dur = Math.max(CORTE_S, colaMs / 1000);
  try {
    v.gan.gain.cancelScheduledValues(cuando);
    v.gan.gain.setValueAtTime(v.gan.gain.value, cuando);
    v.gan.gain.linearRampToValueAtTime(0, cuando + dur);
    v.fuente.stop(cuando + dur + 0.01);
  } catch {
    /* ya terminó */
  }
  void c;
}

function sonar(
  buffer: AudioBuffer,
  cuando: number,
  volumen: number,
  loop: boolean,
  salida?: AudioNode,
  pan = 0,
): Voz {
  const c = ctx();
  const fuente = c.createBufferSource();
  fuente.buffer = buffer;
  fuente.loop = loop;
  const gan = c.createGain();
  gan.gain.value = volumen;
  const destino = salida || c.destination;
  // EL PANEO va DESPUÉS de la ganancia y solo si hace falta: `cortar` trabaja sobre
  // `gan`, así que la cadena de apagado no se entera. Centrado no se crea el nodo
  // (un nodo por golpe que no hace nada es trabajo al pedo), y si el navegador no
  // tiene `createStereoPanner` el sonido sale igual, centrado.
  if (pan !== 0 && typeof c.createStereoPanner === 'function') {
    const p = c.createStereoPanner();
    p.pan.value = Math.min(1, Math.max(-1, pan / 100));
    fuente.connect(gan).connect(p).connect(destino);
  } else {
    fuente.connect(gan).connect(destino);
  }
  fuente.start(cuando);
  return { fuente, gan };
}

// LO QUE SUENA, PARA LOS DEMÁS (sonidoVivo.ts, 2026-09-25). Quien tiene el motor le pone
// `alSonar` y el motor avisa lo que empezó a sonar por un gesto de acá: play, stop, un golpe,
// una nota. `silencio` > 0 calla el aviso: lo que llega de otro, lo que arranca solo porque
// sigue a un video, y lo que el propio motor hace por dentro (parar antes de arrancar).
export type AvisoSonido = { que: 'play' | 'parar' | 'golpe' | 'nota' | 'nota_off' | 'nota_ya'; t?: number; fila?: string; n?: number; v?: number; id?: string; s?: number };
type ConAviso = { alSonar: ((a: AvisoSonido) => void) | null; silencio: number };
function avisarSonido(m: ConAviso, a: AvisoSonido): void {
  if (m.alSonar && m.silencio === 0) m.alSonar(a);
}
/** Hace algo con el motor sin avisar a los demás. */
export function sinAvisar<T>(m: { silencio: number }, f: () => T): T {
  m.silencio++;
  try {
    return f();
  } finally {
    m.silencio--;
  }
}
let proximaNota = 1;

export class MotorRitmo {
  alSonar: ((a: AvisoSonido) => void) | null = null;
  silencio = 0;
  private cfg: ConfigRitmo = RITMO_DEFECTO;
  private filas: FilaRitmo[] = [];
  private timer: number | null = null;
  private n = 0; // el contador que no vuelve a cero
  private proximo = 0; // instante (reloj de audio) del próximo paso
  private avisos: number[] = [];
  private vivos = new Set<Voz>();
  // LA CURVA DE PITCH: lo último mandado por fila (para no repetir) y el rango ya avisado al
  // instrumento (RPN 0, «pitch bend sensitivity»).
  private pitchActual = new Map<string, number>();
  private rangoAvisado = new Map<string, number>();
  // La última voz de cada fila (para mono y sostenido) y de cada grupo de corte.
  private ultimaDeFila = new Map<string, Voz>();
  // Hasta cuándo (reloj de audio) suena lo último de cada fila «entero».
  private enteroHasta = new Map<string, number>();
  private ultimaDeGrupo = new Map<number, Voz>();
  // Hasta qué paso (exclusive) una fila sostenida no vuelve a disparar.
  private sostenidoHasta = new Map<string, number>();
  // A quién avisarle qué paso está sonando (para la lucecita). Llega el paso YA
  // CONTADO DE LA CAJA (n % pasos) y, además, el contador CRUDO: una fila con largo
  // más corto da la vuelta antes, así que el paso que le corresponde a ELLA es
  // `crudo % su largo` y no el de la caja (2026-09-17).
  alPaso: ((paso: number, crudo: number) => void) | null = null;
  // A quién avisarle que una fila de sonido arrancó (la llave, el instante en el reloj de audio
  // y cuánto va a durar): la caja simple del taller muestra arriba el video de esa fila mientras
  // suena (2026-10-08).
  alDisparo: ((llave: string, t: number, dura: number) => void) | null = null;

  get sonando(): boolean {
    return this.timer !== null;
  }

  // EL MODO SONG (la playlist de patrones, como en FL): en vez de las filas del patrón a la
  // vista, en cada paso suenan las de los bloques que lo cubren, cada una en su paso dentro
  // del bloque (`n - inicio`). La canción da la vuelta al terminar el último bloque. `null`
  // = modo PAT (el patrón a la vista, como siempre).
  private cancion: { bloques: { inicio: number; largo: number; filas: FilaRitmo[] }[]; total: number } | null = null;
  ponerCancion(bloques: { inicio: number; largo: number; filas: FilaRitmo[] }[] | null): void {
    if (!bloques || bloques.length === 0) {
      this.cancion = null;
      this.volverAPerillas();
      return;
    }
    const total = Math.max(1, ...bloques.map((b) => b.inicio + b.largo));
    this.cancion = { bloques, total };
    for (const b of bloques) for (const f of b.filas) if (f.src) bufferListo(f.src);
  }
  // LAS CURVAS DE LA CANCIÓN (2026-11-23, autoCaja.ts): el volumen y el paneo de cada fila, el
  // master, y los parámetros de los plugins (instrumentos y efectos), a lo largo de la playlist. Se miran en cada paso de la canción (`golpear`). Una fila de sonido los
  // toma en cada golpe (`volDe`, `panDe`): un sonido largo ya disparado no cambia por el camino.
  // Una fila instrumento suena todo el tiempo, así que su ganancia y su paneo van de este paso al
  // siguiente en rampa. En PAT, y al parar, vuelve a mandar la perilla (`volverAPerillas`).
  private autoVivo = new Map<string, { v: number | null; p: number | null }>();
  // Los plugins que una curva está moviendo, con el estado que tienen guardado: al volver a las
  // perillas se les repone. Y lo último que se le mandó a cada uno, para no repetirlo.
  private autoPlugins = new Map<InstanciaWam, unknown>();
  private mandado = new WeakMap<InstanciaWam, Map<string, number>>();
  private masterLlevado = false;
  private aplicarAuto(nn: number, cuando: number, dur: number): void {
    const auto = this.cfg.auto || {};
    const antes = this.autoVivo;
    this.autoVivo = new Map();
    // Cada compás se manda todo de nuevo: una perilla movida a mano vuelve a su curva.
    const todo = nn % 16 === 0;
    // Los canales con curva, y los que alguien lleva en la mano grabando (`ponerMano`): ahí
    // manda la mano y no la curva.
    const llaves = new Set(Object.keys(auto));
    for (const k of this.mano.keys()) llaves.add(k.slice(0, k.lastIndexOf('|')));
    for (const llave of llaves) {
      const c = auto[llave] || {};
      const mv = this.mano.get(llave + '|v');
      const mp = this.mano.get(llave + '|p');
      const v = mv !== undefined ? mv : valorAuto(c.v, nn);
      const p = mp !== undefined ? mp : valorAuto(c.p, nn);
      const v1 = mv !== undefined ? mv : valorAuto(c.v, nn + 1);
      const p1 = mp !== undefined ? mp : valorAuto(c.p, nn + 1);
      // El master o una pista del mixer: su fader y su paneo.
      const canal = llave === 'master' ? 'master' : pistaDeLlave(llave);
      if (canal !== null) {
        if (v !== null) this.mezcla().llevar(canal, 'v', v, v1 ?? v, cuando, dur);
        if (p !== null) this.mezcla().llevar(canal, 'p', p, p1 ?? p, cuando, dur);
        if (v !== null || p !== null) this.masterLlevado = true;
        continue;
      }
      const voz = this.voces.get(llave);
      const f = voz ? this.filas.find((x) => x.llave === llave) : undefined;
      if (c.i && voz?.inst && f?.instrumento) this.mandarCurvas(voz.inst, f.instrumento.plugin, f.instrumento.estado, c.i, nn, cuando, dur, todo);
      if (v === null && p === null) continue;
      this.autoVivo.set(llave, { v, p });
      if (!voz) continue;
      const propio = (f?.instrumento?.volumen ?? 100) / 100;
      try {
        if (v !== null) {
          voz.gan.gain.setValueAtTime((v / 100) * propio, cuando);
          voz.gan.gain.linearRampToValueAtTime(((v1 ?? v) / 100) * propio, cuando + dur);
        }
        if (p !== null && voz.pan) {
          voz.pan.pan.setValueAtTime(Math.min(1, Math.max(-1, p / 100)), cuando);
          voz.pan.pan.linearRampToValueAtTime(Math.min(1, Math.max(-1, (p1 ?? p) / 100)), cuando + dur);
        }
      } catch {
        /* la voz se fue */
      }
    }
    // Una curva que se borró mientras sonaba: su fila vuelve a la perilla.
    for (const llave of antes.keys()) if (!this.autoVivo.has(llave)) this.perillaDe(llave);
    // LOS EFECTOS del mixer: sus curvas viven en la ranura del plugin (`Ranura.auto`, en pasos).
    const mx = this.cfg.mixer;
    const canales: [number | 'master', (typeof mx.master)['efectos']][] = [['master', mx.master.efectos]];
    for (const k of Object.keys(mx.pistas)) canales.push([Number(k), mx.pistas[k].efectos]);
    for (const [llave, efectos] of canales) {
      for (let i = 0; i < efectos.length; i += 1) {
        const r = efectos[i];
        if (!tieneCurvas(r) || !r?.auto) continue;
        const inst = this.mezcla().instancia(llave, i);
        if (inst) this.mandarCurvas(inst, r.plugin, r.estado, r.auto, nn, cuando, dur, todo);
      }
    }
  }
  // Lo que valen las curvas de un plugin en este paso, mandado a su instancia. Cuatro veces por
  // paso, para que un barrido no suene a escalones; lo que no tiene valores intermedios, una.
  private mandarCurvas(inst: InstanciaWam, plugin: string, estado: unknown, curvas: Record<string, [number, number][]>, nn: number, cuando: number, dur: number, todo: boolean): void {
    const sabe = paramsDe(plugin);
    if (!sabe) void aprenderParams(plugin, inst);
    this.autoPlugins.set(inst, estado);
    let antes = this.mandado.get(inst);
    if (!antes || todo) {
      antes = new Map();
      this.mandado.set(inst, antes);
    }
    const eventos: { type: string; time: number; data: unknown }[] = [];
    const enMano = this.manoPlugin.get(inst);
    for (const id of Object.keys(curvas)) {
      if (enMano?.has(id)) continue;
      const info = sabe?.find((x) => x.id === id) || null;
      const veces = info && info.forma === 'escalon' ? 1 : 4;
      for (let k = 0; k < veces; k += 1) {
        const crudo = valorAuto(curvas[id], nn + k / veces, info?.forma);
        if (crudo === null) break;
        const v = acomodar(info, crudo);
        if (antes.get(id) === v) continue;
        antes.set(id, v);
        eventos.push({ type: 'wam-automation', time: cuando + (k * dur) / veces, data: { id, value: v, normalized: false } });
      }
    }
    if (!eventos.length) return;
    try {
      inst.audioNode.scheduleEvents(...eventos);
    } catch {
      /* el plugin se fue */
    }
  }
  // LA MANO (grabarCurvas.ts): mientras alguien graba el movimiento de una perilla, ese canal
  // suena con lo que dice la mano. `llave|v` o `llave|p` → valor. Se oye al tiro en una fila
  // instrumento y en el mixer; en una fila de sonido, desde el próximo golpe.
  private mano = new Map<string, number>();
  ponerMano(llave: string, que: 'v' | 'p', valor: number): void {
    this.mano.set(`${llave}|${que}`, valor);
    const ahora = ctx().currentTime;
    const canal = llave === 'master' ? 'master' : pistaDeLlave(llave);
    if (canal !== null) {
      this.mezcla().llevar(canal, que, valor, valor, ahora, 0.02);
      this.masterLlevado = true;
      return;
    }
    const voz = this.voces.get(llave);
    const f = voz ? this.filas.find((x) => x.llave === llave) : undefined;
    if (!voz || !f?.instrumento) return;
    try {
      if (que === 'v') {
        voz.gan.gain.cancelScheduledValues(ahora);
        voz.gan.gain.setTargetAtTime((valor / 100) * ((f.instrumento.volumen ?? 100) / 100), ahora, 0.01);
      } else if (voz.pan) {
        voz.pan.pan.cancelScheduledValues(ahora);
        voz.pan.pan.setTargetAtTime(Math.min(1, Math.max(-1, valor / 100)), ahora, 0.01);
      }
    } catch {
      /* la voz se fue */
    }
  }
  soltarMano(llave: string, que: 'v' | 'p'): void {
    this.mano.delete(`${llave}|${que}`);
  }
  // La mano sobre una perilla de la ventana de un plugin (`vigiaDePlugin`): a ese parámetro no se
  // le manda su curva mientras dure.
  private manoPlugin = new Map<InstanciaWam, Set<string>>();
  ponerManoPlugin(inst: InstanciaWam, id: string): void {
    let s = this.manoPlugin.get(inst);
    if (!s) {
      s = new Set();
      this.manoPlugin.set(inst, s);
    }
    s.add(id);
  }
  soltarManoPlugin(inst: InstanciaWam, id: string): void {
    this.manoPlugin.get(inst)?.delete(id);
    this.mandado.get(inst)?.delete(id); // que la curva se le vuelva a mandar
  }
  // Por dónde va la canción, en pasos con decimales; -1 si no suena en SONG.
  posCancion(): number {
    if (!this.cancion) return -1;
    const p = this.pasoAhora();
    return p < 0 ? -1 : p % this.cancion.total;
  }
  private perillaDe(llave: string): void {
    const voz = this.voces.get(llave);
    const f = this.filas.find((x) => x.llave === llave);
    if (!voz || !f || !f.instrumento) return;
    const ahora = ctx().currentTime;
    try {
      voz.gan.gain.cancelScheduledValues(ahora);
      voz.gan.gain.value = ((f.volumen ?? 100) / 100) * ((f.instrumento.volumen ?? 100) / 100);
      if (voz.pan) {
        voz.pan.pan.cancelScheduledValues(ahora);
        voz.pan.pan.value = Math.min(1, Math.max(-1, (f.pan ?? 0) / 100));
      }
    } catch {
      /* la voz se fue */
    }
  }
  private volverAPerillas(): void {
    if (this.masterLlevado) {
      this.masterLlevado = false;
      this._mezcla?.soltarCurvas();
    }
    // Los plugins vuelven a lo que tienen guardado (sus perillas).
    for (const [inst, estado] of this.autoPlugins) {
      if (estado === undefined || estado === null) continue;
      try {
        void inst.audioNode.setState(estado);
      } catch {
        /* el plugin se fue */
      }
    }
    this.autoPlugins.clear();
    this.mandado = new WeakMap();
    this.mano.clear();
    this.manoPlugin.clear();
    if (this.autoVivo.size === 0) return;
    const llaves = [...this.autoVivo.keys()];
    this.autoVivo.clear();
    for (const llave of llaves) this.perillaDe(llave);
  }
  private volDe(f: FilaRitmo): number {
    return this.autoVivo.get(f.llave)?.v ?? f.volumen ?? 100;
  }
  private panDe(f: FilaRitmo): number {
    const p = this.autoVivo.get(f.llave)?.p;
    return p === null || p === undefined ? paneo(f) : p;
  }
  // Dónde va la canción (en pasos, con la vuelta), o -1 si está en modo PAT.
  pasoCancion(n: number): number {
    return this.cancion ? n % this.cancion.total : -1;
  }
  // CUÁNTO SE ADELANTA LA FILA MÁS ADELANTADA (s): eso de más se agenda por adelantado, y eso
  // espera el play para que el primer golpe adelantado alcance a sonar.
  adelantoMax(): number {
    let m = 0;
    const mirar = (f: FilaRitmo) => {
      if (f.desfase && -f.desfase > m) m = -f.desfase;
    };
    this.filas.forEach(mirar);
    if (this.cancion) for (const b of this.cancion.bloques) b.filas.forEach(mirar);
    // En segundos: con el paso más largo que pueda tocar (el tempo más lento del azar).
    const bpm = this.azar?.tempo ? Math.min(this.cfg.bpm, this.azar.bpmMin) : this.cfg.bpm;
    return Math.min(m, DESFASE_MAX_PCT / 100) * (60 / bpm / this.cfg.subdivision);
  }

  // ---- EL AZAR (2026-10-06, ver `ConfigAzar`) ----
  // Solo lo pone la tarjeta de la caja (no una canción, ni una caja que sigue a un video). Con
  // `porPatron`, las filas de cada patrón (para pasar de uno a otro).
  private azar: ConfigAzar | null = null;
  private azarLlave = '';
  private porPatron = new Map<number, FilaRitmo[]>();
  private patronesAzar: PatronCaja[] = [];
  private semilla = 0;
  private semillaPedida: number | null = null;
  private patronInicio = 1;
  // Los patrones que van saliendo: cuál, desde qué vuelta y cuántas.
  private secuencia: { pid: number; desde: number; vueltas: number }[] = [];
  private avisarAzarYa = false;
  // A quién contarle lo que decidió el azar en cada vuelta (null al parar).
  alAzar: ((e: AzarVivo | null) => void) | null = null;

  ponerAzar(azar: ConfigAzar | null, porPatron?: Map<number, FilaRitmo[]>, patrones?: PatronCaja[]): void {
    const vigente = azar && azar.activo ? azar : null;
    const llave = JSON.stringify([vigente, (patrones || []).map((p) => [p.id, p.rep])]);
    if (llave !== this.azarLlave) {
      this.azarLlave = llave;
      this.secuencia = [];
      this.avisarAzarYa = true;
      if (!vigente) this.alAzar?.(null);
    }
    this.azar = vigente;
    this.porPatron = porPatron || new Map();
    this.patronesAzar = patrones || [];
    for (const fs of this.porPatron.values()) for (const f of fs) if (f.src) bufferListo(f.src);
  }
  // La semilla del play de otro (llega con su aviso): así se oye lo mismo.
  pedirSemilla(s: number): void {
    this.semillaPedida = s >>> 0;
  }
  // Al tocar desde el comienzo, una semilla nueva; al seguir desde una pausa, la misma.
  private elegirSemilla(t: number): void {
    if (this.semillaPedida !== null) {
      this.semilla = this.semillaPedida;
      this.semillaPedida = null;
    } else if (t > 0 && this.semilla) return;
    else this.semilla = (Math.random() * 4294967296) >>> 0;
    this.patronInicio = this.cfg.patron;
    this.secuencia = [];
  }
  // El patrón que suena en la vuelta `v` y desde qué vuelta (pid 0: sin azar de patrones).
  private patronEn(v: number): { pid: number; desde: number } {
    const lista = this.patronesAzar;
    if (!this.azar?.patrones || this.cancion || lista.length < 2) return { pid: 0, desde: 0 };
    const bloque = (k: number, pid: number, desde: number) => {
      const [a, b] = lista.find((x) => x.id === pid)?.rep || REP_DEFECTO;
      return { pid, desde, vueltas: Math.max(1, a + Math.floor(azar01(this.semilla, 3, k) * (b - a + 1))) };
    };
    if (this.secuencia.length === 0) this.secuencia.push(bloque(0, lista.some((x) => x.id === this.patronInicio) ? this.patronInicio : lista[0].id, 0));
    let ult = this.secuencia[this.secuencia.length - 1];
    while (ult.desde + ult.vueltas <= v && this.secuencia.length < 100000) {
      const i = lista.findIndex((x) => x.id === ult.pid);
      ult = bloque(this.secuencia.length, lista[(i + 1) % lista.length].id, ult.desde + ult.vueltas);
      this.secuencia.push(ult);
    }
    let lo = 0;
    let hi = this.secuencia.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.secuencia[m].desde <= v) lo = m;
      else hi = m - 1;
    }
    return this.secuencia[lo];
  }
  // EL TRAMO DEL PATRÓN del paso `n`: con el paso de un patrón a otro andando, cada patrón que
  // sale es un tramo (dura lo que le tocó: 40 vueltas, digamos); si no, cada
  // `VUELTAS_SIN_PATRONES` vueltas. `i` numera el tramo, `ini` es su primer paso y `largo` cuántos
  // pasos dura. Lo usan el tempo al azar y las filas que se sortean «por patrón».
  private tramoGeneral(n: number): { i: number; ini: number; largo: number } {
    const pasos = Math.max(1, this.cfg.pasos);
    const b = this.patronEn(Math.floor(n / pasos));
    if (b.pid) {
      const sb = b as { pid: number; desde: number; vueltas?: number };
      const i = Math.max(0, this.secuencia.indexOf(sb as { pid: number; desde: number; vueltas: number }));
      return { i, ini: sb.desde * pasos, largo: Math.max(1, (sb.vueltas || 1) * pasos) };
    }
    const largo = VUELTAS_SIN_PATRONES * pasos;
    const i = Math.floor(n / largo);
    return { i, ini: i * largo, largo };
  }
  // El tempo en el paso `n`: el sorteado de su tramo, o camino a él desde el anterior.
  private bpmEn(n: number): number {
    const az = this.azar;
    if (!az?.tempo) return this.cfg.bpm;
    const t = this.tramoGeneral(n);
    const meta = (k: number) => (k < 0 ? this.cfg.bpm : Math.round(az.bpmMin + azar01(this.semilla, 1, k) * (az.bpmMax - az.bpmMin)));
    if (!az.deslizar) return meta(t.i);
    return meta(t.i - 1) + (meta(t.i) - meta(t.i - 1)) * ((n - t.ini) / t.largo);
  }
  // Cuánto dura el paso `n` (con el tempo del azar, si lo hay).
  private dur(n: number = this.n): number {
    return this.azar?.tempo ? 60 / this.bpmEn(n) / this.cfg.subdivision : duracionPaso(this.cfg);
  }
  // EN QUÉ SORTEO cae el paso `n` para esta fila, según cuándo se sortea ella (JP, 2026-10-07:
  // «una sola configuración»): por vuelta (cada vuelta aparte: con 2 % en un patrón de 40
  // vueltas suena una vez en promedio), por patrón (uno por cada patrón que sale; si gana, suena
  // el patrón entero) o por tiempo (uno por pulso). Cada forma con su propia «mesa» de números.
  private sorteoDe(f: FilaRitmo, n: number): [number, number] {
    const t = this.tramoDe(f, n);
    return [t.mesa, t.i];
  }
  // El tramo de la fila en el paso `n` según cuándo se sortea: su número, su primer paso y su largo.
  private tramoDe(f: FilaRitmo, n: number): { mesa: number; i: number; ini: number; largo: number } {
    if (f.sorteo === 'patron') return { mesa: 6, ...this.tramoGeneral(n) };
    const largo = Math.max(1, f.sorteo === 'tiempo' ? this.cfg.subdivision : this.cfg.pasos);
    const i = Math.floor(n / largo);
    return { mesa: f.sorteo === 'tiempo' ? 7 : 2, i, ini: i * largo, largo };
  }
  // LOS GOLPES AL AZAR de la fila en un tramo: paso (contado desde el inicio del tramo) → cuántos
  // pasos dura (para el sostenido: al azar, hasta el golpe siguiente o el fin del tramo). Cuántos
  // golpes, entre el mínimo y el máximo; cada uno en un paso distinto. Siempre igual para la
  // misma semilla; se guarda el último tramo de cada fila.
  private golpesCache = new Map<string, { clave: string; pos: Map<number, number> }>();
  private golpesEn(f: FilaRitmo, t: { mesa: number; i: number; ini: number; largo: number }): Map<number, number> {
    const clave = `${this.semilla}:${t.mesa}:${t.i}:${t.largo}:${f.golpesAzar}`;
    const ya = this.golpesCache.get(f.llave);
    if (ya && ya.clave === clave) return ya.pos;
    const [a, b] = f.golpesAzar || [0, 0];
    const h = hashTexto(f.llave);
    const k = Math.min(t.largo, a + Math.floor(azar01(this.semilla, 8, t.i, h) * (b - a + 1)));
    // Fisher-Yates parcial sobre los pasos del tramo (sin armar el arreglo entero).
    const cambiados = new Map<number, number>();
    const elegidos: number[] = [];
    for (let j = 0; j < k; j += 1) {
      const r = j + Math.floor(azar01(this.semilla, 9, t.i, (h + Math.imul(j + 1, 0x9e3779b9)) >>> 0) * (t.largo - j));
      const vr = cambiados.has(r) ? (cambiados.get(r) as number) : r;
      cambiados.set(r, cambiados.has(j) ? (cambiados.get(j) as number) : j);
      elegidos.push(vr);
    }
    elegidos.sort((x, y) => x - y);
    const pos = new Map<number, number>();
    elegidos.forEach((q, j) => {
      const hueco = (j + 1 < elegidos.length ? elegidos[j + 1] : t.largo) - q;
      pos.set(q, 1 + Math.floor(azar01(this.semilla, 10, t.i, (h + Math.imul(q + 1, 0x85ebca6b)) >>> 0) * hueco));
    });
    this.golpesCache.set(f.llave, { clave, pos });
    return pos;
  }
  // ¿Esta fila calla en el sorteo del paso `n`?
  private apagada(f: FilaRitmo, n: number): boolean {
    if (!this.azar || f.prob === undefined || f.prob >= 100) return false;
    const [mesa, i] = this.sorteoDe(f, n);
    return azar01(this.semilla, mesa, i, hashTexto(f.llave)) * 100 >= f.prob;
  }
  // ¿Cae el golpe del paso `p` de esta fila, en el paso `n`?
  private golpeCae(f: FilaRitmo, n: number, p: number): boolean {
    const pr = f.probPasos?.[p];
    if (!this.azar || pr === undefined || pr >= 100) return true;
    return azar01(this.semilla, 4, n, hashTexto(f.llave)) * 100 < pr;
  }

  // Se llama en cada render: las filas y la config pueden cambiar mientras suena
  // (alguien enciende un paso, otro cambia el tempo) y el próximo paso ya sale con
  // lo nuevo. No reinicia nada.
  poner(filas: FilaRitmo[], cfg: ConfigRitmo): void {
    this.filas = filas;
    this.cfg = cfg;
    for (const f of filas) if (f.src) bufferListo(f.src); // que vayan bajando
    this.mezcla().aplicar(cfg.mixer);
    this.volumenCaja().gain.setTargetAtTime((cfg.volumen ?? 100) / 100, ctx().currentTime, 0.02);
    this.ponerInstrumentos(filas);
  }

  // LAS FILAS INSTRUMENTO: una instancia del plugin por fila, que se crea o se cambia
  // solo si cambió el plugin, y a la que se le pone el estado solo si es otro.
  private voces = new Map<string, VozInstrumento>();
  private ponerInstrumentos(filas: FilaRitmo[]): void {
    const c = ctx();
    const siguen = new Set<string>();
    for (const f of filas) {
      if (!f.instrumento) continue;
      siguen.add(f.llave);
      let v = this.voces.get(f.llave);
      if (v && v.plugin !== f.instrumento.plugin) {
        this.soltarVoz(v);
        this.voces.delete(f.llave);
        v = undefined;
      }
      if (!v) {
        const gan = c.createGain();
        const pan = typeof c.createStereoPanner === 'function' ? c.createStereoPanner() : null;
        if (pan) gan.connect(pan);
        const nueva: VozInstrumento = { plugin: f.instrumento.plugin, estado: JSON.stringify(f.instrumento.estado ?? null), inst: null, listo: Promise.resolve(), gan, pan, destino: null, tempo: 0 };
        nueva.listo = crearPlugin(f.instrumento.plugin, f.instrumento.estado).then((inst) => {
          if (this.voces.get(f.llave) !== nueva) {
            inst?.audioNode.destroy();
            return;
          }
          nueva.inst = inst;
          inst?.audioNode.connect(nueva.gan);
          nueva.tempo = this.cfg.bpm;
          avisarTempo(inst, this.cfg.bpm);
        });
        this.voces.set(f.llave, nueva);
        v = nueva;
      } else {
        const e = JSON.stringify(f.instrumento.estado ?? null);
        if (e !== v.estado) {
          v.estado = e;
          if (v.inst && f.instrumento.estado != null) void v.inst.audioNode.setState(f.instrumento.estado);
        }
      }
      if (v.inst && v.tempo !== this.cfg.bpm) {
        v.tempo = this.cfg.bpm;
        avisarTempo(v.inst, this.cfg.bpm);
      }
      // El volumen de la fila por el del instrumento mismo (su perilla). Mientras una curva de
      // la canción lo lleva (`aplicarAuto`), no se toca: esto corre en cada dibujo y lo pisaría.
      const llevada = this.autoVivo.get(f.llave);
      if (!llevada || llevada.v === null) v.gan.gain.value = ((f.volumen ?? 100) / 100) * ((f.instrumento.volumen ?? 100) / 100);
      if (v.pan && (!llevada || llevada.p === null)) v.pan.pan.value = Math.min(1, Math.max(-1, (f.pan ?? 0) / 100));
      const destino = this.mezcla().entradaDe(f.pista);
      if (v.destino !== destino) {
        const salida = v.pan || v.gan;
        try {
          salida.disconnect();
        } catch {
          /* nada */
        }
        salida.connect(destino);
        v.destino = destino;
      }
    }
    for (const [llave, v] of this.voces) {
      if (!siguen.has(llave)) {
        this.soltarVoz(v);
        this.voces.delete(llave);
      }
    }
  }
  private soltarVoz(v: VozInstrumento): void {
    callar(v.inst);
    try {
      v.inst?.audioNode.disconnect();
      v.inst?.audioNode.destroy();
      (v.pan || v.gan).disconnect();
    } catch {
      /* nada */
    }
    v.inst = null;
  }
  // La instancia que suena en esa fila (para abrir su panel desde la fila).
  instrumentoDe(llave: string): InstanciaWam | null {
    return this.voces.get(llave)?.inst ?? null;
  }
  // Esta página guardó el estado del instrumento: que `poner` no lo vuelva a aplicar.
  marcarEstadoInstrumento(llave: string, estado: unknown): void {
    const v = this.voces.get(llave);
    if (v) v.estado = JSON.stringify(estado ?? null);
  }
  // Cuando terminaron de cargar los plugins del mixer y los instrumentos.
  listo(): Promise<void> {
    return Promise.all([this.mezcla().listo(), ...Array.from(this.voces.values(), (v) => v.listo)]).then(() => undefined);
  }

  // EL VOLUMEN DE LA CAJA: una ganancia entre el mixer y la maestra.
  private _volumen: GainNode | null = null;
  private volumenCaja(): GainNode {
    if (!this._volumen) {
      this._volumen = ctx().createGain();
      this._volumen.connect(this.salida());
    }
    return this._volumen;
  }

  // EL MIXER de esta caja (ver `mezcla.ts`): entre las filas y el volumen de la caja.
  private _mezcla: Mezcla | null = null;
  mezcla(): Mezcla {
    if (!this._mezcla) this._mezcla = new Mezcla(this.volumenCaja());
    return this._mezcla;
  }

  // EL MEDIDOR DE LA BARRA (el osciloscopio y el nivel, como en FL): analizadores colgados de
  // la salida de la caja, sin tocar lo que suena. Se arman la primera vez que alguien mira.
  private _medidor: { onda: AnalyserNode; izq: AnalyserNode; der: AnalyserNode } | null = null;
  medidor(): { onda: AnalyserNode; izq: AnalyserNode; der: AnalyserNode } {
    if (!this._medidor) {
      const c = ctx();
      const onda = c.createAnalyser();
      onda.fftSize = 512;
      const izq = c.createAnalyser();
      const der = c.createAnalyser();
      izq.fftSize = der.fftSize = 256;
      const partir = c.createChannelSplitter(2);
      this.volumenCaja().connect(onda);
      this.volumenCaja().connect(partir);
      partir.connect(izq, 0);
      partir.connect(der, 1);
      this._medidor = { onda, izq, der };
    }
    return this._medidor;
  }

  // Parar y soltar los plugins: cuando la tarjeta se desmonta.
  soltar(): void {
    // Irse no es parar para los demás: el aviso se corta antes.
    this.alSonar = null;
    this.parar();
    for (const v of this.voces.values()) this.soltarVoz(v);
    this.voces.clear();
    this._mezcla?.destruir();
    this._mezcla = null;
  }

  // LA SALIDA DE ESTA CAJA: una ganancia maestra, para que cuando acompaña a un video
  // el volumen (y el mute) del video la gobiernen, como a la banda sonora.
  private maestro: GainNode | null = null;
  // A dónde suena esta caja: el destino del contexto, o lo que le den (la ganancia de
  // una canción que la contiene).
  private destino: AudioNode | null = null;
  private salida(): GainNode {
    if (!this.maestro) {
      this.maestro = ctx().createGain();
      this.maestro.connect(this.destino || ctx().destination);
    }
    return this.maestro;
  }
  conectarA(nodo: AudioNode): void {
    this.destino = nodo;
    if (this.maestro) {
      this.maestro.disconnect();
      this.maestro.connect(nodo);
    }
  }
  // DESVIAR LA SALIDA (exportar a mp3, 2026-09-26): mientras dura, la caja suena hacia `nodo`
  // y no hacia su destino (no se oye); con null vuelve a donde iba.
  desviarA(nodo: AudioNode | null): void {
    const s = this.salida();
    s.disconnect();
    s.connect(nodo || this.destino || ctx().destination);
  }
  volumenMaestro(volumen: number, mudo: boolean): void {
    this.salida().gain.value = mudo ? 0 : Math.max(0, Math.min(1, volumen));
  }
  // Hasta qué paso (exclusive) agendar; Infinity = para siempre (la caja sola da vueltas).
  private limite = Infinity;

  // Con una fila adelantada (desfase negativo), el play espera ese adelanto: así su primer
  // golpe suena antes del paso, como en las vueltas siguientes (JP, 2026-10-06).
  iniciar(): void {
    this.elegirSemilla(0);
    this.programar(0, ctx().currentTime + this.adelantoMax(), Infinity);
    avisarSonido(this, { que: 'play', t: 0, s: this.semilla });
  }

  // ARRANCAR EN UN INSTANTE DE LA COMPOSICIÓN (segundos desde el comienzo), para
  // acompañar a un video: el paso k = ⌈t / paso⌉ es el próximo, y cae en el reloj de
  // audio a «ahora + lo que falta». La caja siempre da la vuelta: llena, no alarga.
  iniciarEn(t: number): void {
    this.elegirSemilla(t);
    this.programar(t, ctx().currentTime, Infinity);
    avisarSonido(this, { que: 'play', t, s: this.semilla });
  }

  // LA FORMA GENERAL: el instante `t` de la caja cae en el reloj de audio en `cuando`
  // (puede ser más adelante que ahora: así una canción encadena sus cajas), y se
  // agenda hasta el paso `limite`. Las voces vivas terminan solas.
  programar(t: number, cuando: number, limite: number): void {
    const c = ctx();
    if (c.state === 'suspended') void c.resume();
    if (this.timer !== null) sinAvisar(this, () => this.parar());
    const dur = duracionPaso(this.cfg);
    const k = Math.max(0, Math.ceil(t / dur - 1e-6));
    this.n = k;
    this.proximo = Math.max(c.currentTime + 0.02, cuando + (k * dur - t));
    this.limite = limite;
    this.sostenidoHasta.clear();
    this.avisarAzarYa = true;
    this.timer = window.setInterval(() => this.agendar(), RELOJ_MS);
    this.agendar();
  }

  // Dónde va la caja, en segundos de la composición (para ver si se desfasó).
  instante(): number {
    const c = ctx();
    return this.n * duracionPaso(this.cfg) - (this.proximo - c.currentTime);
  }

  parar(): void {
    if (this.timer !== null) {
      const dur = duracionPaso(this.cfg);
      avisarSonido(this, { que: 'parar', t: Math.max(0, this.pasoAhora()) * dur });
      window.clearInterval(this.timer);
      this.timer = null;
    }
    for (const t of this.avisos) window.clearTimeout(t);
    this.avisos = [];
    const ahora = ctx().currentTime;
    for (const v of this.vivos) cortar(v, ahora, 0);
    this.vivos.clear();
    this.ultimaDeFila.clear();
    this.enteroHasta.clear();
    this.ultimaDeGrupo.clear();
    for (const v of this.voces.values()) callar(v.inst);
    this.volverAPerillas();
    this.pitchActual.clear();
    this.alPaso?.(-1, -1);
    this.alAzar?.(null);
  }

  // EL PASO MÁS CERCANO A «AHORA», para grabar tocando: se mira cuánto falta para
  // el próximo paso agendado y se redondea. Devuelve el contador crudo (sin módulo).
  pasoCercano(): number {
    const c = ctx();
    const dur = this.dur();
    return Math.round(this.n - (this.proximo - c.currentTime) / dur);
  }

  // Sonar una fila ya, fuera del compás (apretar el nombre, o tocar grabando).
  tocar(f: FilaRitmo, acento = false): void {
    avisarSonido(this, { que: 'golpe', fila: f.llave });
    const c = ctx();
    if (c.state === 'suspended') void c.resume();
    if (f.instrumento) {
      const cfg = this.cfg;
      nota(this.instrumentoDe(f.llave), c.currentTime, NOTA_RAIZ, (127 * (acento ? cfg.acento : cfg.normal)) / 100, duracionPaso(cfg));
      return;
    }
    void cargarSonido(f.src).then((buffer) => {
      if (buffer) this.disparar(f, buffer, c.currentTime, acento ? 'X' : 'x', 1);
    });
  }

  private agendar(): void {
    const c = ctx();
    // (Lo que una fila se adelanta, se agenda antes.)
    const oculta = typeof document !== 'undefined' && document.hidden;
    const ventana = (oculta ? VENTANA_OCULTA_S : VENTANA_S) + this.adelantoMax();
    while (this.proximo < c.currentTime + ventana) {
      if (this.n >= this.limite) {
        // Se acabó lo que había que agendar: el reloj se apaga y las voces terminan
        // solas (una canción sigue con la parte siguiente).
        if (this.timer !== null) window.clearInterval(this.timer);
        this.timer = null;
        return;
      }
      // ¿Llegó tarde? (Unos milisegundos no se oyen; más, sí.)
      if (this.proximo < c.currentTime - 0.01) anotarAtraso();
      const d = this.dur(this.n);
      // GOLPE ATRASADO SE SALTA (2026-10-23, sonaba picado cuando la página se ponía lenta):
      // si el reloj se trabó, los pasos vencidos salían todos juntos en el mismo instante y
      // esa suma se oía como un chasquido saturado. Se pierde ese golpe; el ritmo sigue en
      // su lugar porque `n` y `proximo` avanzan igual.
      if (this.proximo >= c.currentTime - ATRASO_MAX_S) this.golpear(this.n, this.proximo);
      this.n += 1;
      this.proximo += d;
    }
  }

  // Si hay alguna fila en solo, suenan solo esas; si no, todas las no silenciadas.
  private suena(f: FilaRitmo): boolean {
    if (f.silenciada) return false;
    return this.filas.some((x) => x.solo) ? f.solo : true;
  }

  private golpear(n: number, cuando: number): void {
    const c = ctx();
    const cfg = this.cfg;
    const dur = this.dur(n);
    // SWING: el paso impar de cada par se atrasa. 50 = derecho; 66 es el tresillo
    // clásico (el primer paso del par se lleva dos tercios); 75 = puntillo.
    const swing = n % 2 === 1 ? ((cfg.swing - 50) / 50) * dur : 0;
    const pasoCaja = n % cfg.pasos;
    // Qué filas suenan en este paso y en qué paso propio (ver `ponerCancion`).
    const pares: [FilaRitmo, number][] = [];
    // Con el azar de patrones, las filas del patrón que salió, contadas desde que empezó.
    const bloque = this.patronEn(Math.floor(n / cfg.pasos));
    if (this.cancion) {
      const nn = n % this.cancion.total;
      this.aplicarAuto(nn, cuando, dur);
      for (const b of this.cancion.bloques) {
        if (nn >= b.inicio && nn < b.inicio + b.largo) for (const f of b.filas) pares.push([f, nn - b.inicio]);
      }
    } else if (bloque.pid) {
      const desde = bloque.desde * cfg.pasos;
      for (const f of this.porPatron.get(bloque.pid) || this.filas) pares.push([f, n - desde]);
    } else for (const f of this.filas) pares.push([f, n]);
    // LO QUE DECIDIÓ EL AZAR, a la vista cuando la vuelta LLEGA (como la lucecita).
    if (
      this.azar &&
      this.alAzar &&
      (pasoCaja === 0 ||
        this.avisarAzarYa ||
        (n % Math.max(1, cfg.subdivision) === 0 && pares.some(([f]) => f.sorteo === 'tiempo' && f.prob !== undefined)))
    ) {
      this.avisarAzarYa = false;
      const vivo: AzarVivo = { bpm: Math.round(this.bpmEn(n)), patron: bloque.pid, apagadas: pares.filter(([f]) => this.apagada(f, n)).map(([f]) => f.llave) };
      const id = window.setTimeout(() => {
        this.avisos = this.avisos.filter((x) => x !== id);
        this.alAzar?.(vivo);
      }, Math.max(0, (cuando - c.currentTime) * 1000));
      this.avisos.push(id);
    }
    for (const [f, nf] of pares) {
      // El desfase de la fila corre todo lo suyo (negativo: antes del paso).
      const cf = cuando + (f.desfase || 0) * dur;
      // EL AZAR DE LA FILA: en este tramo calla (un sostenido se suelta).
      if (this.apagada(f, n)) {
        if (sostiene(f.disparo)) {
          this.soltarFila(f, cf + swing);
          this.sostenidoHasta.delete(f.llave); // un loop sin fin vuelve a disparar al volver
        }
        continue;
      }
      // GOLPES AL AZAR: el patrón de la fila no se mira; suena en los pasos que salieron.
      if (this.azar && f.golpesAzar && !f.notas) {
        const tr = this.tramoDe(f, n);
        const dura = this.golpesEn(f, tr).get(n - tr.ini);
        if (dura === undefined || !this.suena(f)) continue;
        const corrida = sostiene(f.disparo) ? dura : 1;
        const soltura = corrimiento(f);
        const t = Math.max(c.currentTime, cf + swing + soltura);
        if (f.instrumento) {
          const inst = this.instrumentoDe(f.llave);
          if (inst) nota(inst, t, NOTA_RAIZ, Math.min(127, ((127 * cfg.normal) / 100) * vaiven(f)), corrida * dur - 0.005);
          continue;
        }
        const buffer = bufferListo(f.src);
        if (buffer) this.disparar(f, buffer, t, 'x', corrida);
        continue;
      }
      // UNA FILA CON NOTAS (piano roll): en cada paso, las notas que empiezan dentro de él,
      // cada una en su fracción de paso, con su largo y su intensidad. Su largo puede pasar
      // al de la caja (una melodía larga sobre un ritmo corto da la vuelta aparte).
      if (f.notas) {
        const largoN = Math.max(1, Math.min(f.largo || cfg.pasos, PASOS_MAX_ROLLO));
        const pN = nf % largoN;
        if (!this.suena(f)) continue;
        // La curva de pitch del paso, en cuartos (antes de las notas: las que empiezan acá ya
        // salen dobladas). Sin curva, si quedó doblada, vuelve al centro.
        if (f.pitch && f.pitch.length > 0) {
          for (let k = 0; k < 4; k++) this.aplicarPitch(f, f.pitch[pN * 4 + k] || 0, Math.max(c.currentTime, cf + swing + (k * dur) / 4));
        } else if (this.pitchActual.get(f.llave)) this.aplicarPitch(f, 0, Math.max(c.currentTime, cf + swing));
        const lista = f.sonar ?? f.notas;
        for (const nt of lista) {
          if (Math.floor(nt.i) !== pN) continue;
          const frac = nt.i - pN;
          const soltura = corrimiento(f);
          const t = Math.max(c.currentTime, cf + frac * dur + (frac === 0 ? swing : 0) + soltura);
          // UN INSTRUMENTO MONOFÓNICO (el Synth-101) apaga la voz con CUALQUIER noteOff: si
          // una nota se pisa con la siguiente, el apagado de la primera llega cuando ya suena
          // la segunda y la calla (JP, 2026-09-24: «solo suena la primera»). Así que una nota
          // de instrumento dura, a lo sumo, hasta que empieza la próxima (dando la vuelta al
          // final de la fila). Las que empiezan juntas —un acorde— no se tocan.
          // (En POLI —el «Voces» de la fila— no se recorta: las notas se enciman.)
          let largoNota = nt.l;
          if (f.instrumento && !f.poli) {
            let proxima = Infinity;
            for (const o of lista) {
              const inicio = o.i > nt.i + 1e-6 ? o.i : o.i + largoN; // la de la vuelta siguiente
              if (inicio > nt.i + 1e-6 && inicio < proxima) proxima = inicio;
            }
            largoNota = Math.min(nt.l, proxima - nt.i);
          }
          this.sonarNota(f, nt.n, Math.min(127, nt.v * vaiven(f)), t, largoNota * dur);
        }
        continue;
      }
      const largo = Math.max(1, Math.min(f.largo || cfg.pasos, cfg.pasos));
      const p = nf % largo;
      const g = golpeEn(f.patron, p);
      if (g === '-') {
        // Un sostenido que se apaga: el paso vacío corta lo que venía sonando.
        if (sostiene(f.disparo)) {
          this.soltarFila(f, cf + swing);
          this.sostenidoHasta.delete(f.llave);
        }
        continue;
      }
      if (!this.suena(f)) continue;
      // EL AZAR DEL GOLPE: con su probabilidad.
      if (!this.golpeCae(f, n, p)) continue;
      // Dentro de una nota sostenida los pasos encendidos no vuelven a disparar.
      const hasta = this.sostenidoHasta.get(f.llave);
      if (sostiene(f.disparo) && hasta !== undefined && n < hasta) continue;
      // UNA FILA INSTRUMENTO no tiene archivo: le manda una nota a su plugin, que dura
      // el paso (golpe) o la corrida de pasos encendidos (sostenido).
      if (f.instrumento) {
        const inst = this.instrumentoDe(f.llave);
        if (!inst) continue;
        const soltura = corrimiento(f);
        const t = Math.max(c.currentTime, cf + swing + soltura);
        let corrida = 1;
        if (sostiene(f.disparo)) {
          while (corrida < largo && golpeEn(f.patron, (p + corrida) % largo) !== '-') corrida += 1;
          this.sostenidoHasta.set(f.llave, n + corrida);
        }
        nota(inst, t, NOTA_RAIZ, Math.min(127, ((127 * (g === 'X' ? cfg.acento : cfg.normal)) / 100) * vaiven(f)), corrida * dur - 0.005);
        continue;
      }
      const buffer = bufferListo(f.src);
      if (!buffer) continue;
      // SOLTURA: cada golpe se corre al azar, para adelante o para atrás, hasta esa
      // cantidad de milisegundos. Nunca antes de «ahora»: eso el audio lo ignora.
      const soltura = corrimiento(f);
      const t = Math.max(c.currentTime, cf + swing + soltura);
      // Cuántos pasos seguidos dura la nota (sostenido): hasta el primer apagado,
      // dando la vuelta; si toda la fila está encendida, una vuelta entera.
      let corrida = 1;
      if (sostiene(f.disparo)) {
        while (corrida < largo && golpeEn(f.patron, (p + corrida) % largo) !== '-') corrida += 1;
        // Con toda la fila encendida no se vuelve a disparar al dar la vuelta: sigue sonando
        // en loop hasta que un paso apagado o el azar la suelten.
        if (corrida >= largo) corrida = Infinity;
        this.sostenidoHasta.set(f.llave, n + corrida);
      }
      this.disparar(f, buffer, t, g, corrida);
    }
    // La lucecita: se avisa cuando el paso LLEGA, no cuando se agenda.
    if (this.alPaso) {
      const ms = Math.max(0, (cuando + swing - c.currentTime) * 1000);
      const id = window.setTimeout(() => {
        this.avisos = this.avisos.filter((x) => x !== id);
        this.alPaso?.(pasoCaja, n);
      }, ms);
      this.avisos.push(id);
    }
  }

  // UNA NOTA de una fila: al plugin si es instrumento; si es un sonido, el sample con otra
  // velocidad de reproducción (sube o baja de altura desde la raíz, como el sampler de FL)
  // y cortado al final de la nota con su cola.
  private sonarNota(f: FilaRitmo, n: number, velocidad: number, t: number, dura: number): void {
    if (f.instrumento) {
      nota(this.instrumentoDe(f.llave), t, n, velocidad, dura - 0.005);
      return;
    }
    const base = bufferListo(f.src);
    if (!base) return;
    const { buffer, rate } = this.preparar(f, base);
    const v = sonar(buffer, t, (velocidad / 127) * (this.volDe(f) / 100), false, this.mezcla().entradaDe(f.pista), this.panDe(f));
    v.base = rate * Math.pow(2, (n - NOTA_RAIZ) / 12);
    v.fila = f.llave;
    v.fuente.playbackRate.value = v.base * Math.pow(2, ((this.pitchActual.get(f.llave) || 0) * Math.max(1, Math.min(24, Math.round(f.pitchRango || 2)))) / 12);
    cortar(v, t + dura, Math.max(10, f.cola || 0));
    this.vivos.add(v);
    v.fuente.onended = () => this.vivos.delete(v);
  }

  // OÍR UNA NOTA YA (el piano roll, al poner o mover una nota, o al tocar su teclado).
  tocarNota(f: FilaRitmo, n: number, velocidad = 100, dura = 0.3): void {
    avisarSonido(this, { que: 'nota_ya', fila: f.llave, n, v: velocidad });
    const c = ctx();
    if (c.state === 'suspended') void c.resume();
    if (!f.instrumento) {
      void cargarSonido(f.src).then(() => this.sonarNota(f, n, velocidad, c.currentTime, dura));
      return;
    }
    this.sonarNota(f, n, velocidad, c.currentTime, dura);
  }

  // UNA NOTA SOSTENIDA (el teclado del computador en el piano roll): suena desde ya hasta
  // que se llama a lo que devuelve. Instrumento: noteOn ahora y noteOff al soltar. Sonido:
  // el sample a su altura, cortado con su cola al soltar (si no terminó antes).
  notaDentro(f: FilaRitmo, n: number, velocidad = 100): () => void {
    // Para los demás: la nota empieza, y cuando acá se suelta, allá también.
    if (this.alSonar && this.silencio === 0) {
      const id = `n${proximaNota++}`;
      avisarSonido(this, { que: 'nota', fila: f.llave, n, v: velocidad, id });
      const soltarAca = this.notaDentroSola(f, n, velocidad);
      return () => {
        soltarAca();
        this.alSonar?.({ que: 'nota_off', id });
      };
    }
    return this.notaDentroSola(f, n, velocidad);
  }

  private notaDentroSola(f: FilaRitmo, n: number, velocidad = 100): () => void {
    const c = ctx();
    if (c.state === 'suspended') void c.resume();
    const v = Math.max(1, Math.min(127, Math.round(velocidad)));
    if (f.instrumento) {
      const inst = this.instrumentoDe(f.llave);
      if (!inst) return () => undefined;
      inst.audioNode.scheduleEvents({ type: 'wam-midi', time: c.currentTime, data: { bytes: [0x90, n, v] } });
      return () => {
        try {
          inst.audioNode.scheduleEvents({ type: 'wam-midi', time: ctx().currentTime, data: { bytes: [0x80, n, 0] } });
        } catch {
          /* ya no está */
        }
      };
    }
    let voz: ReturnType<typeof sonar> | null = null;
    let suelta = false;
    void cargarSonido(f.src).then((base) => {
      if (!base || suelta) return;
      const { buffer, rate } = this.preparar(f, base);
      const s = sonar(buffer, ctx().currentTime, (v / 127) * ((f.volumen ?? 100) / 100), false, this.mezcla().entradaDe(f.pista), f.pan ?? 0);
      s.fuente.playbackRate.value = rate * Math.pow(2, (n - NOTA_RAIZ) / 12);
      this.vivos.add(s);
      s.fuente.onended = () => this.vivos.delete(s);
      voz = s;
    });
    return () => {
      suelta = true;
      if (voz) cortar(voz, ctx().currentTime, Math.max(10, f.cola || 0));
    };
  }

  // Por dónde va el cabezal, en pasos del contador (con decimales); -1 si está parada.
  pasoAhora(): number {
    if (!this.sonando) return -1;
    const dur = this.dur();
    return this.n - (this.proximo - ctx().currentTime) / dur;
  }

  private soltarFila(f: FilaRitmo, cuando: number): void {
    const v = this.ultimaDeFila.get(f.llave);
    if (!v) return;
    cortar(v, cuando, sostiene(f.disparo) ? f.cola : 0);
    this.ultimaDeFila.delete(f.llave);
  }

  // DOBLAR LA FILA: pitch bend al instrumento (con su rango avisado por RPN) o velocidad de
  // los samples que están sonando de esa fila.
  private aplicarPitch(f: FilaRitmo, v: number, t: number): void {
    const antes = this.pitchActual.get(f.llave) || 0;
    if (Math.abs(antes - v) < 1e-4) return;
    this.pitchActual.set(f.llave, v);
    const rango = Math.max(1, Math.min(24, Math.round(f.pitchRango || 2)));
    if (f.instrumento) {
      const inst = this.instrumentoDe(f.llave);
      if (!inst) return;
      const ev: { type: 'wam-midi'; time: number; data: { bytes: number[] } }[] = [];
      if (this.rangoAvisado.get(f.llave) !== rango) {
        this.rangoAvisado.set(f.llave, rango);
        for (const b of [[0xb0, 101, 0], [0xb0, 100, 0], [0xb0, 6, rango], [0xb0, 38, 0], [0xb0, 101, 127], [0xb0, 100, 127]]) ev.push({ type: 'wam-midi', time: t, data: { bytes: b } });
      }
      const val = Math.max(0, Math.min(16383, Math.round(8192 + v * 8191)));
      ev.push({ type: 'wam-midi', time: t, data: { bytes: [0xe0, val & 127, val >> 7] } });
      try {
        inst.audioNode.scheduleEvents(...ev);
      } catch {
        /* ya no está */
      }
      return;
    }
    const factor = Math.pow(2, (v * rango) / 12);
    for (const voz of this.vivos) {
      if (voz.fila !== f.llave || !voz.base) continue;
      try {
        voz.fuente.playbackRate.setValueAtTime(voz.base * factor, t);
      } catch {
        /* ya terminó */
      }
    }
  }

  // El sonido de la fila con su estirado y su tono: qué buffer suena y a qué velocidad.
  private preparar(f: FilaRitmo, original: AudioBuffer): { buffer: AudioBuffer; rate: number } {
    const b = f.alReves ? invertido(ctx(), f.src, original) : original;
    const tono = Math.pow(2, (f.tono || 0) / 12);
    if (!(f.estirar && f.estirar > 0)) return { buffer: b, rate: tono };
    const T = (f.estirar * 60) / Math.max(1, this.cfg.bpm);
    const D = Math.max(0.001, b.duration);
    // Manteniendo el tono, el estirado va por WSOLA y la velocidad es solo la del tono; sin
    // mantenerlo, la velocidad hace el largo (sube o baja como un disco) y el tono aparte.
    const p = f.mantenerTono === false ? (D / T) * tono : tono;
    return { buffer: estirado(ctx(), (f.alReves ? '↺' : '') + f.src, b, (T * p) / D), rate: p };
  }

  private disparar(f: FilaRitmo, bufferBase: AudioBuffer, t: number, g: Golpe, corrida: number): void {
    const cfg = this.cfg;
    const { buffer, rate } = this.preparar(f, bufferBase);
    // ENTERO: mientras suena, no se vuelve a empezar.
    if (f.disparo === 'entero') {
      if ((this.enteroHasta.get(f.llave) ?? -1) > t + 0.001) return;
      this.enteroHasta.set(f.llave, t + buffer.duration / Math.max(0.01, rate));
    }
    // MONO: el golpe nuevo corta al anterior de la fila. Y un sostenido siempre corta
    // al anterior, sea poli o no: dos notas largas de la misma fila no conviven.
    if (!f.poli || sostiene(f.disparo)) this.soltarFila(f, t);
    // GRUPO DE CORTE: lo que suene en el mismo grupo se calla (seco).
    if (f.grupo > 0) {
      const otra = this.ultimaDeGrupo.get(f.grupo);
      if (otra && otra !== this.ultimaDeFila.get(f.llave)) cortar(otra, t, 0);
    }
    const volumen = ((g === 'X' ? cfg.acento : cfg.normal) / 100) * (this.volDe(f) / 100) * vaiven(f);
    const sostenido = sostiene(f.disparo);
    const v = sonar(buffer, t, volumen, sostenido, this.mezcla().entradaDe(f.pista), this.panDe(f));
    v.fuente.playbackRate.value = rate;
    if (sostenido && Number.isFinite(corrida)) {
      // Dura la corrida de pasos; después se apaga con su cola. Si llega otro golpe
      // o un paso vacío antes, `soltarFila` lo corta antes. (Un loop sin fin no se agenda:
      // lo corta `soltarFila` o el parar.)
      cortar(v, t + corrida * this.dur(), f.cola);
    }
    if (this.alDisparo) {
      let dura = buffer.duration / Math.max(0.01, rate);
      if (sostenido && Number.isFinite(corrida)) dura = Math.min(dura, corrida * this.dur() + (f.cola || 0) / 1000);
      this.alDisparo(f.llave, t, dura);
    }
    this.vivos.add(v);
    this.ultimaDeFila.set(f.llave, v);
    if (f.grupo > 0) this.ultimaDeGrupo.set(f.grupo, v);
    v.fuente.onended = () => {
      this.vivos.delete(v);
      if (this.ultimaDeFila.get(f.llave) === v) this.ultimaDeFila.delete(f.llave);
      if (f.grupo > 0 && this.ultimaDeGrupo.get(f.grupo) === v) this.ultimaDeGrupo.delete(f.grupo);
    };
  }
}

// Sonar UN golpe suelto, ahora, sin motor (para oír un sonido al apretar su nombre).
export function sonarSuelto(src: string, volumen = 100, pan = 0): void {
  const c = ctx();
  if (c.state === 'suspended') void c.resume();
  void cargarSonido(src).then((buffer) => {
    if (buffer) sonar(buffer, c.currentTime, volumen / 100, false, undefined, pan);
  });
}

// ===== LA CANCIÓN =====
//
// Una caja con cajas pegadas adentro es una canción: toca sus partes una tras otra,
// en el orden de la puesta, cada una las veces que diga su puesta (`veces`). Un
// audio pegado también es una parte —una intro grabada, un corte— y suena entero,
// las veces que se le pidan. La barra mide el conjunto. Cada caja conserva su tempo,
// salvo que la canción imponga el suyo (`tempo`).
//
// Se agenda TODO por adelantado con el reloj de audio: cada parte tiene un instante
// de comienzo y cada caja corre su propio motor hasta su último paso; así los
// empalmes caen exactos, sin depender de un timer. Un reloj aparte solo lleva el
// cabezal para la pantalla.
export type Parte = { llave: string; veces: number } & (
  | { tipo: 'caja'; filas: FilaRitmo[]; cfg: ConfigRitmo }
  | { tipo: 'clip'; src: string; duracion: number }
);

export function cfgDeParte(p: Parte, tempo: number | null): ConfigRitmo | null {
  if (p.tipo !== 'caja') return null;
  return tempo && tempo > 0 ? { ...p.cfg, bpm: tempo } : p.cfg;
}

export function duracionParte(p: Parte, tempo: number | null): number {
  const veces = Math.max(1, Math.round(p.veces || 1));
  if (p.tipo === 'clip') return veces * Math.max(0, p.duracion || 0);
  return veces * duracionVuelta(cfgDeParte(p, tempo)!);
}

export class MotorCancion {
  alSonar: ((a: AvisoSonido) => void) | null = null;
  silencio = 0;
  private partes: Parte[] = [];
  private tempo: number | null = null;
  private motores = new Map<string, MotorRitmo>();
  private vivos = new Set<Voz>();
  private maestro: GainNode | null = null;
  private reloj: number | null = null;
  private t0 = 0; // instante de la canción que cayó en `a0` del reloj de audio
  private a0 = 0;
  loop = false;
  // Dónde va el cabezal (segundos de la canción) y en qué parte; -1 = parada.
  alPosicion: ((t: number, parte: number) => void) | null = null;

  private salida(): GainNode {
    if (!this.maestro) {
      this.maestro = ctx().createGain();
      this.maestro.connect(ctx().destination);
    }
    return this.maestro;
  }
  volumenMaestro(volumen: number, mudo: boolean): void {
    this.salida().gain.value = mudo ? 0 : Math.max(0, Math.min(1, volumen));
  }

  get sonando(): boolean {
    return this.reloj !== null;
  }

  // EL MASTER DE LA CANCIÓN es el del mixer de la caja-canción: todas las partes entran
  // ahí (su patrón propio lleva ese mixer SIN master, ver `partesDe`, para no pasar dos
  // veces por los mismos efectos).
  private _mezcla: Mezcla | null = null;
  private _volumen: GainNode | null = null;
  // El volumen de la canción entera (el de su caja), después de su master.
  private volumenCaja(): GainNode {
    if (!this._volumen) {
      this._volumen = ctx().createGain();
      this._volumen.connect(this.salida());
    }
    return this._volumen;
  }
  mezcla(): Mezcla {
    if (!this._mezcla) this._mezcla = new Mezcla(this.volumenCaja());
    return this._mezcla;
  }
  soltar(): void {
    // Irse no es parar para los demás: el aviso se corta antes.
    this.alSonar = null;
    this.parar();
    for (const m of this.motores.values()) m.soltar();
    this.motores.clear();
    this._mezcla?.destruir();
    this._mezcla = null;
  }

  poner(partes: Parte[], tempo: number | null, mixer?: ConfigMezcla, volumen = 100): void {
    this.partes = partes;
    this.tempo = tempo;
    this.volumenCaja().gain.setTargetAtTime(volumen / 100, ctx().currentTime, 0.02);
    this.mezcla().aplicar({ pistas: {}, master: (mixer || limpiarMezcla(null)).master });
    for (const p of partes) {
      if (p.tipo === 'clip') void cargarSonido(p.src);
      else {
        for (const f of p.filas) if (f.src) void cargarSonido(f.src);
        // El motor de cada caja se arma ya, así sus plugins cargan antes del play.
        this.motorDe(p.llave).poner(p.filas, cfgDeParte(p, tempo)!);
      }
    }
  }

  motorDe(llave: string): MotorRitmo {
    let m = this.motores.get(llave);
    if (!m) {
      m = new MotorRitmo();
      m.conectarA(this.mezcla().entradaDe(undefined));
      this.motores.set(llave, m);
    }
    return m;
  }

  // Cuando todos los plugins de todas las partes terminaron de cargar.
  listo(): Promise<void> {
    return Promise.all([this.mezcla().listo(), ...Array.from(this.motores.values(), (m) => m.listo())]).then(() => undefined);
  }

  duracion(): number {
    return this.partes.reduce((s, p) => s + duracionParte(p, this.tempo), 0);
  }

  // Los comienzos de cada parte, en segundos de la canción.
  private comienzos(): number[] {
    const out: number[] = [];
    let s = 0;
    for (const p of this.partes) {
      out.push(s);
      s += duracionParte(p, this.tempo);
    }
    return out;
  }

  parteEn(t: number): number {
    const c = this.comienzos();
    let i = 0;
    for (let k = 0; k < c.length; k += 1) if (t >= c[k]) i = k;
    return i;
  }

  instante(): number {
    return this.t0 + (ctx().currentTime - this.a0);
  }

  iniciar(): void {
    this.iniciarEn(0);
  }

  // ARRANCAR EN UN INSTANTE DE LA CANCIÓN. Se agenda de una vez todo lo que queda
  // desde ahí: las partes ya pasadas no suenan, la que está en curso entra por el
  // medio, y las siguientes caen en su comienzo exacto.
  iniciarEn(t: number): void {
    const c = ctx();
    if (c.state === 'suspended') void c.resume();
    sinAvisar(this, () => this.parar());
    avisarSonido(this, { que: 'play', t });
    const total = this.duracion();
    if (!(total > 0)) return;
    const ahora = c.currentTime + 0.05;
    this.t0 = t;
    this.a0 = ahora;
    const comienzos = this.comienzos();
    this.partes.forEach((p, i) => {
      const dur = duracionParte(p, this.tempo);
      const fin = comienzos[i] + dur;
      if (fin <= t) return; // ya pasó
      const desde = Math.max(0, t - comienzos[i]); // por dónde entra esta parte
      const cuando = ahora + Math.max(0, comienzos[i] - t);
      if (p.tipo === 'caja') {
        const cfg = cfgDeParte(p, this.tempo)!;
        const m = this.motorDe(p.llave);
        m.poner(p.filas, cfg);
        m.programar(desde, cuando, cfg.pasos * Math.max(1, Math.round(p.veces || 1)));
      } else {
        const veces = Math.max(1, Math.round(p.veces || 1));
        const largo = Math.max(0, p.duracion || 0);
        void cargarSonido(p.src).then((buffer) => {
          if (!buffer || this.reloj === null) return;
          for (let v = 0; v < veces; v += 1) {
            const inicio = v * largo; // dentro de la parte
            if (inicio + largo <= desde) continue;
            const offset = Math.max(0, desde - inicio);
            const when = Math.max(c.currentTime, cuando + Math.max(0, inicio - desde));
            const fuente = c.createBufferSource();
            fuente.buffer = buffer;
            const gan = c.createGain();
            fuente.connect(gan).connect(this.mezcla().entradaDe(undefined));
            fuente.start(when, offset);
            const voz = { fuente, gan };
            this.vivos.add(voz);
            fuente.onended = () => this.vivos.delete(voz);
          }
        });
      }
    });
    this.reloj = window.setInterval(() => {
      const ti = this.instante();
      if (ti >= total) {
        if (this.loop) {
          this.iniciarEn(ti - total);
        } else {
          this.parar();
        }
        return;
      }
      this.alPosicion?.(ti, this.parteEn(ti));
    }, 100);
    this.alPosicion?.(t, this.parteEn(t));
  }

  parar(): void {
    if (this.reloj !== null) {
      avisarSonido(this, { que: 'parar', t: Math.max(0, this.instante()) });
      window.clearInterval(this.reloj);
      this.reloj = null;
    }
    for (const m of this.motores.values()) m.parar();
    const ahora = ctx().currentTime;
    for (const v of this.vivos) cortar(v, ahora, 0);
    this.vivos.clear();
    this.alPosicion?.(-1, -1);
  }
}

