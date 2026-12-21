// EDIT PRO MULTIPISTA Y DIRECTOR CUT FUERA DE PIZARRITA (2026-12-10, docs/anfitrion.md). El programa
// chico que aloja al editor (EditorVideo) con cualquier anfitrión, como ProgramaEditPro aloja a la onda:
// en modo audio es Edit Pro multipista; con `video`, Director Cut. Todo lo de afuera sale de
// `useAnfitrion()`:
//   · el audio (o el video) con que se empieza es el ORIGINAL del documento; los demás archivos son sus
//     piezas (se agregan con «Subir un archivo…» o soltándolos encima, y quedan en «Agregar»);
//   · el proyecto se guarda en el documento (`config.multipista`, o `config.video`) con los archivos nombrados por su
//     RUTA adentro del documento, que no cambia; el editor los recibe como direcciones del navegador;
//   · la mezcla se arma en el navegador y queda como RESULTADO del documento; bajarla es entregársela
//     a la persona; el video, cuadro por cuadro con WebCodecs (armarMp4.ts);
//   · este contenedor no tiene servidor: no hay subtítulos, ni colaboración en vivo, ni versiones.
//
// No importa nada de Pizarrita (pruebas/fronteras.prueba.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnfitrion } from '../anfitrion/anfitrion';
import { EditorVideo, type ContenedorEditor } from './EditorVideo';
import type { FuenteVideo } from './editorVideoComun';
import { aplicarCambios } from './montajeVivo';
import { leerTempo } from '../audio/compas';
import { sumarFuentes, type FuenteComun } from '../../fuentesComunes';

/** Cuánto dura un audio o un video (por la dirección que el navegador puede abrir), o 0 si no se sabe. */
function duracionDe(url: string, video = false): Promise<number> {
  return new Promise((listo) => {
    const el = video ? document.createElement('video') : new Audio();
    el.preload = 'metadata';
    const fin = (d: number) => {
      el.removeAttribute('src');
      listo(Number.isFinite(d) && d > 0 ? d : 0);
    };
    el.onloadedmetadata = () => fin(el.duration);
    el.onerror = () => fin(0);
    el.src = url;
  });
}

/** Los textos de un valor (para encontrar las rutas que nombra). */
function textosDe(valor: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof valor === 'string') out.add(valor);
  else if (Array.isArray(valor)) for (const x of valor) textosDe(x, out);
  else if (valor && typeof valor === 'object') for (const x of Object.values(valor)) textosDe(x, out);
  return out;
}

/** Cambia, en todo el proyecto, cada texto que esté en `mapa` por su pareja (rutas ↔ direcciones). */
function traducir(valor: unknown, mapa: ReadonlyMap<string, string>): unknown {
  if (valor === null || valor === undefined || mapa.size === 0) return valor;
  return JSON.parse(JSON.stringify(valor), (_k, v: unknown) => (typeof v === 'string' && mapa.has(v) ? mapa.get(v) : v));
}

