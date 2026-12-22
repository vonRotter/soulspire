// The inside of the Soulspire, as a map (no drawing here: tower.js builds it, spire.js plays it). The world is one
// height per (x, z), and a tower's floors lie over each other, so each floor stands on its own spot far east of the
// vale, at its true height over the ground, with the same middle as the tower has in the vale. You leave a hall by
// its door, climb a stair that winds round the outside of the tower with the vale below you, and go in again through
// a curtain of light, which is where the next floor's spot takes over (the height, the direction and the view stay
// the same: you walk straight on).
//
// Angles as everywhere in the game: x = sin(a), z = cos(a) (0: south, 90 deg: east, 180: north, 270: west).

const D = Math.PI / 180;
export const HALL = 10.5, WALL = 11.9, STAIR = { r: 13.9, w: 1.7, sweep: 230 * D, steps: 92, post: 15.92 }, DOORW = 1.5;
const POSTS = (STAIR.sweep / STAIR.steps) * 12; // (a post on the stair's parapet every twelve steps: tower.js)
export const CROWN_R = 13.5;
/** The veils (curtains of light) in the doorways: how far from the middle. */
export const VEIL = { in: 11.2, out: 11.3, crown: 15.0 };
export const TOWER_X0 = 600; // everything east of this is the tower
/** in, out: the doors' directions; y: the floor; the stair climbs from out to the next floor's y. */
export const FLOORS = [
  { id: 'moss', cx: 700, cz: 0, y: 4, in: 0, out: 180 * D },
  { id: 'amber', cx: 900, cz: 0, y: 16, in: 50 * D, out: 230 * D },
  { id: 'gallery', cx: 1100, cz: 0, y: 28, in: 100 * D, out: 280 * D },
  { id: 'crown', cx: 1300, cz: 0, y: 40, in: 150 * D, out: null, crown: true },
];
FLOORS.forEach((f, i) => { f.i = i; f.top = FLOORS[i + 1]?.y ?? f.y; });

/** A point of floor f at angle a, r from its middle. */
export const at = (f, a, r) => ({ x: f.cx + Math.sin(a) * r, z: f.cz + Math.cos(a) * r });
export const inTower = (x) => x > TOWER_X0;
export function floorAt(x) { let best = FLOORS[0]; for (const f of FLOORS) if (Math.abs(x - f.cx) < Math.abs(x - best.cx)) best = f; return best; }

/** A doorway: a straight passage from r0 to r1 in direction a. */
function passage(dx, dz, a, r0, r1, w) {
  const s = Math.sin(a), c = Math.cos(a), u = dx * s + dz * c, v = Math.abs(dx * c - dz * s);
  return Math.max(v - w, r0 - u, u - r1);
}
const TAU = Math.PI * 2, PAD = 7 * D; // (level ground at the foot and the head of the stair)
/** The angle gone up the stair from its foot, 0..sweep (past its ends: outside them). */
function stairAngle(f, dx, dz) {
  let a = (Math.atan2(dx, dz) - f.out) % TAU; if (a < 0) a += TAU;
  return a > STAIR.sweep + (TAU - STAIR.sweep) / 2 ? a - TAU : a;
}
export function stairY(f, a) { return f.y + (f.top - f.y) * Math.min(1, Math.max(0, (a - PAD) / (STAIR.sweep - 2 * PAD))); }

const res = { d: 60, h: 0, part: 'hall' };
/** How far outside the walkable floor (0 or less: inside), its height there, and which part it is. */
export function towerAt(x, z, out = res) {
  const f = floorAt(x), dx = x - f.cx, dz = z - f.cz, r = Math.hypot(dx, dz);
  out.f = f; out.h = f.y; out.part = 'hall'; out.r = r;
  if (f.crown) {
    out.d = Math.min(r - CROWN_R, passage(dx, dz, f.in, 12, 15.6, DOORW));
    return out;
  }
  out.d = Math.min(r - HALL, passage(dx, dz, f.in, 9, 11.9, DOORW), passage(dx, dz, f.out, 9, 13.9, DOORW));
  // the stair: an arc round the tower, and the doorway in at its head
  const a = stairAngle(f, dx, dz), over = a < 0 ? -a : Math.max(0, a - STAIR.sweep);
  const arc = over === 0 ? Math.abs(r - STAIR.r) - STAIR.w : Math.hypot(2 * STAIR.r * Math.sin(over / 2), r - STAIR.r) - STAIR.w;
  const door = passage(dx, dz, f.out + STAIR.sweep, 10.9, STAIR.r, DOORW), d = Math.min(arc, door);
  if (d < out.d) { out.d = d; out.h = door < arc ? f.top : stairY(f, a); out.part = door < arc ? 'door' : 'stair'; }
  return out;
}

