import { clipEn, conEfectosCorridos, dividir, finClip, finPista, largoClip, quitarRango, sinTiempo, tiempoFuente, velDe } from './montajeVideo';
import type { Clip, Pista, Proyecto } from './montajeVideo';

// LAS HERRAMIENTAS DE LA LÍNEA, COMO FINAL CUT (2026-09-28; JP: «más Final Cut, pocas herramientas
// que hacen varias cosas»; «1 me gusta [la línea magnética], con un icono para desactivarla»).
// Aquí van las cuentas, sin nada de pantalla (EditorVideo.tsx las usa en sus gestos):
//
//   · recortar en cadena: el borde de un clip se corre y lo que viene después lo sigue (sin huecos);
//   · recorte rodante: el corte entre dos clips vecinos se corre (uno se alarga, el otro se acorta);
//   · deslizar el contenido: se ve otro pedazo del archivo sin mover los bordes del clip;
//   · deslizar el clip: se mueve entre sus vecinos, que se alargan o acortan para seguirlo;
//   · LA LÍNEA MAGNÉTICA: en la pista principal (la primera de video) mover un clip es sacarlo
//     corriendo lo que sigue y meterlo corriendo lo que está donde cae; lo de las otras pistas va
//     enganchado al clip de la principal que tiene debajo, y lo sigue cuando la principal cambia.

const MIN = 0.001;
export const LARGO_MIN = 0.05;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const ordenar = (cs: Clip[]): Clip[] => cs.slice().sort((x, y) => x.en - y.en);

export const esMagnetica = (pr: Proyecto): boolean => !pr.libre;
export const principalDe = (pr: Proyecto): Pista | null => pr.pistas.find((p) => p.tipo === 'video') || null;
// Sin archivo con tiempo que mande (un título, una imagen, un dibujo): se estira lo que se quiera.
const libreDeArchivo = (c: Clip): boolean => !!c.texto || (sinTiempo(c) && !c.quieto);

// El clip con `d` segundos de la línea más por el FINAL (negativo: más corto). No se mueve.
export function estirarFin(c: Clip, d: number, dura: number): Clip {
  const v = velDe(c);
  const nuevo = Math.max(LARGO_MIN, largoClip(c) + d);
  if (libreDeArchivo(c)) return { ...c, a: 0, b: r3(nuevo * v) };
  if (c.quieto) return { ...c, b: r3(c.a + nuevo * v) };
  if (c.r) return { ...c, a: r3(Math.max(0, c.b - nuevo * v)) };
  return { ...c, b: r3(Math.min(dura > 0 ? dura : Infinity, c.a + nuevo * v)) };
}

// El clip con `d` segundos de la línea menos al COMIENZO de lo que muestra (negativo: muestra desde
// antes). Tampoco se mueve: quien llama decide dónde queda. Los efectos siguen a lo que se ve.
export function recortarComienzo(c: Clip, d: number, dura: number): Clip {
  const v = velDe(c);
  const L = largoClip(c);
  const nuevo = Math.max(LARGO_MIN, L - d);
  let n: Clip;
  if (libreDeArchivo(c)) n = { ...c, a: 0, b: r3(nuevo * v) };
  else if (c.quieto) n = { ...c, b: r3(c.a + nuevo * v) };
  else if (c.r) n = { ...c, b: r3(Math.min(dura > 0 ? dura : Infinity, c.a + nuevo * v)) };
  else n = { ...c, a: r3(Math.max(0, c.b - nuevo * v)) };
  return conEfectosCorridos(n, -(L - largoClip(n)));
}

// Cuánto se puede alargar un clip por el final o por el comienzo (según el archivo).
const cabeAlFinal = (c: Clip, dura: number) => largoClip(estirarFin(c, 1e6, dura)) - largoClip(c);
const cabeAlComienzo = (c: Clip, dura: number) => largoClip(recortarComienzo(c, -1e6, dura)) - largoClip(c);

