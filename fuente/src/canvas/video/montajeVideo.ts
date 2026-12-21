import type { ConfigMezcla } from '../audio/mezcla';
import { curvaCR, facilitar, indiceCerca, mezclar, ponerClave, tramoEn, valorDePares } from '../dibujo/motorAnimacion';
// EL MONTAJE DE UN VIDEO (2026-09-28, Pizarrita Edit Pro para video; JP: «multitrack, o poder
// mezclar varios videos»). Lo mismo que `montaje.ts` es para un audio, pero en PISTAS: ningún
// archivo se toca; el video es una lista de pedazos de archivos puestos en una línea de
// tiempo, y el servidor la rearma con ffmpeg (el render, que queda como una versión nueva).
// Así deshacer es volver a la lista anterior y un corte no pierde nada del original.
//
// Se guarda en la idea del video, en `config.video` (ver `Proyecto`). La marca «editando»
// (`config.editando`, la misma del audio) decide si la tarjeta muestra el editor.
//
//   pista de video 1  |==clip A==|    |=====clip B=====|
//   pista de video 2        |=C=|                          (C tapa a lo de abajo)
//   pista de audio 1  |========música========|
//
// LAS PISTAS: la primera de video es la de abajo; cada una tapa a las anteriores (lo de arriba
// se ve encima). Las de audio suenan todas juntas. Un clip de video trae su propio sonido
// (enlazado); se le puede quitar (`mudo`) o bajar (`vol`).
//
// LOS TIEMPOS: `en` es dónde empieza el clip en la línea; `a`–`b` es el pedazo del archivo
// (segundos del archivo). Con velocidad `vel`, el clip dura (b − a) / vel en la línea.
// Dentro de una pista los clips no se pisan; entre pistas sí (para eso son).

// ---- los efectos (JP, 2026-09-28: tienen inicio y duración dentro del clip) ----

// Un efecto sobre un pedazo del clip: `desde` y `dura` en segundos DEL CLIP (0 = su comienzo en
// la línea). Sin `dura`, hasta el final del clip. `p` son sus parámetros (0..1 salvo que se diga).
export interface Efecto {
  t: TipoEfecto;
  desde?: number;
  dura?: number;
  p?: number;
}
export type TipoEfecto =
  // video
  | 'byn'
  | 'sepia'
  | 'negativo'
  | 'brillo'
  | 'contraste'
  | 'saturacion'
  | 'desenfoque'
  | 'pixelar'
  | 'vineta'
  | 'grano'
  | 'espejo'
  | 'vhs'
  | 'antiguo'
  | 'procesado'
  | 'fuerte'
  | 'bordes'
  | 'estela'
  | 'ecocuadros'
  | 'kenburns'
  | 'croma'
  | 'estabilizar'
  | 'cga'
  | 'ega'
  | 'colores256'
  | 'macbyn'
  // audio
  | 'eco'
  | 'reverb'
  | 'telefono'
  | 'graves'
  | 'agudos'
  | 'robot'
  | 'coro'
  | 'flanger'
  | 'tremolo'
  | 'vibrato'
  | 'distorsion'
  | 'ochobits'
  | 'tonoarriba'
  | 'tonoabajo'
  | 'ruido'
  | 'normalizar'
  | 'compresor';

export const EFECTOS_VIDEO: TipoEfecto[] = [
  'byn', 'sepia', 'negativo', 'brillo', 'contraste', 'saturacion', 'antiguo', 'procesado', 'fuerte', 'desenfoque', 'pixelar',
  'vineta', 'grano', 'bordes', 'espejo', 'vhs', 'estela', 'ecocuadros', 'kenburns', 'croma', 'estabilizar',
  'cga', 'ega', 'colores256', 'macbyn',
];
export const EFECTOS_AUDIO: TipoEfecto[] = [
  'eco', 'reverb', 'coro', 'flanger', 'tremolo', 'vibrato', 'distorsion', 'ochobits', 'telefono', 'graves', 'agudos', 'robot',
  'tonoarriba', 'tonoabajo', 'ruido', 'normalizar', 'compresor',
];
// Los que tienen un «cuánto» (0..1) que se ajusta con una barra.
export const CON_CUANTO: TipoEfecto[] = ['brillo', 'contraste', 'saturacion', 'desenfoque', 'pixelar', 'vineta', 'grano', 'kenburns', 'estela'];

// LAS TRANSICIONES (JP, 2026-09-28: «me faltan fundidos y transiciones»). Van en el clip que
// ENTRA: `d` segundos al comienzo del clip, durante los que se pisa con el final del clip anterior
// de la misma pista (por eso, al ponerla, lo que viene se corre `d` a la izquierda). Los nombres
// son los de PizarriPoint más los de `xfade` de ffmpeg; `lado` para las que tienen dirección.
export type TipoTransicion =
  | 'fundido'
  | 'negro'
  | 'blanco'
  | 'grises'
  | 'disolver'
  | 'cuadritos'
  | 'pixelar'
  | 'desenfoque'
  | 'cortina'
  | 'deslizar'
  | 'cubrir'
  | 'revelar'
  | 'persiana'
  | 'iris'
  | 'reloj'
  | 'diagonal'
  | 'apretar'
  | 'acercar'
  | 'rebanadas'
  | 'viento'
  | 'parpadeo';
export const TRANSICIONES: TipoTransicion[] = [
  'fundido', 'negro', 'blanco', 'grises', 'disolver', 'cuadritos', 'pixelar', 'desenfoque', 'cortina', 'deslizar',
  'cubrir', 'revelar', 'persiana', 'iris', 'reloj', 'diagonal', 'apretar', 'acercar', 'rebanadas', 'viento', 'parpadeo',
];
export const CON_LADO: TipoTransicion[] = ['cortina', 'deslizar', 'cubrir', 'revelar', 'rebanadas', 'viento', 'diagonal'];
export type Lado = 'izq' | 'der' | 'arriba' | 'abajo';
export interface Transicion {
  t: TipoTransicion;
  d: number;
  lado?: Lado;
}

// Un fundido al comienzo o al final del clip: `d` segundos, desde/hacia `color`.
export interface Fundido {
  d: number;
  color?: 'negro' | 'blanco' | 'nada';
}

