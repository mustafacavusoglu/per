import { beforeEach, describe, expect, it } from 'vitest';
import { MUDAVIMLER } from '../game/mudavimler.ts';
import { collect, newRun } from '../game/run.ts';
import type { ScoreResult } from '../game/types.ts';
import { canPlayDaily, currentStreak, dailySeed, isoWeek, startDaily, today, touchStreak } from './daily.ts';
import { onCollected, onPlay, onRunEnd, onTableCleared, startPool } from './progress.ts';
import { claimQuest, ensureQuests, questsFor } from './quests.ts';
import { defaultProfile, loadProfile, loadRun, saveProfile, saveRun, type MetaRun, type Profile } from './save.ts';
import { type Billing, buyWithLokum, canBuy, canEquip, equippedNow, grant, purchase, restorePurchases, TestBilling, visibleProducts } from './store.ts';
import { STARTERS, UNLOCKS } from './unlocks.ts';

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();
const DAY = 864e5;
const NOW = at(2026, 12, 4);

const res = (kind: ScoreResult['per']['kind'], len: number, total = 100, values = [1, 2, 3], wild = [false]): ScoreResult => ({
  per: { kind, len, values, colors: values.map(() => 0), wild },
  level: 0,
  basePuan: 0,
  baseCarpan: 0,
  puan: 0,
  carpan: 0,
  total,
  events: [],
});

/** Geçilmiş (ödül ekranındaki) masa. */
const clearedRun = (): MetaRun => {
  const run: MetaRun = newRun(1, [...STARTERS]);
  run.score = run.target;
  run.phase = 'odul';
  return run;
};

let p: Profile;
beforeEach(() => {
  p = defaultProfile();
});

describe('kayıt', () => {
  it('gidiş-dönüş (Node: bellekte)', () => {
    expect(globalThis.localStorage).toBeUndefined();
    p.lokum = 77;
    p.owned.push('tas.sedef');
    saveProfile(p);
    expect(loadProfile()).toEqual(p);
    const run = newRun(5, ['cayci']);
    saveRun(run);
    expect(loadRun()).toEqual(run);
    saveRun(null);
    expect(loadRun()).toBeNull();
  });
  it('bozuk ya da eksik kayıt varsayılanlarla birleşir', () => {
    // Üstteki test bellek yedeğini kullandı; burada bozuk metin yazabilmek için localStorage takılır.
    const m = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
      key: () => null,
      length: 0,
    };
    // Üstteki testin bellek kopyaları localStorage'dan önce okunur; başarılı yazma onları siler.
    saveProfile(defaultProfile());
    saveRun(null);
    localStorage.setItem('per.profile.v1', '{bozuk');
    expect(loadProfile()).toEqual(defaultProfile());
    localStorage.setItem('per.profile.v1', JSON.stringify({ lokum: 5, best: { hand: 900 }, settings: 'x', owned: 3 }));
    const q = loadProfile();
    expect(q.lokum).toBe(5);
    expect(q.best).toEqual({ ...defaultProfile().best, hand: 900 });
    expect(q.settings).toEqual(defaultProfile().settings);
    expect(q.owned).toEqual([]);
    expect(q.unlocked).toEqual(STARTERS);
    localStorage.setItem('per.run.v2', '{"v":2}');
    expect(loadRun()).toBeNull();
  });
  it('bozuk görev listesi ve bilinmeyen dil açılışta atılır', () => {
    const quest = (id: string) => ({ id, progress: 1, done: true, claimed: false });
    localStorage.setItem('per.profile.v1', JSON.stringify({ quests: { day: '2026-12-04', items: [null, quest('kume3'), quest('cift5')] }, settings: { lang: 'de' } }));
    let q = loadProfile();
    expect(q.quests).toEqual(defaultProfile().quests);
    expect(q.settings.lang).toBe('tr');
    localStorage.setItem('per.profile.v1', JSON.stringify({ quests: { day: '2026-12-04', items: [quest('eski-gorev'), quest('kume3'), quest('cift5')] }, settings: { lang: 'en' } }));
    q = loadProfile();
    expect(q.quests).toEqual(defaultProfile().quests);
    expect(q.settings.lang).toBe('en');
    ensureQuests(q, NOW);
    expect(q.quests.items.map((i) => i.id)).toEqual(questsFor('2026-12-04'));
  });
  it('yazma başarısızsa son değer bellekten okunur; başarılı yazma bellek kopyasını siler', () => {
    const m = new Map<string, string>();
    let full = false;
    globalThis.localStorage = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error('QuotaExceededError');
        m.set(k, v);
      },
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
      key: () => null,
      length: 0,
    };
    saveRun(newRun(1, ['cayci']));
    full = true;
    saveRun(newRun(2, ['cayci']));
    expect(loadRun()?.seed).toBe(2);
    full = false;
    saveRun(newRun(3, ['cayci']));
    m.set('per.run.v2', JSON.stringify(newRun(4, ['cayci'])));
    expect(loadRun()?.seed).toBe(4);
  });
});

