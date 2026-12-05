// Satın alma: mağaza arayüzü, ürünlerin profile işlenmesi, lokumla alım, kuşanma, keyif masası.
import { cosmeticById, DEFAULT_ORTU, DEFAULT_TAS, HOSGELDIN_SAAT, productById, PRODUCTS, UYELIK_MAX_GUN, type Product } from './catalog.ts';
import { today } from './daily.ts';
import type { MetaRun, Profile } from './save.ts';

const DAY = 864e5;

/** Mağaza eklentisi (App Store / Play) bu arayüzü uygular. */
export interface Billing {
  buy(productId: string): Promise<boolean>;
  /** Daha önce alınmış kalıcı ürünlerin id'leri. */
  restore(): Promise<string[]>;
}

/** Yalnız geliştirme: her alım hemen başarılı. */
export class TestBilling implements Billing {
  async buy(): Promise<boolean> {
    return true;
  }
  async restore(): Promise<string[]> {
    return [];
  }
}

export const uyelikActive = (p: Profile, now: number): boolean => p.uyelikBitis > now;

const hosgeldinOpen = (p: Profile, now: number): boolean => now - p.firstSeen < HOSGELDIN_SAAT * 3600e3;

export function canBuy(p: Profile, productId: string, now: number): boolean {
  const pr = productById(productId);
  if (!pr) return false;
  if (pr.tur === 'sureli') return Math.max(0, p.uyelikBitis - now) + pr.gun! * DAY <= UYELIK_MAX_GUN * DAY;
  if (p.bought.includes(pr.id)) return false;
  if (pr.id === 'p.hosgeldin') return hosgeldinOpen(p, now);
  return !(pr.items ?? []).every((i) => p.owned.includes(i));
}

/**
 * Mağazada gösterilecekler. Süreli üyelik satılmıyor: mahkeme 3/3 "yalnız kalıcı satış" dedi (ARGE.md 6. bölüm).
 * ponytail: üyelik kodu duruyor ama mağazada yok; 1.x'te dönerse bitişi cihaz saati değil mağaza belirlemeli.
 */
export const visibleProducts = (p: Profile, now: number): Product[] => PRODUCTS.filter((pr) => pr.tur !== 'sureli' && canBuy(p, pr.id, now));

/** Ödenmiş ürünü profile işler. Süre asla kırpılmaz (sınırı canBuy korur). */
export function grant(p: Profile, productId: string, now: number): void {
  const pr = productById(productId);
  if (!pr) return;
  if (pr.gun) p.uyelikBitis = Math.max(now, p.uyelikBitis) + pr.gun * DAY;
  else if (p.bought.includes(pr.id)) return; // süresiz ürün zaten işlendi: lokum yeniden verilmez
  else p.bought.push(pr.id);
  for (const i of pr.items ?? []) if (!p.owned.includes(i)) p.owned.push(i);
  p.lokum += pr.lokum ?? 0;
}

// ponytail: tek genel kilit, aynı anda tek alım; ürün başına kilit gerekirse Set<string>'e çevrilir.
let buying = false;

/** canBuy → mağaza → grant. Alım sürerken gelen ikinci istek (çift dokunuş) false döner. Çağıran sonra saveProfile çağırır. */
export async function purchase(billing: Billing, p: Profile, productId: string, now: number): Promise<boolean> {
  if (buying || !canBuy(p, productId, now)) return false;
  buying = true;
  try {
    if (!(await billing.buy(productId))) return false;
    grant(p, productId, now);
    return true;
  } finally {
    buying = false;
  }
}

/** Mağazanın bildirdiği kalıcı ürünlerden profilde olmayanları işler; işlenenleri döndürür. */
export async function restorePurchases(billing: Billing, p: Profile, now: number): Promise<string[]> {
  const ids = [...new Set(await billing.restore())].filter((id) => productById(id)?.tur !== 'sureli' && !p.bought.includes(id));
  for (const id of ids) grant(p, id, now);
  return ids;
}

export function buyWithLokum(p: Profile, cosmeticId: string): boolean {
  const c = cosmeticById(cosmeticId);
  if (!c?.lokum || p.owned.includes(c.id) || p.lokum < c.lokum) return false;
  p.lokum -= c.lokum;
  p.owned.push(c.id);
  return true;
}

export function canEquip(p: Profile, cosmeticId: string, now: number): boolean {
  const c = cosmeticById(cosmeticId);
  if (!c) return false;
  return c.id === DEFAULT_TAS || c.id === DEFAULT_ORTU || p.owned.includes(c.id) || (!c.destekci && uyelikActive(p, now));
}

export function equip(p: Profile, cosmeticId: string, now: number): boolean {
  if (!canEquip(p, cosmeticId, now)) return false;
  p.equipped[cosmeticById(cosmeticId)!.kind] = cosmeticId;
  return true;
}

/** Ekrana çizilecek takım: üyelik bitince sahip olunmayan kozmetik varsayılana döner. */
export const equippedNow = (p: Profile, now: number): { tas: string; ortu: string } => ({
  tas: canEquip(p, p.equipped.tas, now) ? p.equipped.tas : DEFAULT_TAS,
  ortu: canEquip(p, p.equipped.ortu, now) ? p.equipped.ortu : DEFAULT_ORTU,
});

/** Üyelik sürerken günde bir keyif masası. */
export const keyifAvailable = (p: Profile, now: number): boolean => uyelikActive(p, now) && p.keyifDay !== today(now);

/** Yeni turu keyif masası olarak işaretler (rekora, açılımlara, görevlere, seriye, lokuma sayılmaz). */
export function startKeyif(p: Profile, run: MetaRun, now: number): boolean {
  if (!keyifAvailable(p, now)) return false;
  p.keyifDay = today(now);
  run.keyif = true;
  return true;
}
