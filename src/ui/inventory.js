// Inventory (items / files / map), 3D examine, the storage box, pickups and the
// document reader with read-aloud.
import { h, svg, clear } from './dom.js';
import { Screen } from './ui.js';
import { Viewer } from './viewer.js';
import { ITEMS, WEAPONS, DIFFICULTY, itemName, itemWidth } from '../game/data.js';
import { Box } from '../game/inventory.js';
import { DOCS } from '../game/docs.js';
import { ROOMS } from '../world/rooms/index.js';
import { clamp } from '../core/util.js';

const KIND = { weapon: 'WEAPON', ammo: 'AMMUNITION', material: 'MATERIAL', heal: 'MEDICAL', key: 'KEY ITEM', upgrade: 'EQUIPMENT', map: 'DOCUMENT' };
const COND = (hp, poison) => (poison ? ['POISON', 'poison'] : hp > 66 ? ['FINE', 'fine'] : hp > 33 ? ['CAUTION', 'caution'] : ['DANGER', 'danger']);

const qtyLabel = (item) => {
  const def = ITEMS[item.id];
  if (WEAPONS[item.id]) return WEAPONS[item.id].melee ? '' : String(item.qty);
  return def.stack || item.qty > 1 ? String(item.qty) : '';
};

function describe(game, item) {
  const def = ITEMS[item.id], wp = WEAPONS[item.id];
  const lines = [];
  if (wp && !wp.melee) lines.push(`Loaded: ${item.qty} / ${wp.mag}   ·   Spare ${itemName(wp.ammo)}: ${game.inv.count(wp.ammo)}`);
  if (def.kind === 'heal') lines.push(def.full ? 'Restores full health.' : def.heal ? `Restores ${def.heal} health.` : 'Cures poison.');
  return lines;
}

// ----------------------------------------------------------------------------- shared grid drawing
function drawGrid(ui, container, inv, { cols, size, grid, cursor, src = null, equipped = null }) {
  clear(container);
  container.style.setProperty('--cols', cols);
  const units = new Array(size).fill(null);
  for (let i = 0; i < size; i++) {
    const it = grid[i];
    if (it && it.at !== i) { units[i] = units[it.at]; continue; }
    const el = h('div', { class: 'cell', 'data-i': i });
    if (it) {
      const w = itemWidth(it.id);
      el.classList.add('has');
      if (w > 1) { el.style.gridColumn = `span ${w}`; el.classList.add('wide'); }
      el.append(h('img', { class: 'ico', src: ui.icons.get(it.id), alt: itemName(it.id), draggable: 'false' }));
      const q = qtyLabel(it);
      if (q) el.append(h('span', { class: `q${WEAPONS[it.id] && it.qty === 0 ? ' empty' : ''}`, text: q }));
      if (equipped === it.id) el.append(h('span', { class: 'eq', text: 'E' }));
      if (src === it) el.classList.add('src');
    }
    units[i] = el;
    container.append(el);
  }
  units[cursor]?.classList.add('cur');
  return units;
}

// ----------------------------------------------------------------------------- context menu
class ContextMenu extends Screen {
  constructor(ui, { title, options }) {
    super(ui, 'ctx-screen');
    this.overlay = true;
    const box = h('div', { class: 'ctx' }, h('div', { class: 'ct', text: title }));
    this.el.append(box);
    for (const o of options) this.button(o.label, () => this.close(o.id), { parent: box, disabled: o.disabled });
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.cancel(); });
  }
  cancel() { this.close(null); }
}

// ----------------------------------------------------------------------------- examine
class ExamineScreen extends Screen {
  constructor(ui, item) {
    super(ui, 'examine-screen');
    const g = ui.game, def = ITEMS[item.id];
    this.viewer = new Viewer(g).setItem(item.id);
    this.surface = h('div', { class: 'viewport' });
    this.panel = h('div', { class: 'examine-panel' },
      h('h3', { text: def.name.toUpperCase() }),
      h('div', { class: 'kind', text: KIND[def.kind] || '' }),
      h('p', { text: def.desc }),
      ...describe(g, item).map((t) => h('p', { class: 'meta', text: t })),
      h('div', { class: 'hint', text: 'Drag or use the stick to turn it over · wheel to zoom · any button to put it away' }));
    this.el.append(this.surface, this.panel);
    this.viewer.bind(this.surface);
    const back = h('button', { class: 'back', type: 'button', text: '✕', onclick: () => this.close() });
    this.el.append(back);
  }
  onShow() { this.ui.renderOverride = (dt) => this.viewer.render(dt, this.ui.game.input); }
  onHide() { this.ui.renderOverride = this.prevOverride || null; this.viewer.dispose(); }
  handle(input) {
    if (input.consume('cancel') || input.consume('accept') || input.consume('inventory')) this.close();
  }
}