describe('günlük masa ve seri', () => {
  it('tarih ve ISO hafta', () => {
    expect(today(NOW)).toBe('2026-12-04');
    expect(isoWeek('2026-12-04')).toBe('2026-W49');
    expect(isoWeek('2027-01-01')).toBe('2026-W53');
    expect(isoWeek('2026-01-01')).toBe('2026-W01');
    expect(dailySeed('2026-12-04')).toBe(dailySeed('2026-12-04'));
    expect(dailySeed('2026-12-04')).not.toBe(dailySeed('2026-12-05'));
  });
  it('günde tek puanlı deneme', () => {
    expect(startDaily(p, NOW)).toEqual({ day: '2026-12-04', seed: dailySeed('2026-12-04') });
    expect(canPlayDaily(p, NOW)).toBe(false);
    expect(startDaily(p, NOW + 3600e3)).toBeNull();
    expect(canPlayDaily(p, NOW + DAY)).toBe(true);
  });
  it('ardışık gün artar, aynı gün değişmez', () => {
    expect(touchStreak(p, NOW)).toBe(1);
    expect(touchStreak(p, NOW + 3600e3)).toBe(1);
    expect(touchStreak(p, NOW + DAY)).toBe(2);
    expect(touchStreak(p, NOW + 2 * DAY)).toBe(3);
    expect(p.streak.best).toBe(3);
  });
  it('kaçan gün korumayla kapanır', () => {
    touchStreak(p, at(2026, 12, 1)); // salı; haftanın koruması verildi
    touchStreak(p, at(2026, 12, 2));
    expect(p.streak.freezes).toBe(1);
    expect(currentStreak(p, at(2026, 12, 4))).toBe(2);
    expect(touchStreak(p, at(2026, 12, 4))).toBe(3); // perşembe kaçtı
    expect(p.streak.freezes).toBe(0);
  });
  it('korumasız kaçan gün seriyi 1e döndürür', () => {
    touchStreak(p, at(2026, 12, 1));
    touchStreak(p, at(2026, 12, 2));
    p.streak.freezes = 0;
    expect(currentStreak(p, at(2026, 12, 4))).toBe(0);
    expect(touchStreak(p, at(2026, 12, 4))).toBe(1);
  });
  it('saat geri alınırsa seri bozulmaz', () => {
    touchStreak(p, NOW);
    touchStreak(p, NOW + DAY);
    expect(touchStreak(p, NOW - 5 * DAY)).toBe(2);
    expect(p.streak.lastDay).toBe('2026-12-05');
    expect(touchStreak(p, NOW + 2 * DAY)).toBe(3);
  });
  it('haftalık koruma: haftada bir, en çok 2', () => {
    touchStreak(p, at(2026, 12, 1));
    expect(p.streak.freezes).toBe(1);
    touchStreak(p, at(2026, 12, 6)); // aynı hafta
    expect(p.streak.freezes).toBe(1);
    for (let w = 1; w <= 3; w++) touchStreak(p, at(2026, 12, 6) + w * 7 * DAY);
    expect(p.streak.freezes).toBe(2);
  });
});

