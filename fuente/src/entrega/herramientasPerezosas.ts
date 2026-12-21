// LAS HERRAMIENTAS DE LA PÁGINA SUELTA, CUANDO SE USAN (2026-12-21; JP: «la idea era hacer que todo
// fuera más liviano»). Leer y armar video (Mediabunny, el trozo más pesado de la entrega) no se baja
// con la etiqueta: se baja la primera vez que un programa lo pide. El programa no nota la diferencia:
// cada capacidad ya es una promesa. Los filtros de sonido son livianos y sin promesa: van como siempre.
import type { CodificarContenedor, MediosContenedor } from '../canvas/anfitrion/anfitrion';

const medios = () => import('../canvas/herramientas/medios').then((m) => m.MEDIOS_NAVEGADOR);

export const MEDIOS_PEREZOSOS: MediosContenedor = {
  // La onda no necesita Mediabunny: su propio trozo, chico.
  picos: async (direccion) => (await import('../canvas/herramientas/picos')).picosEnElNavegador(direccion),
  medida: async (direccion) => (await medios()).medida!(direccion),
  tira: async (direccion) => (await medios()).tira!(direccion),
  abrirVideo: async (contenido) => (await medios()).abrirVideo!(contenido),
  cuadroEn: async (direccion, t) => (await medios()).cuadroEn!(direccion, t),
};

export const CODIFICAR_PEREZOSO: CodificarContenedor = {
  mp4: async (pedido) => (await import('../canvas/herramientas/mp4')).CODIFICAR_NAVEGADOR.mp4!(pedido),
};
