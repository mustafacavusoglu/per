// Bir elin puanı: (per tabanı + taş değerleri + ekler) × çarpan. Adımlar arayüz için sırayla kaydedilir.
import { PER_BASE } from './config.ts';
import { mudavimById } from './mudavimler.ts';
import { findPers, type Per, type PerKind } from './per.ts';
import type { Tile } from './tiles.ts';
import type { Effect, Rule, Run, ScoreEvent, ScoreResult } from './types.ts';

export function perBase(kind: PerKind, len: number, level: number, rule: Rule = {}): { puan: number; carpan: number } {
  const b = PER_BASE[kind];
  let puan = b.puan + b.lvPuan * level;
  let carpan = b.carpan + b.lvCarpan * level;
  if (kind === 'kume' && len === 4) {
    puan += 30;
    carpan += 2;
  }
  if (kind === 'seri') {
    puan += 10 * (len - 3);
    carpan += len - 3;
  }
  if (rule.halfKind === kind) carpan = Math.max(1, Math.ceil(carpan / 2));
  return { puan, carpan };
}

/** Seçimi en çok puan veren per olarak puanlar; per değilse null. Durumu değiştirmez. */
export function scorePlay(run: Run, sel: Tile[]): (ScoreResult & { tiles: Tile[] }) | null {
  let best: (ScoreResult & { tiles: Tile[] }) | null = null;
  for (const per of findPers(sel, run.okey)) {
    const o = ordered(sel, per);
    const r = { ...scoreOne(run, o.tiles, o.per), tiles: o.tiles };
    if (!best || r.total > best.total) best = r;
  }
  return best;
}

/** Taşları masaya dizilecekleri sıraya koyar: seri küçükten büyüğe (13'ten sonraki 1 sonda), küme renge göre. */
function ordered(tiles: Tile[], per: Per): { tiles: Tile[]; per: Per } {
  const wraps = per.kind === 'seri' && per.values.includes(13) && !per.values.includes(2);
  const key = (i: number): number => (per.kind === 'kume' ? per.colors[i]! : per.values[i] === 1 && wraps ? 14 : per.values[i]!);
  const idx = tiles.map((_, i) => i).sort((a, b) => key(a) - key(b));
  return {
    tiles: idx.map((i) => tiles[i]!),
    per: { ...per, values: idx.map((i) => per.values[i]!), colors: idx.map((i) => per.colors[i]!), wild: idx.map((i) => per.wild[i]!) },
  };
}

function scoreOne(run: Run, tiles: Tile[], per: Per): ScoreResult {
  const level = run.levels[per.kind];
  const base = perBase(per.kind, per.len, level, run.rule);
  let puan = base.puan;
  let carpan = base.carpan;
  const events: ScoreEvent[] = [];
  const apply = (e: Effect): void => {
    puan += e.puan ?? 0;
    carpan += e.carpan ?? 0;
    if (e.x) carpan *= e.x;
  };

  for (let i = 0; i < tiles.length; i++) {
    if (per.colors[i] === run.rule.deadColor) continue;
    const value = per.values[i]!;
    puan += value;
    events.push({ t: 'tile', i, puan: value });
    run.mudavimler.forEach((inst, seat) => {
      const e = mudavimById(inst.id).tile?.({ per, i, value, color: per.colors[i]!, wild: per.wild[i]!, run, inst });
      if (e) {
        apply(e);
        events.push({ t: 'mud', seat, i, ...e });
      }
    });
  }

  const rackLeft = run.rack.filter(Boolean).length - tiles.length;
  run.mudavimler.forEach((inst, seat) => {
    const e = mudavimById(inst.id).hand?.({ per, tiles, run, inst, rackLeft });
    if (e) {
      apply(e);
      events.push({ t: 'mud', seat, ...e });
    }
  });

  return { per, level, basePuan: base.puan, baseCarpan: base.carpan, puan, carpan, total: Math.floor(puan * carpan), events };
}
