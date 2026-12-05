// Tam ekran 2B parçacık tuvali: WebGL sahnesinin üstünde, DOM arayüzünün altında, dokunmayı geçirir.
// Parçacıklar typed array havuzunda (600); kare içinde nesne/dizi oluşturulmaz; döngü yalnız canlı parçacık varken döner.

const MAX = 600;
const SPARK = 1;
const RING = 2;
const CONFETTI = 3;
const COIN = 4;
const TAU = Math.PI * 2;
const GOLD = '#f4c95d';
const GOLD_RIM = '#b07d1e';
const CONFETTI_COLORS = ['#d83a34', '#2a2a2e', '#2f6fdb', '#e0a21a', GOLD];
const COIN_FLIGHT = 0.6; // sn
const COIN_FADE = 0.12; // sn

export function createFx(parent: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.className = 'fx-canvas';
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  parent.appendChild(canvas);
  const g = canvas.getContext('2d');

  const kind = new Uint8Array(MAX);
  const col = new Uint8Array(MAX);
  const px = new Float32Array(MAX);
  const py = new Float32Array(MAX);
  const vx = new Float32Array(MAX);
  const vy = new Float32Array(MAX);
  const ax = new Float32Array(MAX); // parametre: madeni para başlangıcı / konfeti takla evresi
  const ay = new Float32Array(MAX); // parametre: madeni para başlangıcı / konfeti takla hızı
  const bx = new Float32Array(MAX); // madeni para varışı
  const by = new Float32Array(MAX);
  const age = new Float32Array(MAX); // eksi = gecikme
  const life = new Float32Array(MAX);
  const size = new Float32Array(MAX);
  const rot = new Float32Array(MAX);
  const vrot = new Float32Array(MAX);

  // Renk tablosu (string'ler yalnız yayım anında eklenir).
  const colors: string[] = [];
  const colorIdx = new Map<string, number>();
  function colorId(c: string): number {
    let i = colorIdx.get(c);
    if (i === undefined) {
      if (colors.length >= 255) return 0; // ponytail: tablo dolarsa ilk renk; 255 farklı renk beklenmiyor
      i = colors.length;
      colors.push(c);
      colorIdx.set(c, i);
    }
    return i;
  }
  // 'lighter' karışımında koyu renk görünmez: siyah taş kıvılcımı gümüşe döner.
  function sparkColor(c: string): number {
    const m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) {
      const n = parseInt(m[1], 16);
      const lum = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
      if (lum < 0.25) return colorId('#c9d0dc');
    }
    return colorId(c);
  }
  CONFETTI_COLORS.forEach(colorId); // ilk 5 indeks konfeti renkleri
  const goldId = colorId(GOLD);
  const sparkleId = colorId('#fff4d6');

  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => mq?.matches ?? false;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let raf = 0;
  let last = 0;
  let alive = 0;
  let cursor = 0;

  function resize(): void {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  function slot(): number {
    for (let n = 0; n < MAX; n++) {
      const i = (cursor + n) % MAX;
      if (kind[i] === 0) {
        cursor = (i + 1) % MAX;
        alive++;
        return i;
      }
    }
    return -1; // havuz dolu: yeni parçacık düşer
  }

  function kick(): void {
    if (raf || !g || alive === 0) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function update(dt: number): void {
    const drag = Math.exp(-3 * dt);
    const airDrag = Math.exp(-1.0 * dt);
    for (let i = 0; i < MAX; i++) {
      const k = kind[i];
      if (k === 0) continue;
      age[i] += dt;
      if (age[i] >= life[i]) {
        kind[i] = 0;
        alive--;
        continue;
      }
      if (age[i] < 0) continue;
      if (k === SPARK) {
        vx[i] *= drag;
        vy[i] = vy[i] * drag + 900 * dt;
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
      } else if (k === CONFETTI) {
        vy[i] = vy[i] * airDrag + 700 * dt;
        px[i] += (vx[i] + Math.sin(age[i] * 3 + ax[i]) * 40) * dt;
        py[i] += vy[i] * dt;
        rot[i] += vrot[i] * dt;
      } else if (k === COIN) {
        const t = Math.min(age[i] / COIN_FLIGHT, 1);
        const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
        const u = 1 - e;
        // İkinci derece Bezier: başlangıç (ax,ay), denetim (vx,vy), varış (bx,by).
        px[i] = u * u * ax[i] + 2 * u * e * vx[i] + e * e * bx[i];
        py[i] = u * u * ay[i] + 2 * u * e * vy[i] + e * e * by[i];
        rot[i] += vrot[i] * dt;
      }
    }
  }

  function draw(): void {
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    // 1. geçiş: normal karışım (konfeti, madeni para)
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < MAX; i++) {
      const k = kind[i];
      if (k !== CONFETTI && k !== COIN) continue;
      if (age[i] < 0) continue;
      if (k === CONFETTI) {
        const rem = life[i] - age[i];
        g.globalAlpha = rem < 0.3 ? rem / 0.3 : 1;
        const c = Math.cos(rot[i]);
        const s = Math.sin(rot[i]);
        const f = Math.cos(ax[i] + age[i] * ay[i]); // takla: genişlik daralıp açılır
        g.setTransform(dpr * c * f, dpr * s * f, -dpr * s, dpr * c, dpr * px[i], dpr * py[i]);
        g.fillStyle = colors[col[i]];
        g.fillRect(-size[i] * 0.5, -size[i] * 0.3, size[i], size[i] * 0.6);
      } else {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const rem = life[i] - age[i];
        const fade = rem < COIN_FADE ? rem / COIN_FADE : 1;
        g.globalAlpha = fade;
        const r = size[i] * (0.6 + 0.4 * fade);
        const rx = r * Math.abs(Math.cos(rot[i])) + 0.8;
        g.beginPath();
        g.ellipse(px[i], py[i], rx, r, 0, 0, TAU);
        g.fillStyle = GOLD;
        g.fill();
        g.lineWidth = 1.2;
        g.strokeStyle = GOLD_RIM;
        g.stroke();
      }
    }

    // 2. geçiş: toplamalı karışım (kıvılcım, halka)
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let i = 0; i < MAX; i++) {
      const k = kind[i];
      if (k !== SPARK && k !== RING) continue;
      if (age[i] < 0) continue;
      const p = age[i] / life[i];
      g.globalAlpha = 1 - p;
      g.strokeStyle = colors[col[i]];
      g.beginPath();
      if (k === SPARK) {
        g.lineWidth = size[i];
        g.moveTo(px[i], py[i]);
        g.lineTo(px[i] - vx[i] * 0.03, py[i] - vy[i] * 0.03);
      } else {
        const e = 1 - (1 - p) * (1 - p) * (1 - p);
        g.lineWidth = 1 + 5 * (1 - p);
        g.arc(px[i], py[i], 6 + e * size[i], 0, TAU);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  function frame(t: number): void {
    let dt = (t - last) / 1000;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    last = t;
    update(dt);
    if (alive > 0) {
      draw();
      raf = requestAnimationFrame(frame);
    } else {
      raf = 0;
      if (g) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  }

  return {
    burst(x: number, y: number, color: string, count = 14): void {
      const n = reduced() ? Math.ceil(count / 2) : count;
      const cid = sparkColor(color);
      for (let j = 0; j < n; j++) {
        const i = slot();
        if (i < 0) break;
        const a = Math.random() * TAU;
        const sp = 120 + Math.random() * 260;
        kind[i] = SPARK;
        col[i] = j % 3 === 0 ? sparkleId : cid;
        px[i] = x;
        py[i] = y;
        vx[i] = Math.cos(a) * sp;
        vy[i] = Math.sin(a) * sp - 80;
        age[i] = 0;
        life[i] = 0.35 + Math.random() * 0.3;
        size[i] = 1.5 + Math.random() * 1.8;
      }
      kick();
    },

    ring(x: number, y: number, color: string): void {
      const n = reduced() ? 1 : 2;
      for (let j = 0; j < n; j++) {
        const i = slot();
        if (i < 0) break;
        kind[i] = RING;
        col[i] = j === 0 ? sparkColor(color) : sparkleId;
        px[i] = x;
        py[i] = y;
        age[i] = j === 0 ? 0 : -0.07; // ikinci, ince ve gecikmeli halka
        life[i] = j === 0 ? 0.5 : 0.4;
        size[i] = j === 0 ? 70 : 48;
      }
      kick();
    },

    confetti(): void {
      if (reduced()) return;
      for (let j = 0; j < 140; j++) {
        const i = slot();
        if (i < 0) break;
        kind[i] = CONFETTI;
        col[i] = j % 5;
        px[i] = Math.random() * W;
        py[i] = -10 - Math.random() * H * 0.25;
        vx[i] = (Math.random() - 0.5) * 80;
        vy[i] = 150 + Math.random() * 150;
        ax[i] = Math.random() * TAU;
        ay[i] = 5 + Math.random() * 7;
        rot[i] = Math.random() * TAU;
        vrot[i] = (Math.random() - 0.5) * 8;
        age[i] = -Math.random() * 0.25;
        life[i] = 1.3 + Math.random() * 0.3;
        size[i] = 7 + Math.random() * 5;
      }
      kick();
    },

    coins(x0: number, y0: number, x1: number, y1: number, n: number): void {
      const count = reduced() ? Math.ceil(n / 2) : n;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      for (let j = 0; j < count; j++) {
        const i = slot();
        if (i < 0) break;
        kind[i] = COIN;
        col[i] = goldId;
        // Denetim noktası: orta noktadan dik yönde, yukarı yay çizecek tarafa sapmış.
        const bend = (0.25 + Math.random() * 0.25) * len * (dx >= 0 ? -1 : 1);
        ax[i] = x0 + (Math.random() - 0.5) * 16;
        ay[i] = y0 + (Math.random() - 0.5) * 16;
        bx[i] = x1;
        by[i] = y1;
        vx[i] = x0 + dx * 0.5 + (-dy / len) * bend;
        vy[i] = y0 + dy * 0.5 + (dx / len) * bend;
        px[i] = ax[i];
        py[i] = ay[i];
        rot[i] = Math.random() * TAU;
        vrot[i] = 10 + Math.random() * 6;
        age[i] = -j * 0.045;
        life[i] = COIN_FLIGHT + COIN_FADE;
        size[i] = 5 + Math.random() * 1.5;
      }
      kick();
    },

    shake(el: HTMLElement, strength = 6): void {
      if (reduced() || typeof el.animate !== 'function') return;
      const s = Math.max(1, Math.min(strength, 24));
      const duration = 120 + (s / 24) * 100; // 120–220 ms
      const kf: Keyframe[] = [];
      for (let j = 0; j <= 6; j++) {
        const damp = 1 - j / 6;
        const sign = j % 2 ? -1 : 1;
        const x = j === 6 ? 0 : sign * s * damp * (0.6 + Math.random() * 0.4);
        const y = j === 6 ? 0 : (Math.random() - 0.5) * s * damp * 0.6;
        kf.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });
      }
      try {
        el.animate(kf, { duration, easing: 'linear', composite: 'add' });
      } catch {
        /* yut */
      }
    },

    resize,

    destroy(): void {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      kind.fill(0);
      alive = 0;
      window.removeEventListener('resize', resize);
      canvas.remove();
    },
  };
}
