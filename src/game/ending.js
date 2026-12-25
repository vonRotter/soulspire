import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx } from '../core/audio.js';
import { couch } from '../couch.js';
import { sharedGeo, toon } from '../core/palette.js';
import { seeded } from '../core/shapes.js';
import { heightAt, outside } from './terrain.js';
import { SPIRE, ROUTES, REGIONS } from './layout.js';
import { softDot, FOG } from './look.js';
import { FLOOR, at } from './towermap.js';

// How it ends, and the vale after it. When Alma lets go, the lamp is yours for the night, and you choose:
//   home: the souls go home. The lamp goes out, the sun comes up: a clear golden morning, flowers along the ways, the
//     last souls drifting up into the sky.
//   light: the lamp is turned outwards, to guide whoever is lost. A deep clear night with stars, the spire's light
//     sweeping over the vale, little lanterns lit along every way.
// Either way the fog is gone, the door stays open, Alma sits by the spire's stair, and you walk on with your creatures.
// The choice is kept in the save (save.spire.choice) and is how the vale looks from then on. Up at the great lamp you
// may choose again. (The vale's light before it: the constants in look.js and game.js.)

const col = (h) => new THREE.Color(h);
/** The vale's light: the sky (top, mid, low is the fog's), the glow round the sun, the sun, the air. */
const BEFORE = { top: col(0x141a2c), mid: col(0x4a3d55), glow: col(0xffa860), sun: col(0xffb070), sunI: 3.2, sky: col(0x8a96c0), ground: col(0x3a2e28), hemiK: 1, fogK: 1, fog: col(FOG), fogMix: 0, ridge: col(0x4a3f4f), ridge2: col(0x3a3242), stars: 0 };
export const MOODS = {
  home: { top: col(0x3f7fc4), mid: col(0xa8c4e0), glow: col(0xb8884c), sun: col(0xffdca0), sunI: 4.6, sky: col(0xc8dcf4), ground: col(0x7a6a44), hemiK: 2.2, fogK: 0.42, fog: col(0xe6c8a4), fogMix: 0.8, ridge: col(0x9a92a8), ridge2: col(0x8a849c), stars: 0 },
  light: { top: col(0x060c22), mid: col(0x16264e), glow: col(0x5a78c0), sun: col(0x9cb8ff), sunI: 2.1, sky: col(0x7c9ae0), ground: col(0x2a3450), hemiK: 1.45, fogK: 0.42, fog: col(0x2c4474), fogMix: 0.8, ridge: col(0x26345c), ridge2: col(0x1e2a4e), stars: 1 },
};
const NUM = ['sunI', 'hemiK', 'fogK', 'fogMix', 'stars'], COL = ['top', 'mid', 'glow', 'sun', 'sky', 'ground', 'fog', 'ridge', 'ridge2'];
/** Where Alma sits afterwards: by the foot of the spire's stair. */
export const ALMA_SEAT = { x: 6.4, z: 21.5 };