/** Is the wizard in a hall (or its doorways), not on the stair outside? (the camera keeps to the same side of the wall) */
export function indoors(x, z) { const q = towerAt(x, z); return q.f.crown || q.part === 'hall'; }
/** Walls for the camera: from inside, the hall's wall; from the stair, the tower's (over the parapet it may stand). */
export function towerCamBlocked(x, z, inside) {
  const f = floorAt(x), dx = x - f.cx, dz = z - f.cz, r = Math.hypot(dx, dz);
  // (at the top the view may stand out over the edge, but not in or behind one of the six ribs)
  if (f.crown) { const s = Math.PI / 3, a = ((Math.atan2(dx, dz) - 0.52) % s + s) % s; return r > CROWN_R - 0.1 && Math.min(a, s - a) < 0.12; }
  if (inside) return r > 10.6 && passage(dx, dz, f.in, 9, 11.5, DOORW - 0.2) > 0 && passage(dx, dz, f.out, 9, 16, DOORW - 0.2) > 0;
  // (a little off the tower's wall, or one of its lit windows fills the picture; and not in a post or its lamp)
  const post = Math.round(stairAngle(f, dx, dz) / POSTS - 0.5 / 12) * POSTS + POSTS * (0.5 / 12) + f.out;
  if (Math.hypot(dx - Math.sin(post) * STAIR.post, dz - Math.cos(post) * STAIR.post) < 1.1) return true;
  return r < 12.8 && passage(dx, dz, f.out + STAIR.sweep, 11.6, STAIR.r, DOORW - 0.2) > 0 && passage(dx, dz, f.out, 9, STAIR.r, DOORW - 0.2) > 0;
}
/** The way along the stair at (x, z), up it, as a direction; null when not on the stair. */
export function stairWay(x, z) {
  const q = towerAt(x, z); if (q.part !== 'stair') return null;
  const a = Math.atan2(x - q.f.cx, z - q.f.cz); return { x: Math.cos(a), z: -Math.sin(a) };
}

/** Walked through a veil: where to (the same place on the floor above or below), or null. */
export function throughVeil(x, z) {
  const f = floorAt(x), dx = x - f.cx, dz = z - f.cz;
  const along = (a) => [dx * Math.sin(a) + dz * Math.cos(a), dx * Math.cos(a) - dz * Math.sin(a)];
  const part = towerAt(x, z).part;
  const put = (g, a, u, v) => ({ f: g, x: g.cx + Math.sin(a) * u + Math.cos(a) * v, z: g.cz + Math.cos(a) * u - Math.sin(a) * v });
  // out by the way in: down to the head of the stair below (from the lowest floor: to the vale)
  if (part === 'hall') { const [u, v] = along(f.in); if (Math.abs(v) < DOORW + 0.3 && u > (f.crown ? VEIL.crown : VEIL.in)) return f.i ? put(FLOORS[f.i - 1], f.in, VEIL.out + 0.7, v) : { f: null }; }
  // in at the head of the stair: up to the next floor
  if (part === 'door') { const a = f.out + STAIR.sweep, [u, v] = along(a); if (Math.abs(v) < DOORW + 0.3 && u < VEIL.out) { const g = FLOORS[f.i + 1]; return put(g, a, (g.crown ? VEIL.crown : VEIL.in) - 0.7, v); } }
  return null;
}

// ---- what stands where ----
const F = Object.fromEntries(FLOORS.map((f) => [f.id, f]));
export const FLOOR = F;
/** The shrine by the gallery's closed side, open to the middle. */
const SA = 320 * D, sp = at(F.gallery, SA, 7.1), ex = at(F.gallery, F.gallery.out, 9.5);
export const TOWER_SHRINE = { id: 'spire', region: 'spire', x: sp.x, z: sp.z, ox: -Math.sin(SA), oz: -Math.cos(SA), side: -1, style: 'ruin', ahead: [ex.x, ex.z] };
/** The amber hall's two scales: one by the way in, one across the hall by the way on. */
export const SCALES = [at(F.amber, F.amber.in - 62 * D, 7.6), at(F.amber, F.amber.out - 48 * D, 7.6)].map((p) => ({ ...p, r: 2.0 }));
/** The gallery's windows to look out of, and what lies there: the terraces, the ruins, the library. */
export const LOOKS = [
  { id: 'third', a: 72 * D, to: [170, 8, 20] }, { id: 'morrow', a: 184 * D, to: [30, 4, -200] }, { id: 'quill', a: 254 * D, to: [-290, 4, -60] },
].map((l) => ({ ...l, ...at(F.gallery, l.a, 9.0) }));
/** The three small lamps on the crown, one for each rival's seal. */
export const LAMPS = [['morrow', 90], ['quill', 210], ['third', 330]].map(([id, d]) => ({ id, a: d * D, ...at(F.crown, d * D, 9.8), r: 2.5 }));
