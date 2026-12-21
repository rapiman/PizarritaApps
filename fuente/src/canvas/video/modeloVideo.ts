// UN MODELO 3D COMO CLIP DE VIDEO (2026-09-29; JP: «para los objetos 3d siempre hubiera una sola
// cámara… 2 sí»). La cámara es la del modelo: la vista con que se abre (la que se fija en el visor)
// y, si está puesto a girar solo, gira igual que en la pizarrita. Si el archivo trae animación, se
// reproduce en bucle. El fondo es transparente: flota sobre lo de abajo.
//
// La vista previa lo dibuja en vivo (un lienzo WebGL por clip). Para el video de verdad se dibuja
// cuadro a cuadro en el navegador y se sube como una animación de dibujos (`c_000.png`…), que el
// servidor ya sabe armar (Montaje::dibujoAnimado).

import type * as T from 'three';
import { cargarThree } from '../juegos/Tablero3D';
import { abrirArchivo, cargarCargadores, extensionDe, liberar, limitar, FOV, VUELTA, VISTA_INICIAL, azBalanceo } from '../juegos/Modelo3D';
import type { ModeloClip } from './montajeVideo';

export class EscenaModelo {
  readonly canvas: HTMLCanvasElement;
  readonly listo: Promise<void>;
  cfg: ModeloClip;
  private renderer: T.WebGLRenderer | null = null;
  private scene: T.Scene | null = null;
  private camera: T.PerspectiveCamera | null = null;
  private radio = 1;
  private mixer: T.AnimationMixer | null = null;
  private obj: T.Object3D | null = null;
  private ambiente: T.Texture | null = null;
  private cerrado = false;

  constructor(url: string, cfg: ModeloClip, paraGuardar = false) {
    this.canvas = document.createElement('canvas');
    this.cfg = cfg;
    this.listo = this.cargar(url, paraGuardar);
  }

  private async cargar(url: string, paraGuardar: boolean): Promise<void> {
    const [THREE, C] = await Promise.all([cargarThree(), cargarCargadores()]);
    const { obj, clips } = await abrirArchivo(THREE, C, url);
    if (this.cerrado) {
      liberar(obj);
      return;
    }
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, preserveDrawingBuffer: paraGuardar });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const ext = extensionDe(url);
    if (ext === 'glb' || ext === 'gltf') {
      const pmrem = new THREE.PMREMGenerator(renderer);
      this.ambiente = pmrem.fromScene(new C.RoomEnvironment(), 0.04).texture;
      scene.environment = this.ambiente;
      pmrem.dispose();
    }
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 200);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x5a5048, 0.6));
    const luz = new THREE.DirectionalLight(0xffffff, 1.4);
    luz.position.set(2, 3, 4);
    camera.add(luz);
    scene.add(camera);
    // Al medio y a un tamaño parejo, como en el visor de la pizarrita.
    const caja3 = new THREE.Box3().setFromObject(obj);
    const centro = caja3.getCenter(new THREE.Vector3());
    const tam = caja3.getSize(new THREE.Vector3());
    const mayor = Math.max(tam.x, tam.y, tam.z) || 1;
    obj.position.sub(centro);
    const pivote = new THREE.Group();
    pivote.add(obj);
    pivote.scale.setScalar(2 / mayor);
    scene.add(pivote);
    this.radio = Math.max(0.5, tam.length() / mayor);
    if (clips.length > 0) {
      const mixer = new THREE.AnimationMixer(obj);
      const clip = clips.find((c) => c.name === this.cfg.animacion) || clips[0];
      const a = mixer.clipAction(clip);
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.play();
      this.mixer = mixer;
    }
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.obj = obj;
  }

  get cargado(): boolean {
    return !!this.renderer;
  }

  /** El cuadro del segundo `tl` del clip, de `w` × `h` píxeles. */
  pintar(tl: number, w: number, h: number): void {
    const renderer = this.renderer;
    const camera = this.camera;
    if (!renderer || !camera || !this.scene || w < 2 || h < 2) return;
    if (this.canvas.width !== Math.round(w) || this.canvas.height !== Math.round(h)) renderer.setSize(Math.round(w), Math.round(h), false);
    camera.aspect = w / h;
    const v = limitar(this.cfg.vista || VISTA_INICIAL);
    const az = this.cfg.balanceo ? azBalanceo(v.az, tl) : v.az + (this.cfg.gira ? tl * VUELTA : 0);
    if (this.mixer) this.mixer.setTime(Math.max(0, tl));
    const dist = ((this.radio / Math.sin(((FOV / 2) * Math.PI) / 180)) * 0.62) / v.zoom;
    camera.position.set(dist * Math.sin(v.pol) * Math.sin(az), dist * Math.cos(v.pol), dist * Math.sin(v.pol) * Math.cos(az));
    camera.near = Math.max(0.01, dist / 100);
    camera.far = dist * 10 + 10;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 0, 0);
    renderer.render(this.scene, camera);
  }

  cerrar(): void {
    this.cerrado = true;
    this.mixer?.stopAllAction();
    if (this.obj) liberar(this.obj);
    this.ambiente?.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
    this.renderer = null;
    this.canvas.remove();
  }
}
