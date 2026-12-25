// The world's layout: where everything is. One connected map round a hub (the landing in the Hollow Vale, with the
// Soulspire on its crag in the middle) and three regions you can take in any order:
//   north: the chapel ruins and Morrow's ring. Up a wide valley (a stream, an aqueduct) to a lake with a shore on
//          either side and a ridge above it (the high way), the old town, a plaza, the chapel east to the ring; the lane back down
//          (past an old walled garden) to a gate near the hub.
//   west:  the Drowned Library and Quill. Across a mere, on the causeway (the high way, by two islands) or round its
//          south shore (the low way), to the flooded quarter and the library; out of its side door, the north shore
//          back east to a channel and a fallen tree.
//   east:  the Amber Terraces. An orchard slope, two ways up to the middle terrace (a stair, a cart track), over the
//          gorge (the bridge, or down round its foot), the falls, a switchback up to the upper terrace (its
//          shrine) and the climb to a stone circle on the summit; a ladder back down to the lane home.
// Off the ways: lookouts, dead ends, quiet places and a few optional areas (a quarry, a garden, a scriptorium, a
// press house...), not all of them with something to find.
// x is east, z is south (north is -z, where the low sun is). Heights are metres above the hub floor.
// The walkable space is the union of the WALK shapes; outside it the ground rises into cliffs (or drops into PITS:
// water, a gorge), so every edge is something you see. Decks (bridges) are walkable over a pit. Shortcuts add
// walkable shapes (or open a gate line) once opened from their far side.

import { TOWER_SHRINE } from './towermap.js';

const deg = Math.PI / 180;

/** The hub: an irregular bowl round the spire's crag (radius r(θ); the crag is a hole of radius crag). */
export const HUB = { x: 0, z: 0, r: 58, crag: 14 };
export const hubR = (a) => HUB.r + 4 * Math.sin(3 * a + 0.5) + 2 * Math.sin(7 * a);

/** The Soulspire on its crag in the middle of the hub; a stair on the south side up to its sealed door. */
export const SPIRE = { x: 0, z: 0, scale: 1.2, base: 2.6, door: { x: 0, z: 10.85 }, seals: ['morrow', 'quill', 'third'] };

/** The ruins' set piece (chapel, gatehouse, ring) is built in its own frame: local (x, z) -> world. The road that
 * runs -z in the frame runs east in the world, along the chapel. */
export const RUINS_O = { x: -58, z: -234 };
export const ruinsXZ = (lx, lz) => [RUINS_O.x - lz, RUINS_O.z + lx];
export const RUINS_YAW = -Math.PI / 2; // add to a rotation.y in the frame

/** The library is built in its own frame (moved west): local (x, z) -> world. */
export const LIB_O = { x: -298, z: 118 };
export const libXZ = (lx, lz) => [lx + LIB_O.x, lz + LIB_O.z];

/** The practice ring (practice.js): the straw man in the middle, his six stones round the side away from the landing.
 * face: towards the landing, where you come from. */
export const PRACTICE = { x: 13, z: 33, r: 6.2, stones: 4.9, face: Math.atan2(-4.6, 14.7) };

/** Regions: name (a banner when you come in), the fog's tint, and the ground's palette. */
export const REGIONS = {
  hub: { name: 'region.hub', fog: 0x7d6a6e },
  ruins: { name: 'region.ruins', fog: 0x786a72 },
  library: { name: 'region.library', fog: 0x5f6f7a },
  terraces: { name: 'region.terraces', fog: 0x8a6c5a },
  spire: { name: 'region.spire', fog: 0x6e6482 }, // (inside the Soulspire: towermap.js)
};

