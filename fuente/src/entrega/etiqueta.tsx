// LA ETIQUETA (2026-11-23, docs/anfitrion.md, paso 3a): un programa de Pizarrita en cualquier
// página, sin Pizarrita. Se arma aparte del bundle de Pizarrita (`npm run entrega` →
// assets/entrega/pz-app.js y .css) y no importa nada del tablero ni de la API.
//
//   <link rel="stylesheet" href="pz-app.css">
//   <pz-app programa="calculadora" editar></pz-app>
//   <script src="pz-app.js"></script>
//
// Atributos: `programa` (cuál), `archivo` (dirección de un .json o un .zip para abrir al empezar), `editar`
// (sin él, solo se mira), `nombre` (el del archivo que se baja), `plugins` (de dónde bajan los WAM),
// `idioma` ('es' o 'en'; sin él, el de la página o el del navegador; lo que no es español va en inglés).
//
// Guardar, por las dos vías decididas: la etiqueta avisa con el suceso `pz-guardar`
// (`detail: { documento, archivo }`; el archivo es un `.json`, o un `.zip` si lleva audios u otros
// archivos adentro: lo dice su `type`); si la página lo cancela (`preventDefault()`), se queda ella
// con el archivo y lo guarda donde quiera; si no, se baja al equipo de quien lo usa.
import { Suspense, lazy, useEffect, useRef, useState, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AnfitrionArchivo, abrirPaquete, bajar, completar, documentoVacio, faltantes, paqueteDesdeOriginal, type ManejoArchivo, type Paquete } from '../canvas/anfitrion/archivo';
import { ponerCargador } from '../canvas/comun/vendor';
import { FILTROS_NAVEGADOR } from '../canvas/herramientas/filtros';
import { ponerHerramientas } from '../canvas/comun/herramientas';
import { CODIFICAR_PEREZOSO, MEDIOS_PEREZOSOS } from './herramientasPerezosas';
import { ponerPagina } from '../canvas/comun/pagina';
import { avisar } from './fuera';
import { idiomaDe, textosDe } from './textos';

// CADA PROGRAMA EN SU TROZO (2026-12-21; JP: «la idea era hacer que todo fuera más liviano»): la
// etiqueta baja solo lo común (React, el anfitrión «archivo», los textos) y el programa que se pide,
// cuando se pide. Los trozos están en `m/`, junto a pz-app.js (ver armar.mjs).
const Calculadora = lazy(() => import('../canvas/programas/Calculadora').then((m) => ({ default: m.Calculadora })));
// La caja y el multipista, con sus ventanas (mixer, piano roll, plugin: ventanas.tsx).
const ProgramaCaja = lazy(() => Promise.all([import('../canvas/caja/ProgramaCaja'), import('./ventanas')]).then(([m]) => ({ default: m.ProgramaCaja })));
// PizarrAnimator de solo mirar: el paquete de la animación, en bucle (dibujo/ProgramaAnimacion.tsx).
const ProgramaAnimacion = lazy(() => import('../canvas/dibujo/ProgramaAnimacion').then((m) => ({ default: m.ProgramaAnimacion })));
const ProgramaMultipista = lazy(() => Promise.all([import('../canvas/video/ProgramaMultipista'), import('./ventanas')]).then(([m]) => ({ default: m.ProgramaMultipista })));
// Edit Pro con el hilo de la entrega (arma el audio sin ocupar la página); el hilo viaja en el mismo trozo.
const EditProConHilo = lazy(() =>
  Promise.all([import('../canvas/audio/ProgramaEditPro'), import('./hilo')]).then(([m, h]) => ({ default: () => <m.ProgramaEditPro hilo={h.hiloDeLaEntrega()} /> })),
);

// El mp3 de la mezcla del multipista: lamejs viaja con la entrega (afuera no hay assets/vendor/).
ponerCargador('lamejs', () => import('@breezystack/lamejs'));

// LAS HERRAMIENTAS DE ESTE CONTENEDOR (docs/anfitrion.md, «Qué es del programa y qué del contenedor»).
// Leer y armar video se baja cuando se usa (herramientasPerezosas.ts).
ponerHerramientas({ filtros: FILTROS_NAVEGADOR, medios: MEDIOS_PEREZOSOS, codificar: CODIFICAR_PEREZOSO });

