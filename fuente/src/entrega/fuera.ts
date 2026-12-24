// LO QUE SALE DE LA ETIQUETA (2026-12-24): las listas de los menús, las ventanas y los avisos cuelgan
// de `<div class="pza_fuera">`, al final de la página. La hoja de la entrega vale ahí igual que adentro
// de `pz-app` (bin/css_entrega.py) y la de la página que aloja no entra.
import { ponerRaizFuera } from '../canvas/comun/raizFuera';

let lugar: HTMLElement | null = null;
export function lugarFuera(): HTMLElement {
  if (!lugar) {
    lugar = document.createElement('div');
    lugar.className = 'pza_fuera';
  }
  if (!lugar.isConnected) document.body.appendChild(lugar);
  return lugar;
}
ponerRaizFuera(lugarFuera);

// LOS AVISOS DE LOS PROGRAMAS («Armando el mp3…», «No se pudo leer el archivo MIDI»), abajo de la
// pantalla. Uno a la vez: el que llega reemplaza al anterior, y se va solo o con un clic.
let aviso: HTMLElement | null = null;
let espera = 0;
export function avisar(texto: string): void {
  if (!aviso) {
    aviso = document.createElement('div');
    aviso.className = 'pza_flotante';
    aviso.setAttribute('role', 'status');
    aviso.addEventListener('click', () => aviso?.remove());
  }
  aviso.textContent = texto;
  if (!aviso.isConnected) lugarFuera().appendChild(aviso);
  window.clearTimeout(espera);
  espera = window.setTimeout(() => aviso?.remove(), Math.max(5000, texto.length * 90));
}
