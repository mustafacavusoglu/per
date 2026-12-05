// Günlük 3 görev: güne göre tohumlu seçilir (herkese aynı). Metin i18n'de: quest.<id>.
import { hashSeed, shuffle } from '../game/rng.ts';
import { isUstaMasasi } from '../game/run.ts';
import type { Run, ScoreResult } from '../game/types.ts';
import { dayNum, today } from './daily.ts';
import type { Profile } from './save.ts';
import { uyelikActive } from './store.ts';

export interface QuestDef {
  id: string;
  target: number;
  /** Lokum ödülü. */
  reward: number;
  /** Açılan her el için ilerleme. */
  play?(r: ScoreResult): number;
  /** Geçilen her masa için ilerleme (ödül ekranında, collect'ten önce). */
  table?(run: Run): number;
  /** İlerleme toplanmaz, en yüksek değer tutulur. */
  best?: boolean;
}

export const QUESTS: QuestDef[] = [
  { id: 'kume3', target: 3, reward: 10, play: (r) => +(r.per.kind === 'kume') },
  { id: 'cift5', target: 5, reward: 10, play: (r) => +(r.per.kind === 'cift') },
  { id: 'seri5', target: 1, reward: 15, play: (r) => +(r.per.kind === 'seri' && r.per.len >= 5) },
  { id: 'el300', target: 1, reward: 10, play: (r) => +(r.total >= 300) },
  { id: 'okey', target: 1, reward: 10, play: (r) => +r.per.wild.some(Boolean) },
  { id: 'per10', target: 10, reward: 10, play: () => 1 },
  { id: 'masa2', target: 2, reward: 15, table: () => 1 },
  { id: 'temiz', target: 1, reward: 20, table: (run) => +(run.discardsUsed === 0) },
  { id: 'hizli', target: 1, reward: 20, table: (run) => +(run.handsPlayed <= 2) },
  { id: 'usta', target: 1, reward: 25, table: (run) => +isUstaMasasi(run) },
  { id: 'fis15', target: 15, reward: 20, table: (run) => run.fis, best: true },
];

export const ALL_DONE_BONUS = 30;
const PER_DAY = 3;

export const defById = (id: string): QuestDef | undefined => QUESTS.find((q) => q.id === id);

export const questsFor = (day: string): string[] =>
  shuffle({ s: hashSeed(`gorev:${day}`) }, QUESTS.map((q) => q.id)).slice(0, PER_DAY);

/** Gün ileri gittiyse yeni görevleri yazar; önce bitmiş ama alınmamış görevlerin ödülünü verir.
 *  Saat geri alınınca görevler yenilenmez (aksi hâlde saatle oynayıp sınırsız lokum alınırdı). */
export function ensureQuests(p: Profile, now: number): void {
  const day = today(now);
  if (dayNum(day) <= dayNum(p.quests.day) && p.quests.items.length === PER_DAY) return;
  for (const it of p.quests.items) if (it.done) claimQuest(p, it.id, now);
  p.quests = { day, items: questsFor(day).map((id) => ({ id, progress: 0, done: false, claimed: false })) };
}

/** İlerletir; yeni biten görev id'lerini döndürür. */
export function advanceQuests(p: Profile, amount: (q: QuestDef) => number | undefined): string[] {
  const out: string[] = [];
  for (const it of p.quests.items) {
    const q = defById(it.id);
    const a = q && !it.done ? amount(q) : undefined;
    if (!q || !a) continue;
    it.progress = Math.min(q.target, q.best ? Math.max(it.progress, a) : it.progress + a);
    if (it.progress >= q.target) {
      it.done = true;
      out.push(it.id);
    }
  }
  return out;
}

/** Biten görevin lokumunu verir (üyelikte ×2; üçü de alınınca bonus). Verilen lokumu döndürür. */
export function claimQuest(p: Profile, id: string, now: number): number {
  const it = p.quests.items.find((i) => i.id === id);
  if (!it || !it.done || it.claimed) return 0;
  it.claimed = true;
  let lokum = defById(id)?.reward ?? 0;
  if (p.quests.items.every((i) => i.claimed)) lokum += ALL_DONE_BONUS;
  if (uyelikActive(p, now)) lokum *= 2;
  p.lokum += lokum;
  return lokum;
}
