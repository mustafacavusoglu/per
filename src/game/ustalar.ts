// Usta masaları: her katın üçüncü masasında bir kural değişir.
import { CFG } from './config.ts';
import { randInt } from './rng.ts';
import type { Run } from './types.ts';

export interface UstaDef {
  id: string;
  /** Masa kurulurken (el, değiştirme, ıstaka, hedef hesaplandıktan sonra) çağrılır. */
  apply(run: Run): void;
}

export const USTALAR: UstaDef[] = [
  { id: 'cimri', apply: (r) => void (r.discards = 1) },
  { id: 'aceleci', apply: (r) => void (r.hands -= 1) },
  { id: 'renkkoru', apply: (r) => void (r.rule.deadColor = randInt(r.rng, 4)) },
  { id: 'okeysiz', apply: (r) => void (r.okey.wild = false) },
  { id: 'dar', apply: (r) => void (r.rack.length = CFG.rack - 3) },
  { id: 'kurt', apply: (r) => void (r.target = Math.round(r.target * 1.4)) },
  { id: 'seridusmani', apply: (r) => void (r.rule.halfKind = 'seri') },
  { id: 'kumedusmani', apply: (r) => void (r.rule.halfKind = 'kume') },
];

export const ustaById = (id: string): UstaDef => USTALAR.find((u) => u.id === id)!;
