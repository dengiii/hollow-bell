// Enemy behaviour. Every creature is a small state machine: dormant / idle / patrol,
// then alert, then aggression, with reactions that depend on where it was hit.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { cachedModel, hollowInstance, buildDunne, buildAshby } from '../art/characters/people.js';
import { buildKeener } from '../art/characters/monsters.js';
import { hollowClips, humanClips, cadence } from '../art/anim/human.js';
import { quadClips, QUAD_GAIT } from '../art/anim/monsters.js';
import { DIFFICULTY } from './data.js';
import { angleDiff, yawTo, rng, dist2d, hashStr } from '../core/util.js';

export class Enemy extends Actor {
  constructor(game, def, model, clips, opts) {
    super(model, clips, opts);
    this.game = game;
    this.def = def;
    this.type = def.type;
    this.key = `${game.room.id}:${def.key}`;
    this.rand = rng(hashStr(this.key) + (def.seed || 0));
    this.fixed = !!def.fixed;
    this.state = 'idle';
    this.t = 0;
    this.cool = 0;
    this.pathT = 0;
    this.route = null;
    this.dead = false;
    this.params.seed = def.seed || 0;
    this.params.variant = (def.seed || 0) % 3;
    this.params.hitSide = 1;
    this.voiceT = this.rand.range(1, 5);
  }

  get diff() { return DIFFICULTY[this.game.state.difficulty]; }
  get player() { return this.game.player; }
  get lying() { return false; }
  get lurking() { return false; }
  get targetable() { return !this.dead; }
  get solid() { return !this.dead && !this.lying && !this.fixed; }
  get aware() { return false; }

  setState(state, clip, o = {}) {
    this.state = state;
    this.t = 0;
    this.did = false;
    if (clip) this.play(clip, { restart: true, fade: 0.2, ...o });
  }

  toPlayer() { return this.distTo(this.player); }
  bearing(o = this.player) { return angleDiff(this.yaw, yawTo(this.x, this.z, o.x, o.z)); }

  canSee(range = 9, cone = 0.96) {
    if (this.player.state === 'dead') return false;
    const d = this.toPlayer();
    if (d > range) return false;
    if (d > 1.3 && Math.abs(this.bearing()) > cone) return false;
    return this.room.collision.sightClear(this.x, this.z, this.player.x, this.player.z);
  }

  /** Walk toward a point around furniture. Returns distance remaining. */
  navigate(tx, tz, speed, dt, rate = 2.4) {
    this.pathT -= dt;
    if (this.pathT <= 0 || !this.route?.length) {
      this.route = this.room.collision.path(this.x, this.z, tx, tz);
      this.pathT = 0.4 + this.rand() * 0.15;
    }
    let [wx, wz] = this.route[0];
    if (this.route.length > 1 && dist2d(this.x, this.z, wx, wz) < 0.28) { this.route.shift(); [wx, wz] = this.route[0]; }
    this.face(wx, wz, rate, dt);
    const off = Math.abs(angleDiff(this.yaw, yawTo(this.x, this.z, wx, wz)));
    if (off < 1.25) {
      const k = speed * dt * (1 - off * 0.45);
      this.slide(Math.sin(this.yaw) * k, Math.cos(this.yaw) * k);
    }
    return dist2d(this.x, this.z, tx, tz);
  }

  /** Never share space with the player. */
  keepOff() {
    if (!this.solid || this.state === 'bite') return;
    const p = this.player, dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz), m = this.radius + p.radius;
    if (d < m && d > 1e-4) this.slide((dx / d) * (m - d) * 0.6, (dz / d) * (m - d) * 0.6);
  }

  update(dt) {
    this.t += dt;
    this.cool -= dt;
    this['s_' + this.state]?.(dt);
    if (!this.dead) this.keepOff();
    if (!this.dead || this.t < 3) this.animate(dt);
    else this.sync();
  }

  cutsceneUpdate(dt) { this.updateMover(dt); if (!this.dead || this.t < 3) this.animate(dt); }

  hear() {}
  release() {}

  persist() { this.game.state.enemies[this.key] = { dead: true, x: this.x, z: this.z, yaw: this.yaw, clip: this.corpseClip, headless: this.headless }; }

  /** Restore a body left behind on an earlier visit. */
  restoreDead(saved) {
    this.dead = true;
    this.hp = 0;
    this.state = 'dead';
    this.t = 10;
    this.x = saved.x; this.z = saved.z; this.yaw = saved.yaw;
    this.corpseClip = saved.clip;
    this.headless = saved.headless;
    if (this.headless) this.removeHead();
    this.anim.play(saved.clip, { fade: 0 });
    this.anim.seek(30);
  }

  removeHead() { this.model.rig.bone('head')?.scale.setScalar(0.02); this.headless = true; }
}