// UN TÍTULO (JP, 2026-09-28: «títulos y textos»): un clip de una pista de video sin archivo
// (`f` = ''), que muestra un texto encima de lo de abajo. `tam` es el alto de la letra en fracción
// del alto del cuadro; `donde`, en qué parte del cuadro va.
export interface Titulo {
  s: string;
  tam?: number;
  color?: string;
  fondo?: 1;
  donde?: 'arriba' | 'centro' | 'abajo';
  // (2026-09-28) La letra: una fuente del fondo común (sin valor, «Sin serifa»), negrita (sin
  // valor = sí, como antes; 0 = no), cursiva, subrayado y alineación de los renglones.
  fuente?: number;
  negrita?: 0;
  cursiva?: 1;
  subrayado?: 1;
  alinear?: 'izquierda' | 'centro' | 'derecha';
  // Contorno de la letra (su color; sin valor, sin contorno) y sombra (sin valor = sí cuando no
  // hay fondo, como antes; 0 = no).
  contorno?: string;
  sombra?: 0;
  // Solo en el pedido del render (no se guarda): el PNG del título dibujado en el navegador.
  img?: string;
}

// ¿Es una imagen quieta? (una foto puesta en una pista de video dura lo que se quiera)
export const esImagen = (f: string): boolean => /\.(jpe?g|png|webp|gif|glb|gltf|stl|obj)(\?|$)/i.test(f);
// Un modelo 3D (2026-09-29, modeloVideo.ts) cuenta como una imagen: sin tiempo propio ni sonido.
export const esModelo = (f: string): boolean => /\.(glb|gltf|stl|obj)(\?|$)/i.test(f);
// ¿Tiene archivo con tiempo propio? (los títulos y las imágenes no: se estiran lo que se quiera)
export const sinTiempo = (c: Clip): boolean => !!c.texto || !!c.quieto || esImagen(c.f);

export interface Clip {
  id: string;
  // La idea de donde vino (un audio o video pegado, o del Browser): para abrirla en Pizarrita Edit Pro.
  idea?: number;
  // Su nombre (el de la idea o «Grabación»), para rotularlo aunque el archivo cambie de versión.
  n?: string;
  // El título, si este clip es un texto (sin archivo).
  texto?: Titulo;
  // UN CUADRO CONGELADO: muestra quieto el cuadro `a` del archivo durante todo el clip (sin sonido).
  quieto?: 1;
  // Girado (grados a la derecha) y dado vuelta de arriba a abajo (el espejo es un efecto).
  giro?: 90 | 180 | 270;
  voltear?: 1;
  // El archivo (ruta en images/uploads). De un video subido es su `master.m3u8`: el navegador lo
  // mira en HLS y el servidor, al rearmar, usa el original que quedó junto al HLS
  // (`hls/original.*`) si existe.
  f: string;
  a: number;
  b: number;
  en: number;
  r?: 1; // al revés
  vel?: number; // 1 = normal
  vol?: number; // 1 = como está
  mudo?: 1; // un video sin su sonido
  entra?: Fundido;
  sale?: Fundido;
  // La transición con el clip anterior de la pista (ver `Transicion`).
  trans?: Transicion;
  efectos?: Efecto[];
  // Dónde se ve en el cuadro (imagen dentro de imagen), en fracciones del cuadro. Sin esto,
  // ocupa todo el cuadro. `op` = opacidad (1 = entera).
  caja?: { x: number; y: number; w: number; h: number };
  // CÓMO ENTRA EN SU LUGAR (2026-09-28): sin esto, encajado entero (con franjas); `llenar` lo cubre
  // recortando los bordes que sobran; `real`, un píxel del archivo por uno del video.
  ajuste?: 'llenar' | 'real';
  op?: number;
  // LA CURVA DE VOLUMEN (2026-09-28): puntos [segundo DEL ARCHIVO, ganancia 0..2]; entre dos
  // puntos la ganancia va en línea recta, antes del primero y después del último queda la de la
  // punta. Va en segundos del archivo para que cortar, dividir, estirar o dar vuelta el clip no
  // la corra de su lugar. Se multiplica con `vol`.
  curva?: [number, number][];
  // EL ENCUADRE (2026-09-28): qué parte de la imagen se ve, agrandada a todo el lugar del clip.
  // `z` es el lado del recorte en fracción de la imagen (1 = entera; 0,5 = la mitad, el doble de
  // cerca) y `x`, `y` su esquina de arriba a la izquierda (fracciones). Se mide sobre la imagen ya
  // girada. Mantiene la forma de la imagen (no deforma).
  encuadre?: Encuadre;
  // UN DIBUJO (2026-09-28): el clip es una imagen PNG transparente hecha en el editor (`f`) y esto
  // son sus trazos, para poder volver a editarlo.
  dibujo?: Dibujo;
  // UN MODELO 3D (2026-09-29, modeloVideo.ts): `f` es el archivo del modelo; la cámara (su vista, si
  // gira solo) y la animación son las del modelo cuando se puso.
  modelo?: ModeloClip;
  // UNA ANIMACIÓN DE PIZARRANIMATOR (2026-10-13, animacionVideo.tsx): viva, como un modelo 3D — se dibuja
  // de la animación tal como esté cuando se mira o se arma el video. `f` es solo una marca.
  animacion?: AnimacionClip;
  // EL MOVIMIENTO (2026-09-28; JP: «que se mueva… línea recta primero, pero si se puede lo otro»):
  // puntos clave en segundos DEL CLIP; entre dos puntos el clip va de uno al otro.
  mov?: Movimiento;
  // UN GRUPO (2026-09-28): los clips con el mismo `grupo` se mueven y se borran juntos.
  grupo?: string;
}

// Un punto clave: `x`, `y` = cuánto se corre el centro (fracciones del cuadro); `s` = tamaño
// (1 = como está); `r` = giro en grados; `o` = opacidad (0..1). `suave`: el tramo que llega a este
// punto arranca y frena de a poco (si no, va parejo).
export interface PuntoMov {
  t: number;
  x: number;
  y: number;
  s: number;
  r: number;
  o: number;
  suave?: 1;
}
// `curvo`: el camino pasa por los puntos en curva (Catmull-Rom) en vez de en línea recta.
export interface Movimiento {
  p: PuntoMov[];
  curvo?: 1;
}
export type EstadoMov = Omit<PuntoMov, 't' | 'suave'>;
export const QUIETO: EstadoMov = { x: 0, y: 0, s: 1, r: 0, o: 1 };

export interface Encuadre {
  x: number;
  y: number;
  z: number;
}

// El cuadro de un dibujo animado en el segundo `tl` del clip: el que toca (se repite), o en su
// momento si es pintado sobre el video (después del último, ninguno: -1).
export function cuadroEn(d: Dibujo, tl: number, total: number): number {
  const k = Math.floor(Math.max(0, tl) * (d.fps || 8) + 1e-6);
  if (d.sincro) return k < total ? k : -1;
  return total > 0 ? k % total : -1;
}

