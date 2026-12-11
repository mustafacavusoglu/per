// Seçilen taşların hangi peri oluşturduğunu bulur. Arayüzden bağımsız, saf mantık.
import { CFG } from './config.ts';
import { face, isWild, MAX_NUM, type Okey, type Tile } from './tiles.ts';

export type PerKind = 'tek' | 'cift' | 'kume' | 'seri';
export const PER_KINDS: PerKind[] = ['tek', 'cift', 'kume', 'seri'];

export interface Per {
  kind: PerKind;
  len: number;
  /** Her taşın sayıldığı değer; girişle aynı sırada. Okey, yerine geçtiği taşın değerini alır. */
  values: number[];
  /** Her taşın sayıldığı renk; girişle aynı sırada. */
  colors: number[];
  /** Girişteki hangi taşlar okey (joker) olarak kullanıldı. */
  wild: boolean[];
}

/**
 * Seçimin oluşturabildiği bütün perler. Okeyli seçimde her geçerli yorum ayrı bir per olarak döner
 * (küme: okeylerin boş renklere dağılımı; seri: her pencere; iki okeyli çift: her renk × sayı);
 * hangisinin en çok puan verdiğine müdavimlere bakarak `scorePlay` karar verir.
 * Kurallar: tek = 1 taş; çift = aynı renk ve sayıda 2 taş; küme = aynı sayı, farklı renk, 3–4 taş;
 * seri = aynı renk, ardışık, 3 ile CFG.maxPer arası taş (12-13-1 olur, 13-1-2 olmaz).
 */
export function findPers(tiles: Tile[], okey: Okey): Per[] {
  const n = tiles.length;
  if (n === 0) return [];
  const wild = tiles.map((t) => isWild(t, okey));
  const faces = tiles.map((t) => face(t, okey));
  const normals = faces.filter((_, i) => !wild[i]);
  const out: Per[] = [];

  if (n === 1) {
    out.push({ kind: 'tek', len: 1, values: [faces[0]!.n], colors: [faces[0]!.c], wild: [false] });
    return out;
  }

  if (n === 2) {
    const same = normals.length < 2 || (normals[0]!.c === normals[1]!.c && normals[0]!.n === normals[1]!.n);
    if (!same) return out;
    // İki okey: her renk × sayı ayrı yorum.
    const refs = normals.length ? [normals[0]!] : [0, 1, 2, 3].flatMap((c) => Array.from({ length: MAX_NUM }, (_, k) => ({ c, n: k + 1 })));
    for (const ref of refs) out.push({ kind: 'cift', len: 2, values: [ref.n, ref.n], colors: [ref.c, ref.c], wild });
    return out;
  }

  // Küme: aynı sayı, hepsi farklı renk.
  if (n <= 4 && normals.length > 0) {
    const num = normals[0]!.n;
    const colors = new Set(normals.map((f) => f.c));
    if (normals.every((f) => f.n === num) && colors.size === normals.length) {
      // Okeyler boş renklerin her seçimini ayrı yorum olarak alır (okeyler arası sıra puanı değiştirmez).
      const free = [0, 1, 2, 3].filter((c) => !colors.has(c));
      for (const pick of combos(free, n - normals.length)) {
        out.push({ kind: 'kume', len: n, values: faces.map(() => num), colors: faces.map((f, i) => (wild[i] ? pick.shift()! : f.c)), wild });
      }
    }
  }

  // Seri: 1..14 konumlu şeritte (14 = 13'ten sonra gelen 1) n uzunluğundaki her geçerli pencere ayrı yorum.
  if (n <= CFG.maxPer && normals.length > 0 && normals.every((f) => f.c === normals[0]!.c)) {
    const color = normals[0]!.c;
    const seri: Per[] = [];
    for (let start = 1; start + n - 1 <= MAX_NUM + 1; start++) {
      const end = start + n - 1;
      const used = new Set<number>();
      const pos: number[] = new Array(n).fill(0);
      let ok = true;
      for (let i = 0; i < n && ok; i++) {
        if (wild[i]) continue;
        const num = faces[i]!.n;
        const p = num === 1 && (start > 1 || used.has(1)) ? MAX_NUM + 1 : num;
        if (p < start || p > end || used.has(p)) ok = false;
        else {
          used.add(p);
          pos[i] = p;
        }
      }
      if (!ok) continue;
      // Okeyler boş konumları yukarıdan aşağı doldurur.
      const gaps: number[] = [];
      for (let p = end; p >= start; p--) if (!used.has(p)) gaps.push(p);
      for (let i = 0; i < n; i++) if (wild[i]) pos[i] = gaps.shift()!;
      seri.push({ kind: 'seri', len: n, values: pos.map(valueAt), colors: pos.map(() => color), wild });
    }
    // Eşit puanda yüz toplamı büyük olan önde kalsın (eski davranış).
    out.push(...seri.sort((a, b) => sum(b.values) - sum(a.values)));
  }
  return out;
}

const valueAt = (pos: number): number => ((pos - 1) % MAX_NUM) + 1;
const sum = (xs: number[]): number => xs.reduce((a, x) => a + x, 0);
/** `arr` içinden k elemanlı seçimler, sıra korunarak. */
const combos = (arr: number[], k: number): number[][] =>
  k === 0 ? [[]] : arr.flatMap((x, i) => combos(arr.slice(i + 1), k - 1).map((r) => [x, ...r]));
