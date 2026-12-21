// Las librerías de exportar e importar NO van en el bundle (frontend/vendor/): se arman
// en `assets/vendor/*.min.js` y se cargan recién cuando alguien exporta o importa, como
// three.js en Tablero3D.tsx.

const cargadas = new Map<string, Promise<unknown>>();
const puestos = new Map<string, () => Promise<unknown>>();

/** FUERA DE PIZARRITA (2026-12-10): quien aloja los programas puede traer una librería él mismo (la
 *  entrega trae lamejs adentro), en vez de bajarla de `assets/vendor/`. */
export function ponerCargador(nombre: string, f: () => Promise<unknown>): void {
  puestos.set(nombre, f);
  cargadas.delete(nombre);
}

function cargar<T>(nombre: string): Promise<T> {
  let p = cargadas.get(nombre);
  const puesto = puestos.get(nombre);
  if (!p && puesto) {
    p = puesto();
    cargadas.set(nombre, p);
  }
  if (!p) {
    const url = new URL(`assets/vendor/${nombre}.min.js`, document.baseURI).href;
    p = import(/* @vite-ignore */ url);
    p.catch(() => cargadas.delete(nombre));
    cargadas.set(nombre, p);
  }
  return p as Promise<T>;
}

export const cargarXlsx = () => cargar<typeof import('xlsx')>('xlsx');
export const cargarDocx = () => cargar<typeof import('docx')>('docx');
export const cargarMammoth = async () => (await cargar<{ default: typeof import('mammoth') }>('mammoth')).default;
export const cargarTurndown = async () => (await cargar<{ default: typeof import('turndown') }>('turndown')).default;
export const cargarMarked = async () => (await cargar<{ marked: typeof import('marked').marked }>('marked')).marked;
export const cargarFflate = () => cargar<typeof import('fflate')>('fflate');
// lamejs (LGPL-3.0): va como archivo aparte, que se carga solo para bajar un mp3.
export const cargarLame = () => cargar<typeof import('@breezystack/lamejs')>('lamejs');
// ag-psd (MIT): exportar a .psd desde Pizarrita Shop Pro.
export const cargarAgPsd = () => cargar<typeof import('ag-psd')>('agpsd');
