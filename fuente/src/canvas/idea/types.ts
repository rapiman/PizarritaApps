// Forma de una idea tal como la devuelve consulta_ideas / consulta_idea.
export interface IdeaData {
  idea: number;
  superior: number;
  lugar: number; // 0 principal, 1 pegada, 2 voladora, 3 fija
  tipo?: string; // 'texto' (por defecto) | 'imagen' | 'audio' | 'video' | 'dibujo' | 'ritmo'; para media, `texto` es la URL
  // En 'ritmo' (caja de ritmos) no hay archivo: las filas son los audios pegados
  // adentro y `config.ritmo` guarda tempo, largo y compás (ver `ritmoAudio.ts`).
  // En 'dibujo' el contenido son los trazos (tabla `trazos`, se piden aparte con
  // consulta_trazos) y `config.dibujo` guarda el tamano de la hoja.
  estado?: string | null; // solo video: 'pendiente' | 'procesando' | 'listo' | 'error'; en 'listo' `texto` es el master.m3u8
  // CUÁNTO DURA EL ARCHIVO, en segundos (columna `ideas.duracion`, medida con
  // ffprobe al subir o al transcodificar). La barra de una composición mide el
  // conjunto, y para sumar varios videos hay que saber cuánto dura cada uno ANTES de
  // reproducirlo: con HLS el elemento no lo dice hasta cargar el manifiesto, así que
  // el dato viaja con la idea. Ausente o 0 = todavía no se sabe, que no es lo mismo
  // que durar cero: la composición lo suma como 0 y se corrige sola cuando ese clip
  // carga o cuando el worker termina de procesarlo.
  duracion?: number | string | null;
  config?: string | null; // jsonb (string JSON) con opciones de composición del padre, p. ej. {"velocidad":500}
  // LA OTRA CONFIG: la de ESTA PUESTA, no la de la idea (`bolsas_ideas.config`).
  // Adentro va lo que depende de dónde está puesta la tarjeta y no de qué es: el
  // ancla (`marcador`, `marcadorDura`), si una fija va adelante o al fondo
  // (`fijaAdelante`), si la heredan las hijas (`fijaHeredada`) y si lleva recuadro
  // (`sinFondo`). Vienen separadas y no mezcladas a propósito: para MIRAR se juntan,
  // pero para GUARDAR hay que saber cuál es cuál, o al cambiar la velocidad de una
  // animación se escribiría también el ancla de la tarjeta.
  configcopia?: string | null;
  texto: string;
  nivel: number;
  x: number;
  y: number;
  // Posición de una idea FIJA, en % de la ventana y apuntando a su CENTRO. Si viene,
  // manda sobre x/y: la idea se clava en la pantalla y deja de acompañar el scroll.
  // NULL en las fijas viejas, que siguen en píxeles hasta que se las vuelva a fijar.
  xp?: number | string | null;
  yp?: number | string | null;
  w: number | string; // ancho en px (voladoras y fijas; en pegadas, valor heredado)
  wp?: number | string; // ancho como % del contenedor (pegadas); si viene, manda sobre w
  r: number;
  orden: number;
  fechahora?: string;
  /** El último cambio de la idea (creación o modificación), 'DD/MM/AAAA HH:MM' (sp_ideas, 2026-10-06). */
  guardada?: string;
  nombre_autor?: string;
  // LOS COLORES DE QUIEN LA ESCRIBIÓ (`usuarios.*`, los trae `sp_ideas` por el mismo
  // join del que sale `nombre_autor`). Van con prefijo `autor_` para no confundirlos con
  // los de la pizarrita, que viajan por otro lado (`consulta_idea` → `datosTablero`).
  // Vacío = esa persona no eligió ese color, y ahí manda el de la pizarrita — campo por
  // campo, no todo o nada. Si se usan o no lo decide la pizarrita (`coloresAutor`).
  autor_color_mensajes?: string | null;
  autor_color_letra?: string | null;
  autor_color_linea?: string | null;
  autor_idea: number;
  // En cuántas bolsas vive esta idea. Con más de una, borrarla acá es sacarla de acá
  // y nada más: sigue viva en la otra. Lo cuenta `sp_ideas`.
  copias?: number | string;
  // RAÍZ MADRE: desde este tablero no se vuelve atrás. Es del TABLERO, no de la
  // puesta ni del jsonb de la idea: vive en `bolsas.raiz_madre`, la tabla donde ya
  // están el nombre, los colores y el acceso. `sp_ideas` la trae como columna, y solo
  // tiene sentido en la fila de la raíz.
  raizmadre?: boolean;
  // CÓMO SE VE esta idea como bolsa (`bolsas.modo`): null = lienzo; 'bitacora',
  // 'visitas', 'indice', 'presentacion'. Del tablero, como `raizmadre`; la trae
  // `sp_ideas` para que una bolsa vista desde afuera se muestre según su modo.
  modo?: string | null;
  // Si es una presentación: su configuración (`bolsas.presentacion`, diapo.ts), para verla desde afuera.
  presentacion?: string | null;
  // Cuántas ideas tiene adentro (lo cuenta `sp_ideas`). El índice lo muestra.
  ideas_total?: number | string;
  // EL ORDEN de las entradas de esta idea como bolsa, ya resuelto por la base
  // (`sp_orden_entradas`): 'propio' | 'nuevas' | 'viejas'. Para dibujarla desde afuera.
  orden_entradas?: string | null;
  // LA PÁGINA que trajo `sp_ideas` (iguales en todas las filas): cuántas entradas hay en
  // el conjunto paginado del tablero, cuál página es y de cuánto (0 = no se paginó).
  total_entradas?: number | string;
  pagina?: number | string;
  paginas?: number | string;
  // CUÁNTAS ENTRADAS tiene ESTA idea como bolsa (pegadas y voladoras; en presentación
  // solo pegadas). Desde afuera una bolsa acotada solo trae lo que asoma, así que el
  // «ver más (N)» se dice con esto y no contando lo que llegó.
  entradas_total?: number | string;
  /** Solo lo pegado adentro (artículos, subsecciones), sin comentarios ni fijas (2026-11-03). */
  pegadas_total?: number | string;
  // LA PORTADA POR DEFECTO (2026-09-28): la primera imagen o el primer video pegado (sp_ideas).
  portada_auto?: string | null;
  // LO NUEVO DESDE LA ÚLTIMA VISITA (2026-09-22, `visitas`): `nuevo` en una tarjeta del
  // primer escalón que se agregó después de que esta persona miró este tablero (lo
  // propio no cuenta); `nuevas`, cuántas entradas nuevas tiene esta idea como bolsa.
  // Sin cuenta, o sin visita anterior, no hay nada nuevo.
  nuevo?: boolean | string;
  nuevas?: number | string;
  // CUÁNTAS VERSIONES selladas tiene esta idea (`ideas_versiones`, 2026-09-22).
  versiones?: number | string;
  // EL CONTENIDO EN VARIOS IDIOMAS (2026-10-01, idiomaContenido.ts). `idioma_original`: en qué
  // idioma está `texto` (null = castellano). `idiomas`: las versiones escritas a mano en otros
  // idiomas, {"EN": "<p>…</p>"} (jsonb como string). Las que siguen las pone `conIdioma`:
  // `__idioma` es el idioma de la versión que se muestra (undefined = el original) y
  // `texto_original` el texto original cuando `texto` es una traducción.
  idioma_original?: string | null;
  idiomas?: string | Record<string, string> | null;
  __idioma?: string;
  texto_original?: string;
  // Los textos de un título 3D, un calendario o una hoja en otros idiomas (segunda tanda,
  // 2026-10-01): {"EN": {"calendario.eventos.x.titulo": "…"}}. `conIdioma` los pone encima de
  // `config` para quien mira (`config_original` guarda la de verdad).
  textos_idiomas?: string | Record<string, Record<string, string>> | null;
  config_original?: string | null;
}

