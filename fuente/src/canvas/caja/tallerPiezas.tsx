import { useEffect, useRef, useState } from 'react';
import { raizFuera } from '../comun/raizFuera';
import { createPortal } from 'react-dom';
import { tr } from '../../traducir';
import { cargarSonido, type MotorRitmo } from './ritmoAudio';
import { Escenario } from './escenario';

// LAS PIEZAS DE LA CAJA SIMPLE DEL TALLER (2026-10-08, JP): la onda de cada sonido grabado, el
// visor de lo que suena (el beat de cada alumno: su caja toca solo lo suyo), la pantalla de arriba
// (el visor y los videos), el cuadro para cambiarle el nombre a un sonido y su botón de borrar.

// LA ONDA DE UN SONIDO: los picos del archivo, dibujados una vez.
// Con `alTocar` (2026-10-22, taller): tocar la onda la hace sonar, en vez de un botón de play aparte.
export function OndaSonido({ src, alTocar }: { src: string; alTocar?: () => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let vivo = true;
    if (!src) return;
    void cargarSonido(src).then((b) => {
      const cv = lienzo.current;
      if (!vivo || !b || !cv) return;
      const ancho = Math.max(60, Math.round(cv.clientWidth * (window.devicePixelRatio || 1)));
      const alto = Math.max(20, Math.round(cv.clientHeight * (window.devicePixelRatio || 1)));
      cv.width = ancho;
      cv.height = alto;
      const g = cv.getContext('2d');
      if (!g) return;
      const d = b.getChannelData(0);
      const paso = Math.max(1, Math.floor(d.length / ancho));
      g.clearRect(0, 0, ancho, alto);
      g.fillStyle = getComputedStyle(cv).color || '#FEBD01';
      let max = 0.0001;
      const picos: number[] = [];
      for (let x = 0; x < ancho; x++) {
        let p = 0;
        for (let i = x * paso; i < Math.min(d.length, (x + 1) * paso); i++) p = Math.max(p, Math.abs(d[i]));
        picos.push(p);
        max = Math.max(max, p);
      }
      picos.forEach((p, x) => {
        const h = Math.max(1, (p / max) * alto * 0.95);
        g.fillRect(x, (alto - h) / 2, 1, h);
      });
    });
    return () => {
      vivo = false;
    };
  }, [src]);
  if (alTocar) {
    return (
      <canvas
        ref={lienzo}
        className="cr_onda_fila cr_onda_tocar"
        role="button"
        tabIndex={0}
        title={tr('ritmo_oir', 'Oír')}
        onClick={alTocar}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            alTocar();
          }
        }}
      />
    );
  }
  return <canvas ref={lienzo} className="cr_onda_fila" aria-hidden="true" />;
}

// EL VISOR: lo que sale de la caja (en el taller, solo lo de quien mira), como una onda grande.
export function VisorTaller({ sonando, analizador }: { sonando: boolean; analizador: () => AnalyserNode | null }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const buf = useRef<Float32Array<ArrayBuffer> | null>(null);
  useEffect(() => {
    let id = 0;
    const pintar = () => {
      const cv = lienzo.current;
      if (cv) {
        const ancho = Math.max(100, cv.clientWidth);
        const alto = Math.max(40, cv.clientHeight);
        if (cv.width !== ancho) cv.width = ancho;
        if (cv.height !== alto) cv.height = alto;
        const g = cv.getContext('2d');
        if (g) {
          g.clearRect(0, 0, ancho, alto);
          g.strokeStyle = getComputedStyle(cv).color || '#FEBD01';
          g.lineWidth = 3;
          g.lineJoin = 'round';
          g.beginPath();
          const a = sonando ? analizador() : null;
          if (a) {
            if (!buf.current || buf.current.length < a.fftSize) buf.current = new Float32Array(a.fftSize);
            const b = buf.current.subarray(0, a.fftSize) as Float32Array<ArrayBuffer>;
            a.getFloatTimeDomainData(b);
            for (let x = 0; x < ancho; x++) {
              const v = b[Math.floor((x / ancho) * b.length)] || 0;
              const y = alto / 2 - v * (alto / 2) * 0.95;
              if (x === 0) g.moveTo(x, y);
              else g.lineTo(x, y);
            }
          } else {
            g.moveTo(0, alto / 2);
            g.lineTo(ancho, alto / 2);
          }
          g.stroke();
        }
      }
      if (sonando) id = requestAnimationFrame(pintar);
    };
    pintar();
    return () => cancelAnimationFrame(id);
  }, [sonando, analizador]);
  return <canvas ref={lienzo} className="cr_visor_taller" aria-hidden="true" />;
}

