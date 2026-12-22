import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx } from '../core/audio.js';
import { toon } from '../core/palette.js';
import { heightAt } from './terrain.js';
import { lightPool, lightShaft } from './look.js';
import { GEAR_SPOTS } from './layout.js';
import { ATK } from './combat.js';
import { STAT_IDS, STAT_MAX, STAFFS, RINGS, GEAR_KIND, RIVAL_GEAR, gearSave, computeStats, priceOf, lightHit } from './stats.js';
import './strings-gear.js';

// Levelling and gear on the game's side (phase 2b; the numbers are in stats.js): game.stats kept up to date, the
// shrine's menu (grow stronger: one stat point at a time for souls; gear: a staff and two rings), the gear lying in
// the world (a glow on a stone, off the main ways), and the rivals' gifts. Big text, an icon for everything, and the
// stick, the D-pad, the keys or the mouse to choose.

const ICON = {
  vigor: '<path d="M12 21s-7-4.5-9.3-9A5 5 0 0 1 12 6a5 5 0 0 1 9.3 6C19 16.5 12 21 12 21z"/>',
  endurance: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  might: '<path d="M12 2l2.5 6.5L21 7l-4.5 5 4.5 5-6.5-1.5L12 22l-2.5-6.5L3 17l4.5-5L3 7l6.5 1.5z"/>',
  spirit: '<path d="M12 2c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
  staff: '<rect x="11" y="8" width="2.2" height="14" rx="1"/><circle cx="12.1" cy="5" r="3.4"/>',
  ring: '<circle cx="12" cy="14.5" r="6" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 2.5l3.2 3.8L12 9.6 8.8 6.3z"/>',
  none: '<circle cx="12" cy="14.5" r="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3"/>',
};
const STAT_COLOR = { vigor: '#e0505a', endurance: '#6fbf6a', might: '#f0a040', spirit: '#6a9ae8' };
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = (kind, color) => `<span class="ic" style="color:${color}"><svg viewBox="0 0 24 24" fill="currentColor">${ICON[kind]}</svg></span>`;
/** A card in the shrine's menus: an icon, a name (and a value), a line of what it does, and a tag on the right. */
const card = ({ ic, color, name, val = '', fx = '', tag = '' }) => `<div class="card">${icon(ic, color)}<span class="nm">${esc(name)}${val ? ` <em>${esc(val)}</em>` : ''}</span><span class="tag">${esc(tag)}</span>${fx ? `<span class="fx">${esc(fx)}</span>` : ''}</div>`;
export const gearName = (id) => t(`gear.${id}`);
const gearIcon = (id) => ({ ic: STAFFS[id] ? 'staff' : 'ring', color: css((STAFFS[id] || RINGS[id]).color) });

