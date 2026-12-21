import { montajeDesdeOriginal, originalDesdeMontaje } from '../audio/montaje';
import type { Tramo } from '../audio/montaje';
// Registro de reproductores por TARJETA: llave (bolsa:idea) -> elemento <audio>/<video>.
//
// Lo necesitan los que tienen que apretar play y no fueron los que dibujaron la media:
// los botones de recorte, que viven en la barra de acciones y no en la tarjeta, y el
// reproductor de un video cuando el cabezal llega a una nota anclada. Todos ellos
// tienen un identificador y nada más; acá lo cambian por el elemento.
//
// LA LLAVE ES LA TARJETA, NO LA IDEA. Antes era el número de idea, y desde que la
// misma idea puede estar en dos bolsas eso dejó de alcanzar: si el mismo audio se está
// dibujando en dos lugares de la pantalla, los dos elementos se anotaban en el mismo
// renglón y ganaba el último. La nota sonaba —pero en la copia equivocada, y el
// reproductor que se movía y la tarjeta que se iluminaba eran las de allá—. Es la
// misma llave que ya identifica a la tarjeta seleccionada (`llaveIdea` en types.ts).
//
// El tiempo no se guarda acá, solo el elemento: pasarlo hacia arriba por props haría
// re-renderizar el tablero cuatro veces por segundo. Quien lo necesita se engancha a
// los eventos del elemento.
//
// `suscribir` avisa cuando el elemento de una tarjeta aparece o desaparece (montaje
// del reproductor, cambio de tipo de idea, refresco), para reenganchar los listeners
// sin depender del orden en que montan los componentes.

const elementos = new Map<string, HTMLMediaElement>();
const oyentes = new Map<string, Set<() => void>>();

export function registrarMedia(llave: string, el: HTMLMediaElement | null): void {
  if (!llave) return;
  if (el) elementos.set(llave, el);
  else elementos.delete(llave);
  oyentes.get(llave)?.forEach((f) => f());
}

export function mediaDe(llave: string): HTMLMediaElement | null {
  return elementos.get(llave) || null;
}

// Por número de idea (las ACCIONES de las ideas, acciones.ts, nombran a la idea, no a la tarjeta):
// la primera copia que esté en la página.
export function mediaDeIdea(idea: number): HTMLMediaElement | null {
  const fin = ':' + idea;
  let suelto: HTMLMediaElement | null = null;
  for (const [llave, el] of elementos) {
    if (!llave.endsWith(fin)) continue;
    if (el.isConnected) return el;
    suelto = suelto || el;
  }
  return suelto;
}

export function suscribirMedia(llave: string, cb: () => void): () => void {
  let s = oyentes.get(llave);
  if (!s) {
    s = new Set();
    oyentes.set(llave, s);
  }
  s.add(cb);
  return () => {
    const actual = oyentes.get(llave);
    if (!actual) return;
    actual.delete(cb);
    if (actual.size === 0) oyentes.delete(llave);
  };
}

// QUÉ CLIP SUENA AHORA, cuando la media de una tarjeta es una SECUENCIA.
//
// Un video con otros videos pegados se reproduce como una sola cosa: los clips uno
// tras otro bajo una barra continua. El elemento, en cambio, solo conoce el clip que
// está pasando —su `currentTime` empieza de nuevo en cada uno—, así que acá se
// publica dónde cae ese clip dentro de la línea entera.
//
// `idea` es el video que suena (el número de idea, para anclar un marcador CONTRA SU
// CLIP) y `offset` cuántos segundos de la composición quedaron atrás. Sin registro,
// la media es una sola y el offset es 0: los dos relojes son el mismo.
const clips = new Map<string, { idea: number; offset: number }>();

