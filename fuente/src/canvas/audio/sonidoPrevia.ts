// EL SONIDO DE LA VISTA PREVIA DEL EDITOR DE VIDEO (2026-09-28; JP: «dale con eso», lo que quedaba
// de oír en la vista previa lo que antes solo sonaba en el resultado). Cada <video>/<audio> de la
// vista previa pasa por Web Audio:
//
//   elemento → volumen del clip (fundidos, curva) → efectos del clip → PISTA:
//     preamp → ecualizador (10 bandas) → efectos de la pista → volumen → paneo → «bajar con la voz» → salida
//
// Los efectos se imitan con nodos de Web Audio (eco, reverberación, coro, flanger, trémolo,
// vibrato, distorsión, 8 bits, teléfono, graves, agudos, robot, compresor, normalizar). Tono más
// agudo/grave y quitar ruido no tienen imitación: siguen oyéndose solo en el resultado. Cada efecto
// va con un interruptor (seco/mojado) que se prende y se apaga en su tramo, sin rearmar nada.
//
// «Bajar con la voz» mide el nivel de las pistas que no bajan y, con la misma cuenta que el render
// (umbral 0,02, `level_sc` 1 + 4·baja, razón 2 + 18·baja), baja las que sí.
//
// El contexto de audio nace la primera vez que se aprieta «sonar» (el navegador lo exige); antes
// de eso los elementos suenan solos, con su volumen, como antes. Un elemento enganchado a Web
// Audio ya no suena por su cuenta: todo su volumen pasa por aquí.

import { FRECUENCIAS } from './pizarramp';
import { ctx as ctxComun } from './contextoAudio';
import { Mezcla, limpiarMezcla } from './mezcla';
import { AutoPlugins } from './autoPlugin';
import type { Clip, Efecto, Pista, Proyecto, TipoEfecto } from '../video/montajeVideo';
import { autoEn } from '../video/montajeVideo';

// Los que no se pueden imitar en vivo.
export const SIN_SONIDO_PREVIO: TipoEfecto[] = ['tonoarriba', 'tonoabajo', 'ruido'];

interface Tramo {
  entrada: AudioNode;
  salida: AudioNode;
  parar?: () => void;
}

// Un efecto con su interruptor: `prender(true)` pasa todo por el efecto, `false` lo saltea.
class Interruptor {
  entrada: GainNode;
  salida: GainNode;
  private seco: GainNode;
  private mojado: GainNode;
  private prendido = false;
  constructor(
    private ctx: AudioContext,
    private tramo: Tramo,
  ) {
    this.entrada = ctx.createGain();
    this.salida = ctx.createGain();
    this.seco = ctx.createGain();
    this.mojado = ctx.createGain();
    this.mojado.gain.value = 0;
    this.entrada.connect(this.seco).connect(this.salida);
    this.entrada.connect(tramo.entrada);
    tramo.salida.connect(this.mojado).connect(this.salida);
  }
  prender(si: boolean) {
    if (si === this.prendido) return;
    this.prendido = si;
    const t = this.ctx.currentTime;
    this.seco.gain.setTargetAtTime(si ? 0 : 1, t, 0.01);
    this.mojado.gain.setTargetAtTime(si ? 1 : 0, t, 0.01);
  }
  cerrar() {
    this.tramo.parar?.();
    for (const n of [this.entrada, this.salida, this.seco, this.mojado, this.tramo.entrada, this.tramo.salida]) n.disconnect();
  }
}

function curva(n: number, f: (x: number) => number): Float32Array<ArrayBuffer> {
  const c = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i += 1) c[i] = f((i * 2) / (n - 1) - 1);
  return c;
}

// Un oscilador lento que mueve un parámetro (`base` ± `hondo`).
function lfo(ctx: AudioContext, param: AudioParam, frec: number, base: number, hondo: number): OscillatorNode {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = frec;
  g.gain.value = hondo;
  param.value = base;
  o.connect(g).connect(param);
  o.start();
  return o;
}

