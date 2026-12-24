// ARMAR EL VIDEO DEL PROYECTO, CUANDO EL CONTENEDOR NO LO ARMA (2026-12-10; JP: «cuadro a cuadro»;
// docs/anfitrion.md, «Qué es del programa y qué del contenedor»). Lo del programa es el significado:
// cómo se ve cada instante del montaje (componerCuadro.ts). Lo del contenedor son las herramientas
// (comun/herramientas.ts): abrir los videos para leer sus cuadros y codificar el mp4. Si falta una,
// falla con 'sin_codificador' y el editor lo avisa.
//
// El sonido llega hecho (las muestras de la mezcla): lo arma el motor del editor por el mismo camino
// que se oye (editorVideoPintar.tsx).
import { Compositor } from './componerCuadro';
import { largoProyecto } from './montajeVideo';
import type { Proyecto } from './montajeVideo';
import type { Sonido } from '../anfitrion/anfitrion';
import { herramientas } from '../comun/herramientas';

export type OpcionesVideo = {
  ancho: number;
  alto: number;
  fps: number;
  /** El sonido de la mezcla, o null si el video va mudo. */
  sonido: Sonido | null;
  /** El contenido de un archivo del proyecto (por defecto, se lo pide a su dirección). */
  leer?: (f: string) => Promise<Blob | null>;
  /** El navegador no codifica sonido: el video sale mudo (hay que decirlo). */
  alQuedarMudo?: () => void;
  alAvanzar?: (fraccion: number) => void;
  cancelado?: () => boolean;
};

const leerDireccion = (f: string) =>
  fetch(f)
    .then((r) => (r.ok ? r.blob() : null))
    .catch(() => null);

export async function armarMp4(pr: Proyecto, op: OpcionesVideo): Promise<Blob> {
  const largo = largoProyecto(pr);
  if (!(largo > 0)) throw new Error('vacio');
  const h = herramientas();
  const codificar = h.codificar?.mp4;
  if (!codificar) throw new Error('sin_codificador');
  const comp = new Compositor(pr, op.ancho, op.alto, { leer: op.leer || leerDireccion, abrirVideo: h.medios?.abrirVideo });
  try {
    await comp.preparar();
    return await codificar({
      lienzo: comp.lienzo,
      fps: op.fps,
      duracion: largo,
      pintar: async (t) => {
        await comp.cuadro(t);
      },
      sonido: op.sonido,
      alQuedarMudo: op.alQuedarMudo,
      alAvanzar: op.alAvanzar,
      cancelado: op.cancelado,
    });
  } finally {
    comp.cerrar();
  }
}
