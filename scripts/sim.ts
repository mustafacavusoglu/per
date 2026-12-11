/// <reference types="node" />
// Denge simülasyonu: iki bot (acemi, usta) N tohumda tur oynar, kat geçme, per payı ve müdavim etkisini basar.
// Kullanım: npm run sim [-- N] [-- acemi|usta]
import { CFG } from '../src/game/config.ts';
import { MUDAVIMLER, mudavimById } from '../src/game/mudavimler.ts';
import { PER_KINDS, type PerKind } from '../src/game/per.ts';
import { rand } from '../src/game/rng.ts';
import { buyCay, buyMudavim, chooseStarter, collect, discard, leaveShop, newRun, play, sellMudavim, sellValue, cayCost } from '../src/game/run.ts';
import { scorePlay } from '../src/game/scoring.ts';
import { buildDeck, face, isWild, okeyOf, type Okey, type Tile } from '../src/game/tiles.ts';
import type { Run } from '../src/game/types.ts';
import { STARTERS } from '../src/meta/unlocks.ts';

// `-id` argümanı o müdavimi havuzdan çıkarır (gerçek katkısını ölçmek için).
// `yeni` argümanı yalnız baştan açık müdavimlerle oynatır (yeni oyuncunun gördüğü oyun).
const POOL = (process.argv.includes('yeni') ? STARTERS : MUDAVIMLER.map((m) => m.id)).filter((id) => !process.argv.includes(`-${id}`));

// ---------- Per adayları ----------

/** Istakadaki olası perler (yuva listeleri): tek, çift, küme (3–4), renk bazında ardışık pencereler, okeyli uzatmalar. */
function candidates(rack: (Tile | null)[], okey: Okey): number[][] {
  const slots = rack.flatMap((t, i) => (t ? [i] : []));
  const wilds = slots.filter((s) => isWild(rack[s]!, okey));
  const norm = slots.filter((s) => !isWild(rack[s]!, okey));
  const f = (s: number) => face(rack[s]!, okey);
  const out: number[][] = slots.map((s) => [s]);
  // Çift
  for (let a = 0; a < norm.length; a++)
    for (let b = a + 1; b < norm.length; b++) {
      const x = f(norm[a]!), y = f(norm[b]!);
      if (x.c === y.c && x.n === y.n) out.push([norm[a]!, norm[b]!]);
    }
  for (const w of wilds) for (const s of norm) out.push([w, s]);
  if (wilds.length >= 2) out.push(wilds.slice(0, 2));
  // Küme: sayı başına renk başına bir taş, eksik renkleri okey doldurur.
  for (let n = 1; n <= 13; n++) {
    const byColor = new Map<number, number>();
    for (const s of norm) if (f(s).n === n && !byColor.has(f(s).c)) byColor.set(f(s).c, s);
    const have = [...byColor.values()];
    if (have.length === 0 || have.length + wilds.length < 3) continue;
    for (let mask = 1; mask < 1 << have.length; mask++) {
      const sub = have.filter((_, i) => mask & (1 << i));
      for (let w = 0; w <= wilds.length; w++) if (sub.length + w >= 3 && sub.length + w <= 4) out.push([...sub, ...wilds.slice(0, w)]);
    }
  }
  // Seri: renk başına 1..14 konumlu şerit (14 = 13'ten sonraki 1).
  for (let c = 0; c < 4; c++) {
    const at = new Map<number, number>();
    for (const s of norm) {
      const x = f(s);
      if (x.c !== c) continue;
      if (!at.has(x.n)) at.set(x.n, s);
      if (x.n === 1 && !at.has(14)) at.set(14, s);
    }
    if (at.size === 0) continue;
    for (let start = 1; start <= 12; start++) {
      const used: number[] = [];
      let miss = 0;
      for (let p = start; p <= 14; p++) {
        const s = at.get(p);
        if (s === undefined || (p === 14 && used.includes(s))) miss++;
        else used.push(s);
        if (miss > wilds.length) break;
        const len = p - start + 1;
        if (len >= 3 && used.length > 0) out.push([...used, ...wilds.slice(0, miss)]);
      }
    }
  }
  return out;
}

const tilesOf = (rack: (Tile | null)[], slots: number[]): Tile[] => slots.map((s) => rack[s]!);

