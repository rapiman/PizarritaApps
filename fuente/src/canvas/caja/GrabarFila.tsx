import { useEffect, useRef, useState } from 'react';
import { raizFuera } from '../comun/raizFuera';
import { createPortal } from 'react-dom';
import { tr } from '../../traducir';
import { ctx } from '../audio/contextoAudio';

// GRABAR DIRECTO A UNA FILA (2026-10-08, taller de Maula; claude/pizarrita-taller-maula.md).
//
// Desde la caja: «Grabar sonido» (micrófono) o «Grabar video» (cámara y micrófono), en el
// momento, con un tope (60 s el sonido, 30 s el video). Al terminar se decide solo:
//   * menos de 3 segundos es un SAMPLE: se le cortan los silencios del borde y sube como WAV;
//   * 3 segundos o más es un AUDIO LARGO: sube entero y la fila nace con disparo «Entero».
// Lo grabado se sube adentro de la caja; quien llama lo pega como fila y la abre.

export type TipoGrabacion = 'sonido' | 'video';

// LO QUE ENTRA POR EL MICRÓFONO, A LA VISTA (JP, 2026-10-08: «que se mueva cuando reciba audio,
// para ver cómo se recibe»): la onda en vivo del flujo, desde que el navegador da el permiso
// (antes de grabar también, para probar). No suena: el analizador no va a los parlantes.
function OndaEntrada({ flujo, grabando }: { flujo: MediaStream | null; grabando: boolean }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!flujo || flujo.getAudioTracks().length === 0) return;
    const c = ctx();
    if (c.state === 'suspended') void c.resume();
    let fuente: MediaStreamAudioSourceNode;
    try {
      fuente = c.createMediaStreamSource(flujo);
    } catch {
      return;
    }
    const a = c.createAnalyser();
    a.fftSize = 2048;
    fuente.connect(a);
    // Callado hasta la salida: un nodo que no llega a los parlantes el navegador no lo mueve.
    const mudo = c.createGain();
    mudo.gain.value = 0;
    a.connect(mudo);
    mudo.connect(c.destination);
    const datos = new Float32Array(a.fftSize);
    let id = 0;
    const pintar = () => {
      const cv = lienzo.current;
      if (cv) {
        const ancho = Math.max(100, cv.clientWidth);
        const alto = Math.max(30, cv.clientHeight);
        if (cv.width !== ancho) cv.width = ancho;
        if (cv.height !== alto) cv.height = alto;
        const g = cv.getContext('2d');
        if (g) {
          a.getFloatTimeDomainData(datos);
          let pico = 0;
          for (let i = 0; i < datos.length; i++) pico = Math.max(pico, Math.abs(datos[i]));
          g.clearRect(0, 0, ancho, alto);
          // El nivel: una barra de fondo que crece con lo que entra (roja si satura).
          g.fillStyle = pico > 0.98 ? 'rgba(221, 51, 51, .55)' : 'rgba(254, 189, 1, .22)';
          g.fillRect(0, 0, Math.min(1, pico) * ancho, alto);
          g.strokeStyle = getComputedStyle(cv).color || '#FEBD01';
          g.lineWidth = 3;
          g.lineJoin = 'round';
          g.beginPath();
          for (let x = 0; x < ancho; x++) {
            const v = datos[Math.floor((x / ancho) * datos.length)] || 0;
            const y = alto / 2 - Math.max(-1, Math.min(1, v * 2)) * (alto / 2) * 0.95;
            if (x === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
        }
      }
      id = requestAnimationFrame(pintar);
    };
    pintar();
    return () => {
      cancelAnimationFrame(id);
      try {
        fuente.disconnect();
        mudo.disconnect();
      } catch {
        /* ya suelto */
      }
    };
  }, [flujo]);
  return <canvas ref={lienzo} className={`pz-grabar-entrada${grabando ? ' pz-grabar-entrada-vivo' : ''}`} aria-hidden="true" />;
}
// `recorte`: un video corto sube entero y el servidor le corta los silencios del borde (segundos).
export type Grabado = { archivo: File; segundos: number; largo: boolean; recorte?: [number, number] };

