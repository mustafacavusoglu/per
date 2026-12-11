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
  /** Bu masada daha önce açılmış per türünün toplam çarpanı yarıya iner (Bozan Usta). */
  tekrar?: boolean;
  /** Bu sandalyelerdeki müdavimler bu masada puan katmaz (Yorgun Usta). */
  uyuyan?: number[];
}

/** Dükkândaki deste ürünü: bir rengi desteden çıkarır ya da bir sayıdan dört taş (her renkten bir) ekler. */
export type DesteUrun = { t: 'cikar'; c: number } | { t: 'ekle'; n: number };
/** Turda desteye yapılan kalıcı değişiklikler. */
export interface DesteMod {
  cikan?: number;
  ek: number[];
}

export interface Shop {
  mudavimler: (string | null)[];
  caylar: (PerKind | null)[];
  deste?: DesteUrun | null;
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
  /** Bu masada değiştirilen taş sayısı (Radyo bunu sayar). */
  degisenTas?: number;
  /** Bu masada çekilen taş sayısı (masa ödülünden fiş düşer). */
  cekilen?: number;
  /** Çekilen taşların açtığı, sıradaki per açılınca kapanacak fazla yuva sayısı. */
  ekYuva?: number;
  /** Süreli tur ise bu masada kalan süre (ms); yoksa tur süresizdir. */
  sure?: number;
  /** Bu turda alınan ikram sayısı; fiyat her alımda artar. */
  ikramAlinan?: number;
  /** Bu masada açılan per türleri (Bozan Usta yineleneni cezalandırır). */
  masaTurler?: PerKind[];
  deste?: DesteMod;
  score: number;
  target: number;
  fis: number;
  mudavimler: MudavimInst[];
  levels: Record<PerKind, number>;
  shop: Shop | null;
  /** Tur başında bedava seçilecek müdavimler; seçilince silinir. */
  teklif?: string[];
  /** Her katın Renk Körü ustası hangi rengi kapatır (usta baştan görünsün diye tur başında belli). */
  renkler?: number[];
  /** Sıradaki masa için alınan ikramlar (ek el, ek değiştirme). */
  ikram?: { el: number; degis: number };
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
  | ({ t: 'mud'; seat: number; i?: number } & Effect)
  /** Usta kuralı çarpanı `div`'e böldü; yeni çarpan `to`. */
  | { t: 'usta'; div: number; to: number };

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
  /** Kullanılmayan değiştirme hakları. */
  degis: number;
  mudavim: number;
  /** Süreli turda kalan süreden gelen fiş. */
  sure: number;
  /** Çekilen taşların bedeli (0 ya da eksi). */
  cek: number;
  total: number;
}
