// Keyboard, mouse (pointer lock for the camera) and gamepad (standard mapping), merged into one state.
// Per frame: input.update() then read input.move / input.look / held(name) / pressed(name).

const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  camLeft: ['KeyQ'], camRight: ['KeyZ'],
  dodge: ['Space'], flask: ['KeyH', 'KeyC'], cast1: ['KeyJ'], cast2: ['KeyK'], summon: ['KeyR'],
  lock: ['Tab', 'KeyF'], use: ['KeyE'], pause: ['Escape', 'KeyP'], confirm: ['Enter', 'Space'], back: ['Escape', 'Backspace'],
};
// standard gamepad buttons
const PAD = { dodge: [0], summon: [1], cast1: [2, 7], cast2: [3, 6], use: [2], lock: [5, 11], flask: [4], pause: [9], confirm: [0], back: [1],
  up: [12], down: [13], left: [14], right: [15] };
const NAMES = [...new Set([...Object.keys(KEYS), ...Object.keys(PAD), 'mouse1', 'mouse2'])];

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
    this.usedPad = false;
    this.fake = null; // tests: { held: Set, move: {x,y} }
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
    for (const n of NAMES) {
      let v = (KEYS[n] || []).some((k) => this.keys.has(k) || this.tapKeys.has(k)) || (PAD[n] || []).some(pb);
      const mb = (b) => this.mouse.has(b) || this.tapMouse.has(b);
      if (n === 'cast1' && mb(0)) v = true;
      if (n === 'cast2' && mb(2)) v = true;
      if (n === 'lock' && mb(1)) v = true;
      now[n] = v;
    }
    this.tapKeys.clear(); this.tapMouse.clear();
    if (p && p.buttons.some((b) => b.pressed)) this.usedPad = true;
    // movement: keys, then the left stick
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
    if (this.fake) {
      for (const n of NAMES) now[n] = this.fake.held.has(n);
      mx = this.fake.move.x; my = this.fake.move.y;
    }
    this.now = now;
    this.move = { x: mx, y: my };
    // camera: mouse (pixels) or right stick / Q Z keys (rate)
    const keyTurn = (now.camRight ? 1 : 0) - (now.camLeft ? 1 : 0);
    this.look = { x: this.mdx * 0.0028 + (lx + keyTurn) * 2.6 * dt, y: this.mdy * 0.0022 + ly * 1.8 * dt };
    this.mdx = 0; this.mdy = 0;
  }

  held(n) { return !!this.now[n]; }
  pressed(n) { return !!this.now[n] && !this.was[n]; }
}