// La imitación de cada efecto (como los filtros de `Montaje::efectoAudio`); null = sin imitación.
function armarEfecto(ctx: AudioContext, t: TipoEfecto): Tramo | null {
  const g = () => ctx.createGain();
  const filtro = (tipo: BiquadFilterType, f: number) => {
    const b = ctx.createBiquadFilter();
    b.type = tipo;
    b.frequency.value = f;
    return b;
  };
  switch (t) {
    case 'graves': {
      const b = filtro('lowpass', 300);
      return { entrada: b, salida: b };
    }
    case 'agudos': {
      const b = filtro('highpass', 2000);
      return { entrada: b, salida: b };
    }
    case 'telefono': {
      const a = filtro('highpass', 300);
      const b = filtro('lowpass', 3400);
      const v = g();
      v.gain.value = 1.4;
      a.connect(b).connect(v);
      return { entrada: a, salida: v };
    }
    case 'eco':
    case 'reverb': {
      const e = g();
      const s = g();
      e.connect(s);
      if (t === 'eco') {
        const d = ctx.createDelay(1);
        d.delayTime.value = 0.3;
        const fb = g();
        fb.gain.value = 0.4;
        const w = g();
        w.gain.value = 0.5;
        e.connect(d);
        d.connect(fb).connect(d);
        d.connect(w).connect(s);
      } else {
        // Una sala inventada: ruido que se apaga en 1,6 s.
        const c = ctx.createConvolver();
        const largo = Math.floor(ctx.sampleRate * 1.6);
        const ir = ctx.createBuffer(2, largo, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch += 1) {
          const d = ir.getChannelData(ch);
          for (let i = 0; i < largo; i += 1) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 3);
        }
        c.buffer = ir;
        const w = g();
        w.gain.value = 0.35;
        e.connect(c).connect(w).connect(s);
      }
      return { entrada: e, salida: s };
    }
    case 'coro':
    case 'flanger':
    case 'vibrato': {
      const e = g();
      const s = g();
      const d = ctx.createDelay(0.1);
      const osc =
        t === 'coro' ? lfo(ctx, d.delayTime, 1.5, 0.025, 0.004) : t === 'flanger' ? lfo(ctx, d.delayTime, 0.3, 0.005, 0.003) : lfo(ctx, d.delayTime, 6, 0.004, 0.002);
      e.connect(d);
      if (t === 'vibrato') d.connect(s);
      else {
        e.connect(s);
        const w = g();
        w.gain.value = t === 'coro' ? 0.5 : 0.7;
        d.connect(w).connect(s);
        if (t === 'flanger') {
          const fb = g();
          fb.gain.value = 0.5;
          d.connect(fb).connect(d);
        }
      }
      return { entrada: e, salida: s, parar: () => osc.stop() };
    }
    case 'tremolo': {
      const v = g();
      const osc = lfo(ctx, v.gain, 5, 0.7, 0.3);
      return { entrada: v, salida: v, parar: () => osc.stop() };
    }
    case 'robot': {
      // Modulación en anillo a 50 Hz: la voz de lata.
      const v = g();
      v.gain.value = 0;
      const o = ctx.createOscillator();
      o.frequency.value = 50;
      o.connect(v.gain);
      o.start();
      const s = g();
      s.gain.value = 1.6;
      v.connect(s);
      return { entrada: v, salida: s, parar: () => o.stop() };
    }
    case 'distorsion':
    case 'ochobits': {
      const w = ctx.createWaveShaper();
      w.curve = t === 'distorsion' ? curva(1024, (x) => Math.atan(x * 8) / Math.atan(8) * 0.5) : curva(1024, (x) => Math.round(x * 8) / 8);
      return { entrada: w, salida: w };
    }
    case 'normalizar': {
      // Imitación de loudnorm (2026-09-28): parejo y más fuerte, sin pasarse (compresor + ganancia).
      const c = ctx.createDynamicsCompressor();
      c.threshold.value = -30;
      c.knee.value = 10;
      c.ratio.value = 6;
      c.attack.value = 0.01;
      c.release.value = 0.3;
      const gan = g();
      gan.gain.value = 2.2;
      c.connect(gan);
      return { entrada: c, salida: gan };
    }
    case 'compresor': {
      const c = ctx.createDynamicsCompressor();
      c.threshold.value = -24;
      c.ratio.value = 4;
      return { entrada: c, salida: c };
    }
    default:
      return null;
  }
}