export function registrarClip(llave: string, c: { idea: number; offset: number } | null): void {
  if (!llave) return;
  const antes = clips.get(llave);
  if (c) {
    if (antes && antes.idea === c.idea && antes.offset === c.offset) return;
    clips.set(llave, c);
  } else {
    if (!antes) return;
    clips.delete(llave);
  }
  // Cambiar de clip es, para quien acompaña, lo mismo que cambiar de elemento: hay
  // que volver a acomodarse. Se avisa por el mismo canal.
  oyentes.get(llave)?.forEach((f) => f());
}

export function clipDe(llave: string): { idea: number; offset: number } | null {
  return clips.get(llave) || null;
}

// Cuántos segundos de la composición quedaron atrás del clip que suena. 0 cuando la
// media es una sola, que es el caso de siempre.
export function offsetDe(llave: string): number {
  return clips.get(llave)?.offset || 0;
}

// UNA COSA A LA VEZ. Adentro de una media, sus tarjetas se pueden reproducir sueltas
// con un click —para escuchar solo esa, o mirar solo ese video—, y entonces la
// composición se detiene: **la tarjeta suelta suena sola**. Y al darle play a la
// principal, la suelta se calla y vuelve a sonar el conjunto.
//
// `familias` dice de quién es hija cada tarjeta; `suelto` es la que está sonando por su
// cuenta, si hay alguna. Quien acompaña al padre consulta `esSuelto` para no acomodarla:
// una tarjeta que suena sola no sigue a nadie.
const familias = new Map<string, string>();
let suelto = '';

export function registrarFamilia(llave: string, padre: string | null): void {
  if (!llave) return;
  if (padre) familias.set(llave, padre);
  else familias.delete(llave);
}

export function esSuelto(llave: string): boolean {
  return !!llave && suelto === llave;
}

// EL USUARIO LE DIO PLAY A ESTA. Se llama desde el gesto —el botón, el click sobre el
// video—, NUNCA desde el evento `play` del elemento: un audio que arranca porque
// acompaña al video también emite `play`, y si eso contara como «mandar», la banda
// sonora callaría al video en el mismo instante en que empieza a sonar. Pasó: el video
// arrancaba y se detenía cinco milisegundos después.
//
// Si es una hija, manda ella y se calla todo lo demás de la familia; si es la
// principal, vuelve a mandar el conjunto y se calla la que estaba suelta.
export function mandaAhora(llave: string): void {
  if (!llave) return;
  const padre = familias.get(llave) || '';
  const callar = (otra: string) => {
    if (otra === llave) return;
    const el = elementos.get(otra);
    if (el && !el.paused) el.pause();
  };
  if (padre) {
    suelto = llave;
    callar(padre);
    for (const [hija, suPadre] of familias) {
      if (suPadre === padre) callar(hija);
    }
    return;
  }
  // Manda la principal: se calla la que estaba sonando sola, y NADA MÁS. Callar de
  // paso a todas las hijas apagaría también a las que la acompañan —la banda sonora es
  // parte de lo que acaba de arrancar—, y quién acompaña a quién no se decide acá.
  const antes = suelto;
  suelto = '';
  if (antes && antes !== llave) callar(antes);
}

// LA LÍNEA DE TIEMPO DE UNA COMPOSICIÓN: cuánto dura el conjunto, de qué clips está
// hecho, y cómo llevar el cabezal a un instante suyo.
//
// La publica el reproductor de la media y la usan las tarjetas de adentro, que tienen
// que hablar del TOTAL y no del archivo que suena: un comentario se pone en cualquier
// punto de la composición, también en el segundo minuto de un audio que dura más que
// todos los videos juntos. Sin esto, la regla del ancla medía el clip que estaba
// sonando y no había forma de señalar nada más allá.
export interface LineaComp {
  // Lo que dura el conjunto: la suma de los clips, o lo que alarga si dura más.
  total: number;
  // Los clips en orden, con dónde empieza cada uno. Vacío si la media es una sola.
  clips: { idea: number; offset: number; dura: number }[];
  // Llevar el cabezal a un instante DEL CONJUNTO. Lo resuelve el reproductor, que es
  // el único que sabe en qué clip cae y cómo se lo pide.
  irA: (t: number, sonar: boolean) => void;
}

