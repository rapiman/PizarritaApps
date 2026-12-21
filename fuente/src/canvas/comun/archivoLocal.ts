// LOS ARCHIVOS DEL EQUIPO (pasó de canvas/archivos/comun.ts al kit el 2026-12-10, docs/anfitrion.md):
// bajar un archivo, elegir uno, limpiar un nombre y leer su extensión. Solo usan la página del
// navegador; viajan con los programas. archivos/comun.ts los reexporta.

export function bajarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function bajarTexto(texto: string, nombre: string, tipo: string): void {
  bajarBlob(new Blob([texto], { type: tipo }), nombre);
}

// El selector de archivos del sistema. Resuelve null si se cierra sin elegir (el
// navegador no avisa: se detecta con el foco de vuelta en la ventana).
export function elegirArchivo(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    let listo = false;
    inp.onchange = () => {
      listo = true;
      resolve(inp.files?.[0] || null);
    };
    const alVolver = () => {
      window.removeEventListener('focus', alVolver);
      window.setTimeout(() => {
        if (!listo) resolve(null);
      }, 800);
    };
    window.addEventListener('focus', alVolver);
    inp.click();
  });
}

export function limpiarNombre(s: string): string {
  return s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function extension(nombre: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(nombre);
  return m ? m[1].toLowerCase() : '';
}

// Sella lo de ahora como versión antes de reemplazarlo. Si no se pudo (sin permiso,
// sin conexión) se corta la importación: sin la versión no se pisa nada.
