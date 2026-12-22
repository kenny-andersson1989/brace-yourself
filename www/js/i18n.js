// Språk. Texten skrivs på svenska direkt i koden, med t('…') eller t`… ${x} …`.
// På engelska slås samma mening upp i lang/en.js, där ${x} skrivs {0}, {1} och så vidare.
// Saknas en översättning visas svenskan (test/i18n.test.js larmar om det).

import en from './lang/en.js';

let lang = 'sv';
export const getLang = () => lang;
export const tr = (sv, en) => lang === 'sv' ? sv : en;

// 'auto' följer telefonens språk: svenska om den är på svenska, annars engelska.
export function resolveLang(setting) {
  if (setting === 'sv' || setting === 'en') return setting;
  const nav = typeof navigator !== 'undefined' ? navigator.languages?.[0] || navigator.language || 'sv' : 'sv';
  return /^sv\b/i.test(nav) ? 'sv' : 'en';
}

export function setLang(l) {
  lang = l === 'en' ? 'en' : 'sv';
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

export function t(first, ...vals) {
  // Används som tagg: t`Skena ${n}` blir nyckeln 'Skena {0}'.
  if (Array.isArray(first) && first.raw) {
    const key = first.reduce((s, part, i) => s + part + (i < vals.length ? `{${i}}` : ''), '');
    const out = lang === 'en' ? en[key] ?? key : key;
    return out.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < vals.length ? String(vals[Number(i)]) : m));
  }
  return lang === 'en' ? en[first] ?? first : first;
}

// Ental eller flertal: plural(n, t`${n} skena`, t`${n} skenor`) räcker inte, så skriv båda formerna:
// tn(n, 'skena', 'skenor') ger "1 skena", "3 skenor" (eller "aligner", "aligners").
export const tn = (n, one, many) => `${n} ${t(n === 1 ? one : many)}`;
