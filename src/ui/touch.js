// On-screen controls for phones and tablets: a floating tank-control pad and buttons.
import { h } from './dom.js';

const BUTTONS = [
  // name, label, class, hold?
  ['action', 'ACT', 'act'],
  ['aim', 'AIM', 'aim'],
  ['fire', 'FIRE', 'fire'],
  ['reload', 'RELOAD', 'rel'],
  ['quickturn', '↺', 'qt'],
];

export class TouchControls {
  constructor(ui, game, root) {
    this.ui = ui; this.game = game; this.input = game.input;
    this.root = h('div', { class: 'touch' });
    root.append(this.root);
    this.build();
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this.enabled = !!coarse;
    this.state = '';
    const dev = game.input.onDevice;
    game.input.onDevice = (d) => { dev?.(d); this.enabled = d === 'touch' || (d !== 'kb' && d !== 'pad' && this.enabled); if (d === 'touch') this.enabled = true; if (d === 'kb' || d === 'pad') this.enabled = false; this.apply(true); };
    this.apply(true);
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
  }

  build() {
    // movement pad
    this.pad = h('div', { class: 'pad' }, h('i', { class: 'ring' }), h('i', { class: 'run', text: 'RUN' }), h('i', { class: 'nub' }), h('i', { class: 'a up', text: '▲' }), h('i', { class: 'a dn', text: '▼' }), h('i', { class: 'a lf', text: '◄' }), h('i', { class: 'a rt', text: '►' }));
    this.nub = this.pad.querySelector('.nub');
    this.bindStick(this.pad);
    this.btns = h('div', { class: 'btns' });
    for (const [name, label, cls] of BUTTONS) {
      const b = h('button', { class: `tb ${cls}`, type: 'button', text: label, 'data-n': name });
      this.bindButton(b, name);
      this.btns.append(b);
    }
    this.top = h('div', { class: 'ttop' });
    for (const [name, label, cls] of [['inventory', 'ITEMS', 'inv'], ['map', 'MAP', 'map'], ['pause', '☰', 'menu']]) {
      const b = h('button', { class: `tb sm ${cls}`, type: 'button', text: label });
      this.bindButton(b, name);
      this.top.append(b);
    }
    this.skip = h('button', { class: 'tb skip', type: 'button', text: 'SKIP ▶▶' });
    this.bindButton(this.skip, 'skip');
    this.root.append(this.pad, this.btns, this.top, this.skip);
  }

  bindButton(el, name) {
    const down = (e) => { e.preventDefault(); try { el.setPointerCapture?.(e.pointerId); } catch (err) { /* synthetic or stale pointer */ } el.classList.add('down'); this.input.touchPress(name); this.game.audio.unlock?.(); };
    const up = (e) => { e.preventDefault(); el.classList.remove('down'); this.input.touchRelease(name); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindStick(el) {
    let id = null, cx = 0, cy = 0, R = 60;
    const set = (e) => {
      let x = (e.clientX - cx) / R, y = (e.clientY - cy) / R;
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      this.input.touchStick(x, y);
      this.nub.style.transform = `translate(${x * R * 0.62}px, ${y * R * 0.62}px)`;
      el.classList.toggle('running', y < -0.94);
    };
    el.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId; try { el.setPointerCapture(id); } catch (err) { /* ignore */ }
      const r = el.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2; R = r.width / 2;
      el.classList.add('down');
      this.game.audio.unlock?.();
      set(e);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) { e.preventDefault(); set(e); } });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; this.input.touchStick(0, 0);
      this.nub.style.transform = ''; el.classList.remove('down', 'running');
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  update() {
    const g = this.game, ui = this.ui;
    const cut = g.director?.active;
    const aim = g.player && (g.player.state === 'aim' || g.player.state === 'attack' || g.player.state === 'reload');
    const armed = g.player?.def && !g.player.def.melee;
    const s = [this.enabled ? 'on' : 'off', g.playing ? 'play' : 'title', ui.modal ? 'modal' : '', cut ? 'cut' : '', aim ? 'aim' : '', armed ? 'armed' : '', g.transition ? 'trans' : ''].join(' ');
    if (s !== this.state) { this.state = s; this.apply(); }
  }

  apply() {
    const g = this.game, ui = this.ui;
    const cls = this.root.classList;
    const playing = g.playing && !ui.modal && !g.transition;
    cls.toggle('hidden', !this.enabled || !g.playing);
    cls.toggle('cut', !!g.director?.active);
    cls.toggle('menuopen', !!ui.modal);
    cls.toggle('inactive', !playing);
    const p = g.player;
    cls.toggle('aiming', !!p && (p.state === 'aim' || p.state === 'attack' || p.state === 'reload'));
    cls.toggle('armed', !!p?.def && !p.def.melee);
    document.getElementById('app')?.classList.toggle('touch-on', this.enabled);
  }
}