// ---- the walkable space ----
// disc: { x, z, r, h }; path: { pts: [[x, z, h], ...], w } (half width; w may be a list per point).
// flat: no bumps (arenas, floors of stone); cap: how high the cliffs round it rise (lower: a rim you see over).
// ground: the floor's look ('grass', 'road', 'stone', 'flag', 'meadow', 'wood'); open: an open area (no worn trail
// painted down its middle); paved: a road of old paving stones.
export const WALK = [
  // the hub (its own shape: the bowl minus the crag)
  { id: 'hub', region: 'hub', kind: 'hub', h: 0, ground: 'grass' },
  // the stair up the crag to the sealed door, and the landing in front of it
  { id: 'spire-stair', region: 'hub', kind: 'path', pts: [[0, 26, 0], [0, 20, 0.7], [0, 14.6, 2.6]], w: 2.0, ground: 'stone', flat: true, stairs: true },
  { id: 'spire-door', region: 'hub', kind: 'disc', x: 0, z: 13, r: 2.2, h: 2.6, ground: 'stone', flat: true },

  // ---- the ruins (north) ----
  // the valley up from the hub: wide grassland, the stream across it, the aqueduct over it
  { id: 'r-meadow', region: 'ruins', kind: 'path', pts: [[-20, -48, 0], [-28, -64, 0.2], [-38, -82, 0.5], [-44, -102, 0.9]], w: [8, 14, 18, 18], ground: 'grass' },
  // the lake: a shore on either side (the low ways), meeting again north of it
  { id: 'r-shore-w', region: 'ruins', kind: 'path', pts: [[-44, -94, 0.9], [-66, -112, 1.0], [-68, -130, 1.1], [-62, -148, 1.4], [-44, -164, 1.8]], w: [9, 9, 8, 9, 10], ground: 'grass', open: true },
  { id: 'r-shore-e', region: 'ruins', kind: 'path', pts: [[-44, -94, 0.9], [-28, -112, 1.0], [-25, -130, 1.1], [-30, -148, 1.4], [-44, -164, 1.8]], w: [9, 8, 8, 8, 10], ground: 'grass', open: true },
  { id: 'r-rise', region: 'ruins', kind: 'path', pts: [[-44, -156, 1.8], [-38, -178, 1.9]], w: 10, ground: 'grass', open: true },
  // the old town between the lake and the plaza: its houses fallen in, a street up to the plaza
  { id: 'r-town', region: 'ruins', kind: 'disc', x: -34, z: -186, r: 17, h: 1.9, ground: 'grass' },
  { id: 'r-street', region: 'ruins', kind: 'path', pts: [[-32, -196, 1.9], [-24, -212, 2.0]], w: 7, ground: 'road', paved: true },
  // the high way: a ridge west of the lake, up from the valley and down to the plaza
  { id: 'r-ridge', region: 'ruins', kind: 'path', pts: [[-40, -62, 0.3], [-62, -74, 2.4], [-80, -92, 5.4], [-88, -114, 6.8], [-88, -136, 7.0], [-80, -156, 6.0], [-70, -178, 4.6], [-60, -200, 3.2], [-40, -220, 2.0]], w: [3, 3, 3.2, 3.5, 3.5, 3.2, 3, 3, 4], ground: 'road', cap: 3 },
  // off the ridge: the stump of a watchtower, looking out west over the land below (a view, nothing else)
  { id: 'r-lookout', region: 'ruins', kind: 'path', pts: [[-88, -122, 6.9], [-102, -126, 7.6], [-108, -124, 8.0]], w: 2.2, ground: 'stone' },
  { id: 'r-tower', region: 'ruins', kind: 'disc', x: -111, z: -123, r: 4.5, h: 8.2, ground: 'stone', cap: 2.5, fall: 9 },
  // the plaza before the chapel; off it, west, the end of the old town wall (a quiet place)
  { id: 'r-plaza', region: 'ruins', kind: 'disc', x: -22, z: -224, r: 18, h: 2.0, ground: 'stone' },
  { id: 'r-wallway', region: 'ruins', kind: 'path', pts: [[-38, -230, 2.0], [-54, -238, 2.6], [-64, -240, 3.0]], w: 2.4, ground: 'road' },
  { id: 'r-wallend', region: 'ruins', kind: 'disc', x: -68, z: -240, r: 4, h: 3.2, ground: 'stone', cap: 2.5 },
  // the chapel's nave, the gatehouse, Morrow's ring, and his altar's terrace behind it
  { id: 'r-nave', region: 'ruins', kind: 'path', pts: [[-12, -234, 2.0], [38, -234, 2.5]], w: 8, ground: 'road', paved: true },
  { id: 'r-gate', region: 'ruins', kind: 'path', pts: [[36, -234, 2.5], [43, -234, 2.5]], w: 4.5, ground: 'flag', flat: true },
  { id: 'r-ring', region: 'ruins', kind: 'disc', x: 54, z: -234, r: 13, h: 2.5, ground: 'flag', flat: true, cap: 7 },
  { id: 'r-back', region: 'ruins', kind: 'path', pts: [[66, -234, 2.5], [79, -234, 2.6]], w: 1.7, ground: 'flag', flat: true },
  { id: 'r-altar', region: 'ruins', kind: 'disc', x: 83, z: -234, r: 4.6, h: 2.6, ground: 'stone', flat: true, cap: 4 },
  // the lane back down to the hub, past an old walled garden (its gate, near the hub, opens from this side)
  { id: 'r-lane', region: 'ruins', kind: 'path', pts: [[29, -227, 2.4], [31, -212, 2.1], [34, -190, 1.8], [35, -162, 1.4], [34, -134, 1.1]], w: [2.6, 2.6, 2.8, 3, 3], ground: 'road', paved: true },
  { id: 'r-garden', region: 'ruins', kind: 'disc', x: 32, z: -128, r: 12, h: 1.0, ground: 'grass' },
  { id: 'r-lane2', region: 'ruins', kind: 'path', pts: [[31, -116, 0.8], [28, -96, 0.5], [25, -80, 0.2], [23.6, -70, 0.05], [22, -58, 0], [20, -50, 0]], w: [3, 2.8, 2.6, 2.6, 2.6, 2.6], ground: 'road', paved: true },
  // the quarry east of the lake (an optional area: a well, cut stone)
  { id: 'r-quarryway', region: 'ruins', kind: 'path', pts: [[-27, -128, 1.1], [-5, -133, 1.7]], w: 3.5, ground: 'road' },
  { id: 'r-quarry', region: 'ruins', kind: 'disc', x: 2, z: -134, r: 11, h: 1.8, ground: 'stone' },
  // the hidden cleft behind the aqueduct's east pier, and the grotto at its end
  { id: 'r-cleft', region: 'ruins', kind: 'path', pts: [[-25, -94, 0.9], [-18, -97, 1.0], [-12, -96, 1.1]], w: 0.95, ground: 'stone' },
  { id: 'r-grotto', region: 'ruins', kind: 'disc', x: -9, z: -95.5, r: 2.8, h: 1.1, ground: 'stone' },

  // ---- the Drowned Library (west) ----
  // the road from the hub to the causeway's east end (it forks: the low way round the mere's south shore)
  { id: 'l-road', region: 'library', kind: 'path', pts: [[-50, 3, 0], [-80, 4, 0.15], [-98, 5, 0.2], [-112, 6, 2.6]], w: [3.5, 4, 4, 3], ground: 'stone', stairs: true },
  { id: 'l-head-e', region: 'library', kind: 'disc', x: -114, z: 6, r: 7, h: 2.6, ground: 'stone', flat: true },
  { id: 'l-island', region: 'library', kind: 'disc', x: -160, z: 6, r: 7.5, h: 2.6, ground: 'stone', flat: true, cap: 2 },
  // the bell isle: the causeway's second island, with the stump of a bell tower
  { id: 'l-isle', region: 'library', kind: 'disc', x: -206, z: 6, r: 9, h: 2.6, ground: 'stone', flat: true, cap: 2 },
  { id: 'l-head-w', region: 'library', kind: 'disc', x: -242, z: 6, r: 7, h: 2.6, ground: 'stone', flat: true },
  { id: 'l-steps', region: 'library', kind: 'path', pts: [[-248, 6, 2.6], [-262, 8, 0.1], [-268, 9, 0.08]], w: 3.5, ground: 'stone', flat: true, stairs: true },
  // the low way: reed meadows along the south shore
  { id: 'l-south', region: 'library', kind: 'path', pts: [[-88, 6, 0.2], [-100, 24, 0.2], [-122, 38, 0.3], [-160, 44, 0.3], [-198, 40, 0.3], [-230, 40, 0.3], [-260, 26, 0.2], [-274, 18, 0.1]], w: [4, 8, 10, 11, 10, 10, 8, 6], ground: 'grass', open: true },
  { id: 'l-reedmeadow', region: 'library', kind: 'disc', x: -176, z: 52, r: 12, h: 0.35, ground: 'grass' },
  // off it: a reed pool in a hollow (a quiet place)
  { id: 'l-reedway', region: 'library', kind: 'path', pts: [[-200, 42, 0.3], [-206, 56, 0.5]], w: 2.4, ground: 'grass' },
  { id: 'l-reeds', region: 'library', kind: 'disc', x: -208, z: 62, r: 5.5, h: 0.6, ground: 'grass' },
  { id: 'l-quarter', region: 'library', kind: 'disc', x: -284, z: 10, r: 17.5, h: 0.08, ground: 'stone', flat: true, quarter: true },
  { id: 'l-hall', region: 'library', kind: 'lib', ground: 'stone' },
  // out of the side door off the north landing: the north shore, all the way back east to the channel (the tree)
  { id: 'l-north', region: 'library', kind: 'path', pts: [[-290, -37, 0.08], [-285, -37, 0.1], [-276, -36, 0.3], [-262, -32, 0.5], [-236, -30, 0.6], [-210, -29, 0.7], [-182, -29, 0.9], [-160, -30, 1.0], [-138, -26, 1.0], [-116, -28, 1.0], [-98, -36, 1.0], [-86, -40, 1.0], [-76, -38, 1.0]],
    w: [1.3, 1.6, 3, 6, 10, 12, 13, 13, 12, 10, 7, 4, 2.4], ground: 'grass', open: true },
  { id: 'l-northfield', region: 'library', kind: 'disc', x: -128, z: -40, r: 13, h: 1.1, ground: 'grass' },
  // off the north shore: the old scriptorium (an optional area: a well among its broken walls)
  { id: 'l-scriptway', region: 'library', kind: 'path', pts: [[-176, -38, 0.9], [-180, -54, 1.4]], w: 3, ground: 'stone' },
  { id: 'l-script', region: 'library', kind: 'disc', x: -182, z: -64, r: 10, h: 1.6, ground: 'stone' },
  { id: 'l-bank', region: 'library', kind: 'path', pts: [[-63.5, -33, 0.8], [-56, -28, 0.4], [-47, -21, 0]], w: 2.4, ground: 'grass' },
  // the hidden reading room behind the broken shelf (off the dry cross aisle)
  { id: 'l-secret', region: 'library', kind: 'path', pts: [[...libXZ(-9.2, -145.4), 0.08], [...libXZ(-15, -145.4), 0.08]], w: 0.9, ground: 'stone', flat: true },
  { id: 'l-room', region: 'library', kind: 'disc', ...xz(libXZ(-17.2, -145.4)), r: 2.4, h: 0.08, ground: 'stone', flat: true },

  // ---- the Amber Terraces (east) ----
  { id: 't-road', region: 'terraces', kind: 'path', pts: [[52, 3, 0], [70, 4, 0.6], [88, 2, 1.8]], w: [4, 5, 5], ground: 'meadow' },
  // the lowland below the terraces (the hub's side: the lane runs along it under the upper terrace's cliff)
  { id: 't-low', region: 'terraces', kind: 'disc', x: 84, z: 16, r: 16, h: 0.8, ground: 'meadow' },
  { id: 't-orchard', region: 'terraces', kind: 'disc', x: 106, z: -4, r: 22, h: 2, ground: 'meadow' },
  // off the orchard: the old press house (an optional area: a well)
  { id: 't-pressway', region: 'terraces', kind: 'path', pts: [[122, 4, 2], [128, 8, 2.4]], w: 3, ground: 'meadow' },
  { id: 't-press', region: 'terraces', kind: 'disc', x: 133, z: 11, r: 8, h: 2.5, ground: 'meadow' },
  // two ways up to the middle terrace: the stone stair, and the cart track round the east
  { id: 't-stair', region: 'terraces', kind: 'path', pts: [[114, -20, 2], [124, -34, 6], [126, -37, 6]], w: 2.8, ground: 'stone', stairs: true },
  { id: 't-cart', region: 'terraces', kind: 'path', pts: [[118, -14, 2], [138, -20, 3.5], [150, -34, 5.6], [146, -42, 6]], w: [4, 4, 4, 4], ground: 'meadow' },
  { id: 't-middle', region: 'terraces', kind: 'disc', x: 136, z: -48, r: 18, h: 6, ground: 'meadow' },
  // off the middle terrace: the beekeeper's hut (a dead end)
  { id: 't-beeway', region: 'terraces', kind: 'path', pts: [[130, -60, 6], [122, -76, 6.4]], w: 2, ground: 'meadow' },
  { id: 't-bees', region: 'terraces', kind: 'disc', x: 120, z: -80, r: 4.5, h: 6.4, ground: 'meadow', cap: 3 },
  // over the gorge: the bridgehead (the bridge is a deck), or down round the gorge's foot (the low way)
  { id: 't-head', region: 'terraces', kind: 'path', pts: [[148, -50, 6], [163, -50, 6]], w: 2.5, ground: 'meadow' },
  { id: 't-foot', region: 'terraces', kind: 'path', pts: [[146, -60, 6], [154, -78, 3.6], [170, -94, 2.6], [194, -98, 3.0], [222, -86, 4.4], [222, -64, 5.6], [206, -57, 6]], w: [3.5, 3.5, 4, 4, 3.5, 3.5, 3.5], ground: 'meadow' },
  { id: 't-falls', region: 'terraces', kind: 'disc', x: 196, z: -48, r: 16, h: 6, ground: 'meadow' },
  // the switchback up from the falls, by a shelf (its lookout east over the land below), to the upper terrace
  { id: 't-switch', region: 'terraces', kind: 'path', pts: [[200, -37, 6], [208, -22, 6.8], [206, -2, 7.7]], w: 3.2, ground: 'road' },
  { id: 't-shelf', region: 'terraces', kind: 'disc', x: 204, z: 2, r: 10, h: 7.8, ground: 'meadow' },
  { id: 't-lookway', region: 'terraces', kind: 'path', pts: [[211, 4, 7.8], [226, 8, 8.2]], w: 2, ground: 'road' },
  { id: 't-lookout', region: 'terraces', kind: 'disc', x: 231, z: 9, r: 4.5, h: 8.4, ground: 'stone', cap: 2, fall: 10 },
  { id: 't-switch2', region: 'terraces', kind: 'path', pts: [[200, 6, 8.2], [186, 20, 9.2], [172, 30, 10], [160, 34, 10]], w: 3.2, ground: 'road' },
  { id: 't-upper', region: 'terraces', kind: 'disc', x: 147.5, z: 37, r: 15, h: 10, ground: 'meadow' },
  // off the upper terrace, north: an old bench under a tree (a quiet place)
  { id: 't-benchway', region: 'terraces', kind: 'path', pts: [[150, 49, 10], [149, 64, 10.8]], w: 2, ground: 'meadow' },
  { id: 't-bench', region: 'terraces', kind: 'disc', x: 148, z: 70, r: 5, h: 11, ground: 'meadow', cap: 3 },
  { id: 't-climb', region: 'terraces', kind: 'path', pts: [[158, 46, 10], [172, 56, 12], [191.5, 59.6, 14]], w: 2.8, ground: 'road', stairs: true },
  { id: 't-summit', region: 'terraces', kind: 'disc', x: 203, z: 62, r: 13, h: 14, ground: 'flag', flat: true, cap: 4 },
  { id: 't-altarway', region: 'terraces', kind: 'path', pts: [[215, 64, 14], [224, 66, 14]], w: 2.0, ground: 'stone', flat: true, cap: 4 },
  { id: 't-altar', region: 'terraces', kind: 'disc', x: 228, z: 67, r: 4.5, h: 14, ground: 'stone', flat: true, cap: 4 },
  // the ledge behind the waterfall, and the grotto at its end
  { id: 't-ledge', region: 'terraces', kind: 'path', pts: [[189.6, -60.4, 6.0], [188.5, -62, 6.1], [190, -72, 6.5], [196, -77.5, 6.8], [204, -77, 6.8], [206.2, -76.5, 6.8]], w: 0.95, ground: 'stone' },
  { id: 't-grotto', region: 'terraces', kind: 'disc', x: 208, z: -76, r: 2.7, h: 6.8, ground: 'stone' },
  // the lane at the foot of the upper terrace's cliff, back to the hub (the ladder comes down to it)
  { id: 't-lane', region: 'terraces', kind: 'path', pts: [[128, 38, 4], [112, 41, 3], [92, 35, 1.6], [74, 27, 0.5], [54, 19, 0]], w: 2.8, ground: 'meadow' },
];

