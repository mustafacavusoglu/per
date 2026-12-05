// Çeviri: t('anahtar', değerler...). Eksik anahtar Türkçeye, o da yoksa anahtarın kendisine düşer.
import { en } from './en.ts';
import { tr } from './tr.ts';

export type Lang = 'tr' | 'en';
const DICT: Record<Lang, Record<string, string>> = { tr, en };
let lang: Lang = 'tr';

export const setLang = (l: Lang): void => {
  lang = l;
  document.documentElement.lang = l;
};
export const getLang = (): Lang => lang;
/** Cihaz dili Türkçe değilse İngilizce. */
export const deviceLang = (): Lang => (navigator.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en');

export const t = (key: string, ...a: (string | number)[]): string =>
  (DICT[lang][key] ?? tr[key] ?? key).replace(/\{(\d)\}/g, (_, i: string) => String(a[+i] ?? ''));

/** Sayıyı dile göre yazar (1.234 / 1,234); kesirli çarpanlarda en çok bir basamak. */
export const fmt = (n: number): string => n.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US', { maximumFractionDigits: 1 });
