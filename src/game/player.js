// Mara Voss: tank controls, aiming and weapons, condition-dependent movement,
// hit reactions, grabs, stuns, poison and death.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { buildMara, cachedModel } from '../art/characters/people.js';
import { humanClips, cadence } from '../art/anim/human.js';
import { buildWeapon, holdWeapon } from '../art/items3d.js';
import { WEAPONS, DIFFICULTY } from './data.js';
import { fireGun, swingMelee, targetsOf } from './combat.js';
import { angleDiff, turnToward, yawTo, damp, clamp } from '../core/util.js';

export const PITCH_UP = 0.6, PITCH_DOWN = -0.65;
const SPEED = { walk: 1.28, run: 3.15, back: 0.86, hurtWalk: 0.9, hurtRun: 2.05 };
const TURN = { walk: 2.55, run: 2.9, aim: 1.9 };

export class Player extends Actor {
  constructor(game) {
    const model = cachedModel('mara', buildMara);
    super(model, humanClips(model.rig), { radius: 0.28, shadow: 0.34 });
    this.game = game;
    this.state = 'free';
    this.t = 0;
    this.cooldown = 0;
    this.invuln = 0;
    this.pitchTarget = 0;
    this.aimYaw = null;
    this.aimTarget = null;
    this.weapon = null;
    this.weaponId = null;
    this.grabber = null;
    this.meter = 0;
    this.poisonT = 0;
    this.knock = null;
    this.speaking = 0;
    this.setWeapon();
  }

  get s() { return this.game.state.player; }
  get hp() { return this.s.hp; }
  set hp(v) { this.s.hp = clamp(v, 0, 100); }
  get diff() { return DIFFICULTY[this.game.state.difficulty]; }
  get critical() { return this.hp <= 33; }
  get condition() { return this.hp > 66 ? 'fine' : this.hp > 33 ? 'wounded' : 'critical'; }
  get def() { return WEAPONS[this.game.state.equipped]; }
  get ammo() { const it = this.game.inv.find(this.game.state.equipped); return it ? it.qty : 0; }
  get pitchState() { return this.pitchTarget > 0.3 ? 1 : this.pitchTarget < -0.3 ? -1 : 0; }
  get canBeGrabbed() { return !['dead', 'grabbed', 'shove'].includes(this.state) && this.invuln <= 0; }
  get idleClip() { return this.critical ? 'idleHurt' : 'idle'; }

  /** Show the equipped weapon in her hand. */
  setWeapon() {
    const id = this.game.state.equipped;
    if (id === this.weaponId && this.weapon?.parent) return;
    this.weapon?.removeFromParent();
    this.weapon?.traverse((o) => o.geometry?.dispose());
    this.weapon = null;
    this.weaponId = id;
    const bone = this.model.rig.bone('handR');
    for (const c of [...bone.children]) if (c.userData.kind) bone.remove(c);
    if (id && WEAPONS[id]) this.weapon = holdWeapon(this.model, buildWeapon(id));
  }

  equip(id) {
    this.game.state.equipped = id;
    this.setWeapon();
    if (this.state === 'aim') this.play(this.def.clip);
  }

  reset() {
    this.state = 'free'; this.t = 0; this.cooldown = 0; this.invuln = 0.6;
    this.grabber = null; this.knock = null; this.aimTarget = null; this.aimYaw = null;
    this.pitchTarget = 0; this.params.pitch = 0;
    this.play(this.idleClip, { fade: 0, restart: true });
  }

  setState(s, clip, o = {}) {
    this.state = s; this.t = 0;
    if (clip) this.play(clip, { restart: true, fade: 0.14, ...o });
  }

  free() { this.setState('free', this.idleClip, { restart: false, fade: 0.18 }); }

  // -------------------------------------------------------------------- frame
  update(dt, input) {
    this.t += dt;
    this.cooldown -= dt;
    this.invuln -= dt;
    this._poison(dt);
    if (this.knock) {
      const k = Math.min(dt, this.knock.t);
      this.slide(this.knock.vx * k, this.knock.vz * k);
      this.knock.t -= k;
      if (this.knock.t <= 0) this.knock = null;
    }
    this['s_' + this.state]?.(dt, input);
    const want = this.state === 'aim' || this.state === 'attack' ? this.pitchTarget : 0;
    this.params.pitch = damp(this.params.pitch, want, 14, dt);
    this.animate(dt);
  }

