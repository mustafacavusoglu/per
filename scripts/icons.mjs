// Phosphor (MIT) simgelerinden yalnız kullanılanları src/ui/icons.ts dosyasına çıkarır.
// Yeni simge gerekince adı NAMES'e ekle ve `node scripts/icons.mjs` çalıştır.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const NAMES = [
  // müdavimler
  'coffee', 'circle-notch', 'drop', 'fire', 'fish', 'sun', 'train', 'users', 'cards', 'number-circle-one', 'dice-five',
  'calculator', 'wind', 'newspaper', 'notebook', 'star', 'music-notes', 'eye', 'hand-coins', 'moon-stars', 'bell-simple',
  'clover', 'palette', 'radio', 'vault', 'eye-closed', 'crown',
  // arayüz
  'gear', 'storefront', 'books', 'flame', 'calendar-check', 'coins', 'arrows-clockwise', 'x', 'check', 'lock', 'play',
  'house', 'speaker-high', 'speaker-slash', 'vibrate', 'translate', 'trophy', 'info', 'gift', 'medal', 'seal-check',
  'cube', 'question', 'hand-tap', 'target', 'sparkle', 'shield-check', 'arrow-right', 'pause', 'lightning', 'prohibit',
  'hourglass', 'scissors', 'arrows-in', 'chart-line-down', 'rainbow', 'eyeglasses', 'tea-bag',
];

const { icons } = createRequire(import.meta.url)('@iconify-json/ph/icons.json');
const lines = NAMES.map((n) => {
  const body = icons[`${n}-fill`]?.body;
  if (!body) throw new Error(`simge yok: ${n}-fill`);
  return `  '${n}': '${body.replace(/'/g, "\\'")}',`;
});
writeFileSync(
  new URL('../src/ui/icons.ts', import.meta.url),
  `// ÜRETİLMİŞ DOSYA — scripts/icons.mjs. Phosphor Icons (MIT), dolgu ağırlığı, 256×256 kutu.\nconst BODY: Record<string, string> = {\n${lines.join('\n')}\n};\n\n/** Satır içi SVG metni; renk \`currentColor\`. */\nexport const icon = (name: string, size = 20): string =>\n  \`<svg class="ic" width="\${size}" height="\${size}" viewBox="0 0 256 256" aria-hidden="true">\${BODY[name] ?? ''}</svg>\`;\n`,
);
console.log(`${NAMES.length} simge yazıldı`);