// ================================================================== HOLLOWS
export class Hollow extends Enemy {
  constructor(game, def) {
    const model = hollowInstance(def.kind, def.seed);
    super(game, def, model, hollowClips(model.rig), { radius: 0.3, shadow: 0.4 });
    const base = def.kind === 'dunne' ? 150 : this.rand.range(58, 90);
    this.maxHp = this.hp = base * this.diff.enemyHp;
    this.speed = this.rand.range(0.54, 0.8) * this.diff.speed;
    this.poise = 0;
    this.legDmg = 0;
    this.phase = this.rand();
    const mode = def.mode || 'idle';
    this.home = { yaw: def.yaw };
    this.patrol = def.path || null;
    this.leg = 0;
    if (mode === 'dormant') this.setState('dormant', 'corpse', { fade: 0 });
    else if (mode === 'feed') this.setState('feed', 'feed', { fade: 0 });
    else if (mode === 'bang') this.setState('bang', 'bang', { fade: 0 });
    else if (mode === 'patrol' && this.patrol) this.setState('patrol', 'walk', { fade: 0 });
    else this.setState('idle', 'idle', { fade: 0 });
    this.anim.seek(this.rand() * 6);
    if (def.hidden) this.shadow.visible = false;
  }

  get lying() {
    const s = this.state;
    return s === 'dormant' || s === 'down' || s === 'crawl' || s === 'crawlBite' || (s === 'fall' && this.t > 0.5) || (s === 'getup' && this.t < 1.05);
  }
  get lurking() { return this.state === 'dormant'; }
  get canBeBeheaded() { return !this.headless && !this.lying && this.state !== 'feed'; }
  get aware() { return ['alert', 'chase', 'lunge', 'bite', 'recover', 'crawl', 'crawlBite', 'stagger', 'fall', 'down', 'getup', 'rise'].includes(this.state); }

  hitTest(aim, d) {
    if (this.lying) return aim === -1 && d <= 4.5 ? { part: 'body', mult: 1 } : null;
    if (this.state === 'feed') {
      if (aim === 0) return { part: 'body', mult: 1 };
      return aim === -1 && d <= 3 ? { part: 'body', mult: 1.1 } : null;
    }
    if (aim === 0) return { part: 'body', mult: 1 };
    if (aim === 1) return d <= 2.7 ? { part: 'head', mult: 2.2, head: true } : null;
    return d <= 2.4 ? { part: 'legs', mult: 0.8 } : null;
  }

  takeHit({ dmg, zone, dir, headKill, from }) {
    if (this.dead) return;
    const g = this.game;
    const at = this.bonePos(this.lying ? 'chest' : zone.part === 'head' ? 'head' : zone.part === 'legs' ? 'shinL' : 'chest');
    g.fx.blood(at, dir, headKill ? 20 : 9 + Math.min(16, dmg / 5));
    g.sfxAt('flesh', this.x, this.z);
    this.params.hitSide = angleDiff(this.yaw, Math.atan2(-dir.x, -dir.z)) > 0 ? 1 : -1;
    if (headKill && this.canBeBeheaded) {
      g.fx.burstHead(at, dir);
      g.sfxAt('burst', this.x, this.z);
      this.removeHead();
      this.hp = 0;
    } else this.hp -= dmg;
    if (this.hp <= 0) { this.die(dir); return; }
    if (this.state === 'dormant') { this.wake(); return; }
    if (this.fixed) { this.flinch(1); return; }
    if (this.lying) { this.flinch(0.4); return; }
    this.poise += dmg;
    if (zone.part === 'legs') this.legDmg += dmg;
    if (this.state === 'bite') this.player.grabber = null;
    if (dmg >= 55 || this.legDmg >= 45) this.knockdown(dir, zone.part === 'legs');
    else if (this.poise >= 34) { this.poise = 0; this.knockDir = dir; this.setState('stagger', 'stagger', { fade: 0.08 }); }
    else {
      this.flinch(1);
      if (!this.aware) this.alert(from);
    }
  }