// CAMBIAR EL NOMBRE DE UN SONIDO O BORRARLO.
export function DialogoSonido({
  nombre,
  alGuardar,
  alBorrar,
  alCerrar,
}: {
  nombre: string;
  alGuardar: (n: string) => void;
  alBorrar?: () => void;
  alCerrar: () => void;
}) {
  const [texto, setTexto] = useState(nombre);
  const [seguro, setSeguro] = useState(false);
  return createPortal(
    <div className="pz-dialogo-sonido" role="dialog" onClick={(e) => e.target === e.currentTarget && alCerrar()}>
      <div className="pz-dialogo-sonido-caja">
        <label>
          <span>{tr('ritmo_taller_nombre', 'Nombre del sonido')}</span>
          <input type="text" value={texto} maxLength={12} autoFocus onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && alGuardar(texto.trim())} />
        </label>
        <div className="pz-dialogo-sonido-botones">
          <button type="button" className="pz-dialogo-sonido-si" onClick={() => alGuardar(texto.trim())}>
            {tr('guardar', 'Guardar')}
          </button>
          {alBorrar && (
            <button type="button" className="pz-dialogo-sonido-borrar" onClick={() => (seguro ? alBorrar() : setSeguro(true))}>
              {seguro ? tr('ritmo_taller_borrar_seguro', '¿Borrar? Toca otra vez') : tr('ritmo_taller_borrar', 'Borrar el sonido')}
            </button>
          )}
          <button type="button" onClick={alCerrar}>
            {tr('cancelar', 'Cancelar')}
          </button>
        </div>
      </div>
    </div>,
    raizFuera(),
  );
}

// LA PANTALLA DE ARRIBA (2026-10-08, JP: «arriba la onda o el video»): el escenario de los videos
// (escenario.tsx) y, cuando no suena ninguno, el visor del beat.
export function PantallaTaller({
  sonando,
  analizador,
  motor,
  videos,
  logo,
}: {
  sonando: boolean;
  analizador: () => AnalyserNode | null;
  motor: () => MotorRitmo | null;
  /** llave de la fila → archivo del video. */
  videos: Map<string, string>;
  /** La imagen del taller (JP, 2026-10-08: «el fondo con el gato»), detrás del visor. */
  logo?: string;
}) {
  return (
    <Escenario sonando={sonando} motor={motor} videos={videos} clase="cr_taller_pantalla">
      {logo && <img className="cr_taller_logo" src={logo} alt="" aria-hidden="true" />}
      <VisorTaller sonando={sonando} analizador={analizador} />
    </Escenario>
  );
}

// BORRAR CON DOS TOQUES: el primero pregunta, el segundo borra (y se arrepiente solo).
export function BotonBorrar({ alBorrar }: { alBorrar: () => void }) {
  const [seguro, setSeguro] = useState(false);
  useEffect(() => {
    if (!seguro) return;
    const r = window.setTimeout(() => setSeguro(false), 3000);
    return () => window.clearTimeout(r);
  }, [seguro]);
  return (
    <button
      type="button"
      className={`cr_taller_borrar${seguro ? ' cr_taller_borrar_seguro' : ''}`}
      title={tr('ritmo_taller_borrar', 'Borrar el sonido')}
      onClick={() => (seguro ? alBorrar() : setSeguro(true))}
    >
      {seguro ? tr('ritmo_taller_borrar_si', '¿Borrar?') : <i className="bi bi-trash3-fill" aria-hidden="true"></i>}
    </button>
  );
}