// ¿Es un cuadro a cuadro? (con los trazos en memoria o guardados aparte)
export const esCuadroACuadro = (d?: Dibujo): boolean => !!d && (!!d.sincro || (d.n || 0) > 1 || (d.cuadros?.length || 0) > 1);

// Los trazos de un dibujo: `a` es la forma del lienzo (ancho / alto); cada trazo tiene su color,
// su grosor (`g`, en fracción del alto) y sus puntos (x, y, x, y… en fracciones del lienzo).
export interface AnimacionClip {
  idea: number;
  // La pizarrita donde está puesta (el Director Cut), para leerla.
  bolsa: number;
  // Su config (cuadros por segundo y cuántos cuadros) de cuando se puso o se miró por última vez.
  config?: string;
  // Apagados a mano (JP: repetir y transparente, «desactivables»).
  sinBucle?: 1;
  conFondo?: 1;
  // FUERA DE PIZARRITA (2026-12-21): la dirección del paquete de la animación dentro del documento (el
  // `.zip` de Director Cut; dibujo/paqueteAnimacion.ts). Sin esto, los datos los da el contenedor.
  paquete?: string;
}

export interface ModeloClip {
  vista: { az: number; pol: number; zoom: number } | null;
  gira?: 1;
  balanceo?: 1;
  animacion?: string;
}

export interface Dibujo {
  a: number;
  t: Trazo[];
  // QUE SE VAYA DIBUJANDO (2026-09-28): en cuántos segundos (desde el comienzo del clip) aparecen los
  // trazos, en el orden en que se hicieron y a velocidad pareja. `mapa` es la imagen del «cuándo»
  // de cada punto (gris 0..254; 255 = nunca) que usa el render.
  trazar?: number;
  mapa?: string;
  // CUADRO A CUADRO (2026-09-28): una animación de varios dibujos que se repite; `f` del clip es el
  // primer cuadro (`…/c_000.png`) y los demás están al lado (`c_001.png`…). Sin tope de cuadros
  // (JP): los trazos NO van en el montaje sino en la misma carpeta, en tandas (`t_00000.txt`, …: el sitio no sirve .json):
  // `n` es cuántos cuadros hay y `lotes`, dónde empieza cada tanda. `cuadros` solo vive en memoria
  // (mientras se dibuja o después de leer las tandas; ver `dibujoTrazos.ts`).
  cuadros?: Trazo[][];
  n?: number;
  lotes?: number[];
  fps?: number;
  // (2026-09-28) Guardado solo con sus trazos: los cuadros (PNG) los dibuja el servidor al armar el
  // video; `f` apunta al primer cuadro, que todavía puede no existir.
  desdeTrazos?: 1;
  // PINTAR SOBRE EL VIDEO (2026-09-28; JP: «si yo quiero pintar todo el video»): cada cuadro va
  // en su momento (el cuadro k en el segundo k / fps del clip) y NO se repite; un cuadro sin trazos
  // queda vacío (se ve el video limpio). Solo los cuadros pintados tienen su PNG (`c_%03d.png`).
  sincro?: 1;
}
export interface Trazo {
  c: string;
  g: number;
  p: number[];
  b?: 1; // goma (2026-09-28): borra lo pintado antes en el mismo dibujo
}

// EL ECUALIZADOR DE UNA PISTA (2026-09-28; JP: «el EQ del PizarrAmp como efecto de pista»): las
// diez bandas de PizarrAmp (60 Hz … 16 kHz, ±12 dB) y el preamp.
export interface EqPista {
  preamp: number;
  bandas: number[];
}

export interface Pista {
  id: string;
  tipo: 'video' | 'audio';
  clips: Clip[];
  mute?: 1;
  solo?: 1;
  bloq?: 1;
  vol?: number;
  pan?: number; // −1 izquierda … 1 derecha
  efectos?: Efecto[]; // de audio, sobre toda la pista (desde/dura en segundos de la línea)
  eq?: EqPista;
  // BAJAR CUANDO HAY VOZ (2026-09-28, «ducking»): esta pista (la música) baja sola mientras suena
  // lo de las otras pistas que no bajan. `baja` es cuánto (0..1: 0,5 ≈ a la mitad; 1 ≈ casi nada).
  baja?: number;
  // EL CANAL DEL MIXER (2026-09-30, multipista): a qué canal sale la pista (1…32). Varias al mismo
  // canal = un bus. Sin número (y sin mixer), directo a la salida.
  bus?: number;
  // (2026-09-30) El nombre y el color de la pista (multipista).
  nombre?: string;
  color?: string;
  // LA AUTOMATIZACIÓN DE LA PISTA (2026-09-30, JP, el «read» de Pro Tools): puntos [segundo de la
  // línea, valor] del volumen (0…2, 1 = como está) y del paneo (−1…1). Entre puntos, en línea recta;
  // antes del primero y después del último, su valor. Con puntos, mandan sobre `vol` y `pan`.
  auto?: { vol?: [number, number][]; pan?: [number, number][] };
  // EL MODO DE AUTOMATIZACIÓN (2026-11-23, video/grabarAuto.ts, como en Pro Tools): sin modo se
  // lee la curva; 't' (toque) graba el movimiento de una perilla mientras suena y al soltar vuelve a
  // lo que había; 'l' (retener) igual, pero lo último sigue hasta que se para.
  modoAuto?: ModoAuto;
}

export type ModoAuto = 't' | 'l';

// La cuenta es la del motor común (`valorDePares`).
export function autoEn(pts: [number, number][] | undefined, t: number): number | null {
  return valorDePares(pts, t, 1e-6);
}
// ¿Algo se mueve solo? Las curvas de una pista y también las del fader y el paneo de un canal del
// mixer o del master (2026-12-21: con solo esas, la mezcla iba al servidor, que no las aplica). Las de
// un parámetro de un plugin ya mandan la mezcla al navegador por el plugin (`tieneWam`).
const canalConAuto = (c?: { auto?: { v?: unknown[]; p?: unknown[] } }) => !!(c?.auto?.v?.length || c?.auto?.p?.length);
export const tieneAuto = (pr: Proyecto): boolean =>
  pr.pistas.some((p) => !!(p.auto?.vol?.length || p.auto?.pan?.length)) ||
  canalConAuto(pr.mixer?.master) ||
  Object.values(pr.mixer?.pistas || {}).some(canalConAuto);