export const EndingMixin = {
  // ---------- the vale's light ----------

  /** The vale as the choice left it (null: the dusk of before); at once, or over a few seconds. */
  setMood(id, instant = false) {
    this.moodId = MOODS[id] ? id : null;
    const to = MOODS[id] || BEFORE;
    if (!this.valeMood) { this.valeMood = { ...BEFORE }; for (const k of COL) this.valeMood[k] = BEFORE[k].clone(); }
    this.moodTo = to;
    if (this.moodId) this.buildMood(this.moodId);
    if (instant) this.moodStep(1);
    this.spireLight();
  },

  /** A step towards the light it should have (k 0..1 of the way), and onto the scene. */
  moodStep(k) {
    const M = this.valeMood, T = this.moodTo;
    if (!M || !T) return;
    for (const n of NUM) M[n] += (T[n] - M[n]) * k;
    for (const n of COL) M[n].lerp(T[n], k);
    const u = this.sky.material.uniforms;
    u.top.value.copy(M.top); u.mid.value.copy(M.mid); u.glow.value.copy(M.glow);
    this.sun.color.copy(M.sun); this.sun.intensity = M.sunI;
    this.hemi.color.copy(M.sky); this.hemi.groundColor.copy(M.ground);
    const R = this.world.ridges.children; R[1].material.color.copy(M.ridge); R[0].material.color.copy(M.ridge2);
    if (this.stars) { this.stars.visible = M.stars > 0.02; this.stars.material.opacity = M.stars; }
  },

  /** Each frame (from cullWorld): the light eases over, and what the mood brought moves. */
  moodTick(dt) {
    if (!this.valeMood) return;
    this.moodStep(Math.min(1, dt * 0.9));
    const c = this.camera.position, th = this.moodThings || {}, up = !!this.world.towerFloor, t = this.time;
    if (this.stars?.visible) this.stars.position.set(c.x, 0, c.z);
    for (const [id, q] of Object.entries(th)) {
      const on = id === this.moodId; q.g.visible = on;
      if (!on) continue;
      q.near.visible = !up;
      if (q.souls) {
        // souls on their way home: up round you, and away
        const p = q.souls.geometry.attributes.position, x0 = up ? this.world.towerFloor.cx : c.x, z0 = up ? 0 : c.z, r = up ? 60 : 38;
        for (let i = 0; i < p.count; i++) {
          const s = q.seed[i], k = (t * s.v + s.o) % 1, a = s.a + t * 0.05;
          p.setXYZ(i, x0 + Math.sin(a) * s.r * r + Math.sin(t * 0.7 + i) * 1.5, (up ? 10 : 0.5) + k * 34, z0 + Math.cos(a) * s.r * r + Math.cos(t * 0.6 + i) * 1.5);
        }
        p.needsUpdate = true;
      }
    }
    const L = this.lampRays;
    if (L) { L.visible = this.moodId === 'light'; if (L.visible) { L.children[0].material.opacity = up ? 0.13 : 0.34; L.rotation.y = t * 0.16; const f = this.world.towerFloor; L.position.set(f ? f.cx : SPIRE.x, f ? FLOOR.crown.y + 10.5 : this.spireTop, f ? 0 : SPIRE.z); } }
  },

  /** What each choice puts in the vale (built the first time it is needed): flowers and rising souls, or stars, the
   * lamp's rays and little lanterns along the ways. A few draw calls each. */
  buildMood(id) {
    this.moodThings ||= {};
    if (this.moodThings[id]) return;
    const g = new THREE.Group(), near = new THREE.Group(), r = seeded(id === 'home' ? 11 : 23), q = { g, near };
    g.add(near); this.scene.add(g);
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const ways = Object.values(ROUTES).slice(0).flatMap((w) => w.slice(1).map((p, i) => [w[i], p]));
    /** Spots along the ways: at the side of the path (side: metres off its middle, at random). */
    const along = (n, lo, hi) => {
      const out = [];
      for (let k = 0; k < n * 6 && out.length < n; k++) {
        const [a, b] = ways[Math.floor(r() * ways.length)], u = r(), s = (lo + r() * (hi - lo)) * (r() < 0.5 ? 1 : -1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        const x = a[0] + dx * u - (dz / l) * s, z = a[1] + dz * u + (dx / l) * s, o = outside(x, z);
        if (o < 0.9 && Math.hypot(x - SPIRE.x, z - SPIRE.z) > 12) out.push([x, z]);
      }
      return out;
    };
    if (id === 'home') {
      const geo = sharedGeo('endFlower', () => new THREE.ConeGeometry(0.15, 0.17, 6, 1, true).rotateX(Math.PI).translate(0, 0.42, 0)), stem = sharedGeo('endStem', () => new THREE.ConeGeometry(0.05, 0.36, 4).translate(0, 0.17, 0));
      // (in little patches, a colour or two to each)
      const list = along(260, 1.2, 6).flatMap(([x, z]) => Array.from({ length: 5 }, () => [x + (r() - 0.5) * 1.8, z + (r() - 0.5) * 1.8])).filter(([x, z]) => outside(x, z) < 1.2), fl = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x332a20, roughness: 0.9, side: THREE.DoubleSide }), list.length), sm = new THREE.InstancedMesh(stem, toon(0x5f9a4a), list.length);
      list.forEach(([x, z], i) => {
        const s = 0.8 + r() * 0.8; m4.compose(v.set(x, heightAt(x, z), z), qt.setFromAxisAngle(up, r() * 6.28), sc.set(s, s, s));
        fl.setMatrixAt(i, m4); sm.setMatrixAt(i, m4); fl.setColorAt(i, c.setHex([0xffffff, 0xffd84a, 0xff9ac0, 0xc8a0ff, 0xff8a5a][(Math.floor(i / 5) * 3 + (r() < 0.25 ? 1 : 0)) % 5]));
      });
      fl.frustumCulled = sm.frustumCulled = false;
      near.add(fl, sm);
      const n = 70, geo2 = new THREE.BufferGeometry(); geo2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      q.seed = Array.from({ length: n }, () => ({ v: 0.018 + r() * 0.03, o: r(), a: r() * 6.28, r: 0.15 + r() * 0.85 }));
      q.souls = new THREE.Points(geo2, new THREE.PointsMaterial({ size: 0.9, map: softDot(), color: 0xe8f4ff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      q.souls.frustumCulled = false; g.add(q.souls);
    } else {
      // lanterns: a short post, a round paper light, a pool of light at its foot
      const list = along(130, 2.0, 4.6), post = new THREE.InstancedMesh(sharedGeo('endPost', () => new THREE.CylinderGeometry(0.05, 0.07, 1.5, 5).translate(0, 0.75, 0)), toon(0x4a3a30), list.length);
      const ball = new THREE.InstancedMesh(sharedGeo('endBall', () => new THREE.SphereGeometry(0.24, 9, 7).translate(0, 1.66, 0)), toon(0xffd890, { emissive: 0xffa840, glow: 2.2 }), list.length);
      const pool = new THREE.InstancedMesh(sharedGeo('endPool', () => new THREE.CircleGeometry(2.3, 20).rotateX(-Math.PI / 2).translate(0, 0.09, 0)), new THREE.MeshBasicMaterial({ map: softDot(), color: 0xffb060, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }), list.length);
      list.forEach(([x, z], i) => { m4.makeTranslation(x, heightAt(x, z), z); post.setMatrixAt(i, m4); ball.setMatrixAt(i, m4); pool.setMatrixAt(i, m4); });
      for (const o of [post, ball, pool]) { o.frustumCulled = false; near.add(o); }
      // stars
      const n = 700, p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = r() * 6.28, h = 0.06 + r() * 0.94, k = Math.sqrt(1 - h * h) * 540; p.set([Math.sin(a) * k, h * 540, Math.cos(a) * k], i * 3); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, map: softDot(), color: 0xeaf0ff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
      this.stars.frustumCulled = false; this.stars.renderOrder = -9; this.scene.add(this.stars);
      // the lamp's rays, turning slowly over the vale
      const rays = this.lampRays = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      const cone = new THREE.CylinderGeometry(1.2, 15, 230, 18, 8, true).translate(0, -115, 0), cp = cone.attributes.position, cc = new Float32Array(cp.count * 3);
      for (let i = 0; i < cp.count; i++) { const k = (1 + cp.getY(i) / 230) ** 1.8; cc.set([k, k, k], i * 3); }
      cone.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      for (const a of [0, Math.PI]) { const m = new THREE.Mesh(cone, mat); m.rotation.order = 'YXZ'; m.rotation.set(Math.PI / 2 - 0.12, a, 0); m.frustumCulled = false; rays.add(m); }
      this.scene.add(rays);
      this.spireTop = this.world.spire.position.y + this.world.spire.userData.top * this.world.spire.scale.y;
    }
    this.moodThings[id] = q;
  },

  /** The spire's own light: out once the souls went home, bright when the lamp is turned outwards. */
  spireLight() {
    const o = this.world.spire.userData.orb, T = this.world.tower?.great;
    this.orbColor ||= o.material.color.clone();
    o.visible = this.moodId !== 'home';
    this.greatTo = this.moodId === 'home' ? 0.02 : this.moodId === 'light' ? 1.2 : 1;
    if (T && this.keeper.state === 'free') T.k = this.greatTo;
  },

  // ---------- the ending ----------

  /** The fight is won: she speaks, and the lamp is yours. */
  keeperEnds() {
    // (seen from the side: you, and Alma on her knees)
    const B = this.keeper, P = this.player, C = FLOOR.crown, mx = (B.x + P.x) / 2, mz = (B.z + P.z) / 2, a = Math.atan2(B.x - P.x, B.z - P.z) + Math.PI / 2;
    const s = Math.hypot(mx + Math.sin(a) * 5 - C.cx, mz + Math.cos(a) * 5 - C.cz) < Math.hypot(mx - Math.sin(a) * 5 - C.cx, mz - Math.cos(a) * 5 - C.cz) ? 1 : -1;
    this.viewCam = { pos: new THREE.Vector3(mx + Math.sin(a) * 5.4 * s, C.y + 2.5, mz + Math.cos(a) * 5.4 * s), look: new THREE.Vector3(mx, C.y + 1.5, mz), speed: 2.4 };
    this.dialog(t('keeper.name'), [t('keeper.end1'), t('keeper.end2'), t('keeper.end3')], () => this.chooseLight());
  },

  chooseLight() {
    this.state = 'choice';
    this.input.setMouseLook(false);
    this.viewCam = this.crownView(0);
    const card = (id) => `<div class="light ${id}"><h3>${t(`choice.${id}`)}</h3><p>${t(`choice.${id}Text`)}</p></div>`;
    this.hud.menu({ cls: 'choice', title: t('choice.title'), row: true, items: ['home', 'light'].map((id) => ({ html: card(id), act: () => { this.hud.menu(null); this.lightChosen(id); } })) });
    this.say(`${t('choice.title')} ${t('choice.home')}, ${t('choice.light')}?`);
  },

  /** The view for the ending: from the crown's edge past you and Alma, out over the vale. */
  crownView(k) {
    const C = FLOOR.crown, B = this.keeper, P = this.player;
    const mx = (B.x + P.x) / 2, mz = (B.z + P.z) / 2;
    // (north, over the old town; the sun comes up there, and from behind you both)
    return { pos: new THREE.Vector3(C.cx + 3 + k * 2, C.y + 3.6 + k * 3.4, C.cz + 12.4), look: new THREE.Vector3(mx * 0.4 + (C.cx - 4) * 0.6, C.y + 2.4 + k * 1.2, mz * 0.3 - 20), speed: 1.6 };
  },

  lightChosen(id) {
    const S = this.spireSave(), B = this.keeper, P = this.player, C = FLOOR.crown, first = !S.choice;
    S.choice = id; this.save.ended = true; this.store();
    // you and Alma side by side at the crown's northern side, looking out, the creatures round you
    B.state = 'after'; B.obj.visible = true; B.model.kneel = false; B.x = C.cx - 1.6; B.z = C.cz - 4; B.face = Math.PI;
    P.x = C.cx + 0.6; P.z = C.cz - 3.8; P.face = Math.PI; P.vx = P.vz = 0; P.model.kneel = false;
    P.y = C.y; P.model.group.position.set(P.x, C.y, P.z); P.model.group.rotation.y = Math.PI;
    this.armyFace = 0;
    this.friends.forEach((c, i) => { c.x = P.x + 1.5 + (i % 3) * 1.1; c.z = P.z + 0.8 + Math.floor(i / 3) * 1.3; c.face = Math.PI; c.obj.position.set(c.x, C.y, c.z); c.obj.rotation.y = Math.PI; });
    this.viewCam = this.crownView(0);
    this.dialog(t('keeper.name'), [t(`${id}.1`)], () => {
      this.state = 'ending'; this.endT = 0; this.endFirst = first; this.input.setMouseLook(false);
      this.setMood(id); sfx('ending'); this.hud.show(false); if (id === 'home') B.model.soulsK = 0;
      if (id === 'home') this.soulsHome();
      this.viewCam = { ...this.crownView(1), speed: 0.5 };
    });
  },

  /** The kept souls leave the great lamp: a stream of small lights, out and up over the vale. */
  soulsHome() {
    const n = 160, G = this.world.tower.great.g.position, geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.0, map: softDot(), color: 0xdceeff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    m.frustumCulled = false;
    const s = Array.from({ length: n }, (_, i) => ({ a: Math.PI + (Math.random() - 0.5) * 2.6, at: (i / n) * 5.5, v: 7 + Math.random() * 6, up: 1.5 + Math.random() * 3.5, w: Math.random() * 6.28 }));
    this.fx.add(m, 13, (e) => {
      s.forEach((q, i) => { const u = Math.max(0, e.t - q.at), w = Math.min(1, u * 0.5); p[i * 3] = G.x + Math.sin(q.a) * q.v * u + Math.sin(u * 1.7 + q.w) * w * 2; p[i * 3 + 1] = G.y + q.up * u + Math.sin(u * 2.1 + q.w) * w; p[i * 3 + 2] = G.z + Math.cos(q.a) * q.v * u; });
      geo.attributes.position.needsUpdate = true; m.material.opacity = 0.95 * Math.min(1, (e.life - e.t) / 3);
    }).geo = geo;
  },

  /** The ending's own clock (behind menus and dialogs, from towerIdle). */
  endingTick(dt) {
    const T = this.world.tower.great;
    if (this.state === 'ending' || this.keeper.state === 'free' || this.keeper.state === 'after') T.k += ((this.greatTo ?? 1) - T.k) * Math.min(1, dt * 0.7);
    if (this.state !== 'ending') return;
    this.endT += dt;
    const I = this.input, skip = this.endT > 2.5 && (I.pressed('confirm') || I.pressed('use'));
    if (this.endT < 8 && !skip) return;
    const id = this.spireSave().choice;
    this.hud.show(true);
    this.dialog(t('keeper.name'), [t(`${id}.2`)], () => {
      this.state = 'win';
      this.input.setMouseLook(false);
      this.hud.menu({ cls: 'win', title: t('fin.title'), text: `${t(`fin.${id}`)} ${t('fin.text')}<br><br>${t('end.stats', { s: this.save.collected, f: this.save.faded, c: this.save.called || 0 })}`,
        items: [{ label: t('fin.ok'), cls: 'primary', act: () => { this.hud.menu(null); this.walkOn(); } }, ...(couch?.back ? [{ label: t('pause.back'), act: () => this.backToIsland() }] : [])] });
      this.say(`${t('fin.title')}. ${t(`fin.${id}`)} ${t('fin.text')}`);
    });
  },

  /** Out into the vale as it is now: a little way from the spire's open door, your creatures with you. */
  walkOn() {
    this.passThrough(() => {
      this.viewCam = null;
      this.save.respawn = 'landing';
      this.wasInTower = false;
      this.resetSpire();
      this.placeInTower({ x: SPIRE.door.x + 1.5, z: SPIRE.door.z + 17 }, Math.PI); // (looking back at the spire, and Alma by its stair)
      this.lastRegion = undefined;
      this.input.setMouseLook(true);
      this.store();
    });
  },

  // ---------- Alma afterwards ----------

  /** Once it is over she sits by the spire's stair (before the choice is made: at the crown, waiting). */
  placeAlma() {
    const B = this.keeper, S = this.spireSave(), m = B.model;
    // (a new story: she does not sit there, and nothing stands in the way where she did)
    if (!S.choice && this.almaBlock) { this.world.obstacles.splice(this.world.obstacles.indexOf(this.almaBlock), 1); this.almaBlock = null; }
    if (!S.won) return;
    B.state = 'free'; m.soulsK = 0;
    if (S.choice) { B.x = ALMA_SEAT.x; B.z = ALMA_SEAT.z; B.face = Math.atan2(2 - B.x, 40 - B.z); m.seated = true; B.obj.visible = true; } else { B.x = C0.x; B.z = C0.z; B.face = FLOOR.crown.in; m.kneel = true; B.obj.visible = true; }
    B.obj.position.set(B.x, heightAt(B.x, B.z), B.z); B.obj.rotation.y = B.face;
    this.world.tower.great.k = this.greatTo ?? 1;
    if (S.choice && !this.almaBlock) { this.world.block(B.x, B.z, 0.7, true); this.almaBlock = this.world.obstacles.at(-1); }
  },
  /** Each frame in the vale: she sits there, and looks up when you come by. */
  almaTick(dt) {
    const B = this.keeper, S = this.save.spire;
    if (!S?.choice || B.state !== 'free' || this.world.towerFloor) return;
    const c = this.camera.position;
    B.obj.visible = Math.hypot(B.x - c.x, B.z - c.z) < 75;
    if (B.obj.visible) B.model.update(dt, 0);
  },
  nearAlma() {
    const B = this.keeper, P = this.player, S = this.save.spire;
    if (!S?.choice || B.state !== 'free' || Math.hypot(P.x - B.x, P.z - B.z) > 2.6) return null;
    return { label: t('p.alma'), act: () => { P.face = Math.atan2(B.x - P.x, B.z - P.z); this.dialog(t('keeper.name'), [t(`alma.${S.choice}1`), t(`alma.${S.choice}2`), t('alma.again')], () => this.almaAsks()); } };
  },
  /** Shall she tell it again (another, harder night: night.js)? */
  almaAsks() {
    const stay = () => this.resume();
    this.state = 'pause'; this.input.setMouseLook(false);
    this.hud.menu({ cls: 'night', title: t('night.title'), text: t('night.text'), row: true, back: stay, items: [{ label: t('alma.no'), act: stay }, { label: t('alma.yes'), cls: 'primary', act: () => this.startNight() }] });
  },
  /** At the crown once the fight is won: the lamp's choice (the first time, or again). */
  nearKeeper(f) {
    const C = FLOOR.crown, P = this.player, S = this.spireSave();
    if (f !== C || !S.won || Math.hypot(P.x - C.cx, P.z - C.cz) > 4.4) return null;
    return { label: t(S.choice ? 'p.lampAgain' : 'p.alma'), act: () => (S.choice ? this.chooseLight() : this.keeperEnds()) };
  },
  fogFor(reg, out) { out.setHex(REGIONS[reg].fog); if (this.valeMood) out.lerp(this.valeMood.fog, this.valeMood.fogMix); return out; },
};
const C0 = at(FLOOR.crown, 0, 2.2);
