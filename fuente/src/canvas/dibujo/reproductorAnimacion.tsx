// EL REPRODUCTOR DE PIZARRANIMATOR (2026-12-21; JP: «una versión de animador que sea play no más»;
// «deberíamos tratar de no repetir tanto código»). Una animación en un cuadro, solo para mirar: el mismo
// armado del cuadro que usa el editor (cuadroAnimacion.ts) sobre el mismo lienzo que pinta los dibujos
// (trazosEnCuadro.tsx), sin herramientas, sin gestos y sin pedir nada: lo que se le da (DatosAnimacion,
// paqueteAnimacion.ts) es lo que se ve. Lo usan EscenaAnimacion (GIF, MP4, Director Cut) dentro y fuera de
// Pizarrita.
import { useCuadroAnimacion } from './cuadroAnimacion';
import { esId } from './animadorCapas';
import { LienzoSoloMirar } from './trazosEnCuadro';
import type { DatosAnimacion } from './paqueteAnimacion';

export function ReproductorAnimacion({ datos, cuadro }: { datos: DatosAnimacion; cuadro: number }) {
  const claves = datos.clavesTodas.get(0) || new Map();
  const { capasDibujo, pose, deformar, huesosVivos, cad, estiloCapa, defsCapas } = useCuadroAnimacion({
    capas: datos.capas,
    claves,
    clavesTodas: datos.clavesTodas,
    acciones: datos.acciones,
    huesos: datos.huesos,
    pegas: datos.pegas,
    lienzo: datos.lienzo,
    cps: datos.anim.cps,
    cuadro,
  });
  // Lo mismo que le pasa PizarrAnimator al lienzo (ProgramaAnimador.tsx, `<Dibujo …>`), sin lo del editor.
  return (
    <LienzoSoloMirar
      trazos={datos.trazos}
      lienzo={datos.lienzo}
      capas={capasDibujo}
      pose={claves.size > 0 ? pose : undefined}
      deformar={huesosVivos.length > 0 || [...cad.values()].some((k) => !esId(k.M)) ? deformar : undefined}
      estiloCapa={estiloCapa}
      defs={defsCapas}
    />
  );
}