export interface Proyecto {
  v: 1;
  pistas: Pista[];
  // LA LÍNEA MAGNÉTICA (2026-09-28; JP: «más Final Cut»): la primera pista de video es la historia
  // principal: lo que se saca, se recorta o se mueve ahí corre lo que viene (no deja huecos), y lo de
  // las otras pistas va enganchado al clip de la principal que tiene debajo (ver lineaMagnetica.ts).
  // `libre` la apaga: las pistas vuelven a ser libres, como en Premiere.
  libre?: 1;
  // LOS SUBTÍTULOS (2026-09-28; JP: «subtítulos… dale»): renglones con su comienzo y su final en la
  // línea. Se bajan como .srt y, con `subsGrabar`, van escritos en el video.
  subtitulos?: Subtitulo[];
  subsGrabar?: 1;
  // EL TAMAÑO DEL VIDEO QUE SALE (2026-09-28), en píxeles. Sin esto, el del primer clip.
  cuadro?: { w: number; h: number };
  // Marcadores de la línea (segundos), para ubicarse.
  marcas?: number[];
  // EL MIXER DEL MULTIPISTA (2026-09-30): el de PizarriLoops (mezcla.ts), con sus canales, sus
  // ranuras de plugins WAM y el master. Con algún plugin, la mezcla se arma en el navegador.
  mixer?: ConfigMezcla;
  // LOS CARRILES DE AUTOMATIZACIÓN (2026-11-23, CarrilAuto.tsx): debajo de una pista, uno por curva.
  // `p` es la pista; `k`, qué curva muestra (la clave de autoCurvas.ts: 'vol', 'pan' o la de un
  // parámetro de un plugin). Las curvas mismas viven donde siempre (la pista o el plugin).
  carriles?: Carril[];
}

export interface Carril {
  p: string;
  k: string;
}

// Los carriles que sirven: de una pista que existe, con una clave razonable, sin repetir.
export function limpiarCarriles(c: unknown, pistas: Pista[]): Carril[] | undefined {
  if (!Array.isArray(c)) return undefined;
  const ids = new Set(pistas.map((p) => p.id));
  const vistos = new Set<string>();
  const sal: Carril[] = [];
  for (const x of c.slice(0, 200)) {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    if (typeof o.p !== 'string' || typeof o.k !== 'string' || !ids.has(o.p) || !o.k || o.k.length > 200) continue;
    const llave = `${o.p}|${o.k}`;
    if (vistos.has(llave)) continue;
    vistos.add(llave);
    sal.push({ p: o.p, k: o.k });
  }
  return sal.length ? sal : undefined;
}

export interface Subtitulo {
  id: string;
  en: number;
  fin: number;
  s: string;
}

// El .srt de los subtítulos (tiempos de la línea).
export function textoSrt(subs: Subtitulo[]): string {
  const hms = (t: number) => {
    const ms = Math.max(0, Math.round(t * 1000));
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    const r = ms % 1000;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
  };
  return subs
    .filter((x) => x.s.trim() && x.fin > x.en)
    .sort((a, b) => a.en - b.en)
    .map((x, i) => `${i + 1}\n${hms(x.en)} --> ${hms(x.fin)}\n${x.s.trim()}\n`)
    .join('\n');
}

// Cuánto dura una fuente que se puso en la línea: lo guarda el editor para no volver a medir.
export type Duraciones = Record<string, number>;

const MINIMO = 0.001;
const redondo = (v: number) => Math.round(v * 1000) / 1000;

let contador = 0;
export function nuevoId(prefijo: string): string {
  contador += 1;
  return `${prefijo}${Date.now().toString(36)}${contador.toString(36)}`;
}

// ---- medidas ----

export const velDe = (c: Clip): number => (c.vel && c.vel > 0 ? c.vel : 1);
export const largoClip = (c: Clip): number => (c.b - c.a) / velDe(c);
export const finClip = (c: Clip): number => c.en + largoClip(c);
export const finPista = (p: Pista): number => p.clips.reduce((m, c) => Math.max(m, finClip(c)), 0);
export const largoProyecto = (pr: Proyecto): number => pr.pistas.reduce((m, p) => Math.max(m, finPista(p)), 0);

// El segundo del ARCHIVO que se ve en el instante `t` de la línea (dentro del clip).
export function tiempoFuente(c: Clip, t: number): number {
  if (c.quieto) return c.a;
  const d = Math.max(0, Math.min(largoClip(c), t - c.en)) * velDe(c);
  return c.r ? c.b - d : c.a + d;
}

// El clip de la pista que cubre el instante `t` (o null: ahí la pista está vacía).
export function clipEn(p: Pista, t: number): Clip | null {
  // En una transición hay dos: vale el que entra (el de más adelante).
  let hallado: Clip | null = null;
  for (const c of p.clips) if (t >= c.en - MINIMO && t < finClip(c) - MINIMO) hallado = c;
  return hallado;
}

// Pistas en orden de dibujo: primero las de video de abajo hacia arriba.
export const pistasVideo = (pr: Proyecto): Pista[] => pr.pistas.filter((p) => p.tipo === 'video');
export const pistasAudio = (pr: Proyecto): Pista[] => pr.pistas.filter((p) => p.tipo === 'audio');

// ¿Suena/se ve esta pista? (mute y solo, como en una consola).
export function pistaActiva(pr: Proyecto, p: Pista): boolean {
  if (p.mute) return false;
  const haySolo = pr.pistas.some((q) => q.solo && q.tipo === p.tipo);
  return !haySolo || !!p.solo;
}

// ---- el proyecto inicial ----

// Un video recién puesto en edición: una pista de video con él entero, y una de audio vacía.
// Con llaves fijas (2026-09-28): dos personas que abren a la vez un video sin montaje parten del
// mismo, y los cambios de cada una (por llave, ver montajeVivo.ts) calzan.
export function proyectoInicial(f: string, dura: number): Proyecto {
  return {
    v: 1,
    pistas: [
      { id: 'pv0', tipo: 'video', clips: dura > 0 ? [{ id: 'c0', f, a: 0, b: redondo(dura), en: 0 }] : [] },
      { id: 'pa0', tipo: 'audio', clips: [] },
    ],
  };
}

// EL MULTIPISTA DE UN AUDIO (2026-09-30, Pizarrita Edit Pro): solo pistas de audio, libres (sin la
// línea magnética, que es de la pista principal de video). La primera trae el audio mismo.
export function proyectoAudioInicial(f: string, dura: number, n?: string): Proyecto {
  return {
    v: 1,
    libre: 1,
    pistas: [
      { id: 'pa0', tipo: 'audio', clips: dura > 0 ? [{ id: 'c0', f, a: 0, b: redondo(dura), en: 0, ...(n ? { n } : {}) }] : [] },
      { id: 'pa1', tipo: 'audio', clips: [] },
      { id: 'pa2', tipo: 'audio', clips: [] },
    ],
  };
}