export function ProgramaMultipista({ video = false }: { video?: boolean }) {
  const anfitrion = useAnfitrion();
  const ahora = useRef(anfitrion);
  ahora.current = anfitrion;
  const t = anfitrion.texto;
  const doc = anfitrion.documento;
  const original = doc.archivo;

  const clave = video ? 'video' : 'multipista';
  // Lo que el editor guardó adentro del documento sin ser una pieza (grabaciones, dibujos): ruta → dirección.
  const adjuntos = useRef(new Map<string, string>());
  // Las rutas adentro del documento y las direcciones que el navegador les dio, en los dos sentidos.
  // Además de las piezas, los archivos que el proyecto nombra adentro (lo grabado, los dibujos).
  const guardadoCrudo = doc.config[clave];
  const { aDireccion, aRuta } = useMemo(() => {
    const ida = new Map<string, string>();
    if (original) ida.set(original.ruta, original.url);
    for (const p of doc.piezas) if (p.ruta && p.archivo) ida.set(p.ruta, p.archivo);
    for (const x of textosDe(guardadoCrudo)) {
      if (ida.has(x) || !/^[^\s]+\.[A-Za-z0-9]{2,5}$/.test(x)) continue;
      const url = ahora.current.archivos.direccion?.(x);
      if (url) ida.set(x, url);
    }
    for (const [r, u] of adjuntos.current) ida.set(r, u);
    return { aDireccion: ida, aRuta: new Map([...ida].map(([r, u]) => [u, r])) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original, doc.piezas, JSON.stringify(guardadoCrudo ?? null)]);
  // Guardar algo adentro del documento sin que sea pieza, y su dirección.
  const adjuntar = async (contenido: Blob, nombre: string): Promise<string> => {
    const a = ahora.current.archivos;
    const ruta = await a.adjuntar?.(contenido, nombre);
    const url = ruta ? a.direccion?.(ruta) || '' : '';
    if (!ruta || !url) return '';
    adjuntos.current.set(ruta, url);
    return url;
  };

  // LAS FUENTES DE LOS TÍTULOS (2026-12-21): el documento trae las que usan (`config.fuentes`, con su
  // ruta adentro); se declaran con la dirección que les da el navegador.
  const fuentesCrudas = JSON.stringify(doc.config.fuentes ?? null);
  useEffect(() => {
    const lista = Array.isArray(doc.config.fuentes) ? (doc.config.fuentes as (FuenteComun & { ruta?: string; rutas?: Record<string, string> })[]) : [];
    const dir = (r?: string) => (r ? ahora.current.archivos.direccion?.(r) || '' : '');
    sumarFuentes(
      lista
        .filter((f) => f && f.ruta && dir(f.ruta))
        .map((f) => ({
          ...f,
          url: dir(f.ruta),
          variantes: { bold: dir(f.rutas?.bold) || undefined, italic: dir(f.rutas?.italic) || undefined, bolditalic: dir(f.rutas?.bolditalic) || undefined },
        })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fuentesCrudas]);

  // Lo que dura el original (sin eso el editor no puede armar su primera pista).
  const [dura, setDura] = useState(original?.duracion || 0);
  useEffect(() => {
    if (!original || original.duracion) return undefined;
    let vale = true;
    void duracionDe(original.url, original.tipo.startsWith('video/')).then((d) => vale && setDura(d));
    return () => {
      vale = false;
    };
  }, [original]);

  const tipos = video ? ['video', 'audio', 'imagen'] : ['audio'];
  const fuentes: FuenteVideo[] = doc.piezas
    .filter((p) => tipos.includes(p.tipo) && p.archivo)
    .map((p) => ({ f: p.archivo as string, nombre: p.nombre, tipo: p.tipo as 'video' | 'audio' | 'imagen', dura: p.tipo === 'imagen' ? 0 : p.duracion || Number(p.puesta.duracion) || 0 }));

  // EL CONTENEDOR DEL EDITOR (contenedorEditor.ts): un contenedor de documento. Guarda el proyecto en el
  // documento y no arma por su cuenta (el editor arma con las herramientas y le entrega el resultado).
  const contenedor: ContenedorEditor = {
    // Lo mismo que hace el servidor de Pizarrita con los cambios: juntarlos con lo guardado.
    guardarCambios: async (cambios, base) => {
      const v = aplicarCambios(base, cambios);
      const aRutas = new Map(aRuta);
      for (const [r, u] of adjuntos.current) aRutas.set(u, r);
      ahora.current.documento.guardarConfig({ [clave]: traducir(v, aRutas) });
      return v;
    },
    // Lo grabado queda adentro del documento (no como pieza): lo nombra el proyecto.
    guardarGrabacion: async (contenido, extension) => {
      const url = await adjuntar(contenido, `grabacion.${extension}`);
      const duracion = url ? await duracionDe(url) : 0;
      if (!url || !(duracion > 0)) throw new Error(t('ps_grabacionerror', 'No se pudo guardar la grabación'));
      return { archivo: url, duracion };
    },
    // Un dibujo o un título como PNG suelto. Las tandas de cuadros son para que arme un servidor: aquí no.
    guardarImagenes: async (datos) => {
      if (!datos.png) throw new Error('');
      const bin = atob(datos.png);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      const url = await adjuntar(new Blob([bytes], { type: 'image/png' }), 'dibujo.png');
      if (!url) throw new Error('');
      return { archivo: url };
    },
    agregarArchivos: async (files) => {
      let n = 0;
      for (const f of files) {
        const url = URL.createObjectURL(f);
        const d = f.type.startsWith('image/') ? 0 : await duracionDe(url, f.type.startsWith('video/'));
        URL.revokeObjectURL(url);
        if ((await ahora.current.archivos.agregar(f, { puesta: { duracion: d } })) !== null) n += 1;
      }
      return n;
    },
    guardarResultado: async (contenido, formato) => (await ahora.current.documento.guardarResultado?.(contenido, { formato })) === true,
    bajar: (contenido, nombre) => ahora.current.archivos.bajar(contenido, nombre),
  };

  // Sin original pero con montaje (un Director Cut armado solo con animaciones o dibujos, 2026-12-21): el
  // editor trabaja sin pista principal, como en Pizarrita.
  const conMontaje = !!(guardadoCrudo && typeof guardadoCrudo === 'object' && Array.isArray((guardadoCrudo as { pistas?: unknown }).pistas));
  if (!original && !conMontaje) return <div className="pze_vacio">{video ? t('pzd_sin_video', 'Abra un video o un proyecto para empezar.') : t('pzm_sin_audio', 'Abra un audio o un proyecto para empezar.')}</div>;
  if (original && !(dura > 0)) return <div className="pze_vacio">{video ? t('pzd_leyendo', 'Leyendo el video…') : t('pzm_leyendo', 'Leyendo el audio…')}</div>;

  const cfg = doc.config;
  return (
    <div className={video ? 'pzm_multipista pzd_directorcut' : 'pzm_multipista'}>
      <EditorVideo
        modoAudio={!video}
        idea={doc.id}
        bolsa={0}
        titulo={doc.nombre || original?.nombre || ''}
        principal={{ f: original?.url || '', dura: original ? dura : 0 }}
        fuentes={fuentes}
        guardado={traducir(cfg[clave], aDireccion)}
        puedeEditar={anfitrion.sesion.permisos.editar}
        tempo={leerTempo(cfg.tempo)}
        alTempo={(tempo) => doc.guardarConfig({ tempo })}
        contenedor={contenedor}
      />
    </div>
  );
}