describe('günlük görevler', () => {
  it('aynı gün herkese aynı 3 görev', () => {
    expect(questsFor('2026-12-04')).toEqual(questsFor('2026-12-04'));
    expect(new Set(questsFor('2026-12-04')).size).toBe(3);
    ensureQuests(p, NOW);
    expect(p.quests.items.map((i) => i.id)).toEqual(questsFor('2026-12-04'));
  });
  it('ilerleme, ödül, bonus ve üyelikte ×2', () => {
    p.quests = { day: today(NOW), items: ['kume3', 'masa2', 'okey'].map((id) => ({ id, progress: 0, done: false, claimed: false })) };
    const run = clearedRun();
    expect(onPlay(p, run, res('kume', 3), NOW)).toEqual([]);
    onPlay(p, run, res('kume', 3), NOW);
    expect(onPlay(p, run, res('kume', 4, 100, [5, 5, 5, 5], [true, false, false, false]), NOW)).toEqual(['kume3', 'okey']);
    expect(onTableCleared(p, run, NOW).questsDone).toEqual([]);
    expect(onTableCleared(p, run, NOW).questsDone).toEqual(['masa2']);
    expect(claimQuest(p, 'kume3', NOW)).toBe(10);
    expect(claimQuest(p, 'kume3', NOW)).toBe(0);
    p.uyelikBitis = NOW + DAY;
    expect(claimQuest(p, 'okey', NOW)).toBe(20);
    expect(claimQuest(p, 'masa2', NOW)).toBe((15 + 30) * 2);
    expect(p.lokum).toBe(10 + 20 + 90);
  });
  it('gün dönünce bitmiş ama alınmamış görevin ödülü verilir', () => {
    p.quests = { day: today(NOW), items: ['kume3', 'masa2', 'okey'].map((id) => ({ id, progress: 0, done: false, claimed: false })) };
    p.quests.items[0]!.done = true; // kume3: 10, alınmamış
    p.quests.items[1]!.done = p.quests.items[1]!.claimed = true; // alınmış: yeniden verilmez
    ensureQuests(p, NOW + DAY);
    expect(p.lokum).toBe(10);
    expect(p.quests.day).toBe('2026-12-05');
  });
  it('gece yarısını geçen el bugünün görevlerine sayılır', () => {
    ensureQuests(p, at(2026, 12, 4, 23));
    onPlay(p, clearedRun(), res('tek', 1), at(2026, 12, 5, 0));
    expect(p.quests.day).toBe('2026-12-05');
  });
  it('saat geri alınınca görevler yenilenmez', () => {
    ensureQuests(p, NOW + DAY);
    p.quests.items[0]!.progress = 1;
    ensureQuests(p, NOW);
    expect(p.quests.day).toBe('2026-12-05');
    expect(p.quests.items[0]!.progress).toBe(1);
  });
  it('bilinmeyen görev kimliği ödülde çökertmez', () => {
    p.quests = { day: today(NOW), items: [{ id: 'eski-gorev', progress: 1, done: true, claimed: false }, { id: 'kume3', progress: 0, done: false, claimed: false }] };
    expect(claimQuest(p, 'eski-gorev', NOW)).toBe(0);
  });
  it('gün değişince görevler yenilenir', () => {
    ensureQuests(p, NOW);
    p.quests.items[0]!.progress = 1;
    ensureQuests(p, NOW + DAY);
    expect(p.quests.day).toBe('2026-12-05');
    expect(p.quests.items.every((i) => i.progress === 0)).toBe(true);
  });
});

