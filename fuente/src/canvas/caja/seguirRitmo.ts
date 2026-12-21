import { useEffect, useState } from 'react';
import { mediaDe, suscribirMedia, offsetDe, estaEnCola } from '../comun/mediaRegistro';
import { sinAvisar } from './ritmoAudio';

// ACOSTAR UNA CAJA DE RITMOS (O UNA CANCIÓN) SOBRE LA LÍNEA DE TIEMPO DE UN VIDEO.
//
// Es el mismo acompañamiento que `useSeguirAlVideo` hace con un audio, pero el que
// sigue no es un elemento sino un motor: cuando el video anda, el motor arranca en el
// instante de la composición que corresponde (`iniciarEn`), y se acomoda en los
// saltos —no todo el tiempo, por la misma razón de siempre: los dos relojes son de
// tiempo real y no se separan solos—. Una caja SIEMPRE da la vuelta: llena lo que dure
// el video y no lo alarga; pasado el final de la imagen se calla. El volumen y el mute
// del video la gobiernan, como a la banda sonora.
export interface Seguible {
  readonly sonando: boolean;
  parar(): void;
  iniciarEn(t: number): void;
  instante(): number;
  volumenMaestro(volumen: number, mudo: boolean): void;
  silencio: number;
}

const DERIVA = 0.3;
const EVENTOS = ['play', 'pause', 'seeked', 'ended', 'volumechange'];

export function useSeguirRitmo(padre: string, motor: Seguible, activo: boolean): boolean {
  const [sonando, setSonando] = useState(false);
  useEffect(() => {
    if (!activo || !padre) {
      setSonando(false);
      return;
    }
    let soltar: (() => void) | undefined;
    const enganchar = () => {
      soltar?.();
      soltar = undefined;
      const v = mediaDe(padre);
      if (!v) return;
      // Cada navegador sigue a SU video: esto no se cuenta a los demás (sonidoVivo.ts).
      const acomodar = () => sinAvisar(motor, acomodarYa);
      const acomodarYa = () => {
        motor.volumenMaestro(v.volume, v.muted);
        if (estaEnCola(padre) || v.paused || v.ended) {
          if (motor.sonando) motor.parar();
          setSonando(false);
          return;
        }
        const t = v.currentTime + offsetDe(padre);
        if (!motor.sonando || Math.abs(motor.instante() - t) > DERIVA) motor.iniciarEn(t);
        setSonando(true);
      };
      acomodar();
      for (const ev of EVENTOS) v.addEventListener(ev, acomodar);
      soltar = () => {
        for (const ev of EVENTOS) v.removeEventListener(ev, acomodar);
        if (motor.sonando) sinAvisar(motor, () => motor.parar());
        setSonando(false);
      };
    };
    enganchar();
    const dejar = suscribirMedia(padre, enganchar);
    return () => {
      dejar();
      soltar?.();
    };
  }, [padre, motor, activo]);
  return sonando;
}
