import { useEffect, useRef, useState } from 'react';
import { interaccion } from '../comun/interaccion';

// UNA PERILLA, como la de cualquier mesa de sonido (JP, 2026-09-17). El dibujo es
// `images/limbo/perilla.gif` y la posición se muestra GIRÁNDOLO: el gif trae la
// marca hacia arriba y el giro va de -135° (todo a la izquierda) a +135° (todo a la
// derecha), el recorrido de siempre de una perilla.
//
// Cómo se maneja, que es lo que la hace una perilla y no un deslizador disfrazado:
//  - se arrastra HACIA ARRIBA para subir (un recorrido entero son ~120 px, y con
//    Shift el mismo recorrido pide cuatro veces más, para afinar);
//  - la rueda del mouse la mueve de a poco;
//  - el doble click la devuelve a su valor de siempre (volumen entero, pan al centro);
//  - con el foco puesto, las flechas arriba y abajo, como en los campos de número.
//
// Se GUARDA AL SOLTAR, no en cada píxel: el arrastre mueve solo lo que se ve y el
// número recién sale para el servidor cuando la mano para. Mientras dura el gesto se
// marca `interaccion`, así el refresco del tablero no lo pisa.
const GIRO = 135; // grados a cada lado
const RECORRIDO_PX = 120; // píxeles de arrastre para ir de un extremo al otro

export function Perilla({
  valor,
  min,
  max,
  defecto,
  titulo,
  texto,
  disabled,
  clase,
  alCambiar,
  alternar,
  gesto: avisar,
}: {
  // EL DOBLE CLICK ALTERNA (JP, 2026-09-24): fuera de su valor de siempre vuelve a él; si
  // ya está en él, va a `alternar` (el volumen: 100 ↔ 0). Sin `alternar`, solo vuelve.
  alternar?: number;
  valor: number;
  min: number;
  max: number;
  defecto: number; // al que vuelve con doble click
  titulo?: string;
  texto?: (v: number) => string; // cómo se lee el valor en el título
  disabled?: boolean;
  clase?: string;
  alCambiar: (v: number) => void;
  // QUIEN GRABA EL GESTO (la caja con el REC, `caja/grabarCurvas.ts`): se le avisa que la
  // agarraron, cada movimiento y que la soltaron. Si `soltar` devuelve true, lo movido quedó
  // grabado en otra parte y la perilla no guarda su valor nuevo.
  gesto?: { empezar(v: number): void; mover(v: number): void; soltar(): boolean };
}) {
  // Mientras se arrastra manda lo que se ve; el resto del tiempo manda la puesta.
  const [arrastre, setArrastre] = useState<number | null>(null);
  const gesto = useRef<{ y: number; desde: number } | null>(null);
  const v = arrastre ?? valor;
  const acotar = (x: number) => Math.min(max, Math.max(min, Math.round(x)));
  const frac = (v - min) / (max - min || 1);
  const grados = -GIRO + frac * GIRO * 2;

  // Si el componente se va con el gesto a medio hacer, el bloqueo tiene que soltarse
  // igual: uno que no se suelta congela el refresco del tablero para siempre.
  useEffect(
    () => () => {
      if (gesto.current) interaccion.fin();
    },
    [],
  );

  const mover = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = gesto.current;
    if (!g) return;
    const paso = (max - min) / (RECORRIDO_PX * (e.shiftKey ? 4 : 1));
    const nuevo = acotar(g.desde + (g.y - e.clientY) * paso);
    setArrastre(nuevo);
    avisar?.mover(nuevo);
  };
  const soltar = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!gesto.current) return;
    gesto.current = null;
    interaccion.fin();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* el puntero ya se fue */
    }
    const final = arrastre;
    setArrastre(null);
    if (avisar?.soltar()) return;
    if (final !== null && final !== valor) alCambiar(final);
  };

  return (
    <button
      type="button"
      className={`cr_perilla${clase ? ' ' + clase : ''}`}
      disabled={disabled}
      title={`${titulo || ''}${titulo ? ': ' : ''}${texto ? texto(v) : String(v)}`}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation(); // que el tablero no lo tome por un arrastre de la fila
        e.currentTarget.setPointerCapture(e.pointerId);
        gesto.current = { y: e.clientY, desde: v };
        setArrastre(v);
        interaccion.inicio();
        avisar?.empezar(v);
      }}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onDoubleClick={() => {
        if (disabled) return;
        if (valor !== defecto) alCambiar(defecto);
        else if (alternar !== undefined && alternar !== valor) alCambiar(alternar);
      }}
      onWheel={(e) => {
        if (disabled) return;
        const cuanto = Math.max(1, Math.round((max - min) / 40)) * (e.deltaY < 0 ? 1 : -1);
        const nuevo = acotar(v + cuanto);
        if (nuevo !== valor) alCambiar(nuevo);
      }}
      onKeyDown={(e) => {
        if (disabled || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        const cuanto = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
        const nuevo = acotar(v + cuanto);
        if (nuevo !== valor) alCambiar(nuevo);
      }}
    >
      <span
        className="pz-i cr_perilla_dibujo"
        data-icono="perilla"
        style={{
          transform: `rotate(${grados}deg)`,
        }}
      />
      {/* LA PERILLA COMO LETRA (2026-09-29, JP la dibujó: «la que tiene Amiga pero a 1 bit»): en los
          temas de caracteres (PizarriDOS, PizarrAZ400) la perilla es una letra de la fuente
          `css/perillas.woff2` («Pizarrita Perillas»): la doble (dos caracteres, 31 posiciones,
          U+E000–E01E) en las barras y la simple (uno, 13 posiciones, U+E020–E02C) en las filas.
          JP dibujó la media vuelta de la izquierda; la otra mitad es su espejo. La base la
          esconde; el tema la muestra en vez del dibujo. */}
      <span className="cr_perilla_letra" aria-hidden="true">
        <span className="cr_pl_doble">{String.fromCharCode(0xe000 + Math.round(Math.min(1, Math.max(0, frac)) * 30))}</span>
        <span className="cr_pl_simple">{String.fromCharCode(0xe020 + Math.round(Math.min(1, Math.max(0, frac)) * 12))}</span>
      </span>
    </button>
  );
}
