import { describe, expect, it } from 'vitest';
import { MUDAVIMLER } from './mudavimler.ts';
import { findPers } from './per.ts';
import { buyIkram, canDraw, chooseStarter, collect, discard, drawTile, leaveShop, newRun, play, preview, tableTarget, tick } from './run.ts';
import { CFG } from './config.ts';
import { perBase, scorePlay } from './scoring.ts';
import type { Okey, Tile } from './tiles.ts';
import { buildDeck } from './tiles.ts';

let id = 1000;
const t = (c: number, n: number): Tile => ({ id: id++, c, n });
const fake = (): Tile => ({ id: id++, c: 0, n: 0, fake: true });
const okey: Okey = { c: 2, n: 7, wild: true }; // mavi 7 okey
const kinds = (tiles: Tile[]): string[] => findPers(tiles, okey).map((p) => `${p.kind}${p.len}`);

describe('per bulma', () => {
  it('deste 106 taş', () => expect(buildDeck()).toHaveLength(106));
  it('tek ve çift', () => {
    expect(kinds([t(0, 5)])).toEqual(['tek1']);
    expect(kinds([t(0, 5), t(0, 5)])).toEqual(['cift2']);
    expect(kinds([t(0, 5), t(1, 5)])).toEqual([]);
    expect(kinds([t(0, 5), t(2, 7)])).toEqual(['cift2']); // okey her taşla çift olur
  });
  it('küme: aynı sayı, farklı renk', () => {
    expect(kinds([t(0, 9), t(1, 9), t(3, 9)])).toEqual(['kume3']);
    expect(kinds([t(0, 9), t(1, 9), t(3, 9), t(2, 9)])).toEqual(['kume4']);
    expect(kinds([t(0, 9), t(0, 9), t(3, 9)])).toEqual([]);
  });
  it('seri: aynı renk, ardışık', () => {
    expect(kinds([t(1, 4), t(1, 6), t(1, 5)])).toEqual(['seri3']);
    expect(kinds([t(1, 4), t(0, 5), t(1, 6)])).toEqual([]);
    expect(kinds([t(1, 4), t(1, 6), t(1, 7)])).toEqual([]);
  });
  it('12-13-1 olur, 13-1-2 olmaz', () => {
    expect(kinds([t(3, 12), t(3, 13), t(3, 1)])).toEqual(['seri3']);
    expect(kinds([t(3, 13), t(3, 1), t(3, 2)])).toEqual([]);
    expect(kinds([t(3, 1), t(3, 2), t(3, 3)])).toEqual(['seri3']);
  });
  it('okey boşluğu doldurur ve en değerli yere geçer', () => {
    const [p] = findPers([t(0, 4), t(2, 7), t(0, 6)], okey);
    expect(p).toMatchObject({ kind: 'seri', values: [4, 5, 6] });
    const [q] = findPers([t(0, 4), t(0, 5), t(2, 7)], okey);
    expect(q!.values).toEqual([4, 5, 6]); // okey üste eklenir (3 yerine 6)
  });
  it('sahte okey, okey taşının yerine geçer ve joker değildir', () => {
    expect(kinds([t(2, 6), fake(), t(2, 8)])).toEqual(['seri3']);
    expect(kinds([t(0, 3), fake(), t(0, 5)])).toEqual([]);
  });
  it('okeysiz ustada okey sıradan taştır', () => {
    expect(findPers([t(0, 4), t(2, 7), t(0, 6)], { ...okey, wild: false })).toEqual([]);
  });
});

