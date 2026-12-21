import { useEffect, useRef, useState } from 'react';
import { interaccion } from './interaccion';

// UN CAMPO DE TEXTO CORTO —un rótulo, un nombre— QUE NI SE PISA NI SE QUEDA VIEJO.
//
// El patrón que había era `defaultValue` + guardar al salir: no lo pisaba el refresco,
// pero tenía el problema al revés. El campo no se enteraba nunca de un cambio hecho por
// otra persona, y al salir comparaba contra un valor que ya se había movido, así que
// podía volver a guardar el nombre viejo encima del nuevo.
//
// Acá manda lo de afuera mientras el campo no está en uso; con el FOCO puesto no entra
// nada y se marca `interaccion`, así el tablero tampoco refresca encima. Se guarda al
// salir (o con Enter) y solo si de verdad cambió.
export function CampoTexto({
  valor,
  maxLargo,
  marcador,
  disabled,
  clase,
  titulo,
  alCambiar,
}: {
  valor: string;
  maxLargo?: number;
  marcador?: string; // el gris de adentro cuando está vacío
  disabled?: boolean;
  clase?: string;
  titulo?: string;
  alCambiar: (v: string) => void;
}) {
  const [txt, setTxt] = useState(valor);
  const [enFoco, setEnFoco] = useState(false);
  const desde = useRef(valor); // lo que había al empezar a escribir

  useEffect(() => {
    if (!enFoco) {
      setTxt(valor);
      desde.current = valor;
    }
  }, [valor, enFoco]);

  useEffect(() => {
    if (!enFoco) return;
    interaccion.inicio();
    return () => interaccion.fin();
  }, [enFoco]);

  return (
    <input
      type="text"
      value={txt}
      maxLength={maxLargo}
      placeholder={marcador}
      disabled={disabled}
      className={clase}
      title={titulo}
      onFocus={() => {
        desde.current = valor;
        setEnFoco(true);
      }}
      onChange={(e) => setTxt(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setTxt(desde.current);
          (e.target as HTMLInputElement).blur();
        }
      }}
      onBlur={() => {
        setEnFoco(false);
        if (txt !== desde.current) alCambiar(txt);
      }}
    />
  );
}
