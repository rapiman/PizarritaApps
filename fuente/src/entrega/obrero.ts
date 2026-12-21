// LA ENTRADA DEL HILO QUE ARMA EL AUDIO EN LA PÁGINA SUELTA (2026-11-23; 2026-12-10 pasó de
// canvas/audio a la entrega: es del CONTENEDOR, docs/anfitrion.md «Qué es del programa y qué del
// contenedor»). Se arma aparte (`npm run entrega`: esbuild → src/entrega/obrero.generado.txt) y la
// entrega lo carga como Worker. El armado es del programa (canvas/audio/hiloArmar.ts); lo que pone
// el contenedor son sus herramientas: el codificador de mp3 (lamejs, LGPL) y los filtros de FFmpeg
// pasados a TypeScript (canvas/herramientas, LGPL).
import { Mp3Encoder } from '@breezystack/lamejs';
import { atenderArmado } from '../canvas/audio/hiloArmar';
import type { CodificadorMp3 } from '../canvas/audio/armarAudio';
import { FILTROS_NAVEGADOR } from '../canvas/herramientas/filtros';

atenderArmado(self as unknown as Parameters<typeof atenderArmado>[0], { mp3: Mp3Encoder as unknown as CodificadorMp3, filtros: FILTROS_NAVEGADOR });
