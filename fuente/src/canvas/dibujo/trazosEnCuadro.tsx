// LOS TRAZOS COMO SE VEN EN UN CUADRO (sacado de Dibujo.tsx el 2026-12-21; JP: «una versión de animador
// que sea play no más»; «deberíamos tratar de no repetir tanto código»). Lo que decide cómo se ve cada
// trazo en el cuadro que se mira —su pose (movido, girado, escalado, transparente, con sus puntos, su
// color y su grosor), los huesos que lo llevan— y cómo se pintan las capas (opacidad, filtros, copias,
// máscaras). Lo usa el editor de dibujo (Dibujo.tsx), con sus gestos encima, y `LienzoSoloMirar`, que
// pinta un dibujo o un cuadro de una animación sin nada del editor.
import { Fragment, type ReactNode } from 'react';
import { aplicar, aplicarPose, curvaPosada, deformarCurva, deshacerPose, esQuieta, hexDe, invertir, matrizSvg, multiplicar, POSE_QUIETA, transformPose, type CapaAnim, type Mat, type Pose } from './animador';
import { curvaParaEditar, type Curva } from './curvas';
import { leerPuntos, type EstiloCapa, type Lienzo, type TrazoData } from './dibujoComun';
import { TrazoPintado, esObjeto, leerImagen, ordenApilado, recuadroDe, verticesDeImagen } from './trazoPintado';

/** La pose de cada trazo en el cuadro y los huesos que lo llevan (PizarrAnimator); sin ellos, como está. */
export type Posar = {
  pose?: (t: TrazoData) => Pose | null;
  deformar?: (t: TrazoData) => { m: Mat | null; puntos: Map<number, Mat> } | null;
};

/** Las cuentas de cómo se ve un trazo. `posar` se lee en cada llamada (el editor la cambia en cada cuadro). */
export function vistaDeTrazos(posar: () => Posar) {
  const centroDe = (t: TrazoData): [number, number] => {
    const r = recuadroDe(t);
    return r ? [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2] : [0, 0];
  };
  const poseVista = (t: TrazoData): Pose | null => {
    const ps = posar().pose?.(t);
    return ps && !esQuieta(ps) ? ps : null;
  };
  // LOS HUESOS (4c): el trazo pegado entero va con la matriz `m` (por fuera de su pose); un punto
  // pegado aparte, con la suya: en las coordenadas del trazo, A = Pose⁻¹ · m⁻¹ · m(punto) · Pose
  // (`ida`; `vuelta` es la inversa, para guardar lo editado como si no hubiera huesos).
  const deformeDe = (t: TrazoData) => {
    const d = posar().deformar?.(t);
    if (!d || (!d.m && d.puntos.size === 0)) return null;
    const inv = d.m ? invertir(d.m) : null;
    const ps = poseVista(t) || POSE_QUIETA;
    const c = centroDe(t);
    const ida = new Map<number, Mat>();
    const vuelta = new Map<number, Mat>();
    d.puntos.forEach((mi, i) => {
      const r = inv ? multiplicar(inv, mi) : mi;
      ida.set(i, r);
      vuelta.set(i, invertir(r));
    });
    const llevar = (mapa: Map<number, Mat>) => (i: number, x: number, y: number): [number, number] | null => {
      const r = mapa.get(i);
      if (!r) return null;
      const [a, b] = aplicarPose(ps, c, x, y);
      const [u, v] = aplicar(r, a, b);
      return deshacerPose(ps, c, u, v);
    };
    return { m: d.m, inv, hayPuntos: ida.size > 0, ida: llevar(ida), vuelta: llevar(vuelta) };
  };
  // El trazo como se ve en el cuadro (3c): su curva con los puntos corridos, su color y su grosor.
  const trazoPosado = (t: TrazoData, ps: Pose, conNodos = true): TrazoData => {
    // Una imagen doblada por los huesos: los puntos de su malla, corridos.
    const im = leerImagen(t);
    if (im) {
      const dfi = deformeDe(t);
      if (!dfi?.hayPuntos) return t;
      return { ...t, malla: verticesDeImagen(im).map(([x, y], i) => dfi.ida(i, x, y) || [x, y]) };
    }
    const df = conNodos && !esObjeto(t) ? deformeDe(t) : null;
    const conPuntos = !!df?.hayPuntos;
    if (!ps.nodos && !ps.color && !ps.relleno && ps.gros === 1 && !conPuntos) return t;
    const t2: TrazoData = { ...t };
    if (conNodos && (ps.nodos || conPuntos) && !esObjeto(t)) {
      const base = curvaParaEditar(t.curva, leerPuntos(t.puntos));
      if (base) {
        const c = curvaPosada(base, ps.nodos);
        t2.curva = conPuntos ? deformarCurva(c, df!.ida) : c;
      }
    }
    if (ps.color) t2.color = hexDe(ps.color);
    if (ps.relleno) t2.relleno = hexDe(ps.relleno);
    if (ps.gros !== 1 && Number(t.grosor) > 0) t2.grosor = Math.max(0.5, Number(t.grosor) * ps.gros);
    return t2;
  };
  // La curva que se ve del trazo (para editar sus puntos en ese cuadro).
  const curvaVistaDe = (t: TrazoData): Curva | null => {
    const base = curvaParaEditar(t.curva, leerPuntos(t.puntos));
    const ps = poseVista(t);
    const c = base && ps?.nodos ? curvaPosada(base, ps.nodos) : base;
    const df = c ? deformeDe(t) : null;
    return c && df?.hayPuntos ? deformarCurva(c, df.ida) : c;
  };
  return { centroDe, poseVista, deformeDe, trazoPosado, curvaVistaDe };
}