  s_free(dt, input) {
    const g = this.game, h = input.held;
    if (input.consume('quickturn') || (input.pressed('run') && input.move < -0.5) || (input.pressed('down') && h.run && input.move < -0.5)) { this.quickTurn(); return; }
    if (h.aim && this.def) { this.startAim(); return; }
    if (input.consume('reload') && this.reload()) return;
    if (input.consume('action') && g.interact()) return;
    const turn = input.turn, move = input.move;
    const running = h.run && move > 0.2;
    if (turn) this.yaw -= turn * (running ? TURN.run : TURN.walk) * dt;
    if (move > 0.2 || move < -0.2) {
      const back = move < 0;
      const hurt = this.critical;
      const speed = back ? SPEED.back * (hurt ? 0.85 : 1) : running ? (hurt ? SPEED.hurtRun : SPEED.run) : hurt ? SPEED.hurtWalk : SPEED.walk;
      const clip = back ? 'back' : running ? (hurt ? 'runHurt' : 'run') : hurt ? 'walkHurt' : 'walk';
      const gait = back ? 'back' : running ? 'run' : hurt ? 'limp' : 'walk';
      this.play(clip, { fade: 0.17 });
      const sign = back ? -1 : 1;
      this.slide(Math.sin(this.yaw) * speed * sign * dt, Math.cos(this.yaw) * speed * sign * dt);
      this.separate();
      if (this.stride(cadence(gait, speed) * sign, dt)) {
        const surface = this.room.surfaceAt(this.x, this.z);
        g.sfx('step', { surface: surface === 'tile' ? 'marble' : surface === 'wet' ? 'water' : surface, gain: running ? 1 : 0.65 });
        g.noise(this.x, this.z, running ? 6 : 2.1);
      }
    } else if (turn) {
      this.params.turnDir = turn;
      this.play('turn', { fade: 0.2 });
      this.separate();
    } else {
      this.play(this.idleClip, { fade: 0.22 });
    }
  }

  quickTurn() {
    this.setState('quickturn', 'quickturn', { fade: 0.08 });
    this.yawFrom = this.yaw;
    this.game.sfx('step', { surface: this.room.surfaceAt(this.x, this.z), gain: 0.8 });
  }

  s_quickturn() {
    const k = clamp(this.t / 0.42);
    this.yaw = this.yawFrom - Math.PI * (k * k * (3 - 2 * k));
    if (k >= 1) this.free();
  }

  // ------------------------------------------------------------------- aiming
  startAim() {
    this.setState('aim', this.def.clip, { fade: 0.16 });
    this.pitchTarget = 0;
    this.autoTarget(false);
    this.cooldown = Math.max(this.cooldown, 0.14);
  }

  /** Snap toward the nearest visible threat; `cycle` moves to the next one. */
  autoTarget(cycle) {
    const reach = this.def?.melee ? 3.2 : 12;
    const list = targetsOf(this.game)
      .filter((e) => !e.lurking)
      .map((e) => ({ e, d: this.distTo(e) }))
      .filter((q) => q.d < reach + q.e.radius && (q.e.fixed || this.room.collision.sightClear(this.x, this.z, q.e.x, q.e.z)))
      .sort((a, b) => (a.e.lying ? 2 : 0) + a.d - ((b.e.lying ? 2 : 0) + b.d));
    if (!list.length) { this.aimTarget = null; this.aimYaw = null; return; }
    let i = 0;
    if (cycle && this.aimTarget) i = (list.findIndex((q) => q.e === this.aimTarget) + 1) % list.length;
    this.aimTarget = list[i].e;
    this.aimYaw = yawTo(this.x, this.z, this.aimTarget.x, this.aimTarget.z);
  }

  s_aim(dt, input) {
    const h = input.held;
    if (!h.aim) { this.free(); return; }
    this.play(this.def.clip, { fade: 0.15 });
    this.pitchTarget = h.up ? PITCH_UP : h.down ? PITCH_DOWN : 0;
    if (input.turn) { this.yaw -= input.turn * TURN.aim * dt; this.aimYaw = null; }
    else if (this.aimYaw !== null) {
      if (this.aimTarget?.targetable) this.aimYaw = yawTo(this.x, this.z, this.aimTarget.x, this.aimTarget.z);
      this.yaw = turnToward(this.yaw, this.aimYaw, 7.5 * dt);
      if (Math.abs(angleDiff(this.yaw, this.aimYaw)) < 0.015) this.aimYaw = null;
    }
    if (input.consume('quickturn')) this.autoTarget(true);
    if (input.consume('reload')) { this.reload(); return; }
    const press = input.pressed('fire') || input.pressed('action');
    if (press) { input.consume('fire'); input.consume('action'); this.attack(); }
  }

