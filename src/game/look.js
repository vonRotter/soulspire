import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// The vale's mood: a low dusk sun behind the Soulspire, deep fog, a sky dome, glow (bloom) on flames and magic,
// a soft vignette, drifting embers, and the textures drawn here (no image files). Two settings: 'high' (bloom,
// grass, more embers, sharper) and 'low' (for slow computers: no post-processing, fewer particles).

export const SUN_DIR = new THREE.Vector3(-0.45, 0.3, -0.84).normalize(); // towards the sun: low, behind the spire
export const FOG = 0x7d6a6e;

/** A canvas texture drawn by draw(ctx, size). */
export function canvasTex(size, draw, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  t.anisotropy = 4;
  return t;
}

let glowTex = null;
/** A soft round spot, white in the middle (sprites, light pools, embers). */
export function softDot() {
  if (!glowTex) glowTex = canvasTex(64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  }, { srgb: false });
  return glowTex;
}

/** The sky: a dome from deep blue overhead to amber at the horizon, brightest round the sun. */
export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN_DIR }, top: { value: new THREE.Color(0x141a2c) }, mid: { value: new THREE.Color(0x4a3d55) }, low: { value: new THREE.Color(FOG) }, glow: { value: new THREE.Color(0xffa860) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 sun, top, mid, low, glow; varying vec3 vD;
      void main(){
        float h = vD.y;
        vec3 c = mix(low, mid, smoothstep(0.0, 0.25, h));
        c = mix(c, top, smoothstep(0.2, 0.75, h));
        float s = max(dot(vD, sun), 0.0);
        c += glow * (pow(s, 6.0) * 0.55 + pow(s, 60.0) * 1.2) * (1.0 - smoothstep(0.1, 0.7, h));
        c += vec3(1.0, 0.9, 0.75) * pow(s, 900.0) * 3.0;
        c = mix(c, low, 1.0 - smoothstep(-0.05, 0.06, h));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

/** Embers and dust drifting in the air round the camera (they wrap round a box that follows it). */
export class Motes {
  constructor(scene, n) {
    this.n = n;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * 40, Math.random() * 14, (Math.random() - 0.5) * 40], i * 3); seed[i] = Math.random(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.seed = seed;
    this.mat = new THREE.PointsMaterial({ size: 0.13, map: softDot(), color: 0xffb070, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.t = 0;
  }
  update(dt, at) {
    this.t += dt;
    const p = this.points.geometry.attributes.position, a = p.array;
    for (let i = 0; i < this.n; i++) {
      const s = this.seed[i], k = i * 3;
      a[k] += Math.sin(this.t * 0.4 + s * 20) * 0.25 * dt - 0.15 * dt;
      a[k + 1] += (0.25 + s * 0.35) * dt;
      a[k + 2] += Math.cos(this.t * 0.3 + s * 17) * 0.25 * dt + 0.1 * dt;
      // wrap round the box centred on the camera's target
      for (const [o, half, c] of [[0, 20, at.x], [2, 20, at.z]]) {
        if (a[k + o] < c - half) a[k + o] += half * 2; else if (a[k + o] > c + half) a[k + o] -= half * 2;
      }
      if (a[k + 1] > at.y + 14) a[k + 1] -= 14; else if (a[k + 1] < at.y - 1) a[k + 1] += 14;
    }
    p.needsUpdate = true;
  }
}

/** The fog wall in the arena's gateway: a curtain of slowly swirling pale light. */
export function makeFogWall(w, h) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { t: { value: 0 }, strength: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t, strength; varying vec2 vU;
      float n(vec2 p){ return sin(p.x * 3.1 + t * 0.7) * sin(p.y * 2.3 - t * 0.5) + 0.5 * sin(p.x * 7.3 - t * 1.3 + p.y * 4.1); }
      void main(){
        vec2 p = vU * vec2(4.0, 3.0);
        float s = n(p + vec2(n(p * 0.7), n(p * 0.9 + 3.0)));
        float edge = smoothstep(0.0, 0.12, vU.x) * smoothstep(1.0, 0.88, vU.x) * smoothstep(1.0, 0.75, vU.y) * smoothstep(0.0, 0.05, vU.y);
        float a = (0.32 + 0.2 * s) * edge * strength;
        gl_FragColor = vec4(vec3(0.95, 0.88, 0.75) * a, a);
      }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1), mat);
}

/** A warm pool of light on the ground (a fire's glow without a real light, which costs every pixel). */
export function lightPool(r, color = 0xff9a40, opacity = 0.5) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: softDot(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.renderOrder = 2;
  return m;
}

/** A shaft of light slanting down through the ruins. */
export function lightShaft(w, h, opacity = 0.08) {
  const tex = canvasTex(64, (g, s) => {
    const lin = g.createLinearGradient(0, 0, s, 0);
    lin.addColorStop(0, 'rgba(255,255,255,0)'); lin.addColorStop(0.5, 'rgba(255,255,255,1)'); lin.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lin; g.fillRect(0, 0, s, s);
    const v = g.createLinearGradient(0, 0, 0, s);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.25, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, s, s);
  }, { srgb: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xffc890, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  return m;
}

/** Flagstones for the duel ring: rings of worn stones (a canvas texture for a disc). */
export function flagstoneTex() {
  return canvasTex(1024, (g, s) => {
    const c = s / 2;
    g.fillStyle = '#3c3a42'; g.fillRect(0, 0, s, s);
    let seed = 3; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let ring = 0; ring < 13; ring++) {
      const r0 = (ring / 13) * c, r1 = ((ring + 1) / 13) * c, n = Math.max(6, Math.round(ring * 6.5));
      const off = r() * Math.PI;
      for (let i = 0; i < n; i++) {
        const a0 = off + (i / n) * Math.PI * 2 + 0.012, a1 = off + ((i + 1) / n) * Math.PI * 2 - 0.012;
        const l = 64 + r() * 34, tone = `rgb(${l + 6},${l + 2},${l + 12})`;
        g.beginPath(); g.arc(c, c, r1 - 2.5, a0, a1); g.arc(c, c, r0 + 2.5, a1, a0, true); g.closePath();
        g.fillStyle = tone; g.fill();
        if (r() < 0.35) { g.fillStyle = 'rgba(70,95,60,0.35)'; g.fill(); } // moss in the cracks
      }
    }
  });
}

/** Runes for the circle in the middle of the ring: they glow while the duel is on. */
export function runeTex() {
  return canvasTex(512, (g, s) => {
    const c = s / 2;
    g.strokeStyle = '#ffffff'; g.lineCap = 'round';
    g.lineWidth = 6; g.beginPath(); g.arc(c, c, c * 0.92, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(c, c, c * 0.72, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, x = c + Math.cos(a) * c * 0.82, y = c + Math.sin(a) * c * 0.82;
      g.save(); g.translate(x, y); g.rotate(a);
      g.beginPath();
      const k = i % 4;
      if (k === 0) { g.moveTo(-12, -14); g.lineTo(0, 14); g.lineTo(12, -14); }
      else if (k === 1) { g.moveTo(0, -15); g.lineTo(0, 15); g.moveTo(-10, -4); g.lineTo(10, 6); }
      else if (k === 2) { g.arc(0, 0, 11, 0.4, Math.PI * 1.7); }
      else { g.moveTo(-11, 12); g.lineTo(0, -13); g.lineTo(11, 12); g.moveTo(-6, 3); g.lineTo(6, 3); }
      g.stroke(); g.restore();
    }
    // a star in the middle
    g.lineWidth = 4; g.beginPath();
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2 * 2 - Math.PI / 2; const x = c + Math.cos(a) * c * 0.55, y = c + Math.sin(a) * c * 0.55; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }, { srgb: false });
}

/** Post-processing: bloom (what glows), then a vignette with a slight colour grade, then tone mapping. */
export function makeComposer(renderer, scene, camera) {
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.55, 0.55, 0.82);
  composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, vig: { value: 0.42 }, hurt: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float vig, hurt; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        vec2 d = vUv - 0.5;
        float v = smoothstep(0.85, 0.2, length(d * vec2(1.0, 1.15)));
        c.rgb *= mix(1.0 - vig, 1.0, v);
        c.rgb = mix(c.rgb, c.rgb * vec3(1.6, 0.55, 0.5), hurt * (1.0 - v)); // a red edge when hit
        c.rgb += vec3(0.008, 0.01, 0.025); // a little blue in the shadows
        gl_FragColor = c;
      }`,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  composer.bloom = bloom; composer.grade = grade;
  return composer;
}
