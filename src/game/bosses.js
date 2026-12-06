// The three forms of the Magistrate. No health bars: damage is read from posture,
// the glowing weak points and how the thing moves.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { cachedModel } from '../art/characters/people.js';
import { buildMagistrate, buildBeast, buildColossus, TENDRILS } from '../art/characters/monsters.js';
import { magistrateClips, quadClips, colossusClips, MAGISTRATE_GAIT, QUAD_GAIT } from '../art/anim/monsters.js';
import { DIFFICULTY } from './data.js';
import { angleDiff, yawTo, clamp, dist2d } from '../core/util.js';

class Boss extends Actor {
  constructor(game, model, clips, opts, hp) {
    super(model, clips, opts);
    this.game = game;
    this.type = 'boss';
    this.key = 'boss';
    this.maxHp = this.hp = hp * DIFFICULTY[game.state.difficulty].enemyHp;
    this.state = 'intro';
    this.t = 0;
    this.cool = 1.5;
    this.dead = false;
    this.params.hitSide = 1;
    this.poise = 0;
    this.pathT = 0;
    this.route = null;
    this.extras = [];
  }

  get player() { return this.game.player; }
  get diff() { return DIFFICULTY[this.game.state.difficulty]; }
  get lying() { return false; }
  get lurking() { return false; }
  get fixed() { return false; }
  get solid() { return !this.dead; }
  get targetable() { return !this.dead && this.state !== 'intro'; }
  get canBeBeheaded() { return false; }

  setState(state, clip, o = {}) {
    this.state = state;
    this.t = 0;
    this.did = false;
    this.did2 = false;
    if (clip) this.play(clip, { restart: true, fade: 0.2, ...o });
  }

  toPlayer() { return this.distTo(this.player); }
  bearing() { return angleDiff(this.yaw, yawTo(this.x, this.z, this.player.x, this.player.z)); }

  navigate(tx, tz, speed, dt, rate) {
    this.pathT -= dt;
    if (this.pathT <= 0 || !this.route?.length) { this.route = this.room.collision.path(this.x, this.z, tx, tz); this.pathT = 0.4; }
    let [wx, wz] = this.route[0];
    if (this.route.length > 1 && dist2d(this.x, this.z, wx, wz) < 0.4) { this.route.shift(); [wx, wz] = this.route[0]; }
    this.face(wx, wz, rate, dt);
    const off = Math.abs(angleDiff(this.yaw, yawTo(this.x, this.z, wx, wz)));
    if (off < 1.3) this.slide(Math.sin(this.yaw) * speed * dt, Math.cos(this.yaw) * speed * dt, 0.42);
  }

  keepOff() {
    if (!this.solid) return;
    const p = this.player, dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), m = this.radius + p.radius;
    if (d < m && d > 1e-4) p.slide((dx / d) * (m - d), (dz / d) * (m - d));
  }

  update(dt) {
    this.t += dt;
    this.cool -= dt;
    this.poise = Math.max(0, this.poise - dt * 7);
    this['s_' + this.state]?.(dt);
    this.keepOff();
    this.updateExtras(dt);
    this.animate(dt);
  }

  cutsceneUpdate(dt) { this.updateMover(dt); this.updateExtras(dt); this.animate(dt); }

  updateExtras(dt) {
    for (let i = this.extras.length - 1; i >= 0; i--) {
      const e = this.extras[i];
      e.t += dt;
      e.step(e.t);
      if (e.t >= e.life) { e.obj.removeFromParent(); e.obj.geometry.dispose(); this.extras.splice(i, 1); }
    }
  }

  strikeAt(x, z, r, dmg, knock = 1.4) {
    if (dist2d(this.player.x, this.player.z, x, z) < r + this.player.radius * 0.6) return this.player.hurt(dmg, { x, z }, { knock });
    return false;
  }

  impact(x, z, r, { debris = 14, shake = 0.9 } = {}) {
    const g = this.game, y = this.room.heightAt(x, z);
    g.fx.ring(x, z, r * 1.7, 0.45);
    g.fx.debris(x, z, debris, y + 0.1);
    g.fx.smoke(new THREE.Vector3(x, y + 0.15, z), 8, { size: 0.3 });
    g.sfxAt('slam', x, z, { gain: 1.1 });
    g.cams.shake = Math.max(g.cams.shake, shake);
    g.input.rumble(shake, shake * 0.7, 260);
  }

  flinch(k = 1) {
    this.anim.addLayer(0.25, (pose, q) => {
      const a = Math.sin(Math.PI * q) * k;
      pose.add('chest', -0.12 * a, 0.1 * this.params.hitSide * a, 0).add('head', -0.2 * a, 0, 0);
    });
  }

  bleed(bone, dir, dmg) {
    this.game.fx.blood(this.bonePos(bone), dir, 10 + Math.min(20, dmg / 5), 'blood');
    this.game.sfxAt('flesh', this.x, this.z);
    this.params.hitSide = angleDiff(this.yaw, Math.atan2(-dir.x, -dir.z)) > 0 ? 1 : -1;
  }

  hear() {}
  release() {}
  persist() {}

  dispose() {
    for (const e of this.extras) { e.obj.removeFromParent(); e.obj.geometry.dispose(); }
    this.extras = [];
    this.leave();
  }
}