// ----------------------------------------------------------------------------- inventory
export class InventoryScreen extends Screen {
  constructor(ui, { tab = 'items' } = {}) {
    super(ui, 'inv-screen');
    this.g = ui.game;
    this.tab = tab;
    this.cell = 0;
    this.mode = 'browse';
    this.src = null;
    this.fileIdx = 0;
    this.floorIdx = 0;
    this.ecg = { x: 0, t: 0, trail: [] };
    this.tabEls = {};
    const tabs = h('header', { class: 'tabs' });
    for (const [id, label] of [['items', 'ITEMS'], ['files', 'FILES'], ['map', 'MAP']]) {
      this.tabEls[id] = h('button', { class: 'tab', type: 'button', text: label, onclick: () => this.setTab(id) });
      tabs.append(this.tabEls[id]);
    }
    this.cond = h('span', { class: 'cond-txt' });
    tabs.append(h('span', { class: 'grow' }), this.cond);
    this.body = h('div', { class: 'inv-body' });
    this.statusEl = h('div', { class: 'status-line' });
    this.hintEl = h('div', { class: 'hint' });
    this.el.append(tabs, this.body, this.statusEl, this.hintEl);
    const back = h('button', { class: 'back', type: 'button', text: '✕', onclick: () => this.close() });
    this.el.append(back);
    this.el.addEventListener('pointerdown', () => { this._ptr = true; }, true);
  }

  onShow() { this.build(); }
  ready() { }

  setTab(t) {
    if (t === this.tab) return;
    this.tab = t; this.mode = 'browse'; this.src = null;
    this.g.sfx('ui', { gain: 0.5 });
    this.build();
  }

  say(text, bad = false) { this.statusEl.textContent = text || ''; this.statusEl.classList.toggle('bad', bad); }

  build() {
    for (const [id, el] of Object.entries(this.tabEls)) el.classList.toggle('on', id === this.tab);
    clear(this.body);
    this.body.className = `inv-body tab-${this.tab}`;
    if (this.tab === 'items') this.buildItems(); else if (this.tab === 'files') this.buildFiles(); else this.buildMap();
    this.refreshHint();
  }

  refreshHint() {
    const d = this.g.input.device;
    const k = d === 'pad' ? ['A', 'B', 'LB/RB'] : d === 'touch' ? ['Tap', '✕', 'Tabs'] : ['Enter', 'Esc', 'Z / C'];
    const base = `${k[0]} select · ${k[1]} close · ${k[2]} switch tab`;
    this.hintEl.textContent = this.mode === 'combine' ? 'Choose the item to combine with · cancel to stop' : this.mode === 'move' ? 'Choose a new slot · cancel to stop' : base;
  }

