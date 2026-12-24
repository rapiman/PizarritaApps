// DE DÓNDE CUELGA LO QUE SALE DEL PROGRAMA (2026-12-24, docs/anfitrion.md): la lista de un menú, una
// ventanita que vuela, la ventana de grabar. En Pizarrita es el cuerpo de la página. En una página
// ajena, quien aloja pone su propio lugar (entrega/fuera.ts): ahí las hojas de los programas llegan y
// los estilos de esa página no.
let dar: (() => HTMLElement) | null = null;

export function ponerRaizFuera(f: (() => HTMLElement) | null): void {
  dar = f;
}
export const raizFuera = (): HTMLElement => (dar ? dar() : document.body);
