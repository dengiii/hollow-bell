// Street level: the forecourt, the great atrium, the watch room (sanctuary) and
// the records office.
import * as THREE from 'three';
import * as P from '../../art/props.js';
import { rain, lightning, skyline, deskSet } from './common.js';

const PI = Math.PI, H = Math.PI / 2;

// ====================================================================== street
export const forecourt = {
  id: 'forecourt', name: 'Vesper Hall — Forecourt', ambience: 'rain',
  map: { floor: '1F', rect: [38, 76, 24, 14], label: 'Forecourt' },
  build(r, g) {
    r.background = new THREE.Color(0x05080f);
    r.hemi(0x5a6c92, 0x14100c, 1.35);
    r.sun(0x8fa8e0, 0.9, [-7, 12, 9], [0, 0, 4], 13);
    r.area(-5.75, -1.35, 5.75, 6.5);
    r.area(-5.05, 5.9, 5.45, 8.7);
    r.area(-1.45, 8.1, 1.45, 9.5);
    r.area(-5.35, 9.0, 6.4, 12.7);
    r.floor(-6.2, -1.6, 6.2, 8.6, 'stone', { surface: 'stone' });
    r.floor(-11, 8.6, 11, 17, 'asphalt', { surface: 'stone' });
    r.floor(-1.5, -1.6, 1.5, 8.6, 'concrete', { y: 0.004, surface: 'stone' });
    r.surfaceName = 'stone';
    // the Hall's facade
    r.wall('n', -11, -1.6, 11, -1.6, 9, 'stone', { trim: 'stone' });
    const k = new P.Kit();
    k.add('stone', P.box(0, 3.95, -1.42, 5.4, 0.34, 0.42, { b: 0.06 }), P.box(0, 4.25, -1.46, 5.9, 0.2, 0.34, { b: 0.05 }), P.box(0, 7.7, -1.46, 22, 0.35, 0.34, { b: 0.08 }), P.box(0, 4.7, -1.53, 22, 0.16, 0.16));
    for (const x of [-9.4, -6.2, 6.2, 9.4]) k.add('stone', P.box(x, 4, -1.47, 0.55, 8, 0.28, { b: 0.07 }));
    k.add('stone', P.box(0, 0.045, -1.05, 4.6, 0.09, 1.05, { b: 0.03 }));
    r.staticRoot.add(k.build());
    r.put(P.sign(['VESPER HALL', 'MUNICIPAL OFFICES · 4TH PRECINCT'], 3.6, 0.62, { bg: 0x2e2a22, fg: 0xcdbd92, border: 0x6a5a38 }), 0, 4.62, -1.2, 0);
    for (const x of [-2.15, 2.15]) { r.put(P.column(3.8, 0.27, 'stone'), x, 0, -0.95); r.circle(x, -0.95, 0.4, { sight: true }); }
    for (const x of [-4.3, 4.3]) { r.put(P.windowUnit(1.25, 1.9, 7 + x, { lit: x > 0, boards: x < 0 }), x, 1.15, -1.57); r.put(P.windowUnit(1.1, 1.6, 12 + x, { lit: false }), x, 5.35, -1.57); }
    for (const x of [-1.6, 1.6, -7.8, 7.8]) r.put(P.windowUnit(1.1, 1.6, 22 + x, { lit: x === 1.6 }), x, 5.35, -1.57);
    for (const x of [-3.15, 3.15]) r.put(P.sconce(true), x, 2.5, -1.55);
    // courtyard walls and railings
    r.wall('w', -6.0, 8.5, -6.0, -1.6, 3.4, 'brick', { trim: 'stone' });
    r.wall('e', 6.0, -1.6, 6.0, 8.5, 3.4, 'brick', { trim: 'stone' });
    for (const s of [-1, 1]) {
      r.put(P.ironFence(4.5, 1.55), s * 3.85, 0, 8.55);
      r.solid(s * 3.85, 8.55, 4.6, 0.3);
      const leaf = P.ironFence(1.45, 1.5);
      r.put(leaf, s * 1.74, 0, 7.85, s * H * 0.92);
    }
    r.put(P.noticeBoard(1.0, 0.75, 41, { papers: 6 }), -5.95, 1.55, 3.0, H);
    r.put(P.sign(['QUARANTINE', 'BY ORDER OF MERIDIAN BIOLOGIC'], 1.3, 0.55, { bg: 0xb89a18, fg: 0x141008, border: 0x141008 }), 5.97, 1.7, 3.6, -H);
    // street furniture
    for (const s of [-1, 1]) { r.put(P.streetLamp(true), s * 4.7, 0, 7.5); r.circle(s * 4.7, 7.5, 0.24); }
    r.put(P.streetLamp(false), -5.6, 0, 13.4);
    const amb = P.ambulance();
    r.put(amb, 2.9, 0, 11.55, -H);
    r.solid(2.95, 11.55, 5.75, 2.45, 0, { sight: true });
    r.put(P.barrel(), -5.4, 0, 0.1); r.circle(-5.4, 0.1, 0.34);
    r.put(P.crate(0.75, 3), -5.3, 0, 1.15, 0.3, { solid: [0.8, 0.8] });
    r.put(P.crate(0.55, 8), 5.4, 0, 0.2, -0.2, { solid: [0.6, 0.6] });
    r.put(P.bench(1.7), 5.35, 0, 5.4, -H, { solid: [1.75, 0.65] });
    r.put(P.trashBin(), -5.5, 0, 6.4, 0, { circle: 0.22 });
    r.put(P.papers(11, 2.2, 22), -1, 0, 5.5);
    r.put(P.rubble(4, 0.7, 14), 5.3, 0, -0.9);
    r.solid(5.35, -0.9, 1.2, 1.0);
    skyline(r, 24, 6.2, 70, 14, PI);
    // the officer who made the last call
    r.corpse('officer', 3, -2.35, 5.35, 2.3, { pool: 1.5 });
    r.solid(-2.45, 5.35, 0.7, 0.7);
    r.decal('drag', -1.9, 6.6, 2.4, { rot: 0.7, seed: 4 });
    r.wallDecal('hand', -5.98, 1.1, 5.2, H, 0.75, { seed: 3, group: 'w' });
    r.grime(9, -5.5, -1, 5.5, 8, 13);
    // lights
    const door = r.lamp(0, 3.3, -0.35, 0xffb468, 11, 8);
    r.lamp(-4.7, 3.55, 7.5, 0xffc880, 16, 10);
    r.lamp(4.7, 3.55, 7.5, 0xffc880, 16, 10);
    r.lamp(0.8, 3.1, 10.9, 0x6a86ff, 6, 6);
    r.flicker({ pos: [0.2, 2.8, 11.2], radius: 5, color: [0.55, 0.03, 0.02], speed: 6, amp: 1.3, base: 0 });
    r.flicker({ pos: [3.2, 2.8, 11.2], radius: 5, color: [0.03, 0.08, 0.6], speed: 7.7, amp: 1.2, base: 0 });
    r.flicker({ pos: [-3.15, 2.6, -1.1], radius: 2.2, color: [0.35, 0.2, 0.08], speed: 13, amp: 0.7 });
    void door;
    rain(r, [-9, -1.4, 9, 15], 950, { y: 8.5 });
    lightning(r, g);
    // cameras
    r.cam([-6.5, 2.95, 12.9], [-0.9, 0.35, 9.0], [[-6.6, 8.6, 6.6, 13]], { fov: 63 });
    r.cam([2.2, 5.2, 12.5], [0.1, 0.55, 2.9], [[-6, 3.3, 6, 8.6]], { fov: 60 });
    r.cam([5.9, 3.5, 6.2], [-0.7, 0.55, 0.2], [[-6, -1.6, 6, 3.3]], { fov: 60 });
    r.entry('start', -2.2, 10.4, PI * 0.82);
    r.entry('door', 0, 0.2, 0);
    r.door({ key: 'hall', x: 0, z: -1.6, ry: 0, kind: 'grand', to: 'atrium', entry: 'front' });
    r.interact({ key: 'officer', x: -2.35, z: 5.35, r: 1.15, y: 0.2, run: (gm) => gm.script('officerBody') });
    r.interact({ key: 'rig', x: 1.0, z: 10.5, r: 1.2, run: (gm) => gm.script('ambulance') });
    r.interact({ key: 'rear', x: 5.6, z: 10.9, r: 1.0, run: (gm) => gm.msg('The rear doors are jammed against the kerb. Everything worth taking is already in your bag.') });
    r.interact({ key: 'quar', x: 5.8, z: 3.6, r: 0.9, run: (gm) => gm.msg('A fresh quarantine placard, stapled over a missing-person notice. The staples are still bright.') });
    r.item({ key: 'pistol', id: 'pistol', qty: 12, x: -1.72, z: 4.95, ry: 0.7, r: 1.0 });
    r.item({ key: 'mag', id: 'ammo9', qty: 14, x: -2.0, z: 4.6, ry: 0.2, r: 0.9 });
    r.item({ key: 'saline', id: 'saline', x: -0.55, z: 10.0, ry: -0.5 });
    r.file({ key: 'dispatch', doc: 'dispatch', x: -3.4, z: 9.5, ry: 0.4 });
    r.trigger({ key: 'bang', rect: [-5.8, 1.5, 5.8, 3.0], run: (gm) => gm.script('forecourtBang') });
  },
};

