// The DOM layer: window layout, HUD, the screen stack with keyboard / gamepad /
// pointer focus navigation, and the modal dialogs every system shares.
import { h, clear } from './dom.js';
import { SPEAKERS } from '../audio/voice.js';
import { ItemIcons } from './viewer.js';

/** Base class for every full-window screen. */
export class Screen {
  constructor(ui, cls = '') {
    this.ui = ui;
    this.game = ui.game;
    this.el = h('div', `screen ${cls}`);
    this.items = [];
    this.index = 0;
    this.dialog = false;
    this.result = undefined;
    this.promise = new Promise((res) => { this._res = res; });
  }

  /** Register something focusable. Returns the item. */
  focusable(el, { onAccept = null, onLeft = null, onRight = null, disabled = false, sfx = 'ui', tapSelect = false } = {}) {
    const item = { el, onAccept, onLeft, onRight, disabled, sfx };
    const i = this.items.length;
    this.items.push(item);
    el.classList.add('item');
    if (disabled) el.classList.add('disabled');
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !item.disabled) this.select(this.items.indexOf(item), false); });
    el.addEventListener('click', (e) => {
      const a = e.target.closest?.('.arrow');
      if (item.disabled) return;
      const was = this.index === this.items.indexOf(item) && el.classList.contains('sel');
      this.select(this.items.indexOf(item), false);
      if (tapSelect && this.ui.lastPointer !== 'mouse' && !was) return;
      if (a && el.contains(a)) { (a.dataset.d === '-1' ? item.onLeft : item.onRight)?.(); this.ui.game.sfx('ui', { gain: 0.5 }); return; }
      this.accept();
    });
    void i;
    return item;
  }

  button(label, onAccept, { parent = this.el, cls = '', disabled = false, sub = null } = {}) {
    const el = h('button', { class: `btn ${cls}`, type: 'button' }, h('span', { class: 'bl', text: label }), sub ? h('span', { class: 'bs', text: sub }) : null);
    parent.append(el);
    return this.focusable(el, { onAccept, disabled });
  }

  /** Option row with ‹ value › controls. */
  cycler(label, get, step, { parent = this.el, render = null, hint = null } = {}) {
    const val = h('span', { class: 'val' });
    const el = h('div', { class: 'row cyc' }, h('span', { class: 'rl', text: label }), h('span', { class: 'ctl' }, h('b', { class: 'arrow', 'data-d': '-1', text: '‹' }), val, h('b', { class: 'arrow', 'data-d': '1', text: '›' })));
    if (hint) el.title = hint;
    parent.append(el);
    const refresh = () => { val.textContent = render ? render(get()) : String(get()); };
    refresh();
    const it = this.focusable(el, { onLeft: () => { step(-1); refresh(); }, onRight: () => { step(1); refresh(); }, onAccept: () => { step(1); refresh(); } });
    it.refresh = refresh;
    return it;
  }

  select(i, scroll = true) {
    if (!this.items.length) return;
    i = Math.max(0, Math.min(this.items.length - 1, i));
    this.items[this.index]?.el.classList.remove('sel');
    this.index = i;
    const it = this.items[i];
    it.el.classList.add('sel');
    if (scroll) it.el.scrollIntoView?.({ block: 'nearest' });
    this.onSelect?.(it, i);
  }

  firstEnabled(from = 0, dir = 1) {
    for (let k = 0; k < this.items.length; k++) {
      const i = (from + k * dir + this.items.length * 4) % this.items.length;
      if (!this.items[i].disabled) return i;
    }
    return 0;
  }

  move(dir) {
    const n = this.items.length;
    if (!n) return;
    let i = this.index;
    for (let k = 0; k < n; k++) { i = (i + dir + n) % n; if (!this.items[i].disabled) break; }
    if (i !== this.index) { this.select(i); this.ui.game.sfx('ui', { gain: 0.35 }); }
  }

  accept() {
    const it = this.items[this.index];
    if (!it || it.disabled) { this.ui.game.sfx('deny', { gain: 0.5 }); return; }
    this.ui.game.sfx(it.sfx === 'ok' ? 'ok' : 'ok', { gain: 0.6 });
    it.onAccept?.();
  }

  /** Default list navigation. Override for grids and custom controls. */
  handle(input) {
    if (input.consume('up')) this.move(-1);
    else if (input.consume('down')) this.move(1);
    if (input.consume('left')) { const it = this.items[this.index]; if (it?.onLeft) { it.onLeft(); this.ui.game.sfx('ui', { gain: 0.4 }); } }
    else if (input.consume('right')) { const it = this.items[this.index]; if (it?.onRight) { it.onRight(); this.ui.game.sfx('ui', { gain: 0.4 }); } }
    if (input.consume('accept')) this.accept();
    else if (input.consume('cancel')) this.cancel();
  }

  cancel() { this.close(); }
  close(result) { this.ui.pop(this, result); }
  ready() { this.select(this.firstEnabled(0), false); }
}

