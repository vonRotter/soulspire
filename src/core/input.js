// Keyboard, mouse (pointer lock for the camera) and gamepad (standard mapping), merged into one state.
// Per frame: input.update() then read input.move / input.look / held(name) / pressed(name) / released(name) /
// input.flick (a flick of the right stick or the mouse, or Q / Z, while locked on: -1 left, 1 right, 0 none).

const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  camLeft: ['KeyQ'], camRight: ['KeyZ'],
  light: ['KeyJ'], heavy: ['KeyF', 'KeyK'], block: ['KeyL'],
  dodge: ['Space'], flask: ['KeyH', 'KeyC'], cast1: ['Digit1', 'KeyU'], cast2: ['Digit2', 'KeyI'], summon: ['KeyR'],
  orderFollow: ['KeyG'], orderAttack: ['KeyT'], orderHold: ['KeyX'],
  lock: ['Tab'], use: ['KeyE'], pause: ['Escape', 'KeyP'], confirm: ['Enter', 'Space'], back: ['Escape', 'Backspace'],
};
// standard gamepad buttons: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 9 Start, 11 R3, 12-15 the D-pad.
// The D-pad's up, left and right give the army's orders (follow; twice or held: fall back / hold / attack); down is
// the flask.
const PAD = { light: [5], heavy: [7], block: [4], cast1: [2], cast2: [3], dodge: [0], lock: [11], flask: [13], use: [1], summon: [6],
  orderFollow: [12], orderHold: [14], orderAttack: [15],
  pause: [9], confirm: [0], back: [1], navUp: [12], navDown: [13], navLeft: [14], navRight: [15] };
const NAMES = [...new Set([...Object.keys(KEYS), ...Object.keys(PAD)])];
// the mouse: left light attack, right block (hold), middle lock on
const MOUSE = { light: 0, block: 2, lock: 1 };

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = new Set();
    // presses since the last frame: a quick tap (down and up between two frames, easy on a slow computer) still counts
    this.tapKeys = new Set();
    this.tapMouse = new Set();
    this.mdx = 0; this.mdy = 0;
    this.now = {}; this.was = {};
    this.move = { x: 0, y: 0 }; // y: +1 forward
    this.look = { x: 0, y: 0 }; // radians this frame
    this.flick = 0; this.flickArm = true; this.flickMouse = 0;
    this.usedPad = false;
    this.fake = null; // tests: { held: Set, move: {x,y}, flick? }
    addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code); this.tapKeys.add(e.code); this.usedPad = false;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.clear(); });
    canvas.addEventListener('mousedown', (e) => {
      this.usedPad = false;
      if (document.pointerLockElement !== canvas && this.wantLock) { canvas.requestPointerLock?.(); return; }
      this.mouse.add(e.button); this.tapMouse.add(e.button);
    });
    addEventListener('mouseup', (e) => this.mouse.delete(e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) { this.mdx += e.movementX; this.mdy += e.movementY; }
    });
    this.wantLock = false; // the game wants the mouse for the camera (while playing)
  }

  /** Let the mouse go (menus) or ask for it on the next click (playing). */
  setMouseLook(on) {
    this.wantLock = on;
    if (!on && document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  pad() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    return pads.find((p) => p.mapping === 'standard') || pads[0] || null;
  }

  update(dt) {
    this.was = this.now;
    const now = {};
    const p = this.pad();
    const pb = (i) => !!p && !!p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5);
    const mb = (b) => this.mouse.has(b) || this.tapMouse.has(b);
    for (const n of NAMES) {
      now[n] = (KEYS[n] || []).some((k) => this.keys.has(k) || this.tapKeys.has(k)) || (PAD[n] || []).some(pb) || (MOUSE[n] !== undefined && mb(MOUSE[n]));
    }
    this.tapKeys.clear(); this.tapMouse.clear();
    if (p && p.buttons.some((b) => b.pressed)) this.usedPad = true;
    // movement: keys, then the left stick (never the D-pad: that is for orders and the flask)
    let mx = (now.right ? 1 : 0) - (now.left ? 1 : 0), my = (now.up ? 1 : 0) - (now.down ? 1 : 0);
    let lx = 0, ly = 0;
    if (p) {
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
      const ax = dz(p.axes[0] || 0), ay = dz(p.axes[1] || 0);
      if (ax || ay) { mx = ax; my = -ay; this.usedPad = true; }
      lx = dz(p.axes[2] || 0); ly = dz(p.axes[3] || 0);
    }
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    // a flick: the right stick pushed far to a side (once, until it comes back), a quick mouse sweep, or Q / Z
    let flick = 0;
    if (Math.abs(lx) > 0.75 && this.flickArm) { flick = Math.sign(lx); this.flickArm = false; }
    if (Math.abs(lx) < 0.3) this.flickArm = true;
    this.flickMouse = this.flickMouse * 0.75 + this.mdx;
    if (Math.abs(this.flickMouse) > 90) { flick = Math.sign(this.flickMouse); this.flickMouse = 0; }
    if (this.fake) {
      for (const n of NAMES) now[n] = this.fake.held.has(n);
      mx = this.fake.move.x; my = this.fake.move.y;
      flick = this.fake.flick || 0; this.fake.flick = 0;
    }
    if (now.camRight && !this.was.camRight) flick = 1;
    if (now.camLeft && !this.was.camLeft) flick = -1;
    this.flick = flick;
    this.now = now;
    this.move = { x: mx, y: my };
    // camera: mouse (pixels) or right stick / Q Z keys (rate)
    const keyTurn = (now.camRight ? 1 : 0) - (now.camLeft ? 1 : 0);
    this.look = { x: this.mdx * 0.0028 + (lx + keyTurn) * 2.6 * dt, y: this.mdy * 0.0022 + ly * 1.8 * dt };
    this.mdx = 0; this.mdy = 0;
  }

  held(n) { return !!this.now[n]; }
  pressed(n) { return !!this.now[n] && !this.was[n]; }
  released(n) { return !this.now[n] && !!this.was[n]; }
  /** Menus: up / down / left / right from the keys, the D-pad or (by the menu itself) the stick. */
  nav(d) { return this.pressed(d) || this.pressed('nav' + d[0].toUpperCase() + d.slice(1)); }
}
