// Okey taşları: 4 renk × 1–13 × 2 kopya + 2 sahte okey = 106 taş.
export const COLORS = ['kirmizi', 'siyah', 'mavi', 'sari'] as const;
export const COLOR_COUNT = 4;
export const MAX_NUM = 13;

export interface Tile {
  id: number;
  /** Renk 0–3. Sahte okeyde anlamsız. */
  c: number;
  /** Sayı 1–13. Sahte okeyde anlamsız. */
  n: number;
  /** Sahte okey: o masadaki okey taşının yerine geçer. */
  fake?: boolean;
}

/** Bir masada hangi taşın okey (joker) olduğu. `wild` kapalıysa (Okeysiz usta) joker sayılmaz. */
export interface Okey {
  c: number;
  n: number;
  wild: boolean;
}

export function buildDeck(mod: { cikan?: number; ek: number[] } = { ek: [] }): Tile[] {
  let deck: Tile[] = [];
  let id = 0;
  for (let copy = 0; copy < 2; copy++)
    for (let c = 0; c < COLOR_COUNT; c++) for (let n = 1; n <= MAX_NUM; n++) deck.push({ id: id++, c, n });
  deck.push({ id: id++, c: 0, n: 0, fake: true }, { id: id++, c: 0, n: 0, fake: true });
  // Deste ürünleri: eklenen sayılar her renkten bir taş getirir, çıkarılan renk en son ayıklanır.
  for (const n of mod.ek) for (let c = 0; c < COLOR_COUNT; c++) deck.push({ id: id++, c, n });
  if (mod.cikan != null) deck = deck.filter((t) => t.fake || t.c !== mod.cikan);
  return deck;
}

/** Gösterge taşının bir üstü okeydir; 13'ün üstü 1. */
export const okeyOf = (gosterge: Tile, wild = true): Okey => ({ c: gosterge.c, n: (gosterge.n % MAX_NUM) + 1, wild });

export const isWild = (t: Tile, okey: Okey): boolean => okey.wild && !t.fake && t.c === okey.c && t.n === okey.n;

/** Taşın masadaki yüzü: sahte okey, okey taşının rengini ve sayısını alır. */
export const face = (t: Tile, okey: Okey): { c: number; n: number } => (t.fake ? { c: okey.c, n: okey.n } : { c: t.c, n: t.n });
