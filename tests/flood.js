// Where can you walk? A flood over the world on a half-metre grid, run inside the page with the game's own rules:
// the walkable space (terrain.js: outside), the obstacles (rocks, walls, trees) and the doors that are shut now
// (gates, bars, fog walls), all grown by the wizard's size. Distances are along the ground (8 neighbours).
import { outside, regionAt } from '/src/game/terrain.js';
import { GRID } from '/src/game/terrain.js';

const STEP = 0.5, R = 0.4;
const NX = Math.round((GRID.x1 - GRID.x0) / STEP) + 1, NZ = Math.round((GRID.z1 - GRID.z0) / STEP) + 1;
const cx = (i) => GRID.x0 + i * STEP, cz = (j) => GRID.z0 + j * STEP;

/** The cells you can stand in now (1) for the world as it is. block(x, z): more cells to leave out. margin: how far
 * inside the walkable space a cell must be (the game pushes you back past R / 2; the autopilot keeps a little more). */
export function walkMask(world, block = null, margin = R * 0.5) {
  const m = new Uint8Array(NX * NZ);
  // obstacles in 4 m buckets
  const B = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  for (const o of world.obstacles) {
    const k = key(o.x, o.z);
    if (!B.has(k)) B.set(k, []);
    B.get(k).push(o);
  }
  const hitObstacle = (x, z) => {
    const bi = Math.floor(x / 4), bj = Math.floor(z / 4);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = B.get(`${bi + a},${bj + b}`);
      if (l) for (const o of l) if (Math.hypot(x - o.x, z - o.z) < o.r + R) return true;
    }
    return false;
  };
  const doors = world.doors.filter((d) => d.closed());
  const hitDoor = (x, z) => doors.some((d) => {
    const [ax, az] = d.a, [bx, bz] = d.b, lx = bx - ax, lz = bz - az, L2 = lx * lx + lz * lz;
    const t = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / L2));
    return Math.hypot(x - ax - lx * t, z - az - lz * t) < d.r + R + 0.05;
  });
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = cx(i), z = cz(j);
    if (outside(x, z) > -margin) continue;
    if (hitObstacle(x, z) || hitDoor(x, z)) continue;
    if (block && block(x, z)) continue;
    m[j * NX + i] = 1;
  }
  return m;
}

/** The nearest open cell to (x, z) (within 3 m: shrines, wells and caches stand in their own obstacles). */
function cellNear(m, x, z, k = 6) {
  const i0 = Math.round((x - GRID.x0) / STEP), j0 = Math.round((z - GRID.z0) / STEP);
  let best = -1, bd = Infinity;
  for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
    const i = i0 + a, j = j0 + b;
    if (i < 0 || j < 0 || i >= NX || j >= NZ || !m[j * NX + i]) continue;
    const d = a * a + b * b;
    if (d < bd) { bd = d; best = j * NX + i; }
  }
  return best;
}

/** Distances (metres along the ground) from (x, z) to every open cell; Infinity where you cannot get. */
export function flood(m, x, z) {
  const dist = new Float64Array(NX * NZ).fill(Infinity);
  const s = cellNear(m, x, z);
  if (s < 0) return { dist, at: () => Infinity };
  // Dijkstra with a binary heap (typed: a big flood would make millions of small arrays)
  let cap = 1 << 20, hk = new Float64Array(cap), hv = new Int32Array(cap), n = 0;
  const push = (k, v) => {
    if (n === cap) { cap *= 2; const k2 = new Float64Array(cap), v2 = new Int32Array(cap); k2.set(hk); v2.set(hv); hk = k2; hv = v2; }
    let i = n++;
    while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
    hk[i] = k; hv[i] = v;
  };
  const pop = () => {
    const v = hv[0], lk = hk[--n], lv = hv[n];
    let i = 0;
    for (;;) { const l = 2 * i + 1; if (l >= n) break; const c = l + 1 < n && hk[l + 1] < hk[l] ? l + 1 : l; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; }
    hk[i] = lk; hv[i] = lv;
    return v;
  };
  dist[s] = 0; push(0, s);
  const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  while (n) {
    const d = hk[0], c = pop();
    if (d > dist[c]) continue;
    const i = c % NX, j = (c - i) / NX;
    for (const [a, b, w] of nb) {
      const ii = i + a, jj = j + b;
      if (ii < 0 || jj < 0 || ii >= NX || jj >= NZ) continue;
      const q = jj * NX + ii;
      if (!m[q]) continue;
      // no cutting corners past a blocked cell
      if (a && b && (!m[j * NX + ii] || !m[jj * NX + i])) continue;
      const nd = d + w * STEP;
      if (nd < dist[q]) { dist[q] = nd; push(nd, q); }
    }
  }
  // a target: the shortest way to any open cell within k cells (3 m) of it (the thing itself may be an obstacle)
  const at = (x2, z2, k = 6) => {
    const i0 = Math.round((x2 - GRID.x0) / STEP), j0 = Math.round((z2 - GRID.z0) / STEP);
    let best = Infinity;
    for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
      const i = i0 + a, j = j0 + b;
      if (i < 0 || j < 0 || i >= NX || j >= NZ || a * a + b * b > k * k) continue;
      best = Math.min(best, dist[j * NX + i]);
    }
    return best;
  };
  // the way on from (x, z): down the distances cell by cell, then the farthest point of it in a straight line over
  // open cells (so a walker heads round obstacles, not into them)
  const open = (px, pz) => { const i = Math.round((px - GRID.x0) / STEP), j = Math.round((pz - GRID.z0) / STEP); return i >= 0 && j >= 0 && i < NX && j < NZ && m[j * NX + i] === 1; };
  const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2); for (let q = 1; q <= n; q++) if (!open(ax + ((bx - ax) * q) / n, az + ((bz - az) * q) / n)) return false; return true; };
  const ahead = (px, pz, steps = 12) => {
    let c = cellNear(m, px, pz, 2);
    if (c < 0 || !Number.isFinite(dist[c])) return null;
    const pts = [];
    for (let k = 0; k < steps && dist[c] > 0; k++) {
      const i = c % NX, j = (c - i) / NX;
      let best = c;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const q = (j + b) * NX + i + a;
        if ((a || b) && m[q] && dist[q] < dist[best] && !(a && b && (!m[j * NX + i + a] || !m[(j + b) * NX + i]))) best = q;
      }
      if (best === c) break;
      c = best; pts.push([cx(c % NX), cz((c - (c % NX)) / NX)]);
    }
    for (let k = pts.length - 1; k >= 0; k--) if (clear(px, pz, pts[k][0], pts[k][1])) return pts[k];
    return pts[0] || null;
  };
  return { dist, at, ahead };
}

/** The open cells at the edge of the walkable space (an open cell beside one that is outside it), as points. */
export function edgeCells(m) {
  const out = [];
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const c = j * NX + i;
    if (!m[c]) continue;
    if (!m[c + 1] || !m[c - 1] || !m[c + NX] || !m[c - NX]) out.push([cx(i), cz(j)]);
  }
  return out;
}

export { regionAt, NX, NZ, STEP };
