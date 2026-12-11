// Kalıcı kayıt: profil ve yarım kalan tur. localStorage yoksa (Node, gizli sekme) bellekte tutar.
import type { PerKind } from '../game/per.ts';
import type { Run } from '../game/types.ts';
import { defById } from './quests.ts';
import { STARTERS } from './unlocks.ts';

export interface QuestItem {
  id: string;
  progress: number;
  done: boolean;
  claimed: boolean;
}

export interface Profile {
  /** Yumuşak para; yalnız kozmetik alır. */
  lokum: number;
  /** Açık müdavim id'leri. */
  unlocked: string[];
  /** Koleksiyon: en az bir kez masaya oturtulmuş müdavimler. */
  seen: string[];
  perCounts: Record<PerKind, number>;
  best: { hand: number; kat: number; wins: number; runs: number; longestSeri: number };
  /** Açılım koşulları için ömür boyu sayaçlar. */
  stats: {
    tables: number;
    ustas: number;
    wildPers: number;
    sevens: number;
    kume4: number;
    lastHand: number;
    spareHands: number;
  };
  streak: { count: number; best: number; lastDay: string; freezes: number; freezeWeek: string };
  daily: { day: string; played: boolean; bestScore: number };
  quests: { day: string; items: QuestItem[] };
  /** Kozmetik id'leri (ve `rozet.destekci`). */
  owned: string[];
  /** Satın alınmış kalıcı/tek seferlik ürün id'leri (geri yükleme için). */
  bought: string[];
  equipped: { tas: string; ortu: string };
  /** Kahvehane Üyeliği'nin bittiği an (ms); 0 = hiç alınmadı. */
  uyelikBitis: number;
  /** Keyif masasının en son açıldığı gün. */
  keyifDay: string;
  settings: { sound: boolean; haptics: boolean; lang: 'tr' | 'en' };
  tutorialDone: boolean;
  /** İlk açılış zamanı (ms); 0 = henüz yazılmadı. */
  firstSeen: number;
}

/** Turun meta katmanına ait ek alanları (düz JSON, turla birlikte kaydedilir). */
export type MetaRun = Run & {
  /** Keyif masası: rekora, açılımlara, görevlere sayılmaz. */
  keyif?: boolean;
  /** Turda açılan bütün ellerin puan toplamı (günlük masa skoru). */
  toplam?: number;
};

const PROFILE_KEY = 'per.profile.v1';
// v2: kurallar değişti (hedef eğrisi, ustalar); eski yarım turlar yüklenmez.
const RUN_KEY = 'per.run.v2';

export const defaultProfile = (): Profile => ({
  lokum: 0,
  unlocked: [...STARTERS],
  seen: [],
  perCounts: { tek: 0, cift: 0, kume: 0, seri: 0 },
  best: { hand: 0, kat: 0, wins: 0, runs: 0, longestSeri: 0 },
  stats: { tables: 0, ustas: 0, wildPers: 0, sevens: 0, kume4: 0, lastHand: 0, spareHands: 0 },
  streak: { count: 0, best: 0, lastDay: '', freezes: 0, freezeWeek: '' },
  daily: { day: '', played: false, bestScore: 0 },
  quests: { day: '', items: [] },
  owned: [],
  bought: [],
  equipped: { tas: 'tas.fildisi', ortu: 'ortu.cuha' },
  uyelikBitis: 0,
  keyifDay: '',
  settings: { sound: true, haptics: true, lang: 'tr' },
  tutorialDone: false,
  firstSeen: 0,
});

/** Kalıcı yazılamayan son değer (null = silindi). Varsa localStorage'daki eski değerden önce gelir. */
const mem = new Map<string, string | null>();

function read(key: string): string | null {
  if (mem.has(key)) return mem.get(key) ?? null;
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (!globalThis.localStorage) throw 0;
    if (value === null) globalThis.localStorage.removeItem(key);
    else globalThis.localStorage.setItem(key, value);
    mem.delete(key);
  } catch {
    mem.set(key, value);
  }
}

function parse(s: string | null): unknown {
  try {
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Kayıttaki değeri, tipi varsayılanla uyuşuyorsa alır; eksik/bozuk alanlar varsayılanda kalır. */
function merge<T>(def: T, saved: unknown): T {
  if (isObj(def)) {
    if (!isObj(saved)) return def;
    const out: Record<string, unknown> = { ...def };
    // Record<PerKind, …> gibi alanlarda bilinmeyen anahtar gelmez; yalnız varsayılandaki anahtarlar okunur.
    for (const k of Object.keys(def)) out[k] = merge((def as Record<string, unknown>)[k], saved[k]);
    return out as T;
  }
  if (Array.isArray(def)) return (Array.isArray(saved) ? saved : def) as T;
  return (typeof saved === typeof def ? saved : def) as T;
}

/** Kayıttan profil; çıkışta her zaman geçerlidir (eski/bozuk görev listesi ve bilinmeyen dil atılır). */
export function loadProfile(): Profile {
  const p = merge(defaultProfile(), parse(read(PROFILE_KEY)));
  // Atılan liste ensureQuests'te yeniden üretilir.
  if (!p.quests.items.every((i) => i && defById(i.id))) p.quests = defaultProfile().quests;
  if (p.settings.lang !== 'en') p.settings.lang = 'tr';
  return p;
}
export const saveProfile = (p: Profile): void => write(PROFILE_KEY, JSON.stringify(p));

export function loadRun(): MetaRun | null {
  const r = parse(read(RUN_KEY));
  // ponytail: yalnız sürüm ve birkaç alan denetlenir; Run şeması değişirse v artırılmalı.
  return isObj(r) && r.v === 1 && Array.isArray(r.rack) && isObj(r.rng) ? (r as unknown as MetaRun) : null;
}

export const saveRun = (run: MetaRun | null): void => write(RUN_KEY, run ? JSON.stringify(run) : null);