const lineas = new Map<string, LineaComp>();

export function registrarLinea(llave: string, l: LineaComp | null): void {
  if (!llave) return;
  if (l) lineas.set(llave, l);
  else if (!lineas.delete(llave)) return;
  oyentes.get(llave)?.forEach((f) => f());
}

export function lineaDe(llave: string): LineaComp | null {
  return lineas.get(llave) || null;
}

// EL PADRE YA PASÓ SU MATERIAL EN IMAGEN: de acá en adelante el tiempo lo lleva lo que
// sigue sonando.
//
// Es lo que pasa cuando un audio pegado dura más que los videos: el video se termina o
// se lo deja atrás con un salto, y la composición continúa. Mientras dura eso, quien
// acompaña NO tiene que acomodarse contra el video —está parado donde se acabó—; si lo
// hiciera, devolvería el audio a ese segundo y desharía el salto.
const enCola = new Set<string>();

export function registrarCola(llave: string, cola: boolean): void {
  if (!llave) return;
  if (cola === enCola.has(llave)) return;
  if (cola) enCola.add(llave);
  else enCola.delete(llave);
  oyentes.get(llave)?.forEach((f) => f());
}

export function estaEnCola(llave: string): boolean {
  return enCola.has(llave);
}

// SEGUNDOS DEL ORIGINAL, NO DEL ARCHIVO QUE SUENA.
//
// Un marcador guarda un instante del material original, no del archivo que hay hoy: un
// audio recortado o acelerado se rearma en el servidor y el archivo cambia, pero el
// momento que alguien quiso señalar sigue siendo el mismo. Si se guardaran los
// segundos de lo que suena, cada recorte correría todos los marcadores.
//
// Acá vive, por tarjeta, cómo pasar de un reloj al otro: `desde` es dónde empieza el
// recorte y `vel` cuánto se aceleró. Lo registra la tarjeta de la media al leer su
// config; sin registro, los dos relojes son el mismo.
// Y si el audio tiene MONTAJE (PizarriSound: cortes, pegados, silencios; ver montaje.ts),
// entre el original y lo que suena está además esa lista: `montaje` y cuál de sus archivos
// es el original (`orig`).
export interface Desfase {
  desde: number;
  vel: number;
  montaje?: Tramo[];
  orig?: string;
}
const desfases = new Map<string, Desfase>();

export function registrarDesfase(llave: string, d: Desfase | null): void {
  if (!llave) return;
  if (d) desfases.set(llave, d);
  else desfases.delete(llave);
}

export function desfaseDe(llave: string): Desfase {
  return desfases.get(llave) || { desde: 0, vel: 1 };
}

// Instante del original que corresponde a un instante de lo que suena.
export function aOriginal(llave: string, tRepro: number): number {
  const { desde, vel, montaje, orig } = desfaseDe(llave);
  const t = desde + tRepro * (vel || 1);
  return montaje && montaje.length > 0 && orig ? originalDesdeMontaje(montaje, orig, t) : t;
}

// Y la vuelta. Puede dar negativo o pasarse del final: eso es un marcador que quedó
// FUERA del recorte (o de lo que se cortó), y quien lo dibuje tiene que no dibujarlo.
export function aRepro(llave: string, tOriginal: number): number {
  const { desde, vel, montaje, orig } = desfaseDe(llave);
  const t = montaje && montaje.length > 0 && orig ? montajeDesdeOriginal(montaje, orig, tOriginal) : tOriginal;
  if (t < 0) return -1;
  return (t - desde) / (vel || 1);
}

// Por dónde va el cabezal de una tarjeta, en segundos del original. 0 = no hay
// reproductor o está en el comienzo — y el comienzo no es un ancla.
export function instanteDe(llave: string): number {
  const el = mediaDe(llave);
  if (!el || !(el.currentTime > 0.05)) return 0;
  return aOriginal(llave, el.currentTime);
}
