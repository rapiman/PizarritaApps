// LA CAJA DE RITMOS, TOCAR: bajar los sonidos, play/pausa, grabar y tap
// (salió de CajaRitmos.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import type { IdeaData } from '../idea/types';
import { interaccion } from '../comun/interaccion';
import { useSeguirRitmo } from './seguirRitmo';
import {
  MotorRitmo,
  duracionPaso,
  cargarSonido,
  type ConfigRitmo,
  sinAvisar,
} from './ritmoAudio';
import { ideaDeLlave, escucharSonido } from '../audio/sonidoVivo';
import { canalDe } from '../comun/canal';
import { filaMotor } from './cajaDatos';
import type { FilaRitmo } from './ritmoAudio';

export interface EntraTocarCaja {
  /** La caja simple del taller: oye el play de los demás, el suyo no lo manda. */
  soloRecibe?: boolean;
  /** Una caja madre: sus hijas (su play y su parar llegan también a quien mira cada una). */
  hijas?: number[];
  /** La caja de un participante: la madre de la que cuelga (sigue su play, con su tempo). */
  madre?: number;
  alTempoMadre?: (bpm: number | null) => void;
  filasMotor: FilaRitmo[];
  filasMotorRef: React.MutableRefObject<FilaRitmo[]>;
  motor: React.MutableRefObject<MotorRitmo | null>;
  setAhora: React.Dispatch<React.SetStateAction<number>>;
  setCrudo: React.Dispatch<React.SetStateAction<number>>;
  sigueA: string | undefined;
  setSonando: React.Dispatch<React.SetStateAction<boolean>>;
  cfgRef: React.MutableRefObject<ConfigRitmo>;
  ahora: number;
  crudo: number;
  setGrabando: React.Dispatch<React.SetStateAction<boolean>>;
  tocarOPararRef: React.MutableRefObject<() => void>;
  alternarRef: React.MutableRefObject<() => void>;
  alternarGrabarRef: React.MutableRefObject<() => void>;
  soloRejilla: boolean | undefined;
  idCaja: number | undefined;
  llaveCaja: string | undefined;
  filasRef: React.MutableRefObject<IdeaData[]>;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
}