  flinch(k) {
    const s = this.params.hitSide;
    this.anim.addLayer(0.28, (pose, q) => {
      const a = Math.sin(Math.PI * q) * k;
      pose.add('chest', -0.24 * a, 0.2 * s * a, 0).add('head', -0.3 * a, -0.22 * s * a, 0);
    });
  }

  knockdown(dir, legs) {
    this.poise = 0;
    this.legDmg = 0;
    this.knockDir = dir;
    this.crawler = this.crawler || (legs && this.def.kind !== 'dunne' && this.rand() < 0.35);
    this.downFor = this.rand.range(2.2, 4.4);
    this.face(this.x - dir.x, this.z - dir.z);
    this.setState('fall', 'fall', { fade: 0.1 });
  }

  die(dir) {
    const lyingNow = this.lying, crawling = this.state === 'crawl' || this.state === 'crawlBite';
    if (this.state === 'bite' && this.player.grabber === this) this.player.grabber = null;
    this.dead = true;
    this.game.state.stats.kills++;
    this.game.sfxAt('zdie', this.x, this.z);
    if (crawling) this.corpseClip = 'proneCorpse';
    else if (lyingNow) this.corpseClip = 'corpse';
    else {
      const front = Math.abs(angleDiff(this.yaw, Math.atan2(-dir.x, -dir.z))) < 1.6;
      this.corpseClip = this.fixed || front && (this.headless || this.rand() < 0.65) ? 'corpse' : 'proneCorpse';
    }
    const clip = crawling || lyingNow ? this.corpseClip : this.corpseClip === 'corpse' ? 'fall' : 'dieFront';
    this.setState('dying', clip, { fade: crawling || lyingNow ? 0.35 : 0.12 });
    this.shadow.visible = false;
    this.persist();
  }

  s_dying() {
    if (this.t > 0.95 && !this.did) {
      this.did = true;
      if (!this.fixed) {
        this.game.sfxAt('thud', this.x, this.z);
        const p = this.bonePos('chest');
        this.game.fx.pool(p.x, p.z, this.headless ? 1.7 : 1.35, { y: this.y });
      }
    }
    if (this.fixed) this.yOffset = -Math.min(1.1, Math.max(0, this.t - 0.3) * 1.5);
  }

  restoreDead(saved) { super.restoreDead(saved); this.shadow.visible = false; if (this.fixed) this.yOffset = -1.1; }

  wake() {
    if (this.state !== 'dormant') return;
    this.setState('getup', 'getup', { fade: 0.3 });
    this.game.sfxAt('moan', this.x, this.z, { gain: 1.2 });
  }

  alert() {
    if (this.aware || this.dead || this.fixed) return;
    if (this.state === 'dormant') { this.wake(); return; }
    if (this.state === 'feed') { this.setState('rise', 'idle', { fade: 1.0 }); this.game.sfxAt('snarl', this.x, this.z); return; }
    this.setState('alert', 'idle', { fade: 0.25 });
    this.game.sfxAt('snarl', this.x, this.z, { gain: 0.8 });
  }

  hear(x, z) {
    if (this.dead || this.state === 'dormant') return;
    if (!this.aware) this.alert();
  }

  groan(dt, name = 'moan') {
    this.voiceT -= dt;
    if (this.voiceT <= 0) { this.voiceT = this.rand.range(3.5, 8); this.game.sfxAt(name, this.x, this.z, { gain: 0.75 }); }
  }

  s_dormant() {
    const w = this.def.wake;
    if (w && this.game.state.flags[w] && this.toPlayer() < (this.def.kind === 'dunne' ? 4.2 : 3.2)) this.wake();
  }

  s_feed(dt) {
    this.groan(dt, 'bite');
    if (this.toPlayer() < 3.3 && this.room.collision.sightClear(this.x, this.z, this.player.x, this.player.z)) this.alert();
  }

  s_rise(dt) {
    if (this.t > 0.5) this.face(this.player.x, this.player.z, 2.4, dt);
    if (this.t > 1.5) this.setState('chase', 'walk', { fade: 0.3 });
  }