// ============================================================================ dialogs
class MessageScreen extends Screen {
  constructor(ui, text) {
    super(ui, 'dialog-screen');
    this.dialog = true;
    this.text = text;
    this.shown = 0;
    this.body = h('div', { class: 'dtext' });
    this.more = h('div', { class: 'more', text: '▼' });
    this.box = h('div', { class: 'dialog', onclick: () => this.advance() }, this.body, this.more);
    this.el.append(this.box);
    this.t = 0;
    const g = ui.game;
    if (g.settings.voice.readNotes && g.voice.settings.mode !== 'off') g.voice.say('narrator', text);
  }
  advance() {
    if (this.shown < this.text.length) { this.shown = this.text.length; this.render(); } else { this.ui.game.voice.stop(); this.close(); }
  }
  render() { this.body.textContent = this.text.slice(0, Math.floor(this.shown)); this.more.style.visibility = this.shown >= this.text.length ? 'visible' : 'hidden'; }
  tick(dt) { if (this.shown < this.text.length) { this.shown = Math.min(this.text.length, this.shown + dt * 90); this.render(); } }
  handle(input) {
    if (input.consume('accept') || input.consume('cancel') || input.consume('fire')) this.advance();
  }
  ready() { this.render(); }
}

class AskScreen extends Screen {
  constructor(ui, text) {
    super(ui, 'dialog-screen');
    this.dialog = true;
    const row = h('div', { class: 'choices' });
    this.box = h('div', { class: 'dialog' }, h('div', { class: 'dtext', text }), row);
    this.el.append(this.box);
    this.button('YES', () => this.close(true), { parent: row });
    this.button('NO', () => this.close(false), { parent: row });
  }
  handle(input) {
    if (input.consume('left') || input.consume('up')) this.move(-1);
    else if (input.consume('right') || input.consume('down')) this.move(1);
    if (input.consume('accept')) this.accept();
    else if (input.consume('cancel')) this.close(false);
  }
}

// ================================================================================ UI
export class UI {
  constructor({ app, stage, overlay, menus }) {
    this.app = app; this.stage = stage; this.overlay = overlay; this.menus = menus;
    this.game = null;
    this.stack = [];
    this.renderOverride = null;
    this.registry = {};
    this.toasts = [];
    this.tutorialT = 0;
    this.portrait = false;
    this.buildHud();
    this.layout();
    window.addEventListener('pointerdown', (e) => { this.lastPointer = e.pointerType; }, true);
    window.addEventListener('resize', () => this.layout());
    window.addEventListener('orientationchange', () => setTimeout(() => this.layout(), 120));
    window.visualViewport?.addEventListener('resize', () => this.layout());
  }

  buildHud() {
    const o = this.overlay;
    this.letter = h('div', { class: 'letterbox' }, h('i'), h('i'));
    this.subs = h('div', { class: 'subs' });
    this.promptEl = h('div', { class: 'prompt' });
    this.toastEl = h('div', { class: 'toast' });
    this.tutEl = h('div', { class: 'tutorial' });
    this.ammoEl = h('div', { class: 'ammo' });
    this.grabEl = h('div', { class: 'grab' }, h('div', { class: 'gt', text: 'BREAK FREE — MASH ANY BUTTON' }), h('div', { class: 'gbar' }, h('i')));
    this.condEl = h('canvas', { class: 'cond', width: 120, height: 36 });
    this.hudRoot = h('div', { class: 'hud' }, this.condEl, this.ammoEl, this.promptEl, this.grabEl);
    o.append(this.letter, this.hudRoot, this.subs, this.toastEl, this.tutEl);
    this.hudRoot.style.display = 'none';
    this.grabEl.style.display = 'none';
    this.ecg = null;
  }

  get modal() {
    if (!this.stack.length) return null;
    return this.stack.every((s) => s.dialog) ? 'dialog' : 'menu';
  }

