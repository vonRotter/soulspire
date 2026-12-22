import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx } from '../core/audio.js';
import { heightAt, regionAt, inLibrary, inRead, shortcutOpen } from './terrain.js';
import { REGIONS, SPIRE } from './layout.js';
import { wellStart } from './sacrifice.js';

// The places of the connected world, on the game's side: what is drawn (only what is near), the shortcuts (opened
// from their far side), the secrets, the region you are in (its name, its fog), and old saves.

/** The world's version in the save. Saves without it are from the old one-valley world. */
export const WORLD_VERSION = 2;

/** An old save (the one valley) in the new world: back at the hub's shrine with everything it had; the souls left
 * on the ground there come back to you (the place they lay is somewhere else now). */
export function migrateSave(s) {
  if (!s.world) {
    s.respawn = 'landing';
    if (s.pile) { s.souls = (s.souls || 0) + (s.pile.n || 0); s.pile = null; }
    s.world = WORLD_VERSION;
  }
  s.open ||= {}; s.secrets ||= {};
  s.flasksFound ||= 0;
  // the army and Sacrifice (phase 2a): no army yet, the wells as they start, and a rival already beaten waits at
  // their altar (the friend of old saves was never kept)
  if (!Array.isArray(s.army)) s.army = [];
  s.pick ||= 0; s.order ||= 'follow'; s.loose ||= []; s.called ||= 0;
  s.wells ||= wellStart(); s.altars ||= {}; s.seals ||= {};
  if (s.beaten && !s.altars.morrow) s.altars.morrow = 'yielded';
  if (s.quill && !s.altars.quill) s.altars.quill = 'yielded';
  return s;
}

const FOE_DRAW = 75, WALLED_DRAW = 60, USE_R = 1.7, fogWant = new THREE.Color();

