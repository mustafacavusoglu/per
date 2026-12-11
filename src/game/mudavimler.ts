// Müdavimler: masana oturan kahvehane sakinleri. Her biri puanlamayı bir kuralla değiştirir.
// Adlar ve açıklamalar i18n'de (mud.<id>.ad / mud.<id>.ne); buradaki sayılar açıklamaya `v` ile girer.
import type { Per } from './per.ts';
import type { Tile } from './tiles.ts';
import type { Effect, MudavimInst, Run } from './types.ts';

export interface TileCtx {
  per: Per;
  /** Perdeki taşın sırası. */
  i: number;
  value: number;
  color: number;
  wild: boolean;
  run: Run;
  inst: MudavimInst;
}

export interface HandCtx {
  per: Per;
  tiles: Tile[];
  run: Run;
  inst: MudavimInst;
  /** Per açıldıktan sonra ıstakada kalan taş sayısı. */
  rackLeft: number;
}

export interface MudavimDef {
  id: string;
  cost: number;
  /** Phosphor simge adı (src/ui/icons.ts). */
  icon: string;
  /** Amblem rengi (HSL ton). */
  hue: number;
  /** Açıklamadaki sayılar. */
  v: number[];
  /** Puanlanan her taş için. */
  tile?(c: TileCtx): Effect | undefined;
  /** Taşlardan sonra, el için. */
  hand?(c: HandCtx): Effect | undefined;
  /** Masa kurulurken (ek el, ek değiştirme). */
  tableStart?(run: Run): void;
  /** Per açıldıktan sonra (puan hesaplandıktan sonra); sayaç artırabilir. */
  after?(per: Per, inst: MudavimInst): void;
  /** Masa geçilince; ek fiş döndürür, sayaç artırabilir. */
  tableEnd?(run: Run, inst: MudavimInst): number;
  /** Kartta gösterilecek güncel sayaç. */
  counter?(inst: MudavimInst, run: Run): number;
}

const colorFan = (id: string, color: number, icon: string, hue: number): MudavimDef => ({
  id,
  cost: 5,
  icon,
  hue,
  v: [3],
  tile: (c) => (c.color === color ? { carpan: 3 } : undefined),
});