  s_bang(dt) {
    this.groan(dt, 'bang');
    this.play('bang', { fade: 0.3 });
    if (this.cool <= 0 && this.toPlayer() < 1.15 && this.player.canBeGrabbed && this.player.grab(this)) this.setState('bite', 'bite', { fade: 0.15 });
  }

  s_idle(dt) {
    this.play('idle', { fade: 0.4 });
    this.groan(dt);
    if (this.canSee() || this.toPlayer() < 1.2) this.alert();
  }

  s_patrol(dt) {
    const [tx, tz] = this.patrol[this.leg];
    this.play('walk', { fade: 0.4 });
    const d = this.navigate(tx, tz, this.speed * 0.72, dt, 1.6);
    this.stride(cadence('shamble', this.speed * 0.72), dt);
    if (d < 0.35) { this.leg = (this.leg + 1) % this.patrol.length; this.route = null; }
    this.groan(dt);
    if (this.canSee() || this.toPlayer() < 1.2) this.alert();
  }

  s_alert(dt) {
    this.face(this.player.x, this.player.z, 2.6, dt);
    if (this.t > 0.55) this.setState('chase', 'walk', { fade: 0.3 });
  }

  s_chase(dt) {
    const p = this.player;
    if (p.state === 'dead') { this.play('idle', { fade: 0.5 }); return; }
    const d = this.toPlayer();
    this.groan(dt, this.rand() < 0.5 ? 'moan' : 'snarl');
    if (d < 1.28 && this.cool <= 0 && Math.abs(this.bearing()) < 0.9) { this.setState('lunge', 'lunge', { fade: 0.12 }); return; }
    if (d < 0.78) { this.face(p.x, p.z, 2.6, dt); this.play('idle', { fade: 0.3 }); return; }
    this.play('walk', { fade: 0.3 });
    const burst = d < 2.4 ? 1.16 : 1;
    this.navigate(p.x, p.z, this.speed * burst, dt, 2.3);
    this.stride(cadence('shamble', this.speed * burst), dt);
  }

  s_lunge(dt) {
    const p = this.player;
    if (this.t < 0.34) this.face(p.x, p.z, 3.4, dt);
    if (this.t > 0.16 && this.t < 0.44 && this.toPlayer() > 0.66) this.slide(Math.sin(this.yaw) * 1.25 * dt, Math.cos(this.yaw) * 1.25 * dt);
    if (this.t >= 0.4 && !this.did) {
      this.did = true;
      if (this.toPlayer() < 1.15 && Math.abs(this.bearing()) < 0.9 && p.canBeGrabbed && p.grab(this)) { this.setState('bite', 'bite', { fade: 0.12 }); return; }
      this.game.sfxAt('swish', this.x, this.z);
    }
    if (this.t >= 0.62) { this.cool = 1.3; this.setState('recover', 'idle', { fade: 0.35 }); }
  }

  s_recover() { if (this.t > 0.55) this.setState('chase', 'walk', { fade: 0.3 }); }

