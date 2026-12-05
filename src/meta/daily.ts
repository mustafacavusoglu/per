// Günlük masa (herkese aynı tohum, günde bir puanlı deneme) ve seri (streak).
// Cihaz saatine güvenilir; yalnız saat geri alınınca seri bozulmaz.
import { hashSeed } from '../game/rng.ts';
import type { Profile } from './save.ts';
import { STARTERS } from './unlocks.ts';

const DAY = 864e5;
const MAX_FREEZES = 2;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Yerel tarih, YYYY-MM-DD. */
export function today(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Gün dizesini takvim günü sayısına çevirir (saat dilimi ve yaz saatinden bağımsız). */
export const dayNum = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!) / DAY;
};

/** ISO hafta, ör. "2026-W49". */
export function isoWeek(day: string): string {
  const n = dayNum(day);
  const dow = (new Date(n * DAY).getUTCDay() + 6) % 7; // Pazartesi 0
  const thursday = n - dow + 3; // haftanın yılı, perşembenin yılıdır
  const y = new Date(thursday * DAY).getUTCFullYear();
  return `${y}-W${pad(Math.floor((thursday - Date.UTC(y, 0, 1) / DAY) / 7) + 1)}`;
}

export const dailySeed = (day: string): number => hashSeed(`per:${day}`);

/** Günlük masada herkes aynı müdavimlerle oynar. */
export const DAILY_POOL = STARTERS;

export const canPlayDaily = (p: Profile, now: number): boolean => !(p.daily.day === today(now) && p.daily.played);

/** Puanlı günlük denemeyi başlatır; bugün oynandıysa null. Çağıran: newRun(seed, DAILY_POOL, day). */
export function startDaily(p: Profile, now: number): { day: string; seed: number } | null {
  if (!canPlayDaily(p, now)) return null;
  const day = today(now);
  p.daily = { day, played: true, bestScore: p.daily.day === day ? p.daily.bestScore : 0 };
  return { day, seed: dailySeed(day) };
}

/** Her ISO haftası bir koruma verir (en çok 2 birikir). */
export function grantWeeklyFreeze(p: Profile, now: number): void {
  const week = isoWeek(today(now));
  if (p.streak.freezeWeek === week) return;
  p.streak.freezeWeek = week;
  p.streak.freezes = Math.min(MAX_FREEZES, p.streak.freezes + 1);
}

/** Bugün masa geçildi: seriyi işler, güncel seriyi döndürür. */
export function touchStreak(p: Profile, now: number): number {
  grantWeeklyFreeze(p, now);
  const s = p.streak;
  const day = today(now);
  const gap = s.lastDay ? dayNum(day) - dayNum(s.lastDay) : 1;
  if (gap <= 0) return s.count; // bugün sayıldı ya da saat geri alındı
  const missed = gap - 1;
  if (!s.lastDay || s.count === 0) s.count = 1;
  else if (missed === 0) s.count += 1;
  else if (s.freezes >= missed) {
    s.freezes -= missed;
    s.count += 1;
  } else s.count = 1;
  s.lastDay = day;
  s.best = Math.max(s.best, s.count);
  return s.count;
}

/** Ekranda gösterilecek seri: korumalar kaçan günleri kapatamıyorsa 0. Profili değiştirmez. */
export function currentStreak(p: Profile, now: number): number {
  const s = p.streak;
  if (!s.lastDay) return 0;
  const missed = dayNum(today(now)) - dayNum(s.lastDay) - 1;
  // Bu haftanın koruması henüz verilmediyse onu da say.
  const freezes = Math.min(MAX_FREEZES, s.freezes + (s.freezeWeek === isoWeek(today(now)) ? 0 : 1));
  return missed <= 0 || freezes >= missed ? s.count : 0;
}
