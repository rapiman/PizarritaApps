// LOS TRAZOS DE UN DIBUJO DEL EDITOR DE VIDEO (2026-09-28): pintarlos enteros, hasta una parte
// («que se vaya dibujando», a velocidad pareja por el largo de los trazos, en el orden en que se
// hicieron) y el MAPA del «cuándo» que usa el render para lo mismo: cada punto del dibujo en gris
// según en qué fracción del recorrido aparece (0 al comienzo … 254 al final; 255 = fondo, nunca).
import type { Dibujo, Trazo } from '../video/montajeVideo';

function preparar(g: CanvasRenderingContext2D) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
}

// Un trazo de un solo punto: un círculo.
function punto(g: CanvasRenderingContext2D, x: number, y: number, ancho: number) {
  g.beginPath();
  g.arc(x, y, ancho / 2, 0, Math.PI * 2);
  g.fill();
}

export function pintarTrazos(g: CanvasRenderingContext2D, trazos: Trazo[], w: number, h: number) {
  pintarHasta(g, trazos, w, h, 1);
}

// El largo de cada tramo (en píxeles de un lienzo de w × h).
function largos(trazos: Trazo[], w: number, h: number): { total: number; por: number[][] } {
  let total = 0;
  const por = trazos.map((t) => {
    const l: number[] = [];
    if (t.p.length <= 2) {
      l.push(1);
      total += 1;
    }
    for (let i = 2; i < t.p.length; i += 2) {
      const d = Math.hypot((t.p[i] - t.p[i - 2]) * w, (t.p[i + 1] - t.p[i - 1]) * h);
      l.push(d);
      total += d;
    }
    return l;
  });
  return { total: Math.max(total, 1e-6), por };
}

// Los trazos hasta la fracción `k` (0..1) del recorrido.
export function pintarHasta(g: CanvasRenderingContext2D, trazos: Trazo[], w: number, h: number, k: number) {
  // Con goma, se pinta aparte y se pega: así la goma borra solo este dibujo (no el papel cebolla
  // ni lo que ya hubiera en el lienzo).
  if (trazos.some((t) => t.b) && typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = g.canvas.width;
    cv.height = g.canvas.height;
    const o = cv.getContext('2d');
    if (o) {
      o.setTransform(g.getTransform());
      pintarHastaDirecto(o, trazos, w, h, k);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(cv, 0, 0);
      g.restore();
      return;
    }
  }
  pintarHastaDirecto(g, trazos, w, h, k);
}

function pintarHastaDirecto(g: CanvasRenderingContext2D, trazos: Trazo[], w: number, h: number, k: number) {
  preparar(g);
  const { total, por } = largos(trazos, w, h);
  let queda = Math.max(0, Math.min(1, k)) * total;
  for (let j = 0; j < trazos.length && queda > 0; j += 1) {
    const t = trazos[j];
    g.globalCompositeOperation = t.b ? 'destination-out' : 'source-over';
    g.strokeStyle = t.b ? '#000' : t.c;
    g.fillStyle = t.b ? '#000' : t.c;
    g.lineWidth = Math.max(1, t.g * h);
    if (t.p.length <= 2) {
      punto(g, t.p[0] * w, t.p[1] * h, g.lineWidth);
      queda -= 1;
      continue;
    }
    g.beginPath();
    g.moveTo(t.p[0] * w, t.p[1] * h);
    for (let i = 2; i < t.p.length; i += 2) {
      const d = por[j][i / 2 - 1];
      if (queda >= d) {
        g.lineTo(t.p[i] * w, t.p[i + 1] * h);
        queda -= d;
      } else {
        const u = d > 0 ? queda / d : 1;
        g.lineTo((t.p[i - 2] + (t.p[i] - t.p[i - 2]) * u) * w, (t.p[i - 1] + (t.p[i + 1] - t.p[i - 1]) * u) * h);
        queda = 0;
        break;
      }
    }
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
}

// El mapa del «cuándo» (fondo blanco = nunca). Se pinta en orden con «darken»: como el gris crece
// con el tiempo, donde dos trazos se pisan queda la hora del primero. La goma vuelve a blanco
// (lo que borra ya no aparece; lo que se pinte después, sí).
export function pintarMapa(g: CanvasRenderingContext2D, trazos: Trazo[], w: number, h: number) {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  preparar(g);
  const { total, por } = largos(trazos, w, h);
  const gris = (f: number) => {
    const v = Math.max(0, Math.min(254, Math.floor((f / total) * 254)));
    return `rgb(${v},${v},${v})`;
  };
  let acum = 0;
  for (let j = 0; j < trazos.length; j += 1) {
    const t = trazos[j];
    const ancho = Math.max(1, t.g * h);
    g.lineWidth = ancho;
    g.globalCompositeOperation = t.b ? 'source-over' : 'darken';
    if (t.p.length <= 2) {
      g.fillStyle = t.b ? '#ffffff' : gris(acum);
      punto(g, t.p[0] * w, t.p[1] * h, ancho);
      acum += por[j][0];
      continue;
    }
    for (let i = 2; i < t.p.length; i += 2) {
      g.strokeStyle = t.b ? '#ffffff' : gris(acum);
      g.beginPath();
      g.moveTo(t.p[i - 2] * w, t.p[i - 1] * h);
      g.lineTo(t.p[i] * w, t.p[i + 1] * h);
      g.stroke();
      acum += por[j][i / 2 - 1];
    }
  }
  g.globalCompositeOperation = 'source-over';
}

// ---- los trazos de un cuadro a cuadro, guardados aparte (2026-09-28, sin tope de cuadros) ----


const leidos = new Map<string, Trazo[][]>();
const pedidos = new Map<string, Promise<Trazo[][] | null>>();
const carpetaDe = (f: string) => f.replace(/\/c_\d+\.png$/, '');

// Lo que ya está en memoria (recién dibujado o leído), o null.
export function cuadrosDe(d: Dibujo | undefined, f: string): Trazo[][] | null {
  if (!d) return null;
  if (d.cuadros && d.cuadros.length) return d.cuadros;
  return leidos.get(carpetaDe(f)) || null;
}

// Guardar en memoria lo recién subido (así no se vuelve a leer).
export function recordarCuadros(f: string, cuadros: Trazo[][]) {
  leidos.set(carpetaDe(f), cuadros);
}

// Leer las tandas de trazos de la carpeta (una vez por carpeta).
export function cargarCuadros(d: Dibujo, f: string): Promise<Trazo[][] | null> {
  const ya = cuadrosDe(d, f);
  if (ya) return Promise.resolve(ya);
  const carpeta = carpetaDe(f);
  let pr = pedidos.get(carpeta);
  if (!pr) {
    const lotes = d.lotes && d.lotes.length ? d.lotes : [0];
    pr = Promise.all(
      lotes.map((l) =>
        fetch(`${carpeta}/t_${String(l).padStart(5, '0')}.txt`).then((r) => (r.ok ? (r.json() as Promise<Trazo[][]>) : Promise.reject(new Error(String(r.status))))),
      ),
    )
      .then((partes) => {
        const todo = partes.flat();
        if (!todo.length) throw new Error('vacío');
        leidos.set(carpeta, todo);
        return todo;
      })
      .catch(() => {
        // Sin los trazos (no se pudieron leer): se puede volver a intentar más tarde.
        pedidos.delete(carpeta);
        return null;
      });
    pedidos.set(carpeta, pr);
  }
  return pr;
}
