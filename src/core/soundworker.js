import { INSTRUMENTS } from './instruments.js';

// Works out the instruments' samples away from the game's own thread, the ones heard first first.
const FIRST = ['bell', 'marimba', 'harp', 'fire', 'harpLow', 'hum', 'flute', 'choir', 'glass', 'box', 'drum', 'tak', 'shake', 'bass', 'reed', 'strings', 'gong'];
for (const id of [...new Set([...FIRST, ...Object.keys(INSTRUMENTS)])]) { const data = INSTRUMENTS[id].make(); postMessage({ id, data }, [data.buffer]); }
postMessage({});
