// The world's layout: where everything is. One connected map round a hub (the landing in the Hollow Vale, with the
// Soulspire on its crag in the middle) and three regions you can take in any order:
//   north: the chapel ruins and Morrow's ring (a horseshoe: up the valley, east along the chapel, the lane back down),
//   west:  the Drowned Library and Quill (over the causeway, through the flooded quarter; a fallen tree back),
//   east:  the Amber Terraces (terraces climbing to a stone circle on the summit; a ladder back down).
// x is east, z is south (north is -z, where the low sun is). Heights are metres above the hub floor.
// The walkable space is the union of the WALK shapes; outside it the ground rises into cliffs (or drops into PITS:
// water, a gorge), so every edge is something you see. Decks (bridges) are walkable over a pit. Shortcuts add
// walkable shapes (or open a gate line) once opened from their far side.

const deg = Math.PI / 180;

/** The hub: an irregular bowl round the spire's crag (radius r(θ); the crag is a hole of radius crag). */
export const HUB = { x: 0, z: 0, r: 43, crag: 14 };
export const hubR = (a) => HUB.r + 3 * Math.sin(3 * a + 0.5) + 1.5 * Math.sin(7 * a);

/** The Soulspire on its crag in the middle of the hub; a stair on the south side up to its sealed door. */
export const SPIRE = { x: 0, z: 0, scale: 1.2, base: 2.6, door: { x: 0, z: 10.85 }, seals: ['morrow', 'quill', 'third'] };

/** The ruins' set piece (chapel, gatehouse, ring) is built in the old valley's frame: old (x, z) -> world. The road
 * that ran north (-z) there now runs east (+x) along the chapel. */
export const RUINS_O = { x: -70, z: -100 };
export const ruinsXZ = (lx, lz) => [RUINS_O.x - lz, RUINS_O.z + lx];
export const RUINS_YAW = -Math.PI / 2; // add to an old rotation.y

/** The library is built in its old frame, moved west: old (x, z) -> world. */
export const LIB_O = { x: -104, z: 118 };
export const libXZ = (lx, lz) => [lx + LIB_O.x, lz + LIB_O.z];

/** Regions: name (a banner when you come in), the fog's tint, and the ground's palette. */
export const REGIONS = {
  hub: { name: 'region.hub', fog: 0x7d6a6e },
  ruins: { name: 'region.ruins', fog: 0x786a72 },
  library: { name: 'region.library', fog: 0x5f6f7a },
  terraces: { name: 'region.terraces', fog: 0x8a6c5a },
};