// Los avisos de los programas, en la página que los aloja.
ponerPagina({ avisarAtencion: avisar });

const ABRE_VIDEO = { acepta: 'video/*,.mp4,.webm,.mov,.m4v', es: (f: File) => f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(f.name) };
// Director Cut: el mismo editor que el multipista, con video (el mp4 se arma cuadro por cuadro con WebCodecs).
const DirectorCut = () => <ProgramaMultipista video />;
const ABRE_AUDIO = { acepta: 'audio/*,.mp3,.wav,.ogg,.m4a,.flac,.webm', es: (f: File) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|webm)$/i.test(f.name) };

// Los programas que trae esta entrega y cómo se llaman (la clave de su nombre y el de por defecto).
// `abre`: los archivos sueltos con que el programa empieza un documento nuevo (Edit Pro, un audio).
// `conArchivos`: lleva archivos adentro aunque no empiece con uno (la caja: sus sonidos).
const PROGRAMAS: Record<string, { nombre: [string, string]; Programa: ComponentType; abre?: { acepta: string; es: (f: File) => boolean }; conArchivos?: boolean }> = {
  calculadora: { nombre: ['calculadora', 'Calculadora'], Programa: Calculadora },
  editpro: { nombre: ['pze_editpro', 'Pizarrita Edit Pro'], Programa: EditProConHilo, abre: ABRE_AUDIO },
  multipista: { nombre: ['pzm_multipista', 'Pizarrita Edit Pro multipista'], Programa: ProgramaMultipista, abre: ABRE_AUDIO },
  directorcut: { nombre: ['pzd_directorcut', 'Pizarrita Director Cut'], Programa: DirectorCut, abre: ABRE_VIDEO },
  caja: { nombre: ['navRitmo', 'Caja de ritmos'], Programa: ProgramaCaja, conArchivos: true },
  animacion: { nombre: ['pza_animacion', 'PizarrAnimator'], Programa: ProgramaAnimacion },
};

// Los programas del kit leen sus textos de la tabla de traducciones de la página (traducir.ts). En
// una página sin Pizarrita esa tabla no existe: si la etiqueta va en inglés, se la deja puesta.
function ponerTraducciones(idioma: string, textos: Record<string, string>): void {
  const w = window as unknown as { idioma?: string; trad_interfaz?: Record<string, Record<string, Record<string, string>>>; App?: unknown };
  if (idioma === 'es' || w.App || w.trad_interfaz) return;
  w.idioma = 'EN';
  w.trad_interfaz = { EN: { interfaz: textos } };
}

type Traducir = (clave: string, porDefecto: string) => string;

// EL REPRODUCTOR (2026-12-21; JP: «el editor con el play de afuera pueden ser js separados»): quien
// solo mira ve lo ya generado (decisión del 2026-11-23), así que sin `editar`, si el documento trae su
// resultado armado (el mp3 o el mp4), se muestra ese archivo y no se baja el programa. «Ver el
// proyecto» baja el programa para mirarlo por dentro.
function Reproductor({ paquete, t, verProyecto }: { paquete: Paquete; t: Traducir; verProyecto: () => void }) {
  const r = paquete.documento.resultado!;
  const [url] = useState(() => URL.createObjectURL(new Blob([paquete.archivos.get(r.ruta)! as BlobPart], { type: r.tipo || '' })));
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const video = (r.tipo || '').startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(r.ruta);
  return (
    <div className="pza_reproductor">
      {video ? <video src={url} controls playsInline /> : <audio src={url} controls />}
      <button type="button" className="pza_boton" onClick={verProyecto}>
        {t('pza_ver_proyecto', 'Ver el proyecto')}
      </button>
    </div>
  );
}
const conResultado = (p: { doc: Paquete['documento']; archivos: ReadonlyMap<string, Uint8Array> }) =>
  !!p.doc.resultado && p.archivos.has(p.doc.resultado.ruta);

const vacio = (programa: string): Paquete => ({ documento: documentoVacio(programa), archivos: new Map() });

const inicialFalta = (p: Paquete) => faltantes(p).length > 0;

