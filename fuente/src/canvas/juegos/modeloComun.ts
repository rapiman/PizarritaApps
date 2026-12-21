// LO DEL MODELO 3D QUE SE LEE SIN EL VISOR (2026-10-21, PLAN-CONSOLIDACION §13.1): los tipos,
// la receta del título y `leerModelo`, que usan la ventana de configurar y el video. Viven acá
// para que importarlos NO traiga Modelo3D.tsx (el visor) a la entrada: el visor es un trozo
// aparte (tipos.tsx) y se baja solo cuando hay un modelo en la pizarrita.
import type { VistaModelo } from './modeloVivo';

export type Afuera = 'quieto' | 'gira' | 'balanceo' | 'mouse';
export type Disparo = 'no' | 'carga' | 'bucle' | 'clic' | 'encima';
export type ConfigModelo = {
  afuera: Afuera;
  vista: VistaModelo | null; // la vista con que se abre (y el último giro, con `guardarGiro`)
  guardarGiro: boolean;
  animacion: string; // el nombre de la animación; '' = la primera
  disparo: Disparo;
  alto: number; // alto / ancho del visor
  titulo: Titulo3D | null; // un TÍTULO 3D: las letras se arman acá, no hay archivo
};

// EL TÍTULO 3D (2026-09-30, JP: «objetos 3d por ejemplo títulos»; paramétrico: la idea guarda la
// receta y el visor arma las letras cada vez, así se cambia después). Es un `modelo` sin
// archivo: todo lo demás (girar, flotar, recuadro, vista, tiempo real) es lo del Visor 3D.
export type Material3D = 'mate' | 'brillante' | 'metal' | 'vidrio';
export type Titulo3D = {
  texto: string; // hasta TOPE_TITULO letras, en hasta tres renglones
  fuente: number; // una de las fuentes subidas (`fuentes`)
  color: string; // #rrggbb
  material: Material3D;
  profundidad: number; // del alto de la letra: 0.05 a 1
  bisel: number; // del alto de la letra: 0 a 0.08
};
export const TOPE_TITULO = 40;
export const TITULO_INICIAL: Titulo3D = { texto: 'Título', fuente: 2, color: '#d0d0d0', material: 'brillante', profundidad: 0.3, bisel: 0.02 };

export function leerTitulo(t: unknown): Titulo3D | null {
  if (!t || typeof t !== 'object') return null;
  const o = t as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number, def: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };
  const mat = String(o.material || '');
  return {
    texto: typeof o.texto === 'string' ? o.texto.slice(0, TOPE_TITULO) : TITULO_INICIAL.texto,
    fuente: Number(o.fuente) > 0 ? Number(o.fuente) : TITULO_INICIAL.fuente,
    color: typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : TITULO_INICIAL.color,
    material: mat === 'mate' || mat === 'metal' || mat === 'vidrio' || mat === 'brillante' ? mat : TITULO_INICIAL.material,
    profundidad: num(o.profundidad, 0.05, 1, TITULO_INICIAL.profundidad),
    bisel: num(o.bisel, 0, 0.08, TITULO_INICIAL.bisel),
  };
}

export const EXT_MODELO = ['glb', 'gltf', 'stl', 'obj'];

export function leerModelo(cfg: Record<string, unknown>): ConfigModelo {
  const m = (cfg.modelo && typeof cfg.modelo === 'object' ? cfg.modelo : {}) as Record<string, unknown>;
  const afuera: Afuera = m.afuera === 'quieto' || m.afuera === 'gira' || m.afuera === 'balanceo' ? m.afuera : 'mouse';
  const d = String(m.disparo || '');
  const disparo: Disparo = d === 'carga' || d === 'bucle' || d === 'clic' || d === 'encima' ? d : 'no';
  const v = m.vista && typeof m.vista === 'object' ? (m.vista as Record<string, unknown>) : null;
  const vista =
    v && Number.isFinite(Number(v.az)) && Number.isFinite(Number(v.pol))
      ? { az: Number(v.az), pol: Number(v.pol), zoom: Number(v.zoom) > 0 ? Number(v.zoom) : 1 }
      : null;
  const alto = Number(m.alto);
  return {
    afuera,
    vista,
    guardarGiro: m.guardarGiro === true,
    animacion: typeof m.animacion === 'string' ? m.animacion : '',
    disparo,
    alto: alto >= 0.3 && alto <= 2 ? alto : 0.75,
    titulo: leerTitulo(m.titulo),
  };
}