describe('puanlama', () => {
  const pool = MUDAVIMLER.map((m) => m.id);
  it('taban: uzun seri ve dörtlü küme ek alır', () => {
    expect(perBase('seri', 3, 0)).toEqual({ puan: 30, carpan: 3 });
    expect(perBase('seri', 5, 0)).toEqual({ puan: 70, carpan: 5 });
    expect(perBase('kume', 4, 1)).toEqual({ puan: 80, carpan: 7 });
  });
  it('müdavimler sırayla uygulanır', () => {
    const run = newRun(1, pool);
    run.okey = okey;
    run.mudavimler = [{ id: 'cayci', n: 0 }, { id: 'patron', n: 0 }];
    const r = scorePlay(run, [t(0, 5), t(0, 6), t(0, 7)])!;
    // (30 + 18) × (2 + 5) × 1.3
    expect(r.total).toBe(436);
    expect(r.events.filter((e) => e.t === 'mud')).toHaveLength(2);
  });
  it('renk körü ustada ölü renk puan vermez', () => {
    const run = newRun(1, pool);
    run.okey = okey;
    run.rule.deadColor = 0;
    // Üç ölü taş: puan vermez, çarpan 2 → 2/8 → en az 1.
    expect(scorePlay(run, [t(0, 5), t(0, 6), t(0, 7)])!.total).toBe(30 * 1);
  });
  it('bozan usta masada yinelenen per türünün çarpanını yarılar, seri en çok 5 taştır', () => {
    const run = newRun(1, pool);
    run.okey = okey;
    run.mudavimler = [{ id: 'cayci', n: 0 }];
    run.rule.tekrar = true;
    run.masaTurler = ['seri'];
    // (30 + 18) × ceil((3 + 4) / 2)
    expect(scorePlay(run, [t(0, 5), t(0, 6), t(0, 7)])!.total).toBe(48 * 4);
    expect(scorePlay(run, [t(1, 9), t(0, 9), t(3, 9)])!.carpan).toBe(3 + 4);
    expect(scorePlay(run, [1, 2, 3, 4, 5, 6].map((n) => t(1, n)))).toBeNull();
  });
  it('× etkiler en sonda uygulanır; uyuyan müdavim puan katmaz', () => {
    const run = newRun(1, pool);
    run.okey = okey;
    run.mudavimler = [{ id: 'berber', n: 0 }, { id: 'cayci', n: 0 }];
    // Berber önde oturur ama ×1.5'i Çaycı'nın +4'ünden sonra gelir: (30 + 18) × (3 + 4) × 1.5
    expect(scorePlay(run, [t(0, 5), t(0, 6), t(0, 7)])!.total).toBe(504);
    run.rule.uyuyan = [0];
    expect(scorePlay(run, [t(0, 5), t(0, 6), t(0, 7)])!.total).toBe(48 * 7);
  });
  it('deste ürünü desteyi değiştirir; Hafız açılan kümeyle büyür', () => {
    // 106 − 26 kırmızı + dört 7 − kırmızı 7
    expect(buildDeck({ cikan: 0, ek: [7] })).toHaveLength(106 - 26 + 4 - 1);
    const run = newRun(3, pool);
    run.mudavimler = [{ id: 'hafiz', n: 0 }];
    run.target = 1e9;
    run.rack[0] = t(1, 9);
    run.rack[1] = t(2, 9);
    run.rack[2] = t(3, 9);
    play(run, [0, 1, 2]);
    expect(run.mudavimler[0]!.n).toBe(1);
    expect(run.masaTurler).toEqual(['kume']);
  });
});

describe('okeyli perde en iyi yorum', () => {
  const pool = MUDAVIMLER.map((m) => m.id);
  const runWith = (muds: string[], rule = {}) => {
    const run = newRun(1, pool);
    run.okey = okey;
    run.rule = rule;
    run.mudavimler = muds.map((m) => ({ id: m, n: 0 }));
    return run;
  };
  it('kümede okey müdavimin sevdiği rengi alır', () => {
    const r = scorePlay(runWith(['limoncu']), [t(1, 9), t(0, 9), t(2, 7)])!; // siyah 9, kırmızı 9, okey
    expect(r.per.colors).toContain(3); // sarı (Limoncu)
    // Renk körü mavi: okey ölü maviyi değil sarıyı alır, üç taş da sayılır.
    expect(scorePlay(runWith([], { deadColor: 2 }), [t(1, 9), t(0, 9), t(2, 7)])!.total).toBe((30 + 27) * 3);
  });
  it('seride okey sayıya bağlı müdavime göre pencere seçer', () => {
    const r = scorePlay(runWith(['yedici']), [t(0, 8), t(0, 9), t(2, 7)])!; // kırmızı 8, 9, okey
    expect(r.per.values).toEqual([7, 8, 9]); // 8-9-10 yerine Uğurlu Yedi için 7-8-9
  });
  it('iki okey çift en değerli taşın yerine geçer', () => {
    expect(scorePlay(runWith([]), [t(2, 7), t(2, 7)])!.per.values).toEqual([13, 13]);
  });
});