// =================================================================== FORM I
export class Magistrate extends Boss {
  constructor(game) {
    const model = cachedModel('magistrate', buildMagistrate);
    super(game, model, magistrateClips(model.rig), { radius: 0.55, shadow: 0.75 }, 600);
    this.form = 1;
    this.setState('intro', 'idle', { fade: 0 });
  }

  get targetable() { return !this.dead && !['intro', 'collapse'].includes(this.state); }
  get solid() { return !this.dead; }
  get weakened() { return this.state === 'weak' || this.state === 'stagger'; }

  begin() { this.setState('walk', 'walk'); this.cool = 1.2; this.chargeCool = 4; }

  hitTest(aim, d) {
    if (this.weakened) {
      if (aim === 0) return { part: 'core', mult: 2 };
      if (aim === -1) return d <= 3.5 ? { part: 'core', mult: 2 } : null;
      return d <= 5 ? { part: 'head', mult: 1.25, head: true } : null;
    }
    if (aim === 0) return { part: 'body', mult: 1 };
    if (aim === 1) return d <= 5 ? { part: 'head', mult: 1.25, head: true } : null;
    return d <= 3 ? { part: 'legs', mult: 0.7 } : null;
  }

  takeHit({ dmg, zone, dir }) {
    if (!this.targetable) return;
    this.bleed(zone.part === 'head' ? 'head' : zone.part === 'legs' ? 'shinR' : zone.part === 'core' ? 'core' : 'chest', dir, dmg);
    this.hp -= dmg;
    if (this.hp <= 0) {
      this.hp = 0;
      this.game.state.stats.kills++;
      this.setState('collapse', 'collapse', { fade: 0.2 });
      this.game.sfxAt('roar', this.x, this.z, { gain: 1.2 });
      return;
    }
    if (this.weakened) { this.flinch(0.6); return; }
    this.poise += dmg;
    this.flinch(0.7);
    if (this.state === 'roar' || this.state === 'rise') return;
    if (!this.enraged && this.hp < this.maxHp * 0.5) {
      this.enraged = true;
      this.setState('roar', 'roar', { fade: 0.25 });
      return;
    }
    if (this.poise >= 135 && this.state !== 'charge') {
      this.poise = 0;
      this.setState('stagger', 'stagger', { fade: 0.08 });
    }
  }

  s_walk(dt) {
    const p = this.player, d = this.toPlayer();
    this.chargeCool -= dt;
    this.play('walk', { fade: 0.35 });
    if (p.state === 'dead') { this.play('idle', { fade: 0.6 }); return; }
    const speed = (this.enraged ? 1.15 : 0.9) * this.diff.speed;
    if (this.cool <= 0 && Math.abs(this.bearing()) < 0.8) {
      if (d < 2.1 && Math.random() < 0.55) { this.setState('sweep', 'sweep'); this.game.sfxAt('snarl', this.x, this.z); return; }
      if (d < 2.5) { this.setState('slam', 'slam'); return; }
      if (d > 4.6 && this.chargeCool <= 0 && this.room.collision.walkClear(this.x, this.z, p.x, p.z, 0.3)) { this.setState('charge', 'charge', { fade: 0.35 }); this.game.sfxAt('roar', this.x, this.z, { gain: 0.8 }); return; }
    }
    if (d > 1.35) {
      this.navigate(p.x, p.z, speed, dt, 1.9);
      if (this.stride((MAGISTRATE_GAIT.stance * speed) / MAGISTRATE_GAIT.travel, dt)) { this.game.sfxAt('bossStep', this.x, this.z); this.game.cams.shake = Math.max(this.game.cams.shake, 0.1); }
    } else this.face(p.x, p.z, 2.2, dt);
  }

