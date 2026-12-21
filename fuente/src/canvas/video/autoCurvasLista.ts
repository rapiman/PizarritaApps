import { useCallback, useEffect, useRef, useState } from 'react';
import type { Pista, Proyecto } from './montajeVideo';
import { gruposAuto } from './autoCurvas';
import { alSaberParams, aprenderParams, paramsDe } from '../audio/autoPlugin';
import type { PistaMezcla, Ranura } from '../audio/mezclaConfig';
import type { LlavePista, Mezcla } from '../audio/mezcla';
import { cargarCatalogo, visiblesDe } from '../audio/wam';

// LA LISTA DE CURVAS DE UNA PISTA, CON LO QUE HAY QUE IR A BUSCAR (2026-11-23; autoCurvas.ts).

// Lo que la lista necesita y hay que ir a buscar: los nombres del catálogo, los parámetros de cada
// plugin puesto (se le preguntan a su instancia en el mixer) y cuáles mostrar. `asegurar` lo pide;
// se llama al acercarse a la lista y cuando ya hay una curva de plugin a la vista.
export function useAutoPlugins(pr: Proyecto, motor: { current: { mezcla(): Mezcla | null } | null }) {
  const [, otraVez] = useState(0);
  const nombres = useRef<Record<string, string>>({});
  const visibles = useRef(new WeakMap<Ranura, string[] | null>());
  const pedidos = useRef(new WeakSet<Ranura>());
  useEffect(() => alSaberParams(() => otraVez((x) => x + 1)), []);
  const prRef = useRef(pr);
  prRef.current = pr;

  const asegurar = useCallback(() => {
    const m = prRef.current.mixer;
    if (!m) return;
    void cargarCatalogo().then((cat) => {
      let cambio = false;
      for (const c of cat) {
        if (nombres.current[c.id] !== c.nombre) {
          nombres.current[c.id] = c.nombre;
          cambio = true;
        }
      }
      if (cambio) otraVez((x) => x + 1);
    });
    const usados = new Set(prRef.current.pistas.map((p) => p.bus).filter((n): n is number => !!n));
    const canales: [LlavePista, PistaMezcla | undefined][] = [['master', m.master], ...[...usados].map((n): [LlavePista, PistaMezcla | undefined] => [n, m.pistas?.[String(n)]])];
    let mezcla: Mezcla | null | undefined;
    for (const [llave, canal] of canales) {
      (canal?.efectos || []).forEach((r, i) => {
        if (!r) return;
        if (!pedidos.current.has(r)) {
          pedidos.current.add(r);
          void visiblesDe(r.plugin, r.estado).then((v) => {
            visibles.current.set(r, v);
            if (v) otraVez((x) => x + 1);
          });
        }
        if (paramsDe(r.plugin)) return;
        if (mezcla === undefined) mezcla = motor.current?.mezcla() ?? null;
        const mz = mezcla;
        if (!mz) return;
        void mz.listo().then(() => {
          const inst = mz.instancia(llave, i);
          if (inst) void aprenderParams(r.plugin, inst);
        });
      });
    }
  }, [motor]);

  return {
    asegurar,
    grupos: (p: Pista) => gruposAuto(pr, p, nombres.current, (r) => visibles.current.get(r)),
  };
}
