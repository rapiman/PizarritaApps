// UN MODELO 3D EN LA PIZARRA (2026-09-27, JP: «un objeto hecho en Blender» flotando en una
// pizarra). Tipo de idea `modelo`: nace al subir un .glb, .gltf, .stl u .obj (hasta 20 MB) y
// `texto` es la dirección del archivo, como en una imagen.
//
// Decidido por JP:
// - Fondo transparente: flota. Con recuadro es la ventana del «Visor 3D»; sin recuadro
//   flota como una imagen (el mismo botón de recuadro de la imagen).
// - Desde afuera se configura: quieto, gira solo o se gira con el mouse. Adentro siempre se
//   gira (arrastrando) y se acerca (rueda o pellizco).
// - La animación del archivo, si trae: cuál y qué la dispara (al cargar, en bucle, al hacer
//   clic, al pasar por encima o nunca).
// - Todos ven girar al que gira (modeloVivo.ts), anónimos incluidos. Si el último giro
//   queda guardado o solo se ve en vivo, lo decide la idea (`guardarGiro`).
//
// three.js y los cargadores NO van en el bundle: se bajan recién cuando hay un modelo a la
// vista (`assets/vendor/three.min.js` y `three-modelos.min.js`, que arma `npm run build`).

import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as EventoPuntero } from 'react';
import type * as T from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import type { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import type { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import type { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { cargarFuentesComunes } from '../../fuentesComunes';
import { direccionLuz, useLuz3D, type Luz3D } from './luz3d';
import { cargarThree } from './Tablero3D';
import { tr } from '../../traducir';
import { anotarClips, emitirAnimacion, type VistaModelo } from './modeloVivo';
import { usePrograma } from '../comun/programa';
import { useLugar } from '../comun/lugares';

type Three = typeof import('three');
type Cargadores = {
  GLTFLoader: typeof GLTFLoader;
  DRACOLoader: typeof DRACOLoader;
  STLLoader: typeof STLLoader;
  OBJLoader: typeof OBJLoader;
  RoomEnvironment: typeof RoomEnvironment;
  FontLoader: typeof FontLoader;
  TextGeometry: typeof TextGeometry;
};

let cargando: Promise<Cargadores> | null = null;
export function cargarCargadores(): Promise<Cargadores> {
  if (!cargando) {
    const url = new URL('assets/vendor/three-modelos.min.js', document.baseURI).href;
    cargando = import(/* @vite-ignore */ url) as Promise<Cargadores>;
    cargando.catch(() => (cargando = null));
  }
  return cargando;
}

export { TOPE_TITULO, TITULO_INICIAL, EXT_MODELO, leerTitulo, leerModelo } from './modeloComun';
export type { Afuera, Disparo, ConfigModelo, Material3D, Titulo3D } from './modeloComun';
import { TITULO_INICIAL, leerModelo, type ConfigModelo, type Titulo3D } from './modeloComun';


export const VISTA_INICIAL: VistaModelo = { az: 0.6, pol: 1.15, zoom: 1 };
export const FOV = 35;
const POL_MIN = 0.05;
const POL_MAX = Math.PI - 0.05;
const ZOOM_MIN = 0.3;
const ZOOM_MAX = 6;
// Girando solo: radianes por segundo. Tocarlo lo detiene un rato.
export const VUELTA = 0.45;
// EL BALANCEO (JP, 2026-10-01: «girar pero solo +-10% como un pequeño balanceo»): va y vuelve
// alrededor de su vista, un 10 % de vuelta para cada lado, en un ida y vuelta de 6 segundos.
export const BALANCEO = 0.1 * 2 * Math.PI;
export const PERIODO_BALANCEO = 6;
export function azBalanceo(base: number, t: number): number {
  return base + BALANCEO * Math.sin((2 * Math.PI * t) / PERIODO_BALANCEO);
}
const PAUSA_TRAS_TOCAR = 3000;

type Mundo = {
  THREE: Three;
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  radio: number;
  orbita: VistaModelo;
  mixer: T.AnimationMixer | null;
  clips: T.AnimationClip[];
  raiz: T.Object3D;
  sol: T.DirectionalLight;
  cielo: T.HemisphereLight;
  ultimo: number;
  animando: boolean;
  fase: number; // segundos de balanceo
  pintar: () => void;
};

export function extensionDe(url: string): string {
  return (url.split(/[?#]/)[0].split('.').pop() || '').toLowerCase();
}

// ¿Está en la pantalla (con un margen)? Para no dibujar lo que nadie ve.
function aLaVista(el: HTMLElement): boolean {
  if (document.visibilityState === 'hidden') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.bottom > -200 && r.top < window.innerHeight + 200 && r.right > -200 && r.left < window.innerWidth + 200;
}

export function limitar(v: VistaModelo): VistaModelo {
  return {
    az: v.az,
    pol: Math.min(POL_MAX, Math.max(POL_MIN, v.pol)),
    zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom)),
  };
}

export async function abrirArchivo(THREE: Three, C: Cargadores, url: string): Promise<{ obj: T.Object3D; clips: T.AnimationClip[] }> {
  const href = new URL(url, document.baseURI).href;
  const ext = extensionDe(url);
  if (ext === 'glb' || ext === 'gltf') {
    const l = new C.GLTFLoader();
    const draco = new C.DRACOLoader();
    draco.setDecoderPath(new URL('assets/vendor/draco/', document.baseURI).href);
    l.setDRACOLoader(draco);
    try {
      const g = await l.loadAsync(href);
      return { obj: g.scene, clips: g.animations || [] };
    } finally {
      draco.dispose();
    }
  }
  if (ext === 'stl') {
    const geo = await new C.STLLoader().loadAsync(href);
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const conColor = !!(geo as unknown as { hasColors?: boolean }).hasColors;
    const mat = new THREE.MeshStandardMaterial({ color: conColor ? 0xffffff : 0xb8b8b8, roughness: 0.55, metalness: 0.1, vertexColors: conColor });
    const malla = new THREE.Mesh(geo, mat);
    // Un STL viene con Z hacia arriba (Blender, las impresoras): acá arriba es Y.
    malla.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(malla);
    return { obj: g, clips: [] };
  }
  if (ext === 'obj') {
    const g = await new C.OBJLoader().loadAsync(href);
    return { obj: g, clips: [] };
  }
  throw new Error('formato');
}

// Las letras de la fuente para el título: las saca el servidor al subirla (`bin/fuente_3d.py`),
// en `images/fuentes/3d/<nombre>.letras` (el formato typeface de three.js).
async function archivoFuente3D(id: number): Promise<string> {
  const l = await cargarFuentesComunes();
  const f = l.find((x) => x.fuente === id) || l.find((x) => x.fuente === TITULO_INICIAL.fuente) || l[0];
  if (!f) throw new Error('fuente');
  const seguro = f.archivo.replace(/[^A-Za-z0-9._-]/g, '');
  return `images/fuentes/3d/${seguro.replace(/\.[^.]+$/, '')}.letras`;
}

// Las fuentes ya leídas (leer un .ttf y pasarlo a curvas cuesta): una vez por página.
const fuentes3D = new Map<string, Promise<unknown>>();

export async function armarTitulo(THREE: Three, C: Cargadores, t: Titulo3D): Promise<{ obj: T.Object3D; clips: T.AnimationClip[] }> {
  const url = new URL(await archivoFuente3D(t.fuente), document.baseURI).href;
  let p = fuentes3D.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('fuente');
        return r.json();
      })
      .then((json) => new C.FontLoader().parse(json));
    p.catch(() => fuentes3D.delete(url));
    fuentes3D.set(url, p);
  }
  const fuente = (await p) as NonNullable<ConstructorParameters<typeof TextGeometry>[1]>['font'];
  const color = new THREE.Color(t.color);
  const mat =
    t.material === 'vidrio'
      ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0, transmission: 1, thickness: 0.5, ior: 1.5 })
      : t.material === 'metal'
        ? new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 1 })
        : t.material === 'brillante'
          ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1 })
          : new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 });
  // Hasta tres renglones, cada uno centrado; la letra mide 1 de alto.
  const renglones = (t.texto.trim() || ' ').split(/\n/).slice(0, 3);
  const g = new THREE.Group();
  renglones.forEach((r, i) => {
    const geo = new C.TextGeometry(r || ' ', {
      font: fuente,
      size: 1,
      depth: t.profundidad,
      curveSegments: 8,
      bevelEnabled: t.bisel > 0,
      bevelThickness: t.bisel,
      bevelSize: t.bisel * 0.8,
      bevelSegments: 3,
    });
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    if (bb) geo.translate(-(bb.min.x + bb.max.x) / 2, 0, -(bb.min.z + bb.max.z) / 2);
    const malla = new THREE.Mesh(geo, mat);
    malla.position.y = (renglones.length - 1 - i) * 1.3;
    g.add(malla);
  });
  return { obj: g, clips: [] };
}

