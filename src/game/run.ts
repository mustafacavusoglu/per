// Bir turun akışı: masa kur → per aç / taş değiştir → ödül → dükkân → sonraki masa.
// Bütün işlevler `run` nesnesini yerinde değiştirir; nesne düz JSON olduğu için her adımda kaydedilebilir.
import { CFG } from './config.ts';
import { bestSlots, hasPer } from './hint.ts';
import { mudavimById } from './mudavimler.ts';
import { PER_KINDS, type PerKind } from './per.ts';
import { randInt, shuffle } from './rng.ts';
import { scorePlay } from './scoring.ts';
import { buildDeck, okeyOf, type Tile } from './tiles.ts';
import type { Reward, Run, ScoreResult } from './types.ts';
import { KURT, USTALAR, ustaById } from './ustalar.ts';

export function newRun(seed: number, pool: string[], daily?: string, sureli = false): Run {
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
  // Ayrı tohum: teklif ve usta renkleri destenin karılmasını değiştirmesin.
  const yan = { s: (seed ^ 0x5eed) | 0 };
  run.renkler = run.bosses.map(() => randInt(yan, 4));
  const ucuz = shuffle(yan, pool.filter((id) => mudavimById(id).cost <= CFG.teklifMaxCost));
  if (ucuz.length >= CFG.teklif) run.teklif = ucuz.slice(0, CFG.teklif);
  if (sureli) run.sure = CFG.sure.ms;
  startTable(run);
  return run;
}

/** Tur başındaki bedava müdavim seçimi. Seçilen masaya oturur, teklif kapanır. */
export function chooseStarter(run: Run, i: number): boolean {
  const id = run.teklif?.[i];
  if (!id || run.handsPlayed > 0 || run.stats.tables > 0) return false;
  delete run.teklif;
  run.mudavimler.push({ id, n: 0 });
  mudavimById(id).tableStart?.(run);
  return true;
}

/** Bir masanın hedefi (Kurt Usta dahil). Dükkân da bunu gösterir. */
export function tableTarget(run: Run, kat = run.kat, masa = run.masa): number {
  const kurt = masa === 2 && run.bosses[kat] === 'kurt' ? KURT : 1;
  const [a, b] = [CFG.targets[kat]!, CFG.targets[kat + 1]!];
  return Math.round((a * (b / a) ** (masa / 3) * kurt) / 50) * 50;
}

export const isUstaMasasi = (run: Run): boolean => run.masa === 2;
export const currentUsta = (run: Run): string | null => (isUstaMasasi(run) ? run.bosses[run.kat]! : null);
export const sellValue = (id: string): number => Math.floor(mudavimById(id).cost / 2);

export function startTable(run: Run): void {
  // Açılış ıstakasında en az bir seri ya da küme olsun: "elde hiç per yok" diye başlayan masa şans ölümüdür.
  for (let k = 0; k < 12; k++) {
    deal(run);
    if (bestSlots(run).length >= 3) break;
  }
  delete run.ikram;
}

function deal(run: Run): void {
  const deck = shuffle(run.rng, buildDeck(run.deste));
  run.gosterge = deck.splice(deck.findIndex((t) => !t.fake), 1)[0]!;
  run.okey = okeyOf(run.gosterge);
  run.rule = {};
  run.hands = CFG.hands;
  run.discards = CFG.discards;
  run.handsPlayed = 0;
  run.discardsUsed = 0;
  run.degisenTas = 0;
  run.cekilen = 0;
  run.ekYuva = 0;
  if (run.sure != null) run.sure = CFG.sure.ms;
  run.masaTurler = [];
  run.score = 0;
  run.target = tableTarget(run);
  run.rack = new Array<Tile | null>(CFG.rack).fill(null);
  for (const m of run.mudavimler) mudavimById(m.id).tableStart?.(run);
  const usta = currentUsta(run);
  run.hands += run.ikram?.el ?? 0;
  run.discards += run.ikram?.degis ?? 0;
  // Usta en son uygulanır: Cimri Usta'nın tek hakkını müdavim de ikram da artıramaz.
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
  run.degisenTas = 0;
  (run.masaTurler ??= []).push(res.per.kind);
  for (const m of run.mudavimler) mudavimById(m.id).after?.(res.per, m);
  const st = run.stats;
  st.plays[res.per.kind] += 1;
  st.bestHand = Math.max(st.bestHand, res.total);
  if (res.per.kind === 'seri') st.longestSeri = Math.max(st.longestSeri, res.per.len);
  st.wildsPlayed += res.per.wild.filter(Boolean).length;
  if (run.sure != null) run.sure += CFG.sure.perMs;
  if (run.score >= run.target) run.phase = 'odul';
  else if (run.hands === 0) run.phase = 'kayip';
  else {
    shrink(run);
    fill(run);
  }
  return res;
}

