// Öğretici için: ıstakadaki en çok puan veren seri ya da kümeyi bulur (okey kullanmadan, basit tarama).
import { preview } from './run.ts';
import { face, isWild } from './tiles.ts';
import type { Run } from './types.ts';

/** Istakada tekten büyük bir per (çift, küme, seri) var mı? Yoksa oyuncu taş çekebilir. */
export function hasPer(run: Run): boolean {
  const tiles = run.rack.filter((t) => !!t);
  // Okey her taşla çift olur.
  if (tiles.some((t) => isWild(t, run.okey))) return true;
  const keys = tiles.map((t) => {
    const f = face(t, run.okey);
    return `${f.c}:${f.n}`;
  });
  return new Set(keys).size < keys.length || bestSlots(run).length > 0;
}

export function bestSlots(run: Run): number[] {
  const cands: number[][] = [];
  const slotsOf = new Map<string, number>();
  run.rack.forEach((t, i) => t && !t.fake && !slotsOf.has(`${t.c}:${t.n}`) && slotsOf.set(`${t.c}:${t.n}`, i));
  for (let c = 0; c < 4; c++)
    for (let a = 1; a <= 11; a++) {
      const seq: number[] = [];
      for (let n = a; n <= 13 && slotsOf.has(`${c}:${n}`); n++) {
        seq.push(slotsOf.get(`${c}:${n}`)!);
        if (seq.length >= 3) cands.push([...seq]);
      }
    }
  for (let n = 1; n <= 13; n++) {
    const set = [0, 1, 2, 3].filter((c) => slotsOf.has(`${c}:${n}`)).map((c) => slotsOf.get(`${c}:${n}`)!);
    if (set.length >= 3) cands.push(set);
  }
  let best: number[] = [];
  let bestScore = 0;
  for (const c of cands) {
    const s = preview(run, c)?.total ?? 0;
    if (s > bestScore) [best, bestScore] = [c, s];
  }
  return best;
}
