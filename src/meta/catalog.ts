// Kozmetikler ve gerçek para ürünleri (yalnız veri). Adlar i18n'de: cos.<id>, prod.<id>.
// Kural: gerçek parayla alınan hiçbir şey puanı, fişi, müdavimi ya da açılımları etkilemez.

export interface Cosmetic {
  id: string;
  kind: 'tas' | 'ortu';
  /** Lokum fiyatı; yoksa lokumla alınmaz. */
  lokum?: number;
  /** Tek başına satış fiyatı; yoksa tek başına satılmaz. */
  tl?: number;
  usd?: number;
  /** Yalnız Destekçi Paketi'yle gelir; üyelikle kuşanılmaz. */
  destekci?: boolean;
}

export const DEFAULT_TAS = 'tas.fildisi';
export const DEFAULT_ORTU = 'ortu.cuha';

export const COSMETICS: Cosmetic[] = [
  { id: DEFAULT_TAS, kind: 'tas' },
  { id: 'tas.sedef', kind: 'tas', lokum: 600, tl: 59.99, usd: 1.99 },
  { id: 'tas.abanoz', kind: 'tas', lokum: 600, tl: 59.99, usd: 1.99 },
  { id: 'tas.mermer', kind: 'tas', lokum: 900, tl: 59.99, usd: 1.99 },
  { id: 'tas.usta', kind: 'tas', destekci: true },
  // Desenli setler: ıstakası da setle değişir.
  { id: 'tas.ejder', kind: 'tas', lokum: 1200, tl: 59.99, usd: 1.99 },
  { id: 'tas.alev', kind: 'tas', lokum: 1200, tl: 59.99, usd: 1.99 },
  { id: 'tas.lale', kind: 'tas', lokum: 1200, tl: 59.99, usd: 1.99 },
  { id: DEFAULT_ORTU, kind: 'ortu' },
  { id: 'ortu.bordo', kind: 'ortu', lokum: 300, tl: 29.99, usd: 0.99 },
  { id: 'ortu.lacivert', kind: 'ortu', lokum: 300, tl: 29.99, usd: 0.99 },
  { id: 'ortu.kareli', kind: 'ortu', lokum: 450, tl: 29.99, usd: 0.99 },
  { id: 'ortu.usta', kind: 'ortu', destekci: true },
];

export const cosmeticById = (id: string): Cosmetic | undefined => COSMETICS.find((c) => c.id === id);

export const ROZET_DESTEKCI = 'rozet.destekci';

export interface Product {
  id: string;
  tur: 'kalici' | 'sureli' | 'tekSefer';
  tl: number;
  usd: number;
  /** Süreli ürünlerde üyelik günü. */
  gun?: number;
  /** Verdiği kozmetikler (ve rozet). */
  items?: string[];
  lokum?: number;
}

export const HOSGELDIN_SAAT = 72;
/** Üyelikte kalan + alınan süre bu sınırı geçemez. */
export const UYELIK_MAX_GUN = 60;

export const PRODUCTS: Product[] = [
  { id: 'p.hosgeldin', tur: 'tekSefer', tl: 59.99, usd: 0.99, items: ['tas.sedef'], lokum: 300 },
  { id: 'p.uyelik7', tur: 'sureli', tl: 29.99, usd: 0.99, gun: 7 },
  { id: 'p.uyelik30', tur: 'sureli', tl: 99.99, usd: 2.99, gun: 30 },
  { id: 'p.destekci', tur: 'kalici', tl: 199.99, usd: 3.99, items: ['tas.usta', 'ortu.usta', ROZET_DESTEKCI] },
  // Tek tek kozmetikler: p.<kozmetik id>, ör. p.tas.sedef.
  ...COSMETICS.filter((c) => c.tl).map((c): Product => ({ id: `p.${c.id}`, tur: 'kalici', tl: c.tl!, usd: c.usd!, items: [c.id] })),
];

export const productById = (id: string): Product | undefined => PRODUCTS.find((p) => p.id === id);
