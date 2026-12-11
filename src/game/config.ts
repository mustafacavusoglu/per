// Oyun dengesi tek yerde. `npm run sim` bu değerlerle bot oynatır.
import type { PerKind } from './per.ts';

export const CFG = {
  rack: 14,
  hands: 4,
  discards: 3,
  /** Bir değiştirmede en çok kaç taş atılır. */
  maxDiscard: 5,
  /** Bir perde en çok kaç taş açılır: uzun seri, taş başına etkilerle puanı patlatmasın. */
  maxPer: 5,
  seats: 5,
  startFis: 0,
  katlar: 8,
  /**
   * Her katın küçük masa hedefi (+ sondaki, 8. katın masalarını uzatmak için). Büyük ve usta masası
   * bir sonraki katın hedefine doğru eşit oranlı adımlarla çıkar: hedef masadan masaya hiç gerilemez.
   */
  targets: [750, 3200, 8000, 14000, 20000, 26500, 33500, 40500, 47500],
  reward: [2, 3, 4],
  /** Masa geçilince kullanılmayan her değiştirme hakkının fişi: taş çevirmenin bir bedeli olsun. */
  rewardDegis: 1,
  rerollCost: 2,
  /** Çayın taban fiyatı; her seviye 1 fiş pahalanır (run.ts cayCost). */
  cayCost: 3,
  /** Deste ürünü (bir rengi çıkar ya da bir sayıdan dört taş ekle); tur boyunca kalıcı. */
  desteCost: 6,
  shopMudavim: 3,
  shopCay: 2,
  /** Tur başında bedava seçilecek müdavim sayısı ve bu tekliflerin en yüksek fiyatı. */
  teklif: 3,
  teklifMaxCost: 5,
  /** İkram: yalnız sıradaki masada geçerli ek hak. Her dükkânda birer kez alınır. */
  ikram: { el: { cost: 6, n: 1 }, degis: { cost: 4, n: 2 } },
  /** Turda alınan her ikram sonrakilerin fiyatını bu kadar artırır. */
  ikramArtis: 2,
  /**
   * Taş çekme: ıstakada çift, küme ya da seri yokken desteden ıstakaya bir taş eklenir. Puan düşmez (skor yalnız artar);
   * bedeli masa ödülünden fiş. Sınır olmasa oyuncu iyi taşı avlar.
   */
  cek: { max: 2, fis: 1 },
  /** Süreli tur: masa başına süre, her açılan perin eklediği süre, kalan sürenin fişe çevrilme adımı (ms). */
  sure: { ms: 90_000, perMs: 5_000, fisMs: 10_000 },
};

/** Per taban değerleri ve çayla gelen seviye artışı. Küme 4'lü ve uzun seri ek alır (scoring.ts). */
export const PER_BASE: Record<PerKind, { puan: number; carpan: number; lvPuan: number; lvCarpan: number }> = {
  tek: { puan: 10, carpan: 1, lvPuan: 10, lvCarpan: 1 },
  cift: { puan: 20, carpan: 2, lvPuan: 15, lvCarpan: 1 },
  kume: { puan: 30, carpan: 3, lvPuan: 20, lvCarpan: 2 },
  seri: { puan: 30, carpan: 3, lvPuan: 15, lvCarpan: 2 },
};