function Marco({ el, programa, inicial, editar, textos }: { el: HTMLElement; programa: string; inicial: Paquete; editar: boolean; textos: Record<string, string> }) {
  const p = PROGRAMAS[programa];
  const t: Traducir = (clave, porDefecto) => textos[clave] ?? porDefecto;
  const manejo = useRef<ManejoArchivo>(null);
  // Abrir otro archivo vuelve a montar el programa con ese documento.
  const [abierto, setAbierto] = useState({ doc: inicial.documento, archivos: inicial.archivos, n: 0 });
  const [sucio, setSucio] = useState(false);
  const [aviso, setAviso] = useState('');
  // Sin `editar` y con el resultado adentro: el reproductor, hasta que se pida ver el proyecto.
  const [verProyecto, setVerProyecto] = useState(false);
  const soloReproductor = !editar && !verProyecto && conResultado(abierto);
  const nombreArchivo = (archivo: Blob) => (el.getAttribute('nombre') || abierto.doc.nombre || programa) + (archivo.type === 'application/zip' ? '.zip' : '.json');

  // DOS TIPOS DE ARCHIVO (2026-12-10): con todo (el .zip con los archivos adentro) o solo el
  // proyecto (el .json que los nombra; al abrirlo se buscan en el equipo).
  const guardar = (soloProyecto = false) => {
    const m = manejo.current;
    if (!m) return;
    const documento = m.documento();
    const archivo = m.guardar({ soloProyecto });
    const seguir = el.dispatchEvent(new CustomEvent('pz-guardar', { detail: { documento, archivo }, bubbles: true, cancelable: true }));
    if (seguir) bajar(archivo, nombreArchivo(archivo));
  };
  // Abrir un documento: si es solo el proyecto y le faltan archivos, se piden antes de mostrarlo.
  const [pendiente, setPendiente] = useState<Paquete | null>(inicialFalta(inicial) ? inicial : null);
  const cargar = (paq: Paquete) => {
    if (faltantes(paq).length > 0) {
      setPendiente(paq);
      setAviso('');
      return;
    }
    setPendiente(null);
    setAbierto((a) => ({ doc: paq.documento, archivos: paq.archivos, n: a.n + 1 }));
    setSucio(false);
    setAviso('');
  };
  // Salir de la página con cambios sin guardar: el navegador pregunta.
  useEffect(() => {
    if (!editar || !sucio) return undefined;
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', alSalir);
    return () => window.removeEventListener('beforeunload', alSalir);
  }, [editar, sucio]);
  const buscarFaltantes = () => {
    const paq = pendiente;
    if (!paq) return;
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.multiple = true;
    campo.addEventListener('change', () => {
      void completar(paq, Array.from(campo.files || [])).then(() => cargar(paq));
    });
    campo.click();
  };
  const abrir = () => {
    if (editar && sucio && !window.confirm(t('pza_descartar', 'Hay cambios sin guardar. ¿Descartarlos y abrir otro archivo?'))) return;
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.accept = '.json,.zip,application/json,application/zip' + (p.abre ? ',' + p.abre.acepta : '');
    campo.addEventListener('change', () => {
      const f = campo.files?.[0];
      if (!f) return;
      void f.arrayBuffer().then((datos) => {
        try {
          // Un archivo suelto de los que el programa abre (un audio) empieza un documento nuevo.
          const suelto = !!p.abre && !/\.(json|zip)$/i.test(f.name) && p.abre.es(f);
          const paq = suelto ? paqueteDesdeOriginal(programa, f.name, new Uint8Array(datos), f.type) : abrirPaquete(new Uint8Array(datos), programa, t);
          paq.documento = { ...paq.documento, nombre: paq.documento.nombre || f.name.replace(/\.(json|zip)$/i, '') };
          cargar(paq);
        } catch (e) {
          setAviso((e as Error).message);
        }
      });
    });
    campo.click();
  };

  return (
    <div className="pza_marco">
      <div className="pza_barra">
        <span className="pza_nombre">
          {t(p.nombre[0], p.nombre[1])}
          {abierto.doc.nombre ? ` — ${abierto.doc.nombre}` : ''}
          {sucio ? ' •' : ''}
        </span>
        <button type="button" className="pza_boton" onClick={abrir}>
          {t('pza_abrir', 'Abrir')}
        </button>
        {editar && (
          <button type="button" className="pza_boton" onClick={() => guardar()} title={p.abre || p.conArchivos ? t('pza_guardar_todo_ayuda', 'Con los archivos adentro (.zip)') : undefined}>
            {t('pza_guardar', 'Guardar')}
          </button>
        )}
        {editar && (p.abre || p.conArchivos) && (
          <button type="button" className="pza_boton" onClick={() => guardar(true)} title={t('pza_guardar_proyecto_ayuda', 'Solo el proyecto (.json): nombra los archivos sin llevarlos')}>
            {t('pza_guardar_proyecto', 'Guardar solo el proyecto')}
          </button>
        )}
      </div>
      {pendiente && (
        <div className="pza_aviso" role="alert">
          {t('pza_faltan', 'Faltan archivos del proyecto:')} {faltantes(pendiente).map((x) => x.nombre).join(', ')}.{' '}
          <button type="button" className="pza_boton" onClick={buscarFaltantes}>
            {t('pza_buscar', 'Buscar los archivos…')}
          </button>
        </div>
      )}
      {aviso && (
        <div className="pza_aviso" role="alert">
          {aviso}
        </div>
      )}
      <div className="pza_cuerpo">
        {soloReproductor ? (
          <Reproductor key={abierto.n} paquete={{ documento: abierto.doc, archivos: abierto.archivos as Paquete['archivos'] }} t={t} verProyecto={() => setVerProyecto(true)} />
        ) : (
        <AnfitrionArchivo
          key={abierto.n}
          ref={manejo}
          opciones={{ programa, inicial: abierto.doc, archivos: abierto.archivos, editar, textos, plugins: el.getAttribute('plugins') || '', alCambiar: setSucio, alAvisar: (_n, m) => setAviso(m) }}
        >
          <Suspense fallback={<div className="pza_cargando">{t('pza_cargando', 'Cargando…')}</div>}>
            <p.Programa />
          </Suspense>
        </AnfitrionArchivo>
        )}
      </div>
    </div>
  );
}

