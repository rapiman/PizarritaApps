// EL CUADRO DE UNA ANIMACIÓN, ARMADO (sacado de ProgramaAnimador.tsx el 2026-12-21; JP: «una versión de
// animador que sea play no más»; «deberíamos tratar de no repetir tanto código»). Con los datos de una
// animación (capas, claves, acciones, huesos, pegas) y un cuadro, cómo se ve cada cosa en ese cuadro: la
// pose de cada trazo (con lo que suman las acciones de los smart bones), las cadenas de capas (grupos,
// huesos de capa, interruptor, cámara), los huesos y lo flexible, las partículas, la estela, los filtros y
// las máscaras. Es lo que se le da al lienzo (Dibujo.tsx con el editor; LienzoSoloMirar sin él).
//
// Lo usa PizarrAnimator (con lo suyo encima: elegir, mover huesos, guardar claves) y el reproductor
// (reproductorAnimacion.tsx), que solo mira. Es el mismo código que estaba en el editor, sin cambios.
import { useCallback, useMemo } from 'react';
import {
  IDENTIDAD,
  ajusteDeAcciones,
  aplicar,
  capasEnArbol,
  deformaciones,
  distanciaASegmento,
  esContenedora,
  esRigida,
  mezclarMatrices,
  pesosFlexibles as pesosFlexiblesEn,
  piezaDe,
  poseDe,
  type Accion,
  type CapaAnim as CapaArbol,
  type CapaAnim,
  type ClavesAnim,
  type Hueso,
  type Mat,
  type Pegas,
} from './animador';
import {
  cadenas as cadenasDe,
  esId,
  filtroBlanco,
  filtroCapa,
  hayFiltro,
  idFiltro,
  idMascara,
  inv as invMat,
  matrizParticula,
  mul as mulMat,
  particulasEn,
  poseCapa,
  type Cadena,
  type Efectos,
} from './animadorCapas';
import { curvaParaEditar } from './curvas';
import { leerPuntos, type EstiloCapa, type Lienzo, type TrazoData } from './dibujoComun';
import { esObjeto, leerImagen, recuadroDe, verticesDeImagen } from './trazoPintado';

/** Lo que hace falta para armar un cuadro. `claves`: las de la animación (o las de la acción que se edita). */
export type DatosCuadro = {
  capas: CapaAnim[];
  claves: ClavesAnim;
  clavesTodas: Map<number, ClavesAnim>;
  acciones: Accion[];
  huesos: Hueso[];
  pegas: Pegas;
  lienzo: Lienzo;
  /** Cuadros por segundo (para las partículas). */
  cps: number;
  /** El cuadro que se mira (fraccionario mientras se reproduce). */
  cuadro: number;
  /** Se está editando una acción: no se suman las acciones. */
  editandoAccion?: boolean;
  /** La capa que se edita con el lápiz: el modelo de partículas se ve mientras se lo edita. */
  capaEditada?: number | null;
};

