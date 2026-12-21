import { ctx } from './contextoAudio';
import { crearPlugin, type InstanciaWam } from './wam';

// EL MIXER DE LA CAJA, COMO EL DE FL STUDIO (2026-09-24).
//
// Cada fila sale a una PISTA del mixer (un «insert»): su número vive en la puesta del
// sonido (`pista`, como el «Mixer track» de cada canal en FL) y por defecto cada fila
// tiene la suya. Se puede cambiar, y varias filas pueden ir a la misma pista (un bus).
// Una fila SIN número va directo al master: suena igual que una pista vacía, y así el
// mixer no tiene que escribir nada hasta que alguien lo abre (ahí numera las que falten).
//
// Cada pista, y el master: 10 RANURAS de efectos en serie (plugins WAM de `wam/`), un
// fader, pan, mudo y solo, y un medidor. Lo de la caja vive en `ideas.config.ritmo.mixer`
// —viaja con la caja, junto al tempo—; el pan y el volumen de cada fila siguen en la
// fila (van antes del mixer, como el volumen del canal y el fader del insert en FL).
//
// La cadena de una pista:  entrada → efectos encendidos y ya cargados → fader → pan →
// medidor → master.entrada. La del master termina en el destino que le den (la ganancia
// maestra de la caja, que es la que gobierna el video cuando la caja lo acompaña).

export * from './mezclaConfig';
import { RANURAS, PISTAS_MAX, PISTA_VACIA, pistaDe } from './mezclaConfig';
import type { ConfigMezcla, PistaMezcla } from './mezclaConfig';
interface Vivo {
  plugin: string;
  inst: InstanciaWam | null;
  listo: Promise<void>;
  apagado: boolean;
  estado: string; // el último estado aplicado o guardado, en JSON
}

class Cadena {
  entrada: GainNode;
  fader: GainNode;
  pan: StereoPannerNode | null;
  medidor: AnalyserNode;
  vivos: (Vivo | null)[] = [];
  private muestras = new Float32Array(512);

  constructor(destino: AudioNode) {
    const c = ctx();
    this.entrada = c.createGain();
    this.fader = c.createGain();
    this.pan = typeof c.createStereoPanner === 'function' ? c.createStereoPanner() : null;
    this.medidor = c.createAnalyser();
    this.medidor.fftSize = 512;
    if (this.pan) this.fader.connect(this.pan).connect(this.medidor);
    else this.fader.connect(this.medidor);
    this.medidor.connect(destino);
    this.cablear();
  }

  // entrada → efectos encendidos y cargados → fader.
  cablear(): void {
    try {
      this.entrada.disconnect();
    } catch {
      /* nada */
    }
    let ultimo: AudioNode = this.entrada;
    for (const v of this.vivos) {
      if (!v || !v.inst || v.apagado) continue;
      try {
        v.inst.audioNode.disconnect();
      } catch {
        /* nada */
      }
      ultimo.connect(v.inst.audioNode);
      ultimo = v.inst.audioNode;
    }
    ultimo.connect(this.fader);
  }

  // UNA CURVA LLEVA EL FADER O EL PANEO (la canción de la caja, autoCaja.ts): mientras dura,
  // `poner` —que corre en cada dibujo— no los toca. `llevar` deja el valor en `cuando` y va en
  // rampa al del paso siguiente; `soltarCurvas` devuelve el mando a lo guardado.
  private llevado = { v: false, p: false };
  private ultima: { p: PistaMezcla; callada: boolean } | null = null;
  llevar(que: 'v' | 'p', valor: number, siguiente: number, cuando: number, dur: number): void {
    const mudo = !!this.ultima && (this.ultima.callada || this.ultima.p.mudo);
    try {
      if (que === 'v') {
        this.llevado.v = true;
        this.fader.gain.cancelScheduledValues(cuando);
        this.fader.gain.setValueAtTime(mudo ? 0 : valor / 100, cuando);
        this.fader.gain.linearRampToValueAtTime(mudo ? 0 : siguiente / 100, cuando + dur);
      } else if (this.pan) {
        this.llevado.p = true;
        this.pan.pan.setValueAtTime(Math.min(1, Math.max(-1, valor / 100)), cuando);
        this.pan.pan.linearRampToValueAtTime(Math.min(1, Math.max(-1, siguiente / 100)), cuando + dur);
      }
    } catch {
      /* nada */
    }
  }
  soltarCurvas(): void {
    if (!this.llevado.v && !this.llevado.p) return;
    this.llevado = { v: false, p: false };
    const ahora = ctx().currentTime;
    try {
      this.fader.gain.cancelScheduledValues(ahora);
      this.pan?.pan.cancelScheduledValues(ahora);
    } catch {
      /* nada */
    }
    if (this.ultima) {
      const { p, callada } = this.ultima;
      this.fader.gain.setTargetAtTime(callada || p.mudo ? 0 : p.volumen / 100, ahora, 0.01);
      if (this.pan) this.pan.pan.value = Math.min(1, Math.max(-1, p.pan / 100));
    }
  }

