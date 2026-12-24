// LAS VENTANAS DE LOS PROGRAMAS FUERA DE PIZARRITA (2026-12-24): el mixer, el piano roll y la ventana
// de un plugin. En Pizarrita su caja está escrita en la página (index.html.twig) y acá no hay tal
// página: se arman al abrirse y se van al cerrarse, con los mismos `id`, que es por donde los
// programas saben si están a la vista. Se baja con la caja y con el multipista.
import { Suspense, lazy, useSyncExternalStore, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { Mezclador, VentanaPlugin } from '../canvas/audio/Mezclador';
import { ponerAvisoPlugin } from '../canvas/audio/wam';
import { VentanaFlotante } from '../canvas/comun/VentanaFlotante';
import { ponerDialogos } from '../dialogo';
import { tr } from '../traducir';
import { avisar, lugarFuera } from './fuera';

const PianoRoll = lazy(() => import('../canvas/caja/PianoRoll').then((m) => ({ default: m.PianoRoll })));

const VENTANAS: Record<string, { titulo: () => string; ancho: number; Dentro: ComponentType }> = {
  ventana_mixer: { titulo: () => tr('ritmo_mixer', 'Mixer'), ancho: 760, Dentro: Mezclador },
  ventana_pianoroll: { titulo: () => 'Piano roll', ancho: 900, Dentro: PianoRoll },
  ventana_plugin: { titulo: () => 'Plugin', ancho: 480, Dentro: VentanaPlugin },
};

// Las que están abiertas, con su título.
let abiertas: ReadonlyMap<string, string> = new Map();
let dibujar: (() => void) | null = null;

function cambiar(f: (m: Map<string, string>) => void): void {
  const m = new Map(abiertas);
  f(m);
  abiertas = m;
  dibujar?.();
}
function abrir(id: string, titulo?: string): void {
  const v = VENTANAS[id];
  if (!v) return;
  if (!dibujar) montar();
  cambiar((m) => m.set(id, titulo || v.titulo()));
}
function cerrar(id: string): void {
  if (!abiertas.has(id)) return;
  // Antes de irse: quien está adentro (el plugin) suelta lo suyo.
  window.dispatchEvent(new CustomEvent('pz-dialogo-cerrado', { detail: id }));
  cambiar((m) => m.delete(id));
}

function Ventanas() {
  const lista = useSyncExternalStore(
    (f) => {
      dibujar = f;
      return () => undefined;
    },
    () => abiertas,
  );
  return (
    <>
      {[...lista].map(([id, titulo]) => {
        const { ancho, Dentro } = VENTANAS[id];
        return (
          <VentanaFlotante key={id} titulo={titulo} ancho={ancho} clase={`pza_${id}`} agrandable alCerrar={() => cerrar(id)}>
            <div id={id}>
              <Suspense fallback={null}>
                <Dentro />
              </Suspense>
            </div>
          </VentanaFlotante>
        );
      })}
    </>
  );
}
function montar(): void {
  const lugar = document.createElement('div');
  lugarFuera().appendChild(lugar);
  dibujar = () => undefined;
  createRoot(lugar, { identifierPrefix: 'pzav-' }).render(<Ventanas />);
}

ponerDialogos({ abrir, cerrar });

// LOS PLUGINS NO VIAJAN con la entrega (los da el sitio con `plugins`): si uno no carga, se dice una vez,
// que un instrumento mudo sin explicación parece una falla.
let dicho = false;
ponerAvisoPlugin(() => {
  if (dicho) return;
  dicho = true;
  avisar(tr('pza_sin_plugins', 'Los instrumentos y efectos que son plugins no suenan aquí: esta página no los tiene.'));
});
