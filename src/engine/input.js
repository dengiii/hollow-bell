// Unified input: keyboard + mouse, Xbox / standard-mapping gamepads (with rumble)
// and the on-screen touch controls, merged into one per-frame state with edges.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
  Space: 'aim', KeyJ: 'aim',
  KeyE: 'action', KeyF: 'action', Enter: 'action', NumpadEnter: 'action',
  KeyK: 'fire', ControlLeft: 'fire', ControlRight: 'fire',
  KeyR: 'reload', KeyQ: 'quickturn',
  KeyI: 'inventory', Tab: 'inventory', KeyM: 'map',
  Escape: 'pause', KeyP: 'pause',
  Backspace: 'back',
  KeyZ: 'tabL', KeyC: 'tabR',
};

// Standard gamepad button indices (Xbox layout).
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

const ACTIONS = ['up', 'down', 'left', 'right', 'run', 'aim', 'action', 'fire', 'reload', 'quickturn', 'inventory', 'map', 'pause', 'back', 'tabL', 'tabR', 'accept', 'cancel', 'skip'];

export class Input {
  constructor() {
    this.keys = new Set();
    this.mouse = { aim: false, fire: false };
    this.touch = { x: 0, y: 0, held: new Set(), taps: new Set() };
    this.held = Object.fromEntries(ACTIONS.map((a) => [a, false]));
    this.prev = { ...this.held };
    this.edges = new Set();
    this.tapQueue = new Set();
    this.repeat = {};
    this.turn = 0;
    this.move = 0;
    this.device = 'kb';
    this.padName = '';
    this.padIndex = -1;
    this.vibration = true;
    this.onDevice = () => {};
    this.onGesture = () => {};

    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const a = KEYMAP[e.code];
      if (a || e.code === 'Space') e.preventDefault();
      if (!e.repeat) { this.keys.add(e.code); if (a) this.tapQueue.add(e.code); }
      this._setDevice('kb');
      this.onGesture();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.aim = this.mouse.fire = false; });
    window.addEventListener('gamepadconnected', (e) => { this.padIndex = e.gamepad.index; this.padName = e.gamepad.id; this.onPad?.(true); });
    window.addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index === this.padIndex) { this.padIndex = -1; this.onPad?.(false); } });
  }

  attachMouse(el) {
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2) this.mouse.aim = true;
      if (e.button === 0) this.mouse.fire = true;
      this._setDevice('kb');
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2) this.mouse.aim = false;
      if (e.button === 0) this.mouse.fire = false;
    });
  }

  _setDevice(d) { if (this.device !== d) { this.device = d; this.onDevice(d); } }

  /** Touch layer helpers. */
  touchPress(name) { this.touch.held.add(name); this.touch.taps.add(name); this._setDevice('touch'); }
  touchRelease(name) { this.touch.held.delete(name); }
  touchStick(x, y) { this.touch.x = x; this.touch.y = y; if (x || y) this._setDevice('touch'); }

  readPad() {
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return null; }
    if (this.padIndex >= 0 && pads[this.padIndex]) return pads[this.padIndex];
    for (const p of pads) if (p && p.connected) { this.padIndex = p.index; this.padName = p.id; return p; }
    return null;
  }

  poll(dt) {
    const h = Object.fromEntries(ACTIONS.map((a) => [a, false]));
    const tapped = new Set();
    for (const code of this.keys) { const a = KEYMAP[code]; if (a) h[a] = true; }
    for (const code of this.tapQueue) { const a = KEYMAP[code]; if (a) tapped.add(a); }
    if (this.mouse.aim) h.aim = true;
    if (this.mouse.fire && h.aim) h.fire = true;
    let turn = (h.right ? 1 : 0) - (h.left ? 1 : 0);
    let move = (h.up ? 1 : 0) - (h.down ? 1 : 0);
    let accept = h.action || h.fire || this.keys.has('Space');
    let cancel = h.back || h.pause || this.keys.has('Tab');
    if (this.tapQueue.has('Space') || tapped.has('action')) tapped.add('accept');
    if (tapped.has('back') || tapped.has('pause') || this.tapQueue.has('Tab')) tapped.add('cancel');
    if (tapped.has('pause') || this.tapQueue.has('Backspace')) tapped.add('skip');

    // Gamepad
    const p = this.readPad();
    if (p) {
      const b = (i) => !!p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.45);
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const dz = (v) => (Math.abs(v) < 0.28 ? 0 : (v - Math.sign(v) * 0.28) / 0.72);
      let any = p.buttons.some((x) => x.pressed) || Math.abs(ax) > 0.4 || Math.abs(ay) > 0.4;
      if (any) { this._setDevice('pad'); this.onGesture(); }
      const sx = dz(ax), sy = dz(ay);
      if (b(PAD.LEFT)) turn = -1; else if (b(PAD.RIGHT)) turn = 1; else if (sx) turn = sx;
      if (b(PAD.UP)) move = 1; else if (b(PAD.DOWN)) move = -1; else if (Math.abs(ay) > 0.42) move = -Math.sign(ay);
      h.up = h.up || b(PAD.UP) || ay < -0.55;
      h.down = h.down || b(PAD.DOWN) || ay > 0.55;
      h.left = h.left || b(PAD.LEFT) || ax < -0.55;
      h.right = h.right || b(PAD.RIGHT) || ax > 0.55;
      h.run = h.run || b(PAD.B) || b(PAD.LS);
      h.aim = h.aim || b(PAD.RB) || b(PAD.LT);
      h.action = h.action || b(PAD.A);
      h.fire = h.fire || b(PAD.RT) || (h.aim && b(PAD.A));
      h.reload = h.reload || b(PAD.X);
      h.inventory = h.inventory || b(PAD.Y);
      h.quickturn = h.quickturn || b(PAD.LB) || b(PAD.RS);
      h.map = h.map || b(PAD.VIEW);
      h.pause = h.pause || b(PAD.MENU);
      h.tabL = h.tabL || b(PAD.LB);
      h.tabR = h.tabR || b(PAD.RB);
      accept = accept || b(PAD.A);
      cancel = cancel || b(PAD.B) || b(PAD.MENU);
      h.skip = h.skip || b(PAD.MENU);
    }

    // Touch
    const t = this.touch;
    if (t.x || t.y) {
      if (Math.abs(t.x) > 0.25) turn = Math.sign(t.x) * Math.min(1, (Math.abs(t.x) - 0.2) / 0.6);
      if (Math.abs(t.y) > 0.35) move = -Math.sign(t.y);
      h.left = h.left || t.x < -0.55; h.right = h.right || t.x > 0.55;
      h.up = h.up || t.y < -0.55; h.down = h.down || t.y > 0.55;
      if (t.y < -0.94) h.run = true;
    }
    for (const n of t.held) if (n in h) h[n] = true;
    for (const n of t.taps) { tapped.add(n); if (n === 'action') tapped.add('accept'); if (n === 'pause') tapped.add('cancel'); }

    h.accept = accept; h.cancel = cancel;

    this.edges.clear();
    for (const a of ACTIONS) if (h[a] && !this.prev[a]) this.edges.add(a);
    for (const a of tapped) this.edges.add(a);
    // key-repeat for menu navigation
    for (const a of ['up', 'down', 'left', 'right']) {
      if (h[a]) {
        this.repeat[a] = (this.repeat[a] || 0) + dt;
        if (this.repeat[a] > 0.42) { this.edges.add(a); this.repeat[a] = 0.3; }
      } else this.repeat[a] = 0;
    }
    this.prev = h;
    this.held = h;
    this.turn = Math.max(-1, Math.min(1, turn));
    this.move = Math.max(-1, Math.min(1, move));
    this.tapQueue.clear();
    t.taps.clear();
  }

  pressed(a) { return this.edges.has(a); }
  consume(a) { const had = this.edges.has(a); this.edges.delete(a); return had; }
  consumeAll() { this.edges.clear(); }

  rumble(strong = 0.5, weak = 0.5, ms = 150) {
    if (!this.vibration) return;
    if (this.device === 'pad') {
      const p = this.readPad();
      try { p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch (e) { /* unsupported */ }
    } else if (this.device === 'touch') {
      try { navigator.vibrate?.(Math.round(ms * strong)); } catch (e) { /* unsupported */ }
    }
  }
}
