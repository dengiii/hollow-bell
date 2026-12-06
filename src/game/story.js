// The narrative layer: every examine script, puzzle hook, scripted sequence and
// boss transition. Rooms call these by name.
import * as THREE from 'three';
import * as P from '../art/props.js';
import { glassPane } from './world-fx.js';
import { safeSolved, gaugesSolved, DRAWER_TEXT, FUSE_DRAWER, LIVE_DRAWERS } from './puzzles.js';
import { Npc } from './enemies.js';

const PI = Math.PI;

export class Story {
  constructor(game) { this.g = game; }

  get f() { return this.g.state.flags; }

  dunneHere() { return !this.f.dunneCured && !this.f.dunneTurned; }

  run(name) {
    const fn = this[name];
    if (typeof fn !== 'function') { console.warn('no script', name); return undefined; }
    return fn.call(this);
  }

  /** Which music a room should play right now. */
  musicFor(room) {
    const f = this.f, g = this.g;
    if (f.victory) return 'ending';
    if (g.boss && !g.boss.dead) return 'boss';
    if (room.safe) return 'safe';
    if (room.id === 'forecourt' && !f.sealed) return room.music || 'tension';
    return room.music;
  }

  // ================================================================ opening
  prologue() {
    const g = this.g;
    g.fade(0, 0);
    return g.director.play(async (c) => {
      const p = g.player;
      c.shot([3.6, 1.15, 12.7], [-0.9, 2.5, 1.0], 58);
      await c.wait(0.8);
      await c.say('narrator', 'Port Calder. October twenty-ninth, 1998. Three weeks after the Mayor\'s death, the city is told it has a flu.', { hold: 0.5 });
      await c.fadeIn(2.2);
      await c.say('narrator', 'At eleven fifty-two tonight, the emergency line from Vesper Hall rang once, and then every phone in the building rang with it.', { hold: 0.7 });
      c.shot([-0.95, 1.62, 8.55], [-2.2, 1.3, 10.4], 40);
      c.anim(p, 'radio');
      await c.wait(0.4);
      await c.say('teddy', 'Unit Nine, Mara, you copy? Last call out of Vesper Hall was Sergeant Dunne. He said the bells wouldn\'t stop. Mara, that bell hasn\'t been rung since seventy-one.');
      await c.say('mara', 'Probably a bad line. I\'ll get him out. Keep the channel open.', { actor: p });
      c.anim(p, 'idle', { fade: 0.4 });
    }, {
      finalize: () => { this.f.prologueDone = true; g.player.play('idle'); g.fade(1, 0.5); g.controlsHint(); },
    });
  }

  async officerBody() {
    if (!this.f.officerSeen) { this.f.officerSeen = true; await this.g.msg('A patrol officer. No pulse. His sidearm is still beside him.'); }
    else await this.g.msg('His ears are packed with chewing gum wrappers.');
  }

  ambulance() {
    const g = this.g;
    if (this.f.radioRig) return g.msg('The rig\'s lights still turn. Nobody\'s coming for them.');
    this.f.radioRig = true;
    return g.director.play(async (c) => {
      c.anim(g.player, 'radio');
      await c.say('teddy', 'Copy, Unit Nine. I\'ve got nothing on the Hall lines but ringing.');
      await c.say('mara', 'Same here.', { actor: g.player });
    }, { letterbox: false, finalize: () => g.player.play('idle') });
  }

  forecourtBang() {
    const g = this.g;
    if (this.f.banged) return;
    this.f.banged = true;
    const hit = () => { g.sfx('thud', { gain: 1.4 }); g.sfx('door', { gain: 0.5 }); g.cams.shake = 0.35; g.input.rumble(0.5, 0.2, 160); };
    hit();
    g.after(0.55, hit);
    g.after(1.6, () => g.say('mara', '...Someone\'s in there.'));
  }

