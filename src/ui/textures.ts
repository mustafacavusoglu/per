// Bütün dokular kodla, tuval üstünde üretilir: çuha, ahşap ıstaka, gölge, taş malzemesi ve taş yüzleri.
import * as THREE from 'three';

export const FONT = '"Rubik Variable", system-ui, sans-serif';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Tekrarlanabilir gürültü (dokular her açılışta aynı çıksın). */
function noise(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) | 0), (s >>> 8) / 16777216);
}

/** Masa örtüleri: [açık, koyu, kare deseni rengi]. */
export const CLOTHS: Record<string, [string, string, string?]> = {
  'ortu.cuha': ['#2a8a57', '#0e4a2d'],
  'ortu.bordo': ['#93283c', '#4a0f1c'],
  'ortu.lacivert': ['#2c4f96', '#11224d'],
  'ortu.kareli': ['#b23a3a', '#6e1f1f', '#f3e6d0'],
  'ortu.usta': ['#1c3d33', '#07140f', '#c9a24a'],
};

export function clothTexture(id: string): THREE.CanvasTexture {
  const [hi, lo, pattern] = CLOTHS[id] ?? CLOTHS['ortu.cuha']!;
  const [c, g] = canvas(512, 1024);
  const grad = g.createRadialGradient(256, 430, 40, 256, 512, 640);
  grad.addColorStop(0, hi);
  grad.addColorStop(1, lo);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 1024);
  if (pattern && id === 'ortu.kareli') {
    g.globalAlpha = 0.16;
    g.fillStyle = pattern;
    for (let i = 0; i < 8; i++) {
      g.fillRect(i * 64 + 16, 0, 32, 1024);
      g.fillRect(0, i * 128 + 32, 512, 64);
    }
    g.globalAlpha = 1;
  }
  if (pattern && id === 'ortu.usta') {
    g.strokeStyle = pattern;
    g.globalAlpha = 0.5;
    g.lineWidth = 3;
    g.strokeRect(22, 30, 468, 964);
    g.lineWidth = 1;
    g.strokeRect(30, 40, 452, 944);
    g.globalAlpha = 1;
  }
  // Çuha tüyü: ince benekler.
  const rnd = noise(7);
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    g.fillRect(rnd() * 512, rnd() * 1024, 1.5, 1.5);
  }
  return tex(c);
}

