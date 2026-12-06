// The four hands-on puzzles: the Records safe, Roe's balance, the plant-room
// valves and the morgue drawers.
import { h, svg, clear } from './dom.js';
import { Screen } from './ui.js';
import { SAFE_CODE, safeSolved, WEIGHTS, SCALE_TARGET, panSum, balanceSolved, turnValve, gaugesSolved, GAUGE_TARGET, DRAWERS } from '../game/puzzles.js';
import { clamp, damp } from '../core/util.js';

const NUMERALS = ['I', 'II', 'III'];

// ----------------------------------------------------------------------------- safe
class SafeScreen extends Screen {
  constructor(ui) {
    super(ui, 'puzzle-screen safe');
    this.digits = [0, 0, 0, 0];
    this.sel = 0;
    this.dials = [];
    const row = h('div', { class: 'dials' });
    for (let i = 0; i < 4; i++) {
      const up = h('button', { class: 'tri', type: 'button', text: '▲', onclick: () => { this.sel = i; this.spin(1); } });
      const dn = h('button', { class: 'tri', type: 'button', text: '▼', onclick: () => { this.sel = i; this.spin(-1); } });
      const num = h('div', { class: 'num', text: '0' });
      const col = h('div', { class: 'dial', onclick: () => { this.sel = i; this.refresh(); } }, up, num, dn);
      this.dials.push({ col, num });
      row.append(col);
    }
    this.msgEl = h('div', { class: 'pmsg', text: 'Four dials. Hours, then minutes.' });
    this.panel = h('div', { class: 'puzzle-panel' }, h('h3', { text: 'RECORDS SAFE' }), h('div', { class: 'plate' }, row), this.msgEl);
    this.el.append(this.panel);
    const actions = h('div', { class: 'choices' });
    this.panel.append(actions);
    this.button('TRY THE LATCH', () => this.attempt(), { parent: actions });
    this.button('STEP AWAY', () => this.close(null), { parent: actions });
    this.refresh();
    this.sync = true;
  }
  spin(d) {
    this.digits[this.sel] = (this.digits[this.sel] + d + 10) % 10;
    this.ui.game.sfx('dial', { gain: 0.6 });
    this.refresh();
  }
  refresh() {
    this.dials.forEach((d, i) => { d.num.textContent = this.digits[i]; d.col.classList.toggle('sel', i === this.sel); });
  }
  attempt() {
    const g = this.ui.game;
    if (safeSolved(this.digits)) { this.close([...this.digits]); return; }
    g.sfx('deny');
    this.msgEl.textContent = 'The latch does not give.';
    this.panel.classList.remove('shake'); void this.panel.offsetWidth; this.panel.classList.add('shake');
  }
  handle(input) {
    if (input.consume('left')) { this.sel = (this.sel + 3) % 4; this.refresh(); this.ui.game.sfx('ui', { gain: 0.3 }); }
    else if (input.consume('right')) { this.sel = (this.sel + 1) % 4; this.refresh(); this.ui.game.sfx('ui', { gain: 0.3 }); }
    else if (input.consume('up')) this.spin(1);
    else if (input.consume('down')) this.spin(-1);
    if (input.consume('accept')) this.attempt();
    else if (input.consume('cancel')) this.close(null);
  }
  cancel() { this.close(null); }
  ready() { }
}

