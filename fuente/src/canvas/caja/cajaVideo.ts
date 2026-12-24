// EL VIDEO DE LA CAJA, A UN ARCHIVO (2026-10-26, JP: «exportar el video generado por la caja de
// ritmo»). Igual que el mp3 (cajaMenus.tsx, archivos/mp3.ts): la caja se toca de verdad pero en
// silencio, y lo que sale se graba en tiempo real; demora lo que dura. Lo que se ve es lo mismo
// que el escenario (escenario.tsx), dibujado cuadro a cuadro en un lienzo de 1280×720:
//   * cada fila de video aparece cuando su fila suena y mientras dura su sonido;
//   * los LARGOS (3 s o más) de fondo, los cortos encima, el más nuevo arriba;
//   * hasta 3 a la vez, encimados y transparentes; 4 o más, en mosaico;
//   * sin video sonando, negro.
// El lienzo y el sonido de la caja van juntos al grabador del navegador (MediaRecorder): Chrome y
// Safari lo dan en MP4; Firefox solo sabe WebM, y entonces el archivo sale .webm.

import { ctx } from '../audio/contextoAudio';
import { raizFuera } from '../comun/raizFuera';
import type { MotorRitmo } from './ritmoAudio';
import { tr } from '../../traducir';

export const ANCHO_VIDEO = 1280;
export const ALTO_VIDEO = 720;
const CUADROS = 30;
const LARGO_S = 3; // el mismo corte que el escenario

export function tipoVideo(): { mime: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  const tipos = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4;codecs=avc1,opus',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const mime = tipos.find((t) => MediaRecorder.isTypeSupported(t));
  return mime ? { mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' } : null;
}

// CUÁNTAS VUELTAS (JP: «sería bueno que se pregunte cuántas vueltas»). Un cuadrito propio, con
// el mismo estilo que el del nombre de un sonido del taller; null = se canceló.
export function pedirVueltas(segundosVuelta: number): Promise<number | null> {
  return new Promise((resolver) => {
    const fondo = document.createElement('div');
    fondo.className = 'pz-dialogo-sonido';
    fondo.setAttribute('role', 'dialog');
    const caja = document.createElement('div');
    caja.className = 'pz-dialogo-sonido-caja';
    const rotulo = document.createElement('label');
    rotulo.textContent = tr('ritmo_mp4_vueltas', '¿Cuántas vueltas?');
    const entrada = document.createElement('input');
    entrada.type = 'number';
    entrada.min = '1';
    entrada.max = '100';
    entrada.value = '1';
    rotulo.appendChild(entrada);
    const nota = document.createElement('div');
    const durara = () => {
      const s = Math.round(segundosVuelta * Math.max(1, Number(entrada.value) || 1));
      nota.textContent = tr('ritmo_mp4_dura', 'El video dura {s} s y se demora eso en grabar. Mientras, hay que dejar esta pestaña a la vista.').replace('{s}', String(s));
    };
    durara();
    entrada.addEventListener('input', durara);
    const botones = document.createElement('div');
    botones.className = 'pz-dialogo-sonido-botones';
    const si = document.createElement('button');
    si.type = 'button';
    si.className = 'pz-dialogo-sonido-si';
    si.textContent = tr('ritmo_mp4_grabar', 'Grabar');
    const no = document.createElement('button');
    no.type = 'button';
    no.textContent = tr('cancelar', 'Cancelar');
    botones.append(si, no);
    caja.append(rotulo, nota, botones);
    fondo.appendChild(caja);
    const cerrar = (n: number | null) => {
      fondo.remove();
      resolver(n);
    };
    si.onclick = () => cerrar(Math.min(100, Math.max(1, Math.round(Number(entrada.value) || 1))));
    no.onclick = () => cerrar(null);
    fondo.onclick = (e) => e.target === fondo && cerrar(null);
    fondo.onkeydown = (e) => {
      if (e.key === 'Escape') cerrar(null);
      else if (e.key === 'Enter') si.click();
    };
    raizFuera().appendChild(fondo);
    entrada.focus();
    entrada.select();
  });
}

type Activo = { llave: string; video: HTMLVideoElement; largo: boolean; desde: number; hasta: number };

// Dibuja el video tapando el rectángulo (como `object-fit: cover`).
function cubrir(g: CanvasRenderingContext2D, v: HTMLVideoElement, x: number, y: number, w: number, h: number): void {
  const vw = v.videoWidth;
  const vh = v.videoHeight;
  if (!vw || !vh || v.readyState < 2) return;
  const s = Math.max(w / vw, h / vh);
  const sw = w / s;
  const sh = h / s;
  g.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, x, y, w, h);
}

function cargarVideo(src: string, donde: HTMLElement): Promise<HTMLVideoElement> {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.src = src;
  donde.appendChild(v);
  return new Promise((resolver) => {
    let listo = false;
    const fin = () => {
      if (listo) return;
      listo = true;
      resolver(v);
    };
    v.addEventListener('loadeddata', fin, { once: true });
    v.addEventListener('error', fin, { once: true });
    window.setTimeout(fin, 15000); // uno que no carga no detiene a los demás: no se ve y listo
  });
}

