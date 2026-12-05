// Bir turun akışı: masa kur → per aç / taş değiştir → ödül → dükkân → sonraki masa.
// Bütün işlevler `run` nesnesini yerinde değiştirir; nesne düz JSON olduğu için her adımda kaydedilebilir.
import { CFG } from './config.ts';
import { mudavimById } from './mudavimler.ts';
import { PER_KINDS, type PerKind } from './per.ts';
import { randInt, shuffle } from './rng.ts';
import { scorePlay } from './scoring.ts';
import { buildDeck, okeyOf, type Tile } from './tiles.ts';
import type { Reward, Run, ScoreResult } from './types.ts';
import { USTALAR, ustaById } from './ustalar.ts';

export function newRun(seed: number, pool: string[], daily?: string): Run {
  const rng = { s: seed | 0 };
  const run: Run = {
    v: 1,
    seed,
    rng,
    daily,
    pool,
    kat: 0,
    masa: 0,
    phase: 'masa',
    bosses: shuffle(rng, USTALAR.map((u) => u.id)).slice(0, CFG.katlar),
    deck: [],
    rack: [],
    gosterge: { id: -1, c: 0, n: 1 },
    okey: { c: 0, n: 2, wild: true },
    rule: {},
    hands: 0,
    discards: 0,
    handsPlayed: 0,
    discardsUsed: 0,
    score: 0,
    target: 0,
    fis: CFG.startFis,
    mudavimler: [],
    levels: { tek: 0, cift: 0, kume: 0, seri: 0 },
    shop: null,
    stats: { plays: { tek: 0, cift: 0, kume: 0, seri: 0 }, bestHand: 0, longestSeri: 0, tables: 0, wildsPlayed: 0, discards: 0 },
  };
  startTable(run);
  return run;
}

export const isUstaMasasi = (run: Run): boolean => run.masa === 2;
export const currentUsta = (run: Run): string | null => (isUstaMasasi(run) ? run.bosses[run.kat]! : null);
export const sellValue = (id: string): number => Math.floor(mudavimById(id).cost / 2);

export function startTable(run: Run): void {
  const deck = shuffle(run.rng, buildDeck());
  run.gosterge = deck.splice(deck.findIndex((t) => !t.fake), 1)[0]!;
  run.okey = okeyOf(run.gosterge);
  run.rule = {};
  run.hands = CFG.hands;
  run.discards = CFG.discards;
  run.handsPlayed = 0;
  run.discardsUsed = 0;
  run.score = 0;
  run.target = Math.round((CFG.targets[run.kat]! * CFG.masaMult[run.masa]!) / 10) * 10;
  run.rack = new Array<Tile | null>(CFG.rack).fill(null);
  for (const m of run.mudavimler) mudavimById(m.id).tableStart?.(run);
  const usta = currentUsta(run);
  if (usta) ustaById(usta).apply(run);
  run.deck = deck;
  run.shop = null;
  run.phase = 'masa';
  fill(run);
}

function fill(run: Run): void {
  for (let i = 0; i < run.rack.length; i++) if (!run.rack[i]) run.rack[i] = run.deck.pop() ?? null;
}

const pick = (run: Run, slots: number[]): Tile[] => slots.map((s) => run.rack[s]).filter((t): t is Tile => !!t);

/** Yuva listesini tekilleştirir; ıstaka dışında yuva varsa null. */
const validSlots = (run: Run, slots: number[]): number[] | null =>
  slots.every((s) => Number.isInteger(s) && s >= 0 && s < run.rack.length) ? [...new Set(slots)] : null;

/** Seçili yuvalar per ediyorsa puanını hesaplar; durumu değiştirmez. */
export function preview(run: Run, slots: number[]): ReturnType<typeof scorePlay> {
  const ok = validSlots(run, slots);
  return ok && scorePlay(run, pick(run, ok));
}

