import { describe, expect, it } from 'vitest';
import { MUDAVIMLER } from './mudavimler.ts';
import { findPers } from './per.ts';
import { collect, discard, leaveShop, newRun, play, preview } from './run.ts';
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
    expect(perBase('seri', 3, 0)).toEqual({ puan: 30, carpan: 2 });
    expect(perBase('seri', 6, 0)).toEqual({ puan: 60, carpan: 5 });
    expect(perBase('kume', 4, 1)).toEqual({ puan: 80, carpan: 7 });
    expect(perBase('seri', 5, 0, { halfKind: 'seri' }).carpan).toBe(2);
  });
  it('müdavimler sırayla uygulanır', () => {
    const run = newRun(1, pool);
    run.okey = okey;
    run.mudavimler = [{ id: 'cayci', n: 0 }, { id: 'patron', n: 0 }];
    const r = scorePlay(run, [t(0, 5), t(0, 6), t(0, 7)])!;
    // (30 + 18) × (2 + 8) × 1.3
    expect(r.total).toBe(624);
    expect(r.events.filter((e) => e.t === 'mud')).toHaveLength(2);
  });
  it('renk körü ustada ölü renk puan vermez', () => {
    const run = newRun(1, pool);
    run.okey = okey;
    run.rule.deadColor = 0;
    expect(scorePlay(run, [t(0, 5), t(0, 6), t(0, 7)])!.total).toBe(30 * 2);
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
    expect(rw.total).toBe(2 + 3); // küçük masa 2 fiş + kalan 3 el
    expect(run.phase).toBe('dukkan');
    expect(run.shop!.mudavimler).toHaveLength(3);
    leaveShop(run);
    expect([run.kat, run.masa, run.phase]).toEqual([0, 1, 'masa']);
  });
});