  // ---------------------------------------------------------------- items tab
  buildItems() {
    const g = this.g;
    this.statusBox = h('div', { class: 'status-box' });
    this.ecgCanvas = h('canvas', { class: 'ecg', width: 220, height: 56 });
    this.weaponLine = h('div', { class: 'wline' });
    this.gridEl = h('div', { class: 'grid' });
    this.descEl = h('div', { class: 'desc' });
    this.statusBox.append(this.ecgCanvas, this.weaponLine);
    this.body.append(h('div', { class: 'col-left' }, this.statusBox, this.gridEl), this.descEl);
    this.gridEl.addEventListener('click', (e) => {
      const c = e.target.closest('.cell');
      if (!c) return;
      const i = +c.dataset.i, same = this.cell === this.owner(i);
      this.cell = this.owner(i);
      this.drawItems();
      if (same || this.ui.lastPointer === 'mouse') this.activate();
    });
    this.gridEl.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const c = e.target.closest('.cell');
      if (c && this.cell !== this.owner(+c.dataset.i)) { this.cell = this.owner(+c.dataset.i); this.drawItems(true); }
    });
    this.drawItems();
  }

  owner(i) { const it = this.g.inv.grid()[i]; return it ? it.at : i; }

  drawItems(light = false) {
    const g = this.g, inv = g.inv;
    this.units = drawGrid(this.ui, this.gridEl, inv, { cols: inv.cols, size: inv.size, grid: inv.grid(), cursor: this.cell, src: this.src, equipped: g.state.equipped });
    const item = inv.grid()[this.cell];
    clear(this.descEl);
    if (item) {
      const def = ITEMS[item.id];
      this.descEl.append(
        h('img', { class: 'big-ico', src: this.ui.icons.get(item.id), alt: '', draggable: 'false' }),
        h('h3', { text: def.name.toUpperCase() }),
        h('div', { class: 'kind', text: KIND[def.kind] || '' }),
        h('p', { text: def.desc }),
        ...describe(g, item).map((t) => h('p', { class: 'meta', text: t })));
    } else this.descEl.append(h('p', { class: 'meta', text: `${inv.freeCells()} of ${inv.size} slots free.` }));
    const [lbl, cls] = COND(g.player.hp, g.state.player.poison);
    this.cond.textContent = lbl; this.cond.className = `cond-txt ${cls}`;
    const wp = WEAPONS[g.state.equipped];
    this.weaponLine.textContent = `${itemName(g.state.equipped)}${wp && !wp.melee ? `  ${g.player.ammo} / ${g.inv.count(wp.ammo)}` : ''}`;
    this.refreshHint();
    void light;
  }

  activate() {
    const g = this.g, inv = g.inv;
    const item = inv.grid()[this.cell];
    if (this.mode === 'move') {
      if (!this.src) { this.mode = 'browse'; return; }
      if (inv.move(this.src, this.cell)) { g.sfx('item', { gain: 0.5 }); this.say(''); } else { g.sfx('deny'); this.say('It will not fit there.', true); return; }
      this.mode = 'browse'; this.src = null; this.drawItems();
      return;
    }
    if (this.mode === 'combine') {
      if (!item) return;
      if (item === this.src) { this.mode = 'browse'; this.src = null; this.say(''); this.drawItems(); return; }
      const r = inv.combine(this.src, item);
      g.sfx(r.ok ? (r.sfx || 'item') : 'deny');
      this.say(r.msg, !r.ok);
      if (r.ok) { this.mode = 'browse'; this.src = null; this.cell = r.result?.at ?? this.cell; }
      this.drawItems();
      return;
    }
    if (!item) return;
    this.openMenu(item);
  }

  async openMenu(item) {
    const g = this.g, def = ITEMS[item.id], wp = WEAPONS[item.id];
    const opts = [];
    if (wp) {
      if (g.state.equipped !== item.id) opts.push({ id: 'use', label: 'EQUIP' });
      if (!wp.melee) opts.push({ id: 'load', label: 'LOAD', disabled: item.qty >= wp.mag || !g.inv.has(wp.ammo) });
    } else if (def.kind === 'heal') opts.push({ id: 'use', label: 'USE' });
    opts.push({ id: 'examine', label: 'EXAMINE' });
    if (item.id !== 'knife') opts.push({ id: 'combine', label: 'COMBINE' });
    opts.push({ id: 'move', label: 'MOVE' });
    if (!['key', 'upgrade', 'weapon'].includes(def.kind) && item.id !== 'tape') opts.push({ id: 'drop', label: 'DISCARD' });
    const pick = await this.ui.push(new ContextMenu(this.ui, { title: def.name.toUpperCase(), options: opts }));
    if (!pick || !this.ui.stack.includes(this)) return;
    const inv = g.inv;
    switch (pick) {
      case 'use': {
        const r = g.useItem(item);
        if (r.sfx) g.sfx(r.sfx);
        this.say(r.msg, !r.ok);
        if (r.ok && def.kind === 'heal') g.state.stats.heals++;
        if (r.close) { this.close(); return; }
        break;
      }
      case 'load': {
        let said = '';
        for (const a of inv.items.filter((i) => i.id === wp.ammo)) { if (item.qty >= wp.mag) break; const r = inv.combine(item, a); if (r.ok) { said = r.msg; g.sfx('reload'); } }
        this.say(said || 'It is already fully loaded.', !said);
        break;
      }
      case 'examine': await this.ui.push(new ExamineScreen(this.ui, item)); break;
      case 'combine': this.mode = 'combine'; this.src = item; this.say(`Combine the ${def.name} with…`); break;
      case 'move': this.mode = 'move'; this.src = item; this.say('Move it where?'); break;
      case 'drop':
        if (await this.ui.ask(`Throw away the ${def.name}${item.qty > 1 ? ` (×${item.qty})` : ''}?`)) { inv.removeItem(item); this.say(`Discarded the ${def.name}.`); g.sfx('deny', { gain: 0.5 }); }
        break;
      default: break;
    }
    this.drawItems();
  }

  // ---------------------------------------------------------------- files tab
  buildFiles() {
    const files = this.g.state.files;
    this.fileList = h('div', { class: 'file-list' });
    this.filePrev = h('div', { class: 'file-prev' });
    this.body.append(this.fileList, this.filePrev);
    this.fileEls = [];
    if (!files.length) { this.fileList.append(h('p', { class: 'meta', text: 'No documents collected yet.' })); return; }
    files.forEach((id, i) => {
      const d = DOCS[id];
      const el = h('button', { class: 'file', type: 'button' }, h('span', { class: 'fi', text: '▤' }), h('span', { text: d.title }));
      el.addEventListener('click', () => { const was = this.fileIdx === i; this.fileIdx = i; this.drawFiles(); if (was || this.ui.lastPointer === 'mouse') this.openFile(); });
      el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && this.fileIdx !== i) { this.fileIdx = i; this.drawFiles(); } });
      this.fileList.append(el);
      this.fileEls.push(el);
    });
    this.fileIdx = clamp(this.fileIdx, 0, files.length - 1);
    this.drawFiles();
  }

  drawFiles() {
    this.fileEls.forEach((el, i) => el.classList.toggle('cur', i === this.fileIdx));
    this.fileEls[this.fileIdx]?.scrollIntoView?.({ block: 'nearest' });
    const id = this.g.state.files[this.fileIdx];
    clear(this.filePrev);
    if (id) {
      const d = DOCS[id];
      this.filePrev.append(h('h3', { text: d.title.toUpperCase() }), h('p', { class: `snip paper-${d.paper}`, text: `${d.pages[0].replace(/\n+/g, ' ').slice(0, 220)}…` }), h('p', { class: 'meta', text: `${d.pages.length} page${d.pages.length > 1 ? 's' : ''}` }));
    }
  }

  async openFile() {
    const id = this.g.state.files[this.fileIdx];
    if (id) await this.ui.readDoc(id, { reread: true });
  }

  // ---------------------------------------------------------------- map tab
  buildMap() {
    const g = this.g, rooms = Object.values(ROOMS);
    const hasMap = !!g.state.flags.hasMap;
    const floors = ['B1', '1F', '2F', '3F', 'RF'].filter((f) => rooms.some((r) => r.map?.floor === f));
    this.floors = floors;
    const cur = rooms.find((r) => r.id === g.room?.id);
    if (!this._floorSet) { this.floorIdx = Math.max(0, floors.indexOf(cur?.map?.floor || '1F')); this._floorSet = true; }
    const floor = floors[this.floorIdx];
    const sel = h('div', { class: 'floors' }, floors.map((f, i) => h('button', { class: `fl ${i === this.floorIdx ? 'on' : ''}`, type: 'button', text: f, onclick: () => { this.floorIdx = i; this.build(); } })));
    const S = svg('svg', { viewBox: '0 0 100 100', class: 'map-svg', preserveAspectRatio: 'xMidYMid meet' });
    S.append(svg('rect', { x: 1, y: 1, width: 98, height: 98, class: 'map-frame' }));
    let shown = 0;
    for (const r of rooms) {
      if (r.map?.floor !== floor) continue;
      const seen = !!g.state.visited[r.id] || g.room?.id === r.id;
      if (!seen && !hasMap) continue;
      shown++;
      const [x, y, w, hh] = r.map.rect;
      const isCur = g.room?.id === r.id;
      S.append(svg('rect', { x, y, width: w, height: hh, class: `rm ${seen ? 'seen' : 'unseen'} ${isCur ? 'cur' : ''}` }));
      S.append(svg('text', { x: x + w / 2, y: y + hh / 2 + 1.5, class: 'rl', 'text-anchor': 'middle' }, document.createTextNode(seen || hasMap ? r.map.label : '?')));
      if (isCur) S.append(svg('circle', { cx: x + w / 2, cy: y + hh / 2 - 5, r: 2.2, class: 'you' }));
    }
    if (!shown) S.append(svg('text', { x: 50, y: 50, class: 'rl', 'text-anchor': 'middle' }, document.createTextNode('NOTHING CHARTED')));
    this.body.append(h('div', { class: 'map-wrap' }, S), sel);
    this.say(hasMap ? 'Floor plan of Vesper Hall.' : 'Only places you have been are charted. A floor plan would fill in the rest.');
  }

  // ---------------------------------------------------------------- input
  tick(dt) {
    if (this.tab === 'items' && this.ecgCanvas) this.ui.drawEcg(this.ecgCanvas, this.g.player.hp, this.g.state.player.poison, dt, this.ecg);
  }

  handle(input) {
    const tabs = ['items', 'files', 'map'];
    const i = tabs.indexOf(this.tab);
    if (input.consume('tabL')) { this.setTab(tabs[(i + 2) % 3]); return; }
    if (input.consume('tabR')) { this.setTab(tabs[(i + 1) % 3]); return; }
    const inv = input.consume('inventory'), map = input.consume('map');
    if (input.consume('cancel')) {
      input.consume('inventory'); input.consume('map');
      if (this.mode !== 'browse') { this.mode = 'browse'; this.src = null; this.say(''); this.drawItems(); this.g.sfx('ui', { gain: 0.4 }); return; }
      this.close(); return;
    }
    if (inv) { if (this.tab === 'items' && this.mode === 'browse') this.close(); else this.setTab('items'); return; }
    if (map) { if (this.tab === 'map') this.close(); else this.setTab('map'); return; }

    if (this.tab === 'items') {
      const iv = this.g.inv, cols = iv.cols, size = iv.size;
      let c = this.cell, dir = 0;
      if (input.consume('left')) dir = -1; else if (input.consume('right')) dir = 1; else if (input.consume('up')) dir = -cols; else if (input.consume('down')) dir = cols;
      if (dir) {
        const row = Math.floor(c / cols);
        let n = c + dir;
        if (Math.abs(dir) === 1) { n = clamp(n, row * cols, row * cols + cols - 1); }
        else n = (n + size) % size;
        // stepping horizontally should skip over the second half of a wide item
        if (Math.abs(dir) === 1) { const grid = iv.grid(); const it = grid[n]; if (it && it.at !== n) n = dir > 0 ? Math.min(row * cols + cols - 1, n + 1) : it.at; }
        const o = this.owner(n);
        if (o !== this.cell) { this.cell = o; this.g.sfx('ui', { gain: 0.3 }); this.drawItems(); }
      }
      if (input.consume('accept')) this.activate();
    } else if (this.tab === 'files') {
      const n = this.g.state.files.length;
      if (n) {
        if (input.consume('up')) { this.fileIdx = (this.fileIdx + n - 1) % n; this.drawFiles(); this.g.sfx('ui', { gain: 0.3 }); }
        if (input.consume('down')) { this.fileIdx = (this.fileIdx + 1) % n; this.drawFiles(); this.g.sfx('ui', { gain: 0.3 }); }
        if (input.consume('accept')) this.openFile();
      }
    } else {
      const n = this.floors.length;
      let d = 0;
      if (input.consume('up') || input.consume('right')) d = 1; else if (input.consume('down') || input.consume('left')) d = -1;
      if (d) { this.floorIdx = clamp(this.floorIdx + d, 0, n - 1); this.build(); this.g.sfx('ui', { gain: 0.3 }); }
    }
  }

  onHide() { this._floorSet = false; this.ui.renderOverride = null; }
}