  s_charge(dt) {
    const p = this.player, speed = 3.35 * this.diff.speed;
    if (this.t < 0.45) { this.face(p.x, p.z, 3, dt); return; }
    this.face(p.x, p.z, 0.75, dt);
    const res = this.slide(Math.sin(this.yaw) * speed * dt, Math.cos(this.yaw) * speed * dt, 0.46);
    if (this.stride((MAGISTRATE_GAIT.stance * speed) / MAGISTRATE_GAIT.travel * 0.8, dt)) { this.game.sfxAt('bossStep', this.x, this.z, { gain: 1.2 }); this.game.cams.shake = Math.max(this.game.cams.shake, 0.2); }
    if (this.toPlayer() < 1.15 && Math.abs(this.bearing()) < 1.1) {
      p.hurt(22, this, { knock: 2 });
      this.chargeCool = 7; this.cool = 1.4;
      this.setState('sweep', 'sweep'); this.t = 0.55; this.anim.seek(0.55); this.did = true;
      return;
    }
    if (res.hit && res.moved < speed * dt * 0.4) {
      this.impact(this.x + Math.sin(this.yaw) * 0.7, this.z + Math.cos(this.yaw) * 0.7, 0.8, { shake: 0.7 });
      this.chargeCool = 8; this.poise = 0;
      this.setState('stagger', 'stagger', { fade: 0.08 });
      return;
    }
    if (this.t > 2.25) { this.chargeCool = 6; this.cool = 0.6; this.setState('walk', 'walk', { fade: 0.35 }); }
  }

  s_slam(dt) {
    if (this.t < 0.55) this.face(this.player.x, this.player.z, 2.4, dt);
    if (!this.did && this.t > 0.3) {
      this.did = true;
      this.mark = { x: this.x + Math.sin(this.yaw) * 1.35 - Math.cos(this.yaw) * 0.12, z: this.z + Math.cos(this.yaw) * 1.35 + Math.sin(this.yaw) * 0.12 };
      this.game.fx.marker(this.mark.x, this.mark.z, 1.35, 0.72);
      this.game.sfxAt('swish', this.x, this.z, { gain: 1.4 });
    }
    if (!this.did2 && this.t >= 1.02) {
      this.did2 = true;
      this.impact(this.mark.x, this.mark.z, 1.35);
      this.strikeAt(this.mark.x, this.mark.z, 1.35, 30, 1.8);
    }
    if (this.t >= 1.95) { this.cool = this.enraged ? 0.6 : 1.3; this.setState('walk', 'walk', { fade: 0.3 }); }
  }

  s_sweep(dt) {
    if (this.t < 0.45) this.face(this.player.x, this.player.z, 2.8, dt);
    if (this.t > 0.6 && !this.swung) { this.swung = true; this.game.sfxAt('swish', this.x, this.z, { gain: 1.6 }); }
    if (!this.did && this.t >= 0.63 && this.t <= 0.9 && this.toPlayer() < 2.6 && Math.abs(this.bearing()) < 1.4) {
      this.did = true;
      this.player.hurt(22, this, { knock: 2.1 });
    }
    if (this.t >= 1.55) { this.swung = false; this.cool = this.enraged ? 0.7 : 1.4; this.setState('walk', 'walk', { fade: 0.3 }); }
  }

  s_stagger(dt) {
    if (this.t < 0.4) this.slide(-Math.sin(this.yaw) * 0.6 * dt, -Math.cos(this.yaw) * 0.6 * dt, 0.45);
    if (this.t >= 0.95) { this.setState('weak', 'weak', { fade: 0.2 }); this.game.sfxAt('thud', this.x, this.z, { gain: 1.2 }); }
  }

