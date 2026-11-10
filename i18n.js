// Worker / test entry: one dictionary shared with the mini app (locales/*.json).
import './public/i18n.js';
import en from './locales/en.json' with { type: 'json' };
import uz from './locales/uz.json' with { type: 'json' };
import ru from './locales/ru.json' with { type: 'json' };

export const LOCALES = { en, uz, ru };
export const LANGS = globalThis.KSI.LANGS;
export const detectLang = code => globalThis.KSI.norm(code);

const cache = Object.create(null);
export function i18n(lang) {
  const L = detectLang(lang);
  return cache[L] || (cache[L] = globalThis.KSI.create(LOCALES, L));
}
export function t(key, params, lang) { return i18n(lang).t(key, params); }
export function telegramLang(from) {
  return detectLang(from && (from.language_code || from.languageCode || from.lang));
}