// Lee lo guardado en `config.video` (o `config.multipista`, con `sinVideo`), sin confiar en su forma.
export function leerProyecto(x: unknown, sinVideo = false): Proyecto | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as { v?: number; pistas?: unknown };
  if (o.v !== 1 || !Array.isArray(o.pistas)) return null;
  const pistas: Pista[] = [];
  for (const p of o.pistas as Pista[]) {
    if (!p || (p.tipo !== 'video' && p.tipo !== 'audio') || !Array.isArray(p.clips)) continue;
    const clips = p.clips.filter(
      (c) => c && typeof c.f === 'string' && isFinite(c.a) && isFinite(c.b) && isFinite(c.en) && c.b - c.a > MINIMO,
    );
    const limpia: Pista = { ...p, id: String(p.id || nuevoId('p')), clips: ordenar(clips) };
    if (limpia.modoAuto !== undefined && limpia.modoAuto !== 't' && limpia.modoAuto !== 'l') delete limpia.modoAuto;
    pistas.push(limpia);
  }
  const conCarriles = (pr: Proyecto): Proyecto => {
    const carriles = limpiarCarriles(pr.carriles, pr.pistas);
    const { carriles: _antes, ...resto } = pr;
    return carriles ? { ...resto, carriles } : resto;
  };
  if (sinVideo) return pistas.some((p) => p.tipo === 'audio') ? conCarriles({ ...(o as Proyecto), pistas: pistas.filter((p) => p.tipo === 'audio') }) : null;
  if (!pistas.some((p) => p.tipo === 'video')) return null;
  return conCarriles({ ...(o as Proyecto), pistas });
}

const ordenar = (cs: Clip[]): Clip[] => cs.slice().sort((x, y) => x.en - y.en);

// ---- cortar un clip ----

// El pedazo [x, y) de la LÍNEA de un clip, como clip nuevo (con `en` = x). Los efectos y los
// fundidos se quedan con la parte que les toca.
function partirClip(c: Clip, x: number, y: number): Clip | null {
  const x0 = Math.max(x, c.en);
  const y0 = Math.min(y, finClip(c));
  if (y0 - x0 <= MINIMO) return null;
  const v = velDe(c);
  const d0 = (x0 - c.en) * v;
  const d1 = (y0 - c.en) * v;
  const a = c.r ? c.b - d1 : c.a + d0;
  const b = c.r ? c.b - d0 : c.a + d1;
  const nuevo: Clip = { ...c, id: x0 > c.en + MINIMO ? nuevoId('c') : c.id, a: redondo(a), b: redondo(b), en: redondo(x0) };
  // Fundidos: el de entrada solo si se conserva el comienzo; el de salida, si se conserva el final.
  if (x0 > c.en + MINIMO) {
    delete nuevo.entra;
    delete nuevo.trans;
  }
  if (y0 < finClip(c) - MINIMO) delete nuevo.sale;
  if (c.efectos) {
    const ef: Efecto[] = [];
    const corrida = x0 - c.en;
    const largo = y0 - x0;
    for (const e of c.efectos) {
      const e0 = e.desde || 0;
      const e1 = e.dura !== undefined ? e0 + e.dura : Infinity;
      const n0 = Math.max(e0, corrida) - corrida;
      const n1 = Math.min(e1, corrida + largo) - corrida;
      if (n1 - n0 <= MINIMO) continue;
      const u: Efecto = { ...e, desde: redondo(n0) };
      if (isFinite(n1) && n1 < largo - MINIMO) u.dura = redondo(n1 - n0);
      else delete u.dura;
      if (u.desde === 0) delete u.desde;
      ef.push(u);
    }
    if (ef.length) nuevo.efectos = ef;
    else delete nuevo.efectos;
  }
  if (c.mov) {
    const m = moverPuntos(c.mov, x0 - c.en, y0 - x0);
    if (m) nuevo.mov = m;
    else delete nuevo.mov;
  }
  return nuevo;
}

// Dividir la pista en el instante `t` (el clip que lo cruza queda en dos).
export function dividir(p: Pista, t: number): Pista {
  const clips: Clip[] = [];
  for (const c of p.clips) {
    if (t > c.en + MINIMO && t < finClip(c) - MINIMO) {
      const i = partirClip(c, c.en, t);
      const d = partirClip(c, t, finClip(c));
      if (i) clips.push(i);
      if (d) clips.push(d);
    } else clips.push(c);
  }
  return { ...p, clips };
}

// ---- las operaciones de un rango de la línea ----

// Lo que hay en [x, y) de la pista, con `en` contado desde x.
export function tomarRango(p: Pista, x: number, y: number): Clip[] {
  const out: Clip[] = [];
  for (const c of p.clips) {
    const n = partirClip(c, x, y);
    if (n) out.push({ ...n, id: nuevoId('c'), en: redondo(n.en - x) });
  }
  return out;
}

// LOS EFECTOS DE LA PISTA SIGUEN A LO QUE SE CORRE (2026-09-28): sus tramos están en segundos de
// la línea, así que al borrar o meter corriendo se llevan con la misma cuenta que los clips.
// `f` lleva un instante de la línea vieja a la nueva; un tramo que queda vacío se va.
function correrEfectos(p: Pista, f: (t: number) => number, fFin = f): Efecto[] | undefined {
  if (!p.efectos || !p.efectos.length) return p.efectos;
  const out: Efecto[] = [];
  for (const e of p.efectos) {
    const d0 = e.desde || 0;
    const d = redondo(f(d0));
    if (e.dura === undefined) {
      out.push(d0 ? { ...e, desde: d } : e);
      continue;
    }
    const du = redondo(fFin(d0 + e.dura) - d);
    if (du <= MINIMO) continue;
    const n: Efecto = { ...e, dura: du };
    if (d) n.desde = d;
    else delete n.desde;
    out.push(n);
  }
  return out;
}

// Sacar [x, y). `correr`: lo que viene después se corre a la izquierda (borrar sin dejar hueco);
// sin eso, queda un hueco (negro / silencio).
export function quitarRango(p: Pista, x: number, y: number, correr: boolean): Pista {
  const L = y - x;
  const clips: Clip[] = [];
  for (const c of p.clips) {
    const antes = partirClip(c, -Infinity, x);
    const despues = partirClip(c, y, Infinity);
    if (antes) clips.push(antes);
    if (despues) clips.push(correr ? { ...despues, en: redondo(despues.en - L) } : despues);
  }
  const q: Pista = { ...p, clips: ordenar(clips) };
  if (correr && p.efectos?.length) q.efectos = correrEfectos(p, (t) => (t < x ? t : t < y ? x : t - L));
  return q;
}