export const MUDAVIMLER: MudavimDef[] = [
  { id: 'cayci', cost: 4, icon: 'coffee', hue: 20, v: [4], hand: () => ({ carpan: 4 }) },
  { id: 'simitci', cost: 3, icon: 'circle-notch', hue: 35, v: [3], tableEnd: () => 3 },
  colorFan('narci', 0, 'drop', 355),
  colorFan('komurcu', 1, 'fire', 240),
  colorFan('balikci', 2, 'fish', 205),
  colorFan('limoncu', 3, 'sun', 48),
  { id: 'makinist', cost: 5, icon: 'train', hue: 160, v: [40], tile: (c) => (c.per.kind === 'seri' ? { puan: 40 } : undefined) },
  { id: 'ikizler', cost: 6, icon: 'users', hue: 300, v: [1.5], hand: (c) => (c.per.kind === 'cift' ? { x: 1.5 } : undefined) },
  { id: 'bricci', cost: 5, icon: 'cards', hue: 270, v: [6], hand: (c) => (c.per.kind === 'kume' ? { carpan: 6 } : undefined) },
  { id: 'tekci', cost: 4, icon: 'number-circle-one', hue: 25, v: [25], tile: (c) => (c.value % 2 === 1 ? { puan: 25 } : undefined) },
  { id: 'tavlaci', cost: 4, icon: 'dice-five', hue: 50, v: [50], tile: (c) => (c.value === 5 || c.value === 6 ? { puan: 50 } : undefined) },
  // Muhasebeci kalan hakkı değil yapılan değiştirmeyi sayar: Falcı ya da ikramla bedava değiştirme çıkmaz.
  { id: 'muhasebeci', cost: 5, icon: 'calculator', hue: 190, v: [8, 4], hand: (c) => (c.run.discardsUsed < 2 ? { carpan: 8 - 4 * c.run.discardsUsed } : undefined), counter: (_i, r) => Math.max(0, 8 - 4 * r.discardsUsed) },
  { id: 'nargileci', cost: 6, icon: 'wind', hue: 280, v: [2], hand: (c) => (c.run.hands === 1 ? { x: 2 } : undefined) },
  { id: 'gazeteci', cost: 4, icon: 'newspaper', hue: 210, v: [100], hand: (c) => (c.run.handsPlayed === 0 ? { puan: 100 } : undefined) },
  {
    id: 'defter',
    cost: 10,
    icon: 'notebook',
    hue: 140,
    v: [2],
    hand: (c) => (c.inst.n > 0 ? { carpan: 2 * c.inst.n } : undefined),
    tableEnd: (_r, inst) => ((inst.n += 1), 0),
    counter: (inst) => 2 * inst.n,
  },
  { id: 'usta', cost: 6, icon: 'star', hue: 45, v: [2], hand: (c) => (c.per.wild.some(Boolean) ? { x: 2 } : undefined) },
  { id: 'asik', cost: 7, icon: 'music-notes', hue: 330, v: [4, 2], hand: (c) => (c.per.kind === 'seri' && c.per.len >= 4 ? { x: 2 } : undefined) },
  { id: 'yanci', cost: 6, icon: 'eye', hue: 100, v: [1], hand: (c) => ({ carpan: 1 * c.rackLeft }) },
  { id: 'comert', cost: 5, icon: 'hand-coins', hue: 50, v: [3], tableEnd: (r) => 3 * r.hands },
  { id: 'falci', cost: 5, icon: 'moon-stars', hue: 255, v: [1], tableStart: (r) => void (r.discards += 1) },
  { id: 'garson', cost: 11, icon: 'bell-simple', hue: 5, v: [1], tableStart: (r) => void (r.hands += 1) },
  { id: 'yedici', cost: 6, icon: 'clover', hue: 125, v: [1.5], tile: (c) => (c.value === 7 ? { x: 1.5 } : undefined) },
  { id: 'koleksiyoncu', cost: 5, icon: 'palette', hue: 180, v: [2], hand: (c) => ({ carpan: 2 * new Set(c.per.colors).size }) },
  // Radyo taş sayar, hak değil; sayaç her elden sonra sıfırlanır (run.ts play): her ele ayrı değiştirme ister.
  { id: 'radyo', cost: 5, icon: 'radio', hue: 25, v: [1, 10], hand: (c) => (c.run.degisenTas ? { carpan: Math.min(10, c.run.degisenTas) } : undefined), counter: (_i, r) => Math.min(10, r.degisenTas ?? 0) },
  { id: 'kasa', cost: 5, icon: 'vault', hue: 60, v: [1, 4], hand: (c) => (c.run.fis >= 4 ? { carpan: Math.floor(c.run.fis / 4) } : undefined), counter: (_i, r) => Math.floor(r.fis / 4) },
  { id: 'boncuk', cost: 3, icon: 'eye-closed', hue: 215, v: [], tile: (c) => (c.i === 0 ? { puan: c.value } : undefined) },
  { id: 'emekli', cost: 6, icon: 'eyeglasses', hue: 150, v: [1.5], hand: (c) => (c.per.kind === 'kume' && c.per.len === 4 ? { x: 1.5 } : undefined) },
  { id: 'berber', cost: 6, icon: 'scissors', hue: 320, v: [3, 1.5], hand: (c) => (c.per.len === 3 ? { x: 1.5 } : undefined) },
  // Büyüyen müdavimler: açılan her küme / seri kalıcı +1 çarpan biriktirir.
  { id: 'hafiz', cost: 7, icon: 'books', hue: 95, v: [1], after: (per, inst) => void (per.kind === 'kume' && inst.n++), hand: (c) => (c.inst.n > 0 ? { carpan: c.inst.n } : undefined), counter: (inst) => inst.n },
  { id: 'konduktor', cost: 7, icon: 'seal-check', hue: 15, v: [1], after: (per, inst) => void (per.kind === 'seri' && inst.n++), hand: (c) => (c.inst.n > 0 ? { carpan: c.inst.n } : undefined), counter: (inst) => inst.n },
  { id: 'patron', cost: 9, icon: 'crown', hue: 42, v: [1.3], hand: () => ({ x: 1.3 }) },
];

const BY_ID = new Map(MUDAVIMLER.map((m) => [m.id, m]));
export const mudavimById = (id: string): MudavimDef => BY_ID.get(id)!;
