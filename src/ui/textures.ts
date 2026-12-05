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

/** Ahşap ıstaka: damarlı tahta, iki oyuk, pahlı kenar. */
export function rackTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 440;
  const [c, g] = canvas(W, H);
  g.beginPath();
  g.roundRect(4, 4, W - 8, H - 8, 34);
  g.clip();
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#b9783f');
  base.addColorStop(0.5, '#9a5f2c');
  base.addColorStop(1, '#6f3f1a');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  const rnd = noise(3);
  for (let i = 0; i < 150; i++) {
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
  return tex(c);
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
}

export const SKINS: Record<string, TileSkin> = {
  'tas.fildisi': { body: ['#fffaf0', '#efe3c8', '#a8946a'], ink: ['#d0312b', '#26262b', '#2463cf', '#d4940c'] },
  'tas.sedef': { body: ['#ffffff', '#e9e6f2', '#9b93b8'], ink: ['#cf2f5b', '#2b2a3a', '#2b62d6', '#c98a12'], sheen: '#bfe9ff' },
  'tas.abanoz': { body: ['#6b635c', '#2f2a27', '#0e0c0b'], ink: ['#ff6b5e', '#f1ead9', '#6ea8ff', '#ffc94a'] },
  'tas.mermer': { body: ['#ffffff', '#eceef0', '#9aa1a8'], ink: ['#c92a2a', '#22252a', '#1f5fc4', '#c88a0a'], vein: 'rgba(110,120,135,0.35)' },
  'tas.usta': { body: ['#3f7d63', '#1d4a3a', '#082017'], ink: ['#ff8a7a', '#f6efe0', '#8cc0ff', '#f4c95d'] },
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

  for (let color = 0; color < 4; color++)
    for (let n = 1; n <= 13; n++)
      at(cellOf(color, n), (x, y) => {
        veins(x, y, color * 13 + n);
        const ink = skin.ink[color]!;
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