/** La capa de un trazo: la suya si está en la lista; si no (o sin capas), la de más abajo. */
export function capaDeTrazos(capas: CapaAnim[] | undefined) {
  const enCapas = !!capas && capas.length > 0;
  const capaBase = enCapas ? Number(capas![0].capa) : 0;
  // Una capa que no está en la lista (un duplicado que trajo los números de la original) cuenta como la de abajo.
  const capasHay = new Set(enCapas ? capas!.map((c) => Number(c.capa)) : []);
  return { enCapas, capaBase, capaDe: (t: TrazoData) => (capasHay.has(Number(t.capa)) ? Number(t.capa) : capaBase) };
}

/**
 * Los trazos pintados, capa por capa (de abajo hacia arriba; las ocultas no), con su pose y sus huesos.
 * `editable`: un trazo oculto en el cuadro se adivina (para editarlo) en vez de no verse; `enEdicion`: el
 * que se está editando con «Puntos» ya trae su curva como se ve. Devuelve también las máscaras de los
 * grupos (6: las llena el dibujo de cada capa 'es'), que van en <defs>, y `pintar` (un trazo solo).
 */
export function pintarCapas(op: {
  trazos: TrazoData[];
  capas?: CapaAnim[];
  vista: ReturnType<typeof vistaDeTrazos>;
  estiloCapa?: (capa: number) => EstiloCapa | null;
  editable?: boolean;
  enEdicion?: (t: TrazoData) => boolean;
}): { pintadas: ReactNode; mascaras: Map<string, ReactNode[]>; pintar: (t: TrazoData) => ReactNode } {
  const { vista, estiloCapa, editable = false, enEdicion = () => false } = op;
  const { enCapas, capaDe } = capaDeTrazos(op.capas);
  const pintar = (t: TrazoData) => {
    const ps0 = vista.poseVista(t);
    const df = vista.deformeDe(t);
    if (!ps0 && !df) return <TrazoPintado key={t.trazo} t={t} />;
    const ps = ps0 || POSE_QUIETA;
    if (!ps.vis && !editable) return null;
    const g = (
      <g key={t.trazo} transform={ps0 ? transformPose(ps0, vista.centroDe(t)) : undefined} opacity={ps.vis ? Math.max(0, Math.min(1, ps.alfa)) : 0.15}>
        <TrazoPintado t={vista.trazoPosado(t, ps, !enEdicion(t))} />
      </g>
    );
    return df?.m ? (
      <g key={t.trazo} transform={matrizSvg(df.m)}>
        {g}
      </g>
    ) : (
      g
    );
  };
  const mascaras = new Map<string, ReactNode[]>();
  const pintadas = enCapas
    ? op
        .capas!.filter((c) => c.visible)
        .map((c) => {
          const grupo = op.trazos.filter((t) => capaDe(t) === Number(c.capa));
          const es = estiloCapa?.(Number(c.capa)) || null;
          if (!es) return <Fragment key={'capa' + c.capa}>{grupo.map(pintar)}</Fragment>;
          const contenido = grupo.map(pintar);
          if (es.enMascara) {
            if (!mascaras.has(es.enMascara)) mascaras.set(es.enMascara, []);
            mascaras.get(es.enMascara)!.push(<g key={'m' + c.capa}>{contenido}</g>);
          }
          return (
            <g
              key={'capa' + c.capa}
              opacity={es.alfa !== undefined && es.alfa < 1 ? Math.max(0, es.alfa) : undefined}
              filter={es.filtro ? `url(#${es.filtro})` : undefined}
              mask={es.mascara ? `url(#${es.mascara})` : undefined}
            >
              {(es.copias || []).map((k, j) => (
                <g key={'copia' + j} transform={matrizSvg(k.m)} opacity={k.alfa < 1 ? k.alfa : undefined}>
                  {contenido}
                </g>
              ))}
              {es.sinOriginal ? null : contenido}
            </g>
          );
        })
    : op.trazos.map(pintar);
  return { pintadas, mascaras, pintar };
}