describe('yuva doğrulama', () => {
  const pool = MUDAVIMLER.map((m) => m.id);
  it('yinelenen yuva bir kez sayılır, ıstaka dışı yuva reddedilir', () => {
    const run = newRun(7, pool);
    run.target = 1e9;
    expect(play(run, [0, 0])!.per.kind).toBe('tek');
    expect(play(run, [0, 30])).toBeNull();
    expect(discard(run, [20])).toBe(false);
    expect(discard(run, [-1])).toBe(false);
    expect(run.rack).toHaveLength(14);
    expect(run.hands).toBe(3);
  });
});

describe('tur akışı', () => {
  const pool = MUDAVIMLER.map((m) => m.id);
  it('aynı tohum aynı ıstakayı verir; kayıt geri yüklenince tur aynı sürer', () => {
    const a = newRun(42, pool);
    const b = newRun(42, pool);
    expect(a.rack).toEqual(b.rack);
    expect(a.rack.filter(Boolean)).toHaveLength(14);
    discard(a, [0, 1, 2]);
    const saved = JSON.parse(JSON.stringify(a)) as typeof a;
    discard(a, [3]);
    discard(saved, [3]);
    expect(saved.rack).toEqual(a.rack);
    expect(a.discards).toBe(1);
  });
  it('tek taşla el harcanır; el bitince masa kaybedilir', () => {
    const run = newRun(7, pool);
    run.target = 1e9;
    for (let i = 0; i < 4; i++) expect(play(run, [0])).not.toBeNull();
    expect(run.phase).toBe('kayip');
    expect(play(run, [1])).toBeNull();
  });
  it('hedef geçilince ödül, dükkân ve sonraki masa', () => {
    const run = newRun(7, pool);
    run.target = 1;
    expect(preview(run, [0])!.total).toBeGreaterThan(0);
    play(run, [0]);
    expect(run.phase).toBe('odul');
    const rw = collect(run);
    expect(rw.total).toBe(2 + 3 + 3); // küçük masa 2 fiş + kalan 3 el + kullanılmayan 3 değiştirme
    expect(run.phase).toBe('dukkan');
    expect(run.shop!.mudavimler).toHaveLength(3);
    leaveShop(run);
    expect([run.kat, run.masa, run.phase]).toEqual([0, 1, 'masa']);
  });
});

describe('tur başı seçimi, usta bilgisi, ikram', () => {
  const pool = MUDAVIMLER.map((m) => m.id);
  it('tur üç bedava teklifle başlar; seçilen masaya oturur, ikinci seçim olmaz', () => {
    const run = newRun(7, pool);
    expect(run.teklif).toHaveLength(3);
    const id = run.teklif![1]!;
    expect(chooseStarter(run, 1)).toBe(true);
    expect(run.mudavimler.map((m) => m.id)).toEqual([id]);
    expect(run.teklif).toBeUndefined();
    expect(chooseStarter(run, 0)).toBe(false);
    expect(run.fis).toBe(0);
  });
  it('dükkânın gösterdiği hedef masadaki hedefle aynıdır (Kurt Usta dahil)', () => {
    const run = newRun(7, pool);
    run.bosses[0] = 'kurt';
    for (let masa = 0; masa < 3; masa++) {
      run.target = 1;
      play(run, [0]);
      collect(run);
      const soylenen = tableTarget(run);
      leaveShop(run);
      expect(run.target).toBe(soylenen);
    }
    expect(tableTarget(run, 0, 2)).toBeGreaterThan(tableTarget(run, 0, 1) * 1.3);
  });
  it("Renk Körü'nün rengi tur başında bellidir ve masada o renk kapanır", () => {
    const run = newRun(7, pool);
    run.bosses[0] = 'renkkoru';
    for (let masa = 0; masa < 2; masa++) {
      run.target = 1;
      play(run, [0]);
      collect(run);
      leaveShop(run);
    }
    expect(run.rule.deadColor).toBe(run.renkler![0]);
  });
  it('ikram yalnız sıradaki masada geçerlidir ve dükkânda bir kez alınır', () => {
    const run = newRun(7, pool);
    run.bosses[0] = 'cimri';
    run.target = 1;
    play(run, [0]);
    collect(run);
    run.fis = 20;
    expect(buyIkram(run, 'el')).toBe(true);
    expect(buyIkram(run, 'el')).toBe(false);
    expect(buyIkram(run, 'degis')).toBe(true);
    // 6 + (4 + 2): turdaki ikinci ikram 2 fiş pahalıdır.
    expect(run.fis).toBe(8);
    leaveShop(run);
    expect([run.hands, run.discards]).toEqual([5, 5]);
    run.target = 1;
    play(run, [0]);
    collect(run);
    leaveShop(run);
    // Cimri Usta masası, ikramsız: 4 el, 1 değiştirme.
    expect([run.hands, run.discards]).toEqual([4, 1]);
  });
});