export function useCuadroAnimacion(d: DatosCuadro) {
  const { capas, claves, clavesTodas, acciones, huesos, pegas, lienzo } = d;
  const cuadroVisto = d.cuadro;
  const accionEd = d.editandoAccion ? 1 : 0;
  const anim = { cps: d.cps };
  // Lo que suman las acciones de los smart bones (solo mirando la animación, no editando una acción).
  const ajuste = useMemo(
    () => (accionEd === 0 && acciones.length > 0 ? ajusteDeAcciones(acciones, clavesTodas, claves, cuadroVisto) : null),
    [accionEd, acciones, clavesTodas, claves, cuadroVisto],
  );
  const pose = useCallback(
    (t: TrazoData) => {
      const ps = poseDe(claves, piezaDe(t), cuadroVisto);
      return ajuste ? ajuste(piezaDe(t), ps) : ps;
    },
    [claves, cuadroVisto, ajuste],
  );

  // EL ÁRBOL (etapa 4, como Moho): las capas de huesos contienen capas de dibujo. `arbol` va de abajo
  // hacia arriba (como se pintan); la lista se muestra al revés, cada capa de huesos con las suyas
  // debajo. Una capa adentro de una de huesos oculta o bloqueada queda igual.
  const arbol = useMemo(() => capasEnArbol(capas), [capas]);
  const padreDe = (c: CapaArbol) => (c.padre && capas.some((x) => x.capa === c.padre && esContenedora(x)) ? c.padre : 0);

  const capasHuesos = new Set(capas.filter((c) => c.tipo === 'huesos').map((c) => c.capa));
  const huesosVivos = useMemo(() => huesos.filter((h) => capasHuesos.has(h.capa)), [huesos, capas]); // eslint-disable-line react-hooks/exhaustive-deps
  const deform = useMemo(() => deformaciones(huesosVivos, claves, cuadroVisto, undefined, ajuste), [huesosVivos, claves, cuadroVisto, ajuste]);
  // 6 (animadorCapas.tsx): cada capa resuelta en el cuadro (grupos, huesos de capa, interruptor, cámara).
  const cad = useMemo(() => cadenasDe(arbol, claves, cuadroVisto, lienzo, (id) => deform.get(id)), [arbol, claves, cuadroVisto, lienzo.ancho, lienzo.alto, deform]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lo mismo en el cuadro 0 y sin huesos movidos: dónde está cada capa en reposo, en el espacio de su capa de
  // huesos (los pesos de lo flexible se calculan ahí, como Moho al pegar).
  const cad0 = useMemo(() => cadenasDe(arbol, claves, 0, lienzo, () => undefined), [arbol, claves, lienzo.ancho, lienzo.alto]); // eslint-disable-line react-hooks/exhaustive-deps
  const capasDibujo = useMemo(
    () =>
      arbol
        .filter((x) => x.c.tipo === 'dibujo')
        .map((x) => {
          const k = cad.get(x.c.capa);
          return k ? { ...x.c, visible: k.visible, bloqueada: k.bloqueada } : x.c;
        }),
    [arbol, cad],
  );

  // PEGAR (4c): un trazo de una capa de dibujo que está en una capa de huesos, a un hueso de esa capa.
  const capaDeTrazo = (t: TrazoData) => {
    const c = Number(t.capa);
    return capasDibujo.some((x) => x.capa === c) ? c : capasDibujo[0]?.capa || 0;
  };
  const huesosDe = (t: TrazoData | null): Hueso[] => {
    if (!t) return [];
    const k = cad.get(capaDeTrazo(t));
    return k && k.B && !k.pegada ? huesosVivos.filter((h) => h.capa === k.B) : [];
  };
  const esIdentidad = (m: Mat) => Math.abs(m[0] - 1) + Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[3] - 1) + Math.abs(m[4]) + Math.abs(m[5]) < 1e-6;
  // FLEXIBLE (5a): los pesos de cada punto de cada trazo, en la pose de partida (cambian solo si
  // cambian los huesos en reposo o su alcance; se guardan por trazo hasta entonces).
  const firmaHuesos = huesosVivos.map((h) => [h.hueso, h.capa, h.x, h.y, h.ang, h.largo, h.fuerza].join(':')).join('|');
  const pesosCache = useMemo(() => new Map<string, [number, number][][] | null>(), [firmaHuesos]); // eslint-disable-line react-hooks/exhaustive-deps
  const pesosDe = (t: TrazoData, hs: Hueso[]): [number, number][][] | null => {
    // Los puntos del trazo, llevados al espacio de su capa de huesos (lo que hay en medio, en reposo).
    const R0 = cad0.get(capaDeTrazo(t))?.R;
    const k = `${t.trazo}|${hs.map((h) => h.hueso).join(',')}|${R0 ? R0.map((v) => Math.round(v * 1000)).join(',') : ''}`;
    if (pesosCache.has(k)) return pesosCache.get(k)!;
    const pesosFlexibles = (hs2: Hueso[], x0: number, y0: number) => {
      const [x, y] = R0 && !esId(R0) ? aplicar(R0, x0, y0) : [x0, y0];
      return pesosFlexiblesEn(hs2, x, y);
    };
    let r: [number, number][][] | null = null;
    const im = leerImagen(t);
    if (im) {
      // UNA IMAGEN SE DOBLA (como en Moho): una malla de puntos sobre ella, cada uno con sus huesos. Un
      // punto lejos de todos va con el más cercano (si no, la imagen se rasgaría).
      r = verticesDeImagen(im).map(([x0, y0]) => {
        const ps = pesosFlexibles(hs, x0, y0);
        if (ps.length) return ps;
        const [x, y] = R0 && !esId(R0) ? aplicar(R0, x0, y0) : [x0, y0];
        let mejor: Hueso | null = null;
        let dm = Infinity;
        for (const h of hs) {
          const a = (h.ang * Math.PI) / 180;
          const d = distanciaASegmento(x, y, [h.x, h.y], [h.x + h.largo * Math.cos(a), h.y + h.largo * Math.sin(a)]);
          if (d < dm) {
            dm = d;
            mejor = h;
          }
        }
        return mejor ? [[mejor.hueso, 1] as [number, number]] : [];
      });
    } else if (esObjeto(t)) {
      const q = recuadroDe(t);
      r = q ? [pesosFlexibles(hs, (q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2)] : null;
    } else {
      const c = curvaParaEditar(t.curva, leerPuntos(t.puntos));
      r = c ? c.n.map((n) => pesosFlexibles(hs, n[0], n[1])) : null;
    }
    pesosCache.set(k, r);
    return r;
  };
  const deformar = (t: TrazoData): { m: Mat | null; puntos: Map<number, Mat> } | null => {
    const d = deformarConHuesos(t);
    const k = cad.get(capaDeTrazo(t));
    if (!k || (esId(k.MB) && esId(k.R))) return d;
    // La cadena de la capa: los huesos van en el espacio de su capa de huesos (MB); lo de en medio (R) antes.
    const envolver = (m: Mat) => mulMat(k.MB, mulMat(m, k.R));
    const m = envolver(d?.m || IDENTIDAD);
    const puntos = new Map<number, Mat>();
    d?.puntos.forEach((mi, i) => puntos.set(i, envolver(mi)));
    return { m: esIdentidad(m) ? null : m, puntos };
  };
  const deformarConHuesos = (t: TrazoData): { m: Mat | null; puntos: Map<number, Mat> } | null => {
    const hs = huesosDe(t);
    if (hs.length === 0) return null;
    const pg = pegas.get(piezaDe(t));
    const validos = new Set(hs.map((h) => h.hueso));
    let m: Mat | null = null;
    let entero = false;
    const puntos = new Map<number, Mat>();
    for (const [i, h] of pg || []) {
      if (!validos.has(h)) continue;
      const d = deform.get(h) || IDENTIDAD;
      if (i < 0) {
        entero = true;
        m = esIdentidad(d) ? null : d;
      } else puntos.set(i, d);
    }
    // Lo suelto, en una capa de huesos flexible, sigue a los huesos cercanos (lo pegado manda).
    const ch = capas.find((x) => x.capa === cad.get(capaDeTrazo(t))?.B);
    if (!entero && ch?.flexible) {
      // Los huesos que doblan esta capa (si se eligieron).
      const fx = capas.find((x) => x.capa === capaDeTrazo(t))?.datos.flexiHuesos;
      const hsF = fx && fx.length ? hs.filter((h) => fx.includes(h.hueso)) : hs;
      const pesos = hsF.length ? pesosDe(t, hsF) : null;
      if (pesos && esObjeto(t) && !leerImagen(t)) {
        const mm = mezclarMatrices(pesos[0], deform);
        if (mm && !esIdentidad(mm)) m = mm;
      } else if (pesos) {
        pesos.forEach((ps, i) => {
          if (puntos.has(i)) return;
          const mm = mezclarMatrices(ps, deform);
          if (mm) puntos.set(i, mm);
        });
      }
    }
    // Pegado entero a un hueso ESTIRADO (5d): punto por punto, así el grosor no se estira con el SVG.
    if (m && !esRigida(m) && !esObjeto(t)) {
      const c = curvaParaEditar(t.curva, leerPuntos(t.puntos));
      if (c) {
        const mm: Mat = m;
        c.n.forEach((_, i) => {
          if (!puntos.has(i)) puntos.set(i, mm);
        });
        m = null;
      }
    }
    // Los puntos que van con el mismo hueso que el trazo (o quietos) no hace falta llevarlos aparte.
    for (const [i, d] of [...puntos]) if (m ? d === m : esIdentidad(d)) puntos.delete(i);
    return m || puntos.size ? { m, puntos } : null;
  };

  // 6: cómo se pinta cada capa de dibujo. Los efectos los pone la capa misma o la contenedora más cercana
  // que los tenga; la opacidad es la de toda la cadena.
  const efectosDe = (capa: number): { de: number; e: Efectos } | null => {
    let c = capas.find((x) => x.capa === capa);
    for (let k = 0; c && k < 40; k++) {
      if (c.datos.efectos && (hayFiltro(c.datos.efectos) || c.datos.efectos.estela)) return { de: c.capa, e: c.datos.efectos };
      const pa = padreDe(c);
      c = pa ? capas.find((x) => x.capa === pa) : undefined;
    }
    return null;
  };
  // Las partículas de cada capa de partículas en este cuadro (por modelo: la hija directa).
  const particulas = useMemo(() => {
    const out = new Map<number, Map<number, Mat[]>>();
    for (const { c } of arbol) {
      if (c.tipo !== 'particulas' || !c.datos.particulas) continue;
      const k = cad.get(c.capa);
      if (!k) continue;
      const modelos = arbol.filter((x) => x.c.padre === c.capa).map((x) => x.c.capa);
      const lista = particulasEn(c.datos.particulas, cuadroVisto, anim.cps, modelos.length, (f) => poseCapa(claves, c.capa, f).emite !== 0);
      const porModelo = new Map<number, Mat[]>();
      for (const q of lista) {
        const id = modelos[q.modelo];
        if (!porModelo.has(id)) porModelo.set(id, []);
        porModelo.get(id)!.push(matrizParticula(k.M, c.datos.origen || [0, 0], q));
      }
      out.set(c.capa, porModelo);
    }
    return out;
  }, [arbol, cad, cuadroVisto, anim.cps, claves]);
  // La estela: las cadenas en los cuadros de antes (solo si alguna capa la pide).
  const estelas = useMemo(() => {
    const pasos = new Set<number>();
    for (const { c } of arbol) {
      const es = c.datos.efectos?.estela;
      if (es) for (let j = 1; j <= es.cuadros; j++) pasos.add(j * (es.paso || 1));
    }
    const out = new Map<number, Map<number, Cadena>>();
    for (const j of pasos) out.set(j, cadenasDe(arbol, claves, Math.max(0, cuadroVisto - j), lienzo, (id) => deformaciones(huesosVivos, claves, Math.max(0, cuadroVisto - j), undefined, null).get(id)));
    return out;
  }, [arbol, claves, cuadroVisto, lienzo.ancho, lienzo.alto, huesosVivos]); // eslint-disable-line react-hooks/exhaustive-deps
  const estiloCapa = (capa: number): EstiloCapa | null => {
    const k = cad.get(capa);
    if (!k) return null;
    const es: EstiloCapa = {};
    if (k.alfa < 0.999) es.alfa = k.alfa;
    const ef = efectosDe(capa);
    if (ef && hayFiltro(ef.e)) es.filtro = idFiltro(ef.de);
    // Modelo de partículas: se ven las partículas (y el modelo mismo solo mientras se lo edita).
    if (k.particulas) {
      const c = capas.find((x) => x.capa === capa);
      let hija = c;
      for (let n = 0; hija && padreDe(hija) !== k.particulas && n < 40; n++) hija = capas.find((x) => x.capa === padreDe(hija!));
      const ms = hija ? particulas.get(k.particulas)?.get(hija.capa) || [] : [];
      es.copias = ms.map((m) => ({ m, alfa: 1 }));
      es.sinOriginal = !(d.capaEditada != null && capa === d.capaEditada);
    }
    if (ef?.e.estela) {
      const e = ef.e.estela;
      const copias = es.copias ? [...es.copias] : [];
      for (let j = e.cuadros; j >= 1; j--) {
        const antes = estelas.get(j * (e.paso || 1))?.get(capa);
        if (!antes) continue;
        copias.push({ m: mulMat(antes.M, invMat(k.M)), alfa: e.alfa * (1 - j / (e.cuadros + 1)) });
      }
      es.copias = copias;
    }
    // La máscara del grupo: lo que dibujan sus capas 'es' recorta a sus capas 'usa'.
    const c = capas.find((x) => x.capa === capa);
    const g = c ? padreDe(c) : 0;
    if (c?.datos.mascara && g && gruposConMascara.has(g)) {
      if (c.datos.mascara === 'usa') es.mascara = idMascara(g);
      else {
        es.enMascara = idMascara(g);
        if (c.datos.mascara === 'esOculta') es.sinOriginal = true;
      }
    }
    return Object.keys(es).length ? es : null;
  };
  const gruposConMascara = useMemo(() => new Set(arbol.filter(({ c }) => c.datos.mascara === 'es' || c.datos.mascara === 'esOculta').map(({ c }) => padreDe(c)).filter((g) => g > 0)), [arbol]); // eslint-disable-line react-hooks/exhaustive-deps
  const defsCapas = useMemo(() => {
    const fs = arbol.filter(({ c }) => c.datos.efectos && hayFiltro(c.datos.efectos)).map(({ c }) => filtroCapa(idFiltro(c.capa), c.datos.efectos!));
    if (gruposConMascara.size) fs.push(filtroBlanco());
    return fs.length ? fs : null;
  }, [arbol, gruposConMascara]);
  return { ajuste, pose, arbol, padreDe, capasHuesos, huesosVivos, deform, cad, cad0, capasDibujo, capaDeTrazo, huesosDe, esIdentidad, deformar, efectosDe, particulas, estelas, estiloCapa, gruposConMascara, defsCapas };
}