// ----------------------------------------------------------------------------- storage box
export class BoxScreen extends Screen {
  constructor(ui) {
    super(ui, 'inv-screen box-screen');
    this.g = ui.game;
    this.pane = 'bag'; this.bi = 0; this.xi = 0;
    this.el.append(h('header', { class: 'tabs' }, h('span', { class: 'tab on', text: 'ITEM BOX' }), h('span', { class: 'grow' })));
    this.bagEl = h('div', { class: 'grid' });
    this.boxEl = h('div', { class: 'grid boxgrid' });
    this.descEl = h('div', { class: 'desc' });
    this.body = h('div', { class: 'inv-body tab-box' }, h('div', { class: 'col-left' }, h('div', { class: 'sub-h', text: 'CARRIED' }), this.bagEl), h('div', { class: 'col-mid' }, h('div', { class: 'sub-h', text: 'STORED' }), this.boxEl), this.descEl);
    this.statusEl = h('div', { class: 'status-line' });
    this.hintEl = h('div', { class: 'hint', text: 'Select a carried item to store it · select a stored item to take it out' });
    this.el.append(this.body, this.statusEl, this.hintEl);
    this.el.append(h('button', { class: 'back', type: 'button', text: '✕', onclick: () => this.close() }));
    const click = (pane) => (e) => {
      const c = e.target.closest('.cell'); if (!c) return;
      const i = +c.dataset.i;
      const same = this.pane === pane && (pane === 'bag' ? this.bi === this.bagOwner(i) : this.xi === i);
      this.pane = pane; if (pane === 'bag') this.bi = this.bagOwner(i); else this.xi = i;
      this.draw();
      if (same || this.ui.lastPointer === 'mouse') this.activate();
    };
    this.bagEl.addEventListener('click', click('bag'));
    this.boxEl.addEventListener('click', click('box'));
  }
  bagOwner(i) { const it = this.g.inv.grid()[i]; return it ? it.at : i; }
  onShow() { this.draw(); this.g.sfx('drawer', { gain: 0.6 }); }

