// Oyun olaylarını meta katmanına bağlayan tek giriş noktası. Yalnız profili değiştirir; saveProfile'ı çağıran yapar.
// Keyif masası (run.keyif) hiçbir şeye sayılmaz.
import { CFG } from '../game/config.ts';
import { MUDAVIMLER } from '../game/mudavimler.ts';
import { isUstaMasasi } from '../game/run.ts';
import type { ScoreResult } from '../game/types.ts';
import { touchStreak } from './daily.ts';
import { advanceQuests, ensureQuests } from './quests.ts';
import type { MetaRun, Profile } from './save.ts';
import { checkUnlocks } from './unlocks.ts';

const LOKUM_MASA = 2;
const LOKUM_ZAFER = 40;

function see(p: Profile, run: MetaRun): void {
  for (const m of run.mudavimler) if (!p.seen.includes(m.id)) p.seen.push(m.id);
}

const bestKat = (p: Profile, run: MetaRun): void => void (p.best.kat = Math.max(p.best.kat, Math.min(run.kat + 1, CFG.katlar)));

/** play() başarılı olunca. Yeni biten görevleri döndürür. */
export function onPlay(p: Profile, run: MetaRun, r: ScoreResult, now = Date.now()): string[] {
  run.toplam = (run.toplam ?? 0) + r.total;
  if (run.keyif) return [];
  // Gece yarısını geçen el dünün görevine değil bugünkünü ilerletsin.
  ensureQuests(p, now);
  p.perCounts[r.per.kind] += 1;
  p.best.hand = Math.max(p.best.hand, r.total);
  if (r.per.kind === 'seri') p.best.longestSeri = Math.max(p.best.longestSeri, r.per.len);
  if (r.per.wild.some(Boolean)) p.stats.wildPers += 1;
  if (r.per.values.includes(7)) p.stats.sevens += 1;
  if (r.per.kind === 'kume' && r.per.len === 4) p.stats.kume4 += 1;
  see(p, run);
  return advanceQuests(p, (q) => q.play?.(r));
}

/** Masa geçilince: play() fazı 'odul' yaptıktan sonra, collect()'ten ÖNCE çağrılır. */
export function onTableCleared(p: Profile, run: MetaRun, now: number): { unlocked: string[]; questsDone: string[]; streak: number } {
  if (run.keyif) return { unlocked: [], questsDone: [], streak: p.streak.count };
  const s = p.stats;
  s.tables += 1;
  if (isUstaMasasi(run)) s.ustas += 1;
  if (run.hands === 0) s.lastHand += 1;
  s.spareHands += run.hands;
  bestKat(p, run);
  see(p, run);
  ensureQuests(p, now);
  const questsDone = advanceQuests(p, (q) => q.table?.(run));
  const streak = touchStreak(p, now);
  return { unlocked: checkUnlocks(p, run), questsDone, streak };
}

/** collect()'ten hemen sonra: masa ödülüyle artan fişe bağlı kilit ve görevleri yeniden denetler.
 *  Sayaçlar onTableCleared'dan beri değişmediği için yalnız fişe bağlı koşullar yeni sağlanabilir;
 *  görevlerden yalnız `best` olanlar (en yüksek değer, toplanmaz) yeniden denetlenir. */
export function onCollected(p: Profile, run: MetaRun): { unlocked: string[]; questsDone: string[] } {
  if (run.keyif) return { unlocked: [], questsDone: [] };
  const questsDone = advanceQuests(p, (q) => (q.best ? q.table?.(run) : undefined));
  return { unlocked: checkUnlocks(p, run), questsDone };
}

/** Tur bitince (kayıp ya da zafer; zaferde son collect()'ten sonra). */
export function onRunEnd(p: Profile, run: MetaRun, won: boolean, _now: number): { lokum: number; unlocked: string[] } {
  if (run.keyif) return { lokum: 0, unlocked: [] };
  p.best.runs += 1;
  if (won) p.best.wins += 1;
  bestKat(p, run);
  if (run.daily && run.daily === p.daily.day) p.daily.bestScore = Math.max(p.daily.bestScore, run.toplam ?? 0);
  const lokum = run.stats.tables * LOKUM_MASA + (won ? LOKUM_ZAFER : 0);
  p.lokum += lokum;
  return { lokum, unlocked: checkUnlocks(p, run) };
}

/** Yeni tur için açık müdavimler (müdavim listesindeki sırayla). */
export const startPool = (p: Profile): string[] => MUDAVIMLER.map((m) => m.id).filter((id) => p.unlocked.includes(id));