  s_bite(dt) {
    const p = this.player;
    if (p.grabber !== this) { this.release(true); return; }
    this.face(p.x, p.z, 12, dt);
    p.face(this.x, this.z, 12, dt);
    if (!this.fixed) {
      const dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz) || 1;
      const want = 0.6;
      this.slide((p.x + (dx / d) * want - this.x) * Math.min(1, dt * 10), (p.z + (dz / d) * want - this.z) * Math.min(1, dt * 10), 0.2);
    }
  }

  release(escaped) {
    if (this.dead) return;
    if (this.fixed) { this.cool = 3.2; this.setState('bang', 'bang', { fade: 0.35 }); return; }
    if (!escaped) { this.setState('gloat', 'idle', { fade: 0.4 }); return; }
    this.cool = 2.4;
    this.knockDir = new THREE.Vector3(this.x - this.player.x, 0, this.z - this.player.z).normalize();
    this.shoved = true;
    this.setState('stagger', 'stagger', { fade: 0.08 });
  }

  s_gloat() { if (this.t > 1.6) this.setState('feed', 'feed', { fade: 1.1 }); }

  s_stagger(dt) {
    if (this.t < 0.36) {
      const sp = this.shoved ? 2.1 : 0.75;
      this.slide(this.knockDir.x * sp * dt, this.knockDir.z * sp * dt);
    }
    if (this.t >= 0.72) { this.shoved = false; this.setState('chase', 'walk', { fade: 0.3 }); }
  }

  s_fall(dt) {
    if (this.t < 0.5) this.slide(this.knockDir.x * 0.8 * dt, this.knockDir.z * 0.8 * dt);
    if (this.t > 0.95 && !this.did) { this.did = true; this.game.sfxAt('thud', this.x, this.z); }
    if (this.t >= 1.15) {
      if (this.crawler) { this.face(this.player.x, this.player.z); this.setState('crawl', 'crawl', { fade: 0.75 }); }
      else this.setState('down', 'down', { fade: 0.2 });
    }
  }

  s_down() { if (this.t > this.downFor) { this.setState('getup', 'getup', { fade: 0.2 }); this.game.sfxAt('moan', this.x, this.z); } }
  s_getup() { if (this.t >= 2.1) this.setState('chase', 'walk', { fade: 0.3 }); }

  s_crawl(dt) {
    const p = this.player;
    this.play('crawl', { fade: 0.4 });
    if (p.state === 'dead') return;
    const d = this.toPlayer();
    this.groan(dt, 'snarl');
    if (d < 0.98 && this.cool <= 0 && Math.abs(this.bearing()) < 1.2) { this.setState('crawlBite', 'crawlBite', { fade: 0.15 }); return; }
    if (d > 0.7) { this.navigate(p.x, p.z, 0.36 * this.diff.speed, dt, 1.7); this.stride(0.6 * this.diff.speed, dt); }
    else this.face(p.x, p.z, 1.7, dt);
  }

  s_crawlBite() {
    if (this.t > 0.42 && !this.did) {
      this.did = true;
      if (this.toPlayer() < 1.1 && this.player.hurt(8, this, { knock: 0.25 })) this.game.sfxAt('bite', this.x, this.z);
    }
    if (this.t > 1.05) { this.cool = 2.5; this.setState('crawl', 'crawl', { fade: 0.3 }); }
  }
}

// ================================================================== KEENERS
export class Keener extends Enemy {
  constructor(game, def) {
    const v = (def.seed || 0) % 2;
    const model = cachedModel(`keener:${v}`, () => buildKeener(1 + v * 4));
    super(game, def, model, quadClips(model.rig), { radius: 0.38, shadow: 0.6 });
    this.hp = 82 * this.diff.enemyHp;
    this.target = null;
    this.shriekCool = 0;
    this.idleFor = this.rand.range(1.5, 4);
    if (def.mode === 'dormant') this.setState('dormant', 'dormant', { fade: 0 });
    else this.setState('idle', 'crouch', { fade: 0 });
    this.anim.seek(this.rand() * 5);
  }

  get lying() { return this.state === 'dormant'; }
  get solid() { return !this.dead && this.state !== 'pounce'; }
  get aware() { return !['dormant', 'idle', 'dead', 'dying'].includes(this.state); }

  hitTest(aim, d) {
    if (this.state === 'pounce') return aim >= 0 ? { part: 'body', mult: 1.3 } : null;
    if (aim === 0) return d > 1.2 ? { part: 'body', mult: 1 } : null;
    if (aim === -1) return d <= 3.1 ? { part: 'body', mult: 1.1 } : null;
    return null;
  }

  takeHit({ dmg, dir }) {
    if (this.dead) return;
    const g = this.game;
    g.fx.blood(this.bonePos('chest'), dir, 10 + Math.min(18, dmg / 5));
    g.sfxAt('flesh', this.x, this.z);
    this.hp -= dmg;
    this.params.hitSide = angleDiff(this.yaw, Math.atan2(-dir.x, -dir.z)) > 0 ? 1 : -1;
    this.slide(dir.x * Math.min(0.45, dmg * 0.005), dir.z * Math.min(0.45, dmg * 0.005));
    if (this.hp <= 0) {
      this.dead = true;
      this.corpseClip = 'dead';
      g.state.stats.kills++;
      g.sfxAt('keen', this.x, this.z, { gain: 0.6 });
      this.setState('dying', 'death', { fade: 0.12 });
      this.shadow.visible = false;
      this.persist();
      return;
    }
    this.target = { x: this.player.x, z: this.player.z };
    this.setState('hurt', 'hurt', { fade: 0.07 });
  }

  restoreDead(saved) { super.restoreDead(saved); this.shadow.visible = false; }

