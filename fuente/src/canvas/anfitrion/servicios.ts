// LOS SERVICIOS ENTRE PROGRAMAS (2026-11-23, JP: «podrían funcionar como una especie de plugin que
// se llaman entre ellos, o dll»). Un programa OFRECE algo con un nombre («editar-audio») y otro lo
// PIDE por ese nombre, sin importarlo. Si quien lo ofrece no está instalado, `hayServicio` da
// false y el botón no aparece: la caja sola funciona; con Edit Pro instalado, sus filas se editan.
//
// Lo que se ofrece es CÓMO CARGARLO (un `import()`): nada baja hasta que alguien lo pide.
// Lo obligatorio (el instrumento necesita el motor de la caja) no va por acá: va en el mismo
// paquete, con `import` de siempre.
//
// REGLA: este archivo no importa nada de Pizarrita (pruebas/fronteras.prueba.ts).

const ofrecidos = new Map<string, () => Promise<unknown>>();
const cargados = new Map<string, Promise<unknown>>();

/** Los nombres acordados. Se suman acá para que quien ofrece y quien pide escriban lo mismo. */
export const SERVICIO = {
  editarAudio: 'editar-audio',
  editarVideo: 'editar-video',
  editarImagen: 'editar-imagen',
  // Elegir, subir o grabar un audio para el sampler propio: `elegirAudio(idCaja)` → { url, nombre } | null.
  audiosSampler: 'audios-sampler',
} as const;

export function ofrecerServicio<T>(nombre: string, cargar: () => Promise<T>): void {
  ofrecidos.set(nombre, cargar);
  cargados.delete(nombre);
}

export function hayServicio(nombre: string): boolean {
  return ofrecidos.has(nombre);
}

/** El servicio, cargándolo si hace falta; null si nadie lo ofrece o no cargó. */
export async function pedirServicio<T>(nombre: string): Promise<T | null> {
  const cargar = ofrecidos.get(nombre);
  if (!cargar) return null;
  let p = cargados.get(nombre);
  if (!p) {
    p = cargar();
    cargados.set(nombre, p);
  }
  try {
    return (await p) as T;
  } catch {
    cargados.delete(nombre);
    return null;
  }
}
