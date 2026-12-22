import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx, drone } from '../core/audio.js';
import { couch } from '../couch.js';
import { heightAt, outside } from './terrain.js';
import { WELLS, ALTARS, SPIRE, ARENA, READ, SUMMIT } from './layout.js';

// Mana wells, rival altars and the spire's seals (phase 2a of the rework).
//
// Wells: stand in one and hold a short ritual (a hit breaks it; nearby foes come at you, and a well stirs up a couple
// more the first time). A well you hold glows in your colour and makes your mana come back faster. Some wells start
// held by a rival (their colour, a small guard); you can take those too. Kept in the save.
// Altars: when a rival yields, they go to their altar. Bring a creature there and hold the ritual (longer) while the
// rival's guards come; at the end the creature is given up (it turns into light), the rival is sent away (banished)
// and one seal on the spire's door breaks. With all three broken the door opens, onto the ending.

/** Wells: the ritual (s), how close you stand, the mana a held well adds a second, and the foes it stirs up. */
export const WELL = { ritual: 3.5, r: 2.2, regen: 0.8, stir: 2, wake: 26, lose: 1.5, loseGentle: 0.5 };
/** Altars: the ritual (s), how close you stand, how close a creature must be, the guards' waves (when, s in). */
export const ALTAR = { ritual: 8, r: 3.4, creatureR: 10, waves: [0, 4], lose: 1.5, loseGentle: 0.5 };
/** Wells that start held by a rival (with a small guard: kind and where, off the well). */
export const WELL_HELD = {
  'ruins-well-quarry': { rival: 'morrow', guard: [['moss', 3, 1.5], ['spit', -2.5, 3]] },
  'library-well-script': { rival: 'quill', guard: [['moss', 3, 0], ['wisp', -3, 3.5]] },
  'terraces-well-falls': { rival: 'third', guard: [['spit', 2.5, 3]] },
};
export const wellStart = () => Object.fromEntries(Object.entries(WELL_HELD).map(([id, w]) => [id, w.rival]));
export const RIVAL_COL = { morrow: 0x9cffb0, quill: 0xdfe8ff, third: 0xffb050 };
/** Each rival's altar guards (two waves), and where they come from (the arena before the altar). */
const GUARDS = {
  morrow: { kinds: [['moss', 'moss'], ['spit', 'moss']], from: [[60, -230], [60, -238], [56, -234]] },
  quill: { kinds: [['wisp', 'moss'], ['wisp', 'moss']], from: [[READ.x - 3, READ.z + 2], [READ.x + 3, READ.z + 2], [READ.x, READ.z + 6]] },
  third: { kinds: [['moss', 'spit'], ['moss', 'moss']], from: [[SUMMIT.x - 3, SUMMIT.z - 4], [SUMMIT.x + 3, SUMMIT.z - 4], [SUMMIT.x, SUMMIT.z + 4]] },
};
const ARENAS = { morrow: { x: ARENA.x, z: ARENA.z, r: ARENA.r }, quill: { x: READ.x, z: READ.z, r: READ.r }, third: { x: SUMMIT.x, z: SUMMIT.z, r: SUMMIT.r } };
/** Rival duels with an army: a little more health per creature (up to six), and help of their own from two up. */
export const RIVAL_ARMY = { hpPer: 0.1, helpFrom: 2 };