// ----------------------------------------------------------------------------- balance
class BalanceScreen extends Screen {
  constructor(ui) {
    super(ui, 'puzzle-screen balance');
    this.picked = WEIGHTS.map(() => false);
    this.sel = 0;
    this.ang = 0;
    const S = svg('svg', { viewBox: '-100 -10 200 110', class: 'scale-svg' });
    this.beam = svg('line', { class: 'beam', x1: -60, y1: 0, x2: 60, y2: 0 });
    this.pivot = svg('polygon', { class: 'pivot', points: '0,0 -9,60 9,60' });
    this.chains = [svg('line', { class: 'chain' }), svg('line', { class: 'chain' }), svg('line', { class: 'chain' }), svg('line', { class: 'chain' })];
    this.panL = svg('g', { class: 'pan' }, svg('path', { d: 'M-24 0 Q0 16 24 0 Z' }), svg('text', { y: -5, 'text-anchor': 'middle', class: 'stamp' }, document.createTextNode(String(SCALE_TARGET))));
    this.panR = svg('g', { class: 'pan' }, svg('path', { d: 'M-24 0 Q0 16 24 0 Z' }));
    this.stack = svg('text', { y: -5, 'text-anchor': 'middle', class: 'stamp' });
    this.panR.append(this.stack);
    S.append(this.pivot, ...this.chains, this.beam, this.panL, this.panR, svg('circle', { cx: 0, cy: 0, r: 4, class: 'hub' }));
    const wr = h('div', { class: 'weights' });
    this.wEls = WEIGHTS.map((w, i) => {
      const el = h('button', { class: 'weight', type: 'button' }, h('b', { text: String(w) }));
      wr.append(el);
      this.focusable(el, { onAccept: () => { this.sel = i; this.toggle(i); }, tapSelect: false });
      return el;
    });
    this.msgEl = h('div', { class: 'pmsg', text: 'Give the empty pan their number.' });
    const actions = h('div', { class: 'choices' });
    this.panel = h('div', { class: 'puzzle-panel' }, h('h3', { text: "CHIEF ROE'S SCALE" }), S, wr, this.msgEl, actions);
    this.el.append(this.panel);
    this.button('LET IT SETTLE', () => this.attempt(), { parent: actions });
    this.button('STEP AWAY', () => this.close(null), { parent: actions });
    this.place(0);
  }
  toggle(i) { this.picked[i] = !this.picked[i]; this.ui.game.sfx('clink', { gain: 0.6 }); this.refresh(); }
  refresh() {
    this.wEls.forEach((el, i) => el.classList.toggle('on', this.picked[i]));
    this.stack.textContent = panSum(this.picked) ? String(panSum(this.picked)) : '';
    this.msgEl.textContent = panSum(this.picked) === 0 ? 'Give the empty pan their number.' : panSum(this.picked) < SCALE_TARGET ? 'The left pan sinks.' : panSum(this.picked) > SCALE_TARGET ? 'The right pan sinks.' : 'The pans hang level.';
  }
  attempt() {
    if (balanceSolved(this.picked)) this.close([...this.picked]);
    else { this.ui.game.sfx('deny'); this.msgEl.textContent = panSum(this.picked) ? 'Nothing unlatches. The beam is not level.' : 'The pan is empty.'; }
  }
  place(dt) {
    const target = clamp((panSum(this.picked) - SCALE_TARGET) * 2.2, -16, 16);
    this.ang = dt ? damp(this.ang, target, 5, dt) : target;
    const a = (this.ang * Math.PI) / 180, L = 60, drop = 30;
    const lx = -Math.cos(a) * L, ly = -Math.sin(a) * L, rx = Math.cos(a) * L, ry = Math.sin(a) * L;
    this.beam.setAttribute('x1', lx); this.beam.setAttribute('y1', ly); this.beam.setAttribute('x2', rx); this.beam.setAttribute('y2', ry);
    this.panL.setAttribute('transform', `translate(${lx} ${ly + drop})`);
    this.panR.setAttribute('transform', `translate(${rx} ${ry + drop})`);
    const set = (el, x1, y1, x2, y2) => { el.setAttribute('x1', x1); el.setAttribute('y1', y1); el.setAttribute('x2', x2); el.setAttribute('y2', y2); };
    set(this.chains[0], lx, ly, lx - 20, ly + drop); set(this.chains[1], lx, ly, lx + 20, ly + drop);
    set(this.chains[2], rx, ry, rx - 20, ry + drop); set(this.chains[3], rx, ry, rx + 20, ry + drop);
  }
  tick(dt) { this.place(dt); }
  handle(input) {
    if (input.consume('left')) this.move(-1); else if (input.consume('right')) this.move(1);
    else if (input.consume('up')) this.select(0); else if (input.consume('down')) this.select(WEIGHTS.length);
    if (input.consume('accept')) this.accept();
    else if (input.consume('cancel')) this.close(null);
  }
  cancel() { this.close(null); }
  ready() { this.select(0, false); this.refresh(); }
}

