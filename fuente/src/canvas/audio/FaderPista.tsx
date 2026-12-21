import { useEffect, useRef, useState } from 'react';
import { interaccion } from '../comun/interaccion';

// EL FADER DEL CABEZAL DE LA PISTA (JP, 2026-09-30): el volumen de la pista, de pie,
// a la izquierda del medidor, como en Pro Tools. 0..125 % (100 = como vino). Igual
// que la perilla y el fader del mixer, se guarda al SOLTAR: el arrastre mueve solo lo
// que se ve y marca `interaccion` para que el refresco no lo pise. Doble clic: vuelve a 100.
export function FaderPista({
  valor,
  disabled,
  titulo,
  alCambiar,
  gesto,
}: {
  valor: number;
  disabled?: boolean;
  titulo: string;
  alCambiar: (v: number) => void;
  // Quien graba el movimiento (Edit Pro en toque o retener, video/grabarAuto.ts). Si `soltar`
  // devuelve true, lo movido quedó en la curva y el fader no guarda su valor nuevo.
  gesto?: { empezar(v: number): void; mover(v: number): void; soltar(): boolean };
}) {
  const [arrastre, setArrastre] = useState<number | null>(null);
  // Si se va a medio gesto, el bloqueo del refresco se suelta igual.
  const enGesto = useRef(false);
  useEffect(
    () => () => {
      if (enGesto.current) interaccion.fin();
    },
    [],
  );
  const soltar = () => {
    if (arrastre === null) return;
    const v = arrastre;
    setArrastre(null);
    enGesto.current = false;
    interaccion.fin();
    if (gesto?.soltar()) return;
    if (v !== valor) alCambiar(v);
  };
  const v = arrastre ?? valor;
  const db = v <= 0 ? '-∞ dB' : `${(20 * Math.log10(v / 100)).toFixed(1)} dB`;
  return (
    <input
      type="range"
      className="ev_cab_fader"
      min={0}
      max={125}
      step={1}
      value={v}
      disabled={disabled}
      title={`${titulo}: ${v}% (${db})`}
      onDoubleClick={() => !disabled && alCambiar(100)}
      onChange={(e) => {
        if (!enGesto.current) {
          enGesto.current = true;
          interaccion.inicio();
          gesto?.empezar(valor);
        }
        let n = Number(e.target.value);
        if (Math.abs(n - 100) <= 3) n = 100; // se "engancha" en 0 dB
        setArrastre(n);
        gesto?.mover(n);
      }}
      onPointerUp={soltar}
      onKeyUp={soltar}
      onBlur={soltar}
    />
  );
}
