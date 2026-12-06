// Model gallery: every sculpted character, creature and item with its animation set.
import * as THREE from 'three';
import { h } from './dom.js';
import { Screen } from './ui.js';
import { Viewer } from './viewer.js';
import { cachedModel, hollowInstance, buildMara, buildDunne, buildAshby } from '../art/characters/people.js';
import { buildKeener, buildMagistrate, buildBeast, buildColossus } from '../art/characters/monsters.js';
import { humanClips, hollowClips } from '../art/anim/human.js';
import { quadClips, magistrateClips, colossusClips } from '../art/anim/monsters.js';
import { Animator } from '../art/rig.js';
import { buildWeapon, holdWeapon, ITEM_MODEL_IDS } from '../art/items3d.js';
import { ITEMS } from '../game/data.js';

const CAST = [
  { name: 'MARA VOSS', note: 'Patrol officer, Unit 9', make: () => cachedModel('mara', buildMara), clips: humanClips, human: true },
  { name: 'SGT. ABEL DUNNE', note: 'Veteran, Port Calder Constabulary', make: () => cachedModel('dunne', () => buildDunne(false)), clips: humanClips, human: true },
  { name: 'DR. L. ASHBY', note: 'Meridian Biologic', make: () => cachedModel('ashby', buildAshby), clips: humanClips, human: true },
  { name: 'THE HOLLOW — CLERK', note: 'Hollowed by the tone', make: () => hollowInstance('clerk', 0), clips: hollowClips },
  { name: 'THE HOLLOW — OFFICER', note: 'Hollowed by the tone', make: () => hollowInstance('officer', 0), clips: hollowClips },
  { name: 'THE HOLLOW — CIVILIAN', note: 'Hollowed by the tone', make: () => hollowInstance('civilian', 0), clips: hollowClips },
  { name: 'THE HOLLOW — ORDERLY', note: 'Hollowed by the tone', make: () => hollowInstance('orderly', 0), clips: hollowClips },
  { name: 'THE HOLLOW — WORKER', note: 'Hollowed by the tone', make: () => hollowInstance('worker', 0), clips: hollowClips },
  { name: 'SGT. DUNNE (EXPOSED)', note: 'Late stage', make: () => hollowInstance('dunne', 0), clips: hollowClips },
  { name: 'KEENER', note: 'Blind. Hunts by sound.', make: () => cachedModel('keener:0', () => buildKeener(1)), clips: (r) => quadClips(r, {}) },
  { name: 'THE MAGISTRATE', note: 'Boss — first form', make: () => cachedModel('magistrate', buildMagistrate), clips: magistrateClips },
  { name: 'THE BEAST', note: 'Boss — second form', make: () => cachedModel('beast', buildBeast), clips: (r) => quadClips(r, { heavy: true }) },
  { name: 'THE BELLWRIGHT COLOSSUS', note: 'Boss — final form', make: () => cachedModel('colossus', buildColossus), clips: colossusClips },
];

export class GalleryScreen extends Screen {
  constructor(ui) {
    super(ui, 'gallery-screen');
    const g = ui.game;
    this.viewer = new Viewer(g, { floor: true, fov: 30 });
    this.surface = h('div', { class: 'viewport' });
    this.viewer.bind(this.surface);
    this.entries = [...CAST, ...ITEM_MODEL_IDS.map((id) => ({ item: id, name: (ITEMS[id]?.name || id).toUpperCase(), note: ITEMS[id]?.kind === 'weapon' || ['knife', 'pistol', 'shotgun', 'magnum'].includes(id) ? 'Firearm / weapon' : ITEMS[id]?.kind?.toUpperCase() || 'Item' }))];
    this.i = 0; this.animI = 0; this.weaponI = 0;
    this.head = h('h3');
    this.note = h('div', { class: 'kind' });
    this.animEl = h('div', { class: 'meta' });
    this.cnt = h('div', { class: 'meta' });
    this.panel = h('div', { class: 'gallery-panel' }, this.head, this.note, this.animEl, this.cnt, h('div', { class: 'hint', text: '◄ ► model · ▲ ▼ animation · Enter: hold a weapon · drag to turn it' }));
    this.nav = h('div', { class: 'gnav' },
      h('button', { class: 'btn sm', type: 'button', text: '◄', onclick: () => this.go(-1) }),
      h('button', { class: 'btn sm', type: 'button', text: '▲', onclick: () => this.anim(-1) }),
      h('button', { class: 'btn sm', type: 'button', text: '▼', onclick: () => this.anim(1) }),
      h('button', { class: 'btn sm', type: 'button', text: '✋', onclick: () => this.weapon() }),
      h('button', { class: 'btn sm', type: 'button', text: '►', onclick: () => this.go(1) }));
    this.el.append(this.surface, this.panel, this.nav, h('button', { class: 'back', type: 'button', text: '✕', onclick: () => this.close() }));
    this.cache = new Map();
    this.params = { phase: 0, pitch: 0 };
    this.show();
  }

