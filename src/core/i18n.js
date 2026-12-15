// English and Norwegian (bokmål), like Couch Party Island. t('key', { n: 3 }) fills {n}.
import { couch } from '../couch.js';

const tables = { en: {}, no: {} };
const LANG_KEY = 'soulspire.lang';

let lang = (() => {
  if (couch?.lang === 'no' || couch?.lang === 'en') return couch.lang;
  try { const v = localStorage.getItem(LANG_KEY); if (v === 'no' || v === 'en') return v; } catch { /* none */ }
  return (navigator.language || '').startsWith('n') ? 'no' : 'en';
})();

export function addStrings(t) {
  for (const l of ['en', 'no']) Object.assign(tables[l], t[l] || {});
}

export function t(key, vars) {
  let s = tables[lang][key] ?? tables.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export const getLang = () => lang;
export function setLang(l) {
  lang = l === 'no' ? 'no' : 'en';
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* none */ }
  document.documentElement.lang = lang === 'no' ? 'nb' : 'en';
}