// ----------------------------------------------------------------------------- valves
class ValveScreen extends Screen {
  constructor(ui) {
    super(ui, 'puzzle-screen valves');
    const g = ui.game;
    this.state = g.state.puzzles;
    this.needles = [];
    this.shown = this.state.gauges.map((v) => v);
    const gauges = h('div', { class: 'gauges' });
    for (let i = 0; i < 3; i++) {
      const S = svg('svg', { viewBox: '-50 -50 100 80', class: 'gauge' });
      S.append(svg('circle', { r: 46, class: 'face' }));
      for (let k = 0; k < 4; k++) {
        const a = ((-120 + k * 80) * Math.PI) / 180;
        S.append(svg('line', { x1: Math.sin(a) * 36, y1: -Math.cos(a) * 36, x2: Math.sin(a) * 43, y2: -Math.cos(a) * 43, class: 'tick' }));
        S.append(svg('text', { x: Math.sin(a) * 28, y: -Math.cos(a) * 28 + 3, class: 'tl', 'text-anchor': 'middle' }, document.createTextNode(String(k))));
      }
      const needle = svg('line', { x1: 0, y1: 4, x2: 0, y2: -36, class: 'needle' });
      S.append(needle, svg('circle', { r: 4, class: 'hub' }), svg('text', { y: 24, class: 'gl', 'text-anchor': 'middle' }, document.createTextNode(NUMERALS[i])));
      this.needles.push(needle);
      gauges.append(S);
    }
    const wheels = h('div', { class: 'wheels' });
    this.wheelEls = ['A', 'B', 'C'].map((k) => {
      const el = h('button', { class: 'wheel', type: 'button' }, h('i'), h('b', { text: k }));
      wheels.append(el);
      this.focusable(el, { onAccept: () => this.turn(k) });
      return el;
    });
    const drain = h('button', { class: 'drain', type: 'button', text: 'DRAIN' });
    wheels.append(drain);
    this.focusable(drain, { onAccept: () => this.turn('drain') });
    this.light = h('div', { class: 'lamp', text: 'UNSTEADY' });
    this.msgEl = h('div', { class: 'pmsg', text: 'Wheel A feeds I and II. B feeds II and III. C feeds III and I.' });
    const actions = h('div', { class: 'choices' });
    this.panel = h('div', { class: 'puzzle-panel' }, h('h3', { text: 'MANIFOLD PRESSURE' }), gauges, this.light, wheels, this.msgEl, actions);
    this.el.append(this.panel);
    this.button('LEAVE THE VALVES', () => this.close(true), { parent: actions });
    this.place(0, true);
  }
  turn(w) {
    const g = this.ui.game;
    this.state.gauges = turnValve(this.state.gauges, w);
    g.sfx(w === 'drain' ? 'steam' : 'valve', { gain: 0.8 });
    this.msgEl.textContent = w === 'drain' ? 'The drain handle dumps the lines. Everything falls to nought.' : `Wheel ${w} turns, groaning.`;
    this.light.textContent = gaugesSolved(this.state.gauges) ? 'STEADY' : 'UNSTEADY';
    this.light.classList.toggle('ok', gaugesSolved(this.state.gauges));
  }
  place(dt, snap) {
    this.needles.forEach((n, i) => {
      this.shown[i] = snap ? this.state.gauges[i] : damp(this.shown[i], this.state.gauges[i], 7, dt);
      n.setAttribute('transform', `rotate(${-120 + this.shown[i] * 80})`);
    });
    const ok = gaugesSolved(this.state.gauges);
    this.light.textContent = ok ? 'STEADY' : 'UNSTEADY';
    this.light.classList.toggle('ok', ok);
  }
  tick(dt) { this.place(dt); }
  handle(input) {
    if (input.consume('left')) this.move(-1); else if (input.consume('right')) this.move(1);
    if (input.consume('accept')) this.accept(); else if (input.consume('cancel')) this.close(true);
  }
  cancel() { this.close(true); }
  ready() { this.select(0, false); }
}

// ----------------------------------------------------------------------------- drawers
class DrawerScreen extends Screen {
  constructor(ui) {
    super(ui, 'puzzle-screen p-drawers');
    const g = ui.game, open = g.state.puzzles.drawers;
    const grid = h('div', { class: 'drawers' });
    for (const d of DRAWERS) {
      const el = h('button', { class: `drawer ${open[d.n] ? 'opened' : ''}`, type: 'button' }, h('b', { text: String(d.n) }), h('span', { class: 'tag', text: d.tag }), open[d.n] ? h('span', { class: 'ot', text: 'OPENED' }) : null);
      grid.append(el);
      this.focusable(el, { onAccept: () => this.close(d.n) });
    }
    this.panel = h('div', { class: 'puzzle-panel' }, h('h3', { text: 'COLD DRAWERS' }), grid, h('div', { class: 'pmsg', text: 'Twelve drawers. Read the tags before you pull.' }));
    this.el.append(this.panel);
    this.button('STEP AWAY', () => this.close(null), { parent: this.panel });
  }
  handle(input) {
    const n = this.items.length - 1; // last item is the cancel button
    if (input.consume('left')) { if (this.index < n && this.index % 4 > 0) this.select(this.index - 1); }
    else if (input.consume('right')) { if (this.index < n && this.index % 4 < 3) this.select(this.index + 1); }
    else if (input.consume('up')) { this.select(this.index === n ? 9 : Math.max(0, this.index - 4)); }
    else if (input.consume('down')) { this.select(this.index >= 8 && this.index < n ? n : this.index === n ? n : this.index + 4); }
    if (input.consume('accept')) this.accept(); else if (input.consume('cancel')) this.close(null);
  }
  cancel() { this.close(null); }
  ready() { this.select(0, false); }
}

export function registerPuzzles(ui) {
  const makers = { safe: SafeScreen, balance: BalanceScreen, valves: ValveScreen, drawers: DrawerScreen };
  ui.openPuzzle = (name) => ui.push(new makers[name](ui));
  void SAFE_CODE; void GAUGE_TARGET; void clear;
}