  s_weak() { if (this.t > 4) this.setState('rise', 'rise', { fade: 0.25 }); }
  s_rise() { if (this.t >= 2.45) { this.cool = 0.5; this.setState('walk', 'walk', { fade: 0.35 }); } }

  s_roar() {
    if (!this.did && this.t > 0.45) {
      this.did = true;
      this.game.sfxAt('roar', this.x, this.z, { gain: 1.4 });
      this.game.cams.shake = 1;
      this.game.input.rumble(0.7, 0.9, 900);
      this.game.say('magistrate', 'ORDER!');
      if (this.toPlayer() < 4.5) this.player.stun(0.9);
    }
    if (this.t >= 2.3) { this.cool = 0.3; this.chargeCool = 0.5; this.setState('walk', 'walk', { fade: 0.3 }); }
  }

  s_collapse() {
    if (!this.did && this.t > 1.7) { this.did = true; this.impact(this.x, this.z, 1, { debris: 6, shake: 0.7 }); this.game.fx.pool(this.x, this.z, 2.4, { y: this.y }); }
    if (this.t >= 2.9) { this.setState('dead'); this.dead = true; this.shadow.visible = false; this.game.script('magistrateDown'); }
  }
}

// ================================================================== FORM II
export class Beast extends Boss {
  constructor(game) {
    const model = cachedModel('beast', buildBeast);
    super(game, model, quadClips(model.rig, { heavy: true }), { radius: 0.75, shadow: 1.15 }, 500);
    this.form = 2;
    this.shriekT = 11;
    this.setState('intro', 'crouch', { fade: 0 });
  }

  get targetable() { return !this.dead && !['intro', 'death'].includes(this.state); }

  begin() { this.setState('stalk', 'creep'); this.cool = 1.5; this.chargeCool = 3; }

  hitTest(aim, d) {
    const w = this.state === 'winded' ? 1.5 : 1;
    if (aim === 0) return { part: 'body', mult: w };
    if (aim === 1) return d <= 4.2 ? { part: 'sacs', mult: 1.6 * w } : null;
    return d <= 3.5 ? { part: 'legs', mult: 0.9 * w } : null;
  }

  takeHit({ dmg, zone, dir }) {
    if (!this.targetable) return;
    this.bleed(zone.part === 'sacs' ? 'sacB' : zone.part === 'legs' ? 'handR' : 'chest', dir, dmg);
    if (zone.part === 'sacs') this.game.fx.blood(this.bonePos('sacA'), dir, 14, 'ichor');
    this.hp -= dmg;
    if (this.hp <= 0) {
      this.hp = 0;
      this.game.state.stats.kills++;
      this.setState('death', 'death', { fade: 0.15 });
      this.game.sfxAt('keen', this.x, this.z, { gain: 1.3 });
      return;
    }
    this.poise += dmg;
    this.flinch(0.6);
    if (this.poise > 120 && ['stalk', 'claw', 'shriek'].includes(this.state)) { this.poise = 0; this.setState('hurt', 'hurt', { fade: 0.08 }); }
  }

  s_hurt() { if (this.t >= 0.5) this.setState('stalk', 'creep', { fade: 0.25 }); }

  s_stalk(dt) {
    const p = this.player, d = this.toPlayer();
    this.chargeCool -= dt;
    this.shriekT -= dt;
    this.play('creep', { fade: 0.35 });
    if (p.state === 'dead') { this.play('crouch', { fade: 0.6 }); return; }
    if (this.shriekT <= 0) { this.shriekT = this.game.rng.range(13, 18); this.setState('shriek', 'shriek', { fade: 0.25 }); return; }
    if (this.cool <= 0) {
      if (d < 2.15 && Math.abs(this.bearing()) < 1) { this.params.swipe = this.bearing() > 0 ? 'L' : 'R'; this.setState('claw', 'claw', { fade: 0.15 }); return; }
      if (d > 2.6 && d < 8.5 && Math.abs(this.bearing()) < 0.6) {
        if (this.chargeCool <= 0 && this.room.collision.walkClear(this.x, this.z, p.x, p.z, 0.35)) { this.setState('charge', 'run', { fade: 0.25 }); return; }
        if (d < 5.5) { this.setState('windup', 'windup', { fade: 0.2 }); this.game.sfxAt('snarl', this.x, this.z, { gain: 1.3 }); return; }
      }
    }
    const sp = 1.05 * this.diff.speed;
    if (d > 1.6) { this.navigate(p.x, p.z, sp, dt, 2.1); const G = QUAD_GAIT.creep; if (this.stride((G.stance * sp) / (G.travel * (this.model.k || 1)), dt)) this.game.sfxAt('step', this.x, this.z, { surface: 'stone', gain: 1.4 }); }
    else this.face(p.x, p.z, 2.6, dt);
  }

