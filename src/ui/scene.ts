// three.js sahnesi: eğik ortografik kamera, çuha, ıstaka tahtası ve "yalnız gerektiğinde çiz" döngüsü.
import * as THREE from 'three';
import { active, advance, setWake } from './tween.ts';
import { clothTexture, rackTexture, shadowTexture } from './textures.ts';

/** Kameranın dikeyden eğimi; taşların ön yüzü bu sayede görünür. */
const TILT = (26 * Math.PI) / 180;
const COS = Math.cos(TILT);
const SIN = Math.sin(TILT);
/** Ekrana sığması gereken en az dünya genişliği ve yüksekliği (birim = taş genişliği). */
const MIN_W = 8.3;
const MIN_H = 15.4;

export interface Scene {
  three: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  /** 1 dünya birimi kaç CSS pikseli. */
  unit: number;
  /** CSS pikseli → çuha üstündeki nokta (z = 0). */
  toWorld(px: number, py: number): { x: number; y: number };
  /** Dünya noktası → CSS pikseli. */
  toScreen(x: number, y: number, z?: number): { x: number; y: number };
  /** Bir sonraki karede çiz. */
  render(): void;
  /** Her çizimden önce çağrılır (pozları ağlara uygulamak için). */
  onFrame(fn: () => void): void;
  onResize(fn: () => void): void;
  setCloth(id: string): void;
  /** Istaka tahtasını verilen dünya dikdörtgenine yerleştirir. */
  placeRack(x: number, y: number, w: number, h: number): void;
  /** Istakayı taş setinin ıstakasıyla değiştirir (desenli setlerde cila ve motif). */
  setRack(skinId: string): void;
  /** Son saniyenin ortalama kare süresi (ms); ölçüm için. */
  frameMs(): number;
}

export function createScene(canvas: HTMLCanvasElement): Scene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const three = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  cam.position.set(0, -30 * SIN, 30 * COS);
  cam.up.set(0, 1, 0);
  cam.lookAt(0, 0, 0);

  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: clothTexture('ortu.cuha') }));
  cloth.position.z = -0.01;
  three.add(cloth);

  const rackShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity: 0.55, depthWrite: false }));
  rackShadow.position.z = 0.002;
  const rack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rackTexture('tas.fildisi'), transparent: true, depthWrite: false }));
  rack.position.z = 0.004;
  rack.renderOrder = 1;
  three.add(rackShadow, rack);

  let w = 1;
  let h = 1;
  let unit = 1;
  let dirty = true;
  let running = false;
  let last = 0;
  let avg = 16.7;
  const frameFns: (() => void)[] = [];
  const resizeFns: (() => void)[] = [];

  const loop = (now: number): void => {
    // Uykudan sonraki ilk karede önceki zaman yok: bir kare say (yoksa animasyonun ilk 50 ms'si atlanır).
    const dt = last ? Math.min(50, now - last) : 16.7;
    last = now;
    avg += (dt - avg) * 0.05;
    // Bir animasyon geri çağrısı hata verse de döngü takılı kalmasın (running true kalır, wake() bir daha uyandırmaz).
    try {
      advance(dt);
      for (const fn of frameFns) fn();
      renderer.render(three, cam);
      dirty = false;
    } finally {
      if (active()) requestAnimationFrame(loop);
      else running = false;
    }
  };
  const wake = (): void => {
    if (running) return;
    running = true;
    last = 0;
    requestAnimationFrame(loop);
  };
  setWake(wake);

  const resize = (): void => {
    w = window.innerWidth;
    h = window.innerHeight;
    unit = Math.min(w / MIN_W, h / MIN_H);
    const ww = w / unit;
    const wh = h / unit;
    cam.left = -ww / 2;
    cam.right = ww / 2;
    cam.top = wh / 2;
    cam.bottom = -wh / 2;
    cam.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    cloth.scale.set(ww * 1.05, (wh / COS) * 1.05, 1);
    document.documentElement.style.setProperty('--u', `${unit}px`);
    for (const fn of resizeFns) fn();
    dirty = true;
    wake();
  };
  window.addEventListener('resize', resize);
  resize();

  // Bağlam geri gelince ya da uygulama öne dönünce tuval boş kalmasın: bir kare iste.
  const redraw = (): void => {
    dirty = true;
    wake();
  };
  canvas.addEventListener('webglcontextrestored', redraw);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && redraw());

  return {
    three,
    renderer,
    get unit() {
      return unit;
    },
    toWorld: (px, py) => ({ x: (px - w / 2) / unit, y: (h / 2 - py) / (unit * COS) }),
    toScreen: (x, y, z = 0) => ({ x: w / 2 + x * unit, y: h / 2 - (y * COS + z * SIN) * unit }),
    render: () => {
      if (!dirty) {
        dirty = true;
        wake();
      }
    },
    onFrame: (fn) => void frameFns.push(fn),
    onResize: (fn) => void resizeFns.push(fn),
    setCloth: (id) => {
      const m = cloth.material;
      m.map?.dispose();
      m.map = clothTexture(id);
      m.needsUpdate = true;
      dirty = true;
      wake();
    },
    setRack: (skinId) => {
      const m = rack.material;
      m.map?.dispose();
      m.map = rackTexture(skinId);
      m.needsUpdate = true;
      dirty = true;
      wake();
    },
    placeRack: (x, y, rw, rh) => {
      rack.position.set(x, y, 0.004);
      rack.scale.set(rw, rh, 1);
      rackShadow.position.set(x + 0.05, y - 0.22, 0.002);
      rackShadow.scale.set(rw * 1.12, rh * 1.25, 1);
      dirty = true;
      wake();
    },
    frameMs: () => avg,
  };
}