export const PlacesMixin = {
  /** The world as the save has it: shortcuts open, secrets taken. */
  applyPlaces() {
    for (const sc of this.world.shortcuts) this.world.setShortcut(sc.id, !!this.save.open[sc.id], true);
    for (const s of this.world.secrets) this.world.setSecretTaken(s.id, !!this.save.secrets[s.id]);
  },

  /** Draw only what is near: the world's tiles and live things, the foes and the rivals; the fog takes the tint of
   * the region you are in. */
  cullWorld(dt = 1 / 60) {
    const title = this.state === 'title' || this.state === 'god', c = this.camera.position, P = this.player;
    // inside the library's walls nothing far off can be seen (only the spire, over them): draw less
    const walled = !title && (inLibrary(P.x, P.z) || inRead(P.x, P.z));
    this.world.setTowerView(title ? 0 : P.x, P.z);
    this.world.cull(c.x, c.z, false, walled ? WALLED_DRAW : undefined);
    // foes: past 75 m one is a speck deep in the fog (and inside the library's walls, nothing beyond them shows)
    const fd = walled ? 45 : FOE_DRAW;
    for (const f of this.foes) if (f.alive) f.obj.visible = Math.hypot(f.x - c.x, f.z - c.z) < fd;
    for (const B of [this.boss, this.quill, this.third]) if (B) B.obj.visible = B.state !== 'banished' && Math.hypot(B.x - c.x, B.z - c.z) < fd;
    this.moodTick(dt); this.almaTick(dt); // (after the ending: the vale's new light, and Alma)
    // the fog's tint follows the region (slowly)
    const reg = title ? 'hub' : regionAt(P.x, P.z);
    const want = this.fogFor(reg, fogWant), fog = this.scene.fog.color;
    fog.lerp(want, this.fogSet ? Math.min(1, dt * 0.8) : 1);
    // (up in the tower the air is clear: you see out over the vale)
    const thick = reg === 'spire' ? (this.world.indoors && !this.world.towerFloor?.crown ? 0.006 : 0.0032) : 0.0135 * (this.valeMood?.fogK ?? 1);
    this.scene.fog.density += (thick - this.scene.fog.density) * (this.fogSet && !this.fogJump ? Math.min(1, dt * 1.5) : 1);
    this.fogJump = false;
    // (in the halls more of the light comes from all round: only the eye in the ceiling lets the lamp's in)
    const inHall = reg === 'spire' && this.world.indoors && !this.world.towerFloor?.crown ? 1.7 : reg === 'spire' ? 1.25 : 1;
    this.hallK = this.hallK === undefined ? inHall : this.hallK + (inHall - this.hallK) * Math.min(1, dt * 3);
    this.hemi.intensity = (this.gfx === 'low' ? 2.3 : 1.25) * this.hallK * (this.valeMood?.hemiK ?? 1);
    this.fogSet = true;
    this.scene.background.copy(fog);
    this.sky?.material.uniforms.low.value.copy(fog);
  },

  /** Something of the world's to use close by: a shortcut's lever (tree, ladder) on its far side, a secret. */
  nearPlace() {
    const P = this.player;
    for (const sc of this.world.shortcuts) {
      if (this.save.open[sc.id]) continue;
      if (Math.hypot(P.x - sc.use.x, P.z - sc.use.z) < USE_R) return { label: t(sc.prompt), act: () => this.openShortcut(sc) };
    }
    for (const s of this.world.secrets) {
      if (this.save.secrets[s.id]) continue;
      if (Math.hypot(P.x - s.x, P.z - s.z) < USE_R) return { label: t(s.kind === 'cache' ? 'p.cache' : 'p.flask'), act: () => this.takeSecret(s) };
    }
    return null;
  },

  /** What a closed thing says when you stand at it (no button): a shortcut seen from the hub's side, the spire's door. */
  placeHint() {
    const P = this.player;
    for (const sc of this.world.shortcuts) {
      if (this.save.open[sc.id]) continue;
      if (Math.hypot(P.x - sc.hub[0], P.z - sc.hub[1]) < 3.2) return t('p.otherSide');
    }
    if (Math.hypot(P.x - SPIRE.door.x, P.z - (SPIRE.door.z + 2)) < 2.6 && !this.spireOpen()) { const n = this.sealsOpen(); return n ? t('p.sealedN', { n }) : t('p.sealed'); }
    return '';
  },

  openShortcut(sc) {
    this.save.open[sc.id] = true;
    this.world.setShortcut(sc.id, true);
    sfx(sc.kind === 'gate' ? 'gate' : 'boom');
    this.shake = Math.max(this.shake, 0.15);
    this.hud.toast(t(`toast.${sc.kind}`), 5);
    this.say(t(`toast.${sc.kind}`));
    this.store();
  },

  takeSecret(s) {
    this.save.secrets[s.id] = true;
    this.world.setSecretTaken(s.id, true);
    if (s.kind === 'cache') {
      this.releaseSoul(s.x, s.z, s.souls);
      this.hud.toast(t('toast.cache', { n: s.souls }), 5);
    } else {
      this.save.flasksFound = (this.save.flasksFound || 0) + 1;
      this.player.flasks = Math.min(this.maxFlasks, this.player.flasks + 1);
      this.hud.toast(t('toast.flask'), 5);
      this.say(t('toast.flask'));
    }
    sfx('soul');
    this.fx.poof(s.x, heightAt(s.x, s.z) + 1, s.z, 0xffe08a, 14, 0.1, 2.2);
    this.store();
  },

  /** Coming into a region: its name across the screen (and the library's word about the water). */
  placeNotes() {
    const P = this.player, reg = regionAt(P.x, P.z);
    if (reg !== this.lastRegion) {
      const was = this.lastRegion;
      this.lastRegion = reg;
      if (was !== undefined && this.time - (this.regionT ?? -99) > 6) { this.hud.banner(t(REGIONS[reg].name), 'kindled', 2.6); this.regionT = this.time; }
    }
    if (inLibrary(P.x, P.z)) this.tipOnce('library', t('tip.water'));
  },

  /** Tests: is this shortcut walkable now? */
  shortcutWalkable(id) { return shortcutOpen(id); },
};