function ponerLuz(m: Mundo, l: Luz3D): void {
  m.sol.position.set(...direccionLuz(l));
  m.sol.color.set(l.color);
  m.sol.intensity = l.intensidad;
  m.cielo.intensity = l.ambiente;
  // Los reflejos del «cuarto» (glTF y títulos) también son luz pareja: siguen al ambiente, si no
  // lavan al sol y todos los objetos se ven iguales se ponga donde se ponga.
  m.scene.environmentIntensity = l.ambiente * 1.6;
}

export function liberar(obj: T.Object3D): void {
  obj.traverse((o) => {
    const m = o as T.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v && typeof v === 'object' && (v as T.Texture).isTexture) (v as T.Texture).dispose();
      mat.dispose();
    }
  });
}

export function Modelo3D() {
  // Lo que la tarjeta le da (programas.ts, `usePrograma`): antes llegaba en props sueltas.
  // `adentro`: la idea es la pizarrita que se está mirando, el visor grande. Guarda la vista quien
  // manda (la idea es suya o manda en la bolsa).
  const { idea, dato, config, adentro, permisos, guardarConfig, canal } = usePrograma();
  const url = dato.texto || '';
  const cfg: ConfigModelo = leerModelo(config);
  const puedeGuardar = permisos.mandar;
  const guardar = (c: ConfigModelo) => guardarConfig({ modelo: c });
  const caja = useRef<HTMLDivElement | null>(null);
  const [estado, setEstado] = useState<'esperando' | 'cargando' | 'listo' | 'error'>('esperando');
  const [visible, setVisible] = useState(false);
  const mundo = useRef<Mundo | null>(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const guardarRef = useRef(guardar);
  guardarRef.current = guardar;
  const puedeGuardarRef = useRef(puedeGuardar);
  puedeGuardarRef.current = puedeGuardar;
  const visibleRef = useRef(false);
  // «Se mueve solo»: gira entero o se balancea (los dos despiertan el cuadro igual).
  const gira = !adentro && (cfg.afuera === 'gira' || cfg.afuera === 'balanceo');
  const balanceoRef = useRef(false);
  balanceoRef.current = !adentro && cfg.afuera === 'balanceo';
  const giraRef = useRef(gira);
  giraRef.current = gira;
  const interactivo = adentro || cfg.afuera === 'mouse';
  const adentroRef = useRef(adentro);
  adentroRef.current = adentro;
  const interactivoRef = useRef(interactivo);
  interactivoRef.current = interactivo;
  // Hasta cuándo no gira solo (alguien lo tocó, acá o en otro lado).
  const quietoHasta = useRef(0);
  const arrastrando = useRef(false);
  // LA LUZ DE LA PIZARRITA (luz3d.ts): la misma para todos sus objetos, fija en el mundo.
  const luz = useLuz3D();
  const luzRef = useRef(luz);
  luzRef.current = luz;

  // Recién se arma cuando se lo ve: cada visor es un contexto WebGL y los navegadores dan
  // pocos (una pizarrita con muchos modelos no los pide todos de una).
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => {
        const v = es.some((e) => e.isIntersecting);
        visibleRef.current = v;
        setVisible(v);
        if (v) mundo.current?.pintar();
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    // Al volver a la pestaña, que siga girando.
    const alVolver = () => document.visibilityState === 'visible' && mundo.current?.pintar();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);

  const armado = visible || estado !== 'esperando';
  // El título se rearma cuando cambia su receta (acá o la cambió otro).
  const claveTitulo = cfg.titulo ? JSON.stringify(cfg.titulo) : '';
  useEffect(() => {
    if (!armado || (!url && !claveTitulo)) return;
    let vivo = true;
    let limpiar = () => undefined as void;
    setEstado('cargando');
    Promise.all([cargarThree(), cargarCargadores()])
      .then(async ([THREE, C]) => {
        const titulo = cfgRef.current.titulo;
        const { obj, clips } = titulo ? await armarTitulo(THREE, C, titulo) : await abrirArchivo(THREE, C, url);
        if (!vivo || !caja.current) {
          liberar(obj);
          return;
        }
        const el = caja.current;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.setClearColor(0x000000, 0);
        el.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        // La luz de ambiente «de cuarto» solo para lo que trae materiales de verdad (glTF):
        // armarla cuesta, y un STL o un OBJ se ven bien con las dos luces de abajo.
        let ambiente: T.Texture | null = null;
        const ext = extensionDe(url);
        if (titulo || ext === 'glb' || ext === 'gltf') {
          const pmrem = new THREE.PMREMGenerator(renderer);
          ambiente = pmrem.fromScene(new C.RoomEnvironment(), 0.04).texture;
          scene.environment = ambiente;
          pmrem.dispose();
        }
        const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 200);
        // LA LUZ (2026-09-30, JP): un sol de la pizarrita, fijo en el mundo y el mismo para todos
        // sus objetos (antes iba pegado a la cámara y cada uno se veía siempre de frente), más
        // una luz pareja de cielo y suelo que aclara lo que queda en sombra.
        const l0 = luzRef.current;
        const cielo = new THREE.HemisphereLight(0xffffff, 0x5a5048, l0.ambiente);
        scene.add(cielo);
        const sol = new THREE.DirectionalLight(new THREE.Color(l0.color), l0.intensidad);
        sol.position.set(...direccionLuz(l0));
        scene.add(sol);
        scene.environmentIntensity = l0.ambiente * 1.6;
        scene.add(camera);

        // Al medio y a un tamaño parejo: todo modelo mide 2 de lado, venga en metros o en
        // milímetros.
        const caja3 = new THREE.Box3().setFromObject(obj);
        const centro = caja3.getCenter(new THREE.Vector3());
        const tam = caja3.getSize(new THREE.Vector3());
        const mayor = Math.max(tam.x, tam.y, tam.z) || 1;
        obj.position.sub(centro);
        const pivote = new THREE.Group();
        pivote.add(obj);
        pivote.scale.setScalar(2 / mayor);
        scene.add(pivote);
        const radio = Math.max(0.5, tam.length() / mayor);

        const mixer = clips.length > 0 ? new THREE.AnimationMixer(obj) : null;
        anotarClips(
          idea,
          clips.map((c, i) => c.name || `${tr('modelo_animacion', 'Animación')} ${i + 1}`),
        );

        let pedido = 0;
        const m: Mundo = {
          THREE,
          renderer,
          scene,
          camera,
          radio,
          orbita: limitar(cfgRef.current.vista || VISTA_INICIAL),
          mixer,
          clips,
          raiz: obj,
          sol,
          cielo,
          ultimo: performance.now(),
          animando: false,
          fase: 0,
          pintar: () => undefined,
        };
        const cuadro = () => {
          pedido = 0;
          const ahora = performance.now();
          // Girando solo o animándose afuera, a 30 cuadros por segundo: una pizarrita con
          // varios modelos no tiene por qué ocupar el equipo entero.
          const solo = giraRef.current || m.animando;
          if (solo && !adentroRef.current && !arrastrando.current && ahora - m.ultimo < 1000 / 30 - 2) {
            pedido = requestAnimationFrame(cuadro);
            return;
          }
          const dt = Math.min(0.1, (ahora - m.ultimo) / 1000);
          m.ultimo = ahora;
          const girando = giraRef.current && !arrastrando.current && Date.now() > quietoHasta.current;
          if (girando) {
            if (balanceoRef.current) {
              m.fase += dt;
              m.orbita.az = azBalanceo((cfgRef.current.vista || VISTA_INICIAL).az, m.fase);
            } else m.orbita.az += dt * VUELTA;
          }
          if (m.mixer && m.animando) m.mixer.update(dt);
          const { az, pol, zoom } = m.orbita;
          const dist = (m.radio / Math.sin(((FOV / 2) * Math.PI) / 180)) * 0.62 / zoom;
          camera.position.set(dist * Math.sin(pol) * Math.sin(az), dist * Math.cos(pol), dist * Math.sin(pol) * Math.cos(az));
          camera.near = Math.max(0.01, dist / 100);
          camera.far = dist * 10 + 10;
          camera.updateProjectionMatrix();
          camera.lookAt(0, 0, 0);
          renderer.render(scene, camera);
          // Sigue solo mientras algo se mueve y se lo ve. Si se lo ve lo mide el cuadro mismo
          // (el IntersectionObserver a veces queda con un «no se ve» viejo); al volver a la
          // vista lo despierta el observador.
          if ((girando || giraRef.current || m.animando) && aLaVista(el)) pedido = requestAnimationFrame(cuadro);
        };
        m.pintar = () => {
          if (!pedido) {
            m.ultimo = performance.now();
            pedido = requestAnimationFrame(cuadro);
          }
        };
        if (mixer) mixer.addEventListener('finished', () => (m.animando = false));
        mundo.current = m;

        const medir = () => {
          const w = el.clientWidth || 300;
          const h = Math.round(el.clientHeight || w * cfgRef.current.alto);
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          m.pintar();
        };
        const ro = new ResizeObserver(medir);
        ro.observe(el);
        medir();
        setEstado('listo');
        limpiar = () => {
          ro.disconnect();
          if (pedido) cancelAnimationFrame(pedido);
          mixer?.stopAllAction();
          liberar(obj);
          ambiente?.dispose();
          renderer.dispose();
          renderer.forceContextLoss();
          renderer.domElement.remove();
          mundo.current = null;
        };
      })
      .catch(() => vivo && setEstado('error'));
    return () => {
      vivo = false;
      limpiar();
    };
  }, [armado, url, idea, claveTitulo]);

  // Disparar la animación: `una` = una vez y se queda en el último cuadro; si no, en bucle.
  const disparar = (una: boolean) => {
    const m = mundo.current;
    if (!m || !m.mixer || m.clips.length === 0) return;
    const nombre = cfgRef.current.animacion;
    const clip = m.clips.find((c) => c.name === nombre) || m.clips[0];
    m.mixer.stopAllAction();
    const a = m.mixer.clipAction(clip);
    a.reset();
    a.setLoop(una ? m.THREE.LoopOnce : m.THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = true;
    a.play();
    m.animando = true;
    m.pintar();
  };

  // Lo que dice la config sobre la animación, al cargar y cada vez que cambia.
  useEffect(() => {
    const m = mundo.current;
    if (estado !== 'listo' || !m || !m.mixer) return;
    m.mixer.stopAllAction();
    m.animando = false;
    if (cfg.disparo === 'bucle') disparar(false);
    else if (cfg.disparo === 'carga') disparar(true);
    else m.pintar();
  }, [estado, cfg.disparo, cfg.animacion]);

  // Cambió la luz de la pizarrita (o se está probando): se acomoda sin rearmar nada.
  const claveLuz = `${luz.az}|${luz.alt}|${luz.color}|${luz.intensidad}|${luz.ambiente}`;
  useEffect(() => {
    const m = mundo.current;
    if (!m) return;
    ponerLuz(m, luz);
    m.pintar();
  }, [claveLuz, estado]);

  // Girando solo: despertar el cuadro cuando cambia.
  useEffect(() => {
    mundo.current?.pintar();
  }, [gira, visible]);

  // La vista guardada (cambió acá o la guardó otro): se va a ella si nadie está girando.
  const claveVista = cfg.vista ? `${cfg.vista.az}|${cfg.vista.pol}|${cfg.vista.zoom}` : '';
  useEffect(() => {
    const m = mundo.current;
    if (!m || !cfg.vista || arrastrando.current) return;
    m.orbita = limitar(cfg.vista);
    m.pintar();
  }, [claveVista, estado]);

  // LA VISTA COMO LUGAR (citas.ts, C6c): el giro de ahora es el lugar del modelo (`#vista=az,pol,zoom`);
  // una dirección con esa vista abre el modelo principal así (cuando el mundo ya está armado).
  useLugar(Number(idea), {
    tipos: ['vista'],
    actual: () => {
      const o = mundo.current?.orbita;
      return o ? { tipo: 'vista', camara: [o.az, o.pol, o.zoom] } : null;
    },
    ir: (l) => {
      const m = mundo.current;
      if (!m || l.tipo !== 'vista') return;
      const [az, pol, zoom] = l.camara;
      m.orbita = limitar({ ...m.orbita, az, pol, zoom });
      m.pintar();
    },
    // Adentro y con el mundo ya armado (se vuelve a mirar en cada render: cambia con `estado`).
    irSi: adentro && !!mundo.current,
  });

  // Lo que hacen los demás con este modelo.
  useEffect(
    () =>
      canal.escucharModelo((msg) => {
        const m = mundo.current;
        if (!m) return;
        if (msg.que === 'vista' && msg.vista) {
          if (arrastrando.current) return;
          m.orbita = limitar(msg.vista);
          quietoHasta.current = Date.now() + PAUSA_TRAS_TOCAR;
          m.pintar();
        } else if (msg.que === 'anim') {
          disparar(true);
        }
      }),
    [idea],
  );

  // ---- Los gestos ------------------------------------------------------------------
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ movido: boolean; x: number; y: number; pinza: number; zoom: number }>({ movido: false, x: 0, y: 0, pinza: 0, zoom: 1 });

  const avisar = (fin: boolean) => {
    const m = mundo.current;
    if (!m) return;
    const v = { ...m.orbita };
    canal.vista(v, fin);
    if (fin && cfgRef.current.guardarGiro && puedeGuardarRef.current) guardarRef.current({ ...cfgRef.current, vista: v });
  };

  const distancia = () => {
    const ps = [...punteros.current.values()];
    return ps.length < 2 ? 0 : Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
  };

  const alBajar = (e: EventoPuntero<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesto.current = { movido: false, x: e.clientX, y: e.clientY, pinza: distancia(), zoom: mundo.current?.orbita.zoom || 1 };
    if (!interactivoRef.current) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
    arrastrando.current = true;
  };

  const alMover = (e: EventoPuntero<HTMLDivElement>) => {
    const p = punteros.current.get(e.pointerId);
    const m = mundo.current;
    if (!p || !m) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(e.clientX - gesto.current.x, e.clientY - gesto.current.y) > 4) gesto.current.movido = true;
    if (!interactivoRef.current || !gesto.current.movido) return;
    if (punteros.current.size >= 2) {
      const d = distancia();
      if (gesto.current.pinza > 0 && d > 0) m.orbita = limitar({ ...m.orbita, zoom: (gesto.current.zoom * d) / gesto.current.pinza });
    } else {
      m.orbita = limitar({ az: m.orbita.az - dx * 0.01, pol: m.orbita.pol - dy * 0.01, zoom: m.orbita.zoom });
    }
    quietoHasta.current = Date.now() + PAUSA_TRAS_TOCAR;
    m.pintar();
    avisar(false);
  };

  const alSoltar = (e: EventoPuntero<HTMLDivElement>) => {
    if (!punteros.current.has(e.pointerId)) return;
    punteros.current.delete(e.pointerId);
    if (punteros.current.size > 0) {
      gesto.current.pinza = distancia();
      gesto.current.zoom = mundo.current?.orbita.zoom || 1;
      return;
    }
    const movido = gesto.current.movido;
    if (arrastrando.current) {
      arrastrando.current = false;
      quietoHasta.current = Date.now() + PAUSA_TRAS_TOCAR;
      if (movido) avisar(true);
    }
    if (!movido && e.type === 'pointerup' && cfgRef.current.disparo === 'clic') {
      disparar(true);
      emitirAnimacion(idea);
    }
  };

  const alEntrar = () => {
    const m = mundo.current;
    if (cfgRef.current.disparo !== 'encima' || !m || m.animando) return;
    disparar(true);
    emitirAnimacion(idea);
  };

  // La rueda acerca. Adentro, siempre; afuera, con Ctrl o ⌘ (si no, la rueda es para
  // recorrer la pizarra). Va a mano porque React engancha la rueda como pasiva.
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const rueda = (e: WheelEvent) => {
      const m = mundo.current;
      if (!m || !interactivoRef.current) return;
      if (!adentro && !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      m.orbita = limitar({ ...m.orbita, zoom: m.orbita.zoom * Math.exp(-e.deltaY * 0.0015) });
      quietoHasta.current = Date.now() + PAUSA_TRAS_TOCAR;
      m.pintar();
      avisar(false);
      window.clearTimeout(finRueda.current);
      finRueda.current = window.setTimeout(() => avisar(true), 300);
    };
    el.addEventListener('wheel', rueda, { passive: false });
    return () => el.removeEventListener('wheel', rueda);
  }, [adentro]);
  const finRueda = useRef(0);

  const fijarVista = () => {
    const m = mundo.current;
    if (!m) return;
    guardarRef.current({ ...cfgRef.current, vista: { ...m.orbita } });
  };

  return (
    <div className="modelo3d_marco">
      <div
        ref={caja}
        className={'modelo3d' + (interactivo ? ' modelo3d_interactivo' : '') + (adentro ? ' modelo3d_adentro' : '')}
        style={{ aspectRatio: `1 / ${cfg.alto}`, maxHeight: adentro ? '78vh' : undefined }}
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onPointerEnter={alEntrar}
      >
        {estado !== 'listo' && (
          <div className={'modelo3d_estado' + (estado === 'error' ? ' modelo3d_error' : '')}>
            {estado === 'error'
              ? tr('modelo_error', 'No se pudo abrir el modelo 3D.')
              : tr('modelo_cargando', 'Cargando el modelo 3D…')}
          </div>
        )}
      </div>
      {adentro && puedeGuardar && estado === 'listo' && (
        <button
          type="button"
          className="modelo3d_fijar"
          title={tr('modelo_fijar_ayuda', 'Guardar esta vista: con ella se abre el modelo')}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={fijarVista}
        >
          {tr('modelo_fijar', 'Fijar esta vista')}
        </button>
      )}
    </div>
  );
}
