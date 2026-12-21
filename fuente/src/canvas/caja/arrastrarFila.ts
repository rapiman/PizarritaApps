import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import interact from 'interactjs';
import { interaccion } from '../comun/interaccion';

// ARRASTRAR UNA FILA (de una caja de ritmos o de una canción) DESDE SU MANIJA.
//
// La fila hace de tarjeta del sonido, así que se saca como una tarjeta: arrastrándola.
// No pasa por las dropzones del tablero (aceptan solo `.contenedor`): viaja como
// fantasma con un transform y al soltar se mira DÓNDE quedó. Fuera de la hoja —en el
// aire del tablero— es sacarla, y `alSoltarFuera` recibe la posición en píxeles de la
// capa de voladoras. Sobre la hoja no pasa nada y vuelve a su lugar.
export function useArrastrarFila(
  ref: RefObject<HTMLElement | null>,
  activo: boolean,
  alSoltarFuera: ((pos: { x: number; y: number }) => void) | undefined,
): void {
  const soltarRef = useRef(alSoltarFuera);
  soltarRef.current = alSoltarFuera;
  useEffect(() => {
    const el = ref.current;
    if (!el || !activo) return;
    let dx = 0;
    let dy = 0;
    interact(el).draggable({
      cursorChecker: () => '',
      allowFrom: '.cr_manija',
      listeners: {
        start() {
          interaccion.inicio();
          dx = 0;
          dy = 0;
          el.classList.add('cr_arrastrando');
        },
        move(event) {
          dx += event.dx;
          dy += event.dy;
          el.style.transform = `translate(${dx}px, ${dy}px)`;
        },
        end() {
          try {
            const r = el.getBoundingClientRect();
            const hoja = el.closest('.todo')?.querySelector('#hoja') as HTMLElement | null;
            const vol = el.closest('.todo')?.querySelector('.ideas_voladoras') as HTMLElement | null;
            const hr = hoja?.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const sobreLaHoja = !!hr && cx >= hr.left && cx <= hr.right && cy >= hr.top && cy <= hr.bottom;
            if (!sobreLaHoja && vol && soltarRef.current) {
              const vr = vol.getBoundingClientRect();
              soltarRef.current({
                x: Math.max(0, Math.round(r.left - vr.left)),
                y: Math.max(0, Math.round(r.top - vr.top)),
              });
            }
          } finally {
            el.style.transform = '';
            el.classList.remove('cr_arrastrando');
            interaccion.fin();
          }
        },
      },
    });
    return () => {
      interact(el).unset();
    };
  }, [ref, activo]);
}