/** Bridges (decks): walkable over what lies below (the ground under them is cut away). */
export const DECKS = [
  { id: 'l-causeway-e', region: 'library', pts: [[-120, 6, 2.6], [-153, 6, 2.6]], w: 2.1 },
  { id: 'l-causeway-w', region: 'library', pts: [[-167, 6, 2.6], [-198, 6, 2.6]], w: 2.1 },
  { id: 'l-causeway-w2', region: 'library', pts: [[-214, 6, 2.6], [-236, 6, 2.6]], w: 2.1 },
  { id: 'l-jetty', region: 'library', pts: [[-150, 34, 0.45], [-150, 21, 0.45]], w: 1.1 },
  { id: 't-bridge', region: 'terraces', pts: [[163, -50, 6], [184, -50, 6]], w: 1.5 },
];

/** Where the ground falls away instead of rising: water (level) or a gorge. bottom: the lowest ground. */
export const PITS = [
  { id: 'r-lake', kind: 'disc', x: -46, z: -128, r: 15, bottom: -1.6, water: -0.5 },
  // a brook at the ridge's foot: the ridge drops to it on the lake's side, so the high way looks out over the lake
  { id: 'r-brook', kind: 'path', pts: [[-74, -98], [-81, -116], [-80, -138], [-71, -156]], w: 2.4, bottom: -0.9, water: -0.3 },
  { id: 'l-mere-e', kind: 'disc', x: -138, z: 8, r: 20, bottom: -2.2, water: -1.2 },
  { id: 'l-mere', kind: 'disc', x: -160, z: 8, r: 24, bottom: -2.2, water: -1.2 },
  { id: 'l-mere-w', kind: 'disc', x: -184, z: 8, r: 21, bottom: -2.2, water: -1.2 },
  { id: 'l-mere-ww', kind: 'disc', x: -214, z: 8, r: 21, bottom: -2.2, water: -1.2 },
  { id: 'l-channel', kind: 'path', pts: [[-69, -58], [-69.5, -38], [-70, -18]], w: 3.6, bottom: -2.6, water: -1.4 },
  { id: 't-gorge', kind: 'path', pts: [[172, -74], [172, -48], [170, -12]], w: 6, bottom: -9, water: -7.5 },
  { id: 't-pool', kind: 'disc', x: 196, z: -70, r: 4.0, bottom: 3.6, water: 5.2 },
];