/** Seçili taşlarla per açar. Per değilse ya da el kalmadıysa null. */
export function play(run: Run, sel: number[]): (ScoreResult & { tiles: Tile[] }) | null {
  const slots = validSlots(run, sel);
  if (!slots || run.phase !== 'masa' || run.hands <= 0) return null;
  const res = preview(run, slots);
  if (!res) return null;
  for (const s of slots) run.rack[s] = null;
  run.score += res.total;
  run.hands -= 1;
  run.handsPlayed += 1;
  const st = run.stats;
  st.plays[res.per.kind] += 1;
  st.bestHand = Math.max(st.bestHand, res.total);
  if (res.per.kind === 'seri') st.longestSeri = Math.max(st.longestSeri, res.per.len);
  st.wildsPlayed += res.per.wild.filter(Boolean).length;
  if (run.score >= run.target) run.phase = 'odul';
  else if (run.hands === 0) run.phase = 'kayip';
  else fill(run);
  return res;
}

/** Seçili taşları atıp yenilerini çeker. */
export function discard(run: Run, sel: number[]): boolean {
  const slots = validSlots(run, sel);
  if (!slots || run.phase !== 'masa' || run.discards <= 0 || slots.length === 0 || slots.length > CFG.maxDiscard) return false;
  for (const s of slots) run.rack[s] = null;
  run.discards -= 1;
  run.discardsUsed += 1;
  run.stats.discards += 1;
  fill(run);
  return true;
}

/** Istakadaki iki yuvanın yerini değiştirir (sürükle-bırak, sıralama). */
export function setRack(run: Run, rack: (Tile | null)[]): void {
  run.rack = rack;
}

/** Geçilen masanın fişini verir ve dükkânı açar (son masaysa turu bitirir). */
export function collect(run: Run): Reward {
  if (run.phase !== 'odul') return { masa: 0, el: 0, mudavim: 0, total: 0 };
  const masa = CFG.reward[run.masa]!;
  const el = run.hands;
  let mudavim = 0;
  for (const m of run.mudavimler) mudavim += mudavimById(m.id).tableEnd?.(run, m) ?? 0;
  const total = masa + el + mudavim;
  run.fis += total;
  run.stats.tables += 1;
  run.masa += 1;
  if (run.masa > 2) {
    run.masa = 0;
    run.kat += 1;
  }
  if (run.kat >= CFG.katlar) run.phase = 'zafer';
  else {
    run.phase = 'dukkan';
    run.shop = { mudavimler: [], caylar: [], rerollCost: CFG.rerollCost };
    stock(run);
  }
  return { masa, el, mudavim, total };
}

function stock(run: Run): void {
  const owned = new Set(run.mudavimler.map((m) => m.id));
  const avail = shuffle(run.rng, run.pool.filter((id) => !owned.has(id)));
  run.shop!.mudavimler = avail.slice(0, CFG.shopMudavim);
  const kinds = shuffle(run.rng, [...PER_KINDS]);
  // Tek per çayı dükkânı doldurmasın: en çok bir yuvada, o da üçte bir olasılıkla.
  const caylar = kinds.filter((k) => k !== 'tek').slice(0, CFG.shopCay) as PerKind[];
  if (randInt(run.rng, 3) === 0) caylar[caylar.length - 1] = 'tek';
  run.shop!.caylar = caylar;
}

export function buyMudavim(run: Run, i: number): boolean {
  const id = run.shop?.mudavimler[i];
  if (!id || run.mudavimler.length >= CFG.seats) return false;
  const cost = mudavimById(id).cost;
  if (run.fis < cost) return false;
  run.fis -= cost;
  run.mudavimler.push({ id, n: 0 });
  run.shop!.mudavimler[i] = null;
  return true;
}

export function buyCay(run: Run, i: number): boolean {
  const kind = run.shop?.caylar[i];
  if (!kind || run.fis < CFG.cayCost) return false;
  run.fis -= CFG.cayCost;
  run.levels[kind] += 1;
  run.shop!.caylar[i] = null;
  return true;
}

export function sellMudavim(run: Run, seat: number): boolean {
  const m = run.mudavimler[seat];
  if (!m) return false;
  run.fis += sellValue(m.id);
  run.mudavimler.splice(seat, 1);
  return true;
}

export function moveMudavim(run: Run, from: number, to: number): void {
  const [m] = run.mudavimler.splice(from, 1);
  if (m) run.mudavimler.splice(to, 0, m);
}

export function reroll(run: Run): boolean {
  if (!run.shop || run.fis < run.shop.rerollCost) return false;
  run.fis -= run.shop.rerollCost;
  run.shop.rerollCost += 1;
  stock(run);
  return true;
}

export function leaveShop(run: Run): void {
  if (run.phase === 'dukkan') startTable(run);
}