// RECORTAR EN CADENA: el borde `lado` del clip queda en `t` y lo que viene después se corre lo mismo.
// Por el comienzo (como en Final Cut) el clip no se mueve: cambia desde dónde muestra, y lo que
// sigue se corre.
export function recorteCadena(p: Pista, id: string, lado: 'a' | 'b', t: number, dura: number): Pista {
  const c = p.clips.find((q) => q.id === id);
  if (!c) return p;
  const n = lado === 'b' ? estirarFin(c, t - finClip(c), dura) : recortarComienzo(c, t - c.en, dura);
  const corre = largoClip(n) - largoClip(c);
  if (Math.abs(corre) < MIN) return p;
  const clips = p.clips.map((q) => (q.id === id ? n : q.en > c.en + MIN ? { ...q, en: r3(q.en + corre) } : q));
  return { ...p, clips: ordenar(clips) };
}

// Los dos vecinos de un corte en `t` (uno termina y el otro empieza ahí), si los hay.
export function corteEn(p: Pista, t: number, tol: number): { izq: Clip; der: Clip } | null {
  for (const der of p.clips) {
    if (Math.abs(der.en - t) > tol) continue;
    const izq = p.clips.find((q) => q.id !== der.id && Math.abs(finClip(q) - der.en) < 0.01 + (der.trans?.d || 0) && q.en < der.en);
    if (izq) return { izq, der };
  }
  return null;
}

// RECORTE RODANTE: el corte entre `izq` y `der` pasa a `t`; nada más se mueve.
export function recorteRodante(p: Pista, idIzq: string, idDer: string, t: number, dIzq: number, dDer: number): Pista {
  const izq = p.clips.find((q) => q.id === idIzq);
  const der = p.clips.find((q) => q.id === idDer);
  if (!izq || !der) return p;
  const max = Math.min(largoClip(der) - LARGO_MIN, cabeAlFinal(izq, dIzq));
  const min = -Math.min(largoClip(izq) - LARGO_MIN, cabeAlComienzo(der, dDer));
  const d = Math.max(min, Math.min(max, t - der.en));
  if (Math.abs(d) < MIN) return p;
  const ni = estirarFin(izq, d, dIzq);
  const nd = recortarComienzo(der, d, dDer);
  const clips = p.clips.map((q) => (q.id === idIzq ? ni : q.id === idDer ? { ...nd, en: r3(der.en + largoClip(der) - largoClip(nd)) } : q));
  return { ...p, clips: ordenar(clips) };
}

// DESLIZAR EL CONTENIDO: `d` segundos de la línea hacia la derecha muestran lo de antes del archivo;
// el clip no se mueve ni cambia de largo.
export function deslizarContenido(p: Pista, id: string, d: number, dura: number): Pista {
  const c = p.clips.find((q) => q.id === id);
  if (!c || libreDeArchivo(c)) return p;
  let s = -d * velDe(c) * (c.r ? -1 : 1);
  s = Math.max(-c.a, Math.min((dura > 0 ? dura : Infinity) - c.b, s));
  if (Math.abs(s) < MIN) return p;
  return { ...p, clips: p.clips.map((q) => (q.id === id ? { ...c, a: r3(c.a + s), b: r3(c.b + s) } : q)) };
}

// DESLIZAR EL CLIP: se corre `d` segundos entre sus vecinos; el de antes se alarga o acorta por su
// final y el de después por su comienzo, así el total no cambia. Con un hueco al lado, se mueve
// dentro del hueco.
export function deslizarClip(p: Pista, id: string, d0: number, duraDe: (c: Clip) => number): Pista {
  const c = p.clips.find((q) => q.id === id);
  if (!c) return p;
  const fin = finClip(c);
  const antes = p.clips.filter((q) => q.id !== id && finClip(q) <= c.en + 0.01).sort((x, y) => finClip(y) - finClip(x))[0];
  const despues = p.clips.filter((q) => q.id !== id && q.en >= fin - 0.01).sort((x, y) => x.en - y.en)[0];
  const antesPegado = !!antes && Math.abs(finClip(antes) - c.en) < 0.01;
  const despuesPegado = !!despues && Math.abs(despues.en - fin) < 0.01;
  let min = antesPegado ? -(largoClip(antes!) - LARGO_MIN) : -(c.en - (antes ? finClip(antes) : 0));
  let max = despuesPegado ? largoClip(despues!) - LARGO_MIN : despues ? despues.en - fin : Infinity;
  if (antesPegado) max = Math.min(max, cabeAlFinal(antes!, duraDe(antes!)));
  if (despuesPegado) min = Math.max(min, -cabeAlComienzo(despues!, duraDe(despues!)));
  const d = Math.max(min, Math.min(max, d0));
  if (Math.abs(d) < MIN) return p;
  const clips = p.clips.map((q) => {
    if (q.id === id) return { ...q, en: r3(q.en + d) };
    if (antesPegado && q.id === antes!.id) return estirarFin(q, d, duraDe(q));
    if (despuesPegado && q.id === despues!.id) {
      const n = recortarComienzo(q, d, duraDe(q));
      return { ...n, en: r3(q.en + largoClip(q) - largoClip(n)) };
    }
    return q;
  });
  return { ...p, clips: ordenar(clips) };
}