describe('açılımlar ve ilerleme', () => {
  it('24 açık, 7 açılımlı, hepsi müdavim', () => {
    const ids = MUDAVIMLER.map((m) => m.id);
    expect(STARTERS).toHaveLength(24);
    expect(UNLOCKS).toHaveLength(7);
    expect([...STARTERS, ...UNLOCKS.map((u) => u.id)].sort()).toEqual([...ids].sort());
    expect(startPool(p)).toHaveLength(24);
  });
  it('sayaçlarla açılır, bir kez döner', () => {
    const run = clearedRun();
    run.handsPlayed = 3;
    for (let i = 0; i < 21; i++) onPlay(p, run, res('kume', 3, 100, [7, 7, 7]));
    onPlay(p, run, res('seri', 5, 400));
    const out = onTableCleared(p, run, NOW);
    expect(out.unlocked).toEqual(['yedici']);
    expect(out.streak).toBe(1);
    expect(onTableCleared(p, run, NOW).unlocked).toEqual([]);
    expect(p.best.hand).toBe(400);
    expect(startPool(p)).toContain('yedici');
  });
  it('tur içi koşullar: tek elde masa, 25 fiş, kazanma', () => {
    const run = clearedRun();
    run.handsPlayed = 1;
    run.fis = 25;
    expect(onTableCleared(p, run, NOW).unlocked).toEqual(['yanci', 'kasa']);
    run.kat = 8;
    run.phase = 'zafer';
    run.stats.tables = 24;
    const end = onRunEnd(p, run, true, NOW);
    expect(end).toEqual({ lokum: 24 * 2 + 40, unlocked: ['garson', 'patron'] });
    expect(p.best.kat).toBe(8);
  });
  it('masa ödülüyle gelen fiş collect sonrası sayılır, bir kez bildirilir', () => {
    p.quests = { day: today(NOW), items: ['fis15', 'masa2', 'per10'].map((id) => ({ id, progress: 0, done: false, claimed: false })) };
    const run = clearedRun();
    run.fis = 13; // masa ödülü en az 2 fiş
    onTableCleared(p, run, NOW);
    collect(run);
    expect(onCollected(p, run)).toEqual({ unlocked: [], questsDone: ['fis15'] });
    expect(p.quests.items[1]!.progress).toBe(1); // masa2 yeniden sayılmadı
    const run2 = clearedRun();
    run2.fis = 23;
    expect(onTableCleared(p, run2, NOW).unlocked).not.toContain('kasa');
    collect(run2);
    expect(onCollected(p, run2)).toEqual({ unlocked: ['kasa'], questsDone: [] });
    expect(onCollected(p, run2)).toEqual({ unlocked: [], questsDone: [] });
    expect(onCollected(p, { ...run2, keyif: true, fis: 99 })).toEqual({ unlocked: [], questsDone: [] });
  });
  it('günlük masa skoru ve keyif masası', () => {
    const d = startDaily(p, NOW)!;
    const run: MetaRun = newRun(d.seed, [...STARTERS], d.day);
    onPlay(p, run, res('tek', 1, 50));
    onPlay(p, run, res('tek', 1, 70));
    onRunEnd(p, run, false, NOW);
    expect(p.daily.bestScore).toBe(120);
    const keyif: MetaRun = { ...clearedRun(), keyif: true };
    const before = JSON.stringify(p);
    onPlay(p, keyif, res('seri', 6, 9999));
    onTableCleared(p, keyif, NOW);
    onRunEnd(p, keyif, true, NOW);
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe('mağaza', () => {
  it('çift dokunuş tek ödeme alır; kilit hatada da bırakılır', async () => {
    let calls = 0;
    const slow: Billing = {
      buy: async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 5));
        return true;
      },
      restore: async () => [],
    };
    p.uyelikBitis = NOW + 29 * DAY;
    expect(await Promise.all([purchase(slow, p, 'p.uyelik30', NOW), purchase(slow, p, 'p.uyelik30', NOW)])).toEqual([true, false]);
    expect(calls).toBe(1);
    expect(p.uyelikBitis).toBe(NOW + 59 * DAY);
    const broken: Billing = { buy: () => Promise.reject(new Error('ağ')), restore: async () => [] };
    await expect(purchase(broken, p, 'p.destekci', NOW)).rejects.toThrow();
    expect(await purchase(new TestBilling(), p, 'p.destekci', NOW)).toBe(true);
  });
  it('süresiz ürün yeniden alımda ya da geri yüklemede tekrar işlenmez', async () => {
    grant(p, 'p.hosgeldin', NOW);
    grant(p, 'p.hosgeldin', NOW);
    expect(p.lokum).toBe(300);
    const q = defaultProfile();
    const bill: Billing = { buy: async () => true, restore: async () => ['p.hosgeldin', 'p.hosgeldin'] };
    expect(await restorePurchases(bill, q, NOW)).toEqual(['p.hosgeldin']);
    expect(q.lokum).toBe(300);
  });
  it('lokumla satın alma', () => {
    p.lokum = 500;
    expect(buyWithLokum(p, 'tas.sedef')).toBe(false); // 600
    expect(buyWithLokum(p, 'ortu.bordo')).toBe(true);
    expect(buyWithLokum(p, 'ortu.bordo')).toBe(false); // zaten var
    expect(buyWithLokum(p, 'tas.usta')).toBe(false); // lokumla satılmaz
    expect(p.lokum).toBe(200);
    expect(p.owned).toEqual(['ortu.bordo']);
  });
  it('üyelik 60 günü geçemez, ödenen süre kırpılmaz', () => {
    expect(canBuy(p, 'p.uyelik30', NOW)).toBe(true);
    grant(p, 'p.uyelik30', NOW);
    grant(p, 'p.uyelik30', NOW);
    expect(p.uyelikBitis).toBe(NOW + 60 * DAY);
    expect(canBuy(p, 'p.uyelik7', NOW)).toBe(false);
    expect(canBuy(p, 'p.uyelik7', NOW + 7 * DAY)).toBe(true);
    grant(p, 'p.uyelik7', NOW + DAY); // sınır dışı gelse de tam verilir
    expect(p.uyelikBitis).toBe(NOW + 67 * DAY);
  });
  it('üyelikle kuşanma; bitince varsayılana döner; destekçi ürünleri hariç', () => {
    expect(canEquip(p, 'tas.mermer', NOW)).toBe(false);
    grant(p, 'p.uyelik7', NOW);
    expect(canEquip(p, 'tas.mermer', NOW)).toBe(true);
    expect(canEquip(p, 'tas.usta', NOW)).toBe(false);
    p.equipped.tas = 'tas.mermer';
    expect(equippedNow(p, NOW + 8 * DAY).tas).toBe('tas.fildisi');
  });
  it('hoş geldin tepsisi 72 saat, tek sefer', async () => {
    p.firstSeen = NOW;
    expect(visibleProducts(p, NOW).map((x) => x.id)).toContain('p.hosgeldin');
    expect(visibleProducts(p, NOW + 73 * 3600e3).map((x) => x.id)).not.toContain('p.hosgeldin');
    expect(await purchase(new TestBilling(), p, 'p.hosgeldin', NOW)).toBe(true);
    expect(p.lokum).toBe(300);
    expect(p.owned).toContain('tas.sedef');
    expect(canBuy(p, 'p.hosgeldin', NOW)).toBe(false);
    expect(canBuy(p, 'p.tas.sedef', NOW)).toBe(false);
    grant(p, 'p.destekci', NOW);
    expect(canEquip(p, 'ortu.usta', NOW)).toBe(true);
    expect(p.owned).toContain('rozet.destekci');
  });
});
