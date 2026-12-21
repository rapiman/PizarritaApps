import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { tr } from '../../traducir';
import { FaderPista } from '../audio/FaderPista';
import { Perilla } from '../audio/Perilla';
import { Mezclador } from '../audio/Mezclador';
import { PISTAS_MAX } from '../audio/mezcla';
import { ControlesTempo, TEMPO_INICIO, rotuloCompas, useReglas } from '../audio/compas';
import type { Tempo } from '../audio/compas';
import { pedirPicos } from '../audio/picosOnda';
import type { Picos } from '../audio/picosOnda';
import type { Marca } from '../audio/MediaPlayer';
import { PreviaVideo } from './previaVideo';
import { ponerCssEditorVideo } from './editorVideoCss';
import {
  CON_LADO,
  TRANSICIONES,
  clipEn,
  finClip,
  largoProyecto,
  leerProyecto,
  lineaDesdeOriginal,
  proyectoInicial,
  proyectoAudioInicial,
  tiempoFuente,
  esImagen
} from './montajeVideo';
import type { Clip, Fundido, Lado, Pista, Proyecto, TipoTransicion } from './montajeVideo';
import { curvaDe, pistaConCurvas, textosAuto } from './autoCurvas';
import { useAutoPlugins } from './autoCurvasLista';
import { CarrilAuto, ALTO_CARRIL } from './CarrilAuto';
import { grabadorEditPro } from './grabarAuto';
import type { Carril, Pista as PistaDeProyecto } from './montajeVideo';
import { DialogoCurva, DialogoDibujo, DialogoEncuadre, DialogoEq } from './herramientasVideo';
import { letraDe } from './tituloVideo';
import { BrowserVideo, TIPO_ARRASTRE } from './browserVideo';
import { BotonesVentana, NombreVentana } from '../caja/Instrumento';
import { useFuentesComunes } from '../../fuentesComunes';
import { BarraPintura, LienzoPintura } from './pinturaVideo';
import type { Pintura } from './pinturaVideo';
import { cuadrosDe } from '../dibujo/dibujoTrazos';
import { guardarDisposicion } from '../comun/disposicion';
import { BarraHerramientasVideo } from './barraHerramientasVideo';
import { aplicarCambios, colorDe, inicialesDe } from './montajeVivo';
import { canalDe } from '../comun/canal';
import type { Cambios } from './montajeVivo';
import type { Herramienta, Vistas } from './barraHerramientasVideo';
import {
  esMagnetica
} from './lineaMagnetica';
import { FuenteVideo, ALTO_REGLA, ALTO_SUB, ZOOM_MAX, nombreTransicion, LADOS, Cuadros, pedirCuadros, fmtMilis, Arrastre, ParamAnim, NOMBRE_ANIM, Tamanos, TAMANOS_INICIO, guardarOpcion, leerOpcion, leerTamanos, Divisor, leerVistas, Dialogo } from './editorVideoComun';
import { useEnVivoEditor } from './editorVideoVivo';
import { useGuardarEditor } from './editorVideoGuardar';
import { Rango } from './editorVideoComun';
import { useOperacionesEditor } from './editorVideoOperaciones';
import { useSubtitulosEditor } from './editorVideoSubtitulos';
import { usePintarEditor } from './editorVideoPintar';
import { useTramosEditor } from './editorVideoTramos';
import { useDibujoEditor } from './editorVideoDibujo';
import { useGestosEditor } from './editorVideoGestos';
import { useTecladoEditor } from './editorVideoTeclado';
import { useMenusEditor } from './editorVideoMenus';
import { useMultipistaEditor } from './editorVideoMultipista';
import { useMixerEditor } from './editorVideoMixer';
import { useGrabarPistaEditor } from './editorVideoGrabar';
import { armarMenusAudio } from './editorVideoMenusAudio';
import { armarPanelLado } from './editorVideoPanelLado';
import { useBucleEditor } from './editorVideoBucle';
import { ponerHojasAudio } from '../../hojasAudio';

// Las hojas del audio (pizarramp.css, pizarrion.css) se piden al cargarse este trozo (§13.6).
ponerHojasAudio();

// PIZARRITA EDIT PRO PARA VIDEO (2026-09-28; JP: «todo debería vivir en Pizarrita Edit Pro»,
// «multitrack, o poder mezclar varios videos»). El video marcado «editando» se muestra como este
// programa: el visor arriba (la vista previa simulada, ver `previaVideo.ts`), la línea de tiempo
// abajo con sus pistas (la tira de cuadros de `cuadros.php` y la onda de `picos.php`), y los
// menús de siempre. Lo que se edita es el MONTAJE (`montajeVideo.ts`), guardado en la idea
// (`config.video`); el archivo no se toca. El video nuevo lo arma el servidor (el render), que
// queda como una versión nueva.
//
// GESTOS en la línea:
//   · arrastrar en la regla o en un lugar vacío: elegir un pedazo de tiempo (vale para todas las
//     pistas que no están bloqueadas, como en un editor de sonido);
//   · tocar un clip: elegirlo (sus propiedades salen al lado); arrastrarlo: moverlo, también a
//     otra pista del mismo tipo;
//   · arrastrar el borde de un clip: recortarlo o estirarlo (no más que el archivo).
// TECLADO (con el editor enfocado): espacio suena/para, ⌘Z/⇧⌘Z, ⌘X ⌘C ⌘V, Supr borra corriendo,
// ⌘B divide en el cabezal, I y O ponen el comienzo y el final de lo elegido, ← → mueven un cuadro.
// LAS HERRAMIENTAS (2026-09-28, como Final Cut; ver barraHerramientasVideo.tsx y lineaMagnetica.ts):
// A T P R B H Z, D el lápiz y ⌥T el texto; S skimming, N imán, ⌥[ ⌥] recortar hasta el cabezal.

  // px por segundo

// ---- la tira de cuadros ----

// LO QUE EL EDITOR LE PIDE A QUIEN LO CONTIENE: contenedorEditor.ts.
import type { ContenedorEditor } from './contenedorEditor';
export type { ContenedorEditor } from './contenedorEditor';

