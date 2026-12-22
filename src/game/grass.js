import * as THREE from 'three';
import { DataUtils } from 'three';
import { GRID, gridHeights } from './terrain.js';
import { SUN_DIR } from './look.js';

// The vale's grass: real blades, but only round the camera. Two fields of blades (a dense one close by, a sparse one of
// broader blades farther out) and one of flowers follow the view; every blade keeps its place in the world, because
// its place is worked out on the graphics card: the field wraps round like a tiled floor. A map of the vale (baked once,
// a metre a pixel) tells each blade how high the ground is, whether anything grows there, how tall, and which colour the
// ground has, so the roots melt into it. Blades sway in gusts, bend away from whoever walks there, and shine when the low
// sun is behind them. 'low' graphics: only a thin field close by.

/** The map: what grows where. cells: [density 0..1, tallness 0..1, hue 0 (green) .. 1 (amber)] per grid point; cols: the ground's colour. */
export class Meadow {
  constructor(cells, cols) {
    const { h, nx, nz } = gridHeights(), n = nx * nz, a = new Uint16Array(n * 4), b = new Uint8Array(n * 4), H = DataUtils.toHalfFloat;
    for (let i = 0; i < n; i++) {
      a[i * 4] = H(h[i]); for (let k = 0; k < 3; k++) { a[i * 4 + 1 + k] = H(cells[i * 3 + k]); b[i * 4 + k] = Math.min(255, Math.round(Math.sqrt(cols[i * 3 + k]) * 255)); }
      b[i * 4 + 3] = 255;
    }
    const tex = (d, type) => { const t = new THREE.DataTexture(d, nx, nz, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    this.u = {
      uMap: { value: tex(a, THREE.HalfFloatType) }, uCol: { value: tex(b, THREE.UnsignedByteType) }, uT: { value: 0 },
      uGrid: { value: new THREE.Vector4(GRID.x0, GRID.z0, 1 / (GRID.step * nx), 1 / (GRID.step * nz)) }, uHalf: { value: new THREE.Vector2(0.5 / nx, 0.5 / nz) },
      uBend: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0)) }, uSun: { value: SUN_DIR },
    };
    this.group = new THREE.Group();
    //                      blades  metres  width  ahead   what
    this.near = this.field(30000, 32, 0.03, 9, blade(3));
    this.far = this.field(26000, 92, 0.085, 30, blade(2));
    this.flowers = this.field(3600, 56, 0.02, 17, flower(), true);
  }

  field(n, size, width, ahead, geo, bloom = false) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    let s = 1234 + n; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const seed = new Float32Array(n * 4);
    // (spread evenly: one blade in each cell of a grid, anywhere in it; in a shuffled order, so fewer can be drawn)
    const side = Math.ceil(Math.sqrt(n)), order = Array.from({ length: side * side }, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (let i = 0; i < n; i++) seed.set([((order[i] % side) + r()) / side, (Math.floor(order[i] / side) + r()) / side, r(), r()], i * 4);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
    const own = { uAt: { value: new THREE.Vector2() }, uSize: { value: size }, uWide: { value: width } };
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.u, own); patch(sh, bloom); };
    mat.customProgramCacheKey = () => `meadow${bloom ? 'F' : ''}`;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.userData = { own, ahead, n };
    this.group.add(m);
    return m;
  }

  setQuality(q) {
    const low = q === 'low';
    this.far.visible = this.flowers.visible = !low;
    this.near.geometry.instanceCount = low ? 7000 : this.near.userData.n; this.far.geometry.instanceCount = this.far.userData.n;
    this.near.userData.own.uWide.value = low ? 0.05 : 0.03;
  }

  /** Fewer, broader blades (a computer that only just keeps up). */
  thin() { this.near.geometry.instanceCount = 13000; this.far.geometry.instanceCount = 9000; this.near.userData.own.uWide.value = 0.045; }

  /** Each frame: where the view is and looks (f: a unit vector), and who walks in it: [x, z, r] each. */
  update(dt, x, z, f, walkers) {
    this.u.uT.value += dt;
    for (const m of [this.near, this.far, this.flowers]) m.userData.own.uAt.value.set(x + f.x * m.userData.ahead, z + f.z * m.userData.ahead);
    this.u.uBend.value.forEach((v, i) => { const w = walkers[i]; if (w) v.set(w[0], w[1], w[2]); else v.z = 0; });
  }
}

/** A blade in rows: position.x -1..1 (its side), y 0..1 (up it); aHead 0. */
function blade(rows) {
  const p = [], ix = [];
  for (let i = 0; i < rows - 1; i++) { const y = i / (rows - 1), w = 1 - y * 0.55; p.push(-w, y, 0, w, y, 0); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  const k = (rows - 1) * 2; p.push(0, 1, 0); ix.push(k - 2, k - 1, k);
  return geom(p, ix, p.length / 3, 0);
}
/** A flower: a stem and a head of five petals that faces the view a little from above. */
function flower() {
  const p = [-1, 0, 0, 1, 0, 0, 0, 1, 0], ix = [0, 1, 2], n0 = 3;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, b = 0.42, k = p.length / 3; p.push(0, 0, 0, Math.cos(a - b), Math.sin(a - b), 0, Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0, Math.cos(a + b), Math.sin(a + b), 0); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  return geom(p, ix, n0, p.length / 3 - n0);
}
function geom(p, ix, stem, head) {
  const g = new THREE.BufferGeometry(), n = p.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(n).fill([0, 1, 0]).flat(), 3));
  g.setAttribute('aHead', new THREE.Float32BufferAttribute([...new Array(stem).fill(0), ...new Array(head).fill(1)], 1)); g.setIndex(ix);
  return g;
}

