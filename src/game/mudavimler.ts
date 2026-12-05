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
  v: [10],
  tile: (c) => (c.color === color ? { carpan: 10 } : undefined),
});

export const MUDAVIMLER: MudavimDef[] = [
  { id: 'cayci', cost: 4, icon: 'coffee', hue: 20, v: [8], hand: () => ({ carpan: 8 }) },
  { id: 'simitci', cost: 3, icon: 'circle-notch', hue: 35, v: [3], tableEnd: () => 3 },
  colorFan('narci', 0, 'drop', 355),
  colorFan('komurcu', 1, 'fire', 240),
  colorFan('balikci', 2, 'fish', 205),
  colorFan('limoncu', 3, 'sun', 48),
  { id: 'makinist', cost: 5, icon: 'train', hue: 160, v: [50], tile: (c) => (c.per.kind === 'seri' ? { puan: 50 } : undefined) },
  { id: 'ikizler', cost: 6, icon: 'users', hue: 300, v: [2], hand: (c) => (c.per.kind === 'cift' ? { x: 2 } : undefined) },
  { id: 'bricci', cost: 5, icon: 'cards', hue: 270, v: [12], hand: (c) => (c.per.kind === 'kume' ? { carpan: 12 } : undefined) },
  { id: 'tekci', cost: 4, icon: 'number-circle-one', hue: 25, v: [25], tile: (c) => (c.value % 2 === 1 ? { puan: 25 } : undefined) },
  { id: 'tavlaci', cost: 4, icon: 'dice-five', hue: 50, v: [50], tile: (c) => (c.value === 5 || c.value === 6 ? { puan: 50 } : undefined) },
  { id: 'muhasebeci', cost: 5, icon: 'calculator', hue: 190, v: [5], hand: (c) => ({ carpan: 5 * c.run.discards }) },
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
  { id: 'asik', cost: 7, icon: 'music-notes', hue: 330, v: [4, 3], hand: (c) => (c.per.kind === 'seri' && c.per.len >= 4 ? { x: 3 } : undefined) },
  { id: 'yanci', cost: 6, icon: 'eye', hue: 100, v: [1], hand: (c) => ({ carpan: 1 * c.rackLeft }) },
  { id: 'comert', cost: 5, icon: 'hand-coins', hue: 50, v: [3], tableEnd: (r) => 3 * r.hands },
  { id: 'falci', cost: 7, icon: 'moon-stars', hue: 255, v: [2], tableStart: (r) => void (r.discards += 2) },
  { id: 'garson', cost: 11, icon: 'bell-simple', hue: 5, v: [1], tableStart: (r) => void (r.hands += 1) },
  { id: 'yedici', cost: 6, icon: 'clover', hue: 125, v: [1.5], tile: (c) => (c.value === 7 ? { x: 1.5 } : undefined) },
  { id: 'koleksiyoncu', cost: 5, icon: 'palette', hue: 180, v: [4], hand: (c) => ({ carpan: 4 * new Set(c.per.colors).size }) },
  { id: 'radyo', cost: 5, icon: 'radio', hue: 25, v: [5], hand: (c) => (c.run.discardsUsed > 0 ? { carpan: 5 * c.run.discardsUsed } : undefined), counter: (_i, r) => 5 * r.discardsUsed },
  { id: 'kasa', cost: 5, icon: 'vault', hue: 60, v: [1, 4], hand: (c) => (c.run.fis >= 4 ? { carpan: Math.floor(c.run.fis / 4) } : undefined), counter: (_i, r) => Math.floor(r.fis / 4) },
  { id: 'boncuk', cost: 3, icon: 'eye-closed', hue: 215, v: [], tile: (c) => (c.i === 0 ? { puan: c.value } : undefined) },
  { id: 'patron', cost: 9, icon: 'crown', hue: 42, v: [1.3], hand: () => ({ x: 1.3 }) },
];

const BY_ID = new Map(MUDAVIMLER.map((m) => [m.id, m]));
export const mudavimById = (id: string): MudavimDef => BY_ID.get(id)!;
