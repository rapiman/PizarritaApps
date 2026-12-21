import interact from 'interactjs';
import { alFrente, instalarFrente } from './frente';
import { guardarDisposicion, leerDisposicion } from './disposicion';

// EL ESCRITORIO DE PL STUDIOS (JP, 2026-09-25: «que vivan adentro, así funciona el scroll;
// solo las que son de PL Studios»). Como en FL, las ventanas del programa viven DENTRO de su
// ventana principal: el channel rack, el browser, las ventanitas (fila, opciones, atajos,
// nombre), las listas de los menús y los diálogos de la página que son del programa (mixer,
// piano roll, playlist y el plugin abierto desde la caja). Se mueven con el scroll de la hoja,
// la barra de tareas les queda siempre encima y se ordenan entre ellas (frente.ts).
//
// El escritorio es un `div` sin alto pegado bajo la barra de la caja; lo de adentro va con
// `position: absolute` medido desde él. Sin escritorio (la caja afuera, en la hoja) todo
// sigue colgando del cuerpo de la página, como antes.

// Dos lugares: `ventanas`, el escritorio con su propio scroll (JP: «que se active otra scroll
// del lugar donde flotan las ventanas»), y `menus`, la ventana principal entera, para las listas
// de los menús (que no se tienen que cortar en el borde del escritorio).
// (El contexto y `enEscritorio` viven en comun/escritorioCtx.ts desde el 2026-11-23: viajan con los
// programas fuera de Pizarrita. Se siguen ofreciendo desde acá.)
export { EscritorioCtx, useEscritorio, useMenusCaja, enEscritorio } from './escritorioCtx';

// LOS DIÁLOGOS DE LA PÁGINA QUE SON DEL PROGRAMA. Mientras PL Studios esté adentro se mudan al
// escritorio (y vuelven a su lugar al salir). Cada uno recuerda dónde se lo dejó.
const PROPIOS = ['ventana_mixer', 'ventana_pianoroll', 'ventana_playlist', 'ventana_plugin', 'ventana_video'];
const esDelPrograma = (el: HTMLElement) => el.id !== 'ventana_plugin' || el.classList.contains('pl_studios');
const visible = (el: HTMLElement) => el.getClientRects().length > 0;

// Dónde quedó cada una es de la caja (disposicion.ts, 2026-10-08): igual para todos.
function leerLugar(id: string, idea: number): { x: number; y: number } | null {
  try {
    const o = leerDisposicion<{ x: number; y: number } | null>(idea, `escritorio.${id}`, null, ['ventana', 'escritorio', id]);
    return o && Number.isFinite(o.x) && Number.isFinite(o.y) ? o : null;
  } catch {
    return null;
  }
}
function guardarLugar(id: string, p: { x: number; y: number }, idea: number): void {
  guardarDisposicion(idea, `escritorio.${id}`, p);
}

export function adoptarDialogos(esc: HTMLElement, lugarPorDefecto: () => { x: number; y: number }, idea = 0): () => void {
  instalarFrente();
  const casas = new Map<HTMLElement, { padre: Node; siguiente: Node | null }>();
  const observadores: MutationObserver[] = [];
  let cascada = 0;

  const ubicar = (el: HTMLElement) => {
    const d = lugarPorDefecto();
    const p = leerLugar(el.id, idea) || { x: d.x + cascada * 24, y: d.y + cascada * 24 };
    cascada = (cascada + 1) % 6;
    el.style.left = `${Math.max(0, p.x)}px`;
    el.style.top = `${Math.max(0, p.y)}px`;
  };
  const mudar = (el: HTMLElement) => {
    if (el.parentNode === esc) return;
    if (!casas.has(el)) casas.set(el, { padre: el.parentNode as Node, siguiente: el.nextSibling });
    esc.appendChild(el);
    el.classList.add('cr_en_escritorio');
    el.style.position = 'absolute';
    el.style.inset = 'auto';
    el.style.margin = '0';
    ubicar(el);
  };
  const devolver = (el: HTMLElement) => {
    const casa = casas.get(el);
    if (!casa || el.parentNode !== esc) return;
    casa.padre.insertBefore(el, casa.siguiente && casa.siguiente.parentNode === casa.padre ? casa.siguiente : null);
    el.classList.remove('cr_en_escritorio');
    for (const k of ['position', 'inset', 'margin', 'left', 'top', 'zIndex', 'transform'] as const) el.style[k] = '';
    el.removeAttribute('data-x');
    el.removeAttribute('data-y');
  };

  for (const id of PROPIOS) {
    const el = document.getElementById(id);
    if (!el) continue;
    // Arrastrar mueve con `transform` (modales.ts); al soltar se pasa a su lugar y se recuerda.
    const alSoltar = () => {
      if (el.parentNode !== esc) return;
      const x = (parseFloat(el.style.left) || 0) + (parseFloat(el.getAttribute('data-x') || '0') || 0);
      const y = (parseFloat(el.style.top) || 0) + (parseFloat(el.getAttribute('data-y') || '0') || 0);
      el.style.transform = '';
      el.removeAttribute('data-x');
      el.removeAttribute('data-y');
      const p = { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) };
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      guardarLugar(el.id, p, idea);
    };
    interact(el).on('dragend', alSoltar);
    let antes = visible(el);
    const revisar = () => {
      const ahora = visible(el);
      if (ahora && esDelPrograma(el)) {
        if (!antes || el.parentNode !== esc) {
          mudar(el);
          alFrente(el);
        }
      } else if (ahora && !esDelPrograma(el)) {
        devolver(el);
      }
      antes = ahora;
    };
    const obs = new MutationObserver(revisar);
    obs.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
    observadores.push(obs);
    if (antes && esDelPrograma(el)) mudar(el);
    // La limpieza quita el oyente de soltar.
    observadores.push({ disconnect: () => interact(el).off('dragend', alSoltar) } as unknown as MutationObserver);
  }
  return () => {
    for (const o of observadores) o.disconnect();
    for (const el of casas.keys()) devolver(el);
  };
}
