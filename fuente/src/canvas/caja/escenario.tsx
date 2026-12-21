import { useEffect, useRef, useState } from 'react';
import { ctx, type MotorRitmo } from './ritmoAudio';

// EL ESCENARIO DE LOS VIDEOS (2026-10-08, taller de Maula; JP): el video de cada fila de video
// aparece cada vez que su fila suena y mientras dura su sonido.
//   * Los LARGOS (3 s o más) quedan DE FONDO; los muy CORTOS aparecen en el momento, encima.
//   * Hasta 3 a la vez, MEZCLADOS (encimados, transparentes); 4 o más, en MOSAICO.
// El sonido sale del motor de la caja: los videos van mudos. Se usa arriba de la caja simple del
// taller y en la ventanita «Video» de PL Studios.

const LARGO_S = 3;

type Activo = { llave: string; src: string; largo: boolean; vez: number; desde: number };

function VideoEscena({ a, estilo }: { a: Activo; estilo?: React.CSSProperties }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    try {
      v.currentTime = 0;
    } catch {
      /* aún sin datos */
    }
    void v.play().catch(() => undefined);
  }, [a.vez]);
  return <video ref={ref} className={`esc_video${a.largo ? ' esc_largo' : ' esc_corto'}`} src={a.src} style={estilo} muted playsInline preload="auto" />;
}

export function Escenario({
  sonando,
  motor,
  videos,
  clase = '',
  children,
}: {
  sonando: boolean;
  motor: () => MotorRitmo | null;
  /** llave de la fila → archivo del video. */
  videos: Map<string, string>;
  clase?: string;
  /** Lo que se ve cuando no hay video (el visor del beat, por ejemplo). */
  children?: React.ReactNode;
}) {
  const videosRef = useRef(videos);
  videosRef.current = videos;
  const [activos, setActivos] = useState<Activo[]>([]);
  // (2026-11-08, JP: «cuando pongo play en la fila debería mostrar el video») Se escucha al motor también
  // con la caja parada: oír una fila (su botón o tocar su onda) muestra su video mientras suena. Al parar
  // la caja se limpia lo que estaba a la vista.
  useEffect(() => {
    if (!sonando) setActivos([]);
  }, [sonando]);
  // El motor puede no existir todavía al dibujarse el escenario: se lo espera (sin él no hay a quién oír).
  const [conMotor, setConMotor] = useState(0);
  useEffect(() => {
    if (motor()) return undefined;
    const r = window.setInterval(() => {
      if (motor()) {
        window.clearInterval(r);
        setConMotor((n) => n + 1);
      }
    }, 300);
    return () => window.clearInterval(r);
  }, [motor, sonando]);
  useEffect(() => {
    const m = motor();
    if (!m) return undefined;
    const relojes = new Set<number>();
    const hasta = new Map<string, number>();
    let vez = 0;
    const mio = (llave: string, t: number, dura: number) => {
      const src = videosRef.current.get(llave);
      if (!src) return;
      const espera = Math.max(0, (t - ctx().currentTime) * 1000);
      const r = window.setTimeout(() => {
        relojes.delete(r);
        const fin = performance.now() + dura * 1000;
        hasta.set(llave, fin);
        const v = ++vez;
        setActivos((xs) => {
          const otros = xs.filter((x) => x.llave !== llave);
          return [...otros, { llave, src, largo: dura >= LARGO_S, vez: v, desde: performance.now() }];
        });
        const q = window.setTimeout(() => {
          relojes.delete(q);
          if ((hasta.get(llave) ?? 0) <= performance.now() + 20) setActivos((xs) => xs.filter((x) => x.llave !== llave));
        }, dura * 1000);
        relojes.add(q);
      }, espera);
      relojes.add(r);
    };
    m.alDisparo = mio;
    return () => {
      if (m.alDisparo === mio) m.alDisparo = null;
      relojes.forEach((r) => window.clearTimeout(r));
      setActivos([]);
    };
  }, [motor, conMotor]);

  // Los largos primero (de fondo); los cortos encima, el más nuevo arriba.
  const orden = [...activos].sort((a, b) => Number(b.largo) - Number(a.largo) || a.desde - b.desde);
  const mosaico = orden.length >= 4;
  const columnas = Math.ceil(Math.sqrt(orden.length));
  return (
    <div className={`esc ${clase}${orden.length ? ' esc_con_video' : ''}${mosaico ? ' esc_mosaico' : ''}`} style={mosaico ? { gridTemplateColumns: `repeat(${columnas}, 1fr)` } : undefined}>
      {!orden.length && children}
      {orden.map((a, i) => (
        <VideoEscena
          key={a.llave}
          a={a}
          estilo={mosaico ? undefined : { opacity: i === 0 ? 1 : orden.length === 2 ? 0.6 : 0.5, zIndex: i + 1 }}
        />
      ))}
    </div>
  );
}
