import * as THREE from 'three';

// The scenery as solid shapes, for the camera: every triangle of the static scenery in a grid of 2 m cubes, so a ray meets
// only the few triangles in the cubes it passes. Each group (a tile of the map) is sorted into the grid the first time
// something asks near it.

const C = 2, key = (i, j, k) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);

export class Solids {
  constructor() { this.groups = []; this.tri = []; this.cells = new Map(); this.stamp = new Map(); this.n = 0; }
  /** obj: a group of meshes that never move; the box it stands in, on the map. */
  add(obj, x0, z0, x1, z1) { this.groups.push({ obj, x0, z0, x1, z1, in: false }); }

  near(x, z, r) { for (const g of this.groups) if (!g.in && x > g.x0 - r && x < g.x1 + r && z > g.z0 - r && z < g.z1 + r) this.sort(g); }

  sort(g) {
    g.in = true; g.obj.updateMatrixWorld(true);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), T = this.tri;
    g.obj.traverse((m) => {
      if (!m.isMesh || m.isInstancedMesh || m.material.transparent) return;
      const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
      for (let i = 0; i < n; i += 3) {
        a.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(m.matrixWorld);
        const id = T.length / 9; T.push(a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z);
        const lo = (q) => Math.floor(Math.min(a[q], b[q], c[q]) / C), hi = (q) => Math.floor(Math.max(a[q], b[q], c[q]) / C);
        // the triangle's plane: a big slanted one is only put in the cubes it goes through
        const nx = T[id * 9 + 4] * T[id * 9 + 8] - T[id * 9 + 5] * T[id * 9 + 7], ny = T[id * 9 + 5] * T[id * 9 + 6] - T[id * 9 + 3] * T[id * 9 + 8], nz = T[id * 9 + 3] * T[id * 9 + 7] - T[id * 9 + 4] * T[id * 9 + 6], w = (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)) * C * 0.5;
        for (let x = lo('x'); x <= hi('x'); x++) for (let y = lo('y'); y <= hi('y'); y++) for (let z = lo('z'); z <= hi('z'); z++) {
          if (Math.abs(((x + 0.5) * C - a.x) * nx + ((y + 0.5) * C - a.y) * ny + ((z + 0.5) * C - a.z) * nz) > w * 1.001) continue;
          const k = key(x, y, z); let L = this.cells.get(k); if (!L) this.cells.set(k, (L = [])); L.push(id);
        }
      }
    });
  }

  /** How far from (x,y,z) along (dx,dy,dz) (a unit vector) until something solid, at most `max`. */
  cast(x, y, z, dx, dy, dz, max) {
    this.near(x, z, max + 1);
    let i = Math.floor(x / C), j = Math.floor(y / C), k = Math.floor(z / C), best = max;
    const si = Math.sign(dx), sj = Math.sign(dy), sk = Math.sign(dz), inf = Infinity;
    const ti = si ? C / Math.abs(dx) : inf, tj = sj ? C / Math.abs(dy) : inf, tk = sk ? C / Math.abs(dz) : inf;
    let ni = si ? ((si > 0 ? i + 1 : i) * C - x) / dx : inf, nj = sj ? ((sj > 0 ? j + 1 : j) * C - y) / dy : inf, nk = sk ? ((sk > 0 ? k + 1 : k) * C - z) / dz : inf;
    const T = this.tri;
    for (let guard = 0; guard < 64; guard++) {
      const L = this.cells.get(key(i, j, k));
      if (L) for (const id of L) {
        const o = id * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], e1x = T[o + 3], e1y = T[o + 4], e1z = T[o + 5], e2x = T[o + 6], e2y = T[o + 7], e2z = T[o + 8];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-9 && det < 1e-9) continue; // (both sides count: the camera may come from behind a wall)
        const inv = 1 / det, sx = x - ax, sy = y - ay, sz = z - az, u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 0 && t < best) best = t;
      }
      const t = Math.min(ni, nj, nk); if (t >= best) break;
      if (ni === t) { i += si; ni += ti; } else if (nj === t) { j += sj; nj += tj; } else { k += sk; nk += tk; }
    }
    return best;
  }
}

/** Where the camera is and where the wizard's chest is: scenery between them opens up round him (seeThrough). */
export const eye = { uEye: { value: new THREE.Vector3() }, uWho: { value: new THREE.Vector3(0, -999, 0) } };
/** Make a material open up (in a fine dot pattern) where it stands between the camera and the wizard. */
export function seeThrough(mat) {
  if (mat.userData.see || mat.transparent) return; mat.userData.see = true;
  const was = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    was?.call(mat, sh, r); Object.assign(sh.uniforms, eye);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vSee;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        q = instanceMatrix * q;
      #endif
      vSee = (modelMatrix * q).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vSee; uniform vec3 uEye, uWho;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec3 ax = uWho - uEye; float L = length(ax); ax /= L; vec3 q = vSee - uEye; float a = dot(q, ax);
        if (a < L - 0.6 && vSee.y > uWho.y - 0.65) { // (never the floor he stands on)
          float off = length(q - ax * a) / (0.25 + 1.05 * max(a, 0.0) / L), open = 1.0 - smoothstep(0.75, 1.25, off);
          vec2 c = mod(floor(gl_FragCoord.xy), 4.0); vec2 h = mod(c, 2.0), g = floor(c * 0.5);
          float dots = (4.0 * mod(3.0 * h.x + 2.0 * h.y, 4.0) + mod(3.0 * g.x + 2.0 * g.y, 4.0) + 0.5) / 16.0;
          if (open > dots) discard;
        } }`);
  };
  mat.customProgramCacheKey = () => 'see';
  mat.needsUpdate = true;
}
