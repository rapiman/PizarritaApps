// PIZARRANIMATOR DE SOLO MIRAR, COMO PROGRAMA (2026-12-21; JP: «una versión de animador que sea play no
// más»). Lo que pone la página suelta con `<pz-app programa="animacion" archivo="…json">`: el documento
// trae el paquete de la animación (`config.animacion`, paqueteAnimacion.ts, con sus imágenes adentro) y
// se mira en bucle con el reproductor, el mismo que usa Director Cut. Un clic la detiene o la sigue.
// No importa nada de Pizarrita: solo el contrato y las piezas del dibujo.
import { useEffect, useMemo, useState } from 'react';
import { useAnfitrion } from '../anfitrion/anfitrion';
import { esPaqueteAnimacion, leerPaqueteAnimacion } from './paqueteAnimacion';
import { ReproductorAnimacion } from './reproductorAnimacion';

export function ProgramaAnimacion() {
  const anfitrion = useAnfitrion();
  const crudo = anfitrion.documento.config.animacion;
  const datos = useMemo(() => (esPaqueteAnimacion(crudo) ? leerPaqueteAnimacion(crudo) : null), [crudo]);
  const [cuadro, setCuadro] = useState(0);
  const [quieta, setQuieta] = useState(false);

  useEffect(() => {
    if (!datos || quieta) return undefined;
    const cuadros = Math.max(1, datos.anim.cuadros);
    const cps = Math.max(1, datos.anim.cps);
    let id = 0;
    let antes = performance.now();
    let t = cuadro / cps;
    const paso = (ahora: number) => {
      t += (ahora - antes) / 1000;
      antes = ahora;
      setCuadro(Math.floor(t * cps + 1e-6) % cuadros);
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, quieta]);

  if (!datos) return <div className="pza_aviso">{anfitrion.texto('pza_no_es', 'No es un archivo de estos programas')}</div>;
  return (
    <div className="pza_animacion" onClick={() => setQuieta((q) => !q)} style={{ cursor: 'pointer' }}>
      <ReproductorAnimacion datos={datos} cuadro={cuadro} />
    </div>
  );
}