// UNA IDEA NO ALCANZA PARA IDENTIFICAR UNA TARJETA.
//
// La misma idea puede estar en dos bolsas a la vez —el esquema lo permite desde
// siempre: la clave de `bolsas_ideas` es (idea, bolsa)— con distinta posición,
// tamaño y rotación en cada una, compartiendo el contenido. Si las dos bolsas están
// dentro del tablero que se está mirando, la misma idea se dibuja DOS VECES, y ahí
// el número de idea deja de servir para decir "esta tarjeta": ni para la `key` de
// React, ni para saber cuál está seleccionada, ni para saber a cuál mover.
//
// La identidad de una tarjeta es el par (dónde está, qué es).
export function llaveIdea(d: { superior: number | string; idea: number | string }): string {
  return `${Number(d.superior)}:${Number(d.idea)}`;
}

// Los campos que viven en `bolsas_ideas` y no en `ideas`: son de ESTA copia, no de
// la idea. Mover una copia no mueve a la otra; cambiarle el texto, sí. Lo usa
// `actualizarIdea` para saber a cuáles filas del estado le toca cada cambio.
export const CAMPOS_DE_LA_COPIA = [
  'superior',
  'lugar',
  'x',
  'y',
  'w',
  'wp',
  'r',
  'orden',
  'xp',
  'yp',
  'configcopia',
] as const;

