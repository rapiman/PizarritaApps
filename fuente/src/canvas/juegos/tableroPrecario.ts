// EL TABLERO DE DAMAS «PRECARIO» (2026-09-25, JP: «la versión damas debería ser más
// precario el tablero, como dibujado a mano», con la foto de un tablero de terciado pintado
// a mano y tapas de bebida). Se pinta en un canvas: el terciado con su veta, los cuadros
// negros y blancos a pulso (bordes chuecos, pintura dispareja, gastada donde más se toca)
// y las líneas a lápiz. Lo usan el tablero 2D (de fondo) y el 3D (de textura).
//
// Con semilla fija: el mismo tablero siempre, en todas las pantallas.

function azar(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pintarTableroPrecario(g: CanvasRenderingContext2D, lado: number, semilla = 1971): void {
  const r = azar(semilla);
  const c = lado / 8;
  // El terciado.
  g.fillStyle = '#c9a06a';
  g.fillRect(0, 0, lado, lado);
  for (let k = 0; k < 140; k++) {
    g.strokeStyle = r() < 0.5 ? 'rgba(120, 80, 40, 0.18)' : 'rgba(240, 210, 160, 0.18)';
    g.lineWidth = 1 + r() * 3;
    g.beginPath();
    let y = r() * lado;
    g.moveTo(0, y);
    for (let x = 0; x <= lado; x += lado / 24) {
      y += (r() - 0.5) * 3;
      g.lineTo(x, y + Math.sin(x / (lado / 6) + k) * 4);
    }
    g.stroke();
  }
  // Las esquinas de la cuadrícula, corridas un poco: a pulso.
  const esq: [number, number][][] = [];
  for (let i = 0; i <= 8; i++) {
    esq[i] = [];
    for (let j = 0; j <= 8; j++) {
      const borde = i === 0 || i === 8 || j === 0 || j === 8;
      const d = borde ? 0.012 : 0.035;
      esq[i][j] = [i * c + (r() - 0.5) * c * d * 2, j * c + (r() - 0.5) * c * d * 2];
    }
  }
  const cuadro = (i: number, j: number, fondo: string, alfa: number, encoge = 0.02) => {
    const p = [esq[i][j], esq[i + 1][j], esq[i + 1][j + 1], esq[i][j + 1]];
    const cx = (i + 0.5) * c;
    const cy = (j + 0.5) * c;
    g.globalAlpha = alfa;
    g.fillStyle = fondo;
    g.beginPath();
    p.forEach(([x, y], k) => {
      const xx = x + (cx - x) * (encoge + r() * 0.03);
      const yy = y + (cy - y) * (encoge + r() * 0.03);
      if (k === 0) g.moveTo(xx, yy);
      else g.lineTo(xx, yy);
    });
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
  };
  // j = 0 arriba (fila 8), i = columna. Oscura donde (columna + fila) es impar con a1 = (0,1).
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const fila = 8 - j;
      const oscura = (i + fila) % 2 === 1;
      if (oscura) {
        cuadro(i, j, '#1d1b19', 0.93);
        // Pintura dispareja: pasadas de brocha un poco más claras.
        for (let k = 0; k < 7; k++) {
          g.strokeStyle = `rgba(90, 85, 78, ${0.1 + r() * 0.15})`;
          g.lineWidth = 2 + r() * 5;
          const y = j * c + r() * c;
          g.beginPath();
          g.moveTo(i * c + c * 0.1, y);
          g.lineTo(i * c + c * (0.5 + r() * 0.4), y + (r() - 0.5) * 6);
          g.stroke();
        }
        // Gastado: se ve el terciado donde más se arrastran las fichas.
        for (let k = 0; k < 5 + r() * 8; k++) {
          g.fillStyle = `rgba(201, 160, 106, ${0.25 + r() * 0.4})`;
          g.beginPath();
          g.ellipse(i * c + r() * c, j * c + r() * c, 1 + r() * c * 0.07, 1 + r() * c * 0.03, r() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        cuadro(i, j, '#ebe4d0', 0.9, 0.04);
        for (let k = 0; k < 4; k++) {
          g.fillStyle = `rgba(160, 130, 90, ${0.06 + r() * 0.1})`;
          g.beginPath();
          g.ellipse(i * c + r() * c, j * c + r() * c, c * (0.05 + r() * 0.15), c * (0.03 + r() * 0.08), r() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  // Las líneas a lápiz de la cuadrícula, que se ven entre cuadro y cuadro.
  g.strokeStyle = 'rgba(40, 35, 30, 0.35)';
  g.lineWidth = Math.max(1, lado / 700);
  for (let i = 0; i <= 8; i++) {
    g.beginPath();
    for (let j = 0; j <= 8; j++) {
      const [x, y] = esq[i][j];
      if (j === 0) g.moveTo(x, y);
      else g.lineTo(x + (r() - 0.5) * 1.5, y);
    }
    g.stroke();
    g.beginPath();
    for (let j = 0; j <= 8; j++) {
      const [x, y] = esq[j][i];
      if (j === 0) g.moveTo(x, y);
      else g.lineTo(x, y + (r() - 0.5) * 1.5);
    }
    g.stroke();
  }
}

let urlCache = '';
// Para el 2D: el tablero como imagen de fondo.
export function urlTableroPrecario(): string {
  if (urlCache) return urlCache;
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 800;
  const g = c.getContext('2d');
  if (!g) return '';
  pintarTableroPrecario(g, 800);
  urlCache = c.toDataURL('image/jpeg', 0.85);
  return urlCache;
}
