import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// One palette for every scene keeps the games looking like one world.
export const PLAYER_COLORS = [
  { name: 'Coral', hex: 0xff5d73, css: '#ff5d73' },
  { name: 'Sunny', hex: 0xffc93c, css: '#ffc93c' },
  { name: 'Mint', hex: 0x3ddc97, css: '#3ddc97' },
  { name: 'Sky', hex: 0x4cc9f0, css: '#4cc9f0' },
  { name: 'Grape', hex: 0x9b5de5, css: '#9b5de5' },
  { name: 'Tangerine', hex: 0xff8c42, css: '#ff8c42' },
];

// Symbols for players and teams ("colour is never the only cue", accessibility audit): each player colour
// has its own shape, shown next to the colour in the HUD, scores, name tags and pickers. Teams (Sun / Sea,
// core/teams.js TEAM_CSS) have their own two. symbolOf() finds one from a player, a colour index or a css colour.
export const PLAYER_SYMBOLS = ['●', '▲', '■', '◆', '★', '✚'];
export const TEAM_SYMBOLS = ['☀\uFE0E', '≈'];
const TEAM_CSS_SYM = { '#e0a100': 0, '#1aa7d8': 1 }; // = teams.js TEAM_CSS

/** The symbol for a player ({ colorIndex } or { css }), a colour index, or a css colour ('' if none). */
export function symbolOf(x) {
  if (x == null) return '';
  if (typeof x === 'number') return PLAYER_SYMBOLS[x] || '';
  if (typeof x === 'object') {
    if (Number.isInteger(x.colorIndex) && PLAYER_SYMBOLS[x.colorIndex]) return PLAYER_SYMBOLS[x.colorIndex];
    if (Number.isInteger(x.team) && !x.css) return TEAM_SYMBOLS[x.team] || '';
    x = x.css || x.p?.css;
  }
  if (typeof x !== 'string') return '';
  const c = x.toLowerCase();
  if (c in TEAM_CSS_SYM) return TEAM_SYMBOLS[TEAM_CSS_SYM[c]];
  const i = PLAYER_COLORS.findIndex((pc) => pc.css === c);
  return i >= 0 ? PLAYER_SYMBOLS[i] : '';
}

/** HTML for a symbol (empty when there is none): <span class="psym">▲</span>. */
export function symHtml(x, cls = 'psym') {
  const s = symbolOf(x);
  return s ? `<span class="${cls}">${s}</span>` : '';
}

export const COLORS = {
  grass: 0x7ad65a,
  grassDark: 0x58b947,
  dirt: 0xd99a62,
  dirtDark: 0xb87a48,
  sand: 0xf7e1a6,
  water: 0x56c6f0,
  waterDeep: 0x3aa6e0,
  cloud: 0xffffff,
  trunk: 0xa0704a,
  leaf: 0x4cc46a,
  leafLight: 0x86e070,
  rock: 0xbdb8cf,
  rockDark: 0x9a94b2,
  candyPink: 0xff9fd0,
  candyBlue: 0x8fd8ff,
  candyYellow: 0xffe47a,
  candyMint: 0x9ff0c8,
  candyLilac: 0xc9a8ff,
  icing: 0xfffaf2,
  gold: 0xffd23f,
  white: 0xffffff,
  ink: 0x2b2340,
  blush: 0xff8fa8,
  cream: 0xfff3dc,
};

let gradientMap = null;
export function getGradientMap() {
  if (!gradientMap) {
    // Three soft bands: shadow, mid, lit.
    const data = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
    gradientMap = new THREE.DataTexture(data, 3, 1);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

const cache = new Map();

/**
 * Shared toon material. Materials are cached and never disposed.
 * `flat` is kept as a cache key only: toon materials can't flat-shade, so use faceted() geometry for that look.
 */
/**
 * Shared lit material (Soulspire's look: physically lit, tone-mapped, with bloom on what glows). The name is kept from
 * Couch, where these were toon materials. flat: faceted shading (rocks, stone); rough: 0..1; metal: 0..1;
 * glow: how strongly the emissive colour shines (above 1 it blooms). Materials are cached and never disposed.
 */
export function toon(color, { flat = false, transparent = false, opacity = 1, emissive = 0x000000, rough = 0.82, metal = 0, glow = 1, side = THREE.FrontSide, fog = true } = {}) {
  const key = `${color}|${flat}|${transparent}|${opacity}|${emissive}|${rough}|${metal}|${glow}|${side}|${fog}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: flat, transparent, opacity, emissive, emissiveIntensity: glow, roughness: rough, metalness: metal, side, fog });
    if (transparent) m.depthWrite = opacity > 0.9;
    m.userData.shared = true;
    cache.set(key, m);
  }
  return m;
}
export const mat = toon;

export function basic(color, opts = {}) {
  const key = `basic|${color}|${opts.transparent}|${opts.opacity}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, ...opts });
    m.userData.shared = true;
    cache.set(key, m);
  }
  return m;
}

const geoCache = new Map();

/** Recomputes normals per face so toon shading reads as low-poly facets. */
export function faceted(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

/** Shared geometry; created once, flagged so scene disposal skips it. */
export function sharedGeo(key, make) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    g.userData.shared = true;
    geoCache.set(key, g);
  }
  return g;
}

/**
 * Fewer draws for a jointed model: under each joint, the plain meshes (no children of their own) are merged. Meshes
 * whose materials differ only in colour become one mesh with the colours in its vertices; a material listed in
 * `protect` (one that glows or changes colour later) is merged only with itself. Joints still move and turn; a mesh
 * marked userData.keep (one that changes its own material, size or visibility) stays apart. Returns the root.
 */
const vcMats = new Map();
function vcMaterial(m) {
  const key = `${m.roughness}|${m.metalness}|${m.flatShading}|${m.side}|${m.emissive.getHex()}|${m.emissiveIntensity}|${m.fog}`;
  let v = vcMats.get(key);
  if (!v) {
    v = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: m.roughness, metalness: m.metalness, flatShading: m.flatShading, side: m.side, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, fog: m.fog });
    v.userData.shared = true;
    vcMats.set(key, v);
  }
  return [key, v];
}
export function compact(root, { protect = [] } = {}) {
  const keepMats = new Set(protect);
  root.traverse((o) => { if (o.isMesh && o.userData.keep) keepMats.add(o.material); });
  const groups = [];
  root.traverse((o) => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) {
    const by = new Map();
    for (const c of g.children) {
      const m = c.material;
      if (!c.isMesh || c.children.length || c.userData.keep || Array.isArray(m) || m.transparent || !m.isMeshStandardMaterial || m.map) continue;
      const [k, target] = keepMats.has(m) ? [m.uuid, m] : vcMaterial(m);
      if (!by.has(k)) by.set(k, { target, list: [] });
      by.get(k).list.push(c);
    }
    for (const { target, list } of by.values()) {
      if (list.length < 2 && target === list[0]?.material) continue;
      const geos = list.map((m) => {
        m.updateMatrix();
        const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
        for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') geo.deleteAttribute(n);
        if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        if (target.vertexColors) {
          const n = geo.attributes.position.count, col = new Float32Array(n * 3), c = m.material.color;
          for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
          geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        }
        return geo;
      });
      const merged = new THREE.Mesh(mergeGeometries(geos, false), target);
      merged.castShadow = list.some((m) => m.castShadow);
      for (const m of list) g.remove(m);
      g.add(merged);
    }
  }
  return root;
}
