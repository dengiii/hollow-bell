// The game object: owns every subsystem, the main loop, rooms and enemies, the
// inventory-facing rules (pickups, doors, loot), saving and the mode machine.
import * as THREE from 'three';
import { RetroRenderer } from '../engine/renderer.js';
import { FixedCameraSystem } from '../engine/cameras.js';
import { Input } from '../engine/input.js';
import { AudioEngine } from '../audio/engine.js';
import { MusicPlayer } from '../audio/music.js';
import { VoiceDirector } from '../audio/voice.js';
import { Effects } from '../art/fx.js';
import { Room } from '../world/builder.js';
import { ROOMS } from '../world/rooms/index.js';
import { Player } from './player.js';
import { spawnEnemy, spreadOut } from './enemies.js';
import { spawnBoss } from './bosses.js';
import { Director } from './director.js';
import { Story } from './story.js';
import { DoorWalk } from './transition.js';
import { Inventory } from './inventory.js';
import { ITEMS, WEAPONS, DIFFICULTY, itemName } from './data.js';
import { newState, clone, readSlot, writeSlot, loadSettings, saveSettings, grade } from './state.js';
import { angleDiff, clamp, damp, rng } from '../core/util.js';

const ITEM_FLAGS = { keyWatch: 'gotWatchKey', keycard: 'gotKeycard' };
const SPENT_KEYS = new Set(['keyWatch', 'keyBoiler', 'keycard', 'keyLocker']);

export class Game {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    ui.game = this;
    this.settings = loadSettings();
    this.renderer = new RetroRenderer(canvas);
    this.audio = new AudioEngine();
    this.musicPlayer = new MusicPlayer(this.audio);
    this.voice = new VoiceDirector(this.audio);
    this.input = new Input();
    this.input.attachMouse(canvas);
    this.cams = new FixedCameraSystem();
    this.fx = new Effects();
    this.director = new Director(this);
    this.story = new Story(this);
    this.rng = rng((Date.now() ^ 0x5bd1e995) >>> 0);

    this.state = newState('standard');
    this.room = null;
    this.player = null;
    this.enemies = [];
    this.boss = null;
    this.playing = false;
    this.transition = null;
    this.epoch = 0;
    this.clock = 0;
    this.timers = [];
    this.removed = new Set();
    this.cp = null;
    this.pain = 0;
    this.heartT = 0;
    this.nearby = null;
    this._fade = null;
    this._inv = null;
    this.curMusic = null;
    this.last = performance.now();

