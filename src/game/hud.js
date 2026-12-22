import { t } from '../core/i18n.js';
import { CREATURES, costOf } from './army.js';

// The screen around the game: bars, souls, flasks, the two spells, the summon slot and the army, prompts, tips, the boss bar, a
// lock-on marker, the dialog box, and the menus (title, god choice, pause, controls, fade, win). Menus are lists of
// buttons steered by the stick or keys (menu()), or clicked.

const el = (tag, cls, parent, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class Hud {
  constructor(root) {
    this.root = el('div', 'hud', root);
    const tl = el('div', 'bars', this.root);
    this.hp = this.bar(tl, 'hp');
    this.mp = this.bar(tl, 'mp');
    this.st = this.bar(tl, 'st');
    this.info = el('div', 'info', tl);
    this.slots = el('div', 'slots', this.root);
    this.armyEl = el('div', 'army', this.root); // the creatures (each a dot with its health) and the order
    this.ritualEl = el('div', 'ritual', this.root, '<i></i>'); // a ritual's progress (a well, an altar)
    this.prompt = el('div', 'prompt', this.root);
    this.toastEl = el('div', 'toast', this.root);
    this.tipEl = el('div', 'tip', this.root);
    this.boss = el('div', 'bossbar', this.root);
    this.bossName = el('div', 'name', this.boss);
    const track = el('div', 'track', this.boss);
    this.bossLag = el('b', '', track); // the part just lost, shrinking a moment later
    this.bossFill = el('i', '', track);
    this.bossBal = el('div', 'bal', this.boss, '<i></i>'); // its balance: empty, it reels
    this.bossK = 1; this.bossLagK = 1;
    this.lock = el('div', 'lockmark', this.root);
    this.dialog = el('div', 'dialog', this.root);
    this.overlay = el('div', 'overlay', root);
    this.bannerEl = el('div', 'banner', root); // the big words: YOU FADED, SHRINE KINDLED, RIVAL HUMBLED
    this.bannerT = 0;
    this.hpLagK = 1;
    this.toastT = 0; this.tipT = 0;
    this.menuState = null;
  }

  bar(parent, cls) { const b = el('div', `bar ${cls}`, parent); if (cls === 'hp') this.hpLag = el('b', '', b); const f = el('i', '', b); return f; }

  /** A banner across the screen for a moment. */
  banner(text, cls = '', s = 3) {
    this.bannerEl.innerHTML = `<span>${esc(text)}</span>`;
    this.bannerEl.className = `banner on ${cls}`;
    this.bannerT = s;
  }

  show(on) { this.root.style.display = on ? '' : 'none'; }

  update(dt, g) {
    const P = g.player;
    const hk = Math.max(0, P.hp / P.maxHp);
    this.hp.style.width = `${100 * hk}%`;
    this.hpLagK = hk >= this.hpLagK ? hk : Math.max(hk, this.hpLagK - dt * 0.35);
    this.hpLag.style.width = `${100 * this.hpLagK}%`;
    this.bossLagK = this.bossK >= this.bossLagK ? this.bossK : Math.max(this.bossK, this.bossLagK - dt * 0.25);
    this.bossLag.style.width = `${100 * this.bossLagK}%`;
    // the bars grow with the stats (levelling): each bar's frame is as long as its most, its fill what you have
    const S = g.stats || {}, mm = S.maxMana ?? 100, ms = S.maxStam ?? 100;
    const len = `${Math.round(P.maxHp)}|${mm}|${ms}`;
    if (this.lenKey !== len) {
      this.lenKey = len;
      this.hp.parentNode.style.width = `${Math.min(100, 52 * P.maxHp / 100)}%`;
      this.mp.parentNode.style.width = `${Math.min(100, 46 * mm / 100)}%`;
      this.st.parentNode.style.width = `${Math.min(100, 40 * ms / 100)}%`;
    }
    this.mp.style.width = `${100 * Math.max(0, P.mana) / mm}%`;
    this.st.style.width = `${100 * Math.max(0, P.stam) / ms}%`;
    const flasks = '<span class="flask full">●</span>'.repeat(P.flasks) + '<span class="flask">○</span>'.repeat(Math.max(0, g.maxFlasks - P.flasks));
    const wells = g.wellsHeld?.() || 0;
    const info = `<span class="flasks" title="${esc(t('hud.flask'))}">${flasks}</span>${wells ? `<span class="wells" title="${esc(t('hud.wells'))}">◉ ${wells}</span>` : ''}<span class="souls"><em>◈</em> ${g.save.souls}</span>`;
    if (this.infoHtml !== info) { this.info.innerHTML = info; this.infoHtml = info; }
    const god = g.god;
    if (god) {
      const html = god.spells.map((s, i) => {
        const cd = g.player.cd[i] > 0 ? g.player.cd[i] / s.cd : 0;
        const low = P.mana < s.mana ? ' low' : '';
        const pad = g.input.usedPad;
        return `<div class="slot${low}"><b>${pad ? ['X', 'Y'][i] : i + 1}</b><span>${esc(t(s.name))} <em>${s.mana}</em></span><i style="height:${Math.round(cd * 100)}%"></i></div>`;
      }).join('') + (() => {
        // the creature the button calls: its name and price (dim if you cannot pay; the channel fills it)
        const k = g.pickKind(), c = costOf(k), ok = !g.summonBlock(k), ch = P.channel ? P.channel.t / P.channel.dur : 0;
        return `<div class="slot friend${ok ? '' : ' low'}" style="--c:#${CREATURES[k].color.toString(16).padStart(6, '0')}"><b>${g.input.usedPad ? 'LT' : 'R'}</b><span>◂ ${esc(t(CREATURES[k].name))} ▸ <em>◈${c.souls} ✦${c.mana}</em></span><i class="ch" style="width:${Math.round(ch * 100)}%"></i></div>`;
      })();
      if (this.slotsHtml !== html) { this.slots.innerHTML = html; this.slotsHtml = html; }
      // the army: the order, then a dot per creature with its health under it
      const A = g.friends || [], o = g.save.order || 'follow';
      const ah = A.length ? `<span class="order" title="${esc(t('hud.army'))}">${{ follow: '▲', attack: '▶', hold: '◀', back: '▲▲' }[o]} ${esc(t('ho.' + o))}</span>` + A.map((c) => `<span class="cr" style="--c:#${c.d.color.toString(16).padStart(6, '0')}" title="${esc(t(c.d.name))}"><i style="width:${Math.round(Math.max(0, c.hp / c.max) * 100)}%"></i></span>`).join('') + `<span class="n">${A.length}/${g.armyCap()}</span>` : '';
      if (this.armyHtml !== ah) { this.armyEl.innerHTML = ah; this.armyHtml = ah; this.armyEl.classList.toggle('on', !!ah); }
    }
    const rk = g.ritualK?.();
    this.ritualEl.classList.toggle('on', rk !== null && rk !== undefined);
    if (rk !== null && rk !== undefined) this.ritualEl.firstChild.style.width = `${Math.round(rk * 100)}%`;
    this.toastT -= dt;
    this.toastEl.classList.toggle('on', this.toastT > 0);
    this.tipT -= dt;
    this.tipEl.classList.toggle('on', this.tipT > 0);
  }

  /** Runs every frame, whatever the state (the banner outlives menus and the fade). */
  tick(dt) {
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.bannerEl.classList.remove('on'); }
  }

  toast(text, s = 2.6) { this.toastEl.textContent = text; this.toastT = s; }
  tip(text, s = 7) { this.tipEl.textContent = text; this.tipT = s; }
  /** The prompt at the bottom: what a button does here (key: its name; false: a note with no button, e.g. resting). */
  setPrompt(text, key = 'E') { const k = text + key; if (this.promptText !== k) { this.prompt.innerHTML = text ? `${key ? `<b>${esc(key)}</b> ` : ''}${esc(text)}` : ''; this.prompt.classList.toggle('on', !!text); this.promptText = k; } }

  /** The rival's bar (null: none). bal: how much of its balance is left (null: not shown). */
  setBoss(name, k, bal = null) {
    this.boss.classList.toggle('on', name !== null);
    if (name !== null) { this.bossName.textContent = name; this.bossK = Math.max(0, k); this.bossFill.style.width = `${this.bossK * 100}%`;
      this.bossBal.style.visibility = bal === null ? 'hidden' : ''; if (bal !== null) { this.bossBal.firstChild.style.width = `${Math.round(bal * 100)}%`; this.bossBal.classList.toggle('open', bal <= 0); } }
  }

  setLock(pos) {
    this.lock.classList.toggle('on', !!pos);
    if (pos) { this.lock.style.left = `${pos.x}px`; this.lock.style.top = `${pos.y}px`; }
  }

  say(who, text) {
    this.dialog.innerHTML = text ? `<div class="who">${esc(who || '')}</div><p>${esc(text)}</p><div class="more">A / Enter ▸</div>` : '';
    this.dialog.classList.toggle('on', !!text);
  }

  /**
   * A menu: { title, text, items: [{ label, act, cls }], back } shown on the overlay. The stick / arrows move, A /
   * Enter picks, B / Esc goes back (if back is given). Clicks work too.
   */
  menu(m) {
    this.menuState = m;
    if (!m) { this.overlay.className = 'overlay'; this.overlay.innerHTML = ''; return; }
    m.index = m.index ?? 0;
    this.overlay.className = `overlay on ${m.cls || ''}`;
    const items = m.items.map((it, i) => `<button class="${it.cls || ''}" data-i="${i}">${it.html || esc(it.label)}</button>`).join('');
    this.overlay.innerHTML = `<div class="panel">${m.head || ''}${m.title ? `<h2>${esc(m.title)}</h2>` : ''}${m.text ? `<p>${m.text}</p>` : ''}<div class="items ${m.row ? 'row' : ''}">${items}</div>${m.foot || ''}</div>`;
    this.overlay.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => { m.index = +b.dataset.i; this.pick(); });
      b.addEventListener('mouseenter', () => { m.index = +b.dataset.i; this.mark(); });
    });
    this.mark();
  }

  mark() {
    const m = this.menuState;
    this.overlay.querySelectorAll('button').forEach((b, i) => b.classList.toggle('sel', i === m.index));
  }

  pick() { const m = this.menuState; m?.items[m.index]?.act?.(); }

  /** Steer the open menu (called every frame while one is open). */
  steer(input, sfx) {
    const m = this.menuState;
    if (!m) return;
    const n = m.items.length;
    const prev = m.row ? 'left' : 'up', next = m.row ? 'right' : 'down';
    const stick = m.row ? input.move.x : -input.move.y;
    this.stickT = (this.stickT || 0) - 1;
    let d = 0;
    if (input.nav(prev)) d = -1; else if (input.nav(next)) d = 1;
    else if (Math.abs(stick) > 0.6 && this.stickT <= 0) { d = Math.sign(stick); this.stickT = 14; }
    if (Math.abs(stick) < 0.3) this.stickT = 0;
    if (d) { m.index = (m.index + d + n) % n; this.mark(); sfx('select'); }
    // (a volume: left and right change it)
    const it = m.items[m.index], turn = !m.row && it?.side ? (input.nav('left') ? -1 : input.nav('right') ? 1 : 0) : 0;
    if (turn) { it.side(turn); return; }
    // A / Enter / Space picks (and E on the keyboard); B on the pad goes back
    if (input.pressed('confirm') || (input.pressed('use') && !input.usedPad)) { sfx('select'); this.pick(); }
    else if (m.back && (input.pressed('back') || input.pressed('pause'))) { sfx('select'); m.back(); }
  }
}

export function controlsHtml() {
  const rows = ['move', 'look', 'light', 'heavy', 'block', 'dodge', 'lock', 'cast1', 'cast2', 'flask', 'use', 'summon', 'orders', 'pause'];
  return `<table class="controls"><tr><th></th><th>⌨ 🖱</th><th>🎮</th></tr>${rows.map((r) => `<tr><td>${esc(t('c.' + r))}</td><td>${esc(t('k.' + r))}</td><td>${esc(t('g.' + r))}</td></tr>`).join('')}</table>`;
}