/** Çekilen taşların açtığı fazla yuvaları, per açılınca boşalan yuvalardan sondan başlayarak kapatır. */
function shrink(run: Run): void {
  for (let i = run.rack.length - 1; i >= 0 && run.ekYuva; i--)
    if (!run.rack[i]) {
      run.rack.splice(i, 1);
      run.ekYuva -= 1;
    }
}

/** Taş çekilebilir mi: ıstakada tekten büyük per yok, masa hakkı ve destede taş var. */
export const canDraw = (run: Run): boolean =>
  run.phase === 'masa' && run.hands > 0 && (run.cekilen ?? 0) < CFG.cek.max && run.deck.length > 0 && !hasPer(run);

/** Desteden ıstakaya, yeni bir yuvaya bir taş ekler. Bedeli masa ödülünden düşer (collect). */
export function drawTile(run: Run): Tile | null {
  if (!canDraw(run)) return null;
  const tile = run.deck.pop()!;
  run.rack.push(tile);
  run.cekilen = (run.cekilen ?? 0) + 1;
  run.ekYuva = (run.ekYuva ?? 0) + 1;
  return tile;
}

/** Süreli turda geçen süreyi düşer; süre biterse masa kaybedilir. Süre bittiyse true. */
export function tick(run: Run, ms: number): boolean {
  if (run.sure == null || run.phase !== 'masa') return false;
  run.sure = Math.max(0, run.sure - ms);
  if (run.sure > 0) return false;
  run.phase = 'kayip';
  return true;
}

/** Seçili taşları atıp yenilerini çeker. */
export function discard(run: Run, sel: number[]): boolean {
  const slots = validSlots(run, sel);
  if (!slots || run.phase !== 'masa' || run.discards <= 0 || slots.length === 0 || slots.length > CFG.maxDiscard) return false;
  for (const s of slots) run.rack[s] = null;
  run.discards -= 1;
  run.discardsUsed += 1;
  run.degisenTas = (run.degisenTas ?? 0) + slots.length;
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
  if (run.phase !== 'odul') return { masa: 0, el: 0, degis: 0, mudavim: 0, sure: 0, cek: 0, total: 0 };
  const masa = CFG.reward[run.masa]!;
  const el = run.hands;
  const degis = run.discards * CFG.rewardDegis;
  let mudavim = 0;
  for (const m of run.mudavimler) mudavim += mudavimById(m.id).tableEnd?.(run, m) ?? 0;
  const sure = run.sure != null ? Math.floor(run.sure / CFG.sure.fisMs) : 0;
  const cek = -(run.cekilen ?? 0) * CFG.cek.fis;
  // Masa ödülü (en az 2) çekme bedelini (en çok 2) karşılar: toplam eksiye düşmez.
  const total = masa + el + degis + mudavim + sure + cek;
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
  return { masa, el, degis, mudavim, sure, cek, total };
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
  // Deste ürünü: üçte bir renk çıkarma (turda en çok bir renk), değilse bir sayıdan dört taş.
  run.shop!.deste = run.deste?.cikan == null && randInt(run.rng, 3) === 0 ? { t: 'cikar', c: randInt(run.rng, 4) } : { t: 'ekle', n: 1 + randInt(run.rng, 13) };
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
  if (!kind || run.fis < cayCost(run, kind)) return false;
  run.fis -= cayCost(run, kind);
  run.levels[kind] += 1;
  run.shop!.caylar[i] = null;
  return true;
}

/** Deste ürününü alır: desteyi turun sonuna kadar kurguya göre şekillendirir. */
export function buyDeste(run: Run): boolean {
  const u = run.shop?.deste;
  if (!u || run.fis < CFG.desteCost) return false;
  run.fis -= CFG.desteCost;
  run.deste ??= { ek: [] };
  if (u.t === 'cikar') run.deste.cikan = u.c;
  else run.deste.ek.push(u.n);
  run.shop!.deste = null;
  return true;
}

/** Çay her seviyede 1 fiş pahalanır: tek bir peri sınırsız ucuza yığmak oyunu çözmesin. */
export const cayCost = (run: Run, kind: PerKind): number => CFG.cayCost + run.levels[kind];

/** Sıradaki masa için ikram alır (ek el ya da ek değiştirme); her dükkânda türünden bir kez. */
export function buyIkram(run: Run, kind: 'el' | 'degis'): boolean {
  const cost = ikramCost(run, kind);
  if (run.phase !== 'dukkan' || run.ikram?.[kind] || run.fis < cost) return false;
  run.fis -= cost;
  run.ikram = { el: 0, degis: 0, ...run.ikram, [kind]: CFG.ikram[kind].n };
  run.ikramAlinan = (run.ikramAlinan ?? 0) + 1;
  return true;
}

/** İkram her alımda pahalanır: her dükkânda düşünmeden alınan bir vergi olmasın. */
export const ikramCost = (run: Run, kind: 'el' | 'degis'): number => CFG.ikram[kind].cost + CFG.ikramArtis * (run.ikramAlinan ?? 0);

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
