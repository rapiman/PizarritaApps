// EL TABLERO EN 3D (2026-09-25, JP: «¿pueden haber tableros 3D?»). Para el ajedrez y las
// damas de la mesa. Tablero de madera, piezas torneadas (el caballo, recortado), luz y
// sombras; la cámara gira arrastrando y se acerca con la rueda o pellizcando. Se mueve
// TOCANDO la pieza y después la casilla (arrastrar en 3D es incómodo, más en el celular).
//
// three.js NO va en el bundle: pesa más que media pizarrita. Lo arma `npm run build` en
// `assets/vendor/three.min.js` y se carga recién cuando alguien pide el 3D.

import { useEffect, useRef, useState } from 'react';
import type * as T from 'three';
import { tr } from '../../traducir';
import { pintarTableroPrecario } from './tableroPrecario';

type Three = typeof import('three');
let cargando: Promise<Three> | null = null;
export function cargarThree(): Promise<Three> {
  if (!cargando) {
    const url = new URL('assets/vendor/three.min.js', document.baseURI).href;
    cargando = import(/* @vite-ignore */ url) as Promise<Three>;
    cargando.catch(() => (cargando = null));
  }
  return cargando;
}

const COLS = 'abcdefgh';
// Casilla -> posición en la mesa: la columna a..h va de izquierda a derecha (x) y la fila
// 1 queda del lado de las blancas (z positivo).
const posDe = (c: string): [number, number] => [COLS.indexOf(c[0]) - 3.5, 4.5 - Number(c.slice(1))];

// Una pieza: `t` es la letra (ajedrez: k q r b n p; damas: p peón, d dama), `blanca`.
// `v`: algo que cambie cuando la pieza cambia de lugar sin cambiar de nombre (el ludo).
export type Pieza3D = { casilla: string; t: string; blanca: boolean; v?: string };

// --- Las piezas -------------------------------------------------------------------------

const BASE: [number, number][] = [
  [0, 0],
  [0.36, 0],
  [0.37, 0.05],
  [0.33, 0.08],
  [0.31, 0.11],
  [0.24, 0.15],
];

function torneada(THREE: Three, perfil: [number, number][]): T.BufferGeometry {
  return new THREE.LatheGeometry(
    perfil.map(([x, y]) => new THREE.Vector2(x, y)),
    40,
  );
}

function juntar(THREE: Three, partes: T.Object3D[]): T.Group {
  const g = new THREE.Group();
  partes.forEach((p) => g.add(p));
  return g;
}