// Una lista de efectos en serie, cada uno con su interruptor.
class Cadena {
  entrada: GainNode;
  salida: GainNode;
  private partes: (Interruptor | null)[];
  constructor(ctx: AudioContext, efectos: Efecto[]) {
    this.entrada = ctx.createGain();
    this.salida = ctx.createGain();
    let ultimo: AudioNode = this.entrada;
    this.partes = efectos.map((e) => {
      const tr = armarEfecto(ctx, e.t);
      if (!tr) return null;
      const i = new Interruptor(ctx, tr);
      ultimo.connect(i.entrada);
      ultimo = i.salida;
      return i;
    });
    ultimo.connect(this.salida);
  }
  // Prende cada efecto según `vivo(e)`.
  ajustar(efectos: Efecto[], vivo: (e: Efecto) => boolean) {
    efectos.forEach((e, i) => this.partes[i]?.prender(vivo(e)));
  }
  cerrar() {
    for (const p of this.partes) p?.cerrar();
    this.entrada.disconnect();
    this.salida.disconnect();
  }
}

const firmaEfectos = (efs?: Efecto[]) => (efs || []).map((e) => e.t).join(',');

interface CadenaClip {
  fuente: MediaElementAudioSourceNode;
  volumen: GainNode;
  efectos: Cadena;
  firma: string;
  pista: string;
}

interface CadenaPista {
  entrada: GainNode;
  pre: GainNode;
  eq: BiquadFilterNode[];
  efectos: Cadena;
  firma: string;
  volumen: GainNode;
  paneo: StereoPannerNode;
  baja: GainNode;
  aLaVoz: boolean; // conectada a la medida de la voz
  // LOS MEDIDORES DE LA PISTA (2026-09-30, JP: «visualizadores de volumen por canal»): lo que sale
  // de la pista, izquierda y derecha, después del paneo.
  medidores: [AnalyserNode, AnalyserNode];
  // A dónde sale (el limitador, o el canal del mixer al que va la pista).
  destino: AudioNode;
}

export class SonidoPrevia {
  ctx: AudioContext | null = null;
  private salida: DynamicsCompressorNode | null = null;
  private voz: AnalyserNode | null = null;
  private muestras = new Float32Array(new ArrayBuffer(4096));
  private clips = new Map<string, CadenaClip>();
  private pistas = new Map<string, CadenaPista>();

  get activo(): boolean {
    return !!this.ctx;
  }