  get top() { return this.stack[this.stack.length - 1] || null; }

  get icons() { return (this._icons ||= new ItemIcons(this.game.renderer)); }

  applySettings(s) {
    this.app.style.setProperty('--touch-opacity', s.controls.touchOpacity);
    this.subsOn = s.subtitles;
  }

  // ---------------------------------------------------------------- layout
  layout() {
    const vv = window.visualViewport;
    const W = Math.floor(vv?.width || window.innerWidth), H = Math.floor(vv?.height || window.innerHeight);
    const portrait = H > W * 1.08;
    let sw, sh, sx, sy;
    if (portrait) { sw = W; sh = Math.round((W * 3) / 4); sx = 0; sy = Math.max(0, Math.min(14, H * 0.01)); }
    else { sh = H; sw = Math.round((H * 4) / 3); if (sw > W) { sw = W; sh = Math.round((W * 3) / 4); } sx = Math.round((W - sw) / 2); sy = Math.round((H - sh) / 2); }
    this.portrait = portrait;
    this.rect = { W, H, sw, sh, sx, sy };
    const a = this.app.style;
    a.setProperty('--W', `${W}px`); a.setProperty('--H', `${H}px`);
    a.setProperty('--sw', `${sw}px`); a.setProperty('--sh', `${sh}px`); a.setProperty('--sx', `${sx}px`); a.setProperty('--sy', `${sy}px`);
    this.app.classList.toggle('portrait', portrait);
    this.app.classList.toggle('landscape', !portrait);
    const menuFs = portrait ? Math.max(13, Math.min(21, W / 24)) : Math.max(12, Math.min(26, Math.min(W / 50, H / 28)));
    const hudFs = portrait ? Math.max(13, Math.min(20, W / 25)) : Math.max(11, Math.min(26, sh / 26));
    this.menus.style.fontSize = `${menuFs}px`;
    this.overlay.style.fontSize = `${hudFs}px`;
    this.onLayout?.(this.rect);
  }

  // ---------------------------------------------------------------- stack
  open(name, opts = {}) {
    const make = this.registry[name];
    if (!make) throw new Error(`No screen "${name}"`);
    return this.push(make(this, opts));
  }

  push(screen) {
    this.stack.push(screen);
    this.menus.append(screen.el);
    screen.el.classList.toggle('over', screen.dialog && this.stack.some((s) => !s.dialog));
    screen.ready?.();
    screen.onShow?.();
    this.refreshStack();
    this.game?.sfx('ui', { gain: 0.35 });
    return screen.promise;
  }

  pop(screen, result) {
    const i = this.stack.indexOf(screen);
    if (i < 0) return;
    this.stack.splice(i, 1);
    screen.onHide?.();
    screen.el.remove();
    screen.result = result;
    screen._res(result);
    this.refreshStack();
    if (!this.stack.length) { this.renderOverride = null; this.game?.input.consumeAll(); }
  }