  draw() {
    const g = this.g, inv = g.inv, box = g.state.box;
    drawGrid(this.ui, this.bagEl, inv, { cols: inv.cols, size: inv.size, grid: inv.grid(), cursor: this.pane === 'bag' ? this.bi : -1, equipped: g.state.equipped });
    // the box as a 6-wide grid of stacks
    clear(this.boxEl); this.boxEl.style.setProperty('--cols', 6);
    for (let i = 0; i < Box.capacity; i++) {
      const b = box[i];
      const el = h('div', { class: `cell ${b ? 'has' : ''} ${this.pane === 'box' && this.xi === i ? 'cur' : ''}`, 'data-i': i });
      if (b) { el.append(h('img', { class: 'ico', src: this.ui.icons.get(b.id), alt: itemName(b.id), draggable: 'false' })); const q = ITEMS[b.id].stack || b.qty > 1 ? b.qty : (WEAPONS[b.id] && !WEAPONS[b.id].melee ? b.qty : ''); if (q !== '') el.append(h('span', { class: 'q', text: String(q) })); }
      this.boxEl.append(el);
    }
    const cur = this.pane === 'bag' ? inv.grid()[this.bi] : box[this.xi];
    clear(this.descEl);
    if (cur) { const def = ITEMS[cur.id]; this.descEl.append(h('img', { class: 'big-ico', src: this.ui.icons.get(cur.id), alt: '', draggable: 'false' }), h('h3', { text: def.name.toUpperCase() }), h('div', { class: 'kind', text: KIND[def.kind] || '' }), h('p', { text: def.desc })); }
    else this.descEl.append(h('p', { class: 'meta', text: this.pane === 'bag' ? `${inv.freeCells()} slots free.` : `${box.length} / ${Box.capacity} stored.` }));
    this.boxEl.querySelector('.cur')?.scrollIntoView?.({ block: 'nearest' });
  }

