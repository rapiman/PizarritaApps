// LOS FILTROS DE SONIDO QUE UN CONTENEDOR PUEDE PONER EN EL NAVEGADOR (2026-12-10,
// docs/anfitrion.md «Qué es del programa y qué del contenedor»). Son los de FFmpeg pasados a
// TypeScript (afftdn.ts, loudnorm.ts; LGPL-2.1 o posterior). Los programas no importan esta carpeta
// (pruebas/fronteras.prueba.ts): los reciben del contenedor (`herramientas.filtros`).
import type { FiltrosSonido } from '../anfitrion/anfitrion';
import { sinRuido } from './afftdn';
import { nivelar } from './loudnorm';

export const FILTROS_NAVEGADOR: FiltrosSonido = { ruido: sinRuido, nivel: nivelar };