/** A stream across the ruins' valley (shallow: you walk through it; stepping stones). */
export const STREAM = { x0: -56, x1: -10, z: -76, w: 2.6 };
/** Wading pools in the flooded quarter (the library's water level; slow going). */
export const POOLS = [{ x: -276, z: 15, r: 3.4 }, { x: -288, z: 18, r: 3.0 }, { x: -281, z: 3, r: 2.4 }, { x: -272, z: 5, r: 2.8 }];

/** The shrines (bonfires), each in a sheltered nook: open towards (ox, oz), its back wall behind the fire and a side
 * wall on its left (side -1) or right (1). ahead: where you face when you come back. */
export const SHRINES = [
  { id: 'landing', region: 'hub', x: 8, z: 50.4, ox: -0.3, oz: -0.95, side: 1, style: 'rocks', ahead: [0, 14] },
  { id: 'ruins', region: 'ruins', ...xz(ruinsXZ(-8.0, -94.4)), ox: -0.8, oz: 0.6, side: -1, style: 'ruin', ahead: ruinsXZ(0, -98.5) },
  { id: 'library', region: 'library', ...xz(libXZ(7.3, -133.1)), ox: -0.9, oz: -0.44, side: 1, style: 'ruin', ahead: libXZ(0, -146) },
  { id: 'terraces', region: 'terraces', x: 140, z: 46.5, ox: 0.55, oz: -0.83, side: -1, style: 'rocks', ahead: [150, 30] },
  TOWER_SHRINE, // (inside the Soulspire, under its crown)
];

