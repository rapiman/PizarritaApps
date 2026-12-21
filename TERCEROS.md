# Lo de terceros que va adentro

| Qué | Dónde va | Licencia | Texto |
|---|---|---|---|
| React y React DOM 18.3.1, scheduler 0.23.2 (Meta) | los trozos de `dist/m/` | MIT | `licencias/react.txt`, `licencias/react-dom.txt`, `licencias/scheduler.txt` |
| fflate 0.8.3 (Arjun Barrett): leer y escribir los `.zip` | los trozos de `dist/m/` | MIT | `licencias/fflate.txt` |
| lamejs 1.2.7 (@breezystack/lamejs), el codificador de mp3 LAME pasado a JavaScript ([lame.sourceforge.net](https://lame.sourceforge.net)) | en los trozos de `dist/m/`: adentro del hilo que arma el audio (el de Edit Pro) y aparte, para el mp3 del multipista | LGPL-3.0 | `licencias/lamejs.txt`, `licencias/LGPL-3.0.txt` |
| Mediabunny 1.66.6 (Vanilagy), leer y escribir mp4 con WebCodecs ([mediabunny.dev](https://mediabunny.dev)): Director Cut afuera arma el video y lee los cuadros | los trozos de `dist/m/` (se bajan al leer o armar un video) | MPL-2.0 | `licencias/mediabunny.txt` |
| Los filtros `afftdn` y `loudnorm` de FFmpeg ([ffmpeg.org](https://ffmpeg.org)), pasados a TypeScript (`fuente/src/canvas/herramientas/afftdn.ts`, `loudnorm.ts`; cada uno lleva su aviso) | los trozos de `dist/m/` | LGPL-2.1 o posterior | `licencias/LGPL-2.1.txt` |
| interactjs 1.10.28: arrastrar y estirar (la caja, el editor) | los trozos de `dist/m/` | MIT | `licencias/interactjs.txt` |
| gifenc 1.0.3 (Matt DesLauriers): exportar GIF | los trozos de `dist/m/` | MIT | `licencias/gifenc.txt` |
| perfect-freehand 1.2.3 (Steve Ruiz): el trazo de los dibujos | los trozos de `dist/m/` | MIT | `licencias/perfect-freehand.txt` |
| @webaudiomodules/sdk 0.0.12 (WebAudioModules Working Group): cargar los plugins de audio (WAM) | los trozos de `dist/m/` | MIT | `licencias/webaudiomodules-sdk.txt` |
| Bootstrap Icons, recortado | `dist/iconos.css`, `dist/iconos.woff2` | MIT | `licencias/bootstrap-icons.txt` |

**Sobre las LGPL.** Las dos permiten ir dentro de una obra AGPL. Lo que piden: que quien reciba la
obra pueda cambiar esa parte y volver a armar el todo. Por eso va `fuente/` completo, con cómo
armarlo: se puede cambiar lamejs (o los filtros) y volver a generar `dist/` (`dist/pz-app.js` y sus trozos en `dist/m/`). LAME pide
además reconocer su uso y dar el enlace a su sitio, que es lo de la tabla.

**Sobre la MPL.** Es por archivo: los archivos de Mediabunny siguen bajo MPL-2.0 aunque vayan
juntos con el resto. Se cumple con el texto de la licencia y con que su fuente esté disponible sin cambios:
`fuente/package.json` fija la versión exacta y el paquete está publicado en npm.

Esto es lo que se entiende de las licencias, no una opinión legal.
