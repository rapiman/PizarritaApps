// EL SERVIDOR, COMO LO PONE QUIEN ALOJA AL PROGRAMA (2026-12-10, docs/anfitrion.md).
//
// Los programas viajan fuera de Pizarrita, donde no hay API. Por eso no llaman al transporte
// (`api/transporte.ts`) ellos mismos: piden con estas funciones, y quien los aloja les instala al
// arrancar cómo se hace (`ponerServidor`). En Pizarrita lo instala main.tsx con
// `api/cuentaPizarrita.ts`. Sin servidor instalado, `pedirServidor` y `consultarServidor` se
// rechazan (quien llama decide qué mostrar) y `avisarServidorAlSalir` no hace nada.

/** La respuesta de una operación, en la forma de `json_list.php`. */
export interface RespuestaServidor<F = Record<string, unknown>> {
  error?: number | string;
  mensaje?: string;
  rows?: F[];
  [clave: string]: unknown;
}

type Datos = Record<string, unknown>;

export interface Servidor {
  /** Una escritura con sesión (en Pizarrita agrega la sesión y el idioma, y rechaza sin sesión). */
  pedir(cual: string, datos: Datos): Promise<RespuestaServidor>;
  /** Una consulta, tal cual (lo que haga falta, como la sesión, lo pone quien llama). */
  consultar(cual: string, datos: Datos): Promise<RespuestaServidor>;
  /** Un envío que sobrevive al cierre de la página; sin respuesta. */
  alSalir(cual: string, datos: Datos): void;
}

let servidor: Servidor | null = null;

/** Lo llama quien aloja los programas al arrancar; `null` lo saca. */
export function ponerServidor(s: Servidor | null): void {
  servidor = s;
}

export function hayServidor(): boolean {
  return servidor !== null;
}

/** Una escritura con sesión, como promesa. Rechaza si no hay servidor o si el pedido no llega. */
export function pedirServidor<F = Record<string, unknown>>(cual: string, datos: Datos): Promise<RespuestaServidor<F>> {
  if (!servidor) return Promise.reject(new Error('sin servidor'));
  return servidor.pedir(cual, datos) as Promise<RespuestaServidor<F>>;
}

/** Una consulta, como promesa. Rechaza si no hay servidor o si el pedido no llega. */
export function consultarServidor<F = Record<string, unknown>>(cual: string, datos: Datos): Promise<RespuestaServidor<F>> {
  if (!servidor) return Promise.reject(new Error('sin servidor'));
  return servidor.consultar(cual, datos) as Promise<RespuestaServidor<F>>;
}

/** La consulta con su aviso al llegar, como el `.done` de antes: si no llega, no pasa nada. */
export function consultarServidorY<F = Record<string, unknown>>(cual: string, datos: Datos, alLlegar: (d: RespuestaServidor<F>) => void): void {
  consultarServidor<F>(cual, datos).then(alLlegar, () => undefined);
}

/** Un envío al cerrar la página (escuchas, avance de un video). Sin servidor, nada. */
export function avisarServidorAlSalir(cual: string, datos: Datos): void {
  servidor?.alSalir(cual, datos);
}

// Un error del servidor viene como una fila sola con `error`. Cero filas con error 0 es
// una lista vacia, que es otra cosa y no es un problema.
export function huboError(d: RespuestaServidor<unknown> | undefined | null): boolean {
  return !!d && !!d.error && Number(d.error) !== 0;
}
