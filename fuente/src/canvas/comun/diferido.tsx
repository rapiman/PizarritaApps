import { lazy, Suspense } from 'react';
import type { ComponentType } from 'react';

// UN COMPONENTE QUE SE BAJA AL DIBUJARSE (2026-11-02, PLAN-CONSOLIDACION §13.7). `lazy` envuelto en su
// propio `Suspense` (sin nada mientras llega), con el MISMO tipo que el componente de verdad: así
// quien lo usa no cambia nada —ni props ni Suspense alrededor— y el archivo importado pasa a ser un
// trozo aparte. Para las partes de un programa que se abren en una ventana o en una vista de a ratos
// (los juegos de la mesa, el tracker y el navegador de la caja, la grabación de una fila).
//
//   const Tracker = diferido(() => import('./Tracker').then((m) => m.Tracker));
//
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function diferido<C extends ComponentType<any>>(cargar: () => Promise<C>): C {
  const L = lazy(() => cargar().then((c) => ({ default: c })));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const D = (p: any) => (
    <Suspense fallback={null}>
      <L {...p} />
    </Suspense>
  );
  return D as unknown as C;
}