function bestPlay(run: Run): { slots: number[]; total: number } {
  let best = { slots: [] as number[], total: -1 };
  for (const c of candidates(run.rack, run.okey)) {
    const r = scorePlay(run, tilesOf(run.rack, c));
    if (r && r.total > best.total) best = { slots: c, total: r.total };
  }
  return best;
}

// ---------- Değiştirme sezgisi (usta) ----------

/** Taşın seri/küme/çift için ne kadar umut verdiği; düşük olan atılır. */
function usefulness(run: Run, s: number): number {
  const t = run.rack[s]!;
  if (isWild(t, run.okey)) return 1e3;
  const x = face(t, run.okey);
  let u = x.n / 20;
  const kumeColors = new Set<number>();
  for (let o = 0; o < run.rack.length; o++) {
    const ot = run.rack[o];
    if (o === s || !ot || isWild(ot, run.okey)) continue;
    const y = face(ot, run.okey);
    if (y.c === x.c) {
      const d = Math.min(Math.abs(y.n - x.n), 13 - Math.abs(y.n - x.n));
      if (d === 0) u += 1;
      else if (d === 1) u += 3;
      else if (d === 2) u += 2;
    } else if (y.n === x.n) kumeColors.add(y.c);
  }
  return u + 3 * kumeColors.size;
}

function weakest(run: Run): number[] {
  return run.rack
    .flatMap((t, i) => (t ? [i] : []))
    .map((s) => ({ s, u: usefulness(run, s) }))
    .sort((a, b) => a.u - b.u)
    .slice(0, CFG.maxDiscard)
    .filter((o) => o.u < 4)
    .map((o) => o.s);
}

// ---------- Botlar ----------

interface Bot {
  name: string;
  table(run: Run): void;
  shop(run: Run, owned: Set<string>): void;
}

const acemi: Bot = {
  name: 'acemi',
  table(run) {
    while (run.phase === 'masa') play(run, bestPlay(run).slots);
  },
  shop(run, owned) {
    const i = run.shop!.mudavimler.findIndex((id) => id && mudavimById(id).cost <= run.fis);
    if (i >= 0 && buyMudavim(run, i)) owned.add(run.mudavimler.at(-1)!.id);
  },
};

const usta: Bot = {
  name: 'usta',
  table(run) {
    while (run.phase === 'masa') {
      const best = bestPlay(run);
      const need = run.target - run.score;
      // Hedef bu elle geçiliyor ya da kalan ellerle yetişiyorsa oyna; değilse zayıf taşları değiştir.
      if (best.total >= need || run.discards === 0 || best.total * run.hands >= need) {
        play(run, best.slots);
        continue;
      }
      const w = weakest(run);
      if (w.length === 0 || !discard(run, w)) play(run, best.slots);
    }
  },
  shop: shopUsta,
};

// ---------- Usta dükkânı: örnek ıstakalarla kaba değerleme ----------

interface Sample {
  rack: Tile[];
  okey: Okey;
  /** Masadaki el sırası (0–3). */
  hand: number;
  cands: Tile[][];
}

/**
 * Sabit tohumlu örnek masalar: her destede 4 el açgözlü oynanır, her elin ıstakası örnek olur.
 * Taze ıstaka yerine azalmış ıstaka kullanmak önemli: yoksa uzun seri gibi seyrek kurgular olduğundan sık görünür.
 * Adaylar türe göre en iyi 4'e budanır (müdavimsiz, seviyesiz puana göre).
 */
const BANK: Sample[] = (() => {
  const rng = { s: 12345 };
  const dummy = newRun(1, []);
  const out: Sample[] = [];
  for (let k = 0; k < 150; k++) {
    const deck = buildDeck();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rand(rng) * (i + 1));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    const g = deck.splice(deck.findIndex((t) => !t.fake), 1)[0]!;
    const okey = okeyOf(g);
    let rack = deck.splice(0, CFG.rack);
    for (let hand = 0; hand < CFG.hands; hand++) {
      dummy.rack = rack;
      dummy.okey = okey;
      const scored = candidates(rack, okey).flatMap((c) => {
        const r = scorePlay(dummy, tilesOf(rack, c));
        return r ? [{ tiles: tilesOf(rack, c), kind: r.per.kind, total: r.total }] : [];
      });
      const cands = PER_KINDS.flatMap((kind) =>
        scored
          .filter((s) => s.kind === kind)
          .sort((a, b) => b.total - a.total)
          .slice(0, 4)
          .map((s) => s.tiles),
      );
      out.push({ rack, okey, hand, cands });
      const best = scored.reduce((a, b) => (b.total > a.total ? b : a));
      rack = rack.filter((t) => !best.tiles.includes(t));
      rack.push(...deck.splice(0, CFG.rack - rack.length));
    }
  }
  return out;
})();
const K = 20;
const bankStart = (seed: number, tables: number): number => CFG.hands * ((seed * 97 + tables * 17) % (BANK.length / CFG.hands));