// Meter `piezas` (con `en` desde 0) en x, corriendo a la derecha lo que había desde x.
export function insertarEn(p: Pista, x: number, piezas: Clip[], largo: number): Pista {
  const partida = dividir(p, x);
  const clips = partida.clips.map((c) => (c.en >= x - MINIMO ? { ...c, en: redondo(c.en + largo) } : c));
  for (const q of piezas) clips.push({ ...q, id: nuevoId('c'), en: redondo(q.en + x) });
  const r: Pista = { ...p, clips: ordenar(clips) };
  // Un tramo que empieza en x o después se corre; uno que cruza x se estira (lo metido queda adentro).
  if (p.efectos?.length) r.efectos = correrEfectos(p, (t) => (t < x - MINIMO ? t : t + largo), (t) => (t <= x + MINIMO ? t : t + largo));
  return r;
}

// Poner `piezas` en x TAPANDO lo que había en ese largo (pegar encima, sin correr nada).
export function ponerEncima(p: Pista, x: number, piezas: Clip[], largo: number): Pista {
  const libre = quitarRango(p, x, x + largo, false);
  const clips = libre.clips.slice();
  for (const q of piezas) clips.push({ ...q, id: nuevoId('c'), en: redondo(q.en + x) });
  return { ...p, clips: ordenar(clips) };
}

// Dejar solo [x, y) y llevarlo al comienzo.
export function dejarSolo(p: Pista, x: number, y: number): Pista {
  return { ...p, clips: tomarRango(p, x, y) };
}

// Al revés el pedazo [x, y): el orden de los clips y cada clip por dentro.
export function darVueltaRango(p: Pista, x: number, y: number): Pista {
  const pedazo = tomarRango(p, x, y);
  const L = y - x;
  const vuelta = pedazo.map((c) => {
    const n: Clip = { ...c, en: redondo(L - (c.en + largoClip(c))) };
    if (c.r) delete n.r;
    else n.r = 1;
    const e = c.entra;
    const s = c.sale;
    if (s) n.entra = s;
    else delete n.entra;
    if (e) n.sale = e;
    else delete n.sale;
    return n;
  });
  const libre = quitarRango(p, x, y, false);
  return { ...p, clips: ordenar([...libre.clips, ...vuelta.map((c) => ({ ...c, en: redondo(c.en + x) }))]) };
}

// Cambiar algo de los clips que caen en [x, y): se parten en los bordes y a cada pedazo se le
// aplica `cambiar`.
export function cambiarRango(p: Pista, x: number, y: number, cambiar: (c: Clip) => Clip): Pista {
  const clips: Clip[] = [];
  for (const c of p.clips) {
    const antes = partirClip(c, -Infinity, x);
    const medio = partirClip(c, x, y);
    const despues = partirClip(c, y, Infinity);
    if (antes) clips.push(antes);
    if (medio) clips.push(cambiar(medio));
    if (despues) clips.push(despues);
  }
  return { ...p, clips: ordenar(clips) };
}

// La velocidad de lo elegido: los clips se estiran o encogen y lo que viene después se corre.
export function velocidadRango(p: Pista, x: number, y: number, vel: number): { pista: Pista; largoNuevo: number } {
  const pedazo = tomarRango(p, x, y);
  let pos = 0;
  const nuevos: Clip[] = [];
  // Los huecos del pedazo también cambian de largo, para que todo quede en proporción.
  let fin = 0;
  for (const c of pedazo) {
    const hueco = Math.max(0, c.en - fin);
    pos += hueco / vel;
    const n: Clip = { ...c, vel: redondo(velDe(c) * vel), en: redondo(pos) };
    if (Math.abs((n.vel || 1) - 1) < 0.001) delete n.vel;
    nuevos.push(n);
    pos += largoClip(n);
    fin = c.en + largoClip(c);
  }
  pos += Math.max(0, y - x - fin) / vel;
  const sin = quitarRango(p, x, y, true);
  return { pista: insertarEn(sin, x, nuevos, pos), largoNuevo: pos };
}

// ---- mover un clip ----

// Llevar un clip a otra posición (y quizás a otra pista del mismo tipo). Lo que había donde cae
// queda tapado (se recorta), como en cualquier editor.
export function moverClip(pr: Proyecto, id: string, destinoPista: string, en: number): Proyecto {
  let clip = null as Clip | null;
  const sin = pr.pistas.map((p) => {
    const c = p.clips.find((q) => q.id === id);
    if (!c) return p;
    clip = c;
    return { ...p, clips: p.clips.filter((q) => q.id !== id) };
  });
  const c: Clip | null = clip;
  if (!c) return pr;
  const dest = sin.find((p) => p.id === destinoPista);
  if (!dest) return pr;
  const L = largoClip(c);
  const x = Math.max(0, redondo(en));
  return {
    ...pr,
    // Movido, ya no se pisa con su anterior: sin transición. Conserva su id (sigue elegido).
    pistas: sin.map((p) => {
      if (p.id !== destinoPista) return p;
      const libre = quitarRango(p, x, x + L, false);
      return { ...libre, clips: ordenar([...libre.clips, { ...(({ trans: _t, ...r }) => r)(c), en: x }]) };
    }),
  };
}

// Correr el borde de un clip: `lado` 'a' (comienzo) o 'b' (final). `t` es el instante de la
// línea donde queda el borde. No pasa más allá del archivo (0..dura) ni pisa al vecino.
export function recortarBorde(p: Pista, id: string, lado: 'a' | 'b', t: number, duraFuente: number): Pista {
  const i = p.clips.findIndex((c) => c.id === id);
  if (i < 0) return p;
  const c = p.clips[i];
  const v = velDe(c);
  const previo = i > 0 ? finClip(p.clips[i - 1]) : 0;
  const siguiente = i < p.clips.length - 1 ? p.clips[i + 1].en : Infinity;
  const tope = duraFuente > 0 ? duraFuente : Infinity;
  let n: Clip;
  if (sinTiempo(c)) {
    // Un título o una imagen: se estira o se achica sin mirar ningún archivo.
    if (lado === 'a') {
      const fin = finClip(c);
      const en = Math.max(previo, Math.min(t, fin - 0.05));
      n = { ...c, en: redondo(en), a: 0, b: redondo((fin - en) * v) };
    } else {
      const fin = Math.max(c.en + 0.05, Math.min(t, siguiente));
      n = { ...c, a: 0, b: redondo((fin - c.en) * v) };
    }
    const clips0 = p.clips.slice();
    clips0[i] = lado === 'a' ? conEfectosCorridos(n, c.en - n.en) : n;
    return { ...p, clips: clips0 };
  }
  if (lado === 'a') {
    // El comienzo en la línea se mueve; el final queda donde estaba.
    const fin = finClip(c);
    let en = Math.max(previo, Math.min(t, fin - 0.05));
    // Cuánto archivo hace falta hacia atrás: no más del que hay.
    const extra = (c.en - en) * v; // positivo = se agranda
    if (c.r) {
      const b = Math.min(tope, c.b + extra);
      en = c.en - (b - c.b) / v;
      n = { ...c, b: redondo(b), en: redondo(en) };
    } else {
      const a = Math.max(0, c.a - extra);
      en = c.en - (c.a - a) / v;
      n = { ...c, a: redondo(a), en: redondo(en) };
    }
  } else {
    const fin = Math.max(c.en + 0.05, Math.min(t, siguiente));
    const extra = (fin - finClip(c)) * v;
    if (c.r) n = { ...c, a: redondo(Math.max(0, c.a - extra)) };
    else n = { ...c, b: redondo(Math.min(tope, c.b + extra)) };
  }
  if (n.b - n.a <= MINIMO) return p;
  const clips = p.clips.slice();
  clips[i] = lado === 'a' ? conEfectosCorridos(n, c.en - n.en) : n;
  return { ...p, clips };
}