  say(t, bad) { this.statusEl.textContent = t; this.statusEl.classList.toggle('bad', !!bad); }

  activate() {
    const g = this.g, inv = g.inv, box = g.state.box;
    if (this.pane === 'bag') {
      const it = inv.grid()[this.bi];
      if (!it) return;
      if (it.id === 'knife') { g.sfx('deny'); this.say('You are not leaving the knife behind.', true); return; }
      if (g.state.equipped === it.id && !WEAPONS[it.id]?.melee) g.player.equip('knife');
      if (Box.store(box, inv, it)) { g.sfx('item'); this.say(`Stored the ${itemName(it.id)}.`); } else { g.sfx('deny'); this.say('The box is full.', true); }
    } else {
      const b = box[this.xi];
      if (!b) return;
      const id = b.id;
      if (Box.take(box, inv, this.xi)) { g.sfx('item'); this.say(`Took the ${itemName(id)}.`); } else { g.sfx('deny'); this.say('Your bag is full.', true); }
    }
    this.draw();
  }

  handle(input) {
    if (input.consume('cancel') || input.consume('inventory')) { input.consume('cancel'); this.close(); return; }
    const g = this.g, inv = g.inv;
    let d = 0;
    if (input.consume('left')) d = -1; else if (input.consume('right')) d = 1; else if (input.consume('up')) d = -2; else if (input.consume('down')) d = 2;
    if (d) {
      g.sfx('ui', { gain: 0.3 });
      if (this.pane === 'bag') {
        const cols = inv.cols, row = Math.floor(this.bi / cols), col = this.bi % cols;
        if (d === -1 && col > 0) this.bi = this.bagOwner(this.bi - 1);
        else if (d === 1) { const grid = inv.grid(), it = grid[this.bi], w = it ? itemWidth(it.id) : 1; if (this.bi % cols + w < cols) this.bi = this.bagOwner(this.bi + w); else { this.pane = 'box'; this.xi = Math.min(Box.capacity - 1, row * 6); } }
        else if (d === -2) this.bi = this.bagOwner((this.bi - cols + inv.size) % inv.size);
        else if (d === 2) this.bi = this.bagOwner((this.bi + cols) % inv.size);
      } else {
        const col = this.xi % 6, row = Math.floor(this.xi / 6);
        if (d === -1) { if (col > 0) this.xi--; else { this.pane = 'bag'; this.bi = this.bagOwner(Math.min(inv.size - 1, Math.min(row, inv.rows - 1) * inv.cols + inv.cols - 1)); } }
        else if (d === 1) this.xi = Math.min(Box.capacity - 1, this.xi + (col < 5 ? 1 : 0));
        else if (d === -2) this.xi = (this.xi - 6 + Box.capacity) % Box.capacity;
        else this.xi = (this.xi + 6) % Box.capacity;
      }
      this.draw();
    }
    if (input.consume('accept')) this.activate();
  }
}