  // ================================================================= atrium
  seal() {
    const g = this.g;
    if (this.f.sealed) return null;
    this.f.sealed = true;
    return g.director.play(async (c) => {
      const p = g.player;
      p.place(0, 5.9, PI);
      await c.wait(0.35);
      c.shot([-2.5, 2.45, 2.9], [0.35, 1.35, 7.2], 50);
      c.sfx('gate', { gain: 1.4 }); c.shake(0.8); g.input.rumble(0.9, 0.5, 500);
      c.face(p, 0, 9);
      c.anim(p, 'surprised');
      await c.wait(1.3);
      c.shot([0.6, 5.6, 6.9], [-0.2, 1.4, -4.8], 56);
      c.anim(p, 'idle', { fade: 0.5 });
      c.face(p, 0, -5);
      await c.say('pa', 'Attention. Vesper Hall is now under quarantine by authority of Meridian Biologic. Please remain where you are.');
      c.shot([0.75, 1.66, 4.2], [0.02, 1.42, 5.9], 40);
      await c.say('mara', 'Hey! I\'m a first responder!', { actor: p, clip: 'talk' });
      c.shot([3.4, 3.6, 1.2], [-0.4, 1.0, 5.4], 48);
      await c.say('ashby', 'Miss Voss, is it? Your dispatch is very helpful. Do make yourself comfortable. And please... try not to ring anything.');
      c.anim(p, 'radio');
      await c.say('teddy', 'Mara? Mara, somebody\'s on our frequ—');
      c.sfx('radio', { gain: 1.2 });
      await c.wait(0.6);
      c.shot([0.75, 1.66, 4.2], [0.02, 1.42, 5.9], 40);
      await c.say('mara', 'Teddy? ...Great.', { actor: p });
      c.anim(p, 'idle', { fade: 0.4 });
    }, {
      finalize: () => { g.player.place(0, 5.9, PI); g.player.play('idle'); g.toast('Find another way out. The watch room is to the west.'); g.music(this.musicFor(g.room)); },
    });
  }

  plaque() { return this.g.readDoc('plaque'); }

  clock() { return this.g.msg('The great clock above the stair stopped at seventeen minutes past four. Its pendulum case is full of dust.'); }

  phone() { this.g.sfx('bell', { gain: 0.12 }); return this.g.msg('The line is dead, except for a faint, regular tone. Four rings. Silence. Four rings.'); }

  mapBoard() {
    if (this.f.hasMap) return this.g.msg('A fire-evacuation plan. Nobody evacuated.');
    this.f.hasMap = true;
    this.g.sfx('item');
    return this.g.msg('You copied the floor plan of Vesper Hall from the board.');
  }

  recorder() { return this.g.saveMenu(); }

  // ================================================================ records
  async safe() {
    const g = this.g;
    if (this.f.safeOpen) {
      if (g.state.loot.safe?.length) return g.loot('safe');
      return g.msg('The safe stands open. Empty.');
    }
    const solved = await g.puzzle('safe');
    if (!solved || !safeSolved(solved)) return null;
    this.f.safeOpen = true;
    g.sfx('safe'); g.after(0.5, () => g.sfx('solve'));
    await g.msg('The bolts draw back.');
    return g.loot('safe', [['keyWatch', 1], ['shells', 6], ['tape', 1]]);
  }

  shelves() {
    const g = this.g;
    if (!this.f.power) return g.msg('Motorised archive stacks, pushed shut. The control box has no power.');
    this.f.shelvesOpen = true;
    g.sfx('drawer', { gain: 1.4 }); g.sfx('power', { gain: 0.5 });
    g.cams.shake = 0.15;
    return g.msg('The motors whine, and the archive stacks grind apart.');
  }

  firstHollow() {
    const g = this.g;
    if (this.f.sawFirst) return null;
    this.f.sawFirst = true;
    const e = g.enemy('feeder');
    if (!e || e.dead || e.aware) return null;
    return g.director.play(async (c) => {
      const p = g.player;
      c.shot([0.9, 1.35, 0.05], [-1.45, 0.55, 1.75], 44);
      c.sfx('bite', { gain: 0.9 });
      await c.wait(0.8);
      await c.say('mara', 'Sir? I\'m a paramedic. Can you hear me?');
      c.sfx('bite', { gain: 0.6 });
      await c.wait(0.7);
      c.anim(e, 'idle', { fade: 1.1 });
      c.sfx('moan', { gain: 1.2 });
      await c.tween(1.3, (k) => { if (k > 0.35) e.face(p.x, p.z, 3.5, 0.016); });
      c.face(e, p.x, p.z);
      c.shot([-0.2, 1.55, 0.55], [-1.4, 1.5, 1.75], 38);
      c.sfx('snarl', { gain: 1.3 });
      await c.wait(0.7);
      c.shot([e.x + 0.3, 1.9, e.z - 2.3], [p.x, 1.2, p.z], 48);
      c.face(p, e.x, e.z);
      c.anim(p, 'surprised');
      await c.say('mara', 'Oh... oh, no.');
    }, {
      finalize: () => { g.player.face(e.x, e.z); g.player.play('idle'); if (!e.dead) { e.face(g.player.x, g.player.z); e.cool = 1; e.setState('chase', 'walk', { fade: 0.3 }); } },
    });
  }