// ---- the walkable space ----
// disc: { x, z, r, h }; path: { pts: [[x, z, h], ...], w } (half width; w may be a list per point).
// flat: no bumps (arenas, floors of stone); cap: how high the cliffs round it rise (lower: a rim you see over).
// ground: the floor's look ('grass', 'road', 'stone', 'flag', 'meadow', 'wood').
export const WALK = [
  // the hub (its own shape: the bowl minus the crag)
  { id: 'hub', region: 'hub', kind: 'hub', h: 0, ground: 'grass' },
  // the stair up the crag to the sealed door, and the landing in front of it
  { id: 'spire-stair', region: 'hub', kind: 'path', pts: [[0, 26, 0], [0, 20, 0.7], [0, 14.6, 2.6]], w: 2.0, ground: 'stone', flat: true, stairs: true },
  { id: 'spire-door', region: 'hub', kind: 'disc', x: 0, z: 13, r: 2.2, h: 2.6, ground: 'stone', flat: true },

  // ---- the ruins (north) ----
  { id: 'r-valley', region: 'ruins', kind: 'path', pts: [[-17, -28, 0], [-23, -44, 0.3], [-28, -56, 0.5], [-30, -68, 0.9], [-29, -82, 1.4], [-23, -95, 1.8], [-12, -100, 2.0]],
    w: [7, 8, 6.5, 8, 8.5, 8, 8], ground: 'grass' },
  { id: 'r-nave', region: 'ruins', kind: 'path', pts: [[-14, -100, 2.0], [26, -100, 2.5]], w: 8, ground: 'road' },
  { id: 'r-gate', region: 'ruins', kind: 'path', pts: [[24, -100, 2.5], [31, -100, 2.5]], w: 4.5, ground: 'flag', flat: true },
  { id: 'r-ring', region: 'ruins', kind: 'disc', x: 42, z: -100, r: 13, h: 2.5, ground: 'flag', flat: true, cap: 7 },
  { id: 'r-back', region: 'ruins', kind: 'path', pts: [[54, -100, 2.5], [67, -100, 2.6]], w: 1.7, ground: 'flag', flat: true },
  { id: 'r-altar', region: 'ruins', kind: 'disc', x: 71, z: -100, r: 4.6, h: 2.6, ground: 'stone', flat: true, cap: 4 },
  // the lane back down to the hub (its gate opens from this side)
  { id: 'r-lane', region: 'ruins', kind: 'path', pts: [[17, -93, 2.4], [19, -82, 2.1], [22, -66, 1.2], [22, -54, 0.5], [21, -46, 0.2], [20, -36, 0], [19, -32, 0]], w: [2.6, 2.4, 2.2, 2.3, 2.4, 2.6, 2.6], ground: 'road' },
  // the hidden cleft behind the aqueduct's west pier, and the grotto at its end
  { id: 'r-cleft', region: 'ruins', kind: 'path', pts: [[-35, -86, 1.4], [-41, -89, 1.5], [-47, -88, 1.6]], w: 0.95, ground: 'stone' },
  { id: 'r-grotto', region: 'ruins', kind: 'disc', x: -50, z: -87.5, r: 2.8, h: 1.6, ground: 'stone' },

  // ---- the Drowned Library (west) ----
  { id: 'l-road', region: 'library', kind: 'path', pts: [[-36, 2, 0], [-47, 3, 0.4], [-56, 4, 2.6]], w: 3, ground: 'stone', stairs: true },
  { id: 'l-steps', region: 'library', kind: 'path', pts: [[-75, 4, 2.6], [-84, 3, 0.1], [-88, 3, 0.08]], w: 3, ground: 'stone', flat: true, stairs: true },
  { id: 'l-quarter', region: 'library', kind: 'disc', x: -97, z: 4, r: 11, h: 0.08, ground: 'stone', flat: true, quarter: true },
  { id: 'l-hall', region: 'library', kind: 'lib', ground: 'stone' },
  // the side door off the north landing, and the way back east to the channel (the tree)
  { id: 'l-side', region: 'library', kind: 'path', pts: [[-96, -37, 0.08], [-91, -37, 0.1], [-84, -38, 0.3], [-74, -36, 0.7], [-63, -32.5, 1.0]], w: [1.3, 1.6, 2.4, 2.4, 2.4], ground: 'stone' },
  { id: 'l-bank', region: 'library', kind: 'path', pts: [[-51, -27.5, 0.8], [-44, -22, 0.4], [-36, -15, 0]], w: 2.4, ground: 'grass' },
  // the hidden reading room behind the broken shelf (off the dry cross aisle)
  { id: 'l-secret', region: 'library', kind: 'path', pts: [[-113.2, -27.4, 0.08], [-119, -27.4, 0.08]], w: 0.9, ground: 'stone', flat: true },
  { id: 'l-room', region: 'library', kind: 'disc', x: -121.2, z: -27.4, r: 2.4, h: 0.08, ground: 'stone', flat: true },

  // ---- the Amber Terraces (east) ----
  { id: 't-road', region: 'terraces', kind: 'path', pts: [[36, 2, 0], [50, 3, 0.6], [63, 1, 2.0]], w: 3.4, ground: 'meadow' },
  { id: 't-orchard', region: 'terraces', kind: 'disc', x: 72, z: -2, r: 10, h: 2, ground: 'meadow' },
  { id: 't-stair', region: 'terraces', kind: 'path', pts: [[77, -9, 2], [88, -20, 6], [89.8, -21.8, 6]], w: 2.6, ground: 'stone', stairs: true },
  { id: 't-middle', region: 'terraces', kind: 'disc', x: 96, z: -26, r: 9, h: 6, ground: 'meadow' },
  { id: 't-falls', region: 'terraces', kind: 'disc', x: 131, z: -26, r: 10, h: 6, ground: 'meadow' },
  { id: 't-switch', region: 'terraces', kind: 'path', pts: [[130, -17, 6], [126, -6, 7.4], [118, 4, 9], [109, 10, 10]], w: 1.8, ground: 'road' },
  { id: 't-upper', region: 'terraces', kind: 'disc', x: 102, z: 14, r: 10, h: 10, ground: 'meadow' },
  { id: 't-climb', region: 'terraces', kind: 'path', pts: [[109, 20, 10], [121, 26, 12], [131, 30, 14]], w: 2.3, ground: 'road', stairs: true },
  { id: 't-summit', region: 'terraces', kind: 'disc', x: 143, z: 32, r: 13, h: 14, ground: 'flag', flat: true, cap: 4 },
  { id: 't-altarway', region: 'terraces', kind: 'path', pts: [[155, 34, 14], [164, 36, 14]], w: 2.0, ground: 'stone', flat: true, cap: 4 },
  { id: 't-altar', region: 'terraces', kind: 'disc', x: 168, z: 37, r: 4.5, h: 14, ground: 'stone', flat: true, cap: 4 },
  // the ledge behind the waterfall, and the grotto at its end
  { id: 't-ledge', region: 'terraces', kind: 'path', pts: [[124.6, -31.4, 6.0], [123.5, -33, 6.1], [125, -43, 6.5], [131, -48.5, 6.8], [139, -48, 6.8], [141.2, -47.5, 6.8]], w: 0.95, ground: 'stone' },
  { id: 't-grotto', region: 'terraces', kind: 'disc', x: 143, z: -47, r: 2.7, h: 6.8, ground: 'stone' },
  // the lane at the foot of the upper terrace's cliff, back to the hub (the ladder comes down to it)
  { id: 't-lane', region: 'terraces', kind: 'path', pts: [[87.4, 17, 4], [74, 18.5, 3], [60, 18, 1.5], [46, 14, 0.2], [37, 12, 0]], w: 2.3, ground: 'meadow' },
];