// ---- la línea magnética ----

// Sacar un clip corriendo lo que sigue (si entraba con transición, lo que sigue queda pegado a lo
// de antes). Devuelve la pista y el clip sacado.
export function sacarCorriendo(p: Pista, id: string): { pista: Pista; clip: Clip | null } {
  const c = p.clips.find((q) => q.id === id);
  if (!c) return { pista: p, clip: null };
  const corre = largoClip(c) - (c.trans?.d || 0);
  const clips = p.clips.filter((q) => q.id !== id).map((q) => (q.en > c.en + MIN ? { ...q, en: r3(q.en - corre) } : q));
  return { pista: { ...p, clips }, clip: c };
}

// Dónde se mete algo que se suelta en `t` de la principal: en el borde más cercano del clip que hay
// ahí; en un hueco, ahí mismo; después del final, al final.
export function puntoDeInsercion(p: Pista, t: number): number {
  const c = clipEn(p, t);
  if (c) return t - c.en < largoClip(c) / 2 ? c.en : finClip(c);
  const fin = finPista(p);
  return t >= fin ? fin : Math.max(0, t);
}

// Meter un clip en `x` corriendo a la derecha lo que había desde ahí. Conserva su id.
export function meterCorriendo(p: Pista, x: number, c: Clip): Pista {
  const partida = dividir(p, x);
  const L = largoClip(c);
  const clips = partida.clips.map((q) => (q.en >= x - MIN ? { ...q, en: r3(q.en + L) } : q));
  const { trans: _t, ...sinTrans } = c;
  clips.push({ ...sinTrans, en: r3(x) });
  return { ...p, clips: ordenar(clips) };
}

// MOVER con la línea magnética: de la principal se saca corriendo; a la principal se mete corriendo
// en el borde más cercano a donde se suelta (`t`, en la línea de ANTES de sacarlo); a otra pista va
// en `en`, tapando lo que haya (como siempre).
export function moverMagnetico(pr: Proyecto, id: string, destino: string, t: number, en: number): Proyecto {
  const prin = principalDe(pr);
  const origen = pr.pistas.find((p) => p.clips.some((c) => c.id === id));
  if (!prin || !origen) return pr;
  const c = origen.clips.find((q) => q.id === id)!;
  let pistas = pr.pistas;
  let tt = t;
  if (origen.id === prin.id) {
    const s = sacarCorriendo(origen, id);
    pistas = pistas.map((p) => (p.id === origen.id ? s.pista : p));
    const corre = largoClip(c) - (c.trans?.d || 0);
    if (t >= finClip(c)) tt = t - corre;
    else if (t > c.en) tt = c.en;
  } else pistas = pistas.map((p) => (p.id === origen.id ? { ...p, clips: p.clips.filter((q) => q.id !== id) } : p));
  const dest = pistas.find((p) => p.id === destino);
  if (!dest) return pr;
  let nueva: Pista;
  if (dest.id === prin.id) nueva = meterCorriendo(dest, puntoDeInsercion(dest, tt), c);
  else {
    const x = Math.max(0, r3(en));
    const libre = quitarRango(dest, x, x + largoClip(c), false);
    const { trans: _t, ...sinTrans } = c;
    nueva = { ...libre, clips: ordenar([...libre.clips, { ...sinTrans, en: x }]) };
  }
  return { ...pr, pistas: pistas.map((p) => (p.id === dest.id ? nueva : p)) };
}

// El instante de la línea donde `c` muestra el segundo `tf` de su archivo.
function lineaDe(c: Clip, tf: number): number {
  return c.en + (c.r ? c.b - tf : tf - c.a) / velDe(c);
}
const contiene = (c: Clip, tf: number) => tf >= Math.min(c.a, c.b) - MIN && tf <= Math.max(c.a, c.b) + MIN;