const TOPE_S: Record<TipoGrabacion, number> = { sonido: 60, video: 30 };
const LIMITE_SAMPLE_S = 3;

function mimeDe(tipo: TipoGrabacion): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const lista =
    tipo === 'video'
      ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  for (const t of lista) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      /* navegadores viejos */
    }
  }
  return '';
}

function extension(mime: string, tipo: TipoGrabacion): string {
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('ogg')) return 'ogg';
  return tipo === 'video' ? 'mp4' : 'm4a';
}

// LOS SILENCIOS DEL BORDE: desde el primer hasta el último instante que pasa el umbral (el mayor
// entre −40 dB y el 4 % del pico), con un respiro de 10 ms antes y 40 ms después.
function recortar(b: AudioBuffer): { desde: number; hasta: number } {
  const n = b.length;
  let pico = 0;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) pico = Math.max(pico, Math.abs(d[i]));
  }
  const umbral = Math.max(0.01, pico * 0.04);
  const pasa = (i: number) => {
    for (let c = 0; c < b.numberOfChannels; c++) if (Math.abs(b.getChannelData(c)[i]) > umbral) return true;
    return false;
  };
  let desde = 0;
  while (desde < n && !pasa(desde)) desde++;
  let hasta = n - 1;
  while (hasta > desde && !pasa(hasta)) hasta--;
  if (desde >= hasta) return { desde: 0, hasta: n };
  return { desde: Math.max(0, desde - Math.round(b.sampleRate * 0.01)), hasta: Math.min(n, hasta + Math.round(b.sampleRate * 0.04)) };
}

// Un WAV de 16 bits con el tramo pedido.
function wav(b: AudioBuffer, desde: number, hasta: number): Blob {
  const canales = Math.min(2, b.numberOfChannels);
  const largo = hasta - desde;
  const bytes = 44 + largo * canales * 2;
  const dv = new DataView(new ArrayBuffer(bytes));
  const texto = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i));
  };
  texto(0, 'RIFF');
  dv.setUint32(4, bytes - 8, true);
  texto(8, 'WAVE');
  texto(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, canales, true);
  dv.setUint32(24, b.sampleRate, true);
  dv.setUint32(28, b.sampleRate * canales * 2, true);
  dv.setUint16(32, canales * 2, true);
  dv.setUint16(34, 16, true);
  texto(36, 'data');
  dv.setUint32(40, largo * canales * 2, true);
  const datos = Array.from({ length: canales }, (_, c) => b.getChannelData(c));
  let o = 44;
  for (let i = desde; i < hasta; i++) {
    for (let c = 0; c < canales; c++) {
      const x = Math.max(-1, Math.min(1, datos[c][i]));
      dv.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([dv.buffer], { type: 'audio/wav' });
}

function nombreArchivo(base: string): string {
  const limpio = base.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 40);
  return limpio || 'grabacion';
}

// Lo grabado, listo para subir: sample recortado en WAV, o el archivo entero.
async function preparar(blob: Blob, tipo: TipoGrabacion, mime: string, segundosReloj: number, nombre: string): Promise<Grabado> {
  let buffer: AudioBuffer | null = null;
  try {
    buffer = await ctx().decodeAudioData(await blob.arrayBuffer());
  } catch {
    buffer = null;
  }
  const segundos = buffer ? buffer.duration : segundosReloj;
  const largo = segundos >= LIMITE_SAMPLE_S;
  if (tipo === 'sonido' && !largo && buffer) {
    const { desde, hasta } = recortar(buffer);
    return { archivo: new File([wav(buffer, desde, hasta)], `${nombre}.wav`, { type: 'audio/wav' }), segundos: (hasta - desde) / buffer.sampleRate, largo };
  }
  // UN VIDEO CORTO TAMBIÉN SE RECORTA (JP, 2026-10-08): el mismo tramo que al sonido, cortado en
  // el servidor (no hay cómo cortar el video acá sin volver a codificarlo).
  if (tipo === 'video' && !largo && buffer) {
    const { desde, hasta } = recortar(buffer);
    const sr = buffer.sampleRate;
    const archivo = new File([blob], `${nombre}.${extension(mime, tipo)}`, { type: blob.type || mime });
    if (hasta > desde) return { archivo, segundos: (hasta - desde) / sr, largo, recorte: [desde / sr, hasta / sr] };
    return { archivo, segundos, largo };
  }
  return { archivo: new File([blob], `${nombre}.${extension(mime, tipo)}`, { type: blob.type || mime }), segundos, largo };
}