// Al correr el comienzo de un clip `delta` segundos a la izquierda (negativo: a la derecha), sus
// efectos siguen pegados a lo que se ve (se miden desde el comienzo del clip). Los que valen en el
// clip entero, siguen en el clip entero.
export function conEfectosCorridos(c0: Clip, delta: number): Clip {
  if (Math.abs(delta) < MINIMO) return c0;
  // El movimiento también sigue a lo que se ve.
  const c: Clip = c0.mov ? { ...c0, mov: { ...c0.mov, p: c0.mov.p.map((q) => ({ ...q, t: redondo(q.t + delta) })) } } : c0;
  if (!c.efectos) return c;
  const L = largoClip(c);
  const ef: Efecto[] = [];
  for (const e of c.efectos) {
    if (!e.desde && e.dura === undefined) {
      ef.push(e);
      continue;
    }
    const d0 = Math.max(0, (e.desde || 0) + delta);
    const d1 = Math.min(L, e.dura !== undefined ? (e.desde || 0) + e.dura + delta : Infinity);
    if (d1 - d0 <= MINIMO) continue;
    const u: Efecto = { ...e };
    if (d0 > MINIMO) u.desde = redondo(d0);
    else delete u.desde;
    if (d1 < L - MINIMO) u.dura = redondo(d1 - d0);
    else delete u.dura;
    ef.push(u);
  }
  const n: Clip = { ...c, efectos: ef };
  if (!ef.length) delete n.efectos;
  return n;
}

// ---- los dos relojes (las anclas) ----

// Las anclas de los comentarios se guardan en segundos del ORIGINAL del video (como en el
// audio): un comentario sigue en su gesto aunque antes se corte un pedazo. `orig` es el archivo
// del video principal. Si ese instante ya no está en la línea, da -1.
export function lineaDesdeOriginal(pr: Proyecto, orig: string, t: number): number {
  const p = pistasVideo(pr)[0];
  if (!p) return t;
  for (const c of p.clips) {
    if (c.f !== orig || c.quieto) continue;
    if (t >= c.a - MINIMO && t <= c.b + MINIMO) return c.en + (c.r ? c.b - t : t - c.a) / velDe(c);
  }
  return -1;
}

export function originalDesdeLinea(pr: Proyecto, orig: string, t: number): number {
  const p = pistasVideo(pr)[0];
  if (!p) return t;
  const c = clipEn(p, t);
  if (c && c.f === orig) return tiempoFuente(c, t);
  return -1;
}

// ¿Cambió algo respecto del video tal cual? (un solo clip con el archivo entero, sin nada más)
export function sinCambios(pr: Proyecto, f: string, dura: number): boolean {
  const vs = pistasVideo(pr);
  const as = pistasAudio(pr);
  if (vs.length !== 1 || as.some((p) => p.clips.length > 0)) return false;
  const cs = vs[0].clips;
  if (cs.length !== 1) return false;
  const c = cs[0];
  return (
    c.f === f &&
    c.en === 0 &&
    c.a === 0 &&
    Math.abs(c.b - dura) < 0.05 &&
    !c.r &&
    !c.vel &&
    !c.vol &&
    !c.mudo &&
    !c.entra &&
    !c.sale &&
    !c.efectos &&
    !c.caja &&
    c.op === undefined &&
    !c.curva &&
    !c.encuadre &&
    !c.giro &&
    !c.voltear &&
    !c.mov &&
    !vs[0].eq &&
    !vs[0].efectos &&
    vs[0].vol === undefined &&
    vs[0].pan === undefined
  );
}

// ---- las transiciones ----

// El clip anterior de la pista, si termina justo donde empieza `c` (o se pisa con él).
export function clipAnterior(p: Pista, c: Clip): Clip | null {
  let previo: Clip | null = null;
  for (const q of p.clips) {
    if (q.id === c.id) continue;
    if (q.en < c.en - MINIMO && finClip(q) >= c.en - MINIMO && (!previo || q.en > previo.en)) previo = q;
  }
  return previo;
}

// Cuánto puede durar una transición en `c`: no más que el clip ni que el anterior.
export function maximoTransicion(p: Pista, c: Clip): number {
  const a = clipAnterior(p, c);
  if (!a) return 0;
  return Math.max(0, Math.min(largoClip(c), largoClip(a)) - 0.04);
}

// Poner (o cambiar, o quitar con null) la transición de un clip: lo que viene desde ese clip se
// corre para que el clip se pise `d` segundos con el anterior.
export function ponerTransicion(p: Pista, id: string, tr: Transicion | null): Pista {
  const c = p.clips.find((q) => q.id === id);
  if (!c) return p;
  const antes = c.trans ? c.trans.d : 0;
  const tope = maximoTransicion(p, c);
  const d = tr ? Math.max(0.04, Math.min(tr.d, tope)) : 0;
  if (tr && tope <= 0) return p;
  const corrimiento = d - antes; // positivo: se corre a la izquierda
  const desde = c.en;
  const clips = p.clips.map((q) => {
    if (q.en < desde - MINIMO) return q;
    const n: Clip = { ...q, en: redondo(q.en - corrimiento) };
    if (q.id === id) {
      if (tr) n.trans = { ...tr, d: redondo(d) };
      else delete n.trans;
    }
    return n;
  });
  return { ...p, clips: ordenar(clips) };
}