function patch(sh, bloom) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aSeed; attribute float aHead;
    uniform sampler2D uMap, uCol; uniform vec4 uGrid; uniform vec2 uHalf, uAt; uniform float uT, uSize, uWide; uniform vec3 uBend[8];
    varying vec3 vTip, vRoot; varying float vY; varying vec3 vAt;`)
    .replace('#include <beginnormal_vertex>', `
    // where this blade stands: its place in the tile of the field nearest the view
    vec2 at = uAt + mod(aSeed.xy * uSize - uAt + uSize * 0.5, uSize) - uSize * 0.5;
    vec2 uv0 = (at - uGrid.xy) * uGrid.zw; vec2 inside = step(vec2(0.0), uv0) * step(uv0, vec2(1.0));
    vec4 m = texture2D(uMap, uv0 + uHalf); vec3 soil = texture2D(uCol, uv0 + uHalf).rgb; soil *= soil;
    float far = length(at - uAt) / (uSize * 0.5), rnd = aSeed.z, rnd2 = aSeed.w;
    float grows = inside.x * inside.y * step(rnd2 * 0.98 + 0.02, m.g) * (1.0 - smoothstep(0.72, 0.98, far + rnd * 0.12));
    float tall = (0.16 + 0.42 * m.b * m.b) * (0.65 + 0.7 * rnd) * grows * smoothstep(0.0, 0.35, m.g);
    ${bloom ? 'float bed = sin(at.x * 0.23 + sin(at.y * 0.11) * 1.7) * sin(at.y * 0.19 + sin(at.x * 0.13) * 2.1); tall = grows * (0.3 + 0.2 * rnd) * step(0.18 + rnd2 * 0.55, bed);' : ''}
    float turn = rnd * 40.0; vec2 lean = vec2(cos(turn), sin(turn));
    vec3 toCam = cameraPosition - vec3(at.x, m.r, at.y); vec2 face = normalize(toCam.xz + lean * length(toCam.xz) * 0.8); vec2 sideways = vec2(-face.y, face.x);
    // gusts roll over the field; a blade gives way to feet
    vec2 windDir = vec2(0.82, 0.57); float along = dot(at, windDir);
    float gust = sin(along * 0.21 - uT * 1.25) * 0.5 + 0.5; gust *= 0.6 + 0.4 * sin(at.x * 0.13 - at.y * 0.17 + uT * 0.31);
    float sway = 0.1 + gust * 0.5 + 0.1 * sin(uT * (3.0 + rnd * 2.0) + turn);
    vec2 push = lean * 0.28 + windDir * sway; float press = 0.0;
    for (int i = 0; i < 8; i++) if (uBend[i].z > 0.0) { vec2 d = at - uBend[i].xy; float l = length(d); float k = 1.0 - smoothstep(uBend[i].z * 0.35, uBend[i].z, l); push += d / max(l, 0.05) * k * 1.1; press = max(press, k); }
    float up = position.y;
    ${bloom ? 'up = aHead > 0.5 ? 1.0 : position.y;' : ''}
    vec3 objectNormal = normalize(vec3(push.x * 0.35 - sideways.y * position.x * 0.25, 1.0, push.y * 0.35 + sideways.x * position.x * 0.25));`)
    .replace('#include <begin_vertex>', `
    vec3 transformed = vec3(at.x, m.r - 0.03, at.y);
    transformed.xz += push * tall * up * up;
    transformed.y += tall * up * (1.0 - 0.18 * dot(push, push) * up) * (1.0 - press * 0.45);
    ${bloom ? `if (aHead > 0.5) { vec3 v = normalize(toCam + vec3(0.0, length(toCam) * 0.9, 0.0)), sx = normalize(cross(vec3(0.0, 1.0, 0.0), v)), sy = cross(v, sx); float r = grows * step(0.01, tall) * (0.05 + 0.03 * rnd); transformed += (sx * position.x + sy * position.y) * r + v * 0.01; } else` : ''}
    transformed.xz += sideways * position.x * uWide * (0.7 + 0.6 * rnd2) * step(0.02, tall);
    // colours: from the ground at the root to straw and fresh green at the tip, in drifts
    float drift = 0.5 + 0.5 * sin(at.x * 0.11 + sin(at.y * 0.09) * 2.0); vec3 green = mix(vec3(0.17, 0.3, 0.1), vec3(0.42, 0.46, 0.14), drift * 0.7 + rnd * 0.3), amber = mix(vec3(0.74, 0.46, 0.12), vec3(1.0, 0.78, 0.3), drift * 0.6 + rnd * 0.4);
    vRoot = soil * 0.72; vTip = mix(green, amber, m.a) * (0.8 + 0.4 * rnd2); vY = up;
    ${bloom ? `if (aHead > 0.5) { float pick = fract(floor(at.x * 0.045 + sin(at.y * 0.05)) * 0.37 + floor(at.y * 0.05) * 0.23 + rnd2 * 0.18); vec3 petal = pick < 0.4 ? vec3(0.86, 0.84, 0.95) : pick < 0.75 ? vec3(0.42, 0.36, 0.95) : vec3(0.95, 0.62, 0.2); vTip = length(position.xy) < 0.1 ? vec3(1.0, 0.72, 0.2) : petal; vRoot = vTip; }` : ''}
    vAt = transformed;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vTip, vRoot; varying float vY; varying vec3 vAt; uniform vec3 uSun;')
    .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vRoot, vTip, vY * (0.35 + 0.65 * vY));')
    .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
    // the low sun through the blades: looking towards it, the tips light up (not in shadow: it is the sun's own light)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n float back = max(dot(normalize(vAt - cameraPosition), uSun), 0.0); reflectedLight.directDiffuse *= 1.0 + vY * vY * (0.5 + 3.2 * back * back * back);');
}