/** The rivals' arenas. Morrow's ring (its gate faces west; the back gate east opens when Morrow yields, onto the
 * terrace with his altar); Quill's reading hall (its fog wall on the south door); the third rival's stone circle
 * on the summit (phase 2: its fog wall is only a site for now). wait: where the rival stands before the duel. */
export const ARENA = { x: 54, z: -234, r: 13, yaw: RUINS_YAW, gate: ruinsXZ(0, -98.5), back: ruinsXZ(0, -125.9), wait: { x: 60, z: -234, face: -Math.PI / 2 } };
export const READ = { x: LIB_O.x, z: -170 + LIB_O.z, r: 9.5, gateZ: -158.6 + LIB_O.z };
export const LIB = { x: LIB_O.x, z0: -131 + LIB_O.z, z1: -157 + LIB_O.z, hw: 10, water: -0.22 };
export const SUMMIT = { x: 203, z: 62, r: 13, gate: { x: 191.3, z: 59.4, yaw: 1.35 } };
export const RIVALS = [
  { id: 'morrow', region: 'ruins', arena: 'ring', fogWall: { x: ARENA.gate[0], z: ARENA.gate[1], w: 8.6, axis: 'z' } },
  { id: 'quill', region: 'library', arena: 'read', fogWall: { x: READ.x, z: READ.gateZ, w: 4.4, axis: 'x' } },
  { id: 'third', region: 'terraces', arena: 'summit', fogWall: { ...SUMMIT.gate, w: 5 } },
];

