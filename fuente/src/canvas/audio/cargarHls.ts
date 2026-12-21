import type HlsTipo from 'hls.js';

// hls.js SE CARGA CUANDO HACE FALTA, NO ANTES.
//
// Es la biblioteca más pesada del proyecto por lejos: 385 KB minificados de un
// bundle de 700, o sea más de la mitad, y solo la necesita un tablero que tenga un
// video ya transcodificado. Todos los demás la pagaban igual.
//
// POR QUÉ NO ALCANZA CON `import()` DINÁMICO: el build es de tipo `iife` (un solo
// archivo autoejecutable que la página carga con un <script> común) y ese formato no
// parte el código — Rollup mete el módulo dinámico adentro igual. Cambiar el formato
// a módulos ES arreglaría eso pero cambia cómo carga la página entera, que es
// bastante más riesgo del que este ahorro justifica.
//
// Así que la biblioteca queda FUERA del bundle, servida como archivo propio, y se
// trae inyectando un <script> la primera vez que alguien reproduce un video. Del lado
// de TypeScript solo entra el tipo (`import type` se borra al compilar), así que el
// empaquetador no la ve y no la incluye.
//
// El archivo va en `scripts/vendor/` y no en un CDN: jQuery y los demás sí vienen de
// cdnjs, pero un tablero que no puede reproducir sus videos porque el CDN no
// contesta es peor que 385 KB en el repo. Y así funciona con el servidor aislado.

type Constructor = typeof HlsTipo;

const RUTA = 'scripts/vendor/hls.light.min.js';

// Una sola promesa para todos: si tres videos aparecen a la vez, se inyecta un solo
// <script> y los tres esperan lo mismo.
let pedido: Promise<Constructor | null> | null = null;

function global(): Constructor | undefined {
  return (window as unknown as { Hls?: Constructor }).Hls;
}

export function cargarHls(): Promise<Constructor | null> {
  const ya = global();
  if (ya) return Promise.resolve(ya);
  if (pedido) return pedido;

  pedido = new Promise<Constructor | null>((resolver) => {
    const s = document.createElement('script');
    s.src = RUTA;
    s.async = true;
    s.onload = () => resolver(global() ?? null);
    // Si no se pudo cargar, se devuelve null y el reproductor cae en el <video>
    // pelado: en un navegador que entienda HLS de fábrica (Safari, iOS) el video
    // igual se ve, y en el resto al menos no se rompe nada.
    s.onerror = () => {
      pedido = null; // que un próximo intento pueda volver a probar
      resolver(null);
    };
    document.head.appendChild(s);
  });
  return pedido;
}

// ¿HLS DE FÁBRICA? (2026-10-06, diagnóstico desde el celular de JP) Safari sí. Firefox para Android
// también dice que sí, pero reproduce por el decodificador del teléfono, en una capa aparte: el
// filtro de los colores de la época (y cualquier cosa que lea los cuadros) la deja en blanco al
// segundo. Ahí se usa hls.js, como en el resto, aunque diga que lo entiende solo.
export function hlsNativo(v: HTMLMediaElement): boolean {
  const ua = navigator.userAgent;
  if (/Firefox\//.test(ua) && /Android/.test(ua)) return false;
  return v.canPlayType('application/vnd.apple.mpegurl') !== '';
}
