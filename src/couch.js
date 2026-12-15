// The link with Couch Party Island (vonrotter.github.io/couch). Opened from the island as
// ?profile=<id>&name=<name>&return=<url>&lang=en|no (main.js launchGuest there), saves are kept per profile, the
// wizard wears the profile's colour, and a button leads back to the island. Opened any other way, nothing changes.
// Both games live on the same site, so the island's profile list (localStorage) can be read here.

const SESSION_KEY = 'couch.session';
const PROFILES_KEY = 'couch-party.profiles';
const SHARED_KEY = 'couch.profile';

/** Only send players back to the island's own site (or a local dev server). */
function safeBack(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    const ok = (u.protocol === 'https:' || u.protocol === 'http:') &&
      (u.hostname === location.hostname || u.hostname === 'vonrotter.github.io' || u.hostname === 'localhost' || u.hostname === '127.0.0.1');
    return ok ? u.href : '';
  } catch {
    return '';
  }
}

function readJSON(store, key) {
  try { return JSON.parse(store.getItem(key) ?? 'null'); } catch { return null; }
}

function readSession() {
  const q = new URLSearchParams(location.search);
  const profile = q.get('profile');
  if (profile) {
    const s = { profile, name: q.get('name') ?? '', back: safeBack(q.get('return')), lang: q.get('lang') === 'no' ? 'no' : 'en' };
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
    // tidy the address bar; the tab remembers the profile for reloads
    for (const k of ['profile', 'name', 'return', 'lang']) q.delete(k);
    const rest = q.toString();
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
    return s;
  }
  const s = readJSON(sessionStorage, SESSION_KEY);
  if (s) return s;
  // opened on its own on the same site: the island's active profile, without a way back
  const shared = readJSON(localStorage, SHARED_KEY);
  return shared?.id ? { profile: shared.id, name: shared.name || '', back: '', lang: '' } : null;
}

export const couch = readSession();

/** The island profile playing (its colour index and hat), or null. */
export function couchProfile() {
  if (!couch) return null;
  const list = readJSON(localStorage, PROFILES_KEY);
  return (Array.isArray(list) && list.find((p) => p.id === couch.profile)) || null;
}

/** A save key for the current profile ("p.<id>.<key>"), or the key itself when not opened from the island. */
export function profileKey(key) {
  return couch ? `p.${couch.profile}.${key}` : key;
}