  // ================================================================ gallery
  windowArms() {
    const g = this.g;
    if (this.f.windowBroke) return;
    this.f.windowBroke = true;
    g.sfx('glass', { gain: 1.4 }); g.sfx('stinger');
    g.cams.shake = 0.7; g.input.rumble(0.8, 0.8, 280);
    g.refreshRoom();
    glassPane(g, 0, 1.55, 1.45);
    const e = g.enemy('window');
    if (e) { e.cool = 0.75; g.sfx('snarl', { gain: 1.2 }); }
  }

  // ================================================================== squad
  dunneMeet() {
    const g = this.g;
    if (this.f.metDunne) return null;
    this.f.metDunne = true;
    const d = g.enemy('dunne');
    if (!d) return null;
    return g.director.play(async (c) => {
      const p = g.player;
      c.shot([-0.4, 2.35, 1.9], [3.3, 0.6, -2.2], 46);
      await c.say('dunne', 'You\'re breathing. Good. The others in here only pretend to.', { actor: d });
      await c.move(p, 2.7, -1.55, 1.3);
      c.face(p, d.x, d.z);
      c.anim(p, 'idle');
      c.shot([1.65, 1.55, -0.45], [3.75, 0.72, -2.55], 42);
      await c.say('mara', 'Sergeant Dunne? I\'m Voss, county paramedic. Let me look at that.', { actor: p });
      c.anim(p, 'kneel', { fade: 0.2 });
      await c.say('dunne', 'Look all you like. It\'s in the blood now. Ashby calls it Lazaret-Seven. We call it the Tolling.', { actor: d });
      await c.say('mara', 'Who\'s Ashby?', { actor: p });
      c.shot([2.45, 1.35, -1.75], [3.85, 0.95, -2.65], 40);
      await c.say('dunne', 'Meridian Biologic\'s man. Brought it in under the Mayor\'s own contract. Now he\'s sitting in the council chamber like he was elected.', { actor: d });
      await c.say('dunne', 'There\'s an antigen in evidence. You\'ll want a clean syringe from the coroner. Take my card.', { actor: d });
      d.params.give = 1;
      c.anim(p, 'reach');
      await c.wait(0.9);
      c.sfx('item');
      d.params.give = 0;
      c.shot([1.65, 1.55, -0.45], [3.75, 0.72, -2.55], 42);
      c.anim(p, 'idle', { fade: 0.4 });
      await c.say('dunne', 'Council chamber\'s the only way up to the roof. If you come back with a cure and I\'m not me when you do... don\'t hesitate.', { actor: d });
    }, {
      finalize: () => {
        d.params.give = 0; d.params.talk = 0;
        g.player.place(2.55, -1.4, Math.atan2(d.x - 2.55, d.z + 1.4));
        g.player.play('idle');
        g.after(0.2, () => this.takeCard());
      },
    });
  }

  async takeCard() {
    if (this.f.gotKeycard) return;
    if (this.g.gain('keycard', 1)) { this.g.sfx('item'); await this.g.msg('You received Dunne\'s Keycard.'); this.g.spawnPending(); }
    else await this.g.msg('Dunne holds out his keycard, but your hands are full. Make room, then speak to him again.');
  }

  async dunneTalk() {
    const g = this.g, d = g.enemy('dunne');
    if (!this.f.metDunne) { await this.dunneMeet(); return; }
    if (!this.f.gotKeycard) { await this.takeCard(); return; }
    if (g.inv.has('serum') && !this.f.power) {
      if (await g.ask('Give Sergeant Dunne the serum?')) await this.cureDunne(d);
      return;
    }
    const line = !g.inv.has('antigen') && !g.inv.has('serum')
      ? 'Antigen\'s in evidence. Clean syringe from the coroner. Don\'t dawdle.'
      : !g.inv.has('serum')
        ? 'You\'ve got the antigen. Now it needs a clean needle. Coroner\'s office, past the plant room.'
        : 'Whatever you\'ve got in that needle... if you were going to, you should have done it before the lights came on.';
    await g.director.play(async (c) => { c.shot([1.65, 1.55, -0.45], [3.75, 0.72, -2.55], 42); c.face(g.player, d.x, d.z); await c.say('dunne', line, { actor: d }); }, { letterbox: false, finalize: () => { d.params.talk = 0; } });
  }