// ----------------------------------------------------------------------------- pickup
class PickupScreen extends Screen {
  constructor(ui, id, qty) {
    super(ui, 'pickup-screen');
    const g = ui.game, def = ITEMS[id];
    this.viewer = new Viewer(g).setItem(id);
    this.surface = h('div', { class: 'viewport' });
    this.viewer.bind(this.surface);
    const row = h('div', { class: 'choices' });
    this.panel = h('div', { class: 'pickup-panel' },
      h('h3', { text: `${def.name.toUpperCase()}${qty > 1 ? `  ×${qty}` : ''}` }),
      h('p', { text: def.desc }),
      h('div', { class: 'meta', text: `${g.inv.freeCells()} bag slot${g.inv.freeCells() === 1 ? '' : 's'} free` }), row);
    this.el.append(this.surface, this.panel);
    this.button(id === 'satchel' ? 'WEAR IT' : 'TAKE', () => this.close(true), { parent: row });
    this.button('LEAVE', () => this.close(false), { parent: row });
  }
  onShow() { this.ui.renderOverride = (dt) => this.viewer.render(dt, null); }
  onHide() { this.ui.renderOverride = null; this.viewer.dispose(); }
  handle(input) {
    if (input.consume('left') || input.consume('up')) this.move(-1);
    else if (input.consume('right') || input.consume('down')) this.move(1);
    if (input.consume('accept')) this.accept();
    else if (input.consume('cancel')) this.close(false);
  }
  cancel() { this.close(false); }
}

// ----------------------------------------------------------------------------- documents
function normaliseMap(text) {
  // collapse whitespace the way splitSpeech does, remembering where each char came from
  const map = []; let out = ''; let space = true;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (/\s/.test(c)) { if (!space) { out += ' '; map.push(i); space = true; } } else { out += c; map.push(i); space = false; }
  }
  return { norm: out.trimEnd(), map };
}

export class DocScreen extends Screen {
  constructor(ui, id, opts = {}) {
    super(ui, 'doc-screen');
    this.g = ui.game;
    this.id = id; this.doc = DOCS[id]; this.page = 0; this.reading = 0; this.opts = opts;
    this.paper = h('article', { class: `paper paper-${this.doc.paper}` }, h('h3', { text: this.doc.title }), this.textEl = h('div', { class: 'ptext' }), this.pageEl = h('div', { class: 'pno' }));
    this.bar = h('div', { class: 'doc-bar' });
    this.el.append(this.paper, this.bar);
    this.prevB = this.button('‹ PREV', () => this.turn(-1), { parent: this.bar, cls: 'sm' });
    this.readB = this.button('', () => this.toggleRead(), { parent: this.bar, cls: 'sm' });
    this.nextB = this.button('', () => this.turn(1), { parent: this.bar, cls: 'sm' });
    this.paper.addEventListener('click', () => this.turn(1));
    this.render();
  }

