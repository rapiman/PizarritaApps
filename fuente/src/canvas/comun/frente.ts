// LAS VENTANAS DE PL STUDIOS SE PASAN ADELANTE (JP, 2026-09-25): la que se elige o se abre
// queda encima de las otras, como en cualquier escritorio. Antes cada una tenía su capa fija
// (los diálogos de la página en 8500, las ventanitas en 900, el channel rack dentro de la
// hoja) y el mixer tapaba siempre al rack, por más que se lo eligiera.
//
// Una sola pila para todas: al elegir una va al final y se renumera desde BASE. Queda entre
// los diálogos comunes de la página (8500) y los avisos y confirmaciones (9000), que siguen
// arriba de todo. El menú abierto va más arriba todavía (MENU).

// (Los números viven en comun/capas.ts desde el 2026-11-23; se siguen ofreciendo desde acá.)
import { BASE, TOPE } from './capas';
export { BASE, TOPE, MENU, PANEL } from './capas';

// TODAS LAS VENTANAS (JP, 2026-09-30: «la ventana de configuración también queda detrás»): cualquier
// `.pz-dialogo` de la página entra en la pila, menos el mensaje y la confirmación, que siguen arriba de todo (9000).
const SIN_PILA = ':is([data-dialogo="mensaje"], [data-dialogo="confirmar"])';
const SELECTOR = `.cr_flotante, .cr_flotante_sistema, .cr_rack_suelto, .pz-dialogo:not(${SIN_PILA})`;


let pila: HTMLElement[] = [];

export function alFrente(el: HTMLElement | null): void {
  if (!el) return;
  pila = pila.filter((e) => e !== el && e.isConnected);
  pila.push(el);
  // Con demasiadas en la pila, las de más abajo comparten la última capa (no pasa en la práctica).
  pila.forEach((e, i) => {
    e.style.zIndex = String(Math.min(TOPE, BASE + i));
  });
}

const visible = (el: HTMLElement) => el.getClientRects().length > 0;

// ¿Es la de más adelante de las que se ven? (el botón de la barra de tareas la esconde si lo es).
export function estaAlFrente(el: HTMLElement | null): boolean {
  if (!el) return false;
  const vivas = pila.filter((e) => e.isConnected && visible(e));
  return vivas.length > 0 && vivas[vivas.length - 1] === el;
}

let instalado = false;
export function instalarFrente(): void {
  if (instalado || typeof document === 'undefined') return;
  instalado = true;
  // Elegir: tocar cualquier parte de la ventana la trae adelante.
  document.addEventListener(
    'pointerdown',
    (e) => {
      const el = (e.target as HTMLElement | null)?.closest?.(SELECTOR) as HTMLElement | null;
      if (el) alFrente(el);
    },
    true,
  );
  // Abrir: los diálogos de la página se abren por varios caminos (jQuery, dialogo.tsx); se
  // mira cuándo pasan de ocultos a visibles.
  const vigilar = () => {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(`.pz-dialogo[id]:not(${SIN_PILA})`))) {
      if (el.dataset.pzFrente) continue;
      el.dataset.pzFrente = '1';
      let antes = visible(el);
      new MutationObserver(() => {
        const ahora = visible(el);
        if (ahora && !antes) alFrente(el);
        antes = ahora;
      }).observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
    }
  };
  vigilar();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vigilar);
}