  poner(p: PistaMezcla, callada: boolean): void {
    this.ultima = { p, callada };
    const g = callada || p.mudo ? 0 : p.volumen / 100;
    if (!this.llevado.v) this.fader.gain.setTargetAtTime(g, ctx().currentTime, 0.01);
    if (this.pan && !this.llevado.p) this.pan.pan.value = Math.min(1, Math.max(-1, p.pan / 100));
    let cambio = false;
    for (let i = 0; i < RANURAS; i += 1) {
      const quiere = p.efectos[i] || null;
      const hay = this.vivos[i] || null;
      if (!quiere) {
        if (hay) {
          this.soltar(hay);
          this.vivos[i] = null;
          cambio = true;
        }
        continue;
      }
      if (!hay || hay.plugin !== quiere.plugin) {
        if (hay) this.soltar(hay);
        const vivo: Vivo = { plugin: quiere.plugin, inst: null, apagado: !!quiere.apagado, estado: JSON.stringify(quiere.estado ?? null), listo: Promise.resolve() };
        vivo.listo = crearPlugin(quiere.plugin, quiere.estado).then((inst) => {
          if (this.vivos[i] !== vivo) {
            inst?.audioNode.destroy();
            return;
          }
          vivo.inst = inst;
          this.cablear();
        });
        this.vivos[i] = vivo;
        cambio = true;
        continue;
      }
      if (hay.apagado !== !!quiere.apagado) {
        hay.apagado = !!quiere.apagado;
        cambio = true;
      }
      // Un estado nuevo que llegó de afuera (otro navegador, deshacer): se aplica. El que
      // guardó esta misma página ya está marcado y no se vuelve a poner.
      const e = JSON.stringify(quiere.estado ?? null);
      if (e !== hay.estado) {
        hay.estado = e;
        if (hay.inst && quiere.estado !== undefined && quiere.estado !== null) void hay.inst.audioNode.setState(quiere.estado);
      }
    }
    if (cambio) this.cablear();
  }

  private soltar(v: Vivo): void {
    if (!v.inst) return;
    try {
      v.inst.audioNode.disconnect();
      v.inst.audioNode.destroy();
    } catch {
      /* nada */
    }
    v.inst = null;
  }

  nivel(): number {
    this.medidor.getFloatTimeDomainData(this.muestras);
    let pico = 0;
    for (const x of this.muestras) pico = Math.max(pico, Math.abs(x));
    return pico;
  }

  destruir(): void {
    for (const v of this.vivos) if (v) this.soltar(v);
    this.vivos = [];
    try {
      this.medidor.disconnect();
    } catch {
      /* nada */
    }
  }
}

export type LlavePista = number | 'master';

export class Mezcla {
  private master: Cadena;
  private pistas = new Map<number, Cadena>();
  private cfg: ConfigMezcla = { pistas: {}, master: PISTA_VACIA };

  constructor(destino: AudioNode) {
    this.master = new Cadena(destino);
    this.master.poner(PISTA_VACIA, false);
  }

  private cadena(n: number): Cadena {
    let c = this.pistas.get(n);
    if (!c) {
      c = new Cadena(this.master.entrada);
      this.pistas.set(n, c);
      c.poner(pistaDe(this.cfg, n), this.callada(n));
    }
    return c;
  }

  private callada(n: number): boolean {
    const haySolo = Object.values(this.cfg.pistas).some((p) => p.solo);
    return haySolo && !pistaDe(this.cfg, n).solo;
  }

  // Se llama en cada dibujo: compara y cambia solo lo que cambió.
  aplicar(cfg: ConfigMezcla): void {
    this.cfg = cfg;
    this.master.poner(cfg.master, false);
    for (const k of Object.keys(cfg.pistas)) this.cadena(Number(k));
    for (const [n, c] of this.pistas) c.poner(pistaDe(cfg, n), this.callada(n));
  }

  // A dónde entra el sonido de una fila: su pista, o el master si no tiene.
  entradaDe(pista: number | undefined): AudioNode {
    if (!pista || pista < 1 || pista > PISTAS_MAX) return this.master.entrada;
    return this.cadena(pista).entrada;
  }

  private de(p: LlavePista): Cadena | undefined {
    return p === 'master' ? this.master : this.pistas.get(p);
  }

  // El fader o el paneo de un canal (el master o una pista) llevados por una curva (ver
  // `Cadena.llevar`).
  llevar(p: LlavePista, que: 'v' | 'p', valor: number, siguiente: number, cuando: number, dur: number): void {
    if (p !== 'master' && !(Number.isInteger(p) && p >= 1 && p <= PISTAS_MAX)) return;
    (p === 'master' ? this.master : this.cadena(p)).llevar(que, valor, siguiente, cuando, dur);
  }
  soltarCurvas(): void {
    this.master.soltarCurvas();
    for (const c of this.pistas.values()) c.soltarCurvas();
  }
  // El reloj de audio de la mezcla (para agendar las curvas del fader y del paneo).
  ahora(): number {
    return ctx().currentTime;
  }
  soltarCanal(p: LlavePista): void {
    this.de(p)?.soltarCurvas();
  }

  nivel(p: LlavePista): number {
    return this.de(p)?.nivel() ?? 0;
  }

  instancia(p: LlavePista, ranura: number): InstanciaWam | null {
    const c = p === 'master' ? this.master : this.cadena(p);
    return c.vivos[ranura]?.inst ?? null;
  }

  // Esta página guardó el estado de un plugin: que `aplicar` no lo vuelva a poner.
  marcarEstado(p: LlavePista, ranura: number, estado: unknown): void {
    const v = this.de(p)?.vivos[ranura];
    if (v) v.estado = JSON.stringify(estado ?? null);
  }

  // Cuando todo lo pedido terminó de cargar (para el anillo del play).
  listo(): Promise<void> {
    const todas = [this.master, ...this.pistas.values()];
    return Promise.all(todas.flatMap((c) => c.vivos.map((v) => v?.listo))).then(() => undefined);
  }

  destruir(): void {
    for (const c of this.pistas.values()) c.destruir();
    this.pistas.clear();
    this.master.destruir();
  }
}

