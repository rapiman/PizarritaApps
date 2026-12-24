// LA VENTANA FLOTANTE (2026-11-23: sale de caja/BarraCaja.tsx; es pieza común, la usan Edit Pro,
// Director Cut, Shop Pro, la caja y los editores de 8 bits).
import { useEffect, useRef, useState } from 'react';
import { raizFuera } from './raizFuera';
import { createPortal } from 'react-dom';
import { alFrente, instalarFrente } from './frente';
import { useEscritorio, enEscritorio } from './escritorioCtx';
import { ponerPrograma, quitarPrograma, useVentanas } from './ventanas';
import { guardarPref, leerPref } from './preferencias';

// UNA VENTANITA QUE VUELA (JP, 2026-09-25: «la info del instrumento que sea una ventana»):
// barra con título y ×, se arrastra por la barra. Fija en la pantalla (no la corta el
// desplazamiento de la rejilla).
export function VentanaFlotante({
  titulo,
  alCerrar,
  clase,
  ancho: anchoInicial = 440,
  children,
  agrandable = false,
  alCambiarAlto,
  sistema = false,
  tarea,
  libre = false,
}: {
  titulo: string;
  alCerrar: () => void;
  clase?: string;
  ancho?: number;
  children: React.ReactNode;
  // (2026-09-30, Pizarrita Edit Pro aparte; JP: «no se puede agrandar»): el botón de maximizar y la
  // esquina de abajo a la derecha, que cambia el ancho y el alto. `alCambiarAlto` avisa el alto del
  // cuerpo (null = el suyo) para que lo de adentro crezca.
  agrandable?: boolean;
  alCambiarAlto?: (alto: number | null) => void;
  // (2026-09-30, JP: «ahora la ventana siempre es win95»): con `sistema`, la ventana es la del TEMA:
  // lleva la estructura de los diálogos (`.pz-dialogo`, `.pz-dialogo-barra`, `-titulo`, `-cerrar`),
  // que cada tema viste a su manera (Platinum en el 8, Workbench en el Amiga, Luna en XP…), en vez
  // del marco oscuro de las ventanitas de PL Studios.
  sistema?: boolean;
  // (JP, 2026-10-01): con `tarea`, la ventana tiene su botón en la barra de tareas del tema
  // (canvas/tablero/ventanas.ts, Bandeja.tsx), que la esconde, la muestra o la trae adelante.
  tarea?: { llave: string; nombre: string; icono: string };
  // (JP, 2026-10-07: «la ventana de la info del sampler debería volar, pero no dentro de la caja»):
  // con `libre`, la ventanita no vive en el escritorio de PL Studios sino en la página, por encima
  // de la caja, y se puede llevar a cualquier parte de la pantalla.
  libre?: boolean;
}) {
  // Adentro de PL Studios vive en su escritorio y se mide desde él (JP: «que vivan adentro»),
  // salvo que sea `libre`.
  const escCaja = useEscritorio();
  const esc = libre ? null : escCaja;
  // El ancho y el lugar se recuerdan por tipo de ventanita (en este navegador).
  const llave = { idea: clase || 'x' };
  const cual = esc ? 'flotante2' : 'flotante';
  const guardado = (() => {
    try {
      const o = leerPref<{ x: number; y: number; w: number } | null>('ventana', cual, null, llave);
      return o && Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.w) ? o : null;
    } catch {
      return null;
    }
  })();
  // En el escritorio de un programa el lugar es el suyo: en una página ajena es más angosto que la pantalla.
  const lugar = esc?.clientWidth || window.innerWidth;
  const [ancho, setAncho] = useState(() => Math.min(guardado?.w ?? anchoInicial, Math.round(lugar * 0.95)));
  const [pos, setPos] = useState<{ x: number; y: number }>(() =>
    guardado
      ? { x: Math.min(guardado.x, window.innerWidth - 60), y: esc ? guardado.y : Math.min(guardado.y, window.innerHeight - 40) }
      : { x: Math.max(lugar < anchoInicial + 40 ? 8 : 20, Math.round(lugar / 2 - anchoInicial / 2)), y: esc ? 20 : 120 },
  );
  const recordar = (p: { x: number; y: number }, w: number) => {
    guardarPref('ventana', cual, { x: p.x, y: p.y, w }, llave);
  };
  const [alto, setAlto] = useState<number | null>(null);
  const [maximizada, setMaximizada] = useState(false);
  const cuerpoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!alCambiarAlto) return undefined;
    const c = cuerpoRef.current;
    if (!c) return undefined;
    // El alto que OFRECE el cuerpo, no el que queda libre: `clientHeight` le resta la barra de scroll
    // de abajo, y como lo de adentro se adapta a este alto, la barra aparecía y se iba y la ventana
    // quedaba tiritando (JP, 2026-10-01). El borde de la caja no depende de lo que hay adentro.
    const avisar = () => {
      const cs = getComputedStyle(c);
      const bordes = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      alCambiarAlto(alto === null && !maximizada ? null : c.offsetHeight - bordes);
    };
    avisar();
    const ro = new ResizeObserver(avisar);
    ro.observe(c);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alto, maximizada]);
  const esquina = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const w0 = ancho;
    const h0 = cuerpoRef.current?.clientHeight || 200;
    const mover = (ev: PointerEvent) => {
      const w = Math.max(260, Math.min(window.innerWidth - 10, Math.round(w0 + ev.clientX - x0)));
      anchoRef.current = w;
      setAncho(w);
      setAlto(Math.max(120, Math.min(window.innerHeight - 60, Math.round(h0 + ev.clientY - y0))));
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      recordar(posRef.current, anchoRef.current);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };
  const posRef = useRef(pos);
  posRef.current = pos;
  const anchoRef = useRef(ancho);
  anchoRef.current = ancho;
  const arrastrar = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const origen = () => (esc ? enEscritorio(esc, 0, 0) : { x: 0, y: 0 });
    const o0 = origen();
    const dx = e.clientX + o0.x - pos.x;
    const dy = e.clientY + o0.y - pos.y;
    const mover = (ev: PointerEvent) => {
      const o = origen();
      const p = { x: Math.max(0, ev.clientX + o.x - dx), y: Math.max(0, ev.clientY + o.y - dy) };
      posRef.current = p;
      setPos(p);
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      recordar(posRef.current, anchoRef.current);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };
  // EL ANCHO, desde el borde derecho (JP, 2026-09-25: «más ancha o menos ancha»).
  const estirar = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = ancho;
    const mover = (ev: PointerEvent) => {
      const w = Math.max(220, Math.min(window.innerWidth - 10, Math.round(w0 + ev.clientX - x0)));
      anchoRef.current = w;
      setAncho(w);
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      recordar(posRef.current, anchoRef.current);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };
  // Al cuerpo de la página: adentro de la hoja, un antepasado con transformación haría que
  // «fija» se midiera desde él y la ventanita quedaba pegada a la derecha.
  // Al abrirse queda adelante de las otras ventanas de PL Studios (ver frente.ts).
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    instalarFrente();
    alFrente(raiz.current);
  }, []);
  const { minimizadas } = useVentanas();
  const llaveTarea = tarea?.llave;
  const escondida = !!llaveTarea && minimizadas.has(llaveTarea);
  useEffect(() => {
    if (tarea) ponerPrograma(tarea);
  }, [tarea?.llave, tarea?.nombre, tarea?.icono]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (llaveTarea ? () => quitarPrograma(llaveTarea) : undefined), [llaveTarea]);
  // Al volver a mostrarse, adelante.
  useEffect(() => {
    if (llaveTarea && !escondida) alFrente(raiz.current);
  }, [escondida, llaveTarea]);
  return createPortal(
    <div
      ref={raiz}
      className={`${sistema ? 'pz-dialogo cr_flotante_sistema' : 'cr_flotante'}${clase ? ' ' + clase : ''}${esc ? ' cr_en_escritorio' : ''}${maximizada ? ' cr_flotante_max' : ''}${escondida ? ' cr_flotante_escondida' : ''}`}
      style={maximizada ? undefined : { left: pos.x, top: pos.y, width: ancho }}
      data-tarea={llaveTarea}
      role="dialog"
    >
      <div className={sistema ? 'pz-dialogo-barra cr_flotante_barra_sistema' : 'cr_flotante_barra'} onPointerDown={maximizada ? undefined : arrastrar} onDoubleClick={agrandable ? () => setMaximizada((v) => !v) : undefined}>
        <span className={sistema ? 'pz-dialogo-titulo' : 'cr_flotante_titulo'}>{titulo}</span>
        {agrandable && (
          <button type="button" className="in_boton in_max" title={maximizada ? 'Restaurar' : 'Maximizar'} onClick={() => setMaximizada((v) => !v)}>
            <i className={`bi ${maximizada ? 'bi-fullscreen-exit' : 'bi-fullscreen'}`}></i>
          </button>
        )}
        {sistema ? (
          // Vacío: cada tema dibuja su casilla de cerrar (en el Mac, el cuadrito solo).
          <button type="button" className="cerrar pz-dialogo-cerrar" title="×" aria-label="×" onPointerDown={(e) => e.stopPropagation()} onClick={alCerrar} />
        ) : (
          <button type="button" className="in_boton in_cerrar" title="×" onClick={alCerrar}>
            <i className="bi bi-x-lg"></i>
          </button>
        )}
      </div>
      <div className="cr_flotante_cuerpo" ref={cuerpoRef} style={!maximizada && alto !== null ? { height: alto, maxHeight: 'none' } : undefined}>
        {children}
      </div>
      {!maximizada && <span className="cr_flotante_ancho" onPointerDown={estirar} />}
      {agrandable && !maximizada && <span className="cr_flotante_esquina" onPointerDown={esquina} />}
    </div>,
    esc || raizFuera(),
  );
}