export function useTocarCaja(p: EntraTocarCaja) {
  const { filasMotor, filasMotorRef, motor, setAhora, setCrudo, sigueA, setSonando, cfgRef, ahora, crudo, setGrabando, tocarOPararRef, alternarRef, alternarGrabarRef, soloRejilla, idCaja, llaveCaja, filasRef, guardarCaja, soloRecibe, hijas, madre, alTempoMadre } = p;
  const hijasRef = useRef(hijas);
  hijasRef.current = hijas;
  const alTempoMadreRef = useRef(alTempoMadre);
  alTempoMadreRef.current = alTempoMadre;
  const [cargando, setCargando] = useState(false);
  // SOLO CUANDO CAMBIA LO QUE HAY QUE BAJAR (2026-09-25). Las filas del motor se arman de
  // nuevo en cada refresco del tablero aunque nada haya cambiado, y con eso el anillo de
  // «bajando los sonidos» se prendía y apagaba en cada aviso del tiempo real: era el
  // parpadeo de las cajas. Se mira una llave con lo que de verdad se baja.
  const llaveCarga = JSON.stringify(filasMotor.map((f) => [f.src || '', f.instrumento ? JSON.stringify(f.instrumento) : '']));
  useEffect(() => {
    const filasAhora = filasMotorRef.current;
    const fuentes = Array.from(new Set(filasAhora.map((f) => f.src).filter(Boolean)));
    if (fuentes.length === 0 && !filasAhora.some((f) => f.instrumento)) {
      setCargando(false);
      return;
    }
    let vigente = true;
    setCargando(true);
    // …y los plugins del mixer, que se cargan al ponerlos (`poner` → `aplicar`).
    void Promise.all([...fuentes.map((s) => cargarSonido(s)), motor.current!.listo()]).then(() => {
      if (vigente) setCargando(false);
    });
    return () => {
      vigente = false;
    };
  }, [llaveCarga]);

  useEffect(() => {
    const m = motor.current!;
    m.alPaso = (p, crudo) => {
      setAhora(p);
      setCrudo(crudo);
    };
    return () => {
      m.soltar();
      m.alPaso = null;
    };
  }, []);

  // Acompañando a un video, quien enciende y apaga es el video.
  const acompanando = useSeguirRitmo(sigueA || '', motor.current!, !!sigueA);
  useEffect(() => {
    if (sigueA) setSonando(acompanando);
  }, [sigueA, acompanando]);

  // PLAY ES PLAY/PAUSA Y STOP VUELVE AL COMIENZO (JP, 2026-09-24, como en FL): la pausa
  // guarda dónde iba (en segundos de la caja) y el play sigue desde ahí.
  const posPausa = useRef(0);
  const alternar = () => {
    const m = motor.current!;
    if (m.sonando) {
      const p = m.pasoAhora();
      posPausa.current = p > 0 ? p * duracionPaso(cfgRef.current) : 0;
      // En pausa las luces quedan donde iban (el motor, al parar, las apaga).
      const [a, c] = [ahora, crudo];
      m.parar();
      setAhora(a);
      setCrudo(c);
      setSonando(false);
      setGrabando(false);
    } else {
      m.iniciarEn(posPausa.current);
      setSonando(true);
    }
  };
  // AFUERA, UN SOLO BOTÓN COMO ANTES (JP, 2026-09-25): toca desde el comienzo o para.
  const tocarOParar = () => {
    if (motor.current!.sonando) detener();
    else {
      posPausa.current = 0;
      motor.current!.iniciar();
      setSonando(true);
    }
  };
  tocarOPararRef.current = tocarOParar;
  const detener = () => {
    const m = motor.current!;
    if (m.sonando) m.parar();
    posPausa.current = 0;
    setSonando(false);
    setGrabando(false);
    setAhora(-1);
    setCrudo(-1);
  };
  // Lo que marca el reloj: en SONG, dónde va la playlist; en PAT, desde que empezó.
  const segundos = (): number => {
    const m = motor.current!;
    const dur = duracionPaso(cfgRef.current);
    if (!m.sonando) return posPausa.current;
    const p = Math.max(0, m.pasoAhora());
    const c = m.pasoCancion(p);
    return (c >= 0 ? c : p) * dur;
  };
  alternarRef.current = alternar;
  // GRABAR: enciende la caja si estaba parada. Grabando, oír una fila deja el golpe y el
  // teclado del piano roll deja las notas.
  const alternarGrabar = () => {
    if (!motor.current!.sonando) {
      motor.current!.iniciar();
      setSonando(true);
    }
    setGrabando((g) => !g);
  };
  alternarGrabarRef.current = alternarGrabar;

  // LO QUE SUENA, COMPARTIDO (sonidoVivo.ts): lo que se toca acá lo oyen los demás que
  // miran la pizarrita, y lo que tocan ellos suena acá. El canal es la idea de la caja.
  // (La rejilla de una canción no: su play es el de la canción, que tiene el suyo.)
  const ideaSonido = soloRejilla ? 0 : idCaja || ideaDeLlave(llaveCaja);
  const canal = ideaSonido ? canalDe(ideaSonido, Number(String(llaveCaja || '').split(':')[0]) || 0) : null;
  useEffect(() => {
    const m = motor.current!;
    if (!canal) return;
    // LA CAJA SIMPLE DEL TALLER (2026-10-08, JP: «el play del alumno solo debería tocar lo de él,
    // no activar el de la pizarra grande»): oye el play de los demás, pero el suyo no lo cuenta.
    m.alSonar = soloRecibe
      ? null
      : (a) => {
          const hs = hijasRef.current;
          canal.sonido(hs && hs.length && (a.que === 'play' || a.que === 'parar') ? { ...a, bpm: cfgRef.current.bpm, hijas: hs } : a);
        };
    const remotas = new Map<string, () => void>();
    const filaDe = (llave?: string) => {
      const h = filasRef.current.find((y) => `${y.superior}:${y.idea}` === llave);
      return h ? filaMotor(h, cfgRef.current) : null;
    };
    const dejar = canal.escucharSonido((x) => {
      sinAvisar(m, () => {
        if (x.que === 'play') {
          posPausa.current = x.t || 0;
          // El azar con la semilla de quien dio play: se oye lo mismo.
          if (x.s !== undefined) m.pedirSemilla(x.s);
          m.iniciarEn(x.t || 0);
          setSonando(true);
        } else if (x.que === 'parar' || x.que === 'pausa') {
          if (m.sonando) m.parar();
          posPausa.current = 0;
          setSonando(false);
          setGrabando(false);
          setAhora(-1);
          setCrudo(-1);
        } else if (x.que === 'golpe') {
          const f = filaDe(x.fila);
          if (f) m.tocar(f);
        } else if (x.que === 'nota_ya') {
          const f = filaDe(x.fila);
          if (f && x.n !== undefined) m.tocarNota(f, x.n, x.v ?? 100);
        } else if (x.que === 'nota') {
          const f = filaDe(x.fila);
          if (f && x.n !== undefined && x.id) remotas.set(`${x.pid}:${x.id}`, m.notaDentro(f, x.n, x.v ?? 100));
        } else if (x.que === 'nota_off' && x.id) {
          const k = `${x.pid}:${x.id}`;
          remotas.get(k)?.();
          remotas.delete(k);
        }
      });
    });
    return () => {
      dejar();
      m.alSonar = null;
      remotas.forEach((soltar) => soltar());
    };
  }, [canal, soloRecibe]);

  // EL CELULAR SUPEDITADO (JP, 2026-10-07: «cada uno escucha lo suyo y secuencia lo suyo, pero
  // supeditados a la pizarra principal»): la caja de un participante sigue el play y el parar de
  // su caja madre, desde el mismo instante y con el tempo de ella; suenan solo sus filas. Al parar
  // la madre, vuelve su tempo.
  useEffect(() => {
    if (!madre) return;
    const m = motor.current!;
    const dejar = escucharSonido(madre, (x) => {
      sinAvisar(m, () => {
        if (x.que === 'play') {
          alTempoMadreRef.current?.(x.bpm ?? null);
          posPausa.current = x.t || 0;
          if (x.s !== undefined) m.pedirSemilla(x.s);
          m.iniciarEn(x.t || 0);
          setSonando(true);
        } else if (x.que === 'parar' || x.que === 'pausa') {
          if (m.sonando) m.parar();
          posPausa.current = 0;
          setSonando(false);
          setAhora(-1);
          setCrudo(-1);
          alTempoMadreRef.current?.(null);
        }
      });
    });
    return () => {
      dejar();
      alTempoMadreRef.current?.(null);
    };
  }, [madre]);

  // Tempo y largo se escriben en la tarjeta y se guardan cuando la mano para.
  // Mientras se escribe (o se tapea) cuenta como un gesto en curso: así el refresco
  // del tablero no pisa el valor a medio poner con el que todavía tiene el servidor.
  const pendiente = useRef<number | null>(null);
  const guardarLuego = (patch: Partial<ConfigRitmo>) => {
    if (pendiente.current !== null) window.clearTimeout(pendiente.current);
    else interaccion.inicio();
    pendiente.current = window.setTimeout(() => {
      pendiente.current = null;
      guardarCaja(patch);
      interaccion.fin();
    }, 400);
  };


  // TAP: el tempo con varios toques seguidos. Se promedian los intervalos de la
  // tanda; una pausa de más de dos segundos empieza una tanda nueva.
  const taps = useRef<number[]>([]);
  return { cargando, alternar, tocarOParar, detener, segundos, alternarGrabar, guardarLuego, taps };
}
