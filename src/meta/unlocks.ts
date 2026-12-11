// Müdavim açılımları: 24 müdavim baştan açık (çarpanı katlayanlar ve büyüyenler dahil: dükkân ilk turdan derin olsun), kalan 7'si birer başarımla açılır.
// Koşul metni i18n'de: unlock.<id>.
import type { Run } from '../game/types.ts';
import type { Profile } from './save.ts';

export const STARTERS = [
  'cayci', 'simitci', 'narci', 'komurcu', 'balikci', 'limoncu', 'makinist',
  'bricci', 'tekci', 'tavlaci', 'muhasebeci', 'gazeteci', 'falci', 'radyo',
  'ikizler', 'nargileci', 'usta', 'asik', 'koleksiyoncu', 'emekli', 'berber',
  'defter', 'hafiz', 'konduktor',
];

export interface Unlock {
  id: string;
  check(p: Profile, run?: Run): boolean;
}

/** Masa şu an geçilmiş durumda mı (ödül ekranı ya da zafer). */
const cleared = (run?: Run): run is Run => !!run && run.score >= run.target && (run.phase === 'odul' || run.phase === 'zafer');

export const UNLOCKS: Unlock[] = [
  { id: 'yanci', check: (_p, r) => cleared(r) && r.handsPlayed === 1 }, // bir masayı tek elde geç
  { id: 'comert', check: (p) => p.stats.spareHands >= 30 }, // geçilen masalarda toplam 30 el artır
  { id: 'garson', check: (p) => p.best.kat >= 3 }, // 3. kata ulaş
  { id: 'yedici', check: (p) => p.stats.sevens >= 21 }, // içinde 7 olan 21 per
  { id: 'kasa', check: (_p, r) => !!r && r.fis >= 25 }, // bir turda 25 fiş biriktir
  { id: 'boncuk', check: (p) => p.stats.ustas >= 5 }, // 5 usta masası geç
  { id: 'patron', check: (p) => p.best.wins >= 1 }, // bir turu kazan
];

/** Yeni açılanları profile yazar ve döndürür. */
export function checkUnlocks(p: Profile, run?: Run): string[] {
  const out = UNLOCKS.filter((u) => !p.unlocked.includes(u.id) && u.check(p, run)).map((u) => u.id);
  p.unlocked.push(...out);
  return out;
}
