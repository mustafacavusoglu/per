// Bir turun (run) kayda yazılabilen durumu ve ortak tipler.
import type { Per, PerKind } from './per.ts';
import type { Rng } from './rng.ts';
import type { Okey, Tile } from './tiles.ts';

export interface MudavimInst {
  id: string;
  /** Biriken sayaç (ör. Hesap Defteri'nin geçtiği masa sayısı). */
  n: number;
}

/** Usta masasının koyduğu kural değişiklikleri. */
export interface Rule {
  /** Bu renkteki taşlar puan vermez, müdavimleri tetiklemez. */
  deadColor?: number;
  /** Bu per türünün taban çarpanı yarıya iner. */
  halfKind?: PerKind;
}

export interface Shop {
  mudavimler: (string | null)[];
  caylar: (PerKind | null)[];
  rerollCost: number;
}

export interface RunStats {
  plays: Record<PerKind, number>;
  bestHand: number;
  longestSeri: number;
  tables: number;
  wildsPlayed: number;
  discards: number;
}

export type Phase = 'masa' | 'odul' | 'dukkan' | 'kayip' | 'zafer';

export interface Run {
  v: 1;
  seed: number;
  rng: Rng;
  /** Günlük masa ise tarih (YYYY-MM-DD). */
  daily?: string;
  /** Bu turda dükkâna gelebilecek müdavimler. */
  pool: string[];
  kat: number;
  masa: number;
  phase: Phase;
  /** Her katın usta masasındaki usta. */
  bosses: string[];
  deck: Tile[];
  /** Istaka yuvaları; boş yuva null. Sıra, ekrandaki sıradır. */
  rack: (Tile | null)[];
  gosterge: Tile;
  okey: Okey;
  rule: Rule;
  hands: number;
  discards: number;
  handsPlayed: number;
  discardsUsed: number;
  score: number;
  target: number;
  fis: number;
  mudavimler: MudavimInst[];
  levels: Record<PerKind, number>;
  shop: Shop | null;
  stats: RunStats;
}

export interface Effect {
  puan?: number;
  carpan?: number;
  /** Çarpanı çarpar (×). */
  x?: number;
}

export type ScoreEvent =
  | { t: 'tile'; i: number; puan: number }
  | ({ t: 'mud'; seat: number; i?: number } & Effect);

export interface ScoreResult {
  per: Per;
  level: number;
  basePuan: number;
  baseCarpan: number;
  puan: number;
  carpan: number;
  total: number;
  /** Arayüzün sırayla oynatacağı adımlar. */
  events: ScoreEvent[];
}

export interface Reward {
  masa: number;
  el: number;
  mudavim: number;
  total: number;
}