  ready() { this.select(2, false); }

  get last() { return this.page >= this.doc.pages.length - 1; }

  onShow() {
    const s = this.g.settings.voice;
    this.autoRead = s.readDocs && s.mode !== 'off';
    if (this.autoRead) this.read(); else this.refreshBtns();
  }

  refreshBtns() {
    this.prevB.el.querySelector('.bl').textContent = '‹ PREV';
    this.prevB.disabled = this.page === 0; this.prevB.el.classList.toggle('disabled', this.prevB.disabled);
    this.nextB.el.querySelector('.bl').textContent = this.last ? 'CLOSE' : 'NEXT ›';
    this.readB.el.querySelector('.bl').textContent = this.reading ? '■ STOP READING' : '▶ READ ALOUD';
  }

  render(range = null) {
    const text = this.doc.pages[this.page];
    clear(this.textEl);
    if (range) {
      this.textEl.append(document.createTextNode(text.slice(0, range[0])), h('mark', { text: text.slice(range[0], range[1]) }), document.createTextNode(text.slice(range[1])));
    } else this.textEl.textContent = text;
    this.pageEl.textContent = this.doc.pages.length > 1 ? `${this.page + 1} / ${this.doc.pages.length}` : '';
  }

  turn(d) {
    if (d > 0 && this.last) { this.close(); return; }
    const n = Math.max(0, Math.min(this.doc.pages.length - 1, this.page + d));
    if (n === this.page) return;
    this.page = n;
    this.g.sfx('page', { gain: 0.6 });
    const was = this.reading;
    this.stopRead();
    this.render();
    if (was || this.autoRead) this.read();
    this.refreshBtns();
  }

  toggleRead() { if (this.reading) { this.autoRead = false; this.stopRead(); } else { this.autoRead = true; this.read(); } this.refreshBtns(); }

  stopRead() { this.reading = 0; this.g.voice.stop(); this.render(); this.refreshBtns(); }

  async read() {
    const g = this.g, text = this.doc.pages[this.page];
    if (g.voice.settings.mode === 'off') { this.ui.toast('Voices are switched off in Options.'); return; }
    const token = ++this.tok || (this.tok = 1);
    this.reading = token;
    this.refreshBtns();
    const { norm, map } = normaliseMap(text);
    let from = 0, chunkStart = 0;
    const ok = await g.voice.say(this.doc.voice, text, {
      onChunk: (chunk) => {
        const at = norm.indexOf(chunk, from);
        chunkStart = at < 0 ? from : at; from = chunkStart + chunk.length;
        const a = map[chunkStart] ?? 0, b = (map[Math.min(map.length - 1, from - 1)] ?? text.length) + 1;
        if (this.reading === token) this.render([a, b]);
      },
      onWord: (ci) => {
        if (this.reading !== token) return;
        const a = map[Math.min(map.length - 1, chunkStart + ci)] ?? 0;
        let b = a; while (b < text.length && !/\s/.test(text[b])) b++;
        this.render([a, b]);
      },
    });
    if (this.reading !== token) return;
    this.reading = 0; this.render(); this.refreshBtns();
    if (ok && this.autoRead && !this.last) { await new Promise((r) => setTimeout(r, 650)); if (this.ui.stack.includes(this) && !this.reading) this.turn(1); }
  }

  handle(input) {
    if (input.consume('left')) { this.turn(-1); return; }
    if (input.consume('right')) { this.turn(1); return; }
    if (input.consume('reload')) { this.toggleRead(); return; }
    if (input.consume('accept')) { this.turn(1); return; }
    if (input.consume('cancel') || input.consume('inventory')) { input.consume('cancel'); this.close(); }
  }

  onHide() { this.tok = 0; this.reading = 0; this.g.voice.stop(); }
}

export function registerInventory(ui) {
  Object.assign(ui.registry, {
    inventory: (u, o) => new InventoryScreen(u, o),
    box: (u) => new BoxScreen(u),
  });
  ui.openPickup = (id, qty) => ui.push(new PickupScreen(ui, id, qty)).then((v) => !!v);
  ui.readDoc = (id, opts) => ui.push(new DocScreen(ui, id, opts));
  void DIFFICULTY;
}