    this.cams.onCut = (def) => { this.room?.applyCut(def); this.renderer.invalidate(); };
    this.audio.onUnlock = () => this.musicPlayer.resume();
    this.input.onGesture = () => this.unlockAudio();
    this.applySettings();
    window.addEventListener('pointerdown', () => this.unlockAudio(), { capture: true });
    window.addEventListener('blur', () => { if (this.playing && !this.ui.modal && !this.director.active && this.player?.state !== 'dead') this.openMenu('pause'); });
  }

  // ===================================================================== setup
  unlockAudio() { this.audio.unlock(); this.voice.unlock(); }

  applySettings() {
    const s = this.settings;
    this.renderer.applySettings(s.video);
    Object.assign(this.audio.volumes, s.audio);
    this.audio.applyVolumes();
    Object.assign(this.voice.settings, { mode: s.voice.mode, overrides: s.voice.overrides, rate: s.voice.rate, volume: s.voice.volume });
    this.input.vibration = !!s.controls.vibration;
    this.canvas.dataset.res = s.video.resolution;
    this.ui.applySettings?.(s);
    saveSettings(s);
  }

  get inv() {
    if (!this._inv || this._inv.bag !== this.state.inventory) this._inv = new Inventory(this.state.inventory);
    return this._inv;
  }

  get mode() {
    if (!this.playing) return 'title';
    if (this.transition) return 'transition';
    if (this.ui.modal) return this.ui.modal;
    if (this.director.active) return 'cutscene';
    if (this.player?.state === 'dead') return 'dead';
    return 'play';
  }

  get diff() { return DIFFICULTY[this.state.difficulty]; }

  start() {
    this.startTitle();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      try { this.input.poll(dt); this.update(dt); this.render(dt); this.watchPerformance(); } catch (e) { console.error(e); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** Phones that cannot hold 20 fps at the crisp resolution are moved to the 320x240 mode once. */
  watchPerformance() {
    const now = performance.now();
    if (!this._perf) this._perf = { t0: now, n: 0, sum: 0, done: false, last: now };
    const p = this._perf;
    const frame = now - p.last; p.last = now;
    if (p.done || this.settings.video.resolution !== 'crisp' || frame > 400) return;
    if (now - p.t0 < 4000) return;           // let shaders compile and rooms build first
    p.n++; p.sum += frame;
    if (p.n >= 90) {
      if (p.sum / p.n > 52) {
        this.settings.video.resolution = 'authentic';
        this.applySettings();
        this.ui.toast('Slow device detected: switched to the 320x240 look. Change it in Options.');
      }
      p.done = true;
    }
  }

  // ===================================================================== timers
  /** Game-time timer: pauses with menus and dies with the session. */
  after(sec, fn) { this.timers.push({ t: sec, fn, epoch: this.epoch }); }

  stepTimers(dt) {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if (t.epoch !== this.epoch) { this.timers.splice(i, 1); continue; }
      t.t -= dt;
      if (t.t <= 0) { this.timers.splice(i, 1); try { t.fn(); } catch (e) { console.error(e); } }
    }
  }

  fade(to, sec = 0.5) {
    const u = this.renderer.fx.uFade;
    if (sec <= 0.001) { u.value = to; this._fade = null; return; }
    this._fade = { from: u.value, to, t: 0, dur: sec };
  }

  stepFade(dt) {
    const f = this._fade;
    if (!f) return;
    f.t += dt;
    const k = clamp(f.t / f.dur);
    this.renderer.fx.uFade.value = f.from + (f.to - f.from) * k;
    if (k >= 1) this._fade = null;
  }

  // ===================================================================== sessions
  startTitle() {
    this.reset();
    this.state = newState('standard');
    this.playing = false;
    this.buildRoom('belltower', 3.5, 4.55, 0);
    this.room.ambience = 'rain';
    this.audio.ambience('rain');
    this.cams.setRoom(this.room.cameras, 0, 0);
    this.cams.override({ pos: [0.4, 1.0, 5.6], look: [0, 3.25, -5.4], fov: 64 });
    this.music('title');
    this.fade(1, 1.2);
    this.ui.showTitle();
  }

  /** Throw away everything tied to the current session. */
  reset() {
    this.epoch++;
    this.director.reset();
    this.voice.stop();
    this.ui.subtitle(null);
    this.ui.letterbox(false);
    this.ui.closeAll?.();
    this.transition = null;
    this.timers = [];
    this.pain = 0;
    this.destroyWorld();
  }

  destroyWorld() {
    for (const e of this.enemies) e.leave();
    this.enemies = [];
    if (this.boss) { this.boss.dispose(); this.boss = null; }
    if (this.player) { this.player.leave(); this.player = null; }
    this.fx.clear();
    if (this.room) { this.room.dispose(); this.room = null; }
    this.removed = new Set();
  }

  newGame(difficulty) {
    this.reset();
    this.state = newState(difficulty);
    this.cp = null;
    this.beginPlay();
    this.player = new Player(this);
    this.loadRoom('forecourt', 'start');
    this.fade(0, 0);
    this.story.prologue();
  }

  /** Continue from a state object (save slot, checkpoint). */
  loadState(state, { retry = false } = {}) {
    const stats = retry ? this.state.stats : state.stats;
    this.reset();
    this.state = state;
    if (retry) { this.state.stats = { ...stats, retries: stats.retries + 1 }; this.state.player.hp = Math.max(this.state.player.hp, 70); this.state.player.poison = false; }
    this.beginPlay();
    this.player = new Player(this);
    const p = state.player;
    this.loadRoom(state.room, null, { at: { x: p.x, z: p.z, yaw: p.yaw } });
    this.fade(0, 0);
    this.fade(1, 0.8);
  }

  loadGame(slot) {
    const s = readSlot(slot);
    if (!s) return false;
    this.cp = null;
    this.loadState(s);
    return true;
  }

  beginPlay() {
    this.playing = true;
    this.ui.closeAll?.();
    this.ui.showHud(true);
  }

  toTitle() {
    this.fade(0, 0.5);
    setTimeout(() => this.startTitle(), 520);
  }

  /** Write the live position into the state object so it can be stored. */
  snapshot() {
    const p = this.player, s = this.state;
    s.room = this.room.id;
    s.player.x = p.x; s.player.z = p.z; s.player.yaw = p.yaw;
    return clone(s);
  }

  saveToSlot(slot) {
    this.state.stats.saves++;
    const snap = this.snapshot();
    writeSlot(slot, snap, this.room.name);
  }

  checkpoint() {
    if (this.state.difficulty === 'lethal' || !this.player) return;
    this.cp = { state: this.snapshot() };
  }

  checkpointIfMerciful() { if (this.state.difficulty === 'merciful') this.checkpoint(); }

  get canRetry() { return !!this.cp; }

  retry() {
    if (!this.cp) return false;
    this.loadState(clone(this.cp.state), { retry: true });
    return true;
  }

  // ===================================================================== rooms
  buildRoom(id, x = 0, z = 0, yaw = 0) {
    const room = new Room(ROOMS[id], this);
    this.room = room;
    room.dynamicRoot.add(this.fx.group);
    return room;
  }

  loadRoom(id, entryName, { at = null } = {}) {
    if (this.room) this.unloadRoom();
    this.removed = new Set();
    const room = this.buildRoom(id);
    this.state.room = id;
    this.state.visited[id] = true;
    const entry = at || room.entries[entryName] || Object.values(room.entries)[0] || { x: 0, z: 0, yaw: 0 };
    const p = this.player;
    p.enter(room);
    p.place(entry.x, entry.z, entry.yaw);
    p.reset();
    p.setWeapon();
    this.cams.setRoom(room.cameras, entry.x, entry.z);
    this.renderer.invalidate();
    this.spawnPending();
    this.audio.ambience(room.ambience);
    this.music(this.story.musicFor(room));
    if (!at) this.checkpointIfMerciful();
    this.nearby = null;
  }

  unloadRoom() {
    for (const e of this.enemies) {
      if (!e.dead && e.type !== 'dunne' && e.type !== 'ashby' && (e.type === 'hollow' || e.type === 'keener') && !e.fixed) {
        this.state.enemies[e.key] = { x: e.x, z: e.z, yaw: e.yaw, hp: e.hp, woke: e.aware };
      }
      e.leave();
    }
    this.enemies = [];
    if (this.boss) { this.boss.dispose(); this.boss = null; }
    this.player?.leave();
    this.fx.clear();
    this.room?.dispose();
    this.room = null;
  }

  /** Rebuild the room's static parts after the world changed (power, broken glass...). */
  refreshRoom() {
    const old = this.room;
    if (!old) return;
    const actors = [...this.enemies, ...(this.boss ? [this.boss] : []), this.player];
    for (const a of actors) a.leave();
    const override = this.cams.overrideDef;
    old.dispose();
    const room = this.buildRoom(old.id);
    for (const t of room.triggers) { const o = old.triggers.find((x) => x.key === t.key); if (o) { t.inside = o.inside; t.fired = o.fired; } }
    for (const a of actors) { a.enter(room); if (a === this.boss && a.col) { a.col = null; a.place(a.x, a.z, a.yaw); } }
    this.cams.setRoom(room.cameras, this.player.x, this.player.z);
    if (override) this.cams.override(override);
    this.renderer.invalidate();
    this.spawnPending();
    this.audio.ambience(room.ambience);
  }

  enemy(key) { return this.enemies.find((e) => e.def.key === key) || null; }

  /** Spawn defs whose conditions have become true; retire story characters whose have not. */
  spawnPending() {
    const room = this.room;
    if (!room) return;
    for (const def of room.enemyDefs) {
      const ok = !def.when || def.when();
      const have = this.enemies.find((e) => e.def.key === def.key);
      if (ok && !have && !this.removed.has(def.key)) {
        const e = spawnEnemy(this, def);
        this.enemies.push(e);
        const saved = this.state.enemies[e.key];
        if (saved && !saved.dead && saved.x !== undefined) {
          e.place(saved.x, saved.z, saved.yaw);
          e.hp = saved.hp;
          if (saved.woke && e.state === 'dormant') e.setState('idle', e.type === 'keener' ? 'crouch' : 'idle', { fade: 0 });
          delete this.state.enemies[e.key];
        }
      } else if (!ok && have && (have.type === 'dunne' || have.type === 'ashby')) this.removeEnemy(have);
    }
  }

  removeEnemy(e) {
    const i = this.enemies.indexOf(e);
    if (i >= 0) this.enemies.splice(i, 1);
    this.removed.add(e.def.key);
    e.leave();
  }

  spawnBoss(form, x, z, yaw = 0) {
    if (this.boss) this.removeBoss();
    this.boss = spawnBoss(this, form, x, z, yaw);
    return this.boss;
  }

  removeBoss() {
    if (!this.boss) return;
    this.boss.dispose();
    this.boss = null;
  }

  /** Bodies that block the player's path. */
  blockers() {
    const out = [];
    for (const e of this.enemies) if (e.solid) out.push(e);
    if (this.boss?.solid && !this.boss.fixed) out.push(this.boss);
    return out;
  }

  // ===================================================================== frame
  update(dt) {
    const ui = this.ui;
    ui.update(dt, this.input);
    const modal = ui.modal;
    this.stepFade(dt);

    if (!this.playing) {
      if (this.room) { this.clock += dt; this.fx.update(dt); this.room.tick(dt, this.clock); }
      if (modal) this.input.consumeAll();
      return;
    }
    if (modal === 'menu') { this.input.consumeAll(); return; }

    this.stepTimers(dt);
    this.clock += dt;

    if (this.transition) { this.updateTransition(dt); return; }

    const dialog = modal === 'dialog';
    if (dialog) this.input.consumeAll();
    const cut = this.director.active;
    const p = this.player;
    if (!dialog) this.director.update(dt, this.input);
    if (!cut && !dialog) this.state.stats.time += dt;

    if (!dialog) {
      if (!cut && p.state !== 'dead') this.globalInput();
      if (cut || this.ui.modal) p.cutsceneUpdate(dt); else p.update(dt, this.input);
      const frozen = !!this.ui.modal;
      for (const e of this.enemies) { if (cut || frozen) e.cutsceneUpdate(dt); else e.update(dt); }
      spreadOut(this.enemies, dt);
      if (this.boss) { if (cut || frozen) this.boss.cutsceneUpdate(dt); else this.boss.update(dt); }
      this.cams.update(p.x, p.z, dt);
      if (!cut && !frozen && p.state !== 'dead') { this.checkTriggers(); this.pickNearby(); }
      this.stepFeel(dt);
    } else this.cams.update(p.x, p.z, dt);

    this.fx.update(dt);
    this.room.tick(dt, this.clock);
    this.stepLights();
  }

  globalInput() {
    const i = this.input;
    if (i.consume('pause')) { this.openMenu('pause'); return; }
    if (i.consume('inventory')) { this.openMenu('inventory'); return; }
    if (i.consume('map')) { this.openMenu('inventory', { tab: 'map' }); }
  }

  openMenu(name, opts) {
    if (this.ui.modal || this.director.active) return;
    this.input.consumeAll();
    this.ui.open(name, opts);
  }

  /** Muzzle flash light, placed in the room's real lights as well as the composite pass. */
  stepLights() {
    const f = this.fx.light, l = this.room.flashL;
    if (f.t > 0) { l.position.set(f.pos[0], f.pos[1], f.pos[2]); l.intensity = 12 * clamp(f.t / 0.09); } else l.intensity = 0;
  }

  stepFeel(dt) {
    const p = this.player, u = this.renderer.fx;
    this.pain = Math.max(0, this.pain - dt * 1.5);
    const crit = p.hp <= 25 && p.state !== 'dead';
    u.uPain.value = Math.min(1, this.pain * 0.9 + (crit ? 0.1 + 0.08 * Math.sin(this.clock * 6) : 0));
    u.uSat.value = damp(u.uSat.value, p.hp > 66 ? 0.92 : p.hp > 33 ? 0.78 : 0.55, 3, dt);
    u.uPoison.value = damp(u.uPoison.value, this.state.player.poison ? 1 : 0, 4, dt);
    u.uWarp.value = damp(u.uWarp.value, p.state === 'stunned' ? 1 : 0, 10, dt);
    if (crit) { this.heartT -= dt; if (this.heartT <= 0) { this.heartT = 1.0; this.sfx('heart', { gain: 0.55 }); } }
  }

  // ===================================================================== triggers
  checkTriggers() {
    const p = this.player;
    for (const t of this.room.triggers) {
      if (t.when && !t.when()) { t.inside = false; continue; }
      const r = t.rect, inside = p.x >= r[0] && p.x <= r[2] && p.z >= r[1] && p.z <= r[3];
      if (inside && !t.inside) {
        if (t.once && t.fired) { t.inside = true; continue; }
        t.inside = true; t.fired = true;
        this.runSafe(() => t.run(this));
      } else if (!inside) t.inside = false;
    }
  }

  runSafe(fn) {
    try { const r = fn(); if (r?.catch) r.catch((e) => console.error(e)); return r; } catch (e) { console.error(e); return null; }
  }

  script(name) { return this.runSafe(() => this.story.run(name)); }

  // ===================================================================== interaction
  candidates() {
    const p = this.player, room = this.room, out = [];
    const add = (x, z, r, obj, kind) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > r) return;
      const ang = Math.abs(angleDiff(p.yaw, Math.atan2(dx, dz)));
      if (d > 0.55 && ang > 1.7) return;
      out.push({ obj, kind, score: d + ang * 0.3 });
    };
    for (const d of room.doors) add(d.px, d.pz, d.radius, d, 'door');
    for (const it of room.interacts) { if (it.when && !it.when()) continue; add(it.x, it.z, it.r, it, 'interact'); }
    return out.sort((a, b) => a.score - b.score);
  }

  pickNearby() {
    const c = this.candidates()[0];
    this.nearby = c || null;
    let label = null;
    if (c) {
      const k = c.obj.key || '';
      label = c.kind === 'door' ? 'OPEN' : k.startsWith('item:') ? 'TAKE' : k.startsWith('file:') ? 'READ' : c.obj.label || 'EXAMINE';
    }
    this.ui.prompt(label);
  }

  interact() {
    const c = this.candidates()[0];
    if (!c) return false;
    this.player.face(c.kind === 'door' ? c.obj.x : c.obj.x, c.kind === 'door' ? c.obj.z : c.obj.z);
    if (c.kind === 'door') this.runSafe(() => this.useDoor(c.obj));
    else this.runSafe(() => c.obj.run(this));
    return true;
  }

  async useDoor(d) {
    const lock = d.lock, flags = this.state.flags, room = this.room;
    const opened = `open:${room.id}:${d.key}`;
    if (lock && !flags[opened]) {
      if (lock.flag && !flags[lock.flag]) { this.sfx('locked'); await this.msg(lock.msgFlag || lock.msg); return; }
      if (lock.item) {
        if (!this.inv.has(lock.item)) { this.sfx('locked'); await this.msg(lock.msg); return; }
        this.sfx('unlock');
        flags[opened] = true;
        if (lock.consume || SPENT_KEYS.has(lock.item)) {
          this.inv.remove(lock.item, 1);
          await this.msg(lock.consume ? `You set the ${itemName(lock.item)} into the socket. The bolt draws back.` : `The ${itemName(lock.item)} turns, and is no use to you now. You leave it in the lock.`);
        }
      } else flags[opened] = true;
    }
    if (d.text) await this.msg(d.text);
    this.startTransition(d);
  }

  startTransition(d) {
    this.player.state = 'busy'; this.player.busyDur = 99;
    this.audio.duck(false);
    this.transition = new DoorWalk(this, d, () => {
      this.loadRoom(d.to, d.entry);
      this.player.free();
    });
    this.input.consumeAll();
  }

  updateTransition(dt) {
    const t = this.transition;
    if (this.input.consume('skip') || this.input.consume('accept')) t.skip();
    t.update(dt);
    this.input.consumeAll();
    if (t.done) { this.transition = null; this.renderer.fx.uFade.value = 0; this.fade(1, 0.5); this.renderer.invalidate(); }
  }

  // ===================================================================== items
  /** Add to the bag; applies difficulty to ammunition. Returns true if everything fit. */
  gain(id, qty = 1) {
    const left = this.inv.add(id, qty);
    if (left < qty && ITEM_FLAGS[id]) this.state.flags[ITEM_FLAGS[id]] = true;
    if (id === 'satchel') this.inv.upgrade();
    return left === 0;
  }

  scaleQty(id, qty) {
    return ITEMS[id]?.kind === 'ammo' ? Math.max(1, Math.round(qty * this.diff.supply)) : qty;
  }

  async pickup(room, it) {
    if (it.gone) return;
    const def = ITEMS[it.id];
    const p = this.player;
    p.face(it.x, it.z);
    const qty = it.scaled ?? this.scaleQty(it.id, it.qty);
    const take = await this.ui.openPickup(it.id, qty, it);
    if (!take) return;
    if (it.id === 'satchel') this.inv.upgrade();
    let left = qty;
    if (it.id !== 'satchel') {
      const fits = this.inv.room(it.id, qty);
      if (fits <= 0) { await this.msg('Your bag is full. Store something in a box, or use something up.'); return; }
      await p.act(it.y > 0.45 ? 'reach' : 'pickup', it.y > 0.45 ? 0.8 : 1.0);
      left = this.inv.add(it.id, fits) + (qty - fits);
      if (ITEM_FLAGS[it.id]) this.state.flags[ITEM_FLAGS[it.id]] = true;
    }
    this.sfx('item');
    const taken = qty - left;
    if (left > 0) { it.scaled = left; await this.msg(`You took ${taken} ${def.name}. The rest will not fit.`); return; }
    this.state.taken[`${room.id}:${it.key}`] = true;
    it.gone = true;
    it.holder.visible = false;
    it.onTake?.(this);
    // the first firearm goes straight into her hand
    if (WEAPONS[it.id] && !WEAPONS[it.id].melee && this.state.equipped === 'knife') { this.player.equip(it.id); this.tutorial(this.aimHelp()); }
    await this.msg(`Picked up: ${def.name}${qty > 1 && def.kind === 'ammo' ? ` ×${qty}` : ''}.`);
    this.spawnPending();
  }

  aimHelp() {
    const d = this.input.device;
    if (d === 'pad') return 'Hold RB or LT to raise the weapon. Up and Down aim high and low. Press A to fire.';
    if (d === 'touch') return 'Hold AIM to raise the weapon. Push the pad up or down to aim high or low. Tap FIRE.';
    return 'Hold SPACE (or right mouse) to raise the weapon. Up and Down aim high and low. Press E, K or left click to fire.';
  }

  async takeFile(room, it) {
    if (it.gone) return;
    this.state.taken[`${room.id}:${it.key}`] = true;
    it.gone = true;
    it.holder.visible = false;
    if (!this.state.files.includes(it.doc)) this.state.files.push(it.doc);
    this.sfx('item');
    await this.readDoc(it.doc);
  }

  /** Hand out loot, keeping anything that does not fit for another visit. */
  async loot(name, list) {
    const st = this.state;
    if (list) st.loot[name] = list.map(([id, qty]) => [id, this.scaleQty(id, qty)]);
    const pending = st.loot[name] || [];
    if (!pending.length) return;
    const got = [], keep = [];
    for (const [id, qty] of pending) {
      const fits = this.inv.room(id, qty);
      if (fits > 0) { this.inv.add(id, fits); if (ITEM_FLAGS[id]) st.flags[ITEM_FLAGS[id]] = true; got.push(`${itemName(id)}${ITEMS[id].kind === 'ammo' || ITEMS[id].stack ? ` ×${fits}` : ''}`); }
      if (fits < qty) keep.push([id, qty - fits]);
    }
    st.loot[name] = keep;
    if (got.length) this.sfx('item');
    const first = got.length ? `You took: ${got.join(', ')}.` : '';
    const rest = keep.length ? `${first ? ' ' : ''}Your bag is full. Make room and look again.` : '';
    await this.msg(first + rest);
    for (const [id] of pending) {
      if (WEAPONS[id] && !WEAPONS[id].melee && !keep.find((k) => k[0] === id) && this.state.equipped === 'knife' && id !== 'magnum') this.player.equip(id);
    }
    this.spawnPending();
  }

  /** Use an inventory item (called by the inventory screen). Returns a message. */
  useItem(item) {
    const def = ITEMS[item.id], p = this.player;
    if (WEAPONS[item.id]) {
      if (this.state.equipped === item.id) return { ok: false, msg: `The ${def.name} is already in your hand.` };
      p.equip(item.id);
      return { ok: true, msg: `Equipped the ${def.name}.`, sfx: 'reload', close: true };
    }
    if (def.kind === 'heal') {
      if (!p.heal(def)) return { ok: false, msg: def.cure && !def.heal && !def.full ? 'You are not poisoned.' : 'You are in no need of it.' };
      this.inv.remove(item.id, 1);
      this.sfx(def.full ? 'spray' : 'heal');
      return { ok: true, msg: def.full ? 'You are fully recovered.' : 'You feel a little steadier.', sfx: null, close: false };
    }
    if (item.id === 'serum') return { ok: false, msg: 'Not for you. This is meant for someone further gone.' };
    if (item.id === 'satchel') return { ok: false, msg: 'Already worn.' };
    if (item.id === 'tape') return { ok: false, msg: 'Use it at a recorder to save your progress.' };
    return { ok: false, msg: def.kind === 'key' ? 'This is not something to use right here.' : 'Try combining it with something.' };
  }

  // ===================================================================== speech, text, hints
  msg(text) { return this.ui.msg(text); }
  ask(text) { return this.ui.ask(text); }
  toast(text) { this.ui.toast(text); }
  tutorial(text) { this.ui.tutorial(text); }
  grabHint(on) { this.ui.grabHint(on); }
  puzzle(name) { return this.ui.openPuzzle(name); }
  readDoc(id) { return this.ui.readDoc(id); }
  openBox() { return this.ui.open('box'); }

  saveMenu() {
    if (!this.inv.has('tape')) return this.msg('A dictation recorder. You have no blank tape to save onto.');
    return this.ui.open('save');
  }

  /** Non-blocking line: subtitle and voice, no cutscene. */
  say(id, text) {
    const epoch = this.epoch;
    this.ui.subtitle(id, text);
    return this.voice.say(id, text, { onChunk: (t) => { if (epoch === this.epoch) this.ui.subtitle(id, t); } }).then(() => { if (epoch === this.epoch && !this.director.active) this.after(0.3, () => this.ui.subtitle(null)); });
  }

  controlsHint() {
    const d = this.input.device;
    const text = d === 'pad'
      ? 'Left stick: turn and move.  B: run.  A: examine.  Y: inventory.  RB / LT: aim.  X: reload.'
      : d === 'touch'
        ? 'Left pad: turn and walk (push all the way up to run).  ACT examines and picks up.  AIM raises the weapon.'
        : 'Left / Right: turn.  Up / Down: walk.  Shift: run.  E: examine.  I: inventory.  Space: aim.  Q: quick turn.';
    this.tutorial(text);
  }

  music(name) {
    this.curMusic = name;
    if (name) this.musicPlayer.play(name); else this.musicPlayer.stop();
  }

  ambience(name) { this.audio.ambience(name); }

  // ===================================================================== sound
  sfx(name, opts) { try { this.audio.play(name, opts); } catch (e) { /* audio is optional */ } }

  sfxAt(name, x, z, opts = {}) {
    const cam = this.cams.camera, p = this.player;
    const v = new THREE.Vector3(x, 0.9, z).project(cam);
    const d = p ? Math.hypot(x - p.x, z - p.z) : 0;
    this.sfx(name, { ...opts, pan: clamp(v.x * 0.85, -0.9, 0.9), gain: (opts.gain ?? 1) / (1 + d * 0.18) });
  }

  /** Something made a sound at (x, z) with the given loudness radius. */
  noise(x, z, r) {
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.type === 'keener') e.hear(x, z, r);
      else if (e.type === 'hollow' && Math.hypot(e.x - x, e.z - z) < r * 0.55) e.hear(x, z, r);
    }
  }

  // ===================================================================== death and ending
  onPlayerDeath() {
    this.music(null);
    this.grabHint(false);
    this.after(2.7, () => {
      this.fade(0, 1.0);
      this.after(1.1, () => this.ui.open('death'));
    });
  }

  ending() {
    this.music('ending');
    this.fade(0, 0);
    const g = grade(this.state);
    this.ui.open('results', { grade: g, state: this.state });
  }

  // ===================================================================== rendering
  render(dt) {
    const r = this.renderer;
    if (this.ui.renderOverride) { this.ui.renderOverride(dt); return; }
    if (this.transition) { this.transition.render(dt); return; }
    const room = this.room;
    if (!room) return;
    const lights = this.fx.light.t > 0 ? [this.fx.light, ...room.fxLights] : room.fxLights;
    r.render({ scene: room.scene, staticRoot: room.staticRoot, dynamicRoot: room.dynamicRoot, camera: this.cams.camera, background: room.background, flash: room.flash, fxLights: lights }, dt);
  }

  openMenuScreens() { /* reserved */ }
}
