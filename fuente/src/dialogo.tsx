import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

// LAS PIEZAS COMUNES DE LAS VENTANAS (2026-09-22). La caja de cada ventana está en
// index.html.twig (`.pz-dialogo` con barra, cuerpo y pie); acá lo que React pone
// adentro con los mismos nombres en todas, para que un tema las vista una sola vez:
//
//   <PieDialogo>  los botones de la ventana, en su pie (el principal, el último).
//   <Campo>       una fila de formulario: icono + palabra + control. La palabra está
//                 siempre en la página; el tema decide si se ve al lado, solo al pasar
//                 por encima (Pizarrita 2000 y 2026) o con la ayuda puesta.
//   <Boton>       un botón de ventana; `principal` es el que responde a la pregunta.
//
// Contrato completo en temas/LEEME.md.

type W = {
  abrirDialogo?: (id: string) => void;
  cerrarDialogo?: (id: string) => void;
};

// FUERA DE PIZARRITA la página no trae las cajas de estas ventanas: quien aloja los programas pone
// cómo se abren y se cierran (entrega/ventanas.tsx, 2026-12-24). `titulo`: el de la barra, si lo hay.
type Dialogos = { abrir: (id: string, titulo?: string) => void; cerrar: (id: string) => void };
let dialogos: Dialogos | null = null;
export function ponerDialogos(d: Dialogos | null): void {
  dialogos = d;
}

export function abrirDialogo(id: string, titulo?: string): void {
  if (dialogos) {
    dialogos.abrir(id, titulo);
    return;
  }
  const w = window as unknown as W;
  if (w.abrirDialogo) {
    w.abrirDialogo(id);
    return;
  }
  const el = document.getElementById(id);
  if (el) {
    el.classList.remove('collapse');
    el.style.display = 'block';
  }
}

export function cerrarDialogo(id: string): void {
  if (dialogos) {
    dialogos.cerrar(id);
    return;
  }
  const w = window as unknown as W;
  if (w.cerrarDialogo) {
    w.cerrarDialogo(id);
    return;
  }
  const el = document.getElementById(id);
  if (el) {
    el.classList.add('collapse');
    el.style.display = 'none';
  }
}

export function PieDialogo({ dialogo, children }: { dialogo: string; children: ReactNode }) {
  const pie = typeof document !== 'undefined' ? document.querySelector(`#${dialogo} > .pz-dialogo-pie`) : null;
  return pie ? createPortal(children, pie) : null;
}

export function Boton({
  principal,
  peligro,
  className,
  children,
  ...resto
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { principal?: boolean; peligro?: boolean }) {
  const clases = ['pz-boton', principal ? 'principal' : '', peligro ? 'peligro' : '', className || ''].filter(Boolean).join(' ');
  return (
    <button type="button" className={clases} {...resto}>
      {children}
    </button>
  );
}

// El icono: un nombre de Bootstrap Icons (`bi`) o una clase de la hoja que ya lo
// dibuja (`clase`, p. ej. los gifs de la cuenta en Pizarrita 2000).
export function Campo({
  campo,
  texto,
  bi,
  clase,
  htmlFor,
  className,
  children,
  ...resto
}: {
  campo: string;
  texto: string;
  bi?: string;
  clase?: string;
  htmlFor?: string;
  className?: string;
  children?: ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children'>) {
  return (
    <div className={`pz-campo${className ? ' ' + className : ''}`} data-campo={campo} {...resto}>
      <label className="pz-campo-etiqueta" htmlFor={htmlFor} title={texto}>
        {bi ? (
          <i className={`pz-campo-icono bi bi-${bi}`} aria-hidden="true"></i>
        ) : clase ? (
          <span className={`pz-campo-icono ${clase}`} aria-hidden="true"></span>
        ) : null}
        <span className="pz-campo-texto">{texto}</span>
      </label>
      {children}
    </div>
  );
}