  s_dying() { if (this.t > 1.2 && !this.did) { this.did = true; this.game.sfxAt('thud', this.x, this.z); this.game.fx.pool(this.x, this.z, 1.6, { y: this.y }); } }

  /** It cannot see; it knows where noises came from. */
  hear(x, z, loud) {
    if (this.dead) return;
    const d = dist2d(this.x, this.z, x, z);
    if (this.state === 'dormant') { if (d < loud * 0.9) { this.target = { x, z }; this.setState('idle', 'crouch', { fade: 0.9 }); this.idleFor = 0.9; this.game.sfxAt('clicks', this.x, this.z); } return; }
    if (d > loud * 1.15) return;
    this.target = { x, z };
    if (loud >= 15 && this.shriekCool <= 0 && (this.state === 'idle' || this.state === 'creep') && d > 2.4) { this.shriekCool = 16; this.setState('shriek', 'shriek', { fade: 0.2 }); }
  }

  clicks(dt) {
    this.voiceT -= dt;
    this.shriekCool -= dt;
    if (this.voiceT <= 0) { this.voiceT = this.rand.range(1.6, 4.2); this.game.sfxAt('clicks', this.x, this.z, { gain: 0.8 }); }
  }

  sense() {
    const p = this.player;
    if (p.state === 'dead') return false;
    if (this.toPlayer() < 0.9) { this.target = { x: p.x, z: p.z }; return true; }
    return false;
  }

  decide() {
    const p = this.player, d = this.toPlayer();
    if (!this.target || p.state === 'dead') return false;
    const hot = dist2d(this.target.x, this.target.z, p.x, p.z) < 1.3;
    if (!hot) return false;
    if (d < 1.4 && this.cool <= 0) { this.params.swipe = this.rand() < 0.5 ? 'L' : 'R'; this.setState('claw', 'claw', { fade: 0.14 }); return true; }
    if (d >= 1.7 && d < 4.3 && this.cool <= 0 && this.room.collision.walkClear(this.x, this.z, p.x, p.z, 0.2)) { this.setState('windup', 'windup', { fade: 0.2 }); this.game.sfxAt('snarl', this.x, this.z); return true; }
    return false;
  }

  s_dormant(dt) { if (this.toPlayer() < 0.9) this.hear(this.player.x, this.player.z, 3); }

  s_idle(dt) {
    this.clicks(dt);
    this.play('crouch', { fade: 0.4 });
    this.sense();
    if (this.decide()) return;
    if (this.target) { if (this.t > 0.35) { this.route = null; this.setState('creep', 'creep', { fade: 0.3 }); } return; }
    if (this.t > this.idleFor) {
      for (let i = 0; i < 6; i++) {
        const a = this.rand() * Math.PI * 2, r = this.rand.range(0.9, 2.2), x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r;
        if (this.room.collision.blocked(x, z, this.radius)) continue;
        this.target = { x, z, wander: true };
        break;
      }
      this.idleFor = this.rand.range(2, 5);
      this.t = 0;
    }
  }

  s_creep(dt) {
    this.clicks(dt);
    this.sense();
    if (this.decide()) return;
    if (!this.target) { this.setState('idle', 'crouch', { fade: 0.3 }); return; }
    const sp = (this.target.wander ? 0.5 : 0.95) * this.diff.speed;
    this.play('creep', { fade: 0.3 });
    const before = [this.x, this.z];
    const left = this.navigate(this.target.x, this.target.z, sp, dt, 3);
    const G = QUAD_GAIT.creep;
    this.stride((G.stance * sp) / (G.travel * this.model.k), dt);
    this.stuck = dist2d(before[0], before[1], this.x, this.z) < sp * dt * 0.2 ? (this.stuck || 0) + dt : 0;
    if (left < 0.45 || this.stuck > 1.2) { this.target = null; this.stuck = 0; this.setState('idle', 'crouch', { fade: 0.35 }); }
  }

  s_shriek() {
    const p = this.player;
    if (this.t > 0.45 && !this.did) {
      this.did = true;
      this.game.sfxAt('keen', this.x, this.z, { gain: 1.2 });
      this.game.cams.shake = Math.max(this.game.cams.shake, 0.35);
      if (this.toPlayer() < 6 && this.room.collision.sightClear(this.x, this.z, p.x, p.z)) p.stun(1.25);
      for (const e of this.game.enemies) if (e !== this && e.type !== 'keener') e.hear(p.x, p.z, 30);
      this.target = { x: p.x, z: p.z };
    }
    if (this.t >= 1.7) { this.cool = 0; this.setState('idle', 'crouch', { fade: 0.25 }); }
  }