  /** Everything beneath the topmost full screen is hidden; dialogs and pop-up menus are overlays. */
  refreshStack() {
    this.menus.classList.toggle('open', this.stack.length > 0);
    let covered = false;
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const s = this.stack[i];
      s.el.style.visibility = covered ? 'hidden' : '';
      if (!s.dialog && !s.overlay) covered = true;
    }
  }

  closeAll() { for (const s of [...this.stack].reverse()) { this.pop(s, undefined); } this.renderOverride = null; }

  msg(text) { return this.push(new MessageScreen(this, text)); }
  ask(text) { return this.push(new AskScreen(this, text)); }

  update(dt, input) {
    this.tickHud(dt);
    this.touch?.update();
    const top = this.top;
    if (!top) return;
    top.tick?.(dt);
    top.handle(input, dt);
  }

  showTitle() {
    this.closeAll();
    this.showHud(false);
    this.open('title');
  }

  // ---------------------------------------------------------------- HUD
  showHud(on) { this.hudRoot.style.display = on ? '' : 'none'; if (!on) { this.subtitle(null); this.letterbox(false); } }

  letterbox(on) { this.letter.classList.toggle('on', !!on); }

  subtitle(id, text) {
    clear(this.subs);
    if (!id || !text) { this.subs.classList.remove('on'); return; }
    const g = this.game;
    const show = this.subsOn !== false || g?.voice.settings.mode === 'off';
    if (!show) { this.subs.classList.remove('on'); return; }
    const sp = SPEAKERS[id];
    const name = sp?.name;
    this.subs.append(h('div', { class: 'sub' }, name ? h('span', { class: 'who', text: name, style: { color: sp.color } }) : null, h('span', { class: 'say', text })));
    this.subs.classList.add('on');
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('on'); void this.toastEl.offsetWidth; this.toastEl.classList.add('on');
    this.toastT = 3.2;
  }

  tutorial(text) {
    this.tutEl.textContent = text;
    this.tutEl.classList.add('on');
    this.tutorialT = Math.max(6, text.length / 14);
  }

  prompt(label) {
    if (label === this._prompt) return;
    this._prompt = label;
    const d = this.game?.input.device;
    const key = d === 'pad' ? 'A' : d === 'touch' ? 'ACT' : 'E';
    this.promptEl.innerHTML = '';
    if (label) this.promptEl.append(h('b', { text: key }), ` ${label}`);
    this.promptEl.classList.toggle('on', !!label);
  }

  grabHint(on) { this.grabEl.style.display = on ? '' : 'none'; }

  tickHud(dt) {
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.toastEl.classList.remove('on'); }
    if (this.tutorialT > 0) { this.tutorialT -= dt; if (this.tutorialT <= 0) this.tutEl.classList.remove('on'); }
    const g = this.game;
    if (!g?.playing || !g.player) return;
    const p = g.player;
    // grab meter
    if (p.state === 'grabbed') this.grabEl.querySelector('i').style.width = `${Math.min(100, p.meter * 100)}%`;
    // ammunition and condition, shown when relevant
    const def = p.def, armed = def && !def.melee;
    const recent = (this._shot = p.state === 'aim' || p.state === 'attack' || p.state === 'reload' ? 4 : Math.max(0, (this._shot || 0) - dt));
    const showAmmo = armed && recent > 0;
    this.ammoEl.classList.toggle('on', !!showAmmo);
    if (showAmmo) {
      const loaded = p.ammo, spare = g.inv.count(def.ammo);
      const txt = `${loaded} / ${spare}`;
      if (this._ammo !== txt) { this._ammo = txt; this.ammoEl.innerHTML = ''; this.ammoEl.append(h('span', { class: 'wn', text: g.state.equipped === 'pistol' ? 'KESTREL' : g.state.equipped === 'shotgun' ? 'WARDEN' : 'CONSTABLE' }), h('b', { text: txt })); }
    }
    const hurt = p.hp <= 66 || g.state.player.poison;
    this.condEl.classList.toggle('on', hurt);
    if (hurt) this.drawEcg(this.condEl, p.hp, g.state.player.poison, dt);
  }

  drawEcg(canvas, hp, poison, dt, e = (this.ecg ||= { x: 0, t: 0, trail: [] })) {
    const w = canvas.width, hgt = canvas.height, ctx = canvas.getContext('2d');
    const color = poison ? '#b266e8' : hp > 66 ? '#64e088' : hp > 33 ? '#e6c04a' : '#e24a3a';
    const speed = hp > 66 ? 0.9 : hp > 33 ? 1.3 : 2.0;
    e.t += dt * speed;
    const cycle = e.t % 1;
    const beat = (c) => (c < 0.1 ? Math.sin((c / 0.1) * Math.PI) * 0.12 : c > 0.3 && c < 0.34 ? -((c - 0.3) / 0.04) * 0.28 : c >= 0.34 && c < 0.4 ? -0.28 + ((c - 0.34) / 0.06) * 1.28 : c >= 0.4 && c < 0.46 ? 1 - ((c - 0.4) / 0.06) * 1.28 : c >= 0.46 && c < 0.5 ? -0.28 + ((c - 0.46) / 0.04) * 0.28 : c > 0.62 && c < 0.78 ? Math.sin(((c - 0.62) / 0.16) * Math.PI) * 0.18 : 0);
    const flat = hp <= 12 ? Math.random() * 0.1 : 0;
    e.trail.push(beat(cycle) + flat);
    if (e.trail.length > w / 2) e.trail.shift();
    ctx.clearRect(0, 0, w, hgt);
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.shadowColor = color; ctx.shadowBlur = 5;
    ctx.beginPath();
    e.trail.forEach((v, i) => { const x = (i / (w / 2)) * w, y = hgt * 0.62 - v * hgt * 0.5; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
  }
}