  onShow() { this.ui.renderOverride = (dt) => this.frame(dt); }
  onHide() { this.ui.renderOverride = null; this.viewer.dispose(); }

  show() {
    const e = this.entries[this.i];
    this.viewer.floor && (this.viewer.floor.visible = !e.item);
    this.head.textContent = e.name; this.note.textContent = e.note;
    this.cnt.textContent = `${this.i + 1} / ${this.entries.length}`;
    this.cur = null; this.anim0 = null;
    if (e.item) { this.viewer.setItem(e.item); this.animEl.textContent = ''; return; }
    let r = this.cache.get(e.name);
    if (!r) { const model = e.make(); r = { model, animator: new Animator(model.rig, e.clips(model.rig)) }; this.cache.set(e.name, r); }
    this.cur = r;
    this.names = Object.keys(r.animator.clips);
    this.animI = Math.max(0, this.names.indexOf('idle'));
    const geo = r.model.mesh.geometry;
    geo.computeBoundingBox();
    const b = geo.boundingBox, s = r.model.group.scale.y || 1;
    const hgt = Math.max((b.max.y - b.min.y) * s, (b.max.z - b.min.z) * s * 0.8, 1);
    this.viewer.setModel(r.model.group, hgt, ((b.max.y + b.min.y) / 2) * s, 3.0);
    this.setWeapon(0);
    this.play();
  }

  setWeapon(i) {
    const r = this.cur, e = this.entries[this.i];
    if (!r || !e.human) { this.weaponI = 0; return; }
    this.weaponI = i;
    if (r.held) { r.held.removeFromParent(); r.held = null; }
    const id = [null, 'knife', 'pistol', 'shotgun', 'magnum'][i];
    if (id) r.held = holdWeapon(r.model, buildWeapon(id));
  }

  weapon() { const e = this.entries[this.i]; if (e.human) { this.setWeapon((this.weaponI + 1) % 5); this.ui.game.sfx('reload', { gain: 0.5 }); } }

  play() {
    if (!this.cur) return;
    const n = this.names[this.animI];
    this.cur.animator.play(n, { fade: 0.2, restart: true });
    this.animEl.textContent = `ANIMATION  ${this.animI + 1}/${this.names.length}  ·  ${n}${this.weaponI ? '  ·  armed' : ''}`;
    this.sinceDone = 0;
  }

  go(d) { this.i = (this.i + d + this.entries.length) % this.entries.length; this.ui.game.sfx('ui', { gain: 0.4 }); this.show(); }
  anim(d) { if (!this.cur) return; this.animI = (this.animI + d + this.names.length) % this.names.length; this.play(); this.ui.game.sfx('ui', { gain: 0.3 }); }

  frame(dt) {
    if (this.cur) {
      const a = this.cur.animator;
      this.params.phase = (this.params.phase + dt * 0.9) % 1;
      a.update(dt, this.params);
      if (a.done) { this.sinceDone += dt; if (this.sinceDone > 0.9) this.play(); }
    }
    this.viewer.render(dt, null);
  }

  tick() { /* viewer steering happens in frame() */ }

  handle(input) {
    if (input.consume('cancel')) { this.close(); return; }
    if (input.consume('tabL') || input.consume('quickturn')) this.go(-1);
    if (input.consume('tabR')) this.go(1);
    if (input.consume('accept')) this.weapon();
    // arrows are used by the turntable too, so models change with the shoulder buttons / on-screen arrows
    if (input.consume('up')) this.anim(-1);
    if (input.consume('down')) this.anim(1);
    if (input.consume('left')) this.go(-1);
    if (input.consume('right')) this.go(1);
  }
  ready() { }
}

export function registerGallery(ui) { ui.registry.gallery = (u) => new GalleryScreen(u); void THREE; }