// Dónde quedó ahora lo que en la principal de antes estaba en `t`.
function dondeQuedo(pa: Pista, pd: Pista, t: number): number | null {
  const q = clipEn(pa, t);
  if (q) {
    const mismo = pd.clips.find((x) => x.id === q.id);
    if (libreDeArchivo(q) || q.quieto) return mismo ? mismo.en + (t - q.en) : null;
    const tf = tiempoFuente(q, t);
    const cand = pd.clips.filter((x) => x.f === q.f && !x.texto && contiene(x, tf));
    const c = cand.find((x) => x.id === q.id) || cand[0];
    return c ? lineaDe(c, tf) : null;
  }
  // En un hueco o después del final: sigue al final del clip de antes.
  let previo: Clip | null = null;
  for (const x of pa.clips) if (finClip(x) <= t + MIN && (!previo || finClip(x) > finClip(previo))) previo = x;
  if (!previo) return null;
  const ahora = pd.clips.find((x) => x.id === previo!.id);
  return ahora ? finClip(ahora) + (t - finClip(previo)) : null;
}

// LO ENGANCHADO SIGUE A LA PRINCIPAL: después de una operación, cada clip de las otras pistas que la
// operación no tocó se corre lo mismo que se corrió lo que tenía debajo en la principal. (Si lo de
// abajo ya no está, se queda donde estaba.)
export function seguirAnclas(antes: Proyecto, despues: Proyecto): Proyecto {
  if (despues.libre) return despues;
  const pa = principalDe(antes);
  const pd = principalDe(despues);
  if (!pa || !pd || pa.id !== pd.id || pa === pd) return despues;
  let hubo = false;
  const pistas = despues.pistas.map((p) => {
    if (p.id === pd.id || p.bloq) return p;
    const pAntes = antes.pistas.find((q) => q.id === p.id);
    if (!pAntes) return p;
    let cambio = false;
    const clips = p.clips.map((c) => {
      const ca = pAntes.clips.find((q) => q.id === c.id);
      if (!ca || Math.abs(ca.en - c.en) > MIN || ca.a !== c.a || ca.b !== c.b) return c;
      const nuevo = dondeQuedo(pa, pd, c.en);
      if (nuevo === null || Math.abs(nuevo - c.en) < MIN) return c;
      cambio = true;
      return { ...c, en: r3(Math.max(0, nuevo)) };
    });
    if (!cambio) return p;
    hubo = true;
    return { ...p, clips: ordenar(clips) };
  });
  // Los subtítulos que la operación no tocó siguen igual a lo que tenían debajo.
  let subs = despues.subtitulos;
  if (subs && subs.length && antes.subtitulos) {
    let cambio = false;
    subs = subs.map((x) => {
      const xa = antes.subtitulos!.find((q) => q.id === x.id);
      if (!xa || Math.abs(xa.en - x.en) > MIN || Math.abs(xa.fin - x.fin) > MIN) return x;
      const nuevo = dondeQuedo(pa, pd, x.en);
      if (nuevo === null || Math.abs(nuevo - x.en) < MIN) return x;
      cambio = true;
      const d = nuevo - x.en;
      return { ...x, en: r3(Math.max(0, x.en + d)), fin: r3(Math.max(0, x.fin + d)) };
    });
    if (cambio) return { ...(hubo ? { ...despues, pistas } : despues), subtitulos: subs };
  }
  return hubo ? { ...despues, pistas } : despues;
}

// LA VELOCIDAD DE UN CLIP (la barra de velocidad, ⌘R): el clip se estira o se encoge desde su
// comienzo y lo que viene después en la pista lo sigue (como Final Cut).
export function velocidadClip(p: Pista, id: string, vel: number): Pista {
  const c = p.clips.find((q) => q.id === id);
  if (!c || !(vel > 0)) return p;
  const n: Clip = { ...c, vel: Math.round(vel * 1000) / 1000 };
  if (Math.abs((n.vel || 1) - 1) < 0.001) delete n.vel;
  const corre = largoClip(n) - largoClip(c);
  const clips = p.clips.map((q) => (q.id === id ? n : q.en > c.en + MIN ? { ...q, en: r3(q.en + corre) } : q));
  return { ...p, clips: ordenar(clips) };
}