/** Bridges (decks): walkable over what lies below (the ground under them is cut away). */
export const DECKS = [
  { id: 'l-causeway', region: 'library', pts: [[-56, 4, 2.6], [-75, 4, 2.6]], w: 2.1 },
  { id: 't-bridge', region: 'terraces', pts: [[103, -27, 6], [121, -27, 6]], w: 1.5 },
];

/** Where the ground falls away instead of rising: water (level) or a gorge. bottom: the lowest ground. */
export const PITS = [
  { id: 'l-hollow', kind: 'disc', x: -65.5, z: 4, r: 8.5, bottom: -2.2, water: -1.2 },
  { id: 'l-channel', kind: 'path', pts: [[-57, -50], [-57.5, -30], [-58, -12]], w: 3.6, bottom: -2.6, water: -1.4 },
  { id: 't-gorge', kind: 'path', pts: [[112, -52], [112, -27], [112, -9]], w: 4.6, bottom: -9, water: -7.5 },
  { id: 't-pool', kind: 'disc', x: 131, z: -41, r: 4.0, bottom: 3.6, water: 5.2 },
];

/** A stream across the ruins' valley (shallow: you walk through it; stepping stones). */
export const STREAM = { x0: -44, x1: -14, z: -56, w: 2.6 };
/** Wading pools in the flooded quarter (the library's water level; slow going). */
export const POOLS = [{ x: -91.5, z: 8.5, r: 3.4 }, { x: -101, z: 10.5, r: 3.0 }, { x: -94.5, z: -1.5, r: 2.4 }];

/** The shrines (bonfires), each in a sheltered nook: open towards (ox, oz), its back wall behind the fire and a side
 * wall on its left (side -1) or right (1). ahead: where you face when you come back. */
export const SHRINES = [
  { id: 'landing', region: 'hub', x: 6.4, z: 37.3, ox: -0.3, oz: -0.95, side: 1, style: 'rocks', ahead: [0, 14] },
  { id: 'ruins', region: 'ruins', ...(() => { const [x, z] = ruinsXZ(-8.0, -94.4); return { x, z }; })(), ox: -0.8, oz: 0.6, side: -1, style: 'ruin', ahead: ruinsXZ(0, -98.5) },
  { id: 'library', region: 'library', ...(() => { const [x, z] = libXZ(7.3, -133.1); return { x, z }; })(), ox: -0.9, oz: -0.44, side: 1, style: 'ruin', ahead: libXZ(0, -146) },
  { id: 'terraces', region: 'terraces', x: 95.6, z: 21.4, ox: 0.55, oz: -0.83, side: -1, style: 'rocks', ahead: [104, 8] },
];

/** The rivals' arenas. Morrow's ring (its gate faces west; the back gate east opens when Morrow yields, onto the
 * terrace with his altar); Quill's reading hall (its fog wall on the south door); the third rival's stone circle
 * on the summit (phase 2: its fog wall is only a site for now). wait: where the rival stands before the duel. */
