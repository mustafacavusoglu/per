// Oyun dengesi tek yerde. `npm run sim` bu değerlerle bot oynatır.
import type { PerKind } from './per.ts';

export const CFG = {
  rack: 14,
  hands: 4,
  discards: 3,
  /** Bir değiştirmede en çok kaç taş atılır. */
  maxDiscard: 5,
  seats: 5,
  startFis: 0,
  katlar: 8,
  /** Her katın küçük masa hedefi; büyük ve usta masası `masaMult` ile çarpılır. */
  targets: [100, 2000, 6000, 10000, 13000, 17000, 21000, 26000],
  masaMult: [1, 1.5, 2],
  reward: [2, 3, 4],
  rerollCost: 2,
  cayCost: 3,
  shopMudavim: 3,
  shopCay: 2,
};

/** Per taban değerleri ve çayla gelen seviye artışı. Küme 4'lü ve uzun seri ek alır (scoring.ts). */
export const PER_BASE: Record<PerKind, { puan: number; carpan: number; lvPuan: number; lvCarpan: number }> = {
  tek: { puan: 10, carpan: 1, lvPuan: 10, lvCarpan: 1 },
  cift: { puan: 20, carpan: 2, lvPuan: 15, lvCarpan: 1 },
  kume: { puan: 30, carpan: 3, lvPuan: 20, lvCarpan: 2 },
  seri: { puan: 30, carpan: 2, lvPuan: 15, lvCarpan: 2 },
};