export function EditorVideo({
  idea,
  bolsa,
  titulo,
  principal,
  fuentes,
  guardado,
  puedeEditar,
  terminar,
  marcas,
  compacto = false,
  ventana,
  modoAudio = false,
  alVistaOnda,
  mezcla,
  tempo,
  alTempo,
  alMarcar,
  contenedor,
}: {
  idea: number;
  // Dónde vive la idea (para pedir el render; el servidor busca otra si ahí no se puede).
  bolsa: number;
  titulo: string;
  // El video mismo: su archivo (el master del HLS) y cuánto dura.
  principal: { f: string; dura: number };
  // Lo que se puede poner en las pistas: los videos y audios pegados a esta idea.
  fuentes: FuenteVideo[];
  // Lo guardado en `config.video` (sin forma asegurada).
  guardado: unknown;
  puedeEditar: boolean;
  // Terminar de editar (apaga la marca).
  terminar?: () => void;
  // Las anclas de los comentarios (en segundos del original).
  marcas?: Marca[];
  compacto?: boolean;
  // (2026-09-28) Adentro, en los temas de ventanas (`--pz-ventanas-propias`), el editor es la
  // ventana, como PL Studios: su barra con el nombre, minimizar (la hoja) y cerrar (vuelve a la
  // madre).
  ventana?: { nombre: string; alMinimizar?: () => void; alCerrar?: () => void };
  // EL MULTIPISTA DE UN AUDIO (2026-09-30; JP: «que sean parecidos o que tengan el mismo motor»):
  // el mismo editor, solo con pistas de audio (sin visor, títulos ni subtítulos). Guarda en
  // `config.multipista`, la versión nueva es una mezcla (UploadController::mezclaAudio) y se baja
  // como .mp3. `alVistaOnda` vuelve a la vista de onda de Pizarrita Edit Pro; `mezcla` es cómo va
  // la última mezcla pedida (`config.mezcla`).
  modoAudio?: boolean;
  alVistaOnda?: () => void;
  mezcla?: { estado?: string; mensaje?: string };
  // LA REGLA EN COMPASES Y LAS MARCAS (2026-09-30, multipista): el tempo y el compás del audio, y
  // cómo se crea una marca (un mensaje flotante pegado al audio en ese instante).
  tempo?: Tempo;
  alTempo?: (t: Tempo) => void;
  alMarcar?: (t: number, texto: string) => void;
  /** Quien guarda, sube, arma y entrega (contenedorEditor.ts): Pizarrita, o un contenedor de documento. */
  contenedor: ContenedorEditor;
}) {
  // El canal en vivo de esta idea (canal.ts): el montaje compartido de Edit Pro.
  const canal = canalDe(idea, bolsa);
  ponerCssEditorVideo();
  const inicial = useMemo(
    () => leerProyecto(guardado, modoAudio) || (modoAudio ? proyectoAudioInicial(principal.f, principal.dura, titulo) : proyectoInicial(principal.f, principal.dura)),
    // Solo al armar el editor y cuando llega otro guardado desde afuera (otra persona).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(guardado || null), principal.f, principal.dura],
  );
  const [pr, setPr] = useState<Proyecto>(inicial);
  // Lo último que este editor guardó: cuando vuelve (el eco del propio guardado) no se pisa lo que
  // se está haciendo ahora (un arrastre a medias se perdía). Sí se toma lo que llega de otra persona.
  // EDITAR ENTRE VARIOS (2026-09-28, ver montajeVivo.ts): lo que se ve es lo del servidor, más lo
  // que los demás están haciendo ahora (llega por el socket), más lo propio que falta guardar.
  // Mientras hay un gesto propio a medias (el botón apretado), no se recompone: se hace al soltar.
  const servidor = useRef<Proyecto>(inicial);
  const sinMontaje = useRef(!leerProyecto(guardado, modoAudio));
  const pendientes = useRef(new Map<string, { v: unknown; n: number }>());
  const nPendiente = useRef(0);
  const ajenos = useRef(new Map<string, { c: Cambios; hasta: number }>());
  const apretado = useRef(false);
  const recomponerLuego = useRef(false);
  const prRef = useRef<Proyecto>(inicial);
  const prAlApretar = useRef<Proyecto>(inicial);
  const cambiosPendientes = (): Cambios => Object.fromEntries([...pendientes.current].map(([k, x]) => [k, x.v]));
  const componer = (): Proyecto => {
    let x = servidor.current;
    const ahora = Date.now();
    // Primero lo ya hecho de los demás (`:f`), después sus gestos a medias (`:g`), al final lo propio.
    for (const clase of [':f', ':g']) {
      for (const [k, a] of ajenos.current) {
        if (!k.endsWith(clase)) continue;
        if (a.hasta < ahora) ajenos.current.delete(k);
        else x = aplicarCambios(x, a.c);
      }
    }
    return aplicarCambios(x, cambiosPendientes());
  };
  const recomponerRef = useRef(() => {});
  recomponerRef.current = () => {
    if (apretado.current) {
      recomponerLuego.current = true;
      return;
    }
    setPr(componer());
  };
  useEffect(() => {
    servidor.current = inicial;
    sinMontaje.current = !leerProyecto(guardado, modoAudio);
    recomponerRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial]);
  const [cursor, setCursor] = useState(0);
  const [sel, setSel] = useState<Rango | null>(null);
  // ELEGIR POR PISTA (2026-09-30, JP: «poder seleccionar por pista»): las pistas a las que vale lo
  // elegido; null = todas (se eligió en la regla). Arrastrar en una pista elige en esa; con Ctrl (⌘)
  // un clic suma o saca otra pista, sin cambiar el tramo.
  const [selPistas, setSelPistas] = useState<string[] | null>(null);
  const [nombrando, setNombrando] = useState<string | null>(null);
  // LA AUTOMATIZACIÓN QUE SE VE EN CADA PISTA (volumen o paneo; de cada uno, no se guarda).
  const [verAuto, setVerAuto] = useState<Record<string, string>>({});
  // OPCIONES DE LA VISTA DEL MULTIPISTA (de cada uno, en este navegador): los controles como los de la
  // onda (abajo) y el mixer abajo.
  const [casetera, setCasetera] = useState(() => leerOpcion('pz_mp_casetera', idea));
  const [mixerAbajo, setMixerAbajo] = useState(() => leerOpcion('pz_mp_mixer_abajo', idea));
  // El mixer abajo se puede esconder con su botón sin dejar de estar «abajo».
  const [mixerOculto, setMixerOculto] = useState(() => leerOpcion('pz_mp_mixer_oculto', idea));
  const [, setVueltaMixer] = useState(0);
  const [metronomo, setMetronomo] = useState(() => leerOpcion('pz_metronomo'));
  const [cuenta, setCuenta] = useState(() => leerOpcion('pz_cuenta'));
  const cambiarOpcion = (llave: string, v: boolean, poner: (v: boolean) => void) => {
    poner(v);
    guardarOpcion(llave, v, idea);
  };
  const [reglas, setReglas] = useReglas(idea);
  const tempoV = tempo || TEMPO_INICIO;
  const verCompases = modoAudio && reglas.compases;
  const verMinutos = !verCompases || reglas.minutos;
  // Con las dos reglas, una arriba de la otra (compases arriba, minutos abajo): la regla mide el doble.
  const dosReglas = verCompases && verMinutos;
  const altoRegla = dosReglas ? ALTO_REGLA * 2 : ALTO_REGLA;
  const enSel = (p: Pista) => !selPistas || selPistas.includes(p.id);
  const [clipSel, setClipSel] = useState<string | null>(null);
  const [sonando, setSonando] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null); // px/s; null = ver todo
  const [desde, setDesde] = useState(0); // scrollLeft
  const [ancho, setAncho] = useState(600);
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [aviso, setAviso] = useState('');
  const [picos, setPicos] = useState<Map<string, Picos>>(new Map());
  const [cuadros, setCuadros] = useState<Map<string, Cuadros>>(new Map());
  const [, setVersion] = useState(0);
  const [arrastre, setArrastre] = useState<Arrastre>(null);
  const [fantasma, setFantasma] = useState<{ pista: string; en: number; t: number } | null>(null);
  // PINTAR SOBRE EL VIDEO (ver `pinturaVideo.tsx`): mientras no es null, el visor es un lienzo.
  const [pintura, setPintura] = useState<Pintura | null>(null);
  // El Browser (lo pegado y lo de todas las pizarritas), a la izquierda; en el teléfono empieza cerrado.
  // (2026-09-28) Con la barra de herramientas, el Browser es uno más de lo que se ve o no se ve.
  const [vistas, setVistas] = useState<Vistas>(() => leerVistas(idea));
  const cambiarVista = (k: keyof Vistas) =>
    setVistas((v) => {
      const n = { ...v, [k]: !v[k] };
      guardarDisposicion(idea, 'editpro.vistas', n);
      return n;
    });
  const verBrowser = vistas.browser;
  const [tam, setTam] = useState<Tamanos>(() => leerTamanos(idea));
  const tamAlAgarrar = useRef<Tamanos>(tam);
  const guardarTamanos = () =>
    setTam((t) => {
      guardarDisposicion(idea, 'editpro.tamanos', t);
      return t;
    });
  // Un divisor que se arrastra: el tamaño de cuando se agarró más lo que se movió, entre un mínimo y un máximo.
  const moverTam = (f: (t0: Tamanos, d: number) => Partial<Tamanos>) => (d: number) => setTam((t) => ({ ...t, ...f(tamAlAgarrar.current, d) }));
  const altoAlAgarrar = useRef(0);
  const agarrar = () => {
    tamAlAgarrar.current = tam;
    altoAlAgarrar.current = alturaArriba();
  };
  const entre = (v: number, a: number, b: number) => Math.round(Math.max(a, Math.min(b, v)));
  // El alto del visor nunca tapa la línea de tiempo (JP: «bajé tanto el panel que no lo puedo
  // recuperar»): quedan al menos 180 px para las barras y las pistas.
  const tamanosComoAlPrincipio = () => {
    setTam({ ...TAMANOS_INICIO, pistas: {} });
    guardarDisposicion(idea, 'editpro.tamanos', null);
  };
  const alturaArriba = () => ventanaRef.current?.querySelector<HTMLElement>('.ev_arriba')?.offsetHeight || 300;
  // LA HERRAMIENTA (barraHerramientasVideo.tsx) y el skimming (dónde está el mouse en la línea).
  const [herramienta, setHerramienta] = useState<Herramienta>('seleccion');
  const [skim, setSkim] = useState<number | null>(null);
  // La barra de velocidad (⌘R) sobre el clip elegido.
  const [retime, setRetime] = useState(false);
  const [animParam, setAnimParam] = useState<ParamAnim | null>(null);
  // El subtítulo elegido (su id) y el gesto sobre la fila de subtítulos.
  const [subSel, setSubSel] = useState<string | null>(null);
  const gestoSub = useRef<{ id: string; modo: 'mover' | 'a' | 'b'; t0: number; base: Proyecto } | null>(null);
  const lienzoSub = useRef<HTMLCanvasElement>(null);
  // EL TEXTO EN EL VISOR (2026-09-28): el título que se está escribiendo ahí mismo (su id).
  const [textoVivo, setTextoVivo] = useState<string | null>(null);
  // El alto del visor en píxeles (para escribir el título del mismo tamaño que se ve).
  const [altoVisor, setAltoVisor] = useState(0);
  // La franja de la ventana de la hoja (su `::before`, donde el tema pone las herramientas): ahí va
  // el menú del editor. Se mide de lo que el tema dibuja, así sirve en cualquier tema que la tenga.
  // CON LA VENTANA AGRANDADA (2026-09-28; JP: «al subir el panel se ve blanco; debería mostrar más,
  // y si es menos, un scroll»): el editor llena el alto de la ventana; lo que sobra o falta lo toma
  // la línea de tiempo, que se desplaza hacia abajo si las pistas no caben.
  const [altoLleno, setAltoLleno] = useState<number | null>(null);
  const limiteVisor = Math.max(80, (altoLleno ?? (typeof window === 'undefined' ? 900 : window.innerHeight)) - 180);
  const altoArriba = tam.visor ? Math.min(tam.visor, limiteVisor) : null;
  // En la ventana de Edit Pro (el multipista junto a la onda, 2026-09-30): llena lo que mide la ventana.
  useEffect(() => {
    const v = ventanaRef.current;
    const caja = v?.parentElement?.closest('.ps_multipista_en_ventana') as HTMLElement | null;
    if (!v || !caja) return undefined;
    const medir = () => setAltoLleno(caja.clientHeight > 240 ? caja.clientHeight : null);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(caja);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const v = ventanaRef.current;
    const hoja = v?.closest('#hoja') as HTMLElement | null;
    if (!v || !hoja || v.closest('.ps_multipista_en_ventana')) return undefined;
    let cuadro = 0;
    const medir = () => {
      cuadro = 0;
      const pieHoja = parseFloat(getComputedStyle(hoja).paddingBottom) || 0;
      let alto: number;
      if (hoja.classList.contains('agrandada')) {
        const r = hoja.getBoundingClientRect();
        alto = Math.round(r.bottom - pieHoja - v.getBoundingClientRect().top - 2);
      } else {
        // LA LÍNEA SIEMPRE A LA VISTA (2026-09-28, JP): sin agrandar, el editor cabe en lo que se ve
        // de la página desde donde empieza (sin contar lo desplazado), así la línea de tiempo no
        // queda abajo, fuera de la pantalla.
        let sc: HTMLElement | null = hoja.parentElement;
        while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
        const arriba = sc ? sc.getBoundingClientRect().top - sc.scrollTop : -window.scrollY;
        const visible = sc ? sc.clientHeight : window.innerHeight;
        const desde = v.getBoundingClientRect().top - arriba;
        alto = Math.round(visible - desde - pieHoja - 12);
      }
      setAltoLleno((x) => (alto > 240 ? (x !== null && Math.abs(x - alto) < 2 ? x : alto) : null));
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };
    medir();
    const ro = new ResizeObserver(pedir);
    ro.observe(hoja);
    const mo = new MutationObserver(pedir);
    mo.observe(hoja, { attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', pedir);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', pedir);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, []);
  const [banda, setBanda] = useState<(CSSProperties & { hoja: HTMLElement }) | null>(null);
  useEffect(() => {
    const hoja = ventanaRef.current?.closest('#hoja') as HTMLElement | null;
    if (!hoja) return undefined;
    const medir = () => {
      const cs = getComputedStyle(hoja, '::before');
      const h = parseFloat(cs.height);
      if (!cs.content || cs.content === 'none' || !(h >= 12) || cs.display === 'none') {
        setBanda(null);
        return;
      }
      setBanda((b) => {
        const n = { hoja, top: cs.top, left: cs.left, right: cs.right, height: cs.height };
        return b && b.top === n.top && b.left === n.left && b.right === n.right && b.height === n.height ? b : n;
      });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(hoja);
    return () => ro.disconnect();
  }, []);
  const fuentesComunes = useFuentesComunes();
  const pinturaId = pintura?.id || null;

  const dura = Math.max(largoProyecto(pr), 1);
  const ppsTodo = Math.max(0.5, (ancho - 12) / dura);
  const pps = zoom ?? ppsTodo;
  const anchoTodo = Math.max(ancho, Math.ceil(dura * pps) + 40);

  // ---- el motor de la vista previa ----
  const escenaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = escenaRef.current;
    if (!e) return undefined;
    const ro = new ResizeObserver(() => setAltoVisor(e.clientHeight));
    ro.observe(e);
    setAltoVisor(e.clientHeight);
    return () => ro.disconnect();
  }, []);
  const motor = useRef<PreviaVideo | null>(null);
  // Lo que la lista de la automatización tiene que ir a buscar (parámetros de los plugins puestos).
  const autoPlugins = useAutoPlugins(pr, motor);
  textosAuto({ vol: tr('ev_auto_vol', 'Volumen'), pan: tr('ev_auto_pan', 'Paneo'), centro: tr('ritmo_pan_centro', 'centro'), si: tr('ev_auto_si', 'encendido'), no: tr('ev_auto_no', 'apagado'), canal: tr('ev_auto_canal', 'canal'), mixer: tr('ritmo_mixer', 'Mixer') });
  useEffect(() => {
    if (Object.values(verAuto).some((k) => k.startsWith('w|'))) autoPlugins.asegurar();
  }, [verAuto, pr.mixer, autoPlugins.asegurar]);
  useEffect(() => {
    const e = escenaRef.current;
    if (!e) return undefined;
    const m = new PreviaVideo(e);
    motor.current = m;
    const quitar = m.alCambiar((t, s) => {
      setCursor(t);
      setSonando(s);
    });
    return () => {
      quitar();
      m.destruir();
      motor.current = null;
    };
  }, []);
  useEffect(() => {
    // Mientras se repinta un clip, la vista previa lo esconde (se ve el lienzo de la pintura).
    // (Lo mismo con el título que se escribe en el visor: se ve el texto que se escribe.)
    const oculto = pinturaId || textoVivo;
    motor.current?.ponerProyecto(oculto ? { ...pr, pistas: pr.pistas.map((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== oculto) })) } : pr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pr, pinturaId, textoVivo]);

  // ---- las fuentes: onda y cuadros ----
  const archivos = useMemo(() => {
    const s = new Set<string>();
    for (const p of pr.pistas) for (const c of p.clips) s.add(c.f);
    return [...s];
  }, [pr]);
  useEffect(() => {
    let vivo = true;
    for (const f of archivos) {
      if (!f || esImagen(f)) continue;
      if (!picos.has(f))
        void pedirPicos(f).then((p) => {
          if (vivo && p) setPicos((m) => new Map(m).set(f, p));
        });
      const esVideo = pr.pistas.some((p) => p.tipo === 'video' && p.clips.some((c) => c.f === f));
      if (esVideo && !cuadros.has(f))
        void pedirCuadros(f).then((c) => {
          if (vivo && c) setCuadros((m) => new Map(m).set(f, c));
        });
    }
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archivos.join('|')]);

  // ---- guardar (medio segundo después del último cambio): solo los cambios ----
  const { registrar, aplicar, darPaso, deshacer, rehacer, hayAntes, confirmarGesto, hayDespues } = useGuardarEditor({ cambiosPendientes, bolsa, idea, sinMontaje, servidor, pendientes, nPendiente, modoAudio, recomponerRef, setAviso, ajenos, canal, puedeEditar, pr, setPr, setVersion, contenedor });

  const ventanaRef = useRef<HTMLDivElement>(null);
  // ---- en vivo: el gesto propio mientras se hace, lo de los demás y quién está ----
  const { presentes } = useEnVivoEditor({ prRef, pr, ventanaRef, apretado, prAlApretar, canal, recomponerLuego, recomponerRef, idea, puedeEditar, ajenos, cursor, clipSel });

  const anclas = useMemo(
    () =>
      (marcas || [])
        .map((m) => ({ ...m, t: lineaDesdeOriginal(pr, principal.f, m.t) }))
        .filter((m) => m.t >= 0),
    [marcas, pr, principal.f],
  );
  // ---- operaciones ----
  const { conPistas, irA, copiar, borrar, cortar, pegar, dividirAca, soloLoElegido, alReves, ponerVelocidad, elegirTodo, clipElegido, puedeTransicion, cambiarClip, separarSonido, alternarMarca, irAMarca, girar, tlCabezal, cabezalEnClip, puedeMover, cambiarMov, ponerEnCabezal, finArrastreVisor, alBajarVisor, alMoverVisor, alSoltarVisor, camino, cambiarTitulo, agregarEfecto, efectoEnLoElegido, agregarPista, quitarPista, cambiarPista, agregarFuente, agregarJuntas, ponerEncimaConId, clipsDeGrupo, agrupar, desagrupar } = useOperacionesEditor({ sel, enSel, pr, setCursor, motor, setVersion, subSel, quitarSub: (...a: Parameters<typeof quitarSub>) => quitarSub(...a), aplicar, setSel, clipSel, setClipSel, cursor, pps, modoAudio, anclas, puedeEditar, sonando, escenaRef, setPr, confirmarGesto, registrar, setAviso });
  // ---- los subtítulos ----
  const { subs, subElegido, ponerSubtitulo, cambiarSub, quitarSub, bajarSrt, conSubtitulosGrabados, alBajarSub, alMoverSub, alSoltarSub, moverGrupo, subiendo, setSubiendo, subirArchivos, cuadroEnCabezal, guardarCuadro, aspectoCuadro, cuadroDe, guardarDibujo, salida, fpsSalida, cambiarCuadro, formaCuadro } = useSubtitulosEditor({ clipSel, setSubSel, pr, subSel, puedeEditar, aplicar, setClipSel, titulo, tDeX: (...a: Parameters<typeof tDeX>) => tDeX(...a), ventanaRef, pps, irA, gestoSub, setPr, confirmarGesto, clipsDeGrupo, ponerEncimaConId, idea, setAviso, cursor, escenaRef, bolsa, agregarFuente, motor, cuadros, contenedor });
  // Lo que se suelta o se elige entra al documento por el contenedor (en el multipista, solo audio).
  const subirOAgregar = modoAudio ? (files: File[]) => subirArchivos(files.filter((f) => /^audio\//.test(f.type) || /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|webm)$/i.test(f.name))) : subirArchivos;
  // ---- pintar sobre el video ----
  // El cuadro de la pintura en el cabezal (-1: antes del comienzo).
  // Sobre el video manda el cabezal; en el dibujo y la animación, el cuadro elegido en la tira.
  const { kPintura, irCuadroPintura, cambiarModoPintura, cambiarPintura, cambiarFpsPintura, cambiarCuadroPintura, empezarPintura, editarDibujo, guardarPintura, sincronizarPorOnda, elegirArchivos, enviando, conTitulosDibujados, avanceRender, crearVersion, bajando, bajarMp4 } = usePintarEditor({ pintura, cursor, setPintura, motor, irA, setClipSel, aspectoCuadro, setAviso, guardarDibujo, setHerramienta, aplicar, pr, bolsa, idea, agregarFuente, clipElegido, picos, subirArchivos: subirOAgregar, formaCuadro, salida, modoAudio, conSubtitulosGrabados, titulo, fpsSalida, contenedor });
  // ---- los tramos pesados y su preparación en el servidor (tramosPrevia.ts) ----
  const { estadosPrep, setPedidosPrep, tramosLlave, textoTramo, volverAlOriginal, marcoRef, cambiarZoom } = useTramosEditor({ pr, salida, idea, conTitulosDibujados, puedeEditar, motor, aplicar, modoAudio, principal, titulo, setSel, setClipSel, irA, setZoom, ppsTodo, pps, sel, cursor, setAncho, contenedor });

  // ---- el dibujo ----
  const { reglaRef, lienzos, altoDe } = useDibujoEditor({ tam, modoAudio, clipSel, pr, ancho, desde, pps, presentes, altoRegla, tramosLlave, estadosPrep, sel, dosReglas, verCompases, tempoV, verMinutos, anclas, cursor, skim, vistas, cuadros, picos, puedeEditar, fuentes, principal, titulo, retime, animParam, herramienta, fantasma, arrastre, enSel, verAuto, lienzoSub, subSel, selPistas, marcoRef, sonando });

  // ---- gestos ----
  const { tDeX, alBajarRegla, duraDe, esPrincipal, alBajarPista, alMover, alSalirDeLinea, alSoltar } = useGestosEditor({ desde, pps, pr, lienzos, anclas, irA, vistas, verCompases, tempoV, ventanaRef, sel, selPistas, setSelPistas, cursor, setSel, setArrastre, principal, fuentes, setPr, marcoRef, ppsTodo, setZoom, herramienta, puedeEditar, verAuto, altoDe, aplicar, setClipSel, enSel, conPistas, animParam, clipSel, retime, arrastre, sonando, pintura, setSkim, motor, setFantasma, skim, confirmarGesto, fantasma, clipsDeGrupo, moverGrupo, darPaso, setVersion });

  // ---- teclado ----
  // LA VENTANA DEL SISTEMA (2026-09-30; JP: «que se vean como la ventana de cada sistema»): en los
  // temas de ventanas (los que definen `--w-cara`) el editor toma sus colores, su letra y sus biseles
  // (editorVideoCss.ts, `.ev_sistema`); en los web sigue gris oscuro.
  const { deSistema, alTeclear, alSoltarTecla, transicionPorOmision, congelarAca, velocidadDelClip, ponerTextoEnVisor, escribirTitulo, terminarTitulo, cambiarDuracion, elegirHerramienta, puedeEditarElSonido, puedeEditarSonido, editarSonido } = useTecladoEditor({ alMarcar, setDialogo, cursor, pintura, irCuadroPintura, kPintura, cambiarCuadroPintura, herramienta, modoAudio, grabarEnPista: (...a: Parameters<typeof grabarEnPista>) => grabarEnPista(...a), irA, tocarEnBucle: (...a: Parameters<typeof tocarEnBucle>) => tocarEnBucle(...a), cambiarOpcion, metronomo, setMetronomo, sonando, motor, dividirAca, setRetime, desagrupar, agrupar, rehacer, deshacer, cortar, copiar, pegar, elegirTodo, borrar, cambiarVista, alternarMarca, irAMarca, setSel, sel, pr, setClipSel, clipElegido, puedeEditar, aplicar, duraDe, puedeTransicion, setAviso, agregarFuente, setHerramienta, setTextoVivo, textoVivo, esPrincipal, empezarPintura, ventanaRef, fuentes, alVistaOnda, principal, idea });
  // ---- menús ----
  const { menusArriba, puede, menus } = useMenusEditor({ puedeEditar, setDialogo, enviando, pr, bajando, bajarMp4, sel, setPedidosPrep, bajarSrt, subs, aplicar, guardarCuadro, cuadroEnCabezal, volverAlOriginal, terminar, deshacer, hayAntes, rehacer, hayDespues, cortar, copiar, pegar, borrar, clipSel, dividirAca, elegirTodo, agrupar, clipElegido, desagrupar, alternarMarca, soloLoElegido, editarSonido, puedeEditarSonido, alReves, cambiarClip, separarSonido, congelarAca, retime, setRetime, velocidadDelClip, girar, editarDibujo, sincronizarPorOnda, transicionPorOmision, puedeTransicion, agregarEfecto, efectoEnLoElegido, cambiarPista, elegirHerramienta, pintura, empezarPintura, ponerSubtitulo, cursor, elegirArchivos, fuentes, agregarFuente, agregarPista, cambiarZoom, pps, zoom, vistas, cambiarVista, tamanosComoAlPrincipio });
  // ---- EL MULTIPISTA DE UN AUDIO (2026-09-30) ----
  // GRABAR EN UNA PISTA (JP: «grabar directo si se puede sería genial»): suena lo que hay desde el
  // cabezal y el micrófono se graba; al terminar, la grabación sube y queda como un clip donde empezó.
  const { grabandoPista, setGrabandoPista, entradas, cambiarEntrada, aparatos, leerAparatos, grab, ponerEnPista, ponerTomas, latencia, fijarLatencia, medirLatencia } = useMultipistaEditor({ idea, modoAudio, prRef, puedeEditar, agregarJuntas, darPaso, setPr, setVersion, motor, metronomo, tempoV });
  // ---- EL MIXER (2026-09-30, JP: «falta el mixer y los buses que tiene PizarriLoops») ----
  // La misma ventana del mixer de la caja (Mezclador.tsx): cada pista de audio es una «fila» que sale
  // a un canal (`bus`); varias al mismo canal hacen un bus. Lo del mixer viaja con el montaje (`mixer`).
  // GRABAR LAS PERILLAS (grabarAuto.ts): con la pista en toque o retener y la línea sonando.
  const confirmarRef = useRef(confirmarGesto);
  confirmarRef.current = confirmarGesto;
  const grabarAuto = useMemo(
    () =>
      grabadorEditPro({
        pr: () => prRef.current,
        setPr: (n) => {
          prRef.current = n;
          setPr(n);
        },
        confirmar: (a, b) => confirmarRef.current(a, b),
        tiempo: () => (motor.current?.estaSonando ? motor.current.t : -1),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    if (!sonando) grabarAuto.alParar(motor.current?.t ?? 0);
  }, [sonando, grabarAuto]);
  const { cambiarBus, fuenteMixer, mixerVisible, alternarMixer } = useMixerEditor({ grabarPlugin: grabarAuto.plugin, grabarMixer: grabarAuto.mixer, prRef, darPaso, setPr, setVersion, modoAudio, idea, titulo, pr, puede, puedeEditar, motor, mixerAbajo, mixerOculto, cambiarOpcion, setMixerOculto, setVueltaMixer, entradas, leerAparatos, setAviso, sonando });
  const { vueltasRef, tomasRef, tomas, setTomas, grabarEnPista } = useGrabarPistaEditor({ grab, puede, modoAudio, pr, entradas, sel, cursor, latencia, setAviso, leerAparatos, setGrabandoPista, motor, setEnBucle: (...a: Parameters<typeof setEnBucle>) => setEnBucle(...a), setSubiendo, contenedor, ponerTomas, ponerEnPista, agregarFuente, agregarJuntas, cuenta, tempoV });
  const { lugarMenus, soltarDelBrowser, barraMenus, aceptarDialogo } = armarMenusAudio({ principal, titulo, menus, setDialogo, puede, enviando, pr, mezcla, bajando, bajarMp4, volverAlOriginal, alVistaOnda, terminar, grabandoPista, grabarEnPista, elegirArchivos, fuentes, agregarFuente, agregarPista, mixerVisible, alternarMixer, fuenteMixer, latencia, mixerAbajo, cambiarOpcion, setMixerOculto, setMixerAbajo, casetera, setCasetera, menusArriba, marcoRef, agregarJuntas, tDeX, cursor, modoAudio, dialogo, empezarPintura, aplicar, crearVersion, clipElegido, alMarcar, fijarLatencia, ponerVelocidad, cambiarClip });

  // LOS CARRILES DE AUTOMATIZACIÓN (CarrilAuto.tsx): los de cada pista de audio del multipista, y su
  // alto (el de cada uno se guarda con los demás tamaños, como el de las pistas).
  const carrilesDe = (p: PistaDeProyecto): Carril[] => (modoAudio && p.tipo === 'audio' ? (pr.carriles || []).filter((c) => c.p === p.id) : []);
  const llaveCarril = (c: Carril) => `carril|${c.p}|${c.k}`;
  const altoCarril = (c: Carril) => tam.pistas[llaveCarril(c)] || ALTO_CARRIL.normal;
  // Lo que se puede ver en una curva: Volumen, Paneo y los parámetros de los plugins del canal de la
  // pista y del master (autoCurvas.ts). Lo usan el botón A y los carriles.
  const opcionesAuto = (p: PistaDeProyecto) => (
    <>
      <option value="vol">{`${tr('ev_auto_vol', 'Volumen')}${p.auto?.vol?.length ? ' •' : ''}`}</option>
      <option value="pan">{`${tr('ev_auto_pan', 'Paneo')}${p.auto?.pan?.length ? ' •' : ''}`}</option>
      {autoPlugins.grupos(p).map((gr, ig) => (
        <optgroup key={ig} label={gr.titulo}>
          {gr.cargando && <option disabled>{tr('ev_auto_cargando', 'cargando… (volver a abrir)')}</option>}
          {gr.opciones.map((o) => (
            <option key={o.clave} value={o.clave}>{`${o.texto}${o.conPuntos ? ' •' : ''}`}</option>
          ))}
        </optgroup>
      ))}
    </>
  );
  const clavesAuto = (p: PistaDeProyecto): string[] => ['vol', 'pan', ...autoPlugins.grupos(p).flatMap((g) => g.opciones.map((o) => o.clave))];
  const agregarCarril = (p: PistaDeProyecto) => {
    const usadas = new Set([...carrilesDe(p).map((c) => c.k), verAuto[p.id] || '']);
    const k = clavesAuto(p).find((x) => !usadas.has(x));
    if (k) aplicar({ ...pr, carriles: [...(pr.carriles || []), { p: p.id, k }] });
  };
  const cambiarCarril = (c: Carril, k: string) => {
    if ((pr.carriles || []).some((x) => x.p === c.p && x.k === k)) return;
    aplicar({ ...pr, carriles: (pr.carriles || []).map((x) => (x.p === c.p && x.k === c.k ? { ...x, k } : x)) });
  };
  const sacarCarril = (c: Carril) => {
    const quedan = (pr.carriles || []).filter((x) => !(x.p === c.p && x.k === c.k));
    const { carriles: _antes, ...resto } = pr;
    aplicar(quedan.length ? { ...pr, carriles: quedan } : resto);
  };
  const altoTotal = pr.pistas.reduce((s, p) => s + altoDe(p) + carrilesDe(p).reduce((t, c) => t + altoCarril(c), 0), 0);
  const dg = dialogo && dialogo.tipo !== 'curva' && dialogo.tipo !== 'eq' && dialogo.tipo !== 'encuadre' && dialogo.tipo !== 'dibujo' ? dialogo : null;
  const ce = clipElegido;
  // EL FONDO DEL ENCUADRE: el cuadro del clip en el cabezal, que lo saca el contenedor (cuadroDe).
  const [fondoEncuadre, setFondoEncuadre] = useState<string | null>(null);
  const pedidoEncuadre = dialogo?.tipo === 'encuadre' && ce && !esImagen(ce.clip.f) ? { f: ce.clip.f, t: tiempoFuente(ce.clip, cursor >= ce.clip.en && cursor < finClip(ce.clip) ? cursor : ce.clip.en) } : null;
  const llaveEncuadre = pedidoEncuadre ? `${pedidoEncuadre.f}@${pedidoEncuadre.t.toFixed(3)}` : '';
  useEffect(() => {
    if (!pedidoEncuadre) return undefined;
    let vivo = true;
    let url = '';
    void cuadroDe(pedidoEncuadre).then((b) => {
      if (!vivo || !b) return;
      url = URL.createObjectURL(b);
      setFondoEncuadre(url);
    });
    return () => {
      vivo = false;
      setFondoEncuadre(null);
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llaveEncuadre]);
  const { panelLado } = armarPanelLado({ modoAudio, tam, subElegido, puede, cambiarSub, quitarSub, ce, cambiarDuracion, escribirTitulo, editarDibujo, cambiarTitulo, fuentesComunes, cambiarClip, tlCabezal, cabezalEnClip, puedeMover, ponerEnCabezal, cambiarMov, irA, cambiarPista, setDialogo, sel, pr, cambiarCuadro, salida, fpsSalida });

  // EL BUCLE (como el de la onda): lo elegido, o todo si no hay nada elegido.
  const { setEnBucle, tocarEnBucle, caseteraOnda } = useBucleEditor({ pr, sonando, sel, cursor, motor, tomasRef, vueltasRef, casetera, irA, grabandoPista, puede, grabarEnPista, presentes, zoom, cambiarZoom, pps });
  // LAS BARRAS DE ARRIBA (el transporte y las herramientas). En el multipista van de lado a lado,
  // arriba del Browser y del panel (JP, 2026-09-30: «el panel lateral puede estar abajo de la barra»).
  const barrasArriba = (
    <>
        {/* LOS CONTROLES, ARRIBA O ABAJO, SON LOS MISMOS (JP, 2026-09-30): los de la onda. */}
        {modoAudio && !casetera && caseteraOnda}
        {!modoAudio && <div className="ev_transporte">
          <button type="button" className="ev_btn" title={tr('ev_alcomienzo', 'Al comienzo')} onClick={() => irA(0)}>
            ⏮
          </button>
          <button type="button" className="ev_btn" title={sonando ? tr('pausa', 'Pausa') : tr('reproducir', 'Reproducir')} onClick={() => (sonando ? motor.current?.parar() : motor.current?.sonar())}>
            {sonando ? '⏸' : '▶'}
          </button>
          <button
            type="button"
            className="ev_btn"
            title={tr('detener', 'Detener')}
            onClick={() => {
              motor.current?.parar();
              irA(sel ? sel.a : 0);
            }}
          >
            ⏹
          </button>
          <button type="button" className="ev_btn" title={tr('ev_alfinal', 'Al final')} onClick={() => irA(largoProyecto(pr))}>
            ⏭
          </button>
          <span className="ev_reloj">{fmtMilis(cursor)}</span>
          <span className="ev_cuadros">
            <span>
              {tr('ps_elegido', 'Elegido')} <b>{sel ? fmtMilis(sel.a) : '—'}</b> → <b>{sel ? fmtMilis(sel.b) : '—'}</b> ({sel ? fmtMilis(sel.b - sel.a) : '—'})
            </span>
            <span>
              {tr('ev_total', 'Total')} <b>{fmtMilis(largoProyecto(pr))}</b>
            </span>
          </span>
          {presentes.size > 0 && (
            <span className="ev_presentes">
              {[...presentes.values()].map((x) => (
                <span key={x.pid} className="ev_presente" style={{ background: colorDe(x.pid) }} title={x.nombre || tr('ev_anonimo', 'Alguien sin cuenta')}>
                  {inicialesDe(x.nombre)}
                </span>
              ))}
            </span>
          )}
          <span className="ev_espacio" />
          <button type="button" className="ev_btn" title={tr('alejar', 'Alejar')} disabled={zoom === null} onClick={() => cambiarZoom(0.5)}>
            −
          </button>
          <button type="button" className="ev_btn" title={tr('acercar', 'Acercar')} disabled={pps >= ZOOM_MAX} onClick={() => cambiarZoom(2)}>
            +
          </button>
          <button type="button" className="ev_btn" title={tr('verTodo', 'Ver todo')} disabled={zoom === null} onClick={() => cambiarZoom(null)}>
            ⤢
          </button>
        </div>}
        <BarraHerramientasVideo
          izquierda={
            modoAudio && alVistaOnda ? (
              <>
                <button type="button" className="ev_btn ev_herr pz_vista_edit ev_btn_vista_onda" title={tr('ev_vista_onda', 'Vista de onda')} onClick={alVistaOnda}>
                  <i className="bi bi-soundwave" aria-hidden="true"></i>
                  <span className="ev_btn_texto">{tr('ev_vista_onda', 'Vista de onda')}</span>
                </button>
                <span className="ev_herr_raya" />
              </>
            ) : undefined
          }
          herramienta={herramienta}
          elegir={elegirHerramienta}
          vistas={vistas}
          cambiarVista={cambiarVista}
          magnetica={esMagnetica(pr)}
          cambiarMagnetica={() => aplicar({ ...pr, libre: pr.libre ? undefined : 1 })}
          puede={puede}
          sin={modoAudio ? ['lapiz', 'texto', 'visor', 'miniaturas', 'magnetica'] : undefined}
          vistasExtra={
            modoAudio ? (
              <button
                type="button"
                className={`ev_btn ev_herr ev_btn_mixer${fuenteMixer && mixerVisible() ? ' puesto' : ''}`}
                title={mixerAbajo ? tr('ev_mixer_panel', 'Mixer (abajo): mostrar o esconder') : tr('ev_mixer_volador', 'Mixer (volando): abrir o cerrar')}
                aria-pressed={!!fuenteMixer && mixerVisible()}
                disabled={!fuenteMixer}
                onClick={alternarMixer}
              >
                <i className="bi bi-sliders" aria-hidden="true"></i>
              </button>
            ) : undefined
          }
          extra={
            modoAudio ? (
              <ControlesTempo
              tempo={tempoV}
              alTempo={alTempo}
              reglas={reglas}
              alReglas={setReglas}
              clase="ev_btn ev_herr"
              metronomo={metronomo}
              alMetronomo={(v) => cambiarOpcion('pz_metronomo', v, setMetronomo)}
              cuenta={cuenta}
              alCuenta={(v) => cambiarOpcion('pz_cuenta', v, setCuenta)}
            />
            ) : <select
              className="ev_anim_elegir"
              value={animParam || ''}
              title={tr('ev_anim_ayuda', 'Animar en la línea: el valor elegido del clip elegido se ve como una línea con puntos (arrastrar; ⌥clic pone o saca un punto)')}
              onChange={(e) => setAnimParam((e.target.value || null) as ParamAnim | null)}
            >
              <option value="">{tr('ev_anim_nada', 'Animar: —')}</option>
              {(Object.keys(NOMBRE_ANIM) as ParamAnim[]).map((k) => (
                <option key={k} value={k}>
                  {tr(NOMBRE_ANIM[k][0], NOMBRE_ANIM[k][1])}
                </option>
              ))}
            </select>
          }
          acciones={[
            ...(modoAudio
              ? [
                  // Grabar va con los controles del play (la casetera), no acá (JP, 2026-09-30).
                  {
                  id: 'tomas',
                  icono: 'bi-collection',
                  titulo: tr('ev_tomas', 'Tomas: con algo elegido, grabar dando vueltas sobre eso (cada vuelta, una toma)'),
                  hacer: () => cambiarOpcion('pz_tomas', !tomas, setTomas),
                  activo: tomas,
                },
                  ...(alMarcar ? [{ id: 'marca', icono: 'bi-bookmark-plus', titulo: `${tr('ev_marcar', 'Poner una marca en el cabezal')} (F8)`, hacer: () => setDialogo({ tipo: 'marca', t: cursor, texto: '' }) }] : []),
                ]
              : []),
            { id: 'marca_ant', icono: 'bi-chevron-bar-left', titulo: tr('ev_marca_ant', 'Ir al marcador anterior ([)'), hacer: () => irAMarca(-1), deshabilitado: !(pr.marcas || []).some((m) => m < cursor - 0.01) },
            {
              id: 'marca',
              icono: (pr.marcas || []).some((m) => Math.abs(m - cursor) < 6 / pps) ? 'bi-bookmark-x' : 'bi-bookmark-plus',
              titulo: tr('ev_marca', 'Poner o quitar un marcador') + ' (M)',
              hacer: alternarMarca,
              deshabilitado: !puede,
            },
            { id: 'marca_sig', icono: 'bi-chevron-bar-right', titulo: tr('ev_marca_sig', 'Ir al marcador siguiente (])'), hacer: () => irAMarca(1), deshabilitado: !(pr.marcas || []).some((m) => m > cursor + 0.01) },
            {
              id: 'bajar',
              icono: bajando ? 'bi-hourglass-split' : 'bi-download',
              titulo: modoAudio
                ? bajando
                  ? tr('ev_bajando_menu_mp3', 'Armando el .mp3…')
                  : tr('ev_bajarmp3', 'Bajar la mezcla como .mp3')
                : bajando
                  ? tr('ev_bajando_menu', 'Armando el .mp4…')
                  : tr('ev_bajarmp4', 'Bajar como .mp4 (lo que se ve)'),
              hacer: bajarMp4,
              deshabilitado: bajando || largoProyecto(pr) <= 0,
            },
          ]}
        />
    </>
  );
  return (
    <div
      ref={ventanaRef}
      className={`ev_ventana${compacto ? ' ev_compacta' : ''}${altoLleno ? ' ev_llena' : ''}${deSistema ? ' ev_sistema' : ' ev_web'}${lugarMenus ? ' ev_menus_arriba' : ''}`}
      style={altoLleno ? { height: altoLleno } : undefined}
      tabIndex={0}
      onKeyDown={alTeclear}
      onKeyUp={alSoltarTecla}
      onPointerDown={(e) => e.stopPropagation()}
      onDragOver={(e) => {
        const tipos = Array.from(e.dataTransfer.types);
        if (!tipos.includes('Files') && !tipos.includes(TIPO_ARRASTRE)) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={(e) => {
        if (soltarDelBrowser(e)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        e.stopPropagation();
        subirOAgregar(Array.from(e.dataTransfer.files));
      }}
    >
      {/* LOS MENÚS (2026-09-28; JP: «debería ocupar la skin normal»): el editor vive en la ventana
          normal de la hoja (se mueve y se agranda como cualquiera) y su menú va en la franja de
          arriba de esa ventana, donde el tema pone las herramientas (`#hoja::before`); con menús
          arriba (PizarritOS 8), en la barra del sistema. Sin franja, arriba del editor. `ventana`
          (barra propia, como PL Studios) queda para quien la pida. */}
      {banda && !ventana && !lugarMenus && createPortal(<div className="ev_menu_hoja" style={banda}>{barraMenus}</div>, banda.hoja)}
      {(ventana || (!lugarMenus && !banda)) && (
        <div className={`${modoAudio && !ventana ? 'ev_menu_onda' : 'caja_ritmos cr_adentro'} ev_programa${ventana ? ' ev_con_ventana' : ''}`}>
          {ventana && (
            <div className="cr_titulo_programa">
              <i className="pz-i ev_titulo_icono" data-icono={modoAudio ? 'tipo-audio' : 'tipo-video'} aria-hidden="true"></i>
              <NombreVentana nombre={`${ventana.nombre} – ${modoAudio ? 'Pizarrita Edit Pro' : 'Pizarrita Director Cut'}${puede ? '' : ` [${tr('solo_lectura', 'Solo lectura')}]`}`} />
              <BotonesVentana alMinimizar={ventana.alMinimizar} alCerrar={ventana.alCerrar} minDeHoja />
            </div>
          )}
          {!lugarMenus && barraMenus}
        </div>
      )}
      {lugarMenus && createPortal(barraMenus, lugarMenus)}
      {modoAudio && barrasArriba}
      <div className="ev_cuerpo">
      {/* EN EL MULTIPISTA (2026-09-30, JP: «proyecto puede vivir debajo de browser»): a la izquierda, el
          Browser arriba y el panel del proyecto o del clip debajo; la línea de tiempo usa todo el alto. */}
      {modoAudio && (verBrowser || (!compacto && vistas.lado)) ? (
        <div className="ev_izquierda" style={{ width: tam.browser }}>
          {verBrowser && <BrowserVideo fuentes={fuentes} puede={puede} alAgregar={(fus) => agregarJuntas(fus)} soloAudio />}
          {!compacto && vistas.lado && panelLado}
        </div>
      ) : (
        verBrowser && <BrowserVideo fuentes={fuentes} puede={puede} ancho={tam.browser} alAgregar={(fus) => agregarJuntas(fus)} />
      )}
      {(verBrowser || (modoAudio && !compacto && vistas.lado)) && (
        <Divisor alAgarrar={agarrar}
          vertical
          alMover={moverTam((t0, d) => ({ browser: entre(t0.browser + d, 120, 480) }))}
          alSoltar={guardarTamanos}
        />
      )}
      <div className="ev_principal">
      <div
        className="ev_arriba"
        style={modoAudio || (!vistas.visor && (compacto || !vistas.lado)) ? { display: 'none' } : altoArriba ? { height: altoArriba } : undefined}
      >
        <div
          className="ev_visor"
          style={{
            aspectRatio: String(formaCuadro),
            ...(altoArriba ? { height: '100%', width: 'auto', maxWidth: '100%', flex: '0 1 auto' } : { maxWidth: `calc(62vh * ${formaCuadro.toFixed(4)})` }),
            ...(puedeMover && !sonando && !pintura && herramienta !== 'texto' ? { cursor: 'move' } : {}),
            ...(herramienta === 'texto' && puede ? { cursor: 'text' } : {}),
            ...(!vistas.visor || modoAudio ? { display: 'none' } : {}),
          }}
          onPointerDown={(e) => {
            if (herramienta === 'texto' && puede && !pintura) {
              // Sin esto, el foco se va a la ventana del editor y el texto recién puesto se cierra.
              e.preventDefault();
              e.stopPropagation();
              ponerTextoEnVisor();
              return;
            }
            alBajarVisor(e);
          }}
          onPointerMove={alMoverVisor}
          onPointerUp={alSoltarVisor}
          onPointerCancel={alSoltarVisor}
          onDoubleClick={() => {
            if (!pintura && herramienta !== 'lapiz') escribirTitulo();
          }}
          onClick={() => {
            if (herramienta === 'texto' || pintura || textoVivo) return;
            if (performance.now() - finArrastreVisor.current < 400) return;
            if (sonando) motor.current?.parar();
            else motor.current?.sonar();
          }}
        >
          <div className="ev_escena" ref={escenaRef} />
          {(() => {
            const t = skim ?? cursor;
            const x = subs.find((q) => t >= q.en && t < q.fin && q.s.trim());
            return x ? <div className="ev_subtitulo"><span>{x.s.trim()}</span></div> : null;
          })()}
          {pintura && (
            <LienzoPintura
              cuadro={kPintura >= 0 ? pintura.cuadros[kPintura] || [] : []}
              anterior={pintura.cebolla && pintura.modo !== 'dibujo' && kPintura > 0 ? pintura.cuadros[kPintura - 1] || null : null}
              color={pintura.color}
              grosor={pintura.grosor}
              goma={pintura.goma}
              activo={kPintura >= 0 && !pintura.guardando && !sonando && !pintura.viendo}
              alTrazo={(t) => cambiarCuadroPintura((c) => [...c, t])}
            />
          )}
          {(() => {
            const c = textoVivo ? pr.pistas.flatMap((p) => p.clips).find((q) => q.id === textoVivo) : null;
            const t = c?.texto;
            if (!c || !t) return null;
            const px = Math.max(8, (t.tam || 0.08) * (altoVisor || 300));
            const lugar: CSSProperties = t.donde === 'arriba' ? { top: '5%' } : t.donde === 'centro' ? { top: '50%', transform: 'translateY(-50%)' } : { bottom: '6%' };
            return (
              <textarea
                className={`ev_texto_vivo${t.fondo ? ' con_fondo' : ''}`}
                ref={(el) => {
                  if (el && !el.dataset.listo) {
                    el.dataset.listo = '1';
                    el.focus();
                    el.select();
                  }
                }}
                value={t.s}
                rows={Math.max(1, t.s.split('\n').length)}
                spellCheck={false}
                style={{
                  ...lugar,
                  font: letraDe(t, px),
                  lineHeight: 1.15,
                  color: t.color || '#ffffff',
                  textAlign: t.alinear === 'izquierda' ? 'left' : t.alinear === 'derecha' ? 'right' : 'center',
                  textDecoration: t.subrayado ? 'underline' : 'none',
                  WebkitTextStroke: t.contorno ? `${Math.max(1, px * 0.06).toFixed(1)}px ${t.contorno}` : undefined,
                }}
                onChange={(e) => cambiarTitulo({ s: e.target.value })}
                onBlur={terminarTitulo}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Escape') e.currentTarget.blur();
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              />
            );
          })()}
          {camino && !sonando && !pintura && (
            <svg className="ev_camino" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polyline points={camino.linea} />
              {camino.puntos.map((q, j) => (
                <circle key={j} cx={q.x} cy={q.y} r={1} className={Math.abs(q.t - (cursor - (ce?.clip.en || 0))) < 0.02 ? 'aqui' : ''} />
              ))}
            </svg>
          )}
          {largoProyecto(pr) <= 0 && <div className="ev_vacio">{tr('ev_vacio', 'No hay nada en la línea de tiempo')}</div>}
        </div>
        {!compacto && vistas.lado && !modoAudio && (
          <Divisor alAgarrar={agarrar} vertical alMover={moverTam((t0, d) => ({ lado: entre(t0.lado - d, 150, 520) }))} alSoltar={guardarTamanos} />
        )}
        {!compacto && vistas.lado && !modoAudio && panelLado}
      </div>
      {!modoAudio && (vistas.visor || (!compacto && vistas.lado)) && (
        <div>
          <Divisor alAgarrar={agarrar}
            vertical={false}
            alMover={(d) => {
              const base = Math.min(tamAlAgarrar.current.visor ?? altoAlAgarrar.current, limiteVisor);
              setTam((t) => ({ ...t, visor: entre(base + d, 80, limiteVisor) }));
            }}
            alSoltar={guardarTamanos}
          />
        </div>
      )}
      {pintura && (
        <BarraPintura
          pintura={pintura}
          k={kPintura}
          cambiar={cambiarPintura}
          cambiarFps={cambiarFpsPintura}
          cambiarModo={cambiarModoPintura}
          ir={irCuadroPintura}
          cuadroNuevo={() =>
            setPintura((x) => (x ? { ...x, cuadros: [...x.cuadros.slice(0, kPintura + 1), [], ...x.cuadros.slice(kPintura + 1)], k: kPintura + 1 } : x))
          }
          quitarCuadro={() =>
            setPintura((x) => (x && x.cuadros.length > 1 ? { ...x, cuadros: x.cuadros.filter((_c, i) => i !== kPintura), k: Math.max(0, kPintura - 1) } : x))
          }
          deshacer={() => cambiarCuadroPintura((c) => c.slice(0, -1))}
          borrarCuadro={() => cambiarCuadroPintura(() => [])}
          copiarAnterior={() => {
            const ant = pintura.cuadros[kPintura - 1] || [];
            cambiarCuadroPintura((c) => [...c, ...ant.map((t) => ({ ...t, p: t.p.slice() }))]);
          }}
          guardar={guardarPintura}
          cancelar={() => {
            setPintura(null);
            setHerramienta('seleccion');
          }}
        />
      )}
      {!modoAudio && barrasArriba}
      <div className="ev_linea" style={{ gridTemplateColumns: `${modoAudio ? Math.max(150, tam.cabeceras) : tam.cabeceras}px 1fr` }}>
        <div className="ev_cabeceras">
          <Divisor alAgarrar={agarrar} vertical clase="ev_divisor_cab" alMover={moverTam((t0, d) => ({ cabeceras: entre(t0.cabeceras + d, 60, 260) }))} alSoltar={guardarTamanos} />
          <div className="ev_cab_regla" style={{ height: altoRegla }} />
          {pr.pistas.map((p, i) => {
            const n = pr.pistas.slice(0, i + 1).filter((q) => q.tipo === p.tipo).length;
            return (
              <Fragment key={p.id}>
              <div className={`ev_cab${modoAudio && p.tipo === 'audio' ? ' ev_cab_audio' : ''}${modoAudio && entradas[p.id]?.arm ? ' ev_cab_armada' : ''}`} style={{ height: altoDe(p) }}>
                <Divisor alAgarrar={agarrar}
                  vertical={false}
                  clase="ev_divisor_pista"
                  alMover={moverTam((t0, d) => ({ pistas: { ...t0.pistas, [p.id]: entre((t0.pistas[p.id] || altoDe(p)) + d, 24, 220) } }))}
                  alSoltar={guardarTamanos}
                />
                {modoAudio && p.tipo === 'audio' ? (
                  <>
                    {/* LA CABECERA COMO LA DE PRO TOOLS (2026-09-30, JP): el nombre; R I S M; con R, la
                        entrada; en otra fila el paneo y el canal del mixer; a la derecha el medidor. */}
                    <div className="ev_cab_col">
                      <div className="ev_cab_f1">
                        {/* NOMBRE Y COLOR DE LA PISTA (2026-09-30, JP): doble clic en el nombre para cambiarlo;
                            el cuadrito de color pinta sus clips. */}
                        <input
                          type="color"
                          className="ev_cab_color"
                          value={p.color || '#3f9a6a'}
                          disabled={!puede}
                          title={tr('ev_color_pista', 'Color de la pista')}
                          onChange={(e) => cambiarPista(p.id, { color: e.target.value })}
                        />
                        {nombrando === p.id ? (
                          <input
                            className="ev_cab_nombre_campo"
                            autoFocus
                            defaultValue={p.nombre || ''}
                            placeholder={`${tr('ev_audio', 'Audio')} ${n}`}
                            maxLength={24}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              if (e.key === 'Escape') setNombrando(null);
                            }}
                            onBlur={(e) => {
                              const v = e.target.value.trim();
                              if (nombrando === p.id && v !== (p.nombre || '')) cambiarPista(p.id, { nombre: v || undefined });
                              setNombrando(null);
                            }}
                          />
                        ) : (
                          <span
                            className="ev_cab_nombre"
                            title={`${tr('ev_nombre_pista', 'Doble clic: cambiar el nombre')}${p.eq ? ' · EQ' : ''}${p.baja ? ' · ' + tr('ev_baja_c', 'Bajar con la voz') : ''}`}
                            onDoubleClick={() => puede && setNombrando(p.id)}
                          >
                            {`${p.nombre || `${tr('ev_audio', 'Audio')} ${n}`}${p.eq ? ' ·EQ' : ''}${p.baja ? ' ↓' : ''}`}
                          </span>
                        )}
                        <button type="button" className={`ev_btn ev_btn_mini${p.bloq ? ' activo' : ''}`} title={tr('ev_bloquear', 'Bloquear (no se edita)')} disabled={!puede} onClick={() => cambiarPista(p.id, { bloq: p.bloq ? undefined : 1 })}>
                          {p.bloq ? '🔒' : '🔓'}
                        </button>
                        {p.clips.length === 0 && (
                          <button type="button" className="ev_btn ev_btn_mini" title={tr('ev_quitarpista', 'Quitar la pista')} disabled={!puede} onClick={() => quitarPista(p.id)}>
                            ×
                          </button>
                        )}
                      </div>
                      <div className="ev_cab_rism">
                        <button
                          type="button"
                          className={`ev_btn ev_btn_armar${entradas[p.id]?.arm ? ' activo' : ''}`}
                          title={tr('ev_armar', 'Grabar en esta pista (R)')}
                          disabled={!puede || !!p.bloq || grabandoPista}
                          onClick={() => cambiarEntrada(p.id, { arm: entradas[p.id]?.arm ? undefined : 1 })}
                        >
                          R
                        </button>
                        <button
                          type="button"
                          className={`ev_btn ev_btn_entrada${entradas[p.id]?.mon ? ' activo' : ''}`}
                          title={tr('ev_monitor', 'Escuchar la entrada (I) — con audífonos, para que no se acople')}
                          onClick={() => cambiarEntrada(p.id, { mon: entradas[p.id]?.mon ? undefined : 1 })}
                        >
                          I
                        </button>
                        <button type="button" className={`ev_btn ev_btn_solo${p.solo ? ' activo' : ''}`} title={tr('ev_solo', 'Solo esta')} onClick={() => cambiarPista(p.id, { solo: p.solo ? undefined : 1 })}>
                          S
                        </button>
                        <button type="button" className={`ev_btn ev_btn_mudo${p.mute ? ' activo' : ''}`} title={tr('ev_mute_audio', 'Silenciar')} onClick={() => cambiarPista(p.id, { mute: p.mute ? undefined : 1 })}>
                          M
                        </button>
                      </div>
                      {entradas[p.id]?.arm && (
                        <select
                          className="ev_entrada"
                          title={tr('ev_entrada_t', 'De dónde se graba en esta pista')}
                          value={`${entradas[p.id]?.d || ''}|${entradas[p.id]?.c || 'e'}`}
                          onFocus={leerAparatos}
                          onChange={(e) => {
                            const [d, c] = e.target.value.split('|');
                            cambiarEntrada(p.id, { d: d || undefined, c: c === 'I' || c === 'D' ? c : undefined });
                          }}
                        >
                          {[{ id: '', nombre: tr('ev_entrada_siempre', 'Entrada de siempre') }, ...aparatos].flatMap((a) => [
                            <option key={`${a.id}|e`} value={`${a.id}|e`}>{a.nombre}</option>,
                            <option key={`${a.id}|I`} value={`${a.id}|I`}>{`${a.nombre} · ${tr('ev_canal_izq', 'izq.')}`}</option>,
                            <option key={`${a.id}|D`} value={`${a.id}|D`}>{`${a.nombre} · ${tr('ev_canal_der', 'der.')}`}</option>,
                          ])}
                        </select>
                      )}
                      <div className="ev_cab_mezcla">
                        <Perilla
                          valor={Math.round((p.pan ?? 0) * 100)}
                          min={-100}
                          max={100}
                          defecto={0}
                          clase="ev_cab_pan"
                          titulo={tr('ev_paneo', 'Paneo')}
                          texto={(v) => (v === 0 ? tr('ritmo_pan_centro', 'centro') : `${v < 0 ? 'I' : 'D'} ${Math.abs(v)}`)}
                          disabled={!puede}
                          alCambiar={(v) => cambiarPista(p.id, { pan: v === 0 ? undefined : v / 100 })}
                          gesto={grabarAuto.gesto(p, 'pan')}
                        />
                        {/* LA AUTOMATIZACIÓN (2026-11-23): el botón es la cara y la lista del navegador, invisible
                            encima, es la que se abre: Volumen, Paneo y los parámetros de los plugins del
                            canal de la pista y del master (autoCurvas.ts). */}
                        {(() => {
                          const cv = curvaDe(pr, p, verAuto[p.id]);
                          const clave = cv ? verAuto[p.id] : '';
                          return (
                            <span className="ev_auto_caja" style={{ position: 'relative', display: 'inline-flex' }} onPointerEnter={autoPlugins.asegurar}>
                              <button type="button" tabIndex={-1} className={`ev_btn ev_btn_auto${cv ? ' activo' : ''}`}>
                                {clave === 'pan' ? 'P' : clave === 'vol' ? 'V' : cv ? '∿' : 'A'}
                                {pistaConCurvas(pr, p) ? '•' : ''}
                              </button>
                              <select
                                className="ev_auto_lista"
                                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
                                title={
                                  (cv ? `${cv.nombre} · ` : '') +
                                  tr('ev_auto_lista', 'Automatización: elegir qué línea se ve (el volumen, el paneo o un parámetro de un plugin). Clic en la línea pone un punto; ⌥clic en un punto lo saca')
                                }
                                value={clave}
                                onFocus={autoPlugins.asegurar}
                                onChange={(e) => {
                                  const elegida = e.target.value;
                                  setVerAuto((v) => {
                                    const n = { ...v };
                                    if (elegida) n[p.id] = elegida;
                                    else delete n[p.id];
                                    return n;
                                  });
                                }}
                              >
                                <option value="">{tr('ev_auto_nada', 'No ver ninguna')}</option>
                                {opcionesAuto(p)}
                              </select>
                            </span>
                          );
                        })()}
                        {/* EL MODO DE AUTOMATIZACIÓN (grabarAuto.ts): leer → toque → retener. */}
                        <button
                          type="button"
                          className={`ev_btn ev_btn_modo_auto${p.modoAuto ? ' activo' : ''}`}
                          disabled={!puede}
                          style={{ fontSize: 10, minWidth: 26 }}
                          title={
                            (p.modoAuto === 't'
                              ? tr('ev_modo_toque', 'Toque: con la línea sonando, mover una perilla graba su curva; al soltarla vuelve a lo que había')
                              : p.modoAuto === 'l'
                                ? tr('ev_modo_retener', 'Retener: con la línea sonando, mover una perilla graba su curva; al soltarla, lo último sigue hasta que se para')
                                : tr('ev_modo_leer', 'Leer: la curva manda; mover una perilla no graba nada')) +
                            ' · ' +
                            tr('ev_modo_clic', 'clic: cambiar de modo')
                          }
                          onClick={() => cambiarPista(p.id, { modoAuto: !p.modoAuto ? 't' : p.modoAuto === 't' ? 'l' : undefined })}
                        >
                          {p.modoAuto === 't' ? tr('ev_modo_toque_c', 'Toq') : p.modoAuto === 'l' ? tr('ev_modo_retener_c', 'Ret') : tr('ev_modo_leer_c', 'Lee')}
                        </button>
                        {puede && (
                          <button type="button" className="ev_btn ev_btn_carril" title={tr('ev_carril_mas', 'Agregar un carril de automatización debajo de la pista (para ver otra curva a la vez)')} onPointerEnter={autoPlugins.asegurar} onClick={() => agregarCarril(p)}>
                            +
                          </button>
                        )}
                        <select
                          className="ev_bus"
                          title={tr('ev_bus', 'Canal del mixer al que sale (varias pistas al mismo canal = un bus)')}
                          value={p.bus || 0}
                          disabled={!puede}
                          onChange={(e) => cambiarBus(p.id, Number(e.target.value) || undefined)}
                        >
                          <option value={0}>{tr('ev_bus_directo', '→ M')}</option>
                          {Array.from({ length: Math.min(PISTAS_MAX, 16) }, (_, k) => (
                            <option key={k + 1} value={k + 1}>{`→ ${k + 1}`}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <FaderPista
                      valor={Math.min(125, Math.round((p.vol ?? 1) * 100))}
                      disabled={!puede}
                      titulo={tr('ev_volumen', 'Volumen')}
                      alCambiar={(v) => cambiarPista(p.id, { vol: v === 100 ? undefined : v / 100 })}
                      gesto={grabarAuto.gesto(p, 'vol')}
                    />
                    {/* El medidor, de pie: izquierda y derecha; arriba la luz roja, que queda prendida si
                        llegó a saturar hasta que se le hace clic (como en Pro Tools). */}
                    <span className="ev_medidor ev_medidor_v" data-pista={p.id} title={tr('ev_medidor', 'Lo que suena (izquierda y derecha)')}>
                      <span
                        className="ev_medidor_pico"
                        title={tr('ev_medidor_pico', 'Llegó al rojo (clic: apagar)')}
                        onClick={(e) => e.currentTarget.classList.remove('ev_rojo')}
                      />
                      <span className="ev_medidor_barras">
                        <span className="ev_medidor_lado" />
                        <span className="ev_medidor_lado" />
                      </span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="ev_cab_nombre" title={`${p.eq ? 'EQ ' : ''}${p.baja ? tr('ev_baja_c', 'Bajar con la voz') : ''}`}>
                      {`${p.tipo === 'video' ? tr('ev_video', 'Video') : tr('ev_audio', 'Audio')} ${n}${p.eq ? ' ·EQ' : ''}${p.baja ? ' ↓' : ''}`}
                    </span>
                    <button type="button" className={`ev_btn${p.mute ? ' activo' : ''}`} title={tr('ev_mute', 'Silenciar / ocultar')} onClick={() => cambiarPista(p.id, { mute: p.mute ? undefined : 1 })}>
                      M
                    </button>
                    <button type="button" className={`ev_btn${p.solo ? ' activo' : ''}`} title={tr('ev_solo', 'Solo esta')} onClick={() => cambiarPista(p.id, { solo: p.solo ? undefined : 1 })}>
                      S
                    </button>
                    <button type="button" className={`ev_btn${p.bloq ? ' activo' : ''}`} title={tr('ev_bloquear', 'Bloquear (no se edita)')} disabled={!puede} onClick={() => cambiarPista(p.id, { bloq: p.bloq ? undefined : 1 })}>
                      {p.bloq ? '🔒' : '🔓'}
                    </button>
                    {p.clips.length === 0 && (
                      <button type="button" className="ev_btn" title={tr('ev_quitarpista', 'Quitar la pista')} disabled={!puede} onClick={() => quitarPista(p.id)}>
                        ×
                      </button>
                    )}
                  </>
                )}
              </div>
              {carrilesDe(p).map((c) => (
                <div className="ev_cab ev_cab_carril" key={llaveCarril(c)} style={{ height: altoCarril(c), display: 'flex', alignItems: 'center', gap: 4, padding: '0 4px 0 14px', boxSizing: 'border-box', position: 'relative' }}>
                  <Divisor alAgarrar={agarrar}
                    vertical={false}
                    clase="ev_divisor_pista"
                    alMover={moverTam((t0, d) => ({ pistas: { ...t0.pistas, [llaveCarril(c)]: entre((t0.pistas[llaveCarril(c)] || ALTO_CARRIL.normal) + d, ALTO_CARRIL.min, ALTO_CARRIL.max) } }))}
                    alSoltar={guardarTamanos}
                  />
                  <select
                    className="ev_auto_carril"
                    value={c.k}
                    disabled={!puede}
                    title={tr('ev_carril_cual', 'Qué curva muestra este carril. Clic pone un punto; ⌥clic en un punto lo saca')}
                    onFocus={autoPlugins.asegurar}
                    onPointerEnter={autoPlugins.asegurar}
                    onChange={(e) => cambiarCarril(c, e.target.value)}
                    style={{ flex: 1, minWidth: 0, fontSize: 11 }}
                  >
                    {opcionesAuto(p)}
                  </select>
                  {puede && (
                    <button type="button" className="ev_btn" title={tr('ev_carril_sacar', 'Sacar este carril (la curva no se borra)')} onClick={() => sacarCarril(c)}>
                      ×
                    </button>
                  )}
                </div>
              ))}
              </Fragment>
            );
          })}
          {!modoAudio && <div className="ev_cab ev_cab_sub" style={{ height: ALTO_SUB }}>
            <span className="ev_cab_nombre" title={tr('ev_subs_ayuda', 'Doble clic en la pista para poner un subtítulo')}>{tr('ev_subtitulos', 'Subtítulos')}</span>
          </div>}
        </div>
        <div className="ev_marco" ref={marcoRef} onScroll={(e) => setDesde(e.currentTarget.scrollLeft)} style={{ height: altoRegla + altoTotal + (modoAudio ? 0 : ALTO_SUB) + 14 } as CSSProperties}>
          <div className="ev_relleno" style={{ width: anchoTodo, height: altoRegla + altoTotal + (modoAudio ? 0 : ALTO_SUB) }}>
            <div className="ev_pegado" style={{ width: ancho }}>
              <canvas
                ref={reglaRef}
                className="ev_lienzo"
                style={{ width: ancho, height: altoRegla }}
                onPointerDown={alBajarRegla}
                onDoubleClick={(e) => {
                  if (!alMarcar) return;
                  setDialogo({ tipo: 'marca', t: tDeX(e.clientX, e.currentTarget), texto: '' });
                }}
                onMouseMove={(e) => {
                  const t = tDeX(e.clientX, e.currentTarget);
                  const x = tramosLlave.find((q) => t >= q.a && t < q.b);
                  const m = anclas.find((a) => Math.abs(a.t - t) * pps <= 5);
                  const txt = m ? `${(m as { rotulo?: string }).rotulo || tr('ev_marca_corto', 'Marca')} · ${fmtMilis(m.t)}` : x ? textoTramo(x) : verCompases ? rotuloCompas(t, tempoV) : '';
                  if (e.currentTarget.title !== txt) e.currentTarget.title = txt;
                }}
                onPointerMove={alMover}
                onPointerUp={alSoltar}
                onPointerCancel={alSoltar}
                onPointerLeave={alSalirDeLinea}
              />
              {pr.pistas.map((p) => (
                <Fragment key={p.id}>
                <canvas
                  data-pista={p.id}
                  ref={(el) => {
                    if (el) lienzos.current.set(p.id, el);
                    else lienzos.current.delete(p.id);
                  }}
                  className="ev_lienzo"
                  style={{ width: ancho, height: altoDe(p) }}
                  onPointerDown={(e) => alBajarPista(p, e)}
                  onDoubleClick={(e) => {
                    const c = clipEn(p, tDeX(e.clientX, e.currentTarget));
                    if (!c) return;
                    if (c.dibujo) {
                      if (puede) editarDibujo(c);
                    } else if (c.texto) {
                      if (puede) escribirTitulo(c.id);
                    }
                    // Doble clic en un sonido: a Pizarrita Edit Pro (JP, 2026-09-30).
                    else if (p.tipo === 'audio' && puedeEditarElSonido(c)) editarSonido(c);
                  }}
                  onPointerMove={alMover}
                  onPointerUp={alSoltar}
                  onPointerCancel={alSoltar}
                  onPointerLeave={alSalirDeLinea}
                />
                {carrilesDe(p).map((c) => (
                  <CarrilAuto key={llaveCarril(c)} pr={pr} pista={p} clave={c.k} alto={altoCarril(c)} ancho={ancho} desde={desde} pps={pps} cursor={cursor} puede={puede} setPr={setPr} aplicar={aplicar} confirmarGesto={confirmarGesto} />
                ))}
                </Fragment>
              ))}
              {!modoAudio && <canvas
                ref={lienzoSub}
                className="ev_lienzo ev_lienzo_sub"
                style={{ width: ancho, height: ALTO_SUB }}
                onPointerDown={alBajarSub}
                onPointerMove={alMoverSub}
                onPointerUp={alSoltarSub}
                onPointerCancel={alSoltarSub}
                onDoubleClick={(e) => ponerSubtitulo(tDeX(e.clientX, e.currentTarget))}
              />}
            </div>
          </div>
        </div>
      </div>
      {/* Los controles abajo, si se eligió así (Ver ▸ Controles abajo). */}
      {modoAudio && casetera && caseteraOnda}
      </div>
      </div>
      {/* EL MIXER ABAJO (2026-09-30, JP: «mixer puede tener su versión panel de abajo»). */}
      {modoAudio && mixerAbajo && !mixerOculto && fuenteMixer && (
        <div className="ev_mixer_abajo" style={{ height: tam.mixer || 200 }}>
          <Divisor alAgarrar={agarrar} vertical={false} clase="ev_divisor_mixer" alMover={moverTam((t0, d) => ({ mixer: entre((t0.mixer || 200) - d, 140, 600) }))} alSoltar={guardarTamanos} />
          <Mezclador propia={fuenteMixer} />
        </div>
      )}
      {!puede && <div className="ev_aviso">{tr('ev_sololectura', 'Solo lectura: se puede mirar el montaje, no cambiarlo.')}</div>}
      {modoAudio && mezcla?.estado === 'armando' && <div className="ev_aviso">{tr('ev_mezclando', 'Mezclando las pistas en el servidor…')}</div>}
      {modoAudio && mezcla?.estado === 'error' && <div className="ev_aviso">{`${tr('ev_mezcla_error', 'No se pudo mezclar')}: ${mezcla.mensaje || ''}`}</div>}
      {grabandoPista && <div className="ev_aviso ev_aviso_grabando">● {tr('ps_grabando', 'Grabando…')}</div>}
      {subiendo > 0 && <div className="ev_aviso">{tr('ev_subiendo', 'Subiendo {n}…').replace('{n}', String(subiendo))}</div>}
      {aviso && (
        <div className="ev_aviso" onClick={() => setAviso('')}>
          {aviso}
          {avanceRender !== null && ` ${Math.round(avanceRender * 100)} %`}
        </div>
      )}
      {dialogo?.tipo === 'curva' && ce && (
        <DialogoCurva
          clip={ce.clip}
          picos={picos.get(ce.clip.f)}
          alCancelar={() => setDialogo(null)}
          alAceptar={(k) => {
            setDialogo(null);
            cambiarClip((c) => {
              const n: Clip = { ...c };
              if (k) n.curva = k;
              else delete n.curva;
              return n;
            });
          }}
        />
      )}
      {dialogo?.tipo === 'eq' && (
        <DialogoEq
          eq={pr.pistas.find((p) => p.id === dialogo.pista)?.eq}
          alCancelar={() => setDialogo(null)}
          alAceptar={(eq) => {
            const id = dialogo.pista;
            setDialogo(null);
            const pista = pr.pistas.find((p) => p.id === id);
            if (!pista) return;
            const n: Pista = { ...pista };
            if (eq) n.eq = eq;
            else delete n.eq;
            aplicar({ ...pr, pistas: pr.pistas.map((p) => (p.id === id ? n : p)) });
          }}
        />
      )}
      {dialogo?.tipo === 'encuadre' && ce && (
        <DialogoEncuadre
          fondo={esImagen(ce.clip.f) ? ce.clip.f : fondoEncuadre}
          giro={ce.clip.giro || 0}
          voltear={!!ce.clip.voltear}
          encuadre={ce.clip.encuadre}
          alCancelar={() => setDialogo(null)}
          alAceptar={(e) => {
            setDialogo(null);
            cambiarClip((c) => {
              const n: Clip = { ...c };
              if (e) n.encuadre = e;
              else delete n.encuadre;
              return n;
            });
          }}
        />
      )}
      {dialogo?.tipo === 'dibujo' && (
        <DialogoDibujo
          aspecto={aspectoCuadro()}
          fondo={dialogo.fondo}
          dibujo={(() => {
            const c = dialogo.editar ? pr.pistas.flatMap((p) => p.clips).find((q) => q.id === dialogo.editar) : undefined;
            if (!c?.dibujo) return undefined;
            const cs = cuadrosDe(c.dibujo, c.f);
            return cs ? { ...c.dibujo, cuadros: cs } : c.dibujo;
          })()}
          alCancelar={() => setDialogo(null)}
          alAceptar={(d, archivos) => {
            const editar = dialogo.editar;
            setDialogo(null);
            guardarDibujo(d, archivos, editar);
          }}
        />
      )}
      {dg && (
        <div
          className="ev_dialogo"
          role="dialog"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') aceptarDialogo();
            if (e.key === 'Escape') setDialogo(null);
          }}
        >
          <div className="ev_dialogo_titulo">
            {dg.tipo === 'pintar'
              ? tr('ev_pintar', 'Pintar sobre el video…').replace('…', '')
              : dg.tipo === 'congelar'
              ? tr('ev_congelar', 'Congelar este cuadro…').replace('…', '')
              : dg.tipo === 'titulo'
              ? tr('ev_titulo', 'Título…').replace('…', '')
              : dg.tipo === 'transicion'
              ? tr('ev_transicion', 'Transición con el anterior…').replace('…', '')
              : dg.tipo === 'render'
              ? modoAudio
                ? tr('ev_mezcla_t', 'Mezclar en una versión nueva')
                : tr('ev_render_t', 'Crear la versión nueva')
              : dg.tipo === 'latencia'
              ? tr('ev_latencia_t', 'Latencia de la grabación')
              : dg.tipo === 'marca'
              ? `${tr('ev_marca_t', 'Marca en')} ${verCompases ? rotuloCompas(dg.t, tempoV) + ' · ' : ''}${fmtMilis(dg.t)}`
              : dg.tipo === 'velocidad'
              ? tr('ev_velocidad', 'Velocidad…').replace('…', '')
              : dg.tipo === 'volumen'
                ? tr('ev_volumen', 'Volumen…').replace('…', '')
                : dg.lado === 'entra'
                  ? tr('ps_fundidoentrada', 'Fundido de entrada…').replace('…', '')
                  : tr('ps_fundidosalida', 'Fundido de salida…').replace('…', '')}
          </div>
          <div className="ev_dialogo_cuerpo">
            {dg.tipo === 'pintar' && (
              <>
                <label>
                  <span>{tr('ev_pintar_fps', 'Dibujos por segundo')}</span>
                  <input autoFocus value={dg.fps} onChange={(e) => setDialogo({ ...dg, fps: e.target.value })} />
                </label>
                <div className="ev_nota">
                  {tr(
                    'ev_pintar_nota',
                    'Se pinta encima del visor, desde el cabezal: cada dibujo dura 1/n de segundo y va en su momento del video. Con ← → se pasa de cuadro; un cuadro sin pintar queda vacío (se ve el video limpio). 12 es lo de los dibujos animados; 24 o 25, cuadro por cuadro.',
                  )}
                </div>
              </>
            )}
            {dg.tipo === 'congelar' && (
              <label>
                <span>{tr('ev_segundos_t', 'Segundos')}</span>
                <input autoFocus value={dg.d} onChange={(e) => setDialogo({ ...dg, d: e.target.value })} />
              </label>
            )}
            {dg.tipo === 'titulo' && (
              <>
                <textarea
                  autoFocus
                  rows={3}
                  value={dg.s}
                  style={{ width: '100%', background: 'var(--ev-fondo)', color: 'var(--ev-tinta)', border: '1px solid var(--ev-borde)', font: 'inherit' }}
                  onChange={(e) => setDialogo({ ...dg, s: e.target.value })}
                />
                <label>
                  <span>{tr('ev_segundos_t', 'Segundos')}</span>
                  <input value={dg.d} onChange={(e) => setDialogo({ ...dg, d: e.target.value })} />
                </label>
              </>
            )}
            {dg.tipo === 'transicion' && (
              <>
                <label>
                  <span>{tr('ev_tipo', 'Tipo')}</span>
                  <select autoFocus value={dg.t} onChange={(e) => setDialogo({ ...dg, t: e.target.value as TipoTransicion })}>
                    {TRANSICIONES.map((t) => (
                      <option key={t} value={t}>
                        {nombreTransicion(t)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{tr('ev_segundos_t', 'Segundos')}</span>
                  <input value={dg.d} onChange={(e) => setDialogo({ ...dg, d: e.target.value })} />
                </label>
                {CON_LADO.includes(dg.t) && (
                  <label>
                    <span>{tr('ev_lado', 'Lado')}</span>
                    <select value={dg.lado} onChange={(e) => setDialogo({ ...dg, lado: e.target.value as Lado })}>
                      {LADOS.map(([k, c, t]) => (
                        <option key={k} value={k}>
                          {tr(c, t)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="ev_nota">{tr('ev_transicion_nota', 'El clip se pisa esos segundos con el anterior, y lo que viene se corre para no dejar hueco.')}</div>
              </>
            )}
            {dg.tipo === 'render' && (
              <div>
                {modoAudio
                  ? tr(
                      'ev_mezcla_pregunta',
                      'El servidor va a sumar todas las pistas en un audio que queda como la versión nueva. El de ahora se guarda en Versiones (se puede volver a él). Las pistas quedan, para seguir mezclando.',
                    )
                  : tr(
                      'ev_render_pregunta',
                      'El servidor va a armar el video con este montaje y va a quedar como la versión nueva. El de ahora se guarda en Versiones (se puede volver a él). Puede tardar un rato; mientras tanto el video se ve como «procesando».',
                    )}
              </div>
            )}
            {dg.tipo === 'latencia' && (
              <>
                <label>
                  <span>{tr('ev_latencia_ms', 'Milisegundos que se sacan del comienzo de cada grabación')}</span>
                  <input autoFocus type="number" min={0} max={1000} value={dg.ms} onChange={(e) => setDialogo({ ...dg, ms: e.target.value })} />
                </label>
                <button
                  type="button"
                  className="ev_btn"
                  disabled={!!dg.midiendo}
                  onClick={() => {
                    setDialogo({ ...dg, midiendo: true, nota: tr('ev_latencia_midiendo', 'Escuchando el golpe…') });
                    void medirLatencia().then((ms) =>
                      setDialogo((d0) =>
                        d0 && d0.tipo === 'latencia'
                          ? ms === null
                            ? { ...d0, midiendo: false, nota: tr('ev_latencia_nada', 'No se oyó el golpe: subir el volumen y acercar el micrófono al parlante (sin audífonos).') }
                            : { ...d0, midiendo: false, ms: String(ms), nota: `${tr('ev_latencia_medida', 'Medido')}: ${ms} ms` }
                          : d0,
                      ),
                    );
                  }}
                >
                  {tr('ev_latencia_medir', 'Medir (un golpe por el parlante, se escucha por el micrófono)')}
                </button>
                {dg.nota && <div className="ev_nota">{dg.nota}</div>}
              </>
            )}
            {dg.tipo === 'marca' && (
              <label>
                <span>{tr('ev_marca_texto', 'Lo que dice (queda como un mensaje pegado al audio en este momento)')}</span>
                <input autoFocus value={dg.texto} maxLength={200} onChange={(e) => setDialogo({ ...dg, texto: e.target.value })} />
              </label>
            )}
            {dg.tipo === 'velocidad' && (
              <label>
                <span>{tr('ev_veces', 'Veces más rápido (0,5 = la mitad)')}</span>
                <input autoFocus value={dg.v} onChange={(e) => setDialogo({ ...dg, v: e.target.value })} />
              </label>
            )}
            {dg.tipo === 'volumen' && (
              <label>
                <span>{tr('ev_porciento', 'Por ciento (100 = como está)')}</span>
                <input autoFocus type="number" min={0} max={400} value={dg.v} onChange={(e) => setDialogo({ ...dg, v: e.target.value })} />
              </label>
            )}
            {dg.tipo === 'fundido' && (
              <>
                <label>
                  <span>{tr('ev_segundos', 'Segundos (0 = sin fundido)')}</span>
                  <input autoFocus value={dg.d} onChange={(e) => setDialogo({ ...dg, d: e.target.value })} />
                </label>
                <label>
                  <span>{tr('ev_desde', 'Desde / hacia')}</span>
                  <select value={dg.color} onChange={(e) => setDialogo({ ...dg, color: e.target.value as NonNullable<Fundido['color']> })}>
                    <option value="negro">{tr('ev_negro', 'Negro')}</option>
                    <option value="blanco">{tr('ev_blanco', 'Blanco')}</option>
                    <option value="nada">{tr('ev_transparente', 'Transparente (lo de abajo)')}</option>
                  </select>
                </label>
              </>
            )}
          </div>
          <div className="ev_dialogo_botones">
            <button type="button" className="ev_btn" onClick={aceptarDialogo}>
              {tr('aceptar', 'Aceptar')}
            </button>
            <button type="button" className="ev_btn" onClick={() => setDialogo(null)}>
              {tr('cancelar', 'Cancelar')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
