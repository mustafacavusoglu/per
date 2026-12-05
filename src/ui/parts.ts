// Ekranlar arasında ortak küçük parçalar: müdavim amblemi, küçük taş, per adı, fiyat.
import { mudavimById } from '../game/mudavimler.ts';
import type { Per } from '../game/per.ts';
import type { MudavimInst, Run } from '../game/types.ts';
import { fmt, getLang, t } from '../i18n/index.ts';
import { icon } from './icons.ts';

export const mudName = (id: string): string => t(`mud.${id}.ad`);
export const mudDesc = (id: string): string => t(`mud.${id}.ne`, ...mudavimById(id).v.map(fmt));

export function emblem(id: string, lg = false): string {
  const d = mudavimById(id);
  return `<span class="emb ${lg ? 'lg' : ''}" style="--h:${d.hue}">${icon(d.icon, lg ? 30 : 22)}</span>`;
}

export function seatHtml(m: MudavimInst | undefined, i: number, run: Run): string {
  if (!m) return `<div class="seat empty" data-seat="${i}"></div>`;
  const n = mudavimById(m.id).counter?.(m, run);
  return `<button class="seat" data-a="seat" data-seat="${i}">${emblem(m.id)}<span class="nm">${mudName(m.id)}</span>${n ? `<i class="cnt">+${fmt(n)}</i>` : ''}</button>`;
}

export const miniTile = (c: number, n: number | string, wild = false): string => `<span class="mt c${c} ${wild ? 'wild' : ''}">${n}</span>`;

export function perName(per: Pick<Per, 'kind' | 'len'>): string {
  if (per.kind === 'seri') return t('per.seri', per.len);
  if (per.kind === 'kume' && per.len === 4) return t('per.kume4');
  return t(`per.${per.kind}`);
}

export const price = (tl: number, usd: number): string => (getLang() === 'tr' ? `${tl.toFixed(2).replace('.', ',')} TL` : `$${usd.toFixed(2)}`);