export const ARENA = { x: 42, z: -100, r: 13, yaw: RUINS_YAW, gate: ruinsXZ(0, -98.5), back: ruinsXZ(0, -125.9), wait: { x: 48, z: -100, face: -Math.PI / 2 } };
export const READ = { x: LIB_O.x, z: -170 + LIB_O.z, r: 9.5, gateZ: -158.6 + LIB_O.z };
export const LIB = { x: LIB_O.x, z0: -131 + LIB_O.z, z1: -157 + LIB_O.z, hw: 10, water: -0.22 };
export const SUMMIT = { x: 143, z: 32, r: 13, gate: { x: 131.2, z: 29.6, yaw: 1.2 } };
export const RIVALS = [
  { id: 'morrow', region: 'ruins', arena: 'ring', fogWall: { x: ARENA.gate[0], z: ARENA.gate[1], w: 8.6, axis: 'z' } },
  { id: 'quill', region: 'library', arena: 'read', fogWall: { x: READ.x, z: READ.gateZ, w: 4.4, axis: 'x' } },
  { id: 'third', region: 'terraces', arena: 'summit', fogWall: { ...SUMMIT.gate, w: 5 } },
];

/** Foe camps: a few foes that belong together in a spot that suits them (kind, where; home is where they stand). */
export const CAMPS = [
  // ruins: one Mossling by the stepping stones to learn on, a Thornbulb on the aqueduct's rubble with a Mossling
  // below, the chapel nave (a Thornbulb behind a low wall, a Mossling in front), and the chapel's end: two
  // Mosslings and the Stonewarden in the broken arch
  { id: 'r-stream', region: 'ruins', foes: [{ kind: 'moss', x: -27.5, z: -62 }] },
  { id: 'r-aqueduct', region: 'ruins', foes: [{ kind: 'spit', x: -35.5, z: -76.5 }, { kind: 'moss', x: -26.5, z: -84 }] },
  { id: 'r-nave', region: 'ruins', foes: [{ kind: 'spit', x: -2, z: -94.2 }, { kind: 'moss', x: -4.5, z: -99 }] },
  { id: 'r-chapel-end', region: 'ruins', foes: [{ kind: 'moss', x: 8, z: -103 }, { kind: 'moss', x: 10.5, z: -97.5 }, { kind: 'warden', x: 12.5, z: -95 }] },
  // library: a Mossling wading in the flooded quarter with a Thornbulb on a sunken house; in the hall an Inkwisp alone
  // first, then a Mossling with one, then a Mossling and a Thornbulb on the north landing
  { id: 'l-quarter', region: 'library', foes: [{ kind: 'moss', x: -92, z: 8 }, { kind: 'spit', x: -104.5, z: 10.5 }] },
  { id: 'l-aisle', region: 'library', foes: [{ kind: 'wisp', ...xz(libXZ(-6.4, -141.6)) }] },
  { id: 'l-cross', region: 'library', foes: [{ kind: 'moss', ...xz(libXZ(0.6, -146.8)) }, { kind: 'wisp', ...xz(libXZ(6.4, -147.4)) }] },
  { id: 'l-landing', region: 'library', foes: [{ kind: 'moss', ...xz(libXZ(-1.2, -155.2)) }, { kind: 'spit', ...xz(libXZ(6.8, -155.6)) }] },
  // terraces: a Mossling alone in the orchard, a Thornbulb on the middle terrace's wall with a Mossling, two Mosslings
  // by the waterfall, one on the switchback, and the Stonewarden on the climb to the summit
  { id: 't-orchard', region: 'terraces', foes: [{ kind: 'moss', x: 74, z: -5 }] },
  { id: 't-middle', region: 'terraces', foes: [{ kind: 'spit', x: 100.5, z: -32 }, { kind: 'moss', x: 93, z: -23 }] },
  { id: 't-falls', region: 'terraces', foes: [{ kind: 'moss', x: 128, z: -23 }, { kind: 'moss', x: 134.5, z: -29 }] },
  { id: 't-switch', region: 'terraces', foes: [{ kind: 'moss', x: 125.5, z: -5 }] },
  { id: 't-climb', region: 'terraces', foes: [{ kind: 'warden', x: 124, z: 27.4 }] },
];
function xz([x, z]) { return { x, z }; }

/** Shortcuts, each opened from its far side and remembered in the save.
 * gate: an iron gate across the lane (line a-b), its lever on the far side.
 * tree: a dead tree on the far bank of the channel; pushed, it falls across (a deck).
 * ladder: a ladder pulled up at the top of the cliff; kicked down, it is a way up (a deck from bottom to top).
 * use: where you open it (only reachable from the far side); hub: a point on the hub side; far: one on the far side. */
