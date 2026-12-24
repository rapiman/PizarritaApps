// LOS TEXTOS DE LA ENTREGA (2026-11-23; JP: «solo español e inglés por mientras, todo lo más fácil
// por mientras»). El español es el texto de por defecto que cada programa ya trae en su código;
// acá va solo el inglés, por clave: las mismas claves y traducciones de Pizarrita (tabla
// `traducciones`) más las de la etiqueta (`pza_…`). Un programa nuevo en la entrega suma sus claves.
import { EN_PROGRAMA } from './textosEditPro';
import { EN_MULTIPISTA } from './textosMultipista';
import { EN_CAJA } from './textosCaja';

export type Idioma = 'es' | 'en';

const EN: Record<string, string> = {
  // Lo del editor multipista y lo de la onda de Edit Pro, tal como está en Pizarrita.
  ...EN_CAJA,
  ...EN_MULTIPISTA,
  ...EN_PROGRAMA,
  // La etiqueta y el anfitrión «archivo».
  pza_abrir: 'Open',
  pza_guardar: 'Save',
  pza_guardar_todo_ayuda: 'With the files inside (.zip)',
  pza_guardar_proyecto: 'Save project only',
  pza_guardar_proyecto_ayuda: 'Project only (.json): it names the files without carrying them',
  pza_faltan: 'Some files of the project are missing:',
  pza_buscar: 'Find the files…',
  pza_cargando: 'Loading…',
  pza_ver_proyecto: 'See the project',
  pza_descartar: 'There are unsaved changes. Discard them and open the other file?',
  pza_sin_plugins: 'Instruments and effects that are plugins make no sound here: this page does not have them.',
  // Edit Pro multipista (lo propio de la entrega; lo del editor viene de Pizarrita: textosMultipista.ts).
  pzm_multipista: 'Pizarrita Edit Pro multitrack',
  pzm_sin_audio: 'Open an audio file or a project to begin.',
  pzm_leyendo: 'Reading the audio…',
  // Director Cut (el mismo editor, con video).
  pzd_directorcut: 'Pizarrita Director Cut',
  pzd_sin_video: 'Open a video file or a project to begin.',
  pzd_leyendo: 'Reading the video…',
  pza_no_leer: 'The file could not be read',
  pza_no_es: 'This is not a file from these programs',
  pza_animacion: 'PizarrAnimator',
  pza_mas_nuevo: 'The file is from a newer version',
  pza_otro: 'The file belongs to another program',
  pza_no_bajo: 'The file could not be downloaded',
  pza_sin_programa: 'there is no program named',
  // Edit Pro (lo propio de la entrega; lo de la onda viene de Pizarrita: textosEditPro.ts).
  pze_editpro: 'Pizarrita Edit Pro',
  pze_sin_audio: 'Open an audio file to begin.',
  pze_no_armo: 'The audio could not be built',
  pze_sin_ruido: 'Built without removing the noise: that filter is not available here.',
  pze_sin_nivel: 'Built without evening out the volume: that filter is not available here.',
  // La caja (su nombre; lo de adentro viene de Pizarrita: textosCaja.ts). Adentro, en inglés, es el mismo.
  navRitmo: 'Drum machine',
  // La calculadora.
  calculadora: 'Calculator',
  calc_angulo: 'Degrees or radians',
  calc_borrar_cinta: 'Clear',
  calc_c: 'Clear all',
  calc_ce: 'Clear entry',
  calc_cientifica: 'Scientific',
  calc_cinta: 'Tape',
  calc_copiar: 'Copy',
  calc_copiar_ayuda: 'Copy the tape (pastes into a spreadsheet as two columns)',
  calc_estandar: 'Standard',
  calc_inv: 'Inverse',
  calc_mc: 'Memory clear',
  calc_mmas: 'Memory add',
  calc_mr: 'Memory recall',
  calc_ms: 'Memory store',
  calc_retro: 'Backspace',
};

/** El idioma de una etiqueta: su atributo `idioma`, si no el de la página (`<html lang>`), si no el
 *  del navegador. Lo que no es español queda en inglés. */
export function idiomaDe(el: HTMLElement): Idioma {
  const pedido = (el.getAttribute('idioma') || document.documentElement.lang || navigator.language || 'es').toLowerCase();
  return pedido.startsWith('es') ? 'es' : 'en';
}

export function textosDe(idioma: Idioma): Record<string, string> {
  return idioma === 'en' ? EN : {};
}
