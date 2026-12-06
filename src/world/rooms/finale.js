// The last two arenas: the council chamber and the bell tower roof.
import * as THREE from 'three';
import * as P from '../../art/props.js';
import { rain, lightning, skyline } from './common.js';

const PI = Math.PI, H = Math.PI / 2;

// ============================================================= council chamber
export const council = {
  id: 'council', name: 'Council Chamber', ambience: 'hall',
  map: { floor: '3F', rect: [24, 26, 52, 46], label: 'Council Chamber' },
  build(r, g) {
    r.hemi(0x7a6e8c, 0x2c160e, 1.15);
    r.sun(0x9cb0e8, 0.8, [6, 15, 7], [0, 0, 0], 12);
    r.area(-7.7, -6.75, 7.7, 6.7);
    r.shell(-8, -7, 8, 7, 7, { wall: 'plaster', wains: 'panel', floor: 'planks', surface: 'wood', wh: 2.2 });
    r.floor(-3.6, -3.4, 3.6, 5.4, 'carpet', { y: 0.006, surface: 'carpet' });
    const k = new P.Kit();
    k.add('marbleDark', P.box(0, 0.12, -6.15, 7.6, 0.24, 1.7, { b: 0.05 }), P.box(0, 0.34, -6.4, 5.8, 0.2, 1.2, { b: 0.05 }));
    k.add('brass', P.ring([0, 0.016, 0.8], 2.2, 0.025, { steps: 64 }), P.ring([0, 0.016, 0.8], 1.9, 0.014, { steps: 64 }));
    r.staticRoot.add(k.build());
    r.solid(0, -6.2, 7.6, 1.6);
    r.put(P.councilBench(5.0), 0, 0.24, -5.35, 0); r.solid(0, -5.15, 5.1, 1.0, 0, { sight: true });
    r.put(P.highChair(), 0, 0.44, -6.45);
    for (const x of [-6.1, 6.1]) for (const z of [-3.5, 3.0]) { r.put(P.column(6.9, 0.31), x, 0, z); r.circle(x, z, 0.48, { sight: true }); }
    for (const [x, c] of [[-4.2, 0x5a1c18], [-1.9, 0x1c2a4a], [1.9, 0x1c2a4a], [4.2, 0x5a1c18]]) r.put(P.banner(1.1, 3.8, c), x, 4.15, -6.95);
    r.put(P.wallClock(4, 17, 0.75), 0, 5.4, -6.94);
    for (const z of [-4.9, 0, 4.9]) { r.put(P.windowUnit(1.5, 3.4, 91 + z, { curtain: 'wallpaperRed', broken: z === 0 }), -7.97, 2.9, z, H, { group: 'w' }); r.put(P.windowUnit(1.5, 3.4, 97 + z, { curtain: 'wallpaperRed' }), 7.97, 2.9, z, -H, { group: 'e' }); }
    for (const x of [-4.4, 4.4]) r.put(P.portrait(x > 0 ? 51 : 52, 1.15, 1.5), x, 3.5, 6.97, PI, { group: 's' });
    r.put(P.chandelier(true), -2.9, 5.7, 0.4); r.put(P.chandelier(false), 3.4, 5.7, -1.6);
    // gallery seating shoved to the walls
    for (const [x, z, a] of [[-7.25, -1.1, H], [-7.25, 1.0, H + 0.12], [7.25, -1.0, -H], [7.25, 1.1, -H - 0.2]]) r.put(P.bench(1.8), x, 0, z, a, { solid: [1.85, 0.66] });
    for (const [x, z, a, t] of [[-4.5, 5.9, 0.4, 1.45], [4.2, 6.0, -1.2, -1.5], [-6.9, -5.9, 2.1, 1.5], [3.1, 5.8, 0.9, 0]]) { const c = P.chair('leather'); c.rotation.z = t; r.put(c, x, t ? 0.25 : 0, z, a); r.circle(x, z, 0.3); }
    r.put(P.rubble(19, 0.9, 24), -6.7, 0, 6.0); r.solid(-6.7, 6.1, 1.4, 1.0);
    r.put(P.papers(71, 3.4, 60), 0, 0, 0.5);
    r.corpse('clerk', 51, -5.1, -4.6, 0.9, { pool: 1.4 });
    r.corpse('civilian', 52, 5.25, -4.7, -1.4, { pool: 1.2 });
    r.corpse('officer', 53, 4.8, 4.75, -2.5, { pool: 1.6 });
    r.circle(-5.1, -4.6, 0.3); r.circle(5.25, -4.7, 0.3); r.circle(4.8, 4.75, 0.3);
    r.decal('splat', 0.8, 2.4, 1.8, { seed: 11 }); r.decal('drag', -2.4, -2.2, 3.2, { rot: 2.0, seed: 3 });
    r.grime(16, -7, -6, 7, 6, 149);
    r.lamp(-2.9, 5.1, 0.4, 0xffbc74, 34, 14);
    const l = r.lamp(3.4, 5.1, -1.6, 0xffa860, 18, 13);
    r.lamp(0, 2.3, -4.2, 0xff8c48, 12, 7);
    r.lamp(-7.3, 3.6, 0.0, 0x6888e0, 14, 8);
    r.flicker({ pos: [3.4, 5.0, -1.6], radius: 6, color: [0.11, 0.07, 0.03], speed: 12, amp: 1, base: 0, lamp: l });
    lightning(r, g, { min: 6, max: 15, strength: 0.9 });
    r.cam([0.0, 7.5, 11.9], [0, 0.35, 0.65], [[-8, -1.6, 8, 7]], { fov: 62, hide: ['s'] });
    r.cam([0.0, 7.8, 5.4], [0, 0.4, -3.2], [[-8, -7, 8, -1.6]], { fov: 66 });
    r.entry('atrium', 0, 5.75, PI);
    r.entry('tower', 6.2, -5.55, -0.65);
    r.door({ key: 'atrium', x: 0, z: 7, ry: PI, kind: 'grand', group: 's', to: 'atrium', entry: 'council', lock: { flag: 'courtOpen', msgFlag: 'The doors have been drawn shut from outside by something very strong.' } });
    r.door({ key: 'tower', x: 6.3, z: -7, ry: 0, label: 'BELL STAIR', group: 'n', to: 'belltower', entry: 'council', lock: { flag: 'magistrateDown', msgFlag: 'A narrow oak door to the bell stair. It will not open while the court is in session.' } });
    r.item({ key: 'ammo', id: 'ammo9', qty: 14, x: -7.3, y: 0.02, z: 5.0, r: 1.0 });
    r.item({ key: 'shells', id: 'shells', qty: 6, x: 7.3, y: 0.02, z: 5.2, r: 1.0 });
    r.item({ key: 'spray', id: 'spray', x: -7.2, y: 0.02, z: -5.3, r: 1.0 });
    r.item({ key: 'mag44', id: 'ammo44', qty: 6, x: 7.25, y: 0.47, z: 0.9, r: 1.2 });
    r.enemy({ key: 'ashby', type: 'ashby', x: 0, z: -6.1, yaw: 0, when: () => !g.state.flags.bossBegun });
    r.trigger({ key: 'court', rect: [-8, -7, 8, 4.7], run: (gm) => gm.script('bossIntro'), when: () => !g.state.flags.magistrateDown });
  },
};