let etiquetas = 0;
class PzApp extends HTMLElement {
  private raiz: Root | null = null;
  private pedido = 0;

  connectedCallback(): void {
    // La página la cambió de lugar: sigue con lo que tenía.
    if (this.raiz) return;
    const pedido = (this.pedido += 1);
    const programa = this.getAttribute('programa') || '';
    const idioma = idiomaDe(this);
    const textos = textosDe(idioma);
    ponerTraducciones(idioma, textos);
    const t: Traducir = (clave, porDefecto) => textos[clave] ?? porDefecto;
    if (!PROGRAMAS[programa]) {
      this.textContent = `pz-app: ${t('pza_sin_programa', 'no hay un programa')} «${programa}»`;
      return;
    }
    const editar = this.hasAttribute('editar');
    // De dónde bajan los plugins WAM: lo dice la página (`plugins`); es una herramienta del contenedor.
    const plugins = this.getAttribute('plugins');
    if (plugins) ponerHerramientas({ plugins });
    const montar = (inicial: Paquete) => {
      // La sacaron de la página mientras bajaba el archivo.
      if (pedido !== this.pedido || !this.isConnected) return;
      // Cada etiqueta, su prefijo: varias en la misma página no repiten los `id` de React (2026-12-21).
      this.raiz = createRoot(this, { identifierPrefix: `pza${++etiquetas}-` });
      this.raiz.render(<Marco el={this} programa={programa} inicial={inicial} editar={editar} textos={textos} />);
    };
    const archivo = this.getAttribute('archivo');
    if (!archivo) {
      montar(vacio(programa));
      return;
    }
    fetch(archivo)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(t('pza_no_bajo', 'No se pudo bajar el archivo')))))
      .then((datos) => montar(abrirPaquete(new Uint8Array(datos), programa, t)))
      .catch((e: Error) => {
        this.textContent = `pz-app: ${e.message}`;
      });
  }

  disconnectedCallback(): void {
    // Cambiarla de lugar es sacarla y ponerla en el mismo momento: recién después se sabe si se fue.
    queueMicrotask(() => {
      if (this.isConnected) return;
      this.pedido += 1;
      this.raiz?.unmount();
      this.raiz = null;
    });
  }
}

if (!customElements.get('pz-app')) customElements.define('pz-app', PzApp);