  cureDunne(d) {
    const g = this.g;
    g.inv.remove('serum', 1);
    this.f.dunneCured = true;
    return g.director.play(async (c) => {
      const p = g.player;
      p.place(2.85, -1.75, Math.atan2(d.x - 2.85, d.z + 1.75));
      c.shot([1.7, 1.45, -0.55], [3.7, 0.75, -2.5], 40);
      c.anim(p, 'inject');
      await c.wait(1.1);
      c.sfx('spray'); c.sfx('heal', { gain: 0.8 });
      await c.wait(1.1);
      c.anim(p, 'idle', { fade: 0.5 });
      c.anim(d, 'convulse', { fade: 0.2 });
      c.sfx('heart'); c.shake(0.2);
      await c.wait(2.0);
      c.anim(d, 'sit', { fade: 1.2 });
      await c.wait(1.2);
      await c.say('dunne', 'It\'s quiet...', { actor: d, hold: 0.8 });
      await c.say('mara', 'How do you feel?', { actor: p });
      await c.say('dunne', 'Like I can hear myself again.', { actor: d });
      await c.say('dunne', 'I\'ll take the service ladder to the roof and keep a flare going. Here. You\'ll need these more than I will.', { actor: d });
      await c.fadeOut(0.9);
    }, {
      finalize: () => {
        d.params.talk = 0;
        g.removeEnemy(d);
        g.fade(1, 0.9);
        g.after(0.3, async () => { await g.loot('dunneGift', [['ammo44', 12], ['spray', 1]]); await g.msg('Sergeant Dunne has gone up to the roof.'); });
      },
    });
  }

  // ================================================================== chief
  async balance() {
    const g = this.g;
    if (this.f.balanceSolved) {
      if (g.state.loot.balance?.length) return g.loot('balance');
      return g.msg('The pans hang level. Fourteen.');
    }
    const picked = await g.puzzle('balance');
    if (!picked) return null;
    this.f.balanceSolved = true;
    g.sfx('solve'); g.after(0.6, () => g.sfx('drawer'));
    await g.msg('The beam settles level. Something unlatches beneath the scale.');
    return g.loot('balance', [['sealSun', 1], ['magnum', 6], ['ammo44', 6]]);
  }

  // =============================================================== evidence
  async cage() {
    const g = this.g;
    if (this.f.cageOpen) {
      if (g.state.loot.cage?.length) return g.loot('cage');
      return g.msg('The gun cage stands open.');
    }
    if (!g.inv.has('keyLocker')) return g.msg('A gun cage. Inside, a pump shotgun with an evidence tag. The padlock needs a small locker key.');
    g.inv.remove('keyLocker', 1);
    this.f.cageOpen = true;
    g.sfx('unlock'); g.after(0.35, () => g.sfx('door', { gain: 0.7 }));
    g.refreshRoom();
    await g.msg('The locker key turns the padlock.');
    return g.loot('cage', [['shotgun', 4], ['shells', 8]]);
  }

  // ================================================================= boiler
  async fusebox() {
    const g = this.g, f = this.f;
    if (f.power) return g.msg('The main bus is live.');
    if (!f.fuseIn) {
      if (!g.inv.has('fuse')) return g.msg('The main fuse socket is empty.');
      if (!(await g.ask('Fit the ceramic fuse into the main socket?'))) return null;
      g.inv.remove('fuse', 1);
      f.fuseIn = true;
      g.sfx('lever'); g.sfx('unlock', { gain: 0.6 });
      g.room.setFuseBox?.();
      await g.msg('The fuse seats with a solid clack.');
    }
    if (!gaugesSolved(g.state.puzzles.gauges)) return g.msg('The breaker will not stay down. The pressure gauges don\'t agree with whatever it wants.');
    if (!(await g.ask('The gauges hold steady. Throw the main breaker?'))) return null;
    return this.restorePower();
  }

  valves() {
    if (this.f.power) return this.g.msg('Pressure holds.');
    return this.g.puzzle('valves');
  }

  restorePower() {
    const g = this.g, f = this.f;
    return g.director.play(async (c) => {
      const p = g.player;
      p.place(-3.15, -3.35, PI + 0.2);
      c.shot([-1.2, 2.05, -1.8], [-3.35, 1.4, -4.1], 48);
      c.anim(p, 'reach');
      await c.wait(0.55);
      c.sfx('lever', { gain: 1.2 });
      await c.wait(0.35);
      f.power = true;
      if (f.metDunne && !f.dunneCured) f.dunneTurned = true;
      c.sfx('power', { gain: 1.4 }); c.shake(0.55); g.input.rumble(0.6, 0.9, 700);
      g.refreshRoom();
      c.shot([-2.2, 3.2, 3.95], [3.8, 0.3, -0.5], 62);
      c.anim(p, 'idle', { fade: 0.6 });
      await c.wait(1.5);
      await c.say('pa', 'Motorized archive online. Security locks online. Emergency address system online.');
      c.shot([-1.6, 1.7, -1.55], [-3.15, 1.45, -3.35], 40);
      await c.say('ashby', 'You turned the lights on. How considerate. Now everyone can hear me.');
      if (f.dunneTurned) {
        c.anim(p, 'radio');
        await c.say('dunne', 'Voss... turn it... off...', { hold: 0.9 });
        c.anim(p, 'idle', { fade: 0.4 });
      }
      await c.say('ashby', 'Court sits upstairs, Miss Voss. Bring the seal.');
    }, {
      finalize: () => {
        if (!f.power) { f.power = true; if (f.metDunne && !f.dunneCured) f.dunneTurned = true; g.refreshRoom(); }
        g.player.place(-3.0, -3.0, 0.4); g.player.play('idle');
        g.spawnPending();
        g.toast('MAIN POWER RESTORED');
      },
    });
  }