export type GrabadorVideo = {
  /** A dónde mandar el sonido de la caja (`MotorRitmo.desviarA`). */
  entrada: AudioNode;
  /** Empieza a mirar los disparos del motor y a grabar. */
  empezar: () => void;
  /** Para y devuelve el archivo. */
  terminar: () => Promise<Blob>;
  /** Suelta todo (también si algo falló). */
  soltar: () => void;
};

/** `videos`: llave de la fila → archivo del video (como el escenario). */
export async function prepararVideo(m: MotorRitmo, videos: Map<string, string>, mime: string): Promise<GrabadorVideo> {
  const c = ctx();
  const destino = c.createMediaStreamDestination();
  const entrada = c.createGain();
  entrada.connect(destino);
  const lienzo = document.createElement('canvas');
  lienzo.width = ANCHO_VIDEO;
  lienzo.height = ALTO_VIDEO;
  const g = lienzo.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#000';
  g.fillRect(0, 0, ANCHO_VIDEO, ALTO_VIDEO);
  // Los videos van en la página (diminutos y casi transparentes): algunos navegadores no
  // avanzan un video que no está en ningún lado.
  const escondite = document.createElement('div');
  escondite.setAttribute('aria-hidden', 'true');
  escondite.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
  document.body.appendChild(escondite);
  const elementos = new Map<string, HTMLVideoElement>();
  await Promise.all([...videos].map(async ([llave, src]) => elementos.set(llave, await cargarVideo(src, escondite))));

  const pendientes: { llave: string; t: number; dura: number }[] = [];
  let activos: Activo[] = [];
  const previo = m.alDisparo;
  const mio = (llave: string, t: number, dura: number) => {
    previo?.(llave, t, dura);
    if (elementos.has(llave)) pendientes.push({ llave, t, dura });
  };
  let reloj = 0;
  let grabador: MediaRecorder | null = null;
  const trozos: Blob[] = [];

  const cuadro = () => {
    const ahora = c.currentTime;
    // Lo que ya llegó a su momento entra (reemplaza al mismo video si ya estaba).
    for (let i = pendientes.length - 1; i >= 0; i--) {
      const p = pendientes[i];
      if (p.t > ahora) continue;
      pendientes.splice(i, 1);
      const video = elementos.get(p.llave);
      if (!video) continue;
      activos = activos.filter((a) => a.llave !== p.llave);
      activos.push({ llave: p.llave, video, largo: p.dura >= LARGO_S, desde: p.t, hasta: p.t + p.dura });
      try {
        video.currentTime = Math.max(0, ahora - p.t);
      } catch {
        /* aún sin datos */
      }
      void video.play().catch(() => undefined);
    }
    activos = activos.filter((a) => a.hasta > ahora);
    const orden = [...activos].sort((a, b) => Number(b.largo) - Number(a.largo) || a.desde - b.desde);
    g.globalAlpha = 1;
    g.fillStyle = '#000';
    g.fillRect(0, 0, ANCHO_VIDEO, ALTO_VIDEO);
    if (orden.length >= 4) {
      const columnas = Math.ceil(Math.sqrt(orden.length));
      const filas = Math.ceil(orden.length / columnas);
      const hueco = 2;
      const w = (ANCHO_VIDEO - hueco * (columnas - 1)) / columnas;
      const h = (ALTO_VIDEO - hueco * (filas - 1)) / filas;
      orden.forEach((a, i) => cubrir(g, a.video, (i % columnas) * (w + hueco), Math.floor(i / columnas) * (h + hueco), w, h));
    } else {
      orden.forEach((a, i) => {
        g.globalAlpha = i === 0 ? 1 : orden.length === 2 ? 0.6 : 0.5;
        cubrir(g, a.video, 0, 0, ANCHO_VIDEO, ALTO_VIDEO);
      });
      g.globalAlpha = 1;
    }
  };

  const soltar = () => {
    if (reloj) window.clearInterval(reloj);
    reloj = 0;
    if (m.alDisparo === mio) m.alDisparo = previo;
    try {
      if (grabador && grabador.state !== 'inactive') grabador.stop();
    } catch {
      /* ya paró */
    }
    for (const v of elementos.values()) {
      v.pause();
      v.removeAttribute('src');
      v.load();
    }
    escondite.remove();
    try {
      entrada.disconnect();
    } catch {
      /* ya estaba suelto */
    }
  };

  return {
    entrada,
    empezar: () => {
      m.alDisparo = mio;
      const flujo = new MediaStream([...lienzo.captureStream(CUADROS).getVideoTracks(), ...destino.stream.getAudioTracks()]);
      grabador = new MediaRecorder(flujo, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      grabador.ondataavailable = (e) => {
        if (e.data && e.data.size) trozos.push(e.data);
      };
      grabador.start(1000);
      reloj = window.setInterval(cuadro, 1000 / CUADROS);
    },
    terminar: () =>
      new Promise<Blob>((resolver, fallar) => {
        const r = grabador;
        if (reloj) window.clearInterval(reloj);
        reloj = 0;
        if (!r || r.state === 'inactive') {
          fallar(new Error('sin grabación'));
          return;
        }
        r.onstop = () => resolver(new Blob(trozos, { type: mime.split(';')[0] }));
        r.onerror = () => fallar(new Error('el grabador falló'));
        r.stop();
      }),
    soltar,
  };
}