/** Foe camps: a few foes that belong together in a spot that suits them (kind, where; home is where they stand).
 * Sparse over the open ground: whole stretches (the far shores, the lookouts, the quiet places) have none. */
export const CAMPS = [
  // (face: optional, which way a foe stands guard, else at random; the first lone Mossling in each region stands turned
  // away from the way in, so you can learn the backstab on it; a Gobbletome turns its ribbon to the way you come)
  // ruins: a Mossling by the stepping stones to learn on; a Thornbulb on the aqueduct's rubble with a Mossling below;
  // one on the west shore; a Thornbulb on the ridge; one in the old town with a Tollkin; the chapel nave (a Thornbulb behind a low
  // wall, a Mossling in front), and the chapel's end: a Mossling, a Tollkin and the Stonewarden in the broken arch
  { id: 'r-stream', region: 'ruins', foes: [{ kind: 'moss', x: -30, z: -81, face: Math.PI }] },
  { id: 'r-aqueduct', region: 'ruins', foes: [{ kind: 'spit', x: -53, z: -90.5 }, { kind: 'moss', x: -40, z: -94 }] },
  { id: 'r-shore', region: 'ruins', foes: [{ kind: 'moss', x: -66, z: -126 }] },
  { id: 'r-ridge', region: 'ruins', foes: [{ kind: 'spit', x: -88, z: -140 }] },
  { id: 'r-town', region: 'ruins', foes: [{ kind: 'moss', x: -40, z: -190 }, { kind: 'toll', x: -34.5, z: -194 }] },
  { id: 'r-nave', region: 'ruins', foes: [{ kind: 'spit', ...xz(ruinsXZ(5.8, -68)) }, { kind: 'moss', ...xz(ruinsXZ(1, -65.5)) }] },
  { id: 'r-chapel-end', region: 'ruins', foes: [{ kind: 'moss', ...xz(ruinsXZ(-3, -78)) }, { kind: 'toll', ...xz(ruinsXZ(2.5, -80.5)) }, { kind: 'warden', ...xz(ruinsXZ(5, -82.5)) }] },
  // library: a Mossling on the south shore, a Thornbulb on the island (it shoots at the causeway), one more on the
  // shore by the west end; a Mossling wading in the flooded quarter with a Thornbulb on a sunken house; in the hall
  // an Inkwisp alone first, then a Gobbletome with one, then a Mossling and a Thornbulb on the north landing; a
  // Gobbletome by the way on the north shore
  { id: 'l-shore', region: 'library', foes: [{ kind: 'moss', x: -126, z: 40, face: -Math.PI / 2 }] },
  { id: 'l-island', region: 'library', foes: [{ kind: 'spit', x: -162, z: 2.5 }] },
  { id: 'l-west', region: 'library', foes: [{ kind: 'moss', x: -240, z: 33 }] },
  { id: 'l-quarter', region: 'library', foes: [{ kind: 'moss', x: -277, z: 12 }, { kind: 'spit', x: -296.5, z: 19 }] },
  { id: 'l-aisle', region: 'library', foes: [{ kind: 'wisp', ...xz(libXZ(-6.4, -141.6)) }] },
  { id: 'l-cross', region: 'library', foes: [{ kind: 'tome', ...xz(libXZ(0.6, -146.8)), face: 0.2 }, { kind: 'wisp', ...xz(libXZ(6.4, -147.4)) }] },
  { id: 'l-landing', region: 'library', foes: [{ kind: 'moss', ...xz(libXZ(-1.2, -155.2)) }, { kind: 'spit', ...xz(libXZ(6.8, -155.6)) }] },
  { id: 'l-north', region: 'library', foes: [{ kind: 'tome', x: -150, z: -33, face: -1.3 }] },
  // terraces: a Mossling alone in the orchard, an Amberhorn on the cart track, a Thornbulb on the middle terrace's wall with a
  // Mossling, an Amberhorn at the gorge's foot, one with a Mossling by the waterfall, one on the shelf, and the Stonewarden on the climb to the summit
  { id: 't-orchard', region: 'terraces', foes: [{ kind: 'moss', x: 101, z: -12, face: Math.PI / 2 }] },
  { id: 't-cart', region: 'terraces', foes: [{ kind: 'horn', x: 141, z: -24 }] },
  { id: 't-middle', region: 'terraces', foes: [{ kind: 'spit', x: 140.5, z: -56 }, { kind: 'moss', x: 131, z: -45 }] },
  { id: 't-foot', region: 'terraces', foes: [{ kind: 'horn', x: 190, z: -97 }] },
  { id: 't-falls', region: 'terraces', foes: [{ kind: 'moss', x: 193, z: -47 }, { kind: 'horn', x: 199.5, z: -53 }] },
  { id: 't-shelf', region: 'terraces', foes: [{ kind: 'moss', x: 203, z: 0 }] },
  { id: 't-climb', region: 'terraces', foes: [{ kind: 'warden', x: 176, z: 56.6 }] },
];
function xz([x, z]) { return { x, z }; }