  s_charge(dt) {
    const p = this.player, sp = 3.7 * this.diff.speed;
    this.face(p.x, p.z, this.t < 0.3 ? 4 : 0.9, dt);
    const res = this.slide(Math.sin(this.yaw) * sp * dt, Math.cos(this.yaw) * sp * dt, 0.55);
    const G = QUAD_GAIT.run;
    if (this.stride((G.stance * sp) / (G.travel * (this.model.k || 1)), dt)) { this.game.sfxAt('bossStep', this.x, this.z, { gain: 0.8 }); this.game.cams.shake = Math.max(this.game.cams.shake, 0.16); }
    if (this.toPlayer() < 1.45 && Math.abs(this.bearing()) < 1.1) { p.hurt(20, this, { knock: 2.4 }); this.chargeCool = 6.5; this.cool = 1.5; this.setState('stalk', 'creep', { fade: 0.4 }); return; }
    if ((res.hit && res.moved < sp * dt * 0.4) || this.t > 1.7) {
      this.chargeCool = 6;
      if (res.hit) { this.impact(this.x + Math.sin(this.yaw), this.z + Math.cos(this.yaw), 0.8, { shake: 0.6 }); this.setState('winded', 'winded', { fade: 0.2 }); }
      else { this.cool = 0.6; this.setState('stalk', 'creep', { fade: 0.35 }); }
    }
  }

  s_claw(dt) {
    if (this.t < 0.28) this.face(this.player.x, this.player.z, 3.4, dt);
    if (!this.did && this.t > 0.42) {
      this.did = true;
      this.game.sfxAt('swish', this.x, this.z, { gain: 1.5 });
      if (this.toPlayer() < 2.2 && Math.abs(this.bearing()) < 1.25) this.player.hurt(21, this, { knock: 1.6, toxin: 0.15 });
    }
    if (this.t >= 0.75) { this.cool = 1.1; this.setState('stalk', 'creep', { fade: 0.3 }); }
  }

  s_shriek() {
    if (!this.did && this.t > 0.55) {
      this.did = true;
      this.game.sfxAt('keen', this.x, this.z, { gain: 1.5 });
      this.game.cams.shake = 0.85;
      this.game.input.rumble(0.4, 1, 900);
      if (this.toPlayer() < 7) this.player.stun(1.0);
    }
    if (this.t >= 2.0) { this.cool = 0; this.setState('stalk', 'creep', { fade: 0.3 }); }
  }

  s_windup(dt) {
    const p = this.player;
    this.face(p.x, p.z, 3.5, dt);
    if (!this.did && this.t > 0.05) {
      this.did = true;
      const res = this.room.collision.resolve(p.x, p.z, 0.4);
      this.to = { x: res.x, z: res.z };
      this.game.fx.marker(this.to.x, this.to.z, 1.15, 1.32);
    }
    if (this.t >= 0.8) { this.from = { x: this.x, z: this.z }; this.face(this.to.x, this.to.z); this.setState('pounce', 'pounce', { fade: 0.08 }); this.game.sfxAt('roar', this.x, this.z); }
  }

  s_pounce() {
    const k = clamp(this.t / 0.58);
    const back = 0.55;
    const tx = this.to.x - Math.sin(this.yaw) * back, tz = this.to.z - Math.cos(this.yaw) * back;
    const res = this.room.collision.resolve(this.from.x + (tx - this.from.x) * k, this.from.z + (tz - this.from.z) * k, 0.5);
    this.x = res.x; this.z = res.z;
    if (!this.did && this.t >= 0.57) {
      this.did = true;
      this.impact(this.to.x, this.to.z, 1.15, { shake: 0.8 });
      this.strikeAt(this.to.x, this.to.z, 1.15, 28, 1.9);
    }
    if (this.t >= 0.72) this.setState('winded', 'winded', { fade: 0.2 });
  }

