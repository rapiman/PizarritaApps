// LA BARRA DE PL STUDIOS (2026-09-24, JP: «ordenar un poco la versión adentro», como la de
// FL Studio): el menú de verdad (antes era un dibujo del tema), el reloj y el medidor.
import { useEffect, useRef } from 'react';

// Cada cuadro de animación mientras `activo`; una vez más al pararse (para dejar lo último).
function useCuadros(activo: boolean, pintar: () => void): void {
  const pintarRef = useRef(pintar);
  pintarRef.current = pintar;
  useEffect(() => {
    pintarRef.current();
    if (!activo) return;
    let id = 0;
    const cuadro = () => {
      pintarRef.current();
      id = requestAnimationFrame(cuadro);
    };
    id = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(id);
  }, [activo]);
}

// EL RELOJ: minutos, segundos y centésimas de lo que va sonando (M:S:CS, como FL).
export function RelojCaja({ sonando, segundos, titulo }: { sonando: boolean; segundos: () => number; titulo: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cs = useRef<HTMLSpanElement>(null);
  useCuadros(sonando, () => {
    const t = Math.max(0, segundos());
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    const c = Math.floor((t * 100) % 100);
    if (ref.current) ref.current.textContent = `${m}:${String(s).padStart(2, '0')}`;
    if (cs.current) cs.current.textContent = String(c).padStart(2, '0');
  });
  return (
    <span className="cr_reloj" title={titulo}>
      <span className="cr_reloj_ms" ref={ref}>
        0:00
      </span>
      <span className="cr_reloj_cs">
        <small>M:S:CS</small>
        <span ref={cs}>00</span>
      </span>
    </span>
  );
}

// EL MEDIDOR: la onda de lo que sale (osciloscopio) y el nivel de cada lado.
export function MedidorCaja({
  sonando,
  analizadores,
  titulo,
}: {
  sonando: boolean;
  analizadores: () => { onda: AnalyserNode; izq: AnalyserNode; der: AnalyserNode } | null;
  titulo: string;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const izq = useRef<HTMLSpanElement>(null);
  const der = useRef<HTMLSpanElement>(null);
  const buf = useRef<Float32Array<ArrayBuffer> | null>(null);
  const nivel = (a: AnalyserNode): number => {
    if (!buf.current || buf.current.length < a.fftSize) buf.current = new Float32Array(a.fftSize);
    const b = buf.current.subarray(0, a.fftSize) as Float32Array<ArrayBuffer>;
    a.getFloatTimeDomainData(b);
    let pico = 0;
    for (let i = 0; i < b.length; i++) pico = Math.max(pico, Math.abs(b[i]));
    return Math.min(1, pico);
  };
  useCuadros(sonando, () => {
    const cv = lienzo.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const w = cv.width;
    const h = cv.height;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = getComputedStyle(cv).color || '#cfd8dc';
    g.lineWidth = 1;
    g.beginPath();
    const an = sonando ? analizadores() : null;
    if (an) {
      if (!buf.current || buf.current.length < an.onda.fftSize) buf.current = new Float32Array(an.onda.fftSize);
      const b = buf.current.subarray(0, an.onda.fftSize) as Float32Array<ArrayBuffer>;
      an.onda.getFloatTimeDomainData(b);
      for (let x = 0; x < w; x++) {
        const v = b[Math.floor((x / w) * b.length)] || 0;
        const y = h / 2 - v * (h / 2) * 0.95;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    } else {
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
    }
    g.stroke();
    const l = an ? nivel(an.izq) : 0;
    const r = an ? nivel(an.der) : 0;
    if (izq.current) izq.current.style.width = `${Math.round(l * 100)}%`;
    if (der.current) der.current.style.width = `${Math.round(r * 100)}%`;
  });
  return (
    <span className="cr_medidor" title={titulo}>
      <canvas ref={lienzo} className="cr_onda" width={56} height={26} />
      <span className="cr_niveles">
        <span className="cr_nivel">
          <span ref={izq} />
        </span>
        <span className="cr_nivel">
          <span ref={der} />
        </span>
      </span>
    </span>
  );
}