/** Shortcuts, each opened from its far side and remembered in the save.
 * gate: an iron gate across the lane (line a-b), its lever on the far side.
 * tree: a dead tree on the far bank of the channel; pushed, it falls across (a deck).
 * ladder: a ladder pulled up at the top of the cliff; kicked down, it is a way up (a deck from bottom to top).
 * use: where you open it (only reachable from the far side); hub: a point on the hub side; far: one on the far side. */
export const SHORTCUTS = [
  { id: 'ruins-gate', region: 'ruins', kind: 'gate', a: [20, -66.5], b: [26.8, -65.5], use: { x: 24.6, z: -69.2 }, hub: [22.6, -59], far: [24, -74], prompt: 'p.lever' },
  { id: 'library-tree', region: 'library', kind: 'tree', base: { x: -76.5, z: -39.3 }, deck: { pts: [[-76.2, -38.6, 1.0], [-63.5, -33.1, 0.8]], w: 0.95 }, use: { x: -78.2, z: -38.1 }, hub: [-61, -31], far: [-81, -39.5], prompt: 'p.tree' },
  { id: 'terraces-ladder', region: 'terraces', kind: 'ladder', deck: { pts: [[127.6, 38.0, 4.02], [133.3, 36.9, 9.95]], w: 0.8 }, use: { x: 134.7, z: 36.4 }, hub: [125.6, 38.4], far: [136.6, 36], prompt: 'p.ladder' },
];

/** Secrets: off the way, something worth finding. cache: souls; flask: one more glow flask for good. */
export const SECRETS = [
  { id: 'ruins-cache', region: 'ruins', kind: 'cache', souls: 6, x: -7.8, z: -94.8 },
  { id: 'library-flask', region: 'library', kind: 'flask', ...xz(libXZ(-18.2, -145.4)) },
  { id: 'terraces-cache', region: 'terraces', kind: 'cache', souls: 8, x: 209.2, z: -76.8 },
];

/** Phase 2 sites: mana wells to claim (about two a region, one in the hub), and an altar for each rival. */
export const WELLS = [
  { id: 'hub-well', region: 'hub', x: -33, z: 24 },
  { id: 'ruins-well-stream', region: 'ruins', x: -44, z: -70 },
  { id: 'ruins-well-quarry', region: 'ruins', x: 4, z: -136 },
  { id: 'library-well-quarter', region: 'library', x: -274, z: -2 },
  { id: 'library-well-script', region: 'library', x: -182, z: -66 },
  { id: 'terraces-well-press', region: 'terraces', x: 135, z: 13 },
  { id: 'terraces-well-falls', region: 'terraces', x: 203, z: -43 },
];
export const ALTARS = [
  { id: 'morrow-altar', rival: 'morrow', region: 'ruins', x: 84.2, z: -234 },
  { id: 'quill-altar', rival: 'quill', region: 'library', ...xz(libXZ(0, -183.2)) },
  { id: 'third-altar', rival: 'third', region: 'terraces', x: 229, z: 67.3 },
];

