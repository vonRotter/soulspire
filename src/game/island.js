import { couch, profileKey } from '../couch.js';

// What the island hears of (Couch Party Island reads this key and never writes it; this game writes it and never
// reads anything else there): under profileKey('island.from.soulspire') the JSON { v: 1, done: { <event>: <ms> } },
// with the time each thing first happened. Only when the game is opened with a Couch profile. An event is written
// once and never taken away, not even by a new journey. The events:
//   morrow, quill, tansy: that rival banished at the altar (Tansy is 'third' in this code)
//   spire: the last fight, at the top of the Soulspire, won
//   lvl10: level 10 reached
export const ISLAND_KEY = 'island.from.soulspire';
export const ISLAND_EVENTS = ['morrow', 'quill', 'tansy', 'spire', 'lvl10'];
const OF_RIVAL = { morrow: 'morrow', quill: 'quill', third: 'tansy' };

/** The events a save shows were already reached. */
export function islandReached(s, level = 0) {
  const out = Object.keys(OF_RIVAL).filter((id) => s.altars?.[id] === 'banished' || s.seals?.[id]).map((id) => OF_RIVAL[id]);
  if (s.spire?.won) out.push('spire');
  if (level >= 10) out.push('lvl10');
  return out;
}

export const IslandMixin = {
  /** Tell the island (once each): events that happened now, or that the save shows happened before. */
  islandTell(...ids) {
    if (!couch) return;
    const key = profileKey(ISLAND_KEY);
    try {
      let v = null;
      try { v = JSON.parse(localStorage.getItem(key)); } catch { /* not readable: start again */ }
      const done = v && typeof v.done === 'object' && v.done && !Array.isArray(v.done) ? v.done : {};
      const add = ids.filter((id) => ISLAND_EVENTS.includes(id) && !done[id]);
      if (!add.length) return;
      for (const id of add) done[id] = Date.now();
      localStorage.setItem(key, JSON.stringify({ v: 1, done }));
    } catch { /* storage unavailable */ }
  },
  islandCatchUp() { this.islandTell(...islandReached(this.save, this.stats?.level || 0)); },
  islandRival(id) { this.islandTell(OF_RIVAL[id]); },
};