export const GearMixin = {
  /** game.stats from the save's level and gear (and the wizard's staff to match). */
  recomputeStats() {
    gearSave(this.save);
    const v = computeStats(this.save);
    this.stats = Object.assign(this.stats || {}, v);
    const P = this.player;
    if (P) {
      const full = P.hp >= P.maxHp;
      P.maxHp = v.maxHp;
      P.hp = full ? v.maxHp : Math.min(P.hp, v.maxHp);
      P.stam = Math.min(P.stam, v.maxStam);
      P.mana = Math.min(P.mana, v.maxMana);
      P.model.setStaff?.(STAFFS[this.save.staff].look);
    }
    if (v.level >= 10) this.islandTell('lvl10');
    return this.stats;
  },

  /** A staff blow's numbers with the staff worn: its timing and its stamina (damage and poise are scaled when it lands). */
  atkDef(id) {
    const tm = this.stats.atkTime ?? 1, sm = this.stats.atkStam ?? 1, key = `${tm}|${sm}`;
    if (this.atkKey !== key) {
      this.atkKey = key;
      this.atkTable = {};
      for (const [k, D] of Object.entries(ATK)) this.atkTable[k] = { ...D, wind: D.wind * tm, act: D.act * tm, rec: D.rec * tm, stam: Math.round(D.stam * sm) };
    }
    return this.atkTable[id];
  },

  /** Souls picked up (n of them), times the Soul Ring's bonus; what is left over is kept for the next one. */
  gainSoul(n = 1) {
    const v = n * (this.stats.soulMul ?? 1) + (this.save.soulCarry || 0), whole = Math.floor(v + 1e-9);
    this.save.soulCarry = +(v - whole).toFixed(3);
    this.save.souls += whole;
    this.save.collected = (this.save.collected || 0) + whole;
    return whole;
  },

  /** The souls the next level costs (Infinity at the top). */
  levelPrice() { return priceOf(this.stats.level); },

  /** One point in a stat, for the next level's price in souls. Returns whether it was bought. */
  buyStat(id) {
    const s = this.save, v = s.stats?.[id];
    if (!STAT_IDS.includes(id) || v >= STAT_MAX) return false;
    const price = priceOf(this.stats.level);
    if (s.souls < price) { this.hud.toast(t('lvl.need', { p: price }), 3); sfx('warn'); return false; }
    s.souls -= price; this.soulsOnLevels = (this.soulsOnLevels || 0) + price; // (tests: where the souls went)
    s.stats[id] = v + 1;
    this.recomputeStats();
    const P = this.player;
    P.hp = P.maxHp; P.stam = this.stats.maxStam; P.mana = this.stats.maxMana; // (by the fire: everything is full)
    sfx('shrine');
    this.fx.poof(P.x, P.y + 1.2, P.z, 0xffd27a, 16, 0.1, 2.4);
    const msg = t('lvl.up', { l: this.stats.level, stat: t(`stat.${id}`), v: v + 1 });
    this.hud.toast(msg, 3);
    this.store();
    return true;
  },

  /** Put on a staff (slot 'staff') or a ring (slot 0 or 1; null takes it off). A ring worn on the other hand moves. */
  equip(slot, id) {
    const s = this.save;
    if (id !== null && !s.gear.includes(id)) return false;
    if (slot === 'staff') {
      if (!STAFFS[id]) return false;
      s.staff = id;
    } else {
      if (slot !== 0 && slot !== 1) return false;
      if (id !== null && !RINGS[id]) return false;
      const other = 1 - slot;
      if (id !== null && s.rings[other] === id) s.rings[other] = s.rings[slot];
      s.rings[slot] = id;
    }
    this.recomputeStats();
    if (id) { this.hud.toast(t('toast.wear', { name: gearName(id) }), 2.5); sfx('select'); }
    this.store();
    return true;
  },

  /** New gear: kept for good (saved); its glow in the world goes out. who: a rival's name (a gift). */
  giveGear(id, who = null) {
    const s = this.save;
    gearSave(s);
    if (!GEAR_KIND(id) || s.gear.includes(id)) return false;
    s.gear.push(id);
    const text = t(who ? 'toast.reward' : 'toast.gear', { who, name: gearName(id), text: t(`gear.${id}.text`) });
    this.hud.toast(text, 7);
    this.say(text);
    sfx('summon');
    const P = this.player;
    this.fx.poof(P.x, P.y + 1.2, P.z, (STAFFS[id] || RINGS[id]).color, 18, 0.1, 2.6);
    this.applyGear();
    this.tipOnce('gear', t('tip.gear'));
    this.store();
    return true;
  },

  /** A rival yields: its gift (stats.js RIVAL_GEAR). Called by the fight code: this.rivalReward?.(id). */
  rivalReward(id) {
    const g = RIVAL_GEAR[id];
    return g ? this.giveGear(g, t(`who.${id}`)) : false;
  },

  // ---------- gear lying in the world ----------

  /** The glowing stones with gear on them (made once), shown while the gear is still to find. */
  applyGear() {
    if (!this.gearSpots) {
      this.gearSpots = GEAR_SPOTS.map((sp) => {
        const g = new THREE.Group(), item = new THREE.Group(), col = (STAFFS[sp.id] || RINGS[sp.id]).color;
        const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.55, 7), toon(0x6a6470, { flat: true }));
        stone.position.y = 0.27; stone.castShadow = true;
        g.add(stone);
        const glow = toon(col, { emissive: col, glow: 1.6 });
        if (STAFFS[sp.id]) {
          const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.1, 6), toon(0x8a6a4a, { flat: true }));
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), glow);
          orb.position.y = 0.6;
          item.add(shaft, orb);
          item.rotation.z = 0.35;
        } else {
          const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 20), toon(0xe0c070, { metal: 0.7, rough: 0.3, emissive: 0x403010 }));
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), glow);
          gem.position.y = 0.19;
          item.add(band, gem);
        }
        item.position.y = 1.25; item.scale.setScalar(1.5); // (big enough to see what it is from a few steps)
        g.add(item);
        // a soft pool of the gear's light on the ground and a faint shaft above it, seen from afar
        const pool = lightPool(1.6, col, 0.45); pool.position.y = 0.05; g.add(pool);
        for (const r of [0, Math.PI / 2]) { const sh = lightShaft(0.9, 7, 0.16); sh.material.color.setHex(col); sh.position.y = 3.5; sh.rotation.y = r; g.add(sh); }
        g.position.set(sp.x, heightAt(sp.x, sp.z), sp.z);
        this.world.addLive(g, sp.x, sp.z, 4);
        return { ...sp, g, item };
      });
    }
    for (const sp of this.gearSpots) sp.g.visible = !this.save.gear?.includes(sp.id);
  },

  updateGear(dt) {
    if (!this.gearSpots) return;
    for (const sp of this.gearSpots) if (sp.g.visible) { sp.item.rotation.y += dt * 1.4; sp.item.position.y = 1.25 + Math.sin(this.time * 2 + sp.x) * 0.06; }
  },

  /** Gear close enough to take (a prompt and a button). */
  nearGear() {
    const P = this.player;
    for (const sp of this.gearSpots || []) {
      if (!sp.g.visible || Math.hypot(P.x - sp.x, P.z - sp.z) > 1.8) continue;
      return { label: t('p.take', { name: gearName(sp.id) }), act: () => this.giveGear(sp.id) };
    }
    return null;
  },

  /** Gear a few steps away: it says what it is. */
  gearHint() {
    const P = this.player;
    for (const sp of this.gearSpots || []) if (sp.g.visible && Math.hypot(P.x - sp.x, P.z - sp.z) < 8) return t('hint.gear', { name: gearName(sp.id) });
    return '';
  },

  // ---------- the shrine's menu ----------

  /** The first rest: what levelling is, in one sentence (shown, and read aloud with the rest's own words). */
  levelTip() {
    const text = t('tip.level', { key: this.input.usedPad ? 'B' : 'E' });
    this.hud.tip(text, 9);
    return text;
  },

  /** By the fire (resting): grow stronger, gear, done. */
  shrineMenu(index = 0) {
    if (!this.player.rest) return;
    this.state = 'shrine';
    this.input.setMouseLook(false);
    const S = this.stats, souls = this.save.souls, price = priceOf(S.level);
    this.hud.menu({ kind: 'shrine', cls: 'shrine', title: t('shrine.title'), text: esc(t('shrine.head', { l: S.level, n: souls })), index, items: [
      { html: card({ ic: 'spirit', color: '#f0d28a', name: t('shrine.level'), tag: Number.isFinite(price) ? `◈ ${price}` : '', fx: STAT_IDS.map((k) => `${t(`stat.${k}`)} ${this.save.stats[k]}`).join(' · ') }), cls: souls >= price ? '' : 'dim', act: () => this.levelMenu() },
      { html: card({ ic: 'ring', color: '#f0d28a', name: t('shrine.gear'), fx: [this.save.staff, ...this.save.rings.filter(Boolean)].map(gearName).join(' · ') }), act: () => this.gearMenu() },
      { label: t('shrine.done'), cls: 'small', act: () => this.closeShrine() },
    ], back: () => this.closeShrine() });
  },

  closeShrine() {
    this.hud.menu(null);
    this.state = 'play';
    this.input.setMouseLook(true);
  },

  /** What one more point in a stat gives, as numbers (before and after). */
  statGain(id) {
    const s = this.save, v = s.stats[id], a = this.stats;
    if (v >= STAT_MAX) return '';
    const b = computeStats({ ...s, stats: { ...s.stats, [id]: v + 1 } });
    const sp = this.god?.spells[0], spell = (x) => Math.round(sp.dmg * x.spellMul);
    if (id === 'vigor') return `${t('what.hp')} ${a.maxHp} → ${b.maxHp}`;
    if (id === 'endurance') return `${t('what.stam')} ${a.maxStam} → ${b.maxStam}`;
    if (id === 'might') return `${t('what.hit')} ${lightHit(a)} → ${lightHit(b)}`;
    const army = a.armyCap === b.armyCap ? `${t('what.army')} ${a.armyCap}` : `${t('what.army')} ${a.armyCap} → ${b.armyCap}`;
    return [`${t('what.mana')} ${a.maxMana} → ${b.maxMana}`, sp ? `${t(sp.name)} ${spell(a)} → ${spell(b)}` : '', army].filter(Boolean).join(' · ');
  },

  /** Grow stronger: the four stats, each with what a point gives now, and the price of the next level. */
  levelMenu(index = 0) {
    const s = this.save, S = this.stats, price = priceOf(S.level), afford = s.souls >= price;
    const items = STAT_IDS.map((id, i) => {
      const v = s.stats[id], max = v >= STAT_MAX;
      return {
        html: card({ ic: id, color: STAT_COLOR[id], name: t(`stat.${id}`), val: max ? `${v}` : `${v} → ${v + 1}`, tag: max ? t('lvl.max') : '', fx: max ? t(`stat.${id}.text`) : this.statGain(id) }),
        cls: max || !afford ? 'dim' : '',
        act: () => { this.buyStat(id); this.levelMenu(i); },
      };
    });
    items.push({ label: t('gear.back'), cls: 'small', act: () => this.shrineMenu(0) });
    const head = `${t('lvl.head', { l: S.level, n: s.souls })} · ${Number.isFinite(price) ? t('lvl.price', { p: price }) : t('lvl.top')}`;
    this.hud.menu({ kind: 'level', cls: 'shrine', title: t('lvl.title'), text: esc(head), index, items, back: () => this.shrineMenu(0) });
  },

  /** Gear: the staff and the two rings worn; choosing one lists what you have for it. */
  gearMenu(index = 0) {
    const s = this.save, hit = (id) => t('gear.hit', { n: lightHit(computeStats({ ...s, staff: id })) });
    const ring = (i) => {
      const id = s.rings[i];
      return { html: card({ ...(id ? gearIcon(id) : { ic: 'none', color: '#a89880' }), name: `${t('gear.ring', { n: i + 1 })}: ${id ? gearName(id) : t('gear.none')}`, fx: id ? t(`gear.${id}.text`) : '' }), act: () => this.gearChoice(i) };
    };
    const items = [
      { html: card({ ...gearIcon(s.staff), name: `${t('gear.staff')}: ${gearName(s.staff)}`, fx: `${t(`gear.${s.staff}.text`)} · ${hit(s.staff)}` }), act: () => this.gearChoice('staff') },
      ring(0), ring(1),
      { label: t('gear.back'), cls: 'small', act: () => this.shrineMenu(1) },
    ];
    this.hud.menu({ kind: 'gear', cls: 'shrine', title: t('gear.title'), index, items, back: () => this.shrineMenu(1) });
  },

  /** Choose what goes in a slot ('staff', 0 or 1) from the gear you have. */
  gearChoice(slot) {
    const s = this.save, back = () => this.gearMenu(slot === 'staff' ? 0 : slot + 1);
    let items, at = 0, ids;
    if (slot === 'staff') {
      ids = s.gear.filter((id) => STAFFS[id]);
      at = Math.max(0, ids.indexOf(s.staff));
      items = ids.map((id) => ({
        html: card({ ...gearIcon(id), name: gearName(id), tag: s.staff === id ? t('gear.worn') : '', fx: `${t(`gear.${id}.text`)} · ${t('gear.hit', { n: lightHit(computeStats({ ...s, staff: id })) })}` }),
        act: () => { this.equip('staff', id); back(); },
      }));
    } else {
      ids = s.gear.filter((id) => RINGS[id]);
      at = s.rings[slot] ? ids.indexOf(s.rings[slot]) + 1 : 0;
      items = [{ html: card({ ic: 'none', color: '#a89880', name: t('gear.none'), fx: t('gear.noneText'), tag: s.rings[slot] ? '' : t('gear.worn') }), act: () => { this.equip(slot, null); back(); } },
        ...ids.map((id) => ({
          html: card({ ...gearIcon(id), name: gearName(id), tag: s.rings[slot] === id ? t('gear.worn') : s.rings[1 - slot] === id ? t('gear.other') : '', fx: t(`gear.${id}.text`) }),
          act: () => { this.equip(slot, id); back(); },
        }))];
    }
    if (slot !== 'staff') ids = [null, ...ids];
    items.push({ label: t('gear.back'), cls: 'small', act: back });
    this.hud.menu({ kind: 'pick', slot, ids, cls: 'shrine', title: t(slot === 'staff' ? 'gear.pickStaff' : 'gear.pickRing'), index: at, items, back });
  },
};