/** Gear to find (phase 2b, stats.js): a staff or a ring glowing on a stone, off the main ways, in some of the side
 * branches and optional places (not all of them: the jetty, the bench, the garden and the bell isle have nothing).
 * id: the staff or ring. The rivals give one piece each as well (stats.js RIVAL_GEAR). */
export const GEAR_SPOTS = [
  { id: 'hush', region: 'ruins', x: -112, z: -123.5, where: 'the watchtower lookout on the ridge' },
  { id: 'guard', region: 'ruins', x: -69, z: -240.5, where: 'the end of the old town wall, west of the plaza' },
  { id: 'soul', region: 'library', x: -205, z: 55, where: 'the edge of the reed pool off the south shore' },
  { id: 'well', region: 'library', x: -179, z: -52.5, where: 'the way into the old scriptorium, off the north shore' },
  { id: 'breath', region: 'terraces', x: 120.5, z: -81, where: 'the beekeeper\'s hut off the middle terrace' },
  { id: 'flask', region: 'terraces', x: 224, z: 7, where: 'the path out to the shelf\'s lookout, east of the switchback' },
];

/** Signs at each region's way in from the hub: a waystone with the region's light. */
export const SIGNS = [
  { region: 'ruins', x: -12.5, z: -47, rot: 0.6, color: 0x9fd8ff },
  { region: 'library', x: -47, z: 9.5, rot: -1.2, color: 0x7fe0d0 },
  { region: 'terraces', x: 49, z: -2.4, rot: 1.5, color: 0xffb050 },
];

/** Routes for the autopilot and the map: from the hub's shrine to each region's far end, along the main ways. */
export const ROUTES = {
  ruins: [[6, 44], [-14, 36], [-34, 14], [-30, -20], [-20, -48], [-28, -64], [-38, -82], [-44, -100], [-60, -112], [-64, -130], [-58, -148], [-44, -160], [-40, -176], [-34, -186], [-30, -200], [-24, -212], [-14, -222], [-8, -234], [10, -234], [30, -234], [43, -234], [54, -234], [66, -234], [83, -234]],
  ruinsBack: [[54, -234], [43, -234], [36, -234], [29, -227], [31, -212], [34, -190], [35, -162], [34, -134], [32, -128], [31, -116], [28, -96], [25, -80], [23.6, -70], [22, -58], [20, -50], [24, -24], [30, 10], [24, 38], [12, 44]],
  library: [[6, 44], [-20, 34], [-40, 14], [-50, 3], [-80, 4], [-98, 5], [-112, 6], [-120, 6], [-153, 6], [-160, 6], [-167, 6], [-198, 6], [-206, 6], [-214, 6], [-236, 6], [-242, 6], [-248, 6], [-262, 8], [-276, 6], [-298, -2], [-298, -12], [-298, -20], [-298, -28], [-298, -36], [-298, -42], [-298, -52], [-298, -65]],
  libraryLow: [[-88, 6], [-100, 24], [-122, 38], [-160, 44], [-198, 40], [-230, 40], [-260, 26], [-274, 18]],
  libraryBack: [[-298, -52], [-298, -42], [-298, -37], [-290, -37], [-285, -37], [-276, -36], [-262, -32], [-236, -30], [-210, -29], [-182, -29], [-160, -30], [-138, -26], [-116, -28], [-98, -36], [-86, -40], [-76, -38], [-70, -36], [-63.5, -33], [-56, -28], [-47, -21], [-36, 14], [-14, 36], [6, 44]],
  terraces: [[6, 44], [26, 34], [42, 12], [52, 3], [70, 4], [88, 2], [106, -4], [114, -20], [124, -34], [136, -48], [148, -50], [163, -50], [184, -50], [196, -50], [200, -37], [208, -22], [206, -2], [204, 2], [200, 6], [186, 20], [172, 30], [160, 34], [158, 46], [172, 56], [191.5, 59.6], [203, 62], [215, 64], [228, 67]],
  terracesLow: [[146, -60], [154, -78], [170, -94], [194, -98], [222, -86], [222, -64], [206, -57]],
  terracesCart: [[118, -14], [138, -20], [150, -34], [146, -42]],
  terracesBack: [[147.5, 37], [135, 36.6], [133.3, 36.9], [128.6, 37.8], [125.6, 38.4], [112, 41], [92, 35], [74, 27], [54, 19], [30, 34], [6, 44]],
  ruinsHigh: [[-40, -62], [-62, -74], [-80, -92], [-88, -114], [-88, -136], [-80, -156], [-70, -178], [-60, -200], [-40, -220]],
  spire: [[6, 44], [0, 26], [0, 20], [0, 14.6], [0, 12.6]],
};
export const DEG = deg;
