import { useEffect, useRef, useState } from 'react';
import { interaccion } from './interaccion';

// UN NÚMERO QUE SE PUEDE SUBIR Y BAJAR SIN QUE EL TABLERO LO PISE.
//
// Los campos de la caja tenían dos problemas que parecían uno solo:
//
// 1. Las flechas del teclado movían el número pero no se oía nada, porque el valor
//    se guardaba recién al salir del campo (`onBlur`). Acá cada flecha guarda AL
//    MOMENTO —subir el tempo mientras suena es justamente para escucharlo— y con
//    Shift salta de a diez. Escribir a mano sigue con espera (400 ms), que es lo
//    que evita guardar «1», «12» y «120» al teclear ciento veinte.
//
// 2. El refresco del tablero (cada 5 s) borraba lo que se estaba escribiendo: llega
//    el valor viejo del servidor y el campo vuelve atrás. Mientras el campo tiene el
//    FOCO no entra nada de afuera y, además, se marca `interaccion` para que el
//    refresco se saltee el ciclo entero. Al salir del campo vuelve a mandar el
//    servidor. Antes eso valía solo durante los 400 ms de la espera, así que
//    cualquier pausa al escribir era una ventana para perder el número.
export function CampoNumero({
  valor,
  min,
  max,
  paso = 1,
  salto = 10,
  disabled,
  titulo,
  clase,
  alCambiar,
  flechas,
  decimales = 0,
}: {
  // Cuántos decimales acepta (JP, 2026-10-07: «que la probabilidad pueda llegar a 0.1»). Sin
  // decimales, como siempre: entero.
  decimales?: number;
  // Con ▴ ▾ chiquitos al lado, como el número de patrón de la caja (JP, 2026-09-25).
  flechas?: boolean;
  valor: number;
  min: number;
  max: number;
  paso?: number; // cuánto mueve una flecha
  salto?: number; // cuánto mueve Shift+flecha
  disabled?: boolean;
  titulo?: string;
  clase?: string;
  alCambiar: (v: number) => void;
}) {
  const [txt, setTxt] = useState(String(valor));
  const [enFoco, setEnFoco] = useState(false);
  const espera = useRef<number | null>(null);
  // LO QUE DICE EL CAMPO AHORA MISMO, en un ref y no solo en el estado: con la flecha
  // apretada llegan varios `keydown` antes de que React vuelva a dibujar, y los que
  // leían el estado partían todos del mismo número —tres flechas subían uno—. El ref
  // se actualiza en el acto, así cada flecha parte de la anterior.
  const txtRef = useRef(txt);
  const poner = (v: string) => {
    txtRef.current = v;
    setTxt(v);
  };

  // Lo de afuera solo entra cuando el campo no está en uso.
  useEffect(() => {
    if (!enFoco) {
      txtRef.current = String(valor);
      setTxt(String(valor));
    }
  }, [valor, enFoco]);

  // Con el foco puesto, el tablero no refresca. El `fin` va en la limpieza para que
  // se suelte también si el campo se desmonta con el foco adentro (se cierra el
  // panel, se cambia de página): un bloqueo que no se suelta congela el refresco.
  useEffect(() => {
    if (!enFoco) return;
    interaccion.inicio();
    return () => interaccion.fin();
  }, [enFoco]);

  useEffect(
    () => () => {
      if (espera.current !== null) window.clearTimeout(espera.current);
    },
    [],
  );

  const acotar = (v: number) => Math.min(max, Math.max(min, v));
  const redondear = (v: number) => {
    const f = 10 ** Math.max(0, Math.min(4, Math.round(decimales)));
    return Math.round(v * f) / f;
  };
  // EL VALOR SIGUIENTE al mover con flecha o rueda (`dir` = 1 sube, -1 baja). Con decimales,
  // debajo de 1 se anda de a 0,1 (JP, 2026-10-07: «si uno sigue bajando después del 1, que sean
  // 0,9 y etc.»): bajando, el paso normal se detiene en 1 y desde ahí baja 0,9, 0,8…; subiendo
  // desde abajo de 1 se sube de a 0,1 hasta el 1, y de ahí con el paso normal.
  const siguiente = (base: number, dir: number, grande: boolean): number => {
    const p = grande ? salto : paso;
    if (decimales <= 0) return acotar(redondear(base + dir * p));
    const fino = 0.1;
    if (dir < 0) {
      if (base <= 1) return acotar(redondear(base - fino));
      return acotar(redondear(Math.max(1, base - p)));
    }
    if (base < 1) return acotar(redondear(Math.min(1, base + fino)));
    return acotar(redondear(base + p));
  };
  const cancelarEspera = () => {
    if (espera.current !== null) {
      window.clearTimeout(espera.current);
      espera.current = null;
    }
  };
  const guardarYa = (v: number) => {
    cancelarEspera();
    if (v !== valor) alCambiar(v);
  };
  const guardarLuego = (v: number) => {
    cancelarEspera();
    espera.current = window.setTimeout(() => {
      espera.current = null;
      if (v !== valor) alCambiar(v);
    }, 400);
  };

  // LA RUEDA DEL MOUSE, con el campo enfocado. Las flechitas que el navegador dibuja
  // adentro del campo se retiraron —se llevaban un tercio del ancho y dejaban el número
  // apretado contra el borde—, así que este es el modo de mover el número con el mouse.
  // Solo con el FOCO puesto: si no, pasar la rueda por encima al desplazar la página
  // cambiaría valores sin querer. Va con `addEventListener` y no con `onWheel` porque
  // React engancha la rueda en modo pasivo y ahí `preventDefault` no frena el scroll.
  const campoRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = campoRef.current;
    if (!el || !enFoco || disabled) return;
    const alRodar = (e: WheelEvent) => {
      if (e.deltaY === 0) return;
      e.preventDefault();
      const base = Number(txtRef.current);
      const v = siguiente(Number.isFinite(base) ? base : valor, e.deltaY < 0 ? 1 : -1, e.shiftKey);
      poner(String(v));
      guardarYa(v);
    };
    el.addEventListener('wheel', alRodar, { passive: false });
    return () => el.removeEventListener('wheel', alRodar);
  });

  const mover = (d: number) => {
    const base = Number(txtRef.current);
    const v = siguiente(Number.isFinite(base) ? base : valor, d, false);
    poner(String(v));
    guardarYa(v);
  };
  const campo = (
    <input
      ref={campoRef}
      type="number"
      min={min}
      max={max}
      step={decimales > 0 ? 'any' : paso}
      value={txt}
      disabled={disabled}
      title={titulo}
      className={clase}
      onFocus={() => setEnFoco(true)}
      onChange={(e) => {
        poner(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(v) && v >= min && v <= max) guardarLuego(v);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
          return;
        }
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        // Se mueve el número a mano en vez de dejárselo al navegador: así el paso
        // grande de Shift es el nuestro y el valor se guarda en el mismo gesto.
        e.preventDefault();
        const base = Number(txtRef.current);
        const v = siguiente(Number.isFinite(base) ? base : valor, e.key === 'ArrowUp' ? 1 : -1, e.shiftKey);
        poner(String(v));
        guardarYa(v);
      }}
      onBlur={(e) => {
        const bruto = Number(e.target.value);
        const v = acotar(Number.isFinite(bruto) && e.target.value !== '' ? redondear(bruto) : valor);
        poner(String(v));
        guardarYa(v);
        setEnFoco(false);
      }}
    />
  );
  if (!flechas) return campo;
  return (
    <span className="cn_flechas">
      {campo}
      <span className="cr_patron_flechas">
        <button type="button" tabIndex={-1} disabled={disabled || valor >= max} onClick={() => mover(1)} title="+">
          <i className="bi bi-caret-up-fill"></i>
        </button>
        <button type="button" tabIndex={-1} disabled={disabled || valor <= min} onClick={() => mover(-1)} title="−">
          <i className="bi bi-caret-down-fill"></i>
        </button>
      </span>
    </span>
  );
}