/** Yumuşak, yuvarlak köşeli gölge lekesi. */
export function shadowTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  g.filter = 'blur(14px)';
  g.fillStyle = '#000';
  g.beginPath();
  g.roundRect(28, 28, 72, 72, 14);
  g.fill();
  if (g.getImageData(64, 64, 1, 1).data[3] === 0) {
    // ponytail: tuval süzgeci olmayan eski WebView'de düz radyal geçişe düş.
    const r = g.createRadialGradient(64, 64, 10, 64, 64, 60);
    r.addColorStop(0, 'rgba(0,0,0,0.9)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }
  return tex(c);
}

// ---------- desenler: desenli taş setleri hem ıstakaya hem taş yüzlerine çizer ----------

/** Balık pulu: alt alta kaydırılmış yarım daireler (ejder derisi). */
function scales(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  for (let row = 0, yy = y; yy < y + h + r; row++, yy += r * 0.75)
    for (let xx = x - r + (row % 2) * r; xx < x + w + r; xx += r * 2) {
      g.beginPath();
      g.arc(xx, yy, r, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
}

/** Tek alev dili: tabanı `by`, ucu `h` yukarıda, `lean` kadar yana yatık. */
function flame(g: CanvasRenderingContext2D, x: number, by: number, w: number, h: number, lean: number): void {
  g.beginPath();
  g.moveTo(x - w / 2, by);
  g.bezierCurveTo(x - w * 0.62, by - h * 0.45, x + lean - w * 0.18, by - h * 0.7, x + lean, by - h);
  g.bezierCurveTo(x + lean * 0.4 + w * 0.12, by - h * 0.62, x + w * 0.66, by - h * 0.4, x + w / 2, by);
  g.closePath();
  g.fill();
}

/** Lale: üç yaprak, sap ve iki yaprak; (x, y) çiçeğin tabanı, `s` boy. */
function tulip(g: CanvasRenderingContext2D, x: number, y: number, s: number, petal: string, leaf: string): void {
  g.save();
  g.translate(x, y);
  g.scale(s / 100, s / 100);
  g.fillStyle = leaf;
  g.strokeStyle = leaf;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(4, 50, 0, 95);
  g.stroke();
  for (const d of [-1, 1]) {
    g.beginPath();
    g.moveTo(0, 88);
    g.quadraticCurveTo(d * 44, 70, d * 40, 30);
    g.quadraticCurveTo(d * 18, 58, 0, 70);
    g.fill();
  }
  g.fillStyle = petal;
  for (const d of [-1, 1]) {
    g.beginPath();
    g.moveTo(0, 4);
    g.bezierCurveTo(d * 40, 2, d * 42, -40, d * 30, -74);
    g.quadraticCurveTo(d * 20, -42, d * 4, -34);
    g.closePath();
    g.fill();
  }
  g.beginPath();
  g.moveTo(0, 6);
  g.bezierCurveTo(-26, -6, -22, -54, 0, -86);
  g.bezierCurveTo(22, -54, 26, -6, 0, 6);
  g.fill();
  g.restore();
}

/** Desenli ıstaka: setin kendi renkli cilası ve motifi; düz setlerde ahşap. */
interface RackLook {
  base: [string, string, string];
  motif: 'ejder' | 'alev' | 'lale';
  /** Motifin ana rengi. */
  ink: string;
  /** Yapay zekâyla çizilmiş ıstaka resmi; yüklenemezse kodla çizilen motife düşülür. */
  img?: string;
  /**
   * Taş yüzü motifi (siyah mürekkep, saydam zemin): taşın rengine boyanıp altta durur, köşelere süs çizilir,
   * rakam üstte düz kalır (iskambil kâğıdı düzeni).
   */
  motifImg?: string;
}

const skinImgs = new Map<string, CanvasImageSource>();
type Loader = (src: string) => Promise<CanvasImageSource>;
const browserLoad: Loader = (src) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  });

/** Desenli setlerin resimlerini yükler. Dokular senkron çizildiği için açılışta bir kez beklenir. */
export async function loadSkinImages(load: Loader = browserLoad): Promise<void> {
  const srcs = Object.values(SKINS).flatMap((s) => [s.rack?.img, s.rack?.motifImg]).filter((x): x is string => !!x);
  await Promise.all(srcs.map((src) => load(src).then((im) => void skinImgs.set(src, im), () => {})));
}
const imgOf = (src?: string): CanvasImageSource | undefined => (src ? skinImgs.get(src) : undefined);

function rackMotif(g: CanvasRenderingContext2D, W: number, H: number, look: RackLook): void {
  if (look.motif === 'ejder') {
    g.strokeStyle = look.ink;
    g.globalAlpha = 0.42;
    g.lineWidth = 2.4;
    scales(g, 0, 0, W, H, 26);
    // Orta şeritte sırtı dikenli ejder gövdesi: dalgalı altın çizgi ve üstünde sivri yüzgeçler.
    g.globalAlpha = 1;
    const mid = H / 2 + 4;
    const yAt = (x: number): number => mid + Math.sin(x / 70) * 9;
    const body = (w: number, col: string): void => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      for (let x = 24; x <= W - 24; x += 8) g.lineTo(x, yAt(x));
      g.stroke();
    };
    // Sırt yüzgeçleri gövdenin arkasında kalır.
    g.fillStyle = look.ink;
    for (let x = 44; x < W - 30; x += 30) {
      g.beginPath();
      g.moveTo(x - 10, yAt(x - 10) - 4);
      g.lineTo(x + 8, yAt(x) - 22);
      g.lineTo(x + 10, yAt(x + 10) - 4);
      g.fill();
    }
    body(18, '#5a3608');
    body(12, look.ink);
    // Karın pulları: gövde boyunca kısa koyu çentikler.
    g.strokeStyle = '#7a4a10';
    g.lineWidth = 2;
    for (let x = 30; x < W - 30; x += 12) {
      g.beginPath();
      g.arc(x, yAt(x) - 3, 6, 0.2 * Math.PI, 0.8 * Math.PI);
      g.stroke();
    }
  } else if (look.motif === 'alev') {
    const rnd = noise(11);
    g.globalCompositeOperation = 'lighter';
    // Üç kat alev: kırmızı geniş, turuncu orta, sarı ince; alttan ve orta şeritten yükselir.
    const layers: [string, number, number][] = [
      ['rgba(255,40,0,0.55)', 46, 1],
      ['rgba(255,120,0,0.55)', 32, 0.75],
      ['rgba(255,210,60,0.6)', 18, 0.5],
    ];
    for (const by of [H - 4, H / 2 + 14]) {
      const tall = by > H / 2 + 20 ? 1 : 0.55;
      // Orta şeritteki alev, taşların arasında göz almasın diye daha sönük.
      g.globalAlpha = by > H / 2 + 20 ? 1 : 0.5;
      for (const [col, w, k] of layers) {
        const gr = g.createLinearGradient(0, by, 0, by - 170 * tall);
        gr.addColorStop(0, col);
        gr.addColorStop(1, 'rgba(255,160,0,0)');
        g.fillStyle = gr;
        for (let x = 0; x < W + w; x += w * 0.8) flame(g, x + rnd() * 10, by, w, (60 + rnd() * 120) * tall * k + 20, (rnd() - 0.5) * 26);
      }
    }
    g.globalAlpha = 1;
    // Kıvılcımlar.
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(255,${160 + rnd() * 90},60,${0.3 + rnd() * 0.6})`;
      g.beginPath();
      g.arc(rnd() * W, rnd() * H, 1 + rnd() * 2.4, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  } else {
    // Çini gibi sıralı laleler; her sıra yarım adım kayar.
    g.globalAlpha = 0.8;
    for (let row = 0, y = 92; y < H + 80; row++, y += 108)
      for (let x = (row % 2) * 64 - 10; x < W + 64; x += 128) tulip(g, x, y, 58, look.ink, '#4f8a5a');
    g.globalAlpha = 1;
  }
  g.globalAlpha = 1;
}

/** Istaka tuvali: damarlı tahta (ya da setin cilası ve motifi), iki oyuk, pahlı kenar. */
function rackCanvas(skinId: string): HTMLCanvasElement {
  const look = SKINS[skinId]?.rack;
  const W = 1024;
  const H = 440;
  const [c, g] = canvas(W, H);
  g.beginPath();
  g.roundRect(4, 4, W - 8, H - 8, 34);
  g.clip();
  const [b0, b1, b2] = look?.base ?? ['#b9783f', '#9a5f2c', '#6f3f1a'];
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, b0);
  base.addColorStop(0.5, b1);
  base.addColorStop(1, b2);
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  const rnd = noise(3);
  // Desenli ıstakada damar yerine resim (yoksa kodla çizilen motif).
  const art = imgOf(look?.img);
  if (art) g.drawImage(art, 0, 0, W, H);
  else if (look) rackMotif(g, W, H, look);
  for (let i = 0; i < (look ? 0 : 150); i++) {
    const y = rnd() * H;
    const amp = 2 + rnd() * 5;
    const ph = rnd() * 6;
    g.strokeStyle = rnd() > 0.4 ? `rgba(60,28,8,${0.05 + rnd() * 0.12})` : `rgba(255,214,160,${0.04 + rnd() * 0.07})`;
    g.lineWidth = 0.6 + rnd() * 1.8;
    g.beginPath();
    for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x / 140 + ph) * amp);
    g.stroke();
  }
  // İki oyuk: taşların oturduğu koyu yataklar.
  for (const y of [34, H / 2 + 8]) {
    const gh = H / 2 - 44;
    const gr = g.createLinearGradient(0, y, 0, y + gh);
    gr.addColorStop(0, 'rgba(30,12,2,0.62)');
    gr.addColorStop(0.18, 'rgba(48,22,6,0.34)');
    gr.addColorStop(1, 'rgba(48,22,6,0.2)');
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(26, y, W - 52, gh, 18);
    g.fill();
    g.strokeStyle = 'rgba(255,220,170,0.22)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(40, y + gh + 1);
    g.lineTo(W - 40, y + gh + 1);
    g.stroke();
  }
  // Pah: üst kenar ışık, alt kenar gölge.
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,225,180,0.4)';
  g.beginPath();
  g.roundRect(7, 7, W - 14, H - 14, 31);
  g.stroke();
  const edge = g.createLinearGradient(0, H - 40, 0, H);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = edge;
  g.fillRect(0, H - 40, W, 40);
  if (look && !art) {
    // Altın kenar çizgisi: desenli ıstakayı ahşaptan ayırır.
    g.strokeStyle = look.ink;
    g.globalAlpha = 0.8;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(14, 14, W - 28, H - 28, 26);
    g.stroke();
    g.globalAlpha = 1;
  }
  return c;
}

export const rackTexture = (skinId: string): THREE.CanvasTexture => tex(rackCanvas(skinId));

const previews = new Map<string, string>();
/** Mağaza önizlemesi: setin ıstakası küçük bir resim olarak (önbellekli). */
export function rackPreview(skinId: string): string {
  if (!previews.has(skinId)) {
    const [c, g] = canvas(160, 110);
    g.drawImage(rackCanvas(skinId), 0, 0, 1024, 440, -20, 0, 256, 110);
    previews.set(skinId, c.toDataURL());
  }
  return previews.get(skinId)!;
}

export interface TileSkin {
  /** Taş gövdesi: [parlak, orta, gölge]. */
  body: [string, string, string];
  /** Rakam renkleri: kırmızı, siyah, mavi, sarı. */
  ink: [string, string, string, string];
  /** Sedef gibi yanardöner yüzeyler için ikinci ışık rengi. */
  sheen?: string;
  /** Mermer damarı rengi. */
  vein?: string;
  /** Desenli set: ıstakanın cilası ve motifi. Taş yüzlerine de aynı motif hafifçe çizilir. */
  rack?: RackLook;
}

/** Desenli setin resmi (Vite derlemede dosya adını kendisi çözer). */
const art = (name: string, ext = 'jpg'): string => new URL(`./skins/${name}.${ext}`, import.meta.url).href;

export const SKINS: Record<string, TileSkin> = {
  'tas.fildisi': { body: ['#fffaf0', '#efe3c8', '#a8946a'], ink: ['#d0312b', '#26262b', '#2463cf', '#d4940c'] },
  'tas.sedef': { body: ['#ffffff', '#e9e6f2', '#9b93b8'], ink: ['#cf2f5b', '#2b2a3a', '#2b62d6', '#c98a12'], sheen: '#bfe9ff' },
  'tas.abanoz': { body: ['#6b635c', '#2f2a27', '#0e0c0b'], ink: ['#ff6b5e', '#f1ead9', '#6ea8ff', '#ffc94a'] },
  'tas.mermer': { body: ['#ffffff', '#eceef0', '#9aa1a8'], ink: ['#c92a2a', '#22252a', '#1f5fc4', '#c88a0a'], vein: 'rgba(110,120,135,0.35)' },
  'tas.usta': { body: ['#3f7d63', '#1d4a3a', '#082017'], ink: ['#ff8a7a', '#f6efe0', '#8cc0ff', '#f4c95d'] },
  'tas.ejder': {
    body: ['#fffaf0', '#efe3c8', '#a8946a'],
    ink: ['#c8261f', '#1f1f24', '#1f5cc4', '#c98a06'],
    rack: { base: ['#8a1a16', '#560c0a', '#2a0504'], motif: 'ejder', ink: '#e8b85a', img: art('ejder-istaka'), motifImg: art('ejder-motif', 'png') },
  },
  'tas.alev': {
    body: ['#fff8ec', '#f2dfc2', '#b08c5c'],
    ink: ['#cf2a14', '#221a16', '#1d5ad0', '#d07f00'],
    sheen: '#ffb46b',
    rack: { base: ['#2e1a12', '#170b07', '#050202'], motif: 'alev', ink: '#ff9a2e', img: art('alev-istaka'), motifImg: art('alev-motif', 'png') },
  },
  'tas.lale': {
    body: ['#fffafb', '#f6e2e7', '#b88a96'],
    ink: ['#c8203a', '#2b1f2a', '#2457c9', '#b87400'],
    sheen: '#ffd6e6',
    rack: { base: ['#f4afc4', '#dc7896', '#a9466a'], motif: 'lale', ink: '#b8326a', img: art('lale-istaka'), motifImg: art('lale-motif', 'png') },
  },
};

/** Matcap: taşın ışığını tek bir küre resmi belirler; ışık hesabı yok, çok ucuz. */
export function matcapTexture(skin: TileSkin): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = skin.body[2];
  g.fillRect(0, 0, 256, 256);
  const r = g.createRadialGradient(108, 70, 6, 128, 128, 150);
  r.addColorStop(0, skin.body[0]);
  r.addColorStop(0.5, skin.body[1]);
  r.addColorStop(1, skin.body[2]);
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  // Alttan sıcak yansıma: çuhadan dönen ışık kenarları canlandırır.
  const rim = g.createRadialGradient(150, 236, 4, 150, 236, 90);
  rim.addColorStop(0, skin.sheen ?? 'rgba(255,236,200,0.55)');
  rim.addColorStop(1, 'rgba(255,236,200,0)');
  g.globalAlpha = skin.sheen ? 0.6 : 1;
  g.fillStyle = rim;
  g.fillRect(0, 0, 256, 256);
  g.globalAlpha = 1;
  return tex(c);
}

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 8;
const CW = 160;
const CH = 220;
/** Atlas hücreleri: 0–51 renk×sayı, 52 sahte okey, 53 okey çerçevesi, 54–56 P E R harfleri. */
export const CELL = { fake: 52, frame: 53, letters: 54 };
export const cellOf = (color: number, num: number): number => color * 13 + (num - 1);

/** Bütün taş yüzleri tek dokuda. Rubik yüklendikten sonra çağrılmalı. */
export function faceAtlas(skin: TileSkin): THREE.CanvasTexture {
  const [c, g] = canvas(CW * ATLAS_COLS, CH * ATLAS_ROWS);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const dark = skin.body[1] < '#8'; // koyu gövdede kabartma ışığı ters çalışır
  const at = (i: number, draw: (x: number, y: number) => void): void => draw((i % ATLAS_COLS) * CW, Math.floor(i / ATLAS_COLS) * CH);

  /** Oyulmuş (letterpress) çizim: önce alt-sağa ışık, sonra üst-sola gölge, en üstte mürekkep. */
  const engraved = (ink: string, paint: (dx: number, dy: number) => void): void => {
    g.fillStyle = g.strokeStyle = dark ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.85)';
    paint(1.6, 1.8);
    g.fillStyle = g.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.22)';
    paint(-1, -1.2);
    g.fillStyle = g.strokeStyle = ink;
    paint(0, 0);
  };

  const veins = (x: number, y: number, seed: number): void => {
    if (!skin.vein) return;
    const rnd = noise(seed);
    g.strokeStyle = skin.vein;
    for (let k = 0; k < 3; k++) {
      g.lineWidth = 0.8 + rnd() * 1.6;
      g.beginPath();
      let px = x + rnd() * CW;
      let py = y;
      g.moveTo(px, py);
      while (py < y + CH) {
        px += (rnd() - 0.5) * 46;
        py += 20 + rnd() * 30;
        g.lineTo(px, py);
      }
      g.stroke();
    }
  };

  /** Desenli setin motifi taş yüzünde: rakamın okunmasını bozmayacak kadar soluk, çoğu kenarlarda. */
  const motif = (x: number, y: number, seed: number): void => {
    const look = skin.rack;
    if (!look) return;
    g.save();
    g.beginPath();
    g.roundRect(x + 6, y + 6, CW - 12, CH - 12, 18);
    g.clip();
    if (look.motif === 'ejder') {
      g.strokeStyle = look.ink;
      g.globalAlpha = 0.22;
      g.lineWidth = 2;
      scales(g, x, y, CW, CH, 16);
    } else if (look.motif === 'alev') {
      const rnd = noise(seed);
      const gr = g.createLinearGradient(0, y + CH, 0, y + CH - 120);
      gr.addColorStop(0, 'rgba(255,90,0,0.5)');
      gr.addColorStop(1, 'rgba(255,160,0,0)');
      g.fillStyle = gr;
      for (let k = 0; k < 6; k++) flame(g, x + 6 + k * 30 + rnd() * 8, y + CH, 34, 50 + rnd() * 60, (rnd() - 0.5) * 16);
    } else {
      g.globalAlpha = 0.55;
      tulip(g, x + 26, y + 42, 26, look.ink, 'rgba(120,150,90,0.9)');
      tulip(g, x + CW - 26, y + 42, 26, look.ink, 'rgba(120,150,90,0.9)');
    }
    g.restore();
  };

  // İskambil düzeni: motif yüklendiyse taşın rengine boyanıp altta durur, köşelere süs çizilir, rakam üstte küçülür.
  const kMotif = imgOf(skin.rack?.motifImg) as HTMLCanvasElement | undefined;
  /** Siyah mürekkep çizimini verilen renge boyar (saydamlık korunur). */
  const tint = (im: HTMLCanvasElement, color: string): HTMLCanvasElement => {
    const [tc, tg] = canvas(im.width, im.height);
    tg.drawImage(im, 0, 0);
    tg.globalCompositeOperation = 'source-in';
    tg.fillStyle = color;
    tg.fillRect(0, 0, im.width, im.height);
    return tc;
  };
  const kartlar = kMotif ? skin.ink.map((ink) => tint(kMotif, ink)) : null;
  const isik = kMotif ? tint(kMotif, dark ? '#000' : '#fff') : null;
  /** Köşe süsü: iki kola kıvrılan çizgi ve küçük karo. Sol üst için çizilir, diğer köşelere aynalanır. */
  const kose = (): void => {
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    for (const swap of [false, true]) {
      g.save();
      if (swap) g.transform(0, 1, 1, 0, 0, 0); // köşegene göre aynala: iki kol simetrik
      g.beginPath();
      g.moveTo(5, 24);
      g.bezierCurveTo(5, 9, 9, 5, 26, 5);
      g.bezierCurveTo(36, 5, 40, 12, 35, 17);
      g.bezierCurveTo(31, 21, 26, 17, 29, 13);
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.moveTo(16, 10);
    g.lineTo(22, 16);
    g.lineTo(16, 22);
    g.lineTo(10, 16);
    g.closePath();
    g.fill();
  };
  /** Kart yüzü: dört köşede süs, altta motif; kabartma için önce açık bir gölge. */
  const kart = (x: number, y: number, color: number): void => {
    const ink = skin.ink[color]!;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const)
      engraved(ink, (dx, dy) => {
        g.save();
        g.translate((sx > 0 ? x + 9 : x + CW - 9) + dx, (sy > 0 ? y + 9 : y + CH - 9) + dy);
        g.scale(sx, sy);
        kose();
        g.restore();
      });
    const m = kartlar![color]!;
    const [bx, by, bw, bh] = [x + 16, y + 98, CW - 32, 108];
    const k = Math.min(bw / m.width, bh / m.height);
    const [mw, mh] = [m.width * k, m.height * k];
    const [mx, my] = [bx + (bw - mw) / 2, by + (bh - mh) / 2];
    g.globalAlpha = dark ? 0.4 : 0.8;
    g.drawImage(isik!, mx + 1.4, my + 1.6, mw, mh);
    g.globalAlpha = 1;
    g.drawImage(m, mx, my, mw, mh);
  };

  for (let color = 0; color < 4; color++)
    for (let n = 1; n <= 13; n++)
      at(cellOf(color, n), (x, y) => {
        const ink = skin.ink[color]!;
        if (kartlar) {
          kart(x, y, color);
          g.font = `800 ${n > 9 ? 76 : 88}px ${FONT}`;
          engraved(ink, (dx, dy) => g.fillText(String(n), x + CW / 2 + dx, y + 58 + dy));
          return;
        }
        veins(x, y, color * 13 + n);
        motif(x, y, color * 13 + n);
        g.font = `800 ${n > 9 ? 104 : 124}px ${FONT}`;
        engraved(ink, (dx, dy) => g.fillText(String(n), x + CW / 2 + dx, y + 88 + dy));
        // Rakamın altındaki boncuk: gerçek okey taşlarındaki küçük işaret.
        g.lineWidth = 7;
        engraved(ink, (dx, dy) => {
          g.beginPath();
          g.arc(x + CW / 2 + dx, y + 174 + dy, 13, 0, Math.PI * 2);
          g.stroke();
        });
      });

  at(CELL.fake, (x, y) => {
    veins(x, y, 99);
    motif(x, y, 99);
    engraved(skin.ink[3], (dx, dy) => {
      g.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 - Math.PI / 2;
        const r = k % 2 ? 22 : 50;
        g.lineTo(x + CW / 2 + dx + Math.cos(a) * r, y + 100 + dy + Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
    });
    g.fillStyle = skin.body[1];
    g.beginPath();
    g.arc(x + CW / 2, y + 100, 11, 0, Math.PI * 2);
    g.fill();
  });

  at(CELL.frame, (x, y) => {
    const gr = g.createLinearGradient(x, y, x + CW, y + CH);
    gr.addColorStop(0, '#fff3c4');
    gr.addColorStop(0.5, '#f4b93b');
    gr.addColorStop(1, '#b97a12');
    g.strokeStyle = gr;
    g.lineWidth = 12;
    g.beginPath();
    g.roundRect(x + 9, y + 9, CW - 18, CH - 18, 20);
    g.stroke();
  });

  'PER'.split('').forEach((ch, k) =>
    at(CELL.letters + k, (x, y) => {
      g.font = `800 132px ${FONT}`;
      engraved(skin.ink[[0, 1, 2][k]!]!, (dx, dy) => g.fillText(ch, x + CW / 2 + dx, y + CH / 2 + 6 + dy));
    }),
  );

  const t = tex(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