// ====================================================================== atrium
export const atrium = {
  id: 'atrium', name: 'Atrium', ambience: 'hall',
  map: { floor: '1F', rect: [32, 36, 36, 38], label: 'Atrium' },
  build(r, g) {
    const power = !!g.state.flags.power;
    r.hemi(0x707c98, 0x2a1c12, 1.15);
    r.sun(0x93a8d8, 0.75, [6, 14, 6], [0, 0, 0], 12);
    r.area(-8.2, -4.7, 8.2, 7.25);
    r.area(-8.2, -7.7, -2.4, -4.0);
    r.area(2.4, -7.7, 8.2, -4.0);
    r.area(-1.55, -7.85, 1.55, -4.0);
    r.shell(-8.5, -8, 8.5, 7.5, 7, { wall: 'plaster', wains: 'panel', floor: 'marbleFloor', surface: 'marble', wh: 1.5 });
    r.floor(-1.35, -5.0, 1.35, 7.5, 'carpet', { y: 0.006, surface: 'carpet' });
    for (const x of [-4.7, 4.7]) for (const z of [-3.7, 2.5]) { r.put(P.column(6.9, 0.29), x, 0, z); r.circle(x, z, 0.46, { sight: true }); }
    r.put(P.statue(), 0, 0, -0.9); r.circle(0, -0.9, 0.78, { sight: true });
    r.put(P.plaque(['IN MEMORY OF THE FOURTEEN', 'WHO RANG THE BELL', 'MDCCCLXXI'], 0.72, 0.34), 0, 0.5, -0.47);
    // grand stair to the council chamber
    r.put(P.stairs(3.55, 8, 0.18, 0.3, 'marble', true), 0, 0, -5.15);
    const k = new P.Kit();
    k.add('marble', P.box(0, 0.72, -7.72, 3.6, 1.44, 0.58));
    k.add('carpet', P.box(0, 1.447, -7.72, 2.0, 0.012, 0.58, { b: 0.004 }));
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) k.add('marbleDark', P.box(s * 1.94, (0.18 * (i + 1) + 0.16) / 2, -5.15 - i * 0.3, 0.3, 0.18 * (i + 1) + 0.16, 0.31, { b: 0.016 }));
      k.add('darkwood', P.rod([s * 1.94, 0.98, -4.92], [s * 1.94, 2.45, -7.55], 0.052));
      for (let i = 0; i < 8; i += 1) k.add('brass', P.rod([s * 1.94, 0.18 * (i + 1) + 0.15, -5.15 - i * 0.3], [s * 1.94, 0.98 + 0.184 * (i + 0.7), -5.15 - i * 0.3], 0.016));
      k.add('marbleDark', P.box(s * 1.94, 0.62, -4.75, 0.38, 1.24, 0.38, { b: 0.035 })); k.add('brass', P.ball(s * 1.94, 1.38, -4.75, 0.14));
    }
    r.staticRoot.add(k.build());
    r.solid(-1.95, -6.3, 0.34, 3.5); r.solid(1.95, -6.3, 0.34, 3.5);
    r.ramp(-1.8, -7.42, 1.8, -5.0, 1.49, 0.05);
    r.ramp(-1.8, -8, 1.8, -7.42, 1.44, 1.44);
    r.put(P.wallClock(4, 17, 0.62), 0, 5.35, -7.94);
    for (const x of [-3.1, 3.1]) r.put(P.banner(1.05, 3.4), x, 3.9, -7.95);
    for (const [x, s] of [[-5.9, 3], [5.9, 8]]) r.put(P.portrait(s, 1.1, 1.45), x, 3.15, -7.95);
    for (const x of [-2.35, 2.35]) r.put(P.sconce(true), x, 2.9, -7.97, 0, { group: 'n' });
    // tall night windows
    for (const z of [0.25, -5.2]) { r.put(P.windowUnit(1.35, 2.7, 3 + z, { curtain: 'fabric' }), -8.47, 2.5, z, H, { group: 'w' }); r.put(P.windowUnit(1.35, 2.7, 9 + z, { curtain: 'fabric', broken: z < -3 }), 8.47, 2.5, z, -H, { group: 'e' }); }
    for (const x of [-4.6, 4.6]) r.put(P.windowUnit(1.45, 2.6, 15 + x, { curtain: 'fabric' }), x, 1.9, 7.47, PI, { group: 's' });
    // furnishings
    r.put(P.counter(2.8), -5.25, 0, 5.15, PI, { solid: [2.96, 0.86] });
    const tel = P.telephone(); r.put(tel, -5.9, 1.12, 5.2, PI);
    const lamp = P.deskLamp(true); r.put(lamp, -6.3, 1.12, 5.12, PI + 0.4);
    r.put(P.chair('office'), -5.2, 0, 6.35, 0.5); r.circle(-5.2, 6.35, 0.28);
    r.put(P.bench(1.9), -8.05, 0, 0.25, H, { solid: [1.95, 0.66] });
    r.put(P.bench(1.9), 8.05, 0, 0.25, -H, { solid: [1.95, 0.66] });
    for (const [x, z, s] of [[-7.9, -7.35, 1], [7.9, -7.35, 2], [7.85, 6.75, 3], [-2.35, 6.8, 4], [2.35, 6.8, 5]]) r.put(P.plant(s), x, 0, z, s, { circle: 0.26 });
    r.put(P.noticeBoard(1.5, 1.0, 9), -8.46, 1.75, 5.5, H, { group: 'w' });
    r.put(P.plaque(['VESPER HALL', 'DIRECTORY'], 0.8, 0.9), 8.46, 1.85, 5.35, -H, { group: 'e' });
    r.put(P.chandelier(true), 0, 5.55, 2.0);
    r.put(P.trashBin(), -3.5, 0, 5.55, 0, { circle: 0.2 });
    // signs of the night
    r.put(P.papers(21, 1.8, 26), 3.4, 0, 3.4);
    r.put(P.papers(5, 1.1, 10), -5.2, 0, 4.1);
    r.put(P.crate(0.62, 14), 6.2, 0, 6.6, 0.4, { solid: [0.68, 0.68] });
    r.put(P.crate(0.5, 15), 5.55, 0, 6.85, -0.3, { solid: [0.55, 0.55] });
    r.put(P.gurney({ sheet: false }), 5.9, 0, -5.9, 0.5, { solid: [0.75, 1.95] });
    r.corpse('civilian', 8, 6.55, -3.05, -2.1, { pool: 1.3 });
    r.circle(6.55, -3.05, 0.34);
    r.decal('drag', 3.4, 0.9, 3.0, { rot: 1.25, seed: 2, opacity: 0.8 });
    r.decal('splat', -6.4, -5.9, 1.2, { seed: 5 });
    r.wallDecal('hand', 2.9, 1.15, 7.49, PI, 0.8, { seed: 6, group: 's' });
    r.wallDecal('splat', -8.49, 1.9, -6.9, H, 1.2, { seed: 8, group: 'w' });
    r.grime(14, -8, -7, 8, 7, 31);
    // lights
    const ch = r.lamp(0, 4.95, 2.0, 0xffc47c, power ? 46 : 30, 15);
    const desk = r.lamp(-6.2, 1.75, 4.85, 0xffb45c, 5, 5);
    const sl = r.lamp(-2.35, 3.0, -7.4, 0xffa04c, 11, 8);
    const sr = r.lamp(2.35, 3.0, -7.4, 0xffa04c, 11, 8);
    if (!power) {
      r.flicker({ pos: [0, 4.8, 2.0], radius: 7, color: [0.09, 0.06, 0.03], speed: 9, amp: 1, base: 0, lamp: ch });
      r.flicker({ pos: [2.35, 2.9, -7.6], radius: 2.6, color: [0.3, 0.16, 0.05], speed: 15, amp: 0.8, base: 0.1, lamp: sr });
    } else { r.hemi(0x8890a8, 0x382818, 1.4); sl.intensity = 16; sr.intensity = 16; }
    void desk;
    lightning(r, g, { min: 11, max: 26, strength: 0.55 });
    // cameras
    r.cam([1.9, 4.7, 0.75], [-0.35, 0.75, 6.0], [[-3.5, 3.8, 3.5, 7.5]], { fov: 54 });
    r.cam([-0.9, 5.7, 8.3], [0.1, 0.5, -0.6], [[-3.5, -2.3, 3.5, 3.8]], { fov: 52, hide: ['s'] });
    r.cam([4.15, 5.0, -0.1], [-0.9, 0.9, -5.7], [[-3.5, -8, 3.5, -2.3]], { fov: 56 });
    r.cam([-5.5, 4.35, 2.3], [-5.15, 1.05, -1.4], [[-8.5, -8, -3.5, 0.7]], { fov: 60 });
    r.cam([3.0, 4.3, 1.1], [5.9, 0.8, -2.6], [[3.5, -8, 8.5, 0.7]], { fov: 63 });
    r.cam([-6.45, 3.75, -1.0], [-4.9, 0.15, 3.65], [[-8.5, 0.7, -3.5, 7.5]], { fov: 61 });
    r.cam([6.0, 4.05, -0.75], [5.35, 0.35, 3.3], [[3.5, 0.7, 8.5, 7.5]], { fov: 62 });
    // doors
    r.entry('front', 0, 6.35, PI);
    r.entry('watch', -7.35, -2.0, H);
    r.entry('records', -7.35, 3.1, H);
    r.entry('gallery', 7.35, -2.0, -H);
    r.entry('boiler', 7.35, 3.1, -H);
    r.entry('council', 0, -7.15, 0);
    r.door({ key: 'front', x: 0, z: 7.5, ry: PI, kind: 'grand', group: 's', to: 'forecourt', entry: 'door', lock: { flag: 'never', msg: 'Steel quarantine shutters have dropped across the outside. The doors do not give a millimetre.' } });
    r.door({ key: 'watch', x: -8.5, z: -2.0, ry: H, label: 'CONSTABLE OF THE WATCH', group: 'w', to: 'watch', entry: 'atrium' });
    r.door({ key: 'records', x: -8.5, z: 3.1, ry: H, label: 'RECORDS', group: 'w', to: 'records', entry: 'atrium' });
    r.door({ key: 'gallery', x: 8.5, z: -2.0, ry: -H, label: 'UPPER GALLERY', group: 'e', to: 'gallery', entry: 'atrium', lock: { item: 'keyWatch', msg: 'The gallery stair is locked. A brass plate under the keyhole reads WATCHMAN.' } });
    r.door({ key: 'boiler', x: 8.5, z: 3.1, ry: -H, kind: 'metal', label: 'PLANT ROOM', group: 'e', to: 'boiler', entry: 'atrium', lock: { item: 'keyBoiler', msg: 'A heavy fire door. The lock is stamped BOILER.' } });
    r.door({ key: 'council', x: 0, z: -8, ry: 0, y: 1.44, kind: 'gate', w: 3.1, h: 2.5, to: 'council', entry: 'atrium', lock: { flag: 'power', item: 'sealFull', consume: true, msgFlag: 'The council gate is held by an electric bolt. Without power it will not draw. At its centre is a round socket the width of your palm.', msg: 'The bolt hums, live now. The socket at its centre is waiting for something round, about the width of your palm.' } });
    r.interact({ key: 'plaque', x: 0, z: -0.15, r: 1.0, run: (gm) => gm.script('plaque') });
    r.interact({ key: 'clockLook', x: 1.55, z: -5.0, r: 0.8, run: (gm) => gm.script('clock') });
    r.interact({ key: 'clockLook2', x: -1.55, z: -5.0, r: 0.8, run: (gm) => gm.script('clock') });
    r.interact({ key: 'phone', x: -5.9, z: 4.6, r: 0.8, run: (gm) => gm.script('phone') });
    r.interact({ key: 'directory', x: 8.3, z: 5.35, r: 0.9, run: (gm) => gm.msg('DIRECTORY — Ground: Watch Room, Records. Upper: Second Watch, Chief of Police, Evidence. Below: Plant Room, Coroner. Top: Council Chamber and Bell Tower.') });
    r.interact({ key: 'victim', x: 6.55, z: -3.05, r: 1.0, y: 0.2, run: (gm) => gm.msg('A man in a rain jacket. Both of his hands are pressed over his ears.') });
    r.file({ key: 'quarantine', doc: 'quarantine', x: -4.55, y: 1.125, z: 5.0, ry: 0.2, r: 0.9 });
    r.item({ key: 'tape', id: 'tape', qty: 2, x: -4.0, y: 1.12, z: 5.1, ry: 0.4, r: 0.9 });
    r.item({ key: 'mag1', id: 'ammo9', qty: 12, x: -7.95, y: 0.47, z: 0.55, ry: 1.2 });
    r.item({ key: 'casings', id: 'casings', x: 5.6, y: 0.02, z: -4.9, when: () => !!g.state.flags.power });
    // pressure on the way back
    r.enemy({ key: 'a1', type: 'hollow', kind: 'civilian', seed: 21, x: 5.2, z: 4.2, yaw: -2.2, mode: 'idle', when: () => g.state.flags.gotKeycard });
    r.enemy({ key: 'a2', type: 'hollow', kind: 'clerk', seed: 22, x: -5.6, z: -5.6, yaw: 0.6, mode: 'patrol', path: [[-6, -5.6], [-6.4, 1.8]], when: () => g.state.flags.gotKeycard });
    r.enemy({ key: 'a3', type: 'hollow', kind: 'officer', seed: 23, x: -1.0, z: 3.8, yaw: 2.6, mode: 'idle', when: () => g.state.flags.power });
    r.enemy({ key: 'a4', type: 'keener', seed: 3, x: 3.0, z: -3.4, yaw: -0.8, mode: 'idle', when: () => g.state.flags.power });
    r.trigger({ key: 'seal', rect: [-8.5, -8, 8.5, 6.9], run: (gm) => gm.script('seal') });
  },
};

