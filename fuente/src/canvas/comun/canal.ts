// UN SOLO CANAL EN VIVO POR IDEA (§11 de la especificación de programas, D1b; 2026-10-03).
//
// El transporte ya era uno solo —el socket del tablero (tiempoReal.ts)— pero cada programa hablaba
// con él por su módulo: enVivo (campos y trazos), sonidoVivo, modeloVivo, mesaVivo, montajeVivo,
// canalTexto. Esto es la puerta común: `usePrograma().canal` da, para SU idea, lo mismo de siempre
// sin tener que saber el número de idea ni de bolsa, ni a qué módulo ir. Los mensajes no cambian:
// es una capa en el cliente.
//
// Lo que hay:
//   - `emitir(cambios, fin)` / `emitirCambio(cambios)`: campos que cambian mientras se hacen (el
//     último gana); `escuchar(f)`: los de los demás, de esta idea (en cualquier puesta).
//   - `trazo(datos)` / `trazos(f)`: el trazo en curso, el propio y los que otros dibujan en esta
//     idea; `trazosGuardados(f)`: el aviso de que cambiaron los trazos guardados.
//   - `sonido` / `escucharSonido(f)`: el sonido compartido.
//   - `vista` / `escucharModelo(f)`: el giro del 3D.
//   - `mesa(tipo, datos)` / `escucharMesa(f)`: las jugadas.
//   - `montaje(datos)` / `escucharMontaje(f)`: Edit Pro.
//   - `texto(tipo, datos, idioma)` / `escucharTexto(f, idioma)`: el texto con Yjs (lo usa TextoVivo).
//   - `alConectar(f)`: cada vez que el socket (re)conecta, para volver a anunciarse.
//   - `conectado()`: si hay socket.
//   - `abrir(como)`: esta página tiene abierta la idea (la presencia, presencia.ts).
import { EVENTO_CONECTADO, EVENTO_TRAZOS, emitirCambio, emitirTrazo, emitirVivo, enviarCrudo, escucharTrazo, escucharVivo, hayConexion, type Cambios, type TrazoVivo, type Vivo } from './enVivo';
import { emitirSonido, escucharSonido } from '../audio/sonidoVivo';
import { emitirVista, escucharModelo } from '../juegos/modeloVivo';
import type { VistaModelo } from '../juegos/modeloVivo';
import { mandarMesa, verMesa } from '../juegos/mesaVivo';
import { escucharMontaje, mandarMontaje } from '../video/montajeVivo';
import { escucharTexto } from './canalTexto';
import { abrirIdea } from './presencia';

type Primero<F> = F extends (a: infer A, ...r: never[]) => unknown ? A : never;
type Segundo<F> = F extends (a: never, b: infer B, ...r: never[]) => unknown ? B : never;

export type CanalIdea = {
  idea: number;
  bolsa: number;
  conectado: () => boolean;
  emitir: (cambios: Cambios, fin?: boolean) => void;
  emitirCambio: (cambios: Cambios) => void;
  escuchar: (f: (v: Vivo) => void) => () => void;
  trazo: (datos: Omit<TrazoVivo, 'pid' | 'nombre' | 'idea'>) => void;
  trazos: (f: (t: TrazoVivo) => void) => () => void;
  trazosGuardados: (f: () => void) => () => void;
  sonido: (s: Omit<Primero<typeof emitirSonido>, 'idea'>) => void;
  escucharSonido: (f: Segundo<typeof escucharSonido>) => () => void;
  vista: (v: VistaModelo, fin?: boolean) => void;
  escucharModelo: (f: Segundo<typeof escucharModelo>) => () => void;
  mesa: (tipo: string, datos?: Record<string, unknown>) => boolean;
  escucharMesa: (f: Segundo<typeof verMesa>) => () => void;
  montaje: (datos: Record<string, unknown>) => boolean;
  escucharMontaje: (f: Segundo<typeof escucharMontaje>) => () => void;
  texto: (tipo: string, datos: Record<string, unknown>, idioma?: string) => boolean;
  escucharTexto: (f: Segundo<typeof escucharTexto>, idioma?: string) => () => void;
  alConectar: (f: () => void) => () => void;
  /** Esta página abre la idea (mirando o editando); devuelve con qué cerrarla. D2, presencia.ts. */
  abrir: (como: 'mira' | 'edita') => () => void;
};

const canales = new Map<string, CanalIdea>();

/** El canal de una idea puesta en una bolsa (el mismo objeto cada vez: sirve de dependencia). */
export function canalDe(idea: number, bolsa: number): CanalIdea {
  const k = `${bolsa}:${idea}`;
  const ya = canales.get(k);
  if (ya) return ya;
  const c: CanalIdea = {
    idea,
    bolsa,
    conectado: hayConexion,
    emitir: (cambios, fin = false) => emitirVivo(bolsa, idea, cambios, fin),
    emitirCambio: (cambios) => emitirCambio(bolsa, idea, cambios),
    // De esta idea en cualquier puesta: el contenido de un programa es de la idea (la misma hoja
    // puesta en dos pizarritas es una sola). Quien necesite solo esta puesta mira `v.superior`.
    escuchar: (f) => escucharVivo((v) => {
      if (v.idea === idea) f(v);
    }),
    trazo: (datos) => emitirTrazo({ ...datos, idea }),
    trazos: (f) => escucharTrazo((t) => {
      if (Number(t.idea) === idea) f(t);
    }),
    trazosGuardados: (f) => {
      const al = (e: Event) => {
        if (Number((e as CustomEvent<{ idea: number }>).detail?.idea) === idea) f();
      };
      window.addEventListener(EVENTO_TRAZOS, al);
      return () => window.removeEventListener(EVENTO_TRAZOS, al);
    },
    sonido: (s) => emitirSonido({ ...(s as object), idea } as Primero<typeof emitirSonido>),
    escucharSonido: (f) => escucharSonido(idea, f),
    vista: (v, fin = false) => emitirVista(idea, v, fin),
    escucharModelo: (f) => escucharModelo(idea, f),
    mesa: (tipo, datos = {}) => mandarMesa(tipo, idea, datos),
    escucharMesa: (f) => verMesa(idea, f),
    montaje: (datos) => mandarMontaje(idea, datos),
    escucharMontaje: (f) => escucharMontaje(idea, f),
    texto: (tipo, datos, idioma) => enviarCrudo({ tipo: `texto_${tipo}`, idea, idioma, ...datos }),
    escucharTexto: (f, idioma) => escucharTexto(idea, f, idioma),
    alConectar: (f) => {
      window.addEventListener(EVENTO_CONECTADO, f);
      return () => window.removeEventListener(EVENTO_CONECTADO, f);
    },
    abrir: (como) => abrirIdea(idea, como),
  };
  canales.set(k, c);
  return c;
}