  s_windup(dt) {
    const p = this.player;
    this.face(p.x, p.z, 4.5, dt);
    if (this.t >= 0.52) {
      const d = Math.min(4.2, this.toPlayer() + 0.35);
      this.leap = { x: Math.sin(this.yaw) * d, z: Math.cos(this.yaw) * d };
      this.setState('pounce', 'pounce', { fade: 0.08 });
      this.game.sfxAt('roar', this.x, this.z, { gain: 0.6 });
    }
  }

  s_pounce(dt) {
    if (this.t > 0.04 && this.t < 0.6) this.slide((this.leap.x * dt) / 0.56, (this.leap.z * dt) / 0.56, 0.26);
    if (!this.did && this.t > 0.2 && this.t < 0.66 && this.toPlayer() < 0.85) {
      this.did = true;
      this.player.hurt(22, this, { toxin: 0.5, knock: 1.5 });
    }
    if (this.t >= 0.7) { this.target = null; this.setState('winded', 'winded', { fade: 0.2 }); this.game.sfxAt('thud', this.x, this.z, { gain: 0.6 }); }
  }

  s_winded() { if (this.t > 1.35) { this.cool = 1.2; this.target = this.toPlayer() < 1.6 ? { x: this.player.x, z: this.player.z } : null; this.setState('idle', 'crouch', { fade: 0.4 }); } }

  s_claw(dt) {
    if (this.t < 0.3) this.face(this.player.x, this.player.z, 4, dt);
    if (this.t > 0.42 && !this.did) {
      this.did = true;
      this.game.sfxAt('swish', this.x, this.z);
      if (this.toPlayer() < 1.55 && Math.abs(this.bearing()) < 1.2) this.player.hurt(14, this, { toxin: 0.4 });
    }
    if (this.t >= 0.75) { this.cool = 1.1; this.setState('idle', 'crouch', { fade: 0.3 }); }
  }

  s_hurt() { if (this.t >= 0.45) { this.route = null; this.setState('creep', 'creep', { fade: 0.2 }); } }
}

// ===================================================================== NPCS
/** Story characters who stand (or sit) in a room and can be spoken to. */
export class Npc extends Enemy {
  constructor(game, def) {
    const dunne = def.type === 'dunne';
    const model = dunne ? cachedModel('dunne', () => buildDunne(false)) : cachedModel('ashby', buildAshby);
    super(game, def, model, humanClips(model.rig), { radius: dunne ? 0.42 : 0.32, shadow: 0.42 });
    this.baseClip = dunne ? 'sit' : 'idle';
    this.setState('npc', this.baseClip, { fade: 0 });
    if (dunne) this.shadow.position.z = 0.35;
  }

  get targetable() { return false; }
  get solid() { return true; }
  keepOff() {}
  update(dt) { this.t += dt; this.updateMover(dt); this.animate(dt); }
}

export function spawnEnemy(game, def) {
  const saved = game.state.enemies[`${game.room.id}:${def.key}`];
  let e;
  if (def.type === 'hollow') e = new Hollow(game, def);
  else if (def.type === 'keener') e = new Keener(game, def);
  else e = new Npc(game, def);
  e.enter(game.room);
  if (saved?.dead) { e.restoreDead(saved); e.animate(0); game.fx.pool(e.x, e.z, 1.35, { y: e.y, grow: 0.01 }); }
  else {
    e.place(def.x, def.z, def.yaw ?? 0);
    if (saved?.hp !== undefined) e.hp = saved.hp;
    e.animate(0);
  }
  return e;
}

/** Soft separation so a crowd never stacks into one body. */
export function spreadOut(list, dt) {
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a.solid || a.state === 'bite') continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!b.solid || b.state === 'bite') continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = (a.radius + b.radius) * 0.9;
      if (d >= m || d < 1e-4) continue;
      const k = ((m - d) / d) * Math.min(1, dt * 8) * 0.5;
      if (a.type !== 'dunne' && a.type !== 'ashby') a.slide(-dx * k, -dz * k);
      if (b.type !== 'dunne' && b.type !== 'ashby') b.slide(dx * k, dz * k);
    }
  }
}