  // ================================================================= morgue
  async drawers() {
    const g = this.g, f = this.f, pz = g.state.puzzles;
    const n = await g.puzzle('drawers');
    if (!n) return null;
    const unit = g.room.dyn.drawers?.[n - 1];
    if (unit) unit.userData.target = 1;
    const first = !pz.drawers[n];
    pz.drawers[n] = true;
    g.sfx('drawer');
    if (n === FUSE_DRAWER) {
      if (g.state.loot.drawerFuse?.length) return g.loot('drawerFuse');
      if (f.gotFuse) return g.msg('The electrician. You apologise as you close the drawer.');
      f.gotFuse = true;
      await g.msg('An electrician, still in his tool belt. A ceramic fuse is clenched in his fist.');
      return g.loot('drawerFuse', [['fuse', 1]]);
    }
    if (first) pz.wrongDrawers = (pz.wrongDrawers || 0) + 1;
    if (!f.drawerHollow && (LIVE_DRAWERS.includes(n) || pz.wrongDrawers >= 3)) {
      f.drawerHollow = true;
      g.sfx('stinger'); g.cams.shake = 0.5;
      g.after(0.3, () => { g.spawnPending(); const e = g.enemy('drawer'); if (e) { e.cool = 1.2; e.alert(); } g.sfx('snarl', { gain: 1.3 }); });
      return g.msg('Something inside moves.');
    }
    return g.msg(DRAWER_TEXT[n] || 'Nothing here but the cold.');
  }

  keenerIntro() {
    const g = this.g;
    if (this.f.keenerSeen) return null;
    this.f.keenerSeen = true;
    g.spawnPending();
    const k = g.enemy('k1');
    if (!k || k.dead) return null;
    return g.director.play(async (c) => {
      const p = g.player;
      c.shot([1.35, 1.0, -0.3], [k.x, 0.62, k.z], 46);
      c.sfx('clicks', { gain: 1.4 });
      await c.wait(1.1);
      c.anim(k, 'crouch', { fade: 0.4 });
      await c.say('mara', 'No eyes.', { hold: 0.5 });
      c.shot([-1.0, 0.85, -0.9], [k.x, 0.7, k.z], 36);
      c.sfx('clicks', { gain: 1.6 });
      await c.wait(1.2);
      c.shot([p.x - 0.4, 2.6, p.z + 2.2], [k.x, 0.6, k.z], 52);
      await c.say('mara', 'It\'s listening for me.');
    }, {
      finalize: () => { k.target = null; k.setState('idle', 'crouch'); k.idleFor = 2.4; g.player.play('idle'); g.tutorial('KEENERS hunt by sound. Walk to stay quiet. Gunfire and running will bring them.'); },
    });
  }

