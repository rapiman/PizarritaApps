// Una escritura con sesión, como promesa (el nombre de siempre).
//
// Desde el 2026-12-10 no llama al transporte: es `pedirServidor` (canvas/comun/servidor.ts), y el
// servidor lo instala quien aloja los programas (en Pizarrita, main.tsx con api/cuentaPizarrita.ts,
// que agrega la sesión y el idioma y rechaza sin sesión, como antes). Así los programas que lo usan
// pueden viajar fuera de Pizarrita.

export { pedirServidor as pedirApi, huboError } from './servidor';
export type { RespuestaServidor as RespuestaApi } from './servidor';