function malla(THREE: Three, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0): T.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function piezaAjedrez(THREE: Three, t: string, mat: T.Material): T.Group {
  const e = (p: [number, number][]) => malla(THREE, torneada(THREE, BASE.concat(p)), mat);
  const esfera = (r: number, y: number, sy = 1) => {
    const m = malla(THREE, new THREE.SphereGeometry(r, 24, 16), mat, 0, y, 0);
    m.scale.y = sy;
    return m;
  };
  switch (t) {
    case 'p':
      return juntar(THREE, [
        e([
          [0.15, 0.3],
          [0.11, 0.38],
          [0.19, 0.4],
          [0.19, 0.43],
          [0.09, 0.45],
          [0, 0.45],
        ]),
        esfera(0.15, 0.56),
      ]);
    case 'r': {
      const g = juntar(THREE, [
        e([
          [0.2, 0.22],
          [0.18, 0.48],
          [0.26, 0.52],
          [0.26, 0.64],
          [0.18, 0.64],
          [0.18, 0.58],
          [0, 0.58],
        ]),
      ]);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const m = malla(THREE, new THREE.BoxGeometry(0.1, 0.1, 0.1), mat, Math.cos(a) * 0.2, 0.69, Math.sin(a) * 0.2);
        m.rotation.y = -a;
        g.add(m);
      }
      return g;
    }
    case 'b':
      return juntar(THREE, [
        e([
          [0.15, 0.3],
          [0.1, 0.5],
          [0.2, 0.53],
          [0.2, 0.56],
          [0.09, 0.58],
          [0, 0.58],
        ]),
        esfera(0.15, 0.72, 1.4),
        esfera(0.05, 0.94),
      ]);
    case 'q': {
      const g = juntar(THREE, [
        e([
          [0.17, 0.3],
          [0.12, 0.62],
          [0.23, 0.67],
          [0.23, 0.7],
          [0.14, 0.72],
          [0.21, 0.88],
          [0, 0.88],
        ]),
        esfera(0.06, 0.97),
      ]);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.add(malla(THREE, new THREE.SphereGeometry(0.04, 12, 8), mat, Math.cos(a) * 0.19, 0.9, Math.sin(a) * 0.19));
      }
      return g;
    }
    case 'k':
      return juntar(THREE, [
        e([
          [0.18, 0.3],
          [0.13, 0.66],
          [0.24, 0.71],
          [0.24, 0.74],
          [0.15, 0.76],
          [0.2, 0.92],
          [0.08, 0.95],
          [0, 0.95],
        ]),
        malla(THREE, new THREE.BoxGeometry(0.06, 0.24, 0.06), mat, 0, 1.06, 0),
        malla(THREE, new THREE.BoxGeometry(0.18, 0.06, 0.06), mat, 0, 1.09, 0),
      ]);
    case 'n': {
      // La cabeza: un perfil de caballo, recortado y con volumen.
      const s = new THREE.Shape();
      const pts: [number, number][] = [
        [-0.17, 0.16],
        [0.2, 0.16],
        [0.22, 0.34],
        [0.14, 0.46],
        [0.25, 0.6],
        [0.22, 0.78],
        [0.1, 0.88],
        [0.02, 0.84],
        [-0.08, 0.78],
        [-0.26, 0.64],
        [-0.3, 0.55],
        [-0.22, 0.49],
        [-0.08, 0.53],
        [-0.14, 0.36],
      ];
      s.moveTo(pts[0][0], pts[0][1]);
      pts.slice(1).forEach(([x, y]) => s.lineTo(x, y));
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3 });
      geo.translate(0, 0, -0.1);
      const cabeza = malla(THREE, geo, mat);
      const ojo = malla(THREE, new THREE.SphereGeometry(0.025, 8, 6), mat, -0.05, 0.7, 0.13);
      const cab = juntar(THREE, [cabeza, ojo]);
      // El hocico (x negativa) mira al rival: se gira según el color al ponerla.
      cab.rotation.y = Math.PI / 2;
      return juntar(THREE, [e([[0.2, 0.2], [0, 0.2]]), cab]);
    }
  }
  return new THREE.Group();
}

// Las fichas de las damas: clásicas (torneadas, con sus surcos) o TAPAS DE BEBIDA (JP: las
// blancas, tapas corona de metal rojas; las negras, tapas de plástico azules, de rosca).
function fichaDamas(THREE: Three, dama: boolean, blanca: boolean, estilo: string, mat: T.Material): T.Group {
  const una = (y: number) => {
    let geo: T.BufferGeometry;
    if (estilo === 'tapas' && blanca) {
      // Tapa corona: el techo apenas abombado y la falda con 21 pliegues que se abren.
      geo = new THREE.CylinderGeometry(0.34, 0.39, 0.12, 126, 4, false);
      const p = geo.attributes.position as T.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        const yy = p.getY(i);
        const r = Math.hypot(x, z);
        if (r < 0.2) continue;
        const a = Math.atan2(z, x);
        const abajo = (0.06 - yy) / 0.12; // 0 arriba, 1 abajo
        const k = 1 + 0.07 * Math.cos(21 * a) * Math.max(0, abajo);
        p.setX(i, x * k);
        p.setZ(i, z * k);
      }
      geo.computeVertexNormals();
      geo.translate(0, 0.06, 0);
    } else if (estilo === 'tapas') {
      // Tapa de plástico: un cilindro alto con estrías finas alrededor.
      geo = new THREE.CylinderGeometry(0.33, 0.33, 0.2, 180, 1, false);
      const p = geo.attributes.position as T.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        const r = Math.hypot(x, z);
        if (r < 0.3) continue;
        const a = Math.atan2(z, x);
        const k = 1 + 0.025 * (Math.cos(60 * a) > 0 ? 1 : -1);
        p.setX(i, x * k);
        p.setZ(i, z * k);
      }
      geo.computeVertexNormals();
      geo.translate(0, 0.1, 0);
    } else {
      geo = torneada(THREE, [
        [0, 0],
        [0.37, 0],
        [0.39, 0.03],
        [0.39, 0.1],
        [0.37, 0.13],
        [0.3, 0.13],
        [0.29, 0.115],
        [0.24, 0.115],
        [0.23, 0.13],
        [0.12, 0.13],
        [0.11, 0.115],
        [0, 0.115],
      ]);
    }
    return malla(THREE, geo, mat, 0, y, 0);
  };
  const alto = estilo === 'tapas' ? (blanca ? 0.12 : 0.2) : 0.13;
  const g = juntar(THREE, [una(0)]);
  if (dama) {
    // La dama: dos fichas una sobre otra.
    g.add(una(alto + 0.005));
  }
  return g;
}