// ================================================================== watch room
export const watch = {
  id: 'watch', name: 'Watch Room', ambience: 'safe', music: 'safe', safe: true,
  map: { floor: '1F', rect: [12, 40, 18, 14], label: 'Watch' },
  build(r, g) {
    r.hemi(0x9a8668, 0x2a1e12, 1.15);
    r.sun(0xffd4a0, 0.35, [2, 7, 3], [0, 0, 0], 5);
    r.area(-2.95, -2.55, 2.95, 2.55);
    r.shell(-3.2, -2.8, 3.2, 2.8, 3.4, { wall: 'wallpaper', wains: 'panel', floor: 'planks', surface: 'wood' });
    r.floor(-1.6, -1.1, 1.7, 1.5, 'carpet', { y: 0.006, surface: 'carpet' });
    deskSet(r, -1.5, -2.2, 0, { lamp: true, typewriter: true, phone: true, w: 1.8 });
    r.put(P.chair('leather'), -1.45, 0, -1.4, PI - 0.5); r.circle(-1.45, -1.4, 0.25);
    r.put(P.recorder(), 1.35, 0, -2.3, 0, { solid: [0.76, 0.6] });
    r.put(P.itemBox(), -2.58, 0, 0.35, H, { solid: [1.06, 0.62] });
    r.put(P.lockers(3), -1.5, 0, 2.5, PI, { solid: [1.42, 0.48] });
    r.put(P.bookshelf(1.2, 2.3, 4), 2.93, 0, -1.05, -H, { solid: [1.28, 0.46] });
    r.put(P.mapBoard(), 0.05, 1.95, -2.76);
    r.put(P.bench(1.2), 2.8, 0, 0.85, -H, { solid: [1.25, 0.6] });
    r.put(P.radiator(0.9), 0.35, 0, 2.68, PI);
    r.put(P.noticeBoard(0.9, 0.65, 5, { papers: 6 }), -3.16, 1.8, -1.55, H, { group: 'w' });
    r.put(P.wallClock(11, 52, 0.22), 0.4, 2.45, 2.77, PI, { group: 's' });
    r.put(P.portrait(31, 0.55, 0.72), 3.17, 2.05, 0.6, -H, { group: 'e' });
    r.put(P.windowUnit(1.0, 1.25, 44, { boards: true }), -3.17, 1.55, 1.75, H, { group: 'w' });
    r.put(P.plant(9, { dead: false }), 2.7, 0, -2.35, 0, { circle: 0.25 });
    r.put(P.hangingLamp(0.7, true), 0.1, 3.4, 0.0);
    r.put(P.papers(7, 0.7, 6), -0.9, 0, -0.9);
    r.grime(4, -2.5, -2, 2.5, 2, 71);
    r.lamp(-2.1, 1.28, -1.95, 0xffb458, 3.6, 5);
    r.lamp(0.1, 2.45, 0.0, 0xffcb90, 13, 8);
    r.lamp(1.4, 1.65, -1.8, 0xff9438, 1.6, 2.6);
    r.cam([2.95, 3.2, 2.6], [-1.0, 0.35, -0.95], [[-3.2, -2.8, 3.2, 0.25]], { fov: 60 });
    r.cam([-2.9, 3.25, -2.58], [0.45, 0.2, 0.95], [[-3.2, 0.25, 3.2, 2.8]], { fov: 61 });
    r.entry('atrium', 1.75, 1.7, -PI * 0.82);
    r.door({ key: 'atrium', x: 1.75, z: 2.8, ry: PI, group: 's', to: 'atrium', entry: 'watch' });
    r.interact({ key: 'recorder', x: 1.35, z: -1.85, r: 0.9, run: (gm) => gm.script('recorder') });
    r.interact({ key: 'box', x: -2.15, z: 0.35, r: 0.9, run: (gm) => gm.openBox() });
    r.interact({ key: 'mapboard', x: 0.05, z: -2.4, r: 0.75, run: (gm) => gm.script('mapBoard') });
    r.interact({ key: 'lockers', x: -1.5, z: 2.15, r: 0.8, run: (gm) => gm.msg('Three duty lockers, emptied in a hurry. A child\'s drawing is taped inside one: a bell with a frowning face.') });
    r.interact({ key: 'typewriter', x: -1.5, z: -1.8, r: 0.5, run: (gm) => gm.msg('The sheet in the typewriter says one thing, over and over: DO NOT ANSWER IT. DO NOT ANSWER IT.') });
    r.file({ key: 'watchlog', doc: 'watchlog', x: -0.82, y: 0.8, z: -2.02, ry: -0.2, r: 0.9 });
    r.file({ key: 'safememo', doc: 'safememo', x: -2.05, y: 0.8, z: -1.98, ry: 0.5, r: 0.9 });
    r.item({ key: 'tape', id: 'tape', qty: 3, x: 0.9, y: 0.77, z: -2.15, ry: 0.4, r: 0.95 });
    r.item({ key: 'ammo', id: 'ammo9', qty: 14, x: 2.72, y: 0.47, z: 0.7, ry: 1.1, r: 0.9 });
    r.item({ key: 'saline', id: 'saline', x: 2.72, y: 0.47, z: 1.15, ry: 0.2, r: 0.9 });
  },
};