/** Örnek ıstakalarda ortalama en iyi el puanı (masa durumu geçici değiştirilir, sonra geri konur). */
function value(run: Run, from: number): number {
  const save = { rack: run.rack, okey: run.okey, hands: run.hands, hp: run.handsPlayed, d: run.discards, du: run.discardsUsed, rule: run.rule };
  let sum = 0;
  for (let k = 0; k < K; k++) {
    const j = (from + k) % BANK.length;
    const s = BANK[j]!;
    // Her üç masadan biri usta masası kuralıyla: renk ve seri/küme kurguları ustalara karşı kırılgan.
    const table = Math.floor(j / CFG.hands);
    const r = table % 12;
    run.rule = table % 3 === 2 && r < 4 ? { deadColor: r } : {};
    run.rack = s.rack;
    run.okey = s.okey;
    run.hands = CFG.hands - s.hand;
    run.handsPlayed = s.hand;
    run.discardsUsed = Math.min(s.hand, CFG.discards);
    run.discards = CFG.discards - run.discardsUsed;
    let best = 0;
    for (const c of s.cands) best = Math.max(best, scorePlay(run, c)?.total ?? 0);
    sum += best;
  }
  Object.assign(run, { rack: save.rack, okey: save.okey, hands: save.hands, handsPlayed: save.hp, discards: save.d, discardsUsed: save.du, rule: save.rule });
  return sum / K;
}

/** Fiş getirenlerin masa başına kaba getirisi (Cömert için ~1 el artar varsayılır). */
const ECONOMY: Record<string, number> = { simitci: mudavimById('simitci').v[0]!, comert: mudavimById('comert').v[0]! };

/** Puana dokunmayanların kaba değeri: ek el bir elin puanı kadar (masada 4 el), ek değiştirme onun ~%12'si. */
const extra = (id: string, base: number): number =>
  id === 'garson' ? base / CFG.hands : id === 'falci' ? base * 0.12 * mudavimById('falci').v[0]! : 0;

/** Müdavimin el başına beklenen puan katkısı (müdavim listesine geçici eklenerek). */
function gainOf(run: Run, id: string, base: number, from: number, tablesLeft: number): number {
  if (ECONOMY[id] !== undefined) return 0;
  run.mudavimler.push({ id, n: id === 'defter' ? Math.min(tablesLeft, 8) / 2 : 0 });
  let v = value(run, from) - base;
  run.mudavimler.pop();
  return v + extra(id, base);
}

const SEAT_MIN = 0.2;