describe('taş çekme ve süreli tur', () => {
  const pool = MUDAVIMLER.map((m) => m.id);
  // Çiftsiz, serisiz, kümesiz ıstaka: her taş başka renk-sayı, aynı renkte ardışık yok, okey yok.
  const stuck = (run: ReturnType<typeof newRun>): void => {
    run.okey = { c: 3, n: 13, wild: true };
    run.rack = [1, 4, 7, 10, 13].flatMap((n) => [0, 1, 2].map((c) => ({ id: id++, c, n: n + c > 13 ? n : n + c }))).slice(0, 14);
  };
  it('yalnız per yokken çekilir, masada en çok iki kez; puan değişmez', () => {
    const run = newRun(7, pool);
    run.okey = { c: 0, n: 1, wild: true };
    run.rack[0] = { id: id++, c: 0, n: 1 };
    expect(canDraw(run)).toBe(false); // okey her taşla çift
    stuck(run);
    expect(canDraw(run)).toBe(true);
    const deck = run.deck.length;
    run.deck.push({ id: id++, c: 3, n: 5 }, { id: id++, c: 3, n: 9 }, { id: id++, c: 3, n: 1 });
    expect(drawTile(run)).not.toBeNull();
    expect(drawTile(run)).not.toBeNull();
    expect(drawTile(run)).toBeNull();
    expect([run.rack.length, run.deck.length, run.score]).toEqual([16, deck + 1, 0]);
  });
  it('fazla yuvalar per açılınca kapanır; çekme bedeli ödülden düşer', () => {
    const run = newRun(7, pool);
    stuck(run);
    run.deck.push({ id: id++, c: 3, n: 5 });
    drawTile(run);
    expect(run.rack.length).toBe(15);
    play(run, [0]);
    expect(run.rack.length).toBe(14);
    expect(run.rack.every(Boolean)).toBe(true);
    run.target = 1;
    play(run, [1]);
    const rw = collect(run);
    expect(rw.cek).toBe(-CFG.cek.fis);
    expect(rw.total).toBe(rw.masa + rw.el + rw.degis + rw.mudavim + rw.sure + rw.cek);
  });
  it('süreli tur: süre biterse masa kaybedilir, per süre ekler, kalan süre fiş olur', () => {
    const run = newRun(7, pool, undefined, true);
    expect(run.sure).toBe(CFG.sure.ms);
    expect(tick(run, 1000)).toBe(false);
    play(run, [0]);
    expect(run.sure).toBe(CFG.sure.ms - 1000 + CFG.sure.perMs);
    run.target = 1;
    run.sure = 35_000;
    play(run, [0]);
    expect(collect(run).sure).toBe(Math.floor((35_000 + CFG.sure.perMs) / CFG.sure.fisMs));
    leaveShop(run);
    expect(run.sure).toBe(CFG.sure.ms);
    expect(tick(run, CFG.sure.ms)).toBe(true);
    expect(run.phase).toBe('kayip');
    expect(newRun(7, pool).sure).toBeUndefined();
    expect(tick(newRun(7, pool), 1e9)).toBe(false);
  });
});