  // Prende el sonido de la vista previa (desde un gesto de la persona). false si no se puede.
  encender(): boolean {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    }
    try {
      // EL CONTEXTO DE TODA LA PÁGINA (2026-09-30): el mismo de la caja, su mixer y los plugins WAM,
      // así las pistas del multipista pueden salir por el mixer (con sus plugins).
      this.ctx = ctxComun();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      // Un limitador al final: el volumen puede pasar de 1 (clip, curva y pista suman).
      this.salida = this.ctx.createDynamicsCompressor();
      this.salida.threshold.value = -1;
      this.salida.knee.value = 0;
      this.salida.ratio.value = 20;
      this.salida.attack.value = 0.003;
      this.salida.release.value = 0.1;
      this.salida.connect(this.ctx.destination);
      this.voz = this.ctx.createAnalyser();
      this.voz.fftSize = 1024;
      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  tiene(id: string): boolean {
    return this.clips.has(id);
  }

  // Engancha el elemento de un clip (una vez en su vida).
  enganchar(id: string, el: HTMLMediaElement, clip: Clip, pista: Pista): boolean {
    const ctx = this.ctx;
    if (!ctx || this.clips.has(id)) return this.clips.has(id);
    try {
      const fuente = ctx.createMediaElementSource(el);
      const volumen = ctx.createGain();
      const efectos = new Cadena(ctx, clip.efectos || []);
      fuente.connect(volumen).connect(efectos.entrada);
      el.volume = 1;
      const cc: CadenaClip = { fuente, volumen, efectos, firma: firmaEfectos(clip.efectos), pista: '' };
      this.clips.set(id, cc);
      this.conectarAPista(cc, pista);
      return true;
    } catch {
      return false;
    }
  }

  soltar(id: string) {
    const c = this.clips.get(id);
    if (!c) return;
    c.efectos.cerrar();
    c.volumen.disconnect();
    c.fuente.disconnect();
    this.clips.delete(id);
  }

  private conectarAPista(c: CadenaClip, pista: Pista) {
    if (c.pista === pista.id) return;
    c.efectos.salida.disconnect();
    c.efectos.salida.connect(this.cadenaPista(pista).entrada);
    c.pista = pista.id;
  }

  private cadenaPista(p: Pista): CadenaPista {
    const ctx = this.ctx!;
    let cp = this.pistas.get(p.id);
    if (cp && cp.firma !== firmaEfectos(p.efectos)) {
      // Cambió la lista de efectos de la pista: se rearma su tramo de efectos.
      cp.eq[cp.eq.length - 1].disconnect();
      cp.efectos.cerrar();
      cp.efectos = new Cadena(ctx, p.efectos || []);
      cp.eq[cp.eq.length - 1].connect(cp.efectos.entrada);
      cp.efectos.salida.connect(cp.volumen);
      cp.firma = firmaEfectos(p.efectos);
    }
    if (cp) return cp;
    const entrada = ctx.createGain();
    const pre = ctx.createGain();
    const eq = FRECUENCIAS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === FRECUENCIAS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f;
      b.Q.value = 1.4;
      b.gain.value = 0;
      return b;
    });
    const efectos = new Cadena(ctx, p.efectos || []);
    const volumen = ctx.createGain();
    const paneo = ctx.createStereoPanner();
    const baja = ctx.createGain();
    let ultimo: AudioNode = entrada.connect(pre);
    for (const b of eq) ultimo = ultimo.connect(b);
    ultimo.connect(efectos.entrada);
    const destino = this.destinoDe(p);
    efectos.salida.connect(volumen).connect(paneo).connect(baja).connect(destino);
    const lados = ctx.createChannelSplitter(2);
    const medidores: [AnalyserNode, AnalyserNode] = [ctx.createAnalyser(), ctx.createAnalyser()];
    medidores.forEach((m, i) => {
      m.fftSize = 512;
      lados.connect(m, i);
    });
    baja.connect(lados);
    cp = { entrada, pre, eq, efectos, firma: firmaEfectos(p.efectos), volumen, paneo, baja, aLaVoz: false, medidores, destino };
    this.pistas.set(p.id, cp);
    return cp;
  }

  // Cada cuadro, por clip: su volumen (sin el de la pista) y qué efectos valen ahora.
  ajustarClip(id: string, c: Clip, pista: Pista, t: number, volumen: number) {
    const cc = this.clips.get(id);
    const ctx = this.ctx;
    if (!cc || !ctx) return;
    if (cc.firma !== firmaEfectos(c.efectos)) {
      cc.volumen.disconnect();
      cc.efectos.cerrar();
      cc.efectos = new Cadena(ctx, c.efectos || []);
      cc.volumen.connect(cc.efectos.entrada);
      cc.firma = firmaEfectos(c.efectos);
      cc.pista = '';
    }
    this.conectarAPista(cc, pista);
    cc.volumen.gain.setTargetAtTime(volumen, ctx.currentTime, 0.01);
    const d = t - c.en;
    cc.efectos.ajustar(c.efectos || [], (e) => d >= (e.desde || 0) - 0.001 && (e.dura === undefined || d < (e.desde || 0) + e.dura));
  }

  // Cada cuadro, por pista: ecualizador, volumen, paneo, efectos en su tramo y bajar con la voz.
  ajustarPistas(pr: Proyecto, t: number, sonando: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    const ahora = ctx.currentTime;
    this.ajustarMixer(pr);
    // Las curvas de los parámetros de los plugins (2026-11-23, autoPlugin.ts).
    if (this.usaMixer && pr.mixer) {
      const m = this.mezclaViva();
      if (m) this.autoPlugins.aplicar(m, pr.mixer, t);
    }
    const usadas = new Set([...this.clips.values()].map((c) => c.pista));
    // El nivel de lo que no baja (la voz), en la misma escala que el render.
    let nivel = 0;
    if (sonando && this.voz) {
      this.voz.getFloatTimeDomainData(this.muestras);
      let suma = 0;
      for (const x of this.muestras) suma += x * x;
      nivel = Math.sqrt(suma / this.muestras.length);
    }
    for (const p of pr.pistas) {
      if (!usadas.has(p.id)) continue;
      const cp = this.cadenaPista(p);
      const destino = this.destinoDe(p);
      if (destino !== cp.destino) {
        try {
          cp.baja.disconnect(cp.destino);
        } catch {
          /* suelto */
        }
        cp.baja.connect(destino);
        cp.destino = destino;
      }
      const eq = p.eq;
      cp.pre.gain.setTargetAtTime(eq ? Math.pow(10, eq.preamp / 20) : 1, ahora, 0.02);
      cp.eq.forEach((b, i) => b.gain.setTargetAtTime(eq ? eq.bandas[i] || 0 : 0, ahora, 0.02));
      // Con automatización, mandan sus puntos (2026-09-30).
      cp.volumen.gain.setTargetAtTime(autoEn(p.auto?.vol, t) ?? (p.vol !== undefined ? p.vol : 1), ahora, 0.02);
      cp.paneo.pan.setTargetAtTime(autoEn(p.auto?.pan, t) ?? (p.pan || 0), ahora, 0.02);
      cp.efectos.ajustar(p.efectos || [], (e) => (e.desde === undefined && e.dura === undefined) || (t >= (e.desde || 0) - 0.001 && (e.dura === undefined || t < (e.desde || 0) + e.dura)));
      // Las que no bajan alimentan la medida de la voz.
      const esVoz = !p.baja;
      if (esVoz !== cp.aLaVoz && this.voz) {
        if (esVoz) cp.baja.connect(this.voz);
        else cp.baja.disconnect(this.voz);
        cp.aLaVoz = esVoz;
      }
      if (p.baja) {
        const oido = 1 + p.baja * 4;
        const razon = 2 + p.baja * 18;
        const sobre = nivel > 0 ? 20 * Math.log10((nivel * oido) / 0.02) : -100;
        const menos = sobre > 0 ? sobre * (1 - 1 / razon) : 0;
        const k = Math.pow(10, -menos / 20);
        // Baja rápido y vuelve despacio (como attack/release del render).
        cp.baja.gain.setTargetAtTime(k, ahora, k < cp.baja.gain.value ? 0.015 : 0.15);
      } else cp.baja.gain.setTargetAtTime(1, ahora, 0.02);
    }
  }

  entradaDePista(p: Pista): AudioNode | null {
    if (!this.ctx) return null;
    return this.cadenaPista(p).entrada;
  }

  // El pico de cada lado de la pista (0…1+), o null si la pista todavía no sonó.
  niveles(pista: string): [number, number] | null {
    const cp = this.pistas.get(pista);
    if (!cp) return null;
    const pico = (m: AnalyserNode) => {
      m.getFloatTimeDomainData(this.muestrasMedidor);
      let x = 0;
      for (const v of this.muestrasMedidor) x = Math.max(x, Math.abs(v));
      return x;
    };
    return [pico(cp.medidores[0]), pico(cp.medidores[1])];
  }
  private muestrasMedidor = new Float32Array(new ArrayBuffer(512 * 4));

  // EL MIXER DEL MULTIPISTA (2026-09-30, JP: «falta el mixer y los buses que tiene PizarriLoops»):
  // el de la caja (mezcla.ts). Cada pista sale al canal `bus` (varias al mismo = un bus) y el master
  // sale al limitador. Sin mixer ni buses, las pistas van directo al limitador, como siempre.
  private mezclaV: Mezcla | null = null;
  private autoPlugins = new AutoPlugins();
  private usaMixer = false;
  private cfgMixer: unknown = undefined;
  mezclaViva(): Mezcla | null {
    if (!this.ctx || !this.salida) return null;
    if (!this.mezclaV) this.mezclaV = new Mezcla(this.salida);
    return this.mezclaV;
  }
  private destinoDe(p: Pista): AudioNode {
    const m = this.usaMixer ? this.mezclaViva() : null;
    return m ? m.entradaDe(p.bus) : this.salida!;
  }
  private ajustarMixer(pr: Proyecto) {
    this.usaMixer = !!pr.mixer || pr.pistas.some((p) => !!p.bus);
    if (!this.usaMixer) return;
    if (pr.mixer !== this.cfgMixer || !this.mezclaV) {
      this.cfgMixer = pr.mixer;
      this.mezclaViva()?.aplicar(limpiarMezcla(pr.mixer));
    }
  }

  // LO QUE SALE, DESVIADO (el render de la mezcla en el navegador): a `nodo` y no a los parlantes;
  // null lo devuelve a los parlantes.
  desviar(nodo: AudioNode | null) {
    if (!this.ctx || !this.salida) return;
    try {
      this.salida.disconnect();
    } catch {
      /* suelto */
    }
    this.salida.connect(nodo || this.ctx.destination);
  }

  cerrar() {
    for (const id of [...this.clips.keys()]) this.soltar(id);
    for (const cp of this.pistas.values()) {
      cp.efectos.cerrar();
      cp.baja.disconnect();
    }
    this.pistas.clear();
    this.mezclaV?.destruir();
    this.mezclaV = null;
    // El contexto es de toda la página: no se cierra, se suelta lo propio.
    try {
      this.salida?.disconnect();
      this.voz?.disconnect();
    } catch {
      /* suelto */
    }
    this.salida = null;
    this.ctx = null;
  }
}