  attack() {
    if (this.cooldown > 0) return;
    const g = this.game, id = g.state.equipped, def = this.def;
    if (!def) return;
    if (def.melee) {
      this.setState('attack', 'slash', { fade: 0.08 });
      this.struck = false;
      g.sfx('swish');
      return;
    }
    const item = g.inv.find(id);
    if (!item) return;
    if (item.qty <= 0) {
      if (g.inv.count(def.ammo) > 0) this.reload();
      else { g.sfx('dry'); this.cooldown = 0.3; }
      return;
    }
    item.qty--;
    g.state.stats.shots++;
    this.cooldown = def.interval;
    this.anim.addLayer(0.26 + def.recoil * 0.05, (pose, k) => {
      const a = (1 - k) * (1 - k) * def.recoil;
      for (const c of ['armR', 'armL']) if (pose.ik[c]) { pose.ik[c].t.z -= 0.045 * a; pose.ik[c].t.y += 0.04 * a; }
      pose.add('chest', -0.045 * a, 0, 0).add('head', -0.02 * a, 0, 0);
    });
    this.animate(0);
    this.group.updateMatrixWorld(true);
    const muzzle = this.weapon.userData.muzzle.clone();
    this.weapon.localToWorld(muzzle);
    const p = this.params.pitch;
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(p), Math.sin(p), Math.cos(this.yaw) * Math.cos(p));
    g.fx.muzzle(muzzle, dir, id);
    if (def.casing !== false) {
      const eject = () => g.fx.casing(this.bonePos('handR'), this.yaw, id === 'shotgun');
      if (def.casingDelay) g.after(def.casingDelay, eject); else eject();
    }
    g.sfx(def.sfx);
    g.input.rumble(...def.rumble);
    g.cams.shake = Math.max(g.cams.shake, def.recoil * 0.12);
    fireGun(g, this, def, this.pitchState);
    g.noise(this.x, this.z, def.noise);
    if (def.shellByShell) g.after(0.55, () => g.sfx('pump', { gain: 0.6 }));
  }

  s_attack(dt, input) {
    if (!this.struck && this.t >= 0.22) { this.struck = true; swingMelee(this.game, this, this.def, this.pitchState); }
    if (this.t >= 0.54) {
      if (input.held.aim) this.setState('aim', this.def.clip, { fade: 0.14, restart: false });
      else this.free();
    }
  }

  // ------------------------------------------------------------------ reload
  reload() {
    const g = this.game, def = this.def;
    if (!def || def.melee) return false;
    const item = g.inv.find(g.state.equipped);
    if (!item || item.qty >= def.mag || g.inv.count(def.ammo) <= 0) return false;
    this.params.reloadTime = def.reload;
    this.loaded = 0;
    if (def.shellByShell) this.setState('reload', 'reloadShell');
    else { this.setState('reload', 'reload'); g.sfx('reload'); }
    return true;
  }

  _load(n) {
    const g = this.game, def = this.def, item = g.inv.find(g.state.equipped);
    const take = Math.min(n, def.mag - item.qty, g.inv.count(def.ammo));
    item.qty += take;
    g.inv.remove(def.ammo, take);
    return item.qty >= def.mag || g.inv.count(def.ammo) <= 0;
  }

  s_reload(dt, input) {
    const def = this.def;
    const done = () => { if (input.held.aim) this.setState('aim', def.clip, { fade: 0.2 }); else this.free(); };
    if (def.shellByShell) {
      if (this.ammo > 0 && input.pressed('fire')) { done(); this.cooldown = 0; if (this.state === 'aim') { input.consume('fire'); this.attack(); } return; }
      if (this.t >= 0.62 * (this.loaded + 1) - 0.18) {
        this.loaded++;
        this.game.sfx('shell');
        if (this._load(1)) { this.game.sfx('pump'); this.cooldown = 0.45; done(); }
      }
    } else if (this.t >= def.reload) { this._load(def.mag); done(); }
  }

  // ----------------------------------------------------------------- actions
  /** Plays a one-off animation during which she cannot be steered. */
  act(clip, dur) {
    this.setState('busy', clip);
    this.busyDur = dur;
    return new Promise((resolve) => { this.busyDone = resolve; });
  }

  s_busy() {
    if (this.t >= this.busyDur) { const done = this.busyDone; this.busyDone = null; this.free(); done?.(); }
  }

  endBusy() { if (this.busyDone) { const d = this.busyDone; this.busyDone = null; d(); } }

  // ------------------------------------------------------------------ damage
  hurt(dmg, from = null, { toxin = 0, knock = 0.9 } = {}) {
    const g = this.game;
    if (this.state === 'dead' || this.state === 'grabbed' || this.invuln > 0 || g.director.active) return false;
    this.hp -= dmg * this.diff.taken;
    if (toxin && Math.random() < toxin && !this.s.poison) { this.s.poison = true; g.toast('POISONED'); }
    this.invuln = 1.05;
    const dir = from ? new THREE.Vector3(this.x - from.x, 0, this.z - from.z).normalize() : new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    g.fx.blood(new THREE.Vector3(this.x, this.y + 1.2, this.z), dir, 14);
    g.sfx('hurt'); g.sfx('flesh');
    g.input.rumble(0.8, 0.6, 220);
    g.pain = 1;
    g.cams.shake = Math.max(g.cams.shake, 0.5);
    this.endBusy();
    if (this.hp <= 0) { this.die(); return true; }
    this.knock = { vx: dir.x * knock * 2.2, vz: dir.z * knock * 2.2, t: 0.2 };
    if (from) this.yaw = turnToward(this.yaw, yawTo(this.x, this.z, from.x, from.z), 1.2);
    this.setState('hurt', 'hurt', { fade: 0.07 });
    return true;
  }

  s_hurt() { if (this.t >= 0.55) this.free(); }

  grab(enemy) {
    if (!this.canBeGrabbed || this.game.director.active) return false;
    this.grabber = enemy;
    this.meter = 0;
    this.biteT = 0.45;
    this.knock = null;
    this.endBusy();
    this.face(enemy.x, enemy.z);
    this.setState('grabbed', 'grabbed', { fade: 0.1 });
    this.game.input.rumble(0.9, 0.9, 300);
    this.game.grabHint(true);
    return true;
  }

  s_grabbed(dt, input) {
    const g = this.game;
    this.meter += dt * 0.2;
    for (const a of ['action', 'fire', 'left', 'right', 'up', 'down', 'aim', 'accept']) if (input.consume(a)) { this.meter += 0.115; g.input.rumble(0.4, 0.4, 60); break; }
    this.biteT -= dt;
    if (this.biteT <= 0) {
      this.biteT = 0.9;
      this.hp -= 7.5 * this.diff.taken;
      g.sfx('bite'); g.pain = 1; g.input.rumble(1, 0.8, 200);
      g.fx.blood(new THREE.Vector3(this.x, this.y + 1.38, this.z), new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 12);
      if (this.hp <= 0) { this.grabber?.release(false); this.grabber = null; g.grabHint(false); this.die(); return; }
    }
    if (this.meter >= 1) {
      this.grabber?.release(true);
      this.grabber = null;
      g.grabHint(false);
      g.sfx('thud', { gain: 0.7 });
      this.invuln = 1.35;
      this.setState('shove', 'shove', { fade: 0.08 });
    }
  }

  s_shove() { if (this.t >= 0.6) this.free(); }

  stun(dur) {
    if (this.state === 'dead' || this.state === 'grabbed' || this.invuln > 0.2 || this.game.director.active) return;
    this.endBusy();
    this.setState('stunned', 'stunned', { fade: 0.12 });
    this.stunDur = dur;
    this.game.input.rumble(0.5, 0.9, 500);
  }

  s_stunned() { if (this.t >= this.stunDur) this.free(); }

  die() {
    this.hp = 0;
    this.knock = null;
    this.grabber = null;
    this.endBusy();
    this.setState('dead', 'die', { fade: 0.2 });
    this.game.sfx('death');
    this.game.input.rumble(1, 1, 600);
    this.game.onPlayerDeath();
  }

  s_dead() {
    if (this.t > 1.55 && !this.thudded) { this.thudded = true; this.game.sfx('thud'); this.game.fx.pool(this.x, this.z, 1.5, { y: this.y }); }
  }

  heal(item) {
    const full = this.hp >= 100, poisoned = this.s.poison;
    if (full && !(item.cure && poisoned)) return false;
    if (item.cure && !item.heal && !item.full && !poisoned) return false;
    if (item.full) this.hp = 100; else if (item.heal) this.hp += item.heal;
    if (item.cure) this.s.poison = false;
    this.game.state.stats.heals++;
    return true;
  }

  _poison(dt) {
    if (!this.s.poison || this.state === 'dead') return;
    this.poisonT += dt;
    if (this.poisonT < 2.4) return;
    this.poisonT = 0;
    const floor = this.game.state.difficulty === 'lethal' ? 0 : 1;
    this.hp = Math.max(floor, this.hp - 1);
    if (this.hp <= 0) this.die();
  }

  /** Keep her from walking through bodies that are still on their feet. */
  separate() {
    for (const e of this.game.blockers()) {
      const dx = this.x - e.x, dz = this.z - e.z, d = Math.hypot(dx, dz), m = this.radius + e.radius;
      if (d >= m || d < 1e-4) continue;
      this.slide((dx / d) * (m - d), (dz / d) * (m - d));
    }
  }

  cutsceneUpdate(dt) { this.params.pitch = damp(this.params.pitch, 0, 10, dt); this.updateMover(dt); this.animate(dt); }
}