// ===================================================================== records
export const records = {
  id: 'records', name: 'Records Office', ambience: 'office',
  map: { floor: '1F', rect: [10, 56, 20, 18], label: 'Records' },
  build(r, g) {
    const power = !!g.state.flags.power, open = !!g.state.flags.shelvesOpen;
    r.hemi(0x6e7a76, 0x1a160e, power ? 1.25 : 0.95);
    r.sun(0x8fa0c8, 0.55, [4, 9, 6], [0, 0, 0], 8);
    r.area(-5.75, -3.75, 5.75, 3.75);
    r.shell(-6, -4, 6, 4, 3.6, { wall: 'plasterGreen', wains: 'panel', floor: 'planks', surface: 'wood' });
    // the archive vault behind motorised stacks
    const k = new P.Kit();
    for (const s of [-1, 1]) k.add('brick', P.box(-5.03, 1.8, s * 2.98, 1.96, 3.6, 2.04, { b: 0.02 })).add('darkmetal', P.box(-4.05, 1.8, s * 1.96, 0.1, 3.6, 0.12));
    k.add('darkmetal', P.box(-4.05, 2.9, 0, 0.12, 0.14, 4.0));
    for (const x of [-3.9, -3.22]) k.add('iron', P.box(x, 0.012, 0, 0.055, 0.024, 7.9, { b: 0.006 }));
    k.add('marbleDark', P.box(-5.35, 0.42, 0, 0.55, 0.84, 0.55, { b: 0.04 })); k.add('fabric', P.box(-5.35, 0.855, 0, 0.42, 0.03, 0.42, { b: 0.012 }));
    r.staticRoot.add(k.build());
    r.solid(-4.85, 2.88, 3.4, 1.9); r.solid(-4.85, -2.88, 3.4, 1.9);
    r.solid(-5.35, 0, 0.6, 0.6);
    const shelves = [-1, 1].map((s, i) => {
      const obj = P.shelfUnit(30 + i * 7);
      const z = s * (open ? 2.9 : 0.97);
      r.put(obj, -3.55, 0, z, H, { dynamic: true });
      const solid = r.solid(-3.55, z, 0.98, 1.96, 0, { sight: true });
      return { obj, solid, s };
    });
    r.dyn.shelves = shelves;
    r.update((dt) => {
      for (const sh of shelves) {
        const target = sh.s * (g.state.flags.shelvesOpen ? 2.9 : 0.97);
        const z = sh.obj.position.z;
        if (Math.abs(target - z) < 0.002) continue;
        const nz = z + Math.sign(target - z) * Math.min(Math.abs(target - z), dt * 0.7);
        sh.obj.position.z = nz; sh.solid.z = nz; r.collision.grid = null;
      }
    });
    // stacks, desks and cabinets
    for (let x = -1.7; x <= 1.9; x += 0.575) r.put(P.cabinet(4, { open: Math.abs(x - 0.6) < 0.1 ? 2 : -1 }), x, 0, 3.66, PI);
    r.solid(0.05, 3.66, 4.2, 0.66, 0, { sight: false });
    r.put(P.bookshelf(1.5, 2.6, 11), -1.65, 0, -3.77, 0, { solid: [1.58, 0.46], sight: true });
    r.put(P.bookshelf(1.5, 2.6, 12, { boxes: true }), 0.0, 0, -3.77, 0, { solid: [1.58, 0.46], sight: true });
    r.put(P.bookshelf(1.5, 2.6, 13), 1.65, 0, -3.77, 0, { solid: [1.58, 0.46], sight: true });
    r.put(P.safe(), 4.1, 0, -3.55, 0, { solid: [0.96, 0.8] });
    r.put(P.cabinet(3, { mat: 'metal' }), 5.15, 0, -3.62, 0, { solid: [0.58, 0.66] });
    deskSet(r, 1.15, 0.55, H, { lamp: true, typewriter: true, chair: 'wood', papersSeed: 3 });
    deskSet(r, 2.75, -1.6, -H, { phone: true, chair: 'office', papersSeed: 8 });
    deskSet(r, 4.15, 2.45, PI, { lamp: true, papersSeed: 12 });
    const tipped = P.chair('wood'); tipped.rotation.z = -1.45; r.put(tipped, -0.6, 0.24, -0.4, 0.8); r.circle(-0.8, -0.45, 0.3);
    r.put(P.noticeBoard(1.3, 0.9, 17), 5.96, 1.8, -1.6, -H, { group: 'e' });
    r.put(P.windowUnit(1.2, 1.7, 52), 3.9, 1.4, 3.97, PI, { group: 's' });
    r.put(P.windowUnit(1.2, 1.7, 57, { broken: true }), -2.6, 1.4, -3.97, 0, { group: 'n' });
    r.put(P.radiator(1.0), 5.86, 0, 2.55, -H);
    r.put(P.crate(0.52, 22), -2.55, 0, -3.35, 0.3, { solid: [0.58, 0.58] });
    r.put(P.papers(15, 1.4, 30), -0.9, 0, 1.2);
    r.put(P.papers(16, 1.2, 14), 2.0, 0, -0.4);
    r.put(P.hangingLamp(0.65), 1.2, 3.6, -0.6);
    r.put(P.hangingLamp(0.65, power), -1.8, 3.6, 0.8);
    r.corpse('worker', 14, -1.95, 2.25, 2.4, { pool: 1.6, clip: 'corpse' });
    r.circle(-2.0, 2.3, 0.34);
    r.decal('splat', -1.3, 1.9, 1.3, { seed: 3 });
    r.wallDecal('splat', -0.9, 1.5, 3.99, PI, 1.0, { seed: 2, group: 's' });
    r.grime(8, -3, -3.5, 5.5, 3.5, 47);
    r.lamp(1.2, 2.7, -0.6, 0xffc890, 11, 8);
    const l2 = r.lamp(-1.8, 2.7, 0.8, 0xd8e8d0, power ? 9 : 4, 7);
    r.lamp(4.55, 1.35, 2.35, 0xffb45c, 3, 4);
    r.lamp(-5.0, 2.5, 0.2, power ? 0xb8d8ff : 0x506080, power ? 8 : 1.5, 5);
    if (!power) r.flicker({ pos: [-1.8, 2.6, 0.8], radius: 4, color: [0.12, 0.17, 0.13], speed: 17, amp: 1.2, base: 0, lamp: l2 });
    lightning(r, g, { min: 13, max: 30, strength: 0.5 });
    r.cam([-2.75, 3.45, 3.8], [3.5, 0.35, -0.7], [[1.35, -4, 6, 4]], { fov: 56 });
    r.cam([3.2, 3.1, 2.9], [-2.7, 0.4, -1.4], [[-3.2, -4, 1.35, 4]], { fov: 62 });
    r.cam([-2.35, 3.35, 2.85], [-5.0, 0.5, -0.7], [[-6, -1.9, -3.2, 1.9]], { fov: 56 });
    r.entry('atrium', 4.95, 0.75, -H);
    r.door({ key: 'atrium', x: 6, z: 0.75, ry: -H, group: 'e', to: 'atrium', entry: 'records' });
    r.interact({ key: 'safe', x: 4.1, z: -3.05, r: 0.9, run: (gm) => gm.script('safe') });
    r.interact({ key: 'shelves', x: -2.85, z: 0, r: 0.95, when: () => !g.state.flags.shelvesOpen, run: (gm) => gm.script('shelves') });
    r.interact({ key: 'cabinets', x: 0.1, z: 3.2, r: 0.8, run: (gm) => gm.msg('Births, deaths, permits. The folder for MERIDIAN BIOLOGIC has been removed, rail and all.') });
    r.file({ key: 'courier', doc: 'courier', x: 1.2, y: 0.8, z: 1.0, ry: 1.8, r: 1.0 });
    r.item({ key: 'ammo', id: 'ammo9', qty: 14, x: 2.75, y: 0.8, z: -1.25, ry: 0.4, r: 1.0 });
    r.item({ key: 'casings', id: 'casings', x: -0.2, y: 0.02, z: 2.75, ry: 0.4 });
    r.item({ key: 'powder', id: 'powderA', x: 4.55, y: 0.8, z: 2.5, ry: -0.5, r: 1.0 });
    r.item({ key: 'moon', id: 'sealMoon', x: -5.35, y: 0.875, z: 0, ry: H, r: 0.95, when: () => !!g.state.flags.shelvesOpen });
    r.item({ key: 'coag', id: 'coagulant', x: -5.5, y: 0.02, z: -1.4, when: () => !!g.state.flags.shelvesOpen });
    r.enemy({ key: 'feeder', type: 'hollow', kind: 'clerk', seed: 5, x: -1.4, z: 1.75, yaw: -0.85, mode: 'feed' });
    r.enemy({ key: 'riser', type: 'hollow', kind: 'orderly', seed: 6, x: -2.2, z: -2.4, yaw: 0.9, mode: 'dormant', wake: 'gotWatchKey', when: () => true });
    r.trigger({ key: 'first', rect: [-1.0, -4, 4.6, 4], run: (gm) => gm.script('firstHollow'), when: () => !g.state.flags.sawFirst });
  },
};