  // ================================================================ council
  bossIntro() {
    const g = this.g, f = this.f;
    if (f.magistrateDown) return null;
    if (f.bossBegun) { if (!g.boss) { g.spawnBoss(1, 0, -3.4, 0).begin(); g.music('boss'); } return null; }
    const a = g.enemy('ashby');
    let boss = null;
    const transform = () => {
      f.bossBegun = true;
      if (a) g.removeEnemy(a);
      if (!boss) boss = g.spawnBoss(1, 0, -3.45, 0);
    };
    return g.director.play(async (c) => {
      const p = g.player;
      c.shot([0, 2.7, 2.6], [0, 1.45, -5.6], 52);
      g.music(null);
      await c.move(p, 0, 0.9, 1.35);
      c.face(p, 0, -6);
      c.anim(p, 'idle');
      c.shot([1.35, 2.15, -3.3], [-0.05, 1.82, -6.1], 38);
      await c.say('ashby', 'Order. This court is in session.', { actor: a, clip: 'talk' });
      c.shot([-2.9, 2.5, -2.8], [0.2, 1.7, -6.0], 46);
      await c.say('ashby', 'Fourteen people rang that bell in eighteen seventy-one. Because of it this city survived a plague. And then it forgot them.', { actor: a, clip: 'talk' });
      c.shot([-0.9, 1.68, -0.8], [0.05, 1.45, 0.9], 40);
      await c.say('mara', 'You\'re infected. Let me help you.', { actor: p, clip: 'talk' });
      c.shot([0.55, 2.2, -4.0], [0, 1.95, -6.1], 34);
      await c.say('ashby', 'Infected? I am the first one in this city to listen.', { actor: a, clip: 'talk' });
      c.shot([2.7, 1.35, -2.4], [-0.2, 1.8, -6.0], 46);
      await c.say('ashby', 'The defendant is Port Calder. The verdict is guilty. The sentence... is me.', { actor: a, clip: 'talk' });
      c.anim(a, 'convulse', { fade: 0.3 });
      c.sfx('squelch', { gain: 1.3 }); c.shake(0.3);
      await c.wait(0.9);
      if (a && !c.skipping) g.fx.blood(a.bonePos('chest'), new THREE.Vector3(0, 0, 1), 40);
      c.sfx('squelch', { gain: 1.6 }); c.sfx('burst'); c.shake(0.6);
      await c.wait(1.0);
      c.anim(p, 'surprised');
      c.sfx('roar', { gain: 1.3 }); c.shake(1);
      await c.fadeOut(0.18);
      if (c.skipping) return;
      transform();
      boss.yOffset = 2.6;
      c.shot([1.9, 1.0, 0.1], [0, 1.7, -3.45], 50);
      await c.fadeIn(0.2);
      await c.tween(0.42, (k) => { boss.yOffset = 2.6 * (1 - k * k); });
      boss.impact(boss.x, boss.z, 1.4);
      c.anim(boss, 'roar');
      await c.say('magistrate', 'ORDER!', { hold: 1.2 });
    }, {
      finalize: () => { transform(); boss.yOffset = 0; boss.place(0, -3.45, 0); g.player.place(0, 0.9, PI); g.player.play('idle'); boss.begin(); g.music('boss'); g.checkpoint(); },
    });
  }

  magistrateDown() {
    const g = this.g, f = this.f;
    f.magistrateDown = true;
    f.courtOpen = true;
    const boss = g.boss;
    return g.director.play(async (c) => {
      g.music(null);
      if (boss) c.shot([boss.x + 2.2, 1.7, boss.z + 2.6], [boss.x, 0.6, boss.z], 44);
      await c.wait(0.7);
      await c.say('magistrate', 'Contempt!', { hold: 0.6 });
      c.face(g.player, boss?.x ?? 0, boss?.z ?? -3);
      await c.say('mara', 'Stay down.', { actor: g.player });
      await c.wait(0.5);
      c.sfx('squelch', { gain: 1.3 });
      await c.fadeOut(0.8);
      c.sfx('gate', { gain: 0.8 });
      await c.wait(1.1);
      c.sfx('roar', { gain: 0.45 });
      await c.wait(1.2);
    }, {
      finalize: () => {
        g.removeBoss();
        g.fade(1, 0.8);
        g.music(this.musicFor(g.room));
        g.after(0.4, () => g.msg('The thing that was Ashby has hauled itself up the bell stair.'));
      },
    });
  }

  // ============================================================= bell tower
  towerIntro() {
    const g = this.g, f = this.f;
    if (f.victory || g.boss) return null;
    if (f.beastDown) return this.riseColossus(false);
    if (f.towerBegun) { g.spawnBoss(2, 0, -2.2, 0).begin(); g.music('boss'); return null; }
    let boss = null;
    const arrive = () => { if (!boss) boss = g.spawnBoss(2, 0, -2.2, 0); };
    return g.director.play(async (c) => {
      const p = g.player;
      c.shot([1.2, 2.1, 5.9], [3.2, 1.4, 3.8], 50);
      c.anim(p, 'radio');
      await c.say('pilot', 'This is Northgate Air Rescue calling Vesper Hall, we have a flare on the roof. Ten minutes out.');
      await c.say('mara', 'Make it five.', { actor: p });
      c.sfx('roar', { gain: 0.7 }); c.shake(0.25);
      await c.wait(0.8);
      c.anim(p, 'surprised');
      c.shot([3.0, 1.05, 2.5], [0, 1.5, -2.4], 52);
      if (c.skipping) return;
      arrive();
      boss.yOffset = 8;
      c.anim(boss, 'pounce', { fade: 0 });
      await c.tween(0.55, (k) => { boss.yOffset = 8 * (1 - k * k); });
      boss.impact(0, -2.2, 1.5);
      c.anim(boss, 'crouch', { fade: 0.3 });
      await c.wait(0.7);
      c.face(boss, p.x, p.z);
      c.anim(boss, 'shriek');
      c.sfx('keen', { gain: 1.4 }); c.shake(0.7);
      await c.wait(2.1);
    }, {
      finalize: () => { arrive(); f.towerBegun = true; boss.yOffset = 0; boss.place(0, -2.2, Math.atan2(g.player.x, g.player.z + 2.2)); g.player.face(0, -2.2); g.player.play('idle'); boss.begin(); g.music('boss'); g.checkpoint(); },
    });
  }

