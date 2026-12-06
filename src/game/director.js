// Cutscene director. Scenes are written as plain async functions against a small
// context object. Skipping resolves every pending wait at once, and a `finalize`
// step guarantees the world ends in the same state either way.
import { yawTo, clamp } from '../core/util.js';

export class Director {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.skipping = false;
    this.waiters = [];
    this.tweens = [];
    this.moving = new Set();
    this.speaking = null;
    this.chain = Promise.resolve();
  }

  /** Scenes queue behind one another, so a death or a trigger can never overlap one. */
  play(fn, opts = {}) {
    const epoch = this.game.epoch;
    const run = () => (epoch === this.game.epoch ? this._run(fn, opts, epoch) : null);
    const p = this.active ? this.chain.then(run) : run();
    this.chain = Promise.resolve(p).catch(() => {});
    return this.chain;
  }

  async _run(fn, { finalize = null, letterbox = true } = {}, epoch) {
    const g = this.game;
    this.active = true;
    this.skipping = false;
    g.input.consumeAll();
    g.ui.letterbox(letterbox);
    g.player?.endBusy();
    if (g.player && g.player.state !== 'dead') g.player.free();
    try {
      await fn(this.context(epoch));
    } catch (e) {
      console.error('cutscene', e);
    } finally {
      if (epoch === g.epoch) {
        try { finalize?.(); } catch (e) { console.error('cutscene finalize', e); }
        g.voice.stop();
        g.ui.subtitle(null);
        g.ui.letterbox(false);
        g.cams.clearOverride();
        g.fade(1, this.skipping ? 0.2 : 0.4);
        if (g.player && g.player.state !== 'dead') g.player.free();
      }
      this.moving.clear();
      this.tweens = [];
      this.active = false;
      this.skipping = false;
      g.input.consumeAll();
    }
  }

  context(epoch) {
    const g = this.game;
    const alive = () => epoch === g.epoch;
    return {
      get skipping() { return !alive(); },
      shot: (pos, look, fov = 46, opts = {}) => { if (alive()) g.cams.override({ pos, look, fov, ...opts }); },
      releaseShot: () => g.cams.clearOverride(),
      wait: (sec) => this.wait(sec, alive),
      say: (id, text, opts) => this.say(id, text, opts, alive),
      move: (actor, x, z, speed = 1.2, clip = 'walk', gait = 'walk') => {
        if (!actor) return Promise.resolve();
        const p = actor.walkTo(x, z, speed, clip, gait);
        this.moving.add(actor);
        if (this.skipping || !alive()) actor.finishWalk(true);
        return p.then(() => this.moving.delete(actor));
      },
      face: (actor, x, z) => { if (actor) { actor.yaw = yawTo(actor.x, actor.z, x, z); actor.sync(); } },
      anim: (actor, name, opts) => actor?.play(name, { restart: true, ...opts }),
      /** Interpolate something over time; `fn(k)` always receives a final 1. */
      tween: (sec, fnK) => new Promise((resolve) => {
        if (this.skipping || !alive()) { fnK(1); resolve(); return; }
        this.tweens.push({ t: 0, sec, fn: fnK, resolve });
      }),
      fadeOut: (sec = 0.6) => { g.fade(0, this.skipping ? 0.05 : sec); return this.wait(sec, alive); },
      fadeIn: (sec = 0.6) => { g.fade(1, this.skipping ? 0.05 : sec); return this.wait(sec * 0.6, alive); },
      sfx: (name, opts) => { if (!this.skipping && alive()) g.sfx(name, opts); },
      shake: (v) => { if (!this.skipping) g.cams.shake = Math.max(g.cams.shake, v); },
    };
  }

  wait(sec, alive = () => true) {
    if (this.skipping || !alive()) return Promise.resolve();
    return new Promise((resolve) => this.waiters.push({ t: sec, resolve }));
  }

  async say(id, text, { actor = null, clip = null, after = 'idle', hold = 0.25 } = {}, alive = () => true) {
    if (this.skipping || !alive()) return;
    const g = this.game;
    if (actor) { actor.params.talk = 1; if (clip) actor.play(clip, { fade: 0.3 }); }
    this.speaking = { skip: false };
    const mine = this.speaking;
    await g.voice.say(id, text, { onChunk: (t) => { if (alive()) g.ui.subtitle(id, t); } });
    if (this.speaking === mine) this.speaking = null;
    if (actor) { actor.params.talk = 0; if (clip && after) actor.play(after, { fade: 0.4 }); }
    if (!mine.skip) await this.wait(hold, alive);
    if (!this.skipping && alive()) g.ui.subtitle(null);
  }

  skip() {
    if (!this.active || this.skipping) return;
    this.skipping = true;
    this.game.voice.stop();
    this.game.ui.subtitle(null);
    for (const w of this.waiters.splice(0)) w.resolve();
    for (const t of this.tweens.splice(0)) { t.fn(1); t.resolve(); }
    for (const a of this.moving) a.finishWalk(true);
  }

  /** Abandon everything (used when loading or returning to the title). */
  reset() {
    this.skip();
    this.waiters = []; this.tweens = []; this.moving.clear();
    this.active = false; this.skipping = false;
    this.chain = Promise.resolve();
  }

  update(dt, input) {
    if (!this.active) return;
    if (input.consume('skip')) { this.skip(); return; }
    if (this.speaking && (input.consume('accept') || input.consume('action'))) { this.speaking.skip = true; this.game.voice.stop(); }
    for (let i = this.waiters.length - 1; i >= 0; i--) {
      const w = this.waiters[i];
      w.t -= dt;
      if (w.t <= 0) { this.waiters.splice(i, 1); w.resolve(); }
    }
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const t = this.tweens[i];
      t.t += dt;
      const k = clamp(t.t / t.sec);
      t.fn(k);
      if (k >= 1) { this.tweens.splice(i, 1); t.resolve(); }
    }
  }
}