export const SacrificeMixin = {
  // ---------- wells ----------

  /** How many wells you hold. */
  wellsHeld() { return Object.values(this.save.wells || {}).filter((o) => o === 'me').length; },
  /** Mana back a second: the trickle plus each held well, times the stats' refill (levelling and gear). */
  manaRegen(base) { return (base + this.wellsHeld() * WELL.regen) * (this.stats?.manaRegenMul ?? 1); },

  /** The wells as the save has them: their colour and a column of light when held. */
  applyWells() {
    for (const w of this.world.wells) this.paintWell(w);
  },

  paintWell(w) {
    const owner = this.save.wells?.[w.id];
    if (!w.beam) {
      w.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 7, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      w.beam.position.y = 3.5;
      w.orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.2 }));
      w.orb.position.y = 1.4;
      w.g.add(w.beam, w.orb);
    }
    const col = owner === 'me' ? this.color : owner ? RIVAL_COL[owner] : null;
    w.beam.visible = w.orb.visible = !!col;
    if (col) { w.beam.material.color.setHex(col); w.orb.material.color.setHex(col); w.orb.material.emissive.setHex(col); }
    w.glow.material.color.setHex(col ?? 0x7fb8ff);
    w.glow.material.opacity = col ? 0.5 : 0.18;
  },

  /** The guards of the wells a rival holds (with the vale's foes). */
  wellGuards() {
    const out = [];
    for (const w of WELLS) {
      const H = WELL_HELD[w.id];
      if (!H || this.save.wells?.[w.id] !== H.rival) continue;
      for (const [kind, ox, oz] of H.guard) out.push(this.makeFoe(kind, w.x + ox, w.z + oz, { camp: 'guard-' + w.id, guard: w.id, face: Math.atan2(ox, oz) }));
    }
    return out;
  },

  // ---------- rituals (a well, an altar) ----------

  /** A site to use close by: a well to claim, an altar to undo, the open spire door. */
  nearSite() {
    const P = this.player;
    if (P.ritual) return null;
    for (const w of this.world.wells) {
      if (this.save.wells?.[w.id] === 'me' || Math.hypot(P.x - w.x, P.z - w.z) > WELL.r) continue;
      const o = this.save.wells?.[w.id];
      return { label: t(o ? 'p.takeWell' : 'p.well'), act: () => this.startRitual('well', w) };
    }
    for (const a of ALTARS) {
      if (this.save.altars?.[a.rival] !== 'yielded' || Math.hypot(P.x - a.x, P.z - a.z) > ALTAR.r) continue;
      if (!this.altarCreature(a)) return null; // (the hint says what is missing)
      return { label: t('p.altar', { name: t(`rival.${a.rival}`) }), act: () => this.startRitual('altar', a) };
    }
    if (this.spireOpen() && Math.hypot(P.x - SPIRE.door.x, P.z - (SPIRE.door.z + 1.6)) < 2.6) return { label: t('p.enter'), act: () => this.enterSpire() };
    return null;
  },

  /** What a site says with no button: an altar with no creature near, the sealed door and how many seals are broken. */
  siteHint() {
    const P = this.player;
    for (const a of ALTARS) {
      if (this.save.altars?.[a.rival] === 'yielded' && Math.hypot(P.x - a.x, P.z - a.z) < ALTAR.r && !this.altarCreature(a)) return t('p.altarNeed');
    }
    return null;
  },

  /** The creature nearest the altar, within reach of it (else null). */
  altarCreature(a) {
    let best = null, bd = ALTAR.creatureR;
    for (const c of this.friends) { const d = Math.hypot(c.x - a.x, c.z - a.z); if (d < bd) { bd = d; best = c; } }
    return best;
  },

  startRitual(kind, site) {
    const P = this.player, key = `${kind}:${site.id}`;
    this.ritualProg ||= {};
    P.ritual = { kind, site, key, need: kind === 'well' ? WELL.ritual : ALTAR.ritual, waves: 0 };
    P.model.kneel = true;
    P.lock = null;
    sfx('shrine');
    const prog = this.ritualProg[key] || 0;
    if (kind === 'well') {
      // the foes about notice, and the well stirs up a couple more (once, until the vale wakes again)
      for (const e of this.foes) if (e.alive && Math.hypot(e.x - site.x, e.z - site.z) < WELL.wake) this.foeAware(e);
      this.stirred ||= new Set();
      if (!this.stirred.has(site.id) && !this.save.wells?.[site.id]) {
        this.stirred.add(site.id);
        const n = WELL.stir - (this.gentle ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, p = this.openSpot(site.x + Math.sin(a) * 8, site.z + Math.cos(a) * 8, site);
          this.foes.push(this.makeFoe('moss', p.x, p.z, { minion: true, state: 'chase', notice: 1 }));
          this.fx.poof(p.x, heightAt(p.x, p.z) + 0.8, p.z, 0x7fb8ff, 12, 0.1, 2.4);
        }
      }
      this.tipOnce('wellRitual', t('tip.wellRitual'));
    } else {
      P.ritual.waves = prog > ALTAR.waves[1] ? 2 : prog > 0 ? 1 : 0; // (waves already come are not sent again)
      this.tipOnce('altarRitual', t('tip.altarRitual'));
    }
    this.hud.toast(t(kind === 'well' ? 'toast.wellStart' : 'toast.altarStart'), 2.5);
  },

  /** A walkable spot near (x, z) (else nearer the site). */
  openSpot(x, z, site) {
    const p = { x, z };
    for (let k = 0; k < 8 && outside(p.x, p.z) > -0.8; k++) { p.x += (site.x - p.x) * 0.3; p.z += (site.z - p.z) * 0.3; }
    this.world.collide(p, 0.6);
    return p;
  },

  /** Stop the ritual: moved off or did something else (its progress is lost), or hit (it loses a little). */
  stopRitual(why = 'moved') {
    const P = this.player, R = P.ritual;
    if (!R) return;
    P.ritual = null; P.model.kneel = false;
    if (why === 'hit') {
      const lose = R.kind === 'well' ? (this.gentle ? WELL.loseGentle : WELL.lose) : (this.gentle ? ALTAR.loseGentle : ALTAR.lose);
      this.ritualProg[R.key] = Math.max(0, (this.ritualProg[R.key] || 0) - lose);
      this.hud.toast(t('toast.ritualHit'), 2.2);
      this.ritualBroken = (this.ritualBroken || 0) + 1;
    } else if (why === 'moved') this.ritualProg[R.key] = 0;
  },

  /** Each frame: the ritual's progress, the altar's guards, the wells' and altars' glow. */
  updateSites(dt) {
    const P = this.player, R = P.ritual;
    if (R) {
      const s = R.site, r = R.kind === 'well' ? WELL.r + 0.4 : ALTAR.r + 0.4;
      if (Math.hypot(P.x - s.x, P.z - s.z) > r) this.stopRitual('moved');
      else {
        const cr = R.kind === 'altar' ? this.altarCreature(s) : null;
        const go = (R.kind === 'well' || cr) && !P.block;
        let k = this.ritualProg[R.key] || 0;
        if (go) k += dt;
        this.ritualProg[R.key] = k;
        if (R.kind === 'altar') {
          for (let w = R.waves; w < ALTAR.waves.length && k >= ALTAR.waves[w]; w++) { this.altarWave(s.rival, R.waves); R.waves++; }
        }
        if ((R.fxT = (R.fxT || 0) - dt) <= 0) { R.fxT = 0.4; this.fx.ring(s.x, heightAt(s.x, s.z), s.z, 0.8 + 1.4 * (k / R.need), R.kind === 'well' ? this.color : RIVAL_COL[s.rival], 0.4); }
        if (k >= R.need) { this.ritualProg[R.key] = 0; P.ritual = null; P.model.kneel = false; if (R.kind === 'well') this.claimWell(s); else this.banish(s, cr); }
      }
    }
    // the first well you come near: what it is for (once)
    if (!this.save.tips.well) for (const w of this.world.wells) if (this.save.wells?.[w.id] !== 'me' && Math.hypot(P.x - w.x, P.z - w.z) < 9) { this.tipOnce('well', t('tip.well')); break; }
    // the altars of rivals that wait there: a column of light in their colour
    for (const a of this.altarBeams || []) a.mesh.visible = this.save.altars?.[a.rival] === 'yielded';
    for (const a of this.altarBeams || []) if (a.mesh.visible) a.mesh.material.opacity = 0.14 + Math.sin(this.time * 2) * 0.04;
    for (const w of this.world.wells) if (w.orb?.visible) w.orb.position.y = 1.4 + Math.sin(this.time * 1.8 + w.x) * 0.12;
  },

  /** The ritual's progress 0..1 (the HUD's bar), or null. */
  ritualK() { const R = this.player.ritual; return R ? Math.min(1, (this.ritualProg[R.key] || 0) / R.need) : null; },

  claimWell(w) {
    const was = this.save.wells[w.id];
    this.save.wells[w.id] = 'me';
    this.paintWell(w);
    for (const e of this.foes) if (e.alive && e.guard === w.id) e.guard = null; // (they fight on, but are no longer its guard)
    this.fx.poof(w.x, heightAt(w.x, w.z) + 1.2, w.z, this.color, 24, 0.12, 3.5);
    this.fx.ring(w.x, heightAt(w.x, w.z), w.z, 4, this.color, 0.6);
    sfx('shrine');
    this.hud.banner(t(was ? 'banner.wellTaken' : 'banner.well'), 'kindled', 2.6);
    this.hud.toast(t('toast.well', { n: this.wellsHeld() }), 4);
    this.say(t('toast.well', { n: this.wellsHeld() }));
    this.store();
  },

  // ---------- altars and seals ----------

  /** The rival yielded (called by the fight code): they go to their altar and wait there. id: morrow, quill, third. */
  rivalYielded(id) {
    this.save.altars ||= {};
    if (this.save.altars[id] === 'banished') return;
    this.save.altars[id] = 'yielded';
    this.placeRival(id);
    this.store();
    this.tipOnce('altar', t('tip.altar', { name: t(`rival.${id}`) }));
  },

  /** The rival's object (their model) if this game has one: Morrow, Quill, and the third once it is built. */
  rivalOf(id) { return id === 'morrow' ? this.boss : id === 'quill' ? this.quill : (this.rivalById?.(id) ?? this.third ?? null); },

  /** Put each rival where the save says: at the altar (kneeling) after yielding, gone once banished. */
  placeRivals() { for (const id of SPIRE.seals) this.placeRival(id); },
  placeRival(id) {
    const st = this.save.altars?.[id], B = this.rivalOf(id), a = ALTARS.find((q) => q.rival === id);
    if (!B || !a || !st) return;
    if (B.baseMax) { B.max = B.baseMax; }
    if (st === 'banished') { B.state = 'banished'; B.obj.visible = false; return; }
    // kneeling beside the altar, facing it, off to the side of the way in
    const A = ARENAS[id], ux = a.x - A.x, uz = a.z - A.z, ul = Math.hypot(ux, uz) || 1;
    let spot = null;
    for (const s of [1, -1]) {
      const x = a.x - (ux / ul) * 0.6 + (-uz / ul) * 2.3 * s, z = a.z - (uz / ul) * 0.6 + (ux / ul) * 2.3 * s;
      if (outside(x, z) < -0.5) { spot = { x, z }; break; }
    }
    spot ||= { x: a.x - (ux / ul) * 2.4, z: a.z - (uz / ul) * 2.4 };
    B.x = spot.x; B.z = spot.z; B.face = Math.atan2(a.x - B.x, a.z - B.z);
    B.state = 'yielded'; B.model.kneel = true; B.atAltar = true;
    B.obj.position.set(B.x, heightAt(B.x, B.z), B.z); B.obj.rotation.y = B.face;
  },

  /** The columns of light over the altars (built once). */
  buildAltarBeams() {
    this.altarBeams = ALTARS.map((a) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: RIVAL_COL[a.rival], transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      mesh.position.set(a.x, heightAt(a.x, a.z) + 7, a.z);
      mesh.visible = false;
      this.scene.add(mesh);
      return { rival: a.rival, mesh };
    });
  },

  /** A wave of the rival's guards comes at the altar (fewer in Gentle). */
  altarWave(id, w) {
    const G = GUARDS[id] || GUARDS.morrow, kinds = G.kinds[w] || G.kinds[0];
    const n = Math.max(1, kinds.length - (this.gentle ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const [x, z] = G.from[(i + w) % G.from.length];
      const f = this.makeFoe(kinds[i], x, z, { minion: true, state: 'chase', notice: 1, t: 0.6 });
      if (kinds[i] === 'wisp') { f.hp = f.max = 24; }
      this.foes.push(f);
      this.fx.poof(x, heightAt(x, z) + 1, z, RIVAL_COL[id], 14, 0.12, 3);
    }
    sfx('warn');
    this.hud.toast(t('toast.guards'), 2.4);
  },

  /** The ritual is done: the creature is given up (it turns into light), the rival is sent away, a seal breaks. */
  banish(a, cr) {
    const id = a.rival, B = this.rivalOf(id);
    if (cr) {
      this.fx.poof(cr.x, heightAt(cr.x, cr.z) + 0.8, cr.z, 0xfff4c0, 26, 0.12, 2.2);
      this.lightColumn(cr.x, cr.z, 0xfff4c0);
      this.creatureDown(cr, true);
      this.armyStats.given++;
      this.saveArmy();
    }
    if (B) { this.fx.poof(B.x, heightAt(B.x, B.z) + 1.2, B.z, RIVAL_COL[id], 30, 0.14, 3); B.state = 'banished'; B.obj.visible = false; }
    this.lightColumn(a.x, a.z, RIVAL_COL[id]);
    this.save.altars[id] = 'banished';
    this.save.seals ||= {};
    this.save.seals[id] = true;
    this.world.setSeal(id, true);
    this.islandRival(id);
    for (const e of this.foes) if (e.alive && e.minion) this.foeDown(e);
    sfx('win');
    this.shake = Math.max(this.shake, 0.2);
    this.hud.banner(t('banner.banished'), 'kindled', 3.2);
    const n = this.sealsOpen(), text = n >= 3 ? t('toast.sealsAll') : t('toast.seal', { name: t(`rival.${id}`), n });
    this.hud.toast(text, 6);
    this.say(text);
    if (n >= 3) this.world.setSpireOpen(true);
    this.store();
  },

  lightColumn(x, z, color) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 18, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(x, heightAt(x, z) + 9, z);
    const e = this.fx.add(m, 1.6, (q) => { const k = q.t / q.life; m.scale.set(1 - k * 0.7, 1, 1 - k * 0.7); m.material.opacity = 0.5 * (1 - k); });
    e.geo = m.geometry;
  },

  sealsOpen() { return SPIRE.seals.filter((id) => this.save.seals?.[id]).length; },
  spireOpen() { return this.sealsOpen() >= SPIRE.seals.length; },

  /** The seals and the door as the save has them. */
  applySeals() {
    for (const id of SPIRE.seals) this.world.setSeal(id, !!this.save.seals?.[id]);
    this.world.setSpireOpen(this.spireOpen(), true);
  },

  // ---------- the rivals with an army ----------

  /** A rival's duel starts (the fog wall closes): your creatures come through with you (not those holding a place),
   * and the rival gets a little more health per creature and, from two creatures, help of their own. */
  rivalDuelStart(B, id) {
    const A = ARENAS[id] || { x: B.x, z: B.z, r: 10 }, P = this.player;
    B.baseMax ??= B.max;
    const n = this.friends.length;
    B.max = Math.round(B.baseMax * (1 + RIVAL_ARMY.hpPer * Math.min(6, n))); B.hp = B.max;
    const ux = A.x - P.x, uz = A.z - P.z, ul = Math.hypot(ux, uz) || 1;
    this.friends.forEach((c, i) => {
      if (this.save.order === 'hold') return;
      if (Math.hypot(c.x - A.x, c.z - A.z) < A.r - 1) return;
      const side = (i % 2 ? 1 : -1) * (0.8 + Math.floor(i / 2) * 0.9);
      this.creatureTo(c, P.x + (ux / ul) * 1.6 + (-uz / ul) * side, P.z + (uz / ul) * 1.6 + (ux / ul) * side);
    });
    if (this.save.order === 'hold') this.save.order = 'follow';
    if (n >= RIVAL_ARMY.helpFrom) {
      const kind = id === 'quill' ? 'wisp' : 'moss';
      for (const s of [-1, 1]) {
        const x = A.x + s * (A.r * 0.5), z = A.z + (id === 'quill' ? 2 : 0) + (id === 'morrow' ? s * 3 : 0);
        const f = this.makeFoe(kind, x, z, { minion: true, state: 'chase', notice: 1, t: 1.2 });
        if (kind === 'wisp') { f.hp = f.max = 20; }
        this.foes.push(f);
        this.fx.poof(x, heightAt(x, z) + 1, z, RIVAL_COL[id], 14, 0.12, 3);
      }
    }
  },

  /** Where creatures stand thickest (for a rival's area attacks): { x, z, n } within r of one of them, or null. */
  armyClump(r = 3.5, from = null, within = 99) {
    let best = null;
    for (const c of this.friends) {
      if (from && Math.hypot(c.x - from.x, c.z - from.z) > within) continue;
      let n = 0, sx = 0, sz = 0;
      for (const o of this.friends) if (Math.hypot(o.x - c.x, o.z - c.z) < r) { n++; sx += o.x; sz += o.z; }
      if (!best || n > best.n) best = { x: sx / n, z: sz / n, n };
    }
    return best;
  },

  /** Creatures within r of (x, z). */
  armyNear(x, z, r) { return this.friends.filter((c) => Math.hypot(c.x - x, c.z - z) < r); },

  // ---------- the ending ----------

  enterSpire() {
    const P = this.player, g = this.god;
    this.save.ended = true; this.store();
    P.lock = null; P.ritual = null;
    P.x = SPIRE.door.x; P.z = SPIRE.door.z + 2.2; P.face = Math.PI; this.camYaw = 0;
    this.endCam = true;
    drone('vale');
    sfx('win');
    const who = t(g.name);
    this.dialog(who, [t('end.1'), t('end.2'), t('end.3')], () => {
      this.state = 'win';
      this.input.setMouseLook(false);
      this.hud.menu({ cls: 'win', title: t('end.title'), text: `${t('end.text')}<br><br>${t('end.stats', { s: this.save.collected, f: this.save.faded, c: this.save.called || 0 })}`,
        items: [{ label: t('win.ok'), cls: 'primary', act: () => { this.endCam = false; this.resume(); } }, ...(couch?.back ? [{ label: t('pause.back'), act: () => this.backToIsland() }] : [])] });
      this.say(`${t('end.title')} ${t('end.text')}`);
    });
  },

  /** The ending's view: from the foot of the stair, up past the wizard at the open door to the spire's top. */
  endCamera(dt) {
    const k = Math.min(1, dt * 1.5);
    this.camPos.lerp(new THREE.Vector3(SPIRE.door.x + 4, 5.5, SPIRE.door.z + 13), k);
    this.camLook.lerp(new THREE.Vector3(SPIRE.door.x, 7, SPIRE.door.z), k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  },
};