  beastDown() {
    this.f.beastDown = true;
    return this.riseColossus(true);
  }

  riseColossus(fromBeast) {
    const g = this.g;
    let col = null;
    const arrive = () => {
      if (col) return;
      if (g.boss) g.removeBoss();
      col = g.spawnBoss(3, 0, -3.2, 0);
      const p = g.player;
      if (Math.hypot(p.x, p.z + 3.2) < 2.8) p.place(p.x * 0.5, 0.8, PI);
    };
    return g.director.play(async (c) => {
      const p = g.player, beast = g.boss;
      g.music(null);
      if (fromBeast && beast) {
        c.shot([beast.x + 2.8, 1.8, beast.z + 3.2], [beast.x, 0.7, beast.z], 46);
        await c.wait(0.9);
        c.sfx('squelch', { gain: 1.4 }); c.shake(0.3);
        await c.wait(1.0);
        await c.fadeOut(0.5);
      } else await c.wait(0.4);
      if (c.skipping) return;
      arrive();
      col.yOffset = -3.4;
      c.shot([3.4, 1.35, 3.1], [-0.2, 1.8, -3.2], 54);
      await c.fadeIn(0.5);
      c.sfx('slam', { gain: 1.4 }); c.shake(0.9); g.input.rumble(0.9, 0.9, 1500);
      let puff = 0;
      await c.tween(3.0, (k) => { col.yOffset = -3.4 * (1 - k) ** 2; g.cams.shake = Math.max(g.cams.shake, 0.3 * (1 - k)); if (k > puff) { puff += 0.12; g.fx.debris((Math.random() - 0.5) * 3, -2.4 + Math.random(), 8, 0.1); } });
      c.anim(col, 'roar');
      c.sfx('roar', { gain: 1.6 });
      await c.say('magistrate', 'I AM THE COURT. I AM THE BELL.', { hold: 0.7 });
      c.shot([-3.1, 3.4, 1.6], [0.3, 3.0, -4.4], 56);
      g.room.ringBell?.();
      c.sfx('bell', { gain: 1.2 });
      c.anim(col, 'exposed', { fade: 0.25 });
      await c.wait(1.4);
      c.shot([p.x + 1.1, 1.9, p.z + 1.7], [p.x - 0.2, 1.4, p.z - 0.8], 46);
      c.face(p, 0, -3.2);
      await c.say('mara', 'The bell. It flinched at the bell.', { actor: p });
    }, {
      finalize: () => { arrive(); col.yOffset = 0; g.player.face(0, -3.2); g.player.play('idle'); col.begin(); g.music('boss'); g.checkpoint(); g.toast('The bell rope is tied off at the west lever.'); },
    });
  }

  falter() {
    const g = this.g;
    g.toast('IT IS FALTERING — RING THE BELL');
    g.say('magistrate', 'Stay... your... hand...');
  }

  lever() {
    const g = this.g, b = g.boss;
    if (this.f.victory) return g.msg('The rope hangs still.');
    if (b?.form === 3 && b.state === 'falter') return this.finisher();
    if (b?.form === 3) {
      if (!b.bell()) return g.msg('The rope is still swinging.');
      this.pull();
      return null;
    }
    if (b?.form === 2 && b.targetable) {
      if (b.bellUsed) return g.msg('The rope is still swinging.');
      b.bellUsed = true;
      this.pull();
      b.setState('winded', 'winded', { fade: 0.15 });
      return null;
    }
    return g.msg('The bell rope. Heavy, and greased with something recent.');
  }

  pull() {
    const g = this.g;
    g.player.act('reach', 0.75);
    g.sfx('lever');
    g.room.ringBell?.();
    g.sfx('bell', { gain: 1.4 });
    g.after(1.0, () => g.sfx('bell', { gain: 0.9 }));
    g.cams.shake = 0.5; g.input.rumble(0.8, 0.5, 600);
    const arm = g.room.dyn.lever?.userData.arm;
    if (arm) { arm.rotation.x = 0.7; g.after(1.4, () => { if (!this.f.victory) arm.rotation.x = -0.6; }); }
  }