export function GrabarFila({
  tipo: tipoInicial,
  elegir = false,
  nombre,
  alCerrar,
  alGrabar,
}: {
  tipo: TipoGrabacion;
  /** Adentro se elige audio o video (la caja simple del taller; JP, 2026-10-08: «adentro de
   *  grabar se elige si es audio o video, por defecto audio»). */
  elegir?: boolean;
  /** Con qué nombre sube (el de quien graba): es el rótulo de la fila. */
  nombre: string;
  alCerrar: () => void;
  /** Sube lo grabado y lo pone como fila; termina cuando la fila ya está. */
  alGrabar: (g: Grabado) => Promise<void>;
}) {
  const [tipo, setTipo] = useState<TipoGrabacion>(tipoInicial);
  const [estado, setEstado] = useState<'pidiendo' | 'listo' | 'grabando' | 'subiendo' | 'error'>('pidiendo');
  const [aviso, setAviso] = useState('');
  const [ms, setMs] = useState(0);
  const [frontal, setFrontal] = useState(false);
  // PEDIR EL PERMISO (JP, 2026-10-08: «si no tengo permiso para grabar video, que lo pida»): otro
  // intento vuelve a preguntarle al navegador; si quedó bloqueado, se dice dónde se habilita.
  const [intento, setIntento] = useState(0);
  const [bloqueado, setBloqueado] = useState(false);
  const flujo = useRef<MediaStream | null>(null);
  const [flujoVivo, setFlujoVivo] = useState<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);
  const inicio = useRef(0);
  const reloj = useRef<number | null>(null);
  const vista = useRef<HTMLVideoElement | null>(null);
  const tope = TOPE_S[tipo];
  // Lo último grabado mientras no llegue al servidor, y si está pendiente (sin conexión).
  const pendiente = useRef<Grabado | null>(null);
  const enviando = useRef(false);
  const [sinEnviar, setSinEnviar] = useState(false);

  const soltar = () => {
    if (reloj.current !== null) window.clearInterval(reloj.current);
    reloj.current = null;
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
  };

  // Pedir el micrófono (y la cámara) al abrir; otra vez al dar vuelta la cámara.
  useEffect(() => {
    let vivo = true;
    setEstado('pidiendo');
    flujo.current?.getTracks().forEach((t) => t.stop());
    setFlujoVivo(null);
    navigator.mediaDevices
      ?.getUserMedia({
        // Para música: sin cancelar eco ni ruido ni ganancia automática, que aplastan el sonido.
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: tipo === 'video' ? { facingMode: frontal ? 'user' : 'environment', width: { ideal: 640 }, height: { ideal: 480 } } : false,
      })
      .then((s) => {
        if (!vivo) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        flujo.current = s;
        setFlujoVivo(s);
        if (vista.current) {
          vista.current.srcObject = s;
          void vista.current.play().catch(() => {});
        }
        setEstado('listo');
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        const nombre = (e as { name?: string })?.name || '';
        setEstado('error');
        setBloqueado(nombre === 'NotAllowedError' || nombre === 'SecurityError');
        setAviso(
          nombre === 'NotAllowedError' || nombre === 'SecurityError'
            ? tipo === 'video'
              ? tr('grabarPermisoVideo', 'Falta el permiso para usar la cámara y el micrófono.')
              : tr('grabarPermisoSonido', 'Falta el permiso para usar el micrófono.')
            : tipo === 'video'
              ? tr('grabarSinCamara', 'No se pudo usar la cámara o el micrófono')
              : tr('sinMicrofono', 'No se pudo usar el micrófono'),
        );
      });
    return () => {
      vivo = false;
    };
  }, [tipo, frontal, intento]);

  useEffect(() => () => soltar(), []);

  const empezar = () => {
    const s = flujo.current;
    if (!s) return;
    const mime = mimeDe(tipo);
    let r: MediaRecorder;
    try {
      r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
    } catch {
      setEstado('error');
      setAviso(tr('sinGrabacion', 'Este navegador no permite grabar'));
      return;
    }
    trozos.current = [];
    r.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) trozos.current.push(e.data);
    };
    r.onstop = () => {
      const segundos = (Date.now() - inicio.current) / 1000;
      const blob = new Blob(trozos.current, { type: r.mimeType || mime || (tipo === 'video' ? 'video/webm' : 'audio/webm') });
      soltar();
      if (blob.size === 0 || segundos < 0.2) {
        alCerrar();
        return;
      }
      setEstado('subiendo');
      void preparar(blob, tipo, r.mimeType || mime, segundos, nombreArchivo(nombre))
        .then((g) => {
          pendiente.current = g;
          return alGrabar(g);
        })
        .then(() => {
          pendiente.current = null;
          alCerrar();
        })
        .catch(() => quedoSinEnviar());
    };
    rec.current = r;
    inicio.current = Date.now();
    setMs(0);
    r.start(500);
    setEstado('grabando');
    reloj.current = window.setInterval(() => {
      const t = Date.now() - inicio.current;
      setMs(t);
      if (t >= tope * 1000 && r.state === 'recording') r.stop();
    }, 200);
  };

  // SIN CONEXIÓN (2026-10-22, taller de Maula): si no se pudo enviar, lo grabado NO se pierde.
  // Queda acá (la ventana sigue abierta) y se reintenta solo cuando vuelve la señal y cada 20 s;
  // también se puede reintentar a mano o guardar en el teléfono (queda en Descargas).
  function quedoSinEnviar() {
    setEstado('error');
    setSinEnviar(true);
    setAviso(
      tr(
        'grabarSinEnviar',
        'No se pudo enviar (¿sin señal?). La grabación sigue aquí: se envía sola cuando vuelva la conexión, o se puede guardar en el teléfono.',
      ),
    );
  }
  const enviarDeNuevo = () => {
    const g = pendiente.current;
    if (!g || enviando.current) return;
    enviando.current = true;
    setEstado('subiendo');
    setAviso('');
    void alGrabar(g)
      .then(() => {
        pendiente.current = null;
        setSinEnviar(false);
        alCerrar();
      })
      .catch(() => quedoSinEnviar())
      .finally(() => {
        enviando.current = false;
      });
  };
  const guardarEnTelefono = () => {
    const g = pendiente.current;
    if (!g) return;
    const url = URL.createObjectURL(g.archivo);
    const a = document.createElement('a');
    a.href = url;
    a.download = g.archivo.name || nombreArchivo(nombre);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  useEffect(() => {
    if (!sinEnviar) return undefined;
    const alVolver = () => enviarDeNuevo();
    window.addEventListener('online', alVolver);
    const cada = window.setInterval(() => {
      if (navigator.onLine !== false) enviarDeNuevo();
    }, 20_000);
    return () => {
      window.removeEventListener('online', alVolver);
      window.clearInterval(cada);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinEnviar]);

  const terminar = () => {
    if (rec.current && rec.current.state === 'recording') rec.current.stop();
  };
  const cancelar = () => {
    if (
      sinEnviar &&
      pendiente.current &&
      !window.confirm(tr('grabarCerrarSinEnviar', 'Esta grabación no se ha enviado. Si se cierra, se pierde. ¿Cerrar igual?'))
    ) {
      return;
    }
    if (rec.current && rec.current.state === 'recording') {
      rec.current.onstop = null;
      rec.current.stop();
    }
    soltar();
    alCerrar();
  };

  const seg = Math.floor(ms / 1000);
  const quedan = Math.max(0, tope - seg);
  return createPortal(
    <div className={`pz-grabar-fila pz-grabar-${tipo}`} role="dialog">
      {elegir && estado !== 'grabando' && estado !== 'subiendo' ? (
        <div className="pz-grabar-elegir" role="group">
          <button type="button" className={tipo === 'sonido' ? 'pz-grabar-elegido' : ''} aria-pressed={tipo === 'sonido'} onClick={() => setTipo('sonido')}>
            <i className="bi bi-mic-fill" aria-hidden="true"></i> {tr('grabarAudio', 'Audio')}
          </button>
          <button type="button" className={tipo === 'video' ? 'pz-grabar-elegido' : ''} aria-pressed={tipo === 'video'} onClick={() => setTipo('video')}>
            <i className="bi bi-camera-video-fill" aria-hidden="true"></i> {tr('grabarVideoCorto', 'Video')}
          </button>
        </div>
      ) : (
        <div className="pz-grabar-titulo">{tipo === 'video' ? tr('grabarVideo', 'Grabar video') : tr('grabarSonido', 'Grabar sonido')}</div>
      )}
      {tipo === 'video' ? (
        <video ref={vista} className="pz-grabar-vista" muted playsInline autoPlay />
      ) : (
        <div className={`pz-grabar-mic${estado === 'grabando' ? ' pz-grabar-vivo' : ''}`}>
          <i className="bi bi-mic-fill" aria-hidden="true"></i>
        </div>
      )}
      {estado !== 'subiendo' && <OndaEntrada flujo={flujoVivo} grabando={estado === 'grabando'} />}
      <div className="pz-grabar-reloj">
        {estado === 'grabando' ? `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')} · ${tr('grabarQuedan', 'quedan')} ${quedan} s` : estado === 'subiendo' ? tr('grabarGuardando', 'Guardando…') : `${tr('grabarHasta', 'Hasta')} ${tope} s`}
      </div>
      {estado === 'pidiendo' && <div className="pz-grabar-aviso">{tr('grabarPermiteAviso', 'Si el navegador pregunta, toca «Permitir».')}</div>}
      {aviso && <div className="pz-grabar-aviso">{aviso}</div>}
      {bloqueado && (
        <div className="pz-grabar-aviso">
          {tr('grabarPermisoComo', 'Si no aparece la pregunta: toca el candado (o los tres puntos) junto a la dirección, permite la cámara y el micrófono para este sitio y vuelve a pedirlo.')}
        </div>
      )}
      <div className="pz-grabar-botones">
        {estado === 'listo' && (
          <button type="button" className="pz-grabar-rec" onClick={empezar}>
            <i className="bi bi-record-fill" aria-hidden="true"></i> {tr('grabar', 'Grabar')}
          </button>
        )}
        {estado === 'grabando' && (
          <button type="button" className="pz-grabar-rec pz-grabar-stop" onClick={terminar}>
            <i className="bi bi-stop-fill" aria-hidden="true"></i> {tr('grabarListo', 'Listo')}
          </button>
        )}
        {tipo === 'video' && estado === 'listo' && (
          <button type="button" className="pz-grabar-otro" onClick={() => setFrontal((v) => !v)} title={tr('grabarDarVuelta', 'Cambiar de cámara')}>
            <i className="bi bi-arrow-repeat" aria-hidden="true"></i>
          </button>
        )}
        {estado === 'error' && sinEnviar && (
          <>
            <button type="button" className="pz-grabar-rec" onClick={enviarDeNuevo}>
              <i className="bi bi-arrow-clockwise" aria-hidden="true"></i> {tr('grabarReintentar', 'Reintentar')}
            </button>
            <button type="button" className="pz-grabar-otro" onClick={guardarEnTelefono}>
              <i className="bi bi-download" aria-hidden="true"></i> {tr('grabarGuardarTelefono', 'Guardar en el teléfono')}
            </button>
          </>
        )}
        {estado === 'error' && !sinEnviar && (
          <button
            type="button"
            className="pz-grabar-rec"
            onClick={() => {
              setAviso('');
              setBloqueado(false);
              setIntento((n) => n + 1);
            }}
          >
            {tr('grabarPedirPermiso', 'Pedir permiso')}
          </button>
        )}
        {estado !== 'subiendo' && (
          <button type="button" className="pz-grabar-otro" onClick={cancelar}>
            {tr('cancelar', 'Cancelar')}
          </button>
        )}
      </div>
    </div>,
    raizFuera(),
  );
}