// ================================================================== bell tower
export const belltower = {
  id: 'belltower', name: 'Bell Tower', ambience: 'roof',
  map: { floor: 'RF', rect: [28, 28, 44, 40], label: 'Bell Tower' },
  build(r, g) {
    const dawn = !!g.state.flags.victory;
    r.background = new THREE.Color(dawn ? 0x58404e : 0x060912);
    r.hemi(dawn ? 0xd8a8a0 : 0x6478a4, dawn ? 0x3a2820 : 0x16120e, dawn ? 1.7 : 1.35);
    r.sun(dawn ? 0xffb078 : 0x90a8e8, dawn ? 2.2 : 1.1, dawn ? [-10, 5, -8] : [-6, 13, 6], [0, 0, 0], 11);
    r.area(-6.7, -5.7, 6.7, 5.7);
    r.floor(-7, -6, 7, 6, 'stone', { surface: dawn ? 'stone' : 'wet' });
    r.surfaceName = 'stone';
    const k = new P.Kit();
    // parapet
    for (const [x, z, w, d] of [[0, -6.2, 14.8, 0.4], [-7.2, 0, 0.4, 12.4], [7.2, 0, 0.4, 12.4], [0, 6.2, 14.8, 0.4]]) {
      const h = z > 5 ? 0.45 : 0.85;
      k.add('stone', P.box(x, h / 2, z, w, h, d, { b: 0.05 }), P.box(x, h + 0.07, z, w + 0.12, 0.14, d + 0.14, { b: 0.05 }));
    }
    for (let x = -6.4; x <= 6.5; x += 1.6) k.add('stone', P.box(x, 1.18, -6.2, 0.75, 0.36, 0.46, { b: 0.06 }));
    for (let z = -4.8; z <= 4.9; z += 1.6) for (const s of [-1, 1]) k.add('stone', P.box(s * 7.2, 1.18, z, 0.46, 0.36, 0.75, { b: 0.06 }));
    for (const x of [-7.2, 7.2]) for (const z of [-6.2]) k.add('stone', P.box(x, 1.5, z, 0.75, 3.0, 0.75, { b: 0.1 }), P.spike([[x, 3.0, z], [x, 4.25, z]], 0.42));
    k.add('stone', P.box(0, -3.1, 6.6, 15, 6, 0.4));
    // the stair head
    k.add('brick', P.box(5.55, 1.4, 5.65, 2.3, 2.8, 0.9, { b: 0.04 }));
    k.add('darkmetal', P.box(5.55, 2.88, 5.55, 2.55, 0.18, 1.2, { b: 0.04 }));
    // chimneys and ducting
    for (const [x, z] of [[6.35, 1.6], [6.35, -1.9]]) k.add('brick', P.box(x, 0.8, z, 0.75, 1.6, 0.75, { b: 0.03 })).add('darkmetal', P.lathe(x, z, [[1.6, 0.2], [1.95, 0.2], [2.0, 0.3], [2.1, 0.06]], { seg: 12 }));
    k.add('darkmetal', P.pipe([[-6.8, 0.35, 4.6], [-6.7, 0.35, 0.0], [-6.8, 0.35, -4.8]], 0.14));
    r.staticRoot.add(k.build());
    r.solid(6.35, 1.6, 0.8, 0.8, 0, { sight: true }); r.solid(6.35, -1.9, 0.8, 0.8, 0, { sight: true }); r.solid(5.6, 5.4, 2.4, 0.7); r.solid(-6.7, 0, 0.35, 11);
    // the bell
    r.put(P.bellFrame(3.2, 4.5), 0, 0, -5.4, 0);
    const bell = P.bell(1.15);
    r.put(bell, 0, 4.15, -5.4, 0, { dynamic: true }); r.dyn.bell = bell;
    r.solid(-1.65, -5.4, 0.55, 0.9); r.solid(1.65, -5.4, 0.55, 0.9);
    let swing = 0;
    r.ringBell = () => { swing = 5.5; };
    r.update((dt, t) => { if (swing > 0) { swing -= dt; bell.rotation.x = Math.sin(t * 4.4) * 0.52 * Math.min(1, swing / 2.5); } });
    const lever = P.lever(!!g.state.flags.victory);
    r.put(lever, -5.75, 0, 2.7, H, { dynamic: true, solid: [0.8, 0.6] }); r.dyn.lever = lever;
    const rope = new P.Kit();
    rope.add('oak', P.pipe([[-5.75, 0.3, 2.7], [-6.9, 0.5, 1.2], [-6.9, 0.8, -4.8], [-4.0, 3.6, -5.7], [-0.6, 4.2, -5.5]], 0.028, { sub: 4 }));
    r.staticRoot.add(rope.build());
    r.put(P.crate(0.7, 61), -6.1, 0, -4.9, 0.25, { solid: [0.76, 0.76] });
    r.put(P.crate(0.55, 62), 6.15, 0, -4.9, -0.2, { solid: [0.6, 0.6] });
    r.put(P.crate(0.6, 63), 6.15, 0, 3.7, 0.4, { solid: [0.66, 0.66] });
    r.put(P.barrel(), -6.15, 0, 5.15, 0, { circle: 0.34 });
    r.put(P.rubble(29, 0.8, 18), -4.3, 0, -5.4); r.solid(-4.3, -5.5, 1.2, 0.6);
    r.put(P.rubble(30, 0.7, 14), 4.2, 0, -5.5); r.solid(4.2, -5.55, 1.1, 0.5);
    r.put(P.sconce(true), 4.5, 1.9, 5.18, PI);
    skyline(r, -22, -1.5, 80, 15);
    skyline(r, 0, -1.5, 70, 14, H, -26); skyline(r, 0, -1.5, 70, 14, -H, 26);
    r.grime(12, -6, -5, 6, 5, 157);
    r.lamp(4.5, 1.95, 4.85, 0xffb060, 8, 7);
    r.lamp(0, 5.4, -4.2, dawn ? 0xffc090 : 0x90a8ff, 14, 9);
    const fire = r.lamp(-5.9, 1.5, -4.2, 0xff7a24, dawn ? 3 : 13, 9);
    r.lamp(6.2, 2.4, -0.2, 0xff6a30, dawn ? 2 : 8, 8);
    if (!dawn) {
      r.flicker({ pos: [-5.9, 1.2, -4.4], radius: 5, color: [0.42, 0.17, 0.04], speed: 10, amp: 0.9, base: 0.2, lamp: fire });
      rain(r, [-9, -8, 9, 8], 1100, { y: 10, wind: -2.1 });
      lightning(r, g, { min: 5, max: 13, strength: 1.15 });
    }
    r.cam([0.0, 8.1, 11.9], [0, 0.85, -0.85], [[-7, -6, 7, 6]], { fov: 54, name: 'roof' });
    r.entry('council', 3.5, 4.55, -2.35);
    r.interact({ key: 'lever', x: -5.3, z: 2.7, r: 1.0, run: (gm) => gm.script('lever') });
    r.interact({ key: 'hatch', x: 5.0, z: 5.0, r: 0.9, run: (gm) => gm.msg('The stair below is choked with something that is still growing. There is no going back down.') });
    r.file({ key: 'bellwright', doc: 'bellwright', x: -4.2, y: 0.02, z: 4.3, r: 0.9 });
    r.item({ key: 'ammo', id: 'ammo9', qty: 24, x: -6.1, y: 0.72, z: -4.85, r: 1.15 });
    r.item({ key: 'shells', id: 'shells', qty: 8, x: 6.15, y: 0.57, z: -4.85, r: 1.15 });
    r.item({ key: 'spray', id: 'spray', x: 6.15, y: 0.62, z: 3.7, r: 1.15 });
    r.item({ key: 'mag44', id: 'ammo44', qty: 6, x: -6.15, y: 0.95, z: 5.15, r: 1.1 });
    r.item({ key: 'ammo2', id: 'ammo9', qty: 20, x: 6.2, y: 0.02, z: 0, r: 1.0 });
    r.trigger({ key: 'roof', rect: [-7, -6, 7, 6], run: (gm) => gm.script('towerIntro'), when: () => !g.state.flags.victory });
  },
};