function shopUsta(run: Run, owned: Set<string>): void {
  const tablesLeft = (CFG.katlar - run.kat) * 3 - run.masa;
  // Örnekler tohuma göre kayar; yoksa her tur aynı ıstakalarla değerlenir ve aynı müdavime yığılır.
  const from = bankStart(run.seed, run.stats.tables);
  for (let step = 0; step < 6; step++) {
    const base = value(run, from);
    // Koltuk alan seçenek, el puanını en az SEAT_MIN oranında artırmalı; vasat alım koltuğu ve fişi boşa bağlar.
    type Opt = { gain: number; cost: number; min?: number; act: () => void };
    const opts: Opt[] = [];
    const full = run.mudavimler.length >= CFG.seats;
    let weakSeat = -1;
    let weakLoss = 0;
    if (full) {
      weakLoss = Infinity;
      run.mudavimler.forEach((m, seat) => {
        const [inst] = run.mudavimler.splice(seat, 1);
        const loss = ECONOMY[m.id] !== undefined ? 0 : base - value(run, from) + extra(m.id, base);
        run.mudavimler.splice(seat, 0, inst!);
        if (loss < weakLoss) [weakLoss, weakSeat] = [loss, seat];
      });
    }
    const econ: { i: number; id: string }[] = [];
    run.shop!.mudavimler.forEach((id, i) => {
      if (!id) return;
      if (ECONOMY[id] !== undefined) return void econ.push({ i, id });
      const cost = mudavimById(id).cost - (full ? sellValue(run.mudavimler[weakSeat]!.id) : 0);
      const gain = gainOf(run, id, base, from, tablesLeft) - (full ? weakLoss : 0);
      opts.push({ gain, cost, min: base * SEAT_MIN, act: () => (full && sellMudavim(run, weakSeat), buyMudavim(run, i) && owned.add(id)) });
    });
    run.shop!.caylar.forEach((kind, i) => {
      if (!kind) return;
      run.levels[kind] += 1;
      const gain = value(run, from) - base;
      run.levels[kind] -= 1;
      opts.push({ gain, cost: cayCost(run, kind), act: () => buyCay(run, i) });
    });
    // Fiş getirenler: fiş başına en iyi seçeneğin yarısı kadar değerlenir.
    const lambda = Math.max(0, ...opts.map((o) => o.gain / Math.max(1, o.cost))) * 0.5;
    for (const { i, id } of econ) {
      if (full || tablesLeft < 4) continue;
      const gain = ECONOMY[id]! * Math.min(tablesLeft, 6) * lambda;
      opts.push({ gain, cost: mudavimById(id).cost, min: base * SEAT_MIN, act: () => buyMudavim(run, i) && owned.add(id) });
    }
    const ok = opts.filter((o) => o.gain > (o.min ?? 0) && o.cost <= run.fis).sort((a, b) => b.gain / Math.max(1, b.cost) - a.gain / Math.max(1, a.cost));
    if (!ok.length) return;
    ok[0]!.act();
  }
}

// ---------- Oynatma ve rapor ----------

interface Result {
  kat: number;
  /** Kaybedilen masa (0 küçük, 1 büyük, 2 usta). */
  masa: number;
  win: boolean;
  hands: number;
  plays: Record<PerKind, number>;
  owned: Set<string>;
  /** Geçilen her masa: kat, kaç elde geçildi, puan/hedef oranı. */
  masalar: { kat: number; el: number; oran: number }[];
}

function playRun(bot: Bot, seed: number): Result {
  const run = newRun(seed, POOL);
  const owned = new Set<string>();
  const masalar: Result['masalar'] = [];
  // Tur başı teklifi: usta bot örnek ıstakalarda en çok kazandıranı, acemi ilkini seçer.
  if (run.teklif) {
    const from = bankStart(seed, 0);
    const base = value(run, from);
    const gains = run.teklif.map((id) => gainOf(run, id, base, from, CFG.katlar * 3));
    const i = bot.name === 'usta' ? gains.indexOf(Math.max(...gains)) : 0;
    owned.add(run.teklif[i]!);
    chooseStarter(run, i);
  }
  while (run.phase !== 'kayip' && run.phase !== 'zafer') {
    if (run.phase === 'masa') bot.table(run);
    if (run.phase === 'odul') {
      masalar.push({ kat: run.kat, el: run.handsPlayed, oran: run.score / run.target });
      collect(run);
    }
    if (run.phase === 'dukkan') {
      bot.shop(run, owned);
      leaveShop(run);
    }
  }
  const plays = run.stats.plays;
  return { kat: run.kat, masa: run.masa, win: run.phase === 'zafer', hands: PER_KINDS.reduce((a, k) => a + plays[k], 0), plays: { ...plays }, owned, masalar };
}

const pct = (x: number): string => `${(100 * x).toFixed(1)}%`.padStart(6);