function materiales(THREE: Three) {
  return {
    blanca: new THREE.MeshStandardMaterial({ color: 0xefe3c8, roughness: 0.45, metalness: 0.05 }),
    negra: new THREE.MeshStandardMaterial({ color: 0x3a2518, roughness: 0.4, metalness: 0.05 }),
    tapaRoja: new THREE.MeshStandardMaterial({ color: 0xc8261e, roughness: 0.3, metalness: 0.65 }),
    tapaAzul: new THREE.MeshStandardMaterial({ color: 0x2c5fbf, roughness: 0.45, metalness: 0 }),
  };
}

// Una textura de madera, pintada en un canvas (sin archivos).
export function madera(THREE: Three, base: string, veta: string): T.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = veta;
  for (let k = 0; k < 40; k++) {
    g.globalAlpha = 0.08 + Math.random() * 0.12;
    g.lineWidth = 1 + Math.random() * 3;
    g.beginPath();
    const y0 = Math.random() * 256;
    g.moveTo(0, y0);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, y0 + Math.sin(x / 40 + k) * 6 + Math.random() * 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// --- El componente ----------------------------------------------------------------------

export function Tablero3D({
  juego,
  piezas,
  estilo = '',
  abajo,
  ultima,
  jaque,
  destinosDe,
  puedeMover,
  pideCorona,
  onMover,
  armar,
  pos,
  pieza: hacerPieza,
  alto: altoDe,
  vista,
}: {
  juego: string;
  piezas: Pieza3D[];
  estilo?: string;
  abajo: 'w' | 'b';
  ultima: [string, string] | null;
  jaque: string | null; // la casilla del rey en jaque
  destinosDe: (casilla: string) => string[];
  puedeMover: boolean;
  pideCorona?: (de: string, a: string) => boolean;
  onMover: (de: string, a: string, corona?: string) => void;
  // PARA OTROS JUEGOS (comesolito, komikan…): cómo se arma el tablero (devuelve las
  // casillas que se tocan, cada una con `userData.casilla`), dónde queda cada casilla, cómo
  // es cada pieza y cuánto mide (para el margen de agarre), y desde dónde se mira.
  armar?: (THREE: Three, scene: T.Scene, madera: (base: string, veta: string) => T.CanvasTexture) => T.Mesh[];
  pos?: (casilla: string) => [number, number];
  pieza?: (THREE: Three, p: Pieza3D) => T.Group;
  alto?: (p: Pieza3D) => number;
  vista?: { dist: number; pol: number };
}) {
  const P = pos || posDe;
  const caja = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [coronar, setCoronar] = useState<{ de: string; a: string } | null>(null);
  // Lo de three vive en un ref: React no tiene que ver nada de eso.
  const mundo = useRef<{
    THREE: Three;
    renderer: T.WebGLRenderer;
    scene: T.Scene;
    camera: T.PerspectiveCamera;
    piezas: T.Group;
    marcas: T.Group;
    casillas: T.Mesh[];
    mats: ReturnType<typeof materiales>;
    geoAgarre: T.BufferGeometry;
    matAgarre: T.Material;
    orbita: { az: number; pol: number; dist: number };
    pintar: () => void;
    animando: { obj: T.Object3D; desde: T.Vector3; hasta: T.Vector3; t0: number } | null;
  } | null>(null);
  const ultimoDibujo = useRef('');
  // La casilla adonde se soltó una pieza arrastrada: esa jugada no se anima (ya se vio).
  const soltadaEn = useRef('');

  // Armar la escena una vez.
  useEffect(() => {
    let vivo = true;
    let limpiar = () => undefined as void;
    cargarThree()
      .then((THREE) => {
        if (!vivo || !caja.current) return;
        const el = caja.current;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        el.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
        scene.add(new THREE.HemisphereLight(0xfff6e8, 0x40302a, 0.9));
        const sol = new THREE.DirectionalLight(0xffffff, 1.6);
        sol.position.set(-5, 11, 6);
        sol.castShadow = true;
        sol.shadow.mapSize.set(2048, 2048);
        const sc = sol.shadow.camera as T.OrthographicCamera;
        sc.left = -6;
        sc.right = 6;
        sc.top = 6;
        sc.bottom = -6;
        sol.shadow.bias = -0.0005;
        scene.add(sol);

        const casillas: T.Mesh[] = armar ? armar(THREE, scene, (b, v) => madera(THREE, b, v)) : [];
        if (!armar) {
          // El tablero: 64 casillas de madera clara y oscura, y un marco.
          const clara = new THREE.MeshStandardMaterial({ map: madera(THREE, '#e8cfa0', '#a8844f'), roughness: 0.55 });
          const oscura = new THREE.MeshStandardMaterial({ map: madera(THREE, '#8a5a34', '#4a2c16'), roughness: 0.55 });
          const geoCasilla = new THREE.BoxGeometry(1, 0.2, 1);
          for (let f = 1; f <= 8; f++)
            for (let c = 0; c < 8; c++) {
              const nombre = COLS[c] + f;
              const m = new THREE.Mesh(geoCasilla, (c + f) % 2 === 1 ? oscura : clara);
              const [x, z] = P(nombre);
              m.position.set(x, -0.1, z);
              m.receiveShadow = true;
              m.userData.casilla = nombre;
              scene.add(m);
              casillas.push(m);
            }
          if (juego === 'damas') {
            // LAS DAMAS, EN UN TABLERO DE TERCIADO PINTADO A MANO (JP, con la foto): los
            // cuadros de verdad quedan invisibles (sirven para tocar) y encima va la pintura.
            const invisible = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
            casillas.forEach((c) => (c.material = invisible));
            const lienzo = document.createElement('canvas');
            lienzo.width = 1024;
            lienzo.height = 1024;
            pintarTableroPrecario(lienzo.getContext('2d')!, 1024);
            const tex = new THREE.CanvasTexture(lienzo);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            const pintura = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
            pintura.rotation.x = -Math.PI / 2;
            pintura.position.y = 0.001;
            pintura.receiveShadow = true;
            scene.add(pintura);
            const base = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.2, 8.1), new THREE.MeshStandardMaterial({ color: 0xb58c58, roughness: 0.8 }));
            base.position.y = -0.1;
            scene.add(base);
            // El marco: cuatro listones de terciado, con su borde levantado.
            const liston = new THREE.MeshStandardMaterial({ map: madera(THREE, '#b98a52', '#7a5530'), roughness: 0.75 });
            const lados: [number, number, number, number][] = [
              [0, -4.35, 8.9, 0.6],
              [0, 4.35, 8.9, 0.6],
              [-4.35, 0, 0.6, 8.1],
              [4.35, 0, 0.6, 8.1],
            ];
            for (const [x, z, w, d] of lados) {
              const l = new THREE.Mesh(new THREE.BoxGeometry(w, 0.32, d), liston);
              l.position.set(x, -0.04, z);
              l.castShadow = true;
              l.receiveShadow = true;
              scene.add(l);
            }
          } else {
            const marco = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 9), new THREE.MeshStandardMaterial({ map: madera(THREE, '#5a3820', '#2e1a0c'), roughness: 0.5 }));
            marco.position.y = -0.16;
            marco.receiveShadow = true;
            scene.add(marco);
          }
        }
        const piezas = new THREE.Group();
        const marcas = new THREE.Group();
        scene.add(piezas, marcas);

        const orbita = { az: 0, pol: vista ? vista.pol : 0.8, dist: vista ? vista.dist : 14.5 };
        const m = {
          THREE,
          renderer,
          scene,
          camera,
          piezas,
          marcas,
          casillas,
          mats: materiales(THREE),
          geoAgarre: new THREE.CylinderGeometry(0.46, 0.46, 1, 12),
          matAgarre: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
          orbita,
          animando: null as null | { obj: T.Object3D; desde: T.Vector3; hasta: T.Vector3; t0: number },
          pintar: () => undefined as void,
        };
        let pedido = 0;
        const cuadro = () => {
          pedido = 0;
          const a = m.animando;
          if (a) {
            const k = Math.min(1, (performance.now() - a.t0) / 280);
            const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            a.obj.position.lerpVectors(a.desde, a.hasta, e);
            a.obj.position.y = Math.sin(Math.PI * e) * 0.35;
            if (k >= 1) m.animando = null;
            else pedido = requestAnimationFrame(cuadro);
          }
          const { az, pol, dist } = orbita;
          camera.position.set(dist * Math.sin(pol) * Math.sin(az), dist * Math.cos(pol), dist * Math.sin(pol) * Math.cos(az));
          camera.lookAt(0.45 * Math.sin(az), 0, 0.45 * Math.cos(az));
          renderer.render(scene, camera);
        };
        m.pintar = () => {
          if (!pedido) pedido = requestAnimationFrame(cuadro);
        };
        mundo.current = m;

        const medir = () => {
          const w = el.clientWidth || 400;
          const h = Math.round(w * 0.86);
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          m.pintar();
        };
        const ro = new ResizeObserver(medir);
        ro.observe(el);
        medir();
        setListo(true);
        limpiar = () => {
          ro.disconnect();
          if (pedido) cancelAnimationFrame(pedido);
          renderer.dispose();
          renderer.domElement.remove();
          mundo.current = null;
        };
      })
      .catch(() => vivo && setError(tr('aj_sin_3d', 'No se pudo cargar el 3D en este navegador.')));
    return () => {
      vivo = false;
      limpiar();
    };
  }, []);

  // El lado desde donde se mira.
  useEffect(() => {
    const m = mundo.current;
    if (!m) return;
    m.orbita.az = abajo === 'w' ? 0 : Math.PI;
    m.pintar();
  }, [abajo, listo]);

  // Las piezas y las marcas, cada vez que cambia algo.
  const clave = JSON.stringify([piezas, estilo, ultima, jaque, sel, puedeMover]);
  useEffect(() => {
    const m = mundo.current;
    if (!m) return;
    const { THREE } = m;
    const dibujo = JSON.stringify([piezas, estilo]);
    const cambiaron = dibujo !== ultimoDibujo.current;
    if (cambiaron) {
      const antes = ultimoDibujo.current;
      ultimoDibujo.current = dibujo;
      m.piezas.clear();
      for (const p of piezas) {
        let mat = p.blanca ? m.mats.blanca : m.mats.negra;
        let g: T.Group;
        if (hacerPieza) g = hacerPieza(THREE, p);
        else if (juego === 'ajedrez') g = piezaAjedrez(THREE, p.t, mat);
        else {
          if (estilo === 'tapas') mat = p.blanca ? m.mats.tapaRoja : m.mats.tapaAzul;
          g = fichaDamas(THREE, p.t === 'd', p.blanca, estilo, mat);
        }
        if (juego === 'ajedrez' && p.t === 'n') g.rotation.y = p.blanca ? Math.PI : 0;
        const [x, z] = P(p.casilla);
        g.position.set(x, 0, z);
        g.userData.casilla = p.casilla;
        // Un cilindro invisible alrededor de la pieza: se agarra tocando cerca, no solo
        // justo encima del dibujo (JP: «me cuesta agarrar la pieza en 3D»).
        const alto = altoDe ? altoDe(p) : juego === 'ajedrez' ? ({ p: 0.75, r: 0.8, n: 0.95, b: 1.0, q: 1.05, k: 1.2 } as Record<string, number>)[p.t] || 0.9 : p.t === 'd' ? 0.5 : 0.3;
        const caja3 = new THREE.Mesh(m.geoAgarre, m.matAgarre);
        caja3.scale.y = alto;
        caja3.position.y = alto / 2;
        g.add(caja3);
        m.piezas.add(g);
      }
      // La última jugada se ve moverse (si no es la primera vez que se dibuja).
      const arrastrada = soltadaEn.current;
      soltadaEn.current = '';
      if (antes && ultima && ultima[1] !== arrastrada) {
        const obj = m.piezas.children.find((o) => o.userData.casilla === ultima[1]);
        if (obj) {
          const [x0, z0] = P(ultima[0]);
          m.animando = { obj, desde: new THREE.Vector3(x0, 0, z0), hasta: obj.position.clone(), t0: performance.now() };
          obj.position.set(x0, 0, z0);
        }
      }
      setSel(null);
    }
    // Marcas: la última jugada, el jaque, la elegida y adónde puede ir.
    m.marcas.clear();
    const plano = (c: string, color: number, op: number, r = armar ? 0.42 : 0.5) => {
      const [x, z] = P(c);
      const geo = r >= 0.5 ? new THREE.PlaneGeometry(1, 1) : new THREE.CircleGeometry(r, 32);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.003, z);
      m.marcas.add(mesh);
    };
    if (ultima) ultima.forEach((c) => plano(c, 0xd8d84a, 0.4));
    if (jaque) plano(jaque, 0xff2a2a, 0.55);
    const elegida = cambiaron ? null : sel;
    if (elegida) {
      plano(elegida, 0x2a8c3a, 0.5);
      destinosDe(elegida).forEach((c) => plano(c, 0x1d6b2b, 0.6, 0.16));
    }
    m.pintar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, listo]);

  // TOCAR, AGARRAR Y GIRAR. Apretar sobre una pieza propia la AGARRA: arrastrándola se
  // lleva a otra casilla (o se la toca y después se toca la casilla). Apretar en cualquier
  // otra parte y arrastrar GIRA el tablero; tocar sin moverse elige la casilla.
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const inicio = useRef<{ x: number; y: number; movio: boolean; pinza: number; pieza: string | null; yaSel: boolean } | null>(null);
  const [sobre, setSobre] = useState(false);
  const rayo = (x: number, y: number) => {
    const m = mundo.current!;
    const r = m.renderer.domElement.getBoundingClientRect();
    const v = new m.THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const ray = new m.THREE.Raycaster();
    ray.setFromCamera(v, m.camera);
    return ray;
  };
  // Lo que hay bajo el dedo, de adelante hacia atrás: primero lo que se ve (una pieza de
  // verdad), después el margen invisible de las piezas, y al final la casilla. Así el
  // margen de una pieza de adelante no le quita el toque a la que se ve detrás.
  const candidatas = (x: number, y: number): string[] => {
    const m = mundo.current;
    if (!m) return [];
    const hits = rayo(x, y).intersectObjects([...m.piezas.children, ...m.casillas], true);
    const casillaDe = (o: T.Object3D | null) => {
      while (o && !o.userData.casilla) o = o.parent;
      return o ? String(o.userData.casilla) : null;
    };
    const vistas: string[] = [];
    const margen: string[] = [];
    const piso: string[] = [];
    for (const h of hits) {
      const c = casillaDe(h.object);
      if (!c) continue;
      const lista = m.casillas.includes(h.object as T.Mesh) ? piso : (h.object as T.Mesh).material === m.matAgarre ? margen : vistas;
      if (!lista.includes(c)) lista.push(c);
    }
    return [...vistas, ...margen, ...piso];
  };
  const casillaEn = (x: number, y: number): string | null => candidatas(x, y)[0] || null;
  // La casilla bajo el dedo sobre el plano del tablero (para soltar la pieza agarrada).
  const casillaDelPlano = (x: number, y: number): { c: string | null; p: T.Vector3 | null } => {
    const m = mundo.current;
    if (!m) return { c: null, p: null };
    const p = new m.THREE.Vector3();
    const ok = rayo(x, y).ray.intersectPlane(new m.THREE.Plane(new m.THREE.Vector3(0, 1, 0), 0), p);
    if (!ok) return { c: null, p: null };
    // La casilla más cercana a donde cae (sirve para cualquier tablero).
    let mejor: string | null = null;
    let dist = 0.7;
    for (const c of m.casillas) {
      const d = Math.hypot(c.position.x - p.x, c.position.z - p.z);
      if (d < dist) {
        dist = d;
        mejor = String(c.userData.casilla);
      }
    }
    return { c: mejor, p };
  };
  const mover = (de: string, a: string) => {
    if (pideCorona && pideCorona(de, a)) setCoronar({ de, a });
    else onMover(de, a);
    setSel(null);
  };
  const tocar = (c: string) => {
    if (!puedeMover) return;
    if (sel && destinosDe(sel).includes(c)) return mover(sel, c);
    setSel(destinosDe(c).length ? (sel === c ? null : c) : null);
  };
  const objetoEn = (c: string) => mundo.current?.piezas.children.find((o) => o.userData.casilla === c) || null;
  const volverASuLugar = (c: string) => {
    const o = objetoEn(c);
    if (!o) return;
    const [x, z] = P(c);
    o.position.set(x, 0, z);
    mundo.current?.pintar();
  };
  const abajoDedo = (e: React.PointerEvent) => {
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const ds = [...dedos.current.values()];
    let pieza: string | null = null;
    const yaSel = !!sel;
    if (ds.length === 1 && puedeMover) {
      const cs = candidatas(e.clientX, e.clientY);
      // Si ya hay una elegida y el toque cae en uno de sus destinos, es para jugar allá.
      const destino = sel ? cs.find((c) => destinosDe(sel).includes(c)) : undefined;
      // Si no, se agarra la primera pieza propia que haya bajo el dedo.
      const propia = destino ? undefined : cs.find((c) => destinosDe(c).length > 0);
      if (propia) {
        pieza = propia;
        setSel(propia);
      }
    }
    inicio.current = {
      x: e.clientX,
      y: e.clientY,
      movio: ds.length > 1,
      pinza: ds.length > 1 ? Math.hypot(ds[0].x - ds[1].x, ds[0].y - ds[1].y) : 0,
      pieza,
      yaSel: yaSel && sel === pieza,
    };
  };
  const moverDedo = (e: React.PointerEvent) => {
    const m = mundo.current;
    const ini = inicio.current;
    const antes = dedos.current.get(e.pointerId);
    if (!m) return;
    if (!ini || !antes) {
      // Sin apretar: la mano se vuelve «agarrar» sobre una pieza que se puede mover.
      if (e.pointerType === 'mouse' && puedeMover) {
        const c = casillaEn(e.clientX, e.clientY);
        const puede = !!c && (destinosDe(c).length > 0 || (!!sel && destinosDe(sel).includes(c)));
        if (puede !== sobre) setSobre(puede);
      }
      return;
    }
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ds = [...dedos.current.values()];
    if (ds.length > 1) {
      const d = Math.hypot(ds[0].x - ds[1].x, ds[0].y - ds[1].y);
      if (ini.pinza) m.orbita.dist = Math.max(8, Math.min(20, m.orbita.dist * (ini.pinza / d)));
      ini.pinza = d;
      ini.movio = true;
      m.pintar();
      return;
    }
    const umbral = e.pointerType === 'touch' ? 12 : 7;
    if (Math.abs(e.clientX - ini.x) + Math.abs(e.clientY - ini.y) > umbral) ini.movio = true;
    if (!ini.movio) return;
    if (ini.pieza) {
      // La pieza agarrada sigue al dedo, un poco levantada.
      const o = objetoEn(ini.pieza);
      const { p } = casillaDelPlano(e.clientX, e.clientY);
      if (o && p) {
        o.position.set(Math.max(-4, Math.min(4, p.x)), 0.35, Math.max(-4, Math.min(4, p.z)));
        m.pintar();
      }
      return;
    }
    m.orbita.az -= (e.clientX - antes.x) * 0.008;
    m.orbita.pol = Math.max(0.2, Math.min(1.3, m.orbita.pol - (e.clientY - antes.y) * 0.006));
    m.pintar();
  };
  const arribaDedo = (e: React.PointerEvent) => {
    dedos.current.delete(e.pointerId);
    const ini = inicio.current;
    if (dedos.current.size === 0) inicio.current = null;
    if (!ini) return;
    if (ini.pieza && ini.movio) {
      // Soltó la pieza agarrada: si cayó en un destino, se juega; si no, vuelve.
      const { c } = casillaDelPlano(e.clientX, e.clientY);
      if (c && c !== ini.pieza && destinosDe(ini.pieza).includes(c)) {
        soltadaEn.current = c;
        mover(ini.pieza, c);
      }
      else volverASuLugar(ini.pieza);
      return;
    }
    if (ini.movio) return;
    if (ini.pieza) {
      // Tocó una pieza propia sin arrastrar: queda elegida (o se suelta si ya lo estaba).
      if (ini.yaSel) setSel(null);
      return;
    }
    const cs = candidatas(e.clientX, e.clientY);
    const c = (sel && cs.find((x) => destinosDe(sel).includes(x))) || cs[0];
    if (c) tocar(c);
  };
  const rueda = (e: React.WheelEvent) => {
    const m = mundo.current;
    if (!m) return;
    m.orbita.dist = Math.max(8, Math.min(20, m.orbita.dist * (e.deltaY > 0 ? 1.08 : 0.93)));
    m.pintar();
  };

  return (
    <div
      className={'t3_caja' + (puedeMover ? ' t3_juega' : '') + (sobre ? ' t3_sobre' : '')}
      ref={caja}
      onPointerDown={abajoDedo}
      onPointerMove={moverDedo}
      onPointerUp={arribaDedo}
      onPointerCancel={(e) => {
        dedos.current.delete(e.pointerId);
        const ini = inicio.current;
        if (ini && ini.pieza) volverASuLugar(ini.pieza);
        inicio.current = null;
      }}
      onPointerLeave={() => sobre && setSobre(false)}
      onWheel={rueda}
    >
      {!listo && !error && <div className="t3_aviso">{tr('aj_cargando_3d', 'Armando el tablero…')}</div>}
      {error && <div className="t3_aviso">{error}</div>}
      {coronar && (
        <div className="aj_coronar" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <span>{tr('aj_coronar', 'Coronar en')}</span>
          {[
            ['q', 'Dama'],
            ['r', 'Torre'],
            ['b', 'Alfil'],
            ['n', 'Caballo'],
          ].map(([t, n]) => (
            <button
              key={t}
              type="button"
              className="t3_corona"
              onClick={() => {
                onMover(coronar.de, coronar.a, t);
                setCoronar(null);
              }}
            >
              {n}
            </button>
          ))}
          <button type="button" className="aj_coronar_no" onClick={() => setCoronar(null)}>
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