  s_winded() { if (this.t > 1.75) { this.cool = 0.9; this.setState('stalk', 'creep', { fade: 0.4 }); } }

  s_death() {
    if (!this.did && this.t > 1.2) { this.did = true; this.impact(this.x, this.z, 1.2, { debris: 8 }); this.game.fx.pool(this.x, this.z, 3, { y: this.y }); }
    if (this.t >= 2.2) { this.setState('dead'); this.dead = true; this.shadow.visible = false; this.game.script('beastDown'); }
  }
}

// ================================================================= FORM III
const T_ANGLE = [-2.35, -1.55, -0.85, 0.85, 1.55, 2.35];
const spikeMat = new THREE.MeshLambertMaterial({ color: 0x6e3a36 });

export class Colossus extends Boss {
  constructor(game) {
    const model = cachedModel('colossus', buildColossus);
    super(game, model, colossusClips(model.rig), { radius: 1.35, shadow: 1.9 }, 400);
    this.form = 3;
    this.params.strikes = new Array(TENDRILS).fill(-1);
    this.params.aims = new Array(TENDRILS).fill(0);
    this.live = [];
    this.attacks = 0;
    this.nextExpose = 3;
    this.bellCool = 0;
    this.setState('intro', 'idle', { fade: 0 });
  }

  get fixed() { return true; }
  get targetable() { return !this.dead && !['intro', 'death'].includes(this.state); }
  get exposed() { return this.state === 'exposed' || this.state === 'falter'; }

  place(x, z, yaw) {
    super.place(x, z, yaw);
    if (this.room && !this.col) this.col = this.room.circle(x, z, 1.35, { id: 'colossus' });
    if (this.col) { this.col.x = x; this.col.z = z; this.room.collision.grid = null; }
  }

  keepOff() {}

  dispose() { if (this.room) this.room.collision.remove('colossus'); super.dispose(); }

  begin() { this.setState('roar', 'roar', { fade: 0.3 }); this.cool = 1; }

  hitTest(aim, d, def) {
    const m = def?.melee ? 2 : 1;
    if (this.exposed && (aim >= 0 || def?.melee)) return { part: 'heart', mult: 1.8 * m };
    return { part: 'body', mult: 0.35 * m };
  }

  takeHit({ dmg, zone, dir }) {
    if (!this.targetable) return;
    this.bleed(zone.part === 'heart' ? 'heart' : 'chest', dir, dmg);
    if (zone.part !== 'heart') this.game.fx.sparks(this.bonePos('chest'), 5);
    this.hurtCol(dmg);
    if (zone.part === 'heart' && this.state === 'exposed') this.flinch(0.8);
  }

  hurtCol(dmg) {
    if (this.state === 'falter') return;
    this.hp -= dmg;
    if (this.hp <= 1) {
      this.hp = 1;
      this.params.strikes.fill(-1); this.live = [];
      this.setState('falter', 'exposed', { fade: 0.4 });
      this.game.sfxAt('roar', this.x, this.z, { gain: 1.3 });
      this.game.story.falter();
    }
  }

  /** The great bell is the one thing it cannot bear. */
  bell() {
    if (this.dead || this.state === 'falter' || this.state === 'intro') return false;
    if (this.bellCool > 0) return false;
    this.bellCool = 22;
    this.params.strikes.fill(-1); this.live = [];
    this.setState('exposed', 'exposed', { fade: 0.35 });
    this.exposeFor = 6.5;
    this.game.sfxAt('roar', this.x, this.z, { gain: 1.1 });
    this.hurtCol(40);
    return true;
  }

  update(dt) {
    this.bellCool -= dt;
    this.updateStrikes(dt);
    super.update(dt);
  }