/** Los <defs> del lienzo: los que pone quien anima (filtros, máscaras de capas) y las máscaras de los grupos. */
export function defsDelLienzo(defs: ReactNode | undefined, mascaras: Map<string, ReactNode[]>, lienzo: Lienzo): ReactNode {
  if (!defs && !mascaras.size) return null;
  return (
    <defs>
      {defs}
      {[...mascaras].map(([id, cont]) => (
        <mask key={id} id={id} maskUnits="userSpaceOnUse" x={-lienzo.ancho} y={-lienzo.alto} width={lienzo.ancho * 3} height={lienzo.alto * 3}>
          <g filter="url(#pa_blanco)">{cont}</g>
        </mask>
      ))}
    </defs>
  );
}

/**
 * UN DIBUJO SOLO PARA MIRAR: los trazos (ya leídos), en su lienzo, con su pose y sus huesos si es un
 * cuadro de una animación. Sin gestos, sin herramientas, sin pedir nada a nadie: lo que se le da es lo
 * que pinta. Es lo mismo que pinta el editor (Dibujo.tsx), sin lo que se le engancha encima.
 */
export function LienzoSoloMirar({
  trazos,
  lienzo,
  capas,
  pose,
  deformar,
  estiloCapa,
  defs,
  className = 'contenido_media dibujo_lienzo',
}: {
  trazos: TrazoData[];
  lienzo: Lienzo;
  capas?: CapaAnim[];
  estiloCapa?: (capa: number) => EstiloCapa | null;
  defs?: ReactNode;
  className?: string;
} & Posar) {
  const vista = vistaDeTrazos(() => ({ pose, deformar }));
  const { pintadas, mascaras } = pintarCapas({ trazos: trazos.slice().sort(ordenApilado), capas, vista, estiloCapa });
  return (
    <svg className={className} viewBox={`0 0 ${lienzo.ancho} ${lienzo.alto}`} preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
      {defsDelLienzo(defs, mascaras, lienzo)}
      {pintadas}
    </svg>
  );
}