  finisher() {
    const g = this.g, f = this.f, boss = g.boss;
    return g.director.play(async (c) => {
      let p = g.player;
      p.place(-4.9, 2.7, -PI / 2);
      c.shot([-3.0, 2.0, 4.7], [-5.6, 0.9, 2.2], 46);
      c.anim(p, 'reach');
      await c.wait(0.45);
      const arm = g.room.dyn.lever?.userData.arm;
      for (let i = 0; i < 3; i++) {
        if (arm) arm.rotation.x = 0.7;
        c.sfx('lever'); c.sfx('bell', { gain: 1.5 }); g.room.ringBell?.(); c.shake(0.6); g.input.rumble(0.8, 0.6, 500);
        if (i === 1) c.shot([2.6, 4.2, 2.2], [0, 3.1, -5.2], 52);
        if (i === 2) c.shot([2.5, 1.9, 1.7], [0, 1.8, -3.2], 48);
        await c.wait(1.05);
        if (arm && i < 2) arm.rotation.x = -0.6;
        if (i === 0) c.anim(p, 'reach');
      }
      await c.say('magistrate', 'Not that—');
      if (!c.skipping) boss?.finish();
      c.sfx('roar', { gain: 1.2 });
      await c.wait(2.3);
      c.sfx('bell', { gain: 1.5 });
      await c.wait(2.6);
      await c.fadeOut(1.6);
      if (c.skipping) return;
      this.dawn();
      p = g.player;
      c.shot([-4.7, 2.0, 5.6], [1.2, 2.9, -0.8], 54);
      await c.fadeIn(1.6);
      const heli = this.heli;
      await c.tween(4.2, (k) => { const e = 1 - (1 - k) ** 3; heli.position.set(7.5 - 5.0 * e, 12.5 - 9.2 * e, -6 + 4.6 * e); this.rotor?.set(0.2 + e * 0.8); });
      await c.say('pilot', 'Rescue to Vesper Hall, we see you.');
      c.shot([0.2, 1.75, 5.6], [-1.7, 1.35, 2.5], 42);
      if (f.dunneCured) {
        const d = this.rooftopDunne;
        await c.say('dunne', 'Took you long enough.', { actor: d, clip: 'talk' });
        await c.say('mara', 'You\'re welcome.', { actor: p, clip: 'talk' });
      } else {
        c.anim(p, 'radio');
        await c.say('mara', 'Channel\'s open, Teddy. I\'m coming home.', { actor: p });
      }
      await c.say('teddy', 'Mara? Mara, thank God. We heard the bell all the way downtown.');
      c.shot([-5.6, 4.5, 7.6], [2.0, 2.4, -2.0], 56);
      await c.wait(1.0);
      await c.fadeOut(2.4);
      await c.say('narrator', 'Meridian Biologic denies that any such contract existed.', { hold: 0.6 });
      await c.say('narrator', 'Vesper Hall reopened the following spring. The city chose not to replace the bell.', { hold: 0.6 });
      await c.say('narrator', f.dunneCured ? 'Sergeant Abel Dunne gave testimony for six days. Nobody was able to make him stop.' : 'A new name was added to the plaque in the atrium. It reads fifteen now.', { hold: 1.0 });
    }, {
      finalize: () => { f.victory = true; this.rotor?.stop(); this.rotor = null; g.removeBoss(); g.ending(); },
    });
  }

  /** Swap the roof to daylight and bring in the rescue flight. */
  dawn() {
    const g = this.g, f = this.f;
    f.victory = true;
    g.removeBoss();
    g.fx.clear();
    g.refreshRoom();
    g.music('ending');
    g.ambience('dawn');
    const p = g.player;
    p.place(-2.1, 2.2, 1.9);
    p.play('idle', { fade: 0 });
    const heli = P.helicopter();
    heli.position.set(7.5, 12.5, -6);
    heli.rotation.y = -2.2;
    g.room.dynamicRoot.add(heli);
    g.room.update((dt) => { heli.userData.rotor.rotation.y += dt * 24; heli.userData.tail.rotation.x += dt * 31; });
    this.heli = heli;
    this.rotor = g.audio.rotor?.() || null;
    this.rotor?.set(0.2);
    if (f.dunneCured) {
      const d = new Npc(g, { key: 'roofDunne', type: 'dunne' });
      d.baseClip = 'idle';
      d.setState('npc', 'idle', { fade: 0 });
      d.shadow.position.z = 0;
      d.enter(g.room);
      d.place(-0.85, 3.05, -1.65);
      d.animate(0);
      g.enemies.push(d);
      this.rooftopDunne = d;
      p.face(d.x, d.z);
    }
  }
}