// Y las claves que viven adentro de esa config. Es la misma frontera un piso más
// abajo: `guardarConfig` mira esta lista para saber a cuál de las dos tablas le toca
// cada clave que se está cambiando.
export const CLAVES_DE_LA_COPIA = [
  // EL ESTADO DE LA VENTANA (§7, 2026-10-03, JP: se guarda «de todos», menos minimizar):
  // `{ enrollada, agrandada }` de esta tarjeta puesta acá. Lo ve todo el que entra.
  'ventana',
  'marcador',
  // A QUÉ CLIP se refiere el ancla, cuando el padre es una secuencia de videos. El
  // ancla se guarda contra SU clip —el número de idea de ese video— y no contra la
  // línea entera: pegar otro video adelante o cambiar el orden correría todas las
  // anclas ya puestas, que es exactamente lo que no puede pasar. Ausente = el ancla
  // es del archivo del padre, como en una media sola.
  'marcadorClip',
  'marcadorDura',
  'fijaAdelante',
  'fijaHeredada',
  'sinFondo',
  // UNA IMAGEN DEFORMADA (2026-09-23): alto / ancho con que se muestra, puesto con la
  // esquina + Shift. Es de la puesta y es proporción, no píxeles, así acompaña cuando
  // la tarjeta se agranda o va pegada en una bolsa. Ausente = la proporción del archivo.
  'proporcion',
  // EL ALTO DE LAS TECLAS DE UN INSTRUMENTO (2026-09-24), puesto con la esquina: de la
  // puesta, como la proporción de una imagen.
  'altoPiano',
  // LA FILA DE UNA CAJA DE RITMOS: qué pasos pega este sonido (`patron`, una letra
  // por paso), hasta qué paso llega (`largo`) y cómo se llama en la rejilla
  // (`rotulo`). Son de la puesta: el mismo sonido en otra caja lleva otro patrón.
  'patron',
  'largo',
  'rotulo',
  // …y cómo suena en esta caja: volumen, silenciada, solo, disparo (golpe /
  // sostenido), cola en ms, poli (o mono) y grupo de corte.
  'volumen',
  'silenciada',
  'solo',
  'disparo',
  'cola',
  'poli',
  'grupo',
  // …y como PARTE de una canción: cuántas veces seguidas suena.
  'veces',
] as const;

// Junta las dos config de una tarjeta para MIRARLAS. Lo de la puesta pisa a lo de la
// idea, que es lo correcto: si algo quedó viejo en `ideas.config`, manda lo de acá.
export function leerConfig(s?: string | null): Record<string, unknown> {
  try {
    return s ? (JSON.parse(s) as Record<string, unknown>) || {} : {};
  } catch {
    return {};
  }
}

export function configDe(d: { config?: string | null; configcopia?: string | null }): Record<string, unknown> {
  return { ...leerConfig(d.config), ...leerConfig(d.configcopia) };
}
