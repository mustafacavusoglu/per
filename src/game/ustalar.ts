// Usta masaları: her katın üçüncü masasında bir kural değişir.
import { CFG } from './config.ts';
import { mudavimById } from './mudavimler.ts';
import { randInt } from './rng.ts';
import type { Run } from './types.ts';

export interface UstaDef {
  id: string;
  /** Masa kurulurken (el, değiştirme, ıstaka, hedef hesaplandıktan sonra) çağrılır. */
  apply(run: Run): void;
}

/** Kurt Usta'nın hedef çarpanı; hedef `tableTarget` içinde hesaplanır ki dükkân da doğru sayıyı göstersin. */
export const KURT = 1.5;

export const USTALAR: UstaDef[] = [
  { id: 'cimri', apply: (r) => void (r.discards = 1) },
  { id: 'aceleci', apply: (r) => void (r.hands -= 2) },
  { id: 'renkkoru', apply: (r) => void (r.rule.deadColor = r.renkler?.[r.kat] ?? randInt(r.rng, 4)) },
  { id: 'okeysiz', apply: (r) => void (r.okey.wild = false) },
  { id: 'dar', apply: (r) => void (r.rack.length = CFG.rack - 4) },
  { id: 'kurt', apply: () => {} },
  // Bozan tek per türüne yaslanan kurguyu hedefler: bu masada her tür yalnız ilk açılışta tam verir.
  { id: 'bozan', apply: (r) => void (r.rule.tekrar = true) },
  { id: 'yorgun', apply: (r) => void (r.rule.uyuyan = priciest(r)) },
];

/** En pahalı iki müdavimin sandalyeleri (eşitlikte soldaki). */
export const priciest = (r: Run): number[] =>
  r.mudavimler
    .map((m, i) => ({ i, cost: mudavimById(m.id).cost }))
    .sort((x, y) => y.cost - x.cost || x.i - y.i)
    .slice(0, 2)
    .map((x) => x.i);

/** Usta açıklamasındaki değişkenin metin anahtarı: Renk Körü'nün rengi. */
export const ustaArgKey = (run: Run, kat: number): string => `renk.${run.renkler?.[kat] ?? run.rule.deadColor ?? 0}`;

export const ustaById = (id: string): UstaDef => USTALAR.find((u) => u.id === id)!;