// En el instante `t`, ¿el clip está entrando con una transición? Devuelve el avance (0..1).
export function avanceTransicion(c: Clip, t: number): number | null {
  if (!c.trans || c.trans.d <= 0) return null;
  const q = (t - c.en) / c.trans.d;
  return q >= 0 && q < 1 ? q : null;
}

// CONGELAR UN CUADRO (2026-09-28): en la pista, en el instante `t`, se mete `largo` segundos del
// cuadro que se ve ahí, quieto; lo que viene se corre.
export function congelar(p: Pista, t: number, largo: number): Pista {
  const c = clipEn(p, t);
  if (!c || c.texto || esImagen(c.f)) return p;
  const tf = tiempoFuente(c, t);
  const L = Math.max(0.1, largo);
  const quieto: Clip = { id: nuevoId('c'), f: c.f, a: redondo(tf), b: redondo(tf + L), en: 0, quieto: 1, mudo: 1 };
  if (c.caja) quieto.caja = c.caja;
  if (c.op !== undefined) quieto.op = c.op;
  return insertarEn(p, t, [quieto], L);
}

// ---- la curva de volumen ----

// La ganancia de la curva en el segundo `tf` del archivo (1 si el clip no tiene curva).
export function gananciaCurva(c: Clip, tf: number): number {
  // La cuenta es la del motor común (`valorDePares`).
  return valorDePares(c.curva, tf) ?? 1;
}

// Una curva limpia: ordenada, sin puntos repetidos, ganancias entre 0 y 2. Si queda plana en 1
// (o vacía), no hace falta: null.
export function limpiarCurva(k: [number, number][]): [number, number][] | null {
  const orden = k
    .filter((q) => isFinite(q[0]) && isFinite(q[1]))
    .map((q) => [redondo(Math.max(0, q[0])), Math.round(Math.max(0, Math.min(2, q[1])) * 1000) / 1000] as [number, number])
    .sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const q of orden) {
    if (out.length && Math.abs(out[out.length - 1][0] - q[0]) < MINIMO) out[out.length - 1] = q;
    else out.push(q);
  }
  if (!out.length || out.every((q) => Math.abs(q[1] - 1) < 0.001)) return null;
  return out.slice(0, 200);
}

// ---- sincronizar por la onda ----

// Dónde cae mejor `mov` sobre `ref` (dos envolventes con el mismo paso): se prueba poner la muestra
// 0 de `mov` en cada muestra `lag` de `ref`, de `desde` a `hasta`, y se queda la de mayor
// correlación (Pearson, solo en lo que se pisa, al menos 50 muestras). `calidad` va de −1 a 1.
export function mejorDesfase(ref: ArrayLike<number>, mov: ArrayLike<number>, desde: number, hasta: number): { lag: number; calidad: number } {
  let mejor = { lag: 0, calidad: -2 };
  const n = ref.length;
  const m = mov.length;
  for (let lag = desde; lag <= hasta; lag += 1) {
    // mov[i] cae en ref[i + lag]
    const i0 = Math.max(0, -lag);
    const i1 = Math.min(m, n - lag);
    const cuantos = i1 - i0;
    if (cuantos < 50) continue;
    let sa = 0;
    let sb = 0;
    for (let i = i0; i < i1; i += 1) {
      sa += ref[i + lag];
      sb += mov[i];
    }
    const ma = sa / cuantos;
    const mb = sb / cuantos;
    let num = 0;
    let da = 0;
    let db = 0;
    for (let i = i0; i < i1; i += 1) {
      const x = ref[i + lag] - ma;
      const y = mov[i] - mb;
      num += x * y;
      da += x * x;
      db += y * y;
    }
    const q = da > 0 && db > 0 ? num / Math.sqrt(da * db) : -2;
    if (q > mejor.calidad) mejor = { lag, calidad: q };
  }
  return mejor;
}

// ---- el movimiento ----
// La cuenta (tramos, suave, curva) es la del motor común (`motorAnimacion.ts`); acá solo se
// aplica a los cinco valores de un punto. El formato guardado (`PuntoMov`) no cambia.

// Cómo está el clip en el segundo `tl` DEL CLIP (sin movimiento: quieto en su lugar).
export function estadoMov(m: Movimiento | undefined, tl: number): EstadoMov {
  const tr = m?.p ? tramoEn(m.p, tl) : null;
  if (!tr) return QUIETO;
  const solo = (q: PuntoMov): EstadoMov => ({ x: q.x, y: q.y, s: q.s, r: q.r, o: q.o });
  if ('fijo' in tr) return solo(tr.fijo);
  const { antes, a, b, despues } = tr;
  const u = facilitar(tr.u, b.suave ? 'suave' : 'lineal');
  return {
    x: m!.curvo ? curvaCR(antes.x, a.x, b.x, despues.x, u) : mezclar(a.x, b.x, u),
    y: m!.curvo ? curvaCR(antes.y, a.y, b.y, despues.y, u) : mezclar(a.y, b.y, u),
    s: mezclar(a.s, b.s, u),
    r: mezclar(a.r, b.r, u),
    o: mezclar(a.o, b.o, u),
  };
}

// El movimiento de un pedazo [desde, desde + largo) del clip: los puntos de adentro, corridos, y
// en cada punta uno con el estado de ahí (así el pedazo sigue haciendo lo mismo).
export function moverPuntos(m: Movimiento, desde: number, largo: number): Movimiento | null {
  if (!m.p.length) return null;
  if (desde <= MINIMO && m.p[m.p.length - 1].t <= largo + MINIMO) return m;
  const punta = (t: number, tl: number): PuntoMov => ({ t: redondo(t), ...estadoMov(m, tl) });
  const adentro = m.p.filter((q) => q.t > desde + MINIMO && q.t < desde + largo - MINIMO).map((q) => ({ ...q, t: redondo(q.t - desde) }));
  const p = [punta(0, desde), ...adentro];
  if (m.p[m.p.length - 1].t > desde + largo - MINIMO) p.push(punta(largo, desde + largo));
  return { ...m, p };
}

// Poner (o cambiar) el punto clave del segundo `tl` del clip: lo que no se diga queda como está
// ahí. Un punto a menos de un cuadro de otro lo reemplaza.
export function ponerPunto(m: Movimiento | undefined, tl: number, cambio: Partial<EstadoMov> & { suave?: 1 | undefined }): Movimiento {
  const ahora = estadoMov(m, tl);
  const p = m?.p || [];
  const i = indiceCerca(p, tl, 0.02);
  const base: PuntoMov = i >= 0 ? p[i] : { t: redondo(tl), ...ahora };
  const nuevo: PuntoMov = { ...base, ...cambio };
  if (!nuevo.suave) delete nuevo.suave;
  return { ...(m || {}), p: ponerClave(p, i, nuevo) };
}