export const SHORTCUTS = [
  { id: 'ruins-gate', region: 'ruins', kind: 'gate', a: [18.6, -50.5], b: [25.4, -49.5], use: { x: 23.3, z: -53.2 }, hub: [21, -44], far: [22, -58], prompt: 'p.lever' },
  { id: 'library-tree', region: 'library', kind: 'tree', base: { x: -63.5, z: -33.8 }, deck: { pts: [[-63.2, -33.1, 1.0], [-50.5, -27.6, 0.8]], w: 0.95 }, use: { x: -65.2, z: -32.6 }, hub: [-48, -25], far: [-68, -34], prompt: 'p.tree' },
  { id: 'terraces-ladder', region: 'terraces', kind: 'ladder', deck: { pts: [[87.0, 17.0, 4.02], [92.7, 15.9, 9.95]], w: 0.8 }, use: { x: 94.1, z: 15.4 }, hub: [85, 17], far: [96, 15], prompt: 'p.ladder' },
];

/** Secrets: off the way, something worth finding. cache: souls; flask: one more glow flask for good. */
export const SECRETS = [
  { id: 'ruins-cache', region: 'ruins', kind: 'cache', souls: 6, x: -51.2, z: -88.2 },
  { id: 'library-flask', region: 'library', kind: 'flask', x: -122.2, z: -27.4 },
  { id: 'terraces-cache', region: 'terraces', kind: 'cache', souls: 8, x: 144.2, z: -47.8 },
];

/** Phase 2 sites: mana wells to claim (about two a region, one in the hub), and an altar for each rival. */
export const WELLS = [
  { id: 'hub-well', region: 'hub', x: -25, z: 18 },
  { id: 'ruins-well-stream', region: 'ruins', x: -35, z: -67 },
  { id: 'ruins-well-bend', region: 'ruins', x: -18, z: -92.5 },
  { id: 'library-well-quarter', region: 'library', x: -91, z: -1 },
  { id: 'library-well-side', region: 'library', x: -80, z: -37.5 },
  { id: 'terraces-well-orchard', region: 'terraces', x: 67, z: 3 },
  { id: 'terraces-well-falls', region: 'terraces', x: 135, z: -20 },
];
export const ALTARS = [
  { id: 'morrow-altar', rival: 'morrow', region: 'ruins', x: 72.2, z: -100 },
  { id: 'quill-altar', rival: 'quill', region: 'library', ...xz(libXZ(0, -183.2)) },
  { id: 'third-altar', rival: 'third', region: 'terraces', x: 169, z: 37.3 },
];

/** Signs at each region's way in from the hub: a waystone with the region's light. */
export const SIGNS = [
  { region: 'ruins', x: -11.8, z: -30.5, rot: 0.6, color: 0x9fd8ff },
  { region: 'library', x: -35.5, z: 6.6, rot: -1.2, color: 0x7fe0d0 },
  { region: 'terraces', x: 35.5, z: -2.6, rot: 1.5, color: 0xffb050 },
];

/** Routes for the autopilot and the map: from the hub's shrine to each region's far end, along the paths. */
export const ROUTES = {
  ruins: [[4, 30], [-14, 26], [-30, 8], [-24, -18], [-17, -28], [-23, -44], [-28, -56], [-30, -68], [-29, -82], [-23, -95], [-12, -100], [8, -100], [22, -100], [31, -100], [42, -100]],
  ruinsBack: [[42, -100], [31, -100], [24, -100], [17, -93], [19, -82], [22, -66], [22, -54], [21, -46], [20, -36], [14, -24], [20, 6], [10, 28]],
  library: [[4, 30], [-14, 26], [-30, 8], [-36, 2], [-47, 3], [-56, 4], [-75, 4], [-84, 3], [-97, 2], [-104, -4], [-104, -12], [-104, -20], [-104, -28], [-104, -36], [-104, -42], [-104, -52]],
  libraryBack: [[-104, -52], [-104, -42], [-104, -37], [-96, -37], [-91, -37], [-84, -38], [-74, -36], [-65, -33], [-56.5, -30.2], [-51, -27.5], [-44, -22], [-36, -15], [-30, 6], [-14, 26], [4, 30]],
  terraces: [[4, 30], [20, 22], [30, 8], [36, 2], [50, 3], [63, 1], [72, -2], [77, -9], [88, -20], [96, -26], [103, -27], [121, -27], [131, -24], [130, -17], [126, -6], [118, 4], [109, 10], [102, 14], [109, 20], [121, 26], [131, 30], [143, 32]],
  terracesBack: [[102, 14], [95, 15.4], [92.7, 15.9], [88.1, 16.8], [85, 17], [74, 18.5], [60, 18], [46, 14], [37, 12], [20, 22], [4, 30]],
  spire: [[4, 30], [0, 26], [0, 20], [0, 14.6], [0, 12.6]],
};
export const DEG = deg;
