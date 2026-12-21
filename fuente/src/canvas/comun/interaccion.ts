// Bloqueo de interacción del tablero.
//
// Mientras hay un gesto en curso (arrastre / resize / rotación / edición de
// texto), el auto-refresh del `Tablero` NO debe recargar los datos: pisaría el
// gesto. Cada interacción llama `inicio()` al empezar y `fin()` al terminar; el
// refresh consulta `hayActiva()` y se salta el ciclo si hay alguna activa.
//
// Es un contador (no un booleano) para soportar gestos solapados sin que uno
// libere el bloqueo del otro.
let activas = 0;

export const interaccion = {
  inicio(): void {
    activas += 1;
  },
  fin(): void {
    activas = Math.max(0, activas - 1);
  },
  hayActiva(): boolean {
    return activas > 0;
  },
};