  updateStrikes(dt) {
    const p = this.params;
    for (let n = this.live.length - 1; n >= 0; n--) {
      const s = this.live[n];
      s.t += dt;
      if (s.t < 0) continue;
      const k = s.t / 1.65;
      p.strikes[s.i] = clamp(k);
      if (!s.warned) { s.warned = true; this.game.fx.marker(s.x, s.z, 0.75, 1.08); }
      if (!s.hit && k >= 0.66) {
        s.hit = true;
        this.impact(s.x, s.z, 0.75, { debris: 7, shake: 0.45 });
        this.strikeAt(s.x, s.z, 0.75, 18, 1.2);
        if (dist2d(this.x, this.z, s.x, s.z) > 2.3) this.erupt(s.x, s.z);
      }
      if (k >= 1) { p.strikes[s.i] = -1; this.live.splice(n, 1); }
    }
    if (!this.live.length) p.strikes.fill(-1);
  }

  /** Growth bursting up through the roof where a tendril burrowed to. */
  erupt(x, z) {
    for (let j = 0; j < 5; j++) {
      const h = j ? 0.5 + Math.random() * 0.5 : 1.35, rad = j ? 0.09 : 0.17;
      const geo = new THREE.ConeGeometry(rad, h, 7, 4);
      geo.translate(0, h / 2, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / h; pos.setX(i, pos.getX(i) + Math.sin(y * 4 + j) * 0.09 * y); }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, spikeMat);
      const a = j * 1.7, r = j ? 0.38 : 0;
      m.position.set(x + Math.sin(a) * r, -h, z + Math.cos(a) * r);
      m.rotation.set(j ? Math.cos(a) * 0.4 : 0, a, j ? -Math.sin(a) * 0.4 : 0);
      this.room.dynamicRoot.add(m);
      this.extras.push({ obj: m, t: 0, life: 1.15, step: (t) => { const up = t < 0.12 ? t / 0.12 : t > 0.75 ? 1 - (t - 0.75) / 0.4 : 1; m.position.y = -h * (1 - clamp(up)); } });
    }
  }

  s_idle() {
    this.play('idle', { fade: 0.5 });
    const p = this.player;
    if (p.state === 'dead' || this.cool > 0) return;
    if (this.attacks >= this.nextExpose) {
      this.attacks = 0;
      this.nextExpose = 3 + (Math.random() < 0.5 ? 1 : 0);
      this.exposeFor = 4.8;
      this.setState('exposed', 'exposed', { fade: 0.5 });
      this.game.sfxAt('moan', this.x, this.z, { gain: 1.6 });
      return;
    }
    this.attacks++;
    const d = this.toPlayer(), br = this.bearing();
    const r = Math.random();
    if (d <= 3.5 && Math.abs(br) < 1.7 && r < 0.62) {
      if (r < 0.2) { this.setState('cross', 'cross', { fade: 0.3 }); this.game.sfxAt('snarl', this.x, this.z, { gain: 1.4 }); return; }
      const S = br >= 0 ? 'L' : 'R';
      const dx = p.x - this.x, dz = p.z - this.z;
      this.params.slamX = clamp(dx, -1.9, 1.9);
      this.params.slamZ = clamp(dz, 0.9, 2.9);
      this.mark = { x: this.x + this.params.slamX, z: this.z + this.params.slamZ };
      this.setState(`slam${S}`, `slam${S}`, { fade: 0.3 });
      return;
    }
    if (r > 0.86 && this.hp < this.maxHp * 0.7) { this.setState('roar', 'roar', { fade: 0.35 }); this.rain = true; return; }
    this.launchTendrils();
  }

  launchTendrils() {
    const p = this.player;
    const count = this.hp < this.maxHp * 0.5 ? 3 : 2;
    const pool = [1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, count);
    pool.forEach((i, n) => {
      const lead = n === 0 ? 0 : 1.1;
      const x = p.x + (Math.random() - 0.5) * lead * 2, z = Math.max(this.z + 0.4, p.z + (Math.random() - 0.5) * lead * 2);
      const res = this.room.collision.resolve(x, z, 0.3);
      const local = Math.atan2(res.x - this.x, res.z - this.z) - this.yaw;
      this.params.aims[i] = clamp(angleDiff(T_ANGLE[i], local), -0.9, 0.9);
      this.live.push({ i, x: res.x, z: res.z, t: -n * 0.42 });
    });
    this.setState('strike', 'idle', { fade: 0.4, restart: false });
    this.game.sfxAt('squelch', this.x, this.z, { gain: 1.4 });
  }

  s_strike() { if (!this.live.length && this.t > 0.4) { this.cool = this.game.rng.range(1, 1.9); this.setState('idle', 'idle', { fade: 0.4, restart: false }); } }

  slamState(S) {
    if (!this.did && this.t > 0.2) { this.did = true; this.game.fx.marker(this.mark.x, this.mark.z, 1.15, 1.04); this.game.sfxAt('swish', this.x, this.z, { gain: 1.6 }); }
    if (!this.did2 && this.t >= 1.24) { this.did2 = true; this.impact(this.mark.x, this.mark.z, 1.15); this.strikeAt(this.mark.x, this.mark.z, 1.15, 28, 1.8); }
    if (this.t >= 2.4) { this.cool = this.game.rng.range(0.9, 1.6); this.setState('idle', 'idle', { fade: 0.45 }); }
    void S;
  }
  s_slamL() { this.slamState('L'); }
  s_slamR() { this.slamState('R'); }

  s_cross() {
    if (!this.did && this.t > 0.25) { this.did = true; for (let a = -1.1; a <= 1.15; a += 0.55) this.game.fx.marker(this.x + Math.sin(a) * 2.35, this.z + Math.cos(a) * 2.35, 0.62, 1.05); }
    if (this.t > 1.18 && !this.swung) { this.swung = true; this.game.sfxAt('swish', this.x, this.z, { gain: 2 }); this.game.cams.shake = 0.4; }
    if (!this.did2 && this.t >= 1.25 && this.t <= 1.55 && this.toPlayer() < 3.15 && Math.abs(this.bearing()) < 1.5) { this.did2 = true; this.player.hurt(24, this, { knock: 2.4 }); }
    if (this.t >= 2.6) { this.swung = false; this.cool = 1.4; this.setState('idle', 'idle', { fade: 0.45 }); }
  }

  s_roar() {
    if (!this.did && this.t > 0.55) {
      this.did = true;
      this.game.sfxAt('roar', this.x, this.z, { gain: 1.7 });
      this.game.cams.shake = 1.1;
      this.game.input.rumble(0.8, 1, 1100);
      if (this.rain) {
        const p = this.player;
        this.falling = [0, 1, 2].map((n) => { const res = this.room.collision.resolve(p.x + (n ? (Math.random() - 0.5) * 3.4 : 0), p.z + (n ? (Math.random() - 0.5) * 3.4 : 0), 0.3); this.game.fx.marker(res.x, res.z, 0.85, 1.35); return { x: res.x, z: res.z }; });
      } else if (this.toPlayer() < 5) this.player.stun(0.8);
    }
    if (this.falling && this.t > 1.9) { for (const f of this.falling) { this.impact(f.x, f.z, 0.85, { debris: 22, shake: 0.6 }); this.strikeAt(f.x, f.z, 0.85, 15, 0.8); } this.falling = null; this.rain = false; }
    if (this.t >= 2.6) { this.cool = 0.9; this.setState('idle', 'idle', { fade: 0.45 }); }
  }

  s_exposed() { if (this.t > this.exposeFor) { this.cool = 1.1; this.setState('idle', 'idle', { fade: 0.7 }); } }
  s_falter() { this.cool = 99; }

  finish() {
    this.game.state.stats.kills++;
    this.setState('death', 'death', { fade: 0.2 });
    this.params.strikes.fill(-1); this.live = [];
  }

  s_death() {
    if (!this.did && this.t > 2.1) { this.did = true; this.game.fx.burstHead(this.bonePos('heart'), new THREE.Vector3(0, 0, 1)); this.game.sfxAt('burst', this.x, this.z, { gain: 1.5 }); this.game.cams.shake = 1; }
    if (!this.did2 && this.t > 4.0) { this.did2 = true; this.impact(this.x, this.z + 1.2, 1.5, { debris: 30 }); this.game.fx.pool(this.x, this.z + 0.7, 4.4, { y: this.y }); this.dead = true; this.shadow.visible = false; }
  }
}

export function spawnBoss(game, form, x, z, yaw = 0) {
  const boss = form === 1 ? new Magistrate(game) : form === 2 ? new Beast(game) : new Colossus(game);
  boss.enter(game.room);
  boss.place(x, z, yaw);
  boss.animate(0);
  return boss;
}