function report(bot: Bot, n: number): void {
  const rs = Array.from({ length: n }, (_, i) => playRun(bot, i + 1));
  console.log(`\n=== ${bot.name} (N=${n}) ===`);
  console.log('Kat geçme: ' + Array.from({ length: CFG.katlar }, (_, k) => `${k + 1}:${pct(rs.filter((r) => r.kat > k).length / n)}`).join(' '));
  const lost = (k: number, m: number) => rs.filter((r) => !r.win && r.kat === k && r.masa === m).length;
  console.log('Kayıp yeri (kat: küçük/büyük/usta): ' + Array.from({ length: CFG.katlar }, (_, k) => `${k + 1}:${lost(k, 0)}/${lost(k, 1)}/${lost(k, 2)}`).join(' '));
  const perKat = (f: (m: Result['masalar'][number]) => number): string =>
    Array.from({ length: CFG.katlar }, (_, k) => {
      const ms = rs.flatMap((r) => r.masalar.filter((m) => m.kat === k));
      return `${k + 1}:${ms.length ? (ms.reduce((a, m) => a + f(m), 0) / ms.length).toFixed(1) : ' -'}`;
    }).join(' ');
  console.log('Geçilen masada ortalama el: ' + perKat((m) => m.el));
  console.log('Tek elde geçilen masa payı: ' + perKat((m) => (m.el === 1 ? 100 : 0)));
  console.log('Ortalama puan/hedef:        ' + perKat((m) => m.oran));
  const wins = rs.filter((r) => r.win).length;
  console.log(`Tur kazanma: ${pct(wins / n)}   ortalama el: ${(rs.reduce((a, r) => a + r.hands, 0) / n).toFixed(1)}`);
  const tot = PER_KINDS.map((k) => rs.reduce((a, r) => a + r.plays[k], 0));
  const all = tot.reduce((a, b) => a + b, 0);
  console.log('Per payı: ' + PER_KINDS.map((k, i) => `${k} ${pct(tot[i]! / all)}`).join('  '));
  const rows = POOL.map((id) => {
    const yes = rs.filter((r) => r.owned.has(id));
    const no = rs.filter((r) => !r.owned.has(id));
    const wy = yes.length ? yes.filter((r) => r.win).length / yes.length : NaN;
    const wn = no.length ? no.filter((r) => r.win).length / no.length : NaN;
    return { id, cnt: yes.length, wy, wn, d: wy - wn };
  });
  const valid = rows.filter((r) => !Number.isNaN(r.d));
  console.log('Müdavim         alındı  kazan(al)  kazan(yok)   fark   uyarı');
  for (const r of rows) {
    const others = valid.filter((o) => o.id !== r.id);
    const avg = others.reduce((a, o) => a + o.d, 0) / (others.length || 1);
    const warn = Number.isNaN(r.d) ? 'hiç alınmadı' : r.d <= 0 ? 'fark<=0' : r.d > 2.5 * avg ? `>2.5×ort(${(100 * avg).toFixed(1)})` : '';
    console.log(`${r.id.padEnd(14)} ${String(r.cnt).padStart(6)}  ${pct(r.wy)}     ${pct(r.wn)}    ${(100 * r.d).toFixed(1).padStart(5)}   ${warn}`);
  }
}

/** İlk masada (tur başı müdavimiyle) 4 elin toplam puan dağılımı: 1. kat hedefini seçmek için. */
function dagilim(bot: Bot, n: number): void {
  const totals = Array.from({ length: n }, (_, i) => {
    const run = newRun(i + 1, POOL);
    if (run.teklif) chooseStarter(run, i % run.teklif.length);
    run.target = 1e9;
    bot.table(run);
    return run.score;
  }).sort((a, b) => a - b);
  const q = (p: number) => totals[Math.floor(p * (n - 1))];
  console.log(`${bot.name} ilk masa 4 el toplamı: p2 ${q(0.02)} p5 ${q(0.05)} p10 ${q(0.1)} p25 ${q(0.25)} p50 ${q(0.5)} p90 ${q(0.9)}`);
}

export { acemi, usta, bestPlay, value, playRun };

const args = process.argv.slice(2);
// Ayar denemesi: `hedef=300,800,...` kat hedeflerini bu çalıştırma için değiştirir.
const hedef = args.find((a) => a.startsWith('hedef='));
if (hedef) CFG.targets = hedef.slice(6).split(',').map(Number);
const n = Number(args.find((a) => /^\d+$/.test(a)) ?? 2000);
const bots = [acemi, usta].filter((b) => !args.some((a) => a === 'acemi' || a === 'usta') || args.includes(b.name));
if (process.argv[1]?.endsWith('sim.ts')) for (const b of bots) (args.includes('dagilim') ? dagilim : report)(b, n);
