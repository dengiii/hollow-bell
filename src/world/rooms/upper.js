// First floor: the gallery, the Second Watch squad room, the Chief's office and
// the evidence lock-up.
import * as THREE from 'three';
import * as P from '../../art/props.js';
import { windowTexture } from '../../art/textures.js';
import { lightning, deskSet } from './common.js';

const PI = Math.PI, H = Math.PI / 2;

// ===================================================================== gallery
export const gallery = {
  id: 'gallery', name: 'Upper Gallery', ambience: 'hall',
  map: { floor: '2F', rect: [20, 56, 60, 12], label: 'Gallery' },
  build(r, g) {
    const broken = !!g.state.flags.windowBroke, power = !!g.state.flags.power;
    r.background = new THREE.Color(0x04060c);
    r.hemi(0x74869e, 0x24180e, power ? 1.45 : 1.2);
    r.sun(0x8fa6dc, 0.75, [2, 7, 8], [0, 0, 0], 12);
    r.area(-9.75, -1.25, 9.75, 1.25);
    r.floor(-10, -1.5, 10, 1.5, 'planks', { surface: 'wood' });
    r.floor(-9.6, -0.68, 9.6, 0.68, 'carpet', { y: 0.006, surface: 'carpet' });
    r.surfaceName = 'wood';
    const o = { wains: 'panel' };
    r.wall('n', -10, -1.5, 10, -1.5, 3.6, 'wallpaperRed', o);
    r.wall('e', 10, -1.5, 10, 1.5, 3.6, 'wallpaperRed', o);
    r.wall('w', -10, 1.5, -10, -1.5, 3.6, 'wallpaperRed', o);
    // south wall with a real opening for the third window
    r.wall('s', 10, 1.5, 0.68, 1.5, 3.6, 'wallpaperRed', o);
    r.wall('s', -0.68, 1.5, -10, 1.5, 3.6, 'wallpaperRed', o);
    r.wall('s', 0.68, 1.5, -0.68, 1.5, 0.92, 'panel', { trim: 'darkwood', cornice: false });
    r.wall('s', 0.68, 1.5, -0.68, 1.5, 0.8, 'wallpaperRed', { y0: 2.8, trim: null });
    const night = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.6), new THREE.MeshBasicMaterial({ map: windowTexture(88, true), color: new THREE.Color(0.8, 0.8, 0.9) }));
    r.put(night, 0, 1.8, 2.75, PI, { group: 's' });
    const k = new P.Kit();
    k.add('darkwood', P.box(-0.73, 1.86, 1.5, 0.11, 1.98, 0.16), P.box(0.73, 1.86, 1.5, 0.11, 1.98, 0.16), P.box(0, 2.85, 1.5, 1.57, 0.11, 0.18), P.box(0, 0.92, 1.44, 1.68, 0.09, 0.26));
    r.group('s').add(k.build());
    const glass = new P.Kit();
    glass.add('darkwood', P.box(0, 1.86, 1.5, 0.045, 1.9, 0.04), P.box(0, 2.2, 1.5, 1.38, 0.045, 0.04));
    glass.add('glass', P.box(0, 1.86, 1.505, 1.36, 1.9, 0.008, { b: 0.002 }));
    const pane = glass.build({ cast: false });
    pane.visible = !broken; r.dynamicRoot.add(pane);
    const boards = new P.Kit();
    if (broken) { boards.add('glass', P.spike([[-0.64, 0.97, 1.5], [-0.45, 1.5, 1.5]], 0.12, { flat: 0.08 }), P.spike([[0.65, 2.76, 1.5], [0.36, 2.3, 1.5]], 0.14, { flat: 0.08 }), P.spike([[0.64, 0.97, 1.5], [0.5, 1.3, 1.5]], 0.09, { flat: 0.08 })); r.staticRoot.add(boards.build({ cast: false })); r.decal('splat', 0.1, 1.05, 0.9, { seed: 4 }); }
    r.dyn.pane = pane;
    for (const x of [-5.2, 5.4]) r.put(P.windowUnit(1.35, 1.9, 61 + x, { curtain: 'fabric' }), x, 0.95, 1.47, PI, { group: 's' });
    for (const [x, s] of [[-7.4, 1], [-4.9, 2], [-2.4, 3], [0.2, 4], [1.55, 9], [6.05, 5]]) r.put(P.portrait(s, s === 9 ? 0.52 : 0.78, s === 9 ? 0.68 : 1.02), x, 2.05, -1.47, 0, { group: 'n' });
    r.put(P.bench(1.5), -5.9, 0, -1.17, 0, { solid: [1.55, 0.55] });
    r.put(P.bench(1.3), -2.4, 0, -1.17, 0, { solid: [1.35, 0.55] });
    r.put(P.desk({ w: 1.0, d: 0.5, blotter: false }), 1.35, 0, -1.2, 0, { solid: [1.05, 0.55] });
    const ph = P.telephone(); r.put(ph, 1.15, 0.79, -1.24, 0.2);
    r.put(P.plant(2), -8.9, 0, -1.12, 0, { circle: 0.27 });
    r.put(P.plant(6), 6.35, 0, 1.12, 0, { circle: 0.27 });
    r.put(P.radiator(1.0), -2.7, 0, 1.37, PI, { group: 's' });
    r.put(P.radiator(1.0), 2.9, 0, 1.37, PI, { group: 's' });
    for (const x of [-7.6, -2.5, 2.6, 7.4]) r.put(P.sconce(true), x, 2.5, 1.47, PI, { group: 's' });
    r.put(P.sconce(false), -9.97, 2.4, -0.95, H, { group: 'w' });
    r.put(P.wallClock(11, 52, 0.24), 9.97, 2.55, 0, -H, { group: 'e' });
    r.put(P.papers(33, 0.8, 12), -3.4, 0, 0.2);
    r.put(P.papers(34, 0.7, 8), 7.2, 0, -0.2);
    const down = P.chair('leather'); down.rotation.z = 1.5; r.put(down, 4.8, 0.24, -0.85, 0.3); r.circle(4.75, -1.0, 0.3);
    r.corpse('officer', 31, 9.1, 0.75, -2.0, { pool: 1.0 });
    r.circle(9.25, 0.85, 0.34);
    r.wallDecal('splat', 8.4 + 1.2, 1.4, -1.49, 0, 0.7, { seed: 6, group: 'n' });
    r.wallDecal('hand', -1.1, 1.2, -1.49, 0, 0.6, { seed: 2, group: 'n' });
    r.grime(10, -9, -1.2, 9, 1.2, 83);
    r.lamp(-6.4, 2.6, 0.7, 0xffb468, 9, 7);
    r.lamp(0.3, 2.7, 0.2, 0xffb870, 9, 7);
    const l = r.lamp(6.4, 2.6, 0.5, 0xffb060, 8, 7);
    r.lamp(0, 2.3, 2.0, 0x7090d8, 4, 4);
    if (!power) r.flicker({ pos: [7.2, 2.4, 0.8], radius: 3.5, color: [0.22, 0.13, 0.05], speed: 13, amp: 1, base: 0, lamp: l });
    lightning(r, g, { min: 8, max: 21, strength: 0.7 });
    r.cam([-2.95, 2.95, 0.85], [-8.6, 0.45, -0.3], [[-10, -1.5, -4.6, 1.5]], { fov: 54 });
    r.cam([-6.5, 3.1, -0.85], [-0.7, 0.35, 0.35], [[-4.6, -1.5, 1.6, 1.5]], { fov: 54 });
    r.cam([7.75, 3.05, 0.85], [2.3, 0.45, -0.4], [[1.6, -1.5, 5.8, 1.5]], { fov: 56 });
    r.cam([3.55, 3.05, 0.85], [9.0, 0.45, -0.45], [[5.8, -1.5, 10, 1.5]], { fov: 54 });
    r.entry('atrium', -8.75, 0.1, H);
    r.entry('squad', 3.35, -0.45, 0);
    r.entry('evidence', 8.05, -0.45, 0);
    r.door({ key: 'atrium', x: -10, z: 0.1, ry: H, group: 'w', to: 'atrium', entry: 'gallery' });
    r.door({ key: 'squad', x: 3.35, z: -1.5, ry: 0, label: 'SECOND WATCH', group: 'n', to: 'squad', entry: 'gallery' });
    r.door({ key: 'evidence', x: 8.05, z: -1.5, ry: 0, kind: 'metal', label: 'EVIDENCE', reader: g.state.flags.gotKeycard ? 'on' : 'off', group: 'n', to: 'evidence', entry: 'gallery', lock: { item: 'keycard', msg: 'A magnetic lock with its own battery. The reader waits for a blue departmental card.' } });
    r.interact({ key: 'phone', x: 1.2, z: -0.8, r: 0.7, run: (gm) => gm.msg('You lift the handset. Somewhere very far down the line, a small bell is ringing. You hang up quickly.') });
    r.interact({ key: 'portraits', x: -4.9, z: -1.2, r: 0.55, run: (gm) => gm.msg('Mayors of Port Calder. The newest frame, for Mayor Halloran, already wears a black ribbon.') });
    r.interact({ key: 'body', x: 9.1, z: 0.75, r: 0.9, y: 0.2, run: (gm) => gm.msg('An officer, his sidearm gone and his holster torn. He was dragged here.') });
    r.item({ key: 'ammo', id: 'ammo9', qty: 14, x: -5.9, y: 0.47, z: -1.1, ry: 0.5 });
    r.item({ key: 'tape', id: 'tape', qty: 1, x: 1.55, y: 0.8, z: -1.15, ry: -0.3 });
    r.item({ key: 'coag', id: 'coagulant', x: -2.4, y: 0.47, z: -1.1, when: () => !!g.state.flags.power });
    r.enemy({ key: 'g1', type: 'hollow', kind: 'officer', seed: 11, x: -3.6, z: 0.4, yaw: -H, mode: 'patrol', path: [[-7.2, 0.35], [-1.4, 0.35]] });
    r.enemy({ key: 'g2', type: 'hollow', kind: 'civilian', seed: 12, x: 7.0, z: -0.2, yaw: -H, mode: 'idle' });
    r.enemy({ key: 'window', type: 'hollow', kind: 'worker', seed: 13, x: 0, z: 1.86, yaw: PI, mode: 'bang', fixed: true, hidden: true, when: () => !!g.state.flags.windowBroke });
    r.enemy({ key: 'g3', type: 'keener', seed: 5, x: 5.4, z: 0.1, yaw: -H, mode: 'dormant', when: () => !!g.state.flags.power });
    r.trigger({ key: 'window', rect: [-0.55, -1.5, 0.9, 1.5], run: (gm) => gm.script('windowArms') });
  },
};

// ================================================================== squad room
export const squad = {
  id: 'squad', name: 'Second Watch', ambience: 'office',
  map: { floor: '2F', rect: [46, 30, 26, 24], label: 'Second Watch' },
  build(r, g) {
    const power = !!g.state.flags.power;
    r.hemi(0x6c7c94, 0x1e1812, power ? 1.3 : 0.95);
    r.sun(0x90a4d4, 0.6, [-5, 9, 5], [0, 0, 0], 8);
    r.area(-4.75, -3.75, 4.75, 3.75);
    r.shell(-5, -4, 5, 4, 3.6, { wall: 'plasterBlue', wains: 'panel', floor: 'planks', surface: 'wood' });
    deskSet(r, -2.55, -0.75, 0, { lamp: true, phone: true, chair: null, papersSeed: 2 });
    deskSet(r, -0.55, -0.75, 0, { typewriter: true, papersSeed: 4, w: 1.5 });
    deskSet(r, -2.55, 1.45, PI, { lamp: false, papersSeed: 6 });
    deskSet(r, 2.15, 1.35, PI, { lamp: true, papersSeed: 9, phone: true });
    for (const [x, z, a] of [[-2.9, -1.7, 0.3], [-0.5, -1.75, -0.4], [-2.4, 2.3, PI + 0.2]]) { r.put(P.chair('office'), x, 0, z, a); r.circle(x, z, 0.25); }
    // the barricade
    const flip = P.desk({ w: 1.55 }); flip.rotation.set(-H, 0, 0); r.put(flip, 0.75, 0.42, -2.35, 0); flip.rotation.set(-H * 0.98, 0.12, 0, 'YXZ'); r.solid(0.75, -2.65, 1.7, 0.75);
    r.put(P.cabinet(2), -1.0, 0, -3.65, 0, { solid: [0.58, 0.66] });
    r.put(P.cabinet(4), -1.6, 0, -3.65, 0, { solid: [0.58, 0.66] });
    r.put(P.bookshelf(1.3, 2.2, 21, { boxes: true }), -3.7, 0, -3.76, 0, { solid: [1.38, 0.46], sight: true });
    r.put(P.lockers(4, { open: 2 }), 4.74, 0, 1.4, -H, { solid: [1.9, 0.5], sight: true });
    r.put(P.vending(), 4.55, 0, -0.55, -H, { solid: [0.98, 0.8], sight: true });
    r.put(P.noticeBoard(1.5, 1.0, 23, { papers: 11 }), -4.96, 1.8, -0.8, H, { group: 'w' });
    r.put(P.mapBoard(), -4.96, 1.8, 1.4, H, { group: 'w' });
    r.put(P.banner(0.8, 2.1, 0x1c2a4a), 0.5, 2.25, -3.95);
    r.put(P.sign(['SECOND WATCH', 'COURTESY · COURAGE · CALM'], 1.6, 0.42), -1.9, 2.85, -3.97, 0, { group: 'n' });
    r.put(P.windowUnit(1.25, 1.7, 71), -4.97, 1.25, -2.75, H, { group: 'w' });
    r.put(P.windowUnit(1.25, 1.7, 72, { boards: true }), 1.2, 1.25, 3.97, PI, { group: 's' });
    r.put(P.windowUnit(1.25, 1.7, 73), 3.2, 1.25, 3.97, PI, { group: 's' });
    r.put(P.radiator(1.1), -0.3, 0, 3.86, PI, { group: 's' });
    r.put(P.sofa(1.5, 'leatherBlack'), -4.5, 0, 2.7, H, { solid: [1.55, 0.8] });
    r.put(P.trashBin(), 3.25, 0, 1.5, 0, { circle: 0.2 });
    r.put(P.hangingLamp(0.6), -1.6, 3.6, 0.35);
    r.put(P.hangingLamp(0.6), 2.4, 3.6, -1.2);
    r.put(P.papers(41, 1.8, 34), -0.2, 0, 0.6);
    r.put(P.papers(42, 1.0, 14), 2.8, 0, -2.2);
    r.decal('pool', 3.75, -2.45, 1.1, { seed: 2 });
    r.decal('drag', 2.4, -0.2, 2.8, { rot: -0.65, seed: 6, opacity: 0.75 });
    r.wallDecal('hand', 2.6 + 1.45, 1.05, -3.99, 0, 0.55, { seed: 5, group: 'n' });
    r.wallDecal('splat', -4.99, 1.5, 0.2, H, 0.8, { seed: 7, group: 'w' });
    r.grime(9, -4.5, -3.5, 4.5, 3.5, 91);
    r.lamp(-1.6, 2.75, 0.35, 0xffc684, 11, 8);
    const l = r.lamp(2.4, 2.75, -1.2, 0xffc684, 10, 7);
    r.lamp(-3.1, 1.35, -0.9, 0xffb050, 3, 4);
    r.lamp(4.0, 1.6, -0.55, 0xff6048, 2.5, 3.5);
    if (!power) r.flicker({ pos: [2.4, 2.5, -1.2], radius: 4, color: [0.2, 0.13, 0.06], speed: 14, amp: 1, base: 0, lamp: l });
    lightning(r, g, { min: 12, max: 27, strength: 0.6 });
    r.cam([4.7, 3.45, 3.8], [-1.7, 0.35, -0.55], [[-5, -4, -0.2, 4]], { fov: 58 });
    r.cam([-4.75, 3.45, 3.75], [1.9, 0.35, -1.05], [[-0.2, -4, 5, 4]], { fov: 58 });
    r.entry('gallery', -0.85, 2.9, PI);
    r.entry('chief', 2.65, -2.9, 0);
    r.door({ key: 'gallery', x: -0.85, z: 4, ry: PI, group: 's', to: 'gallery', entry: 'squad' });
    r.door({ key: 'chief', x: 2.65, z: -4, ry: 0, label: 'CHIEF OF POLICE', reader: power ? 'on' : 'off', group: 'n', to: 'chief', entry: 'squad', lock: { flag: 'power', msgFlag: 'The Chief\'s door has an electric strike. Its little red lamp is dark. No power, no entry.' } });
    r.interact({ key: 'vending', x: 4.0, z: -0.55, r: 0.75, run: (gm) => gm.msg('FIZZ-O. The coin return is full of teeth. No. Washers. They are washers.') });
    r.interact({ key: 'board', x: -4.55, z: -0.8, r: 0.8, run: (gm) => gm.msg('Duty rota, bake sale, and a memo: "Noise complaints re: BELL are to be logged, not investigated."') });
    r.interact({ key: 'dunne', x: 3.7, z: -2.5, r: 1.25, when: () => g.story.dunneHere(), run: (gm) => gm.script('dunneTalk') });
    r.file({ key: 'notebook', doc: 'notebook', x: 2.2, y: 0.8, z: 1.35, ry: 0.4, r: 1.1, when: () => !!g.state.flags.gotKeycard });
    r.item({ key: 'ammo', id: 'ammo9', qty: 14, x: -0.2, y: 0.8, z: -0.65, ry: -0.5, r: 1.05 });
    r.item({ key: 'casings', id: 'casings', x: -2.9, y: 0.8, z: 1.4, ry: 0.5, r: 1.05 });
    r.item({ key: 'saline', id: 'saline', x: 4.35, y: 0.02, z: -1.5 });
    r.item({ key: 'powder', id: 'powderB', x: -4.4, y: 0.02, z: -1.9, when: () => !!g.state.flags.power });
    r.enemy({ key: 'dunne', type: 'dunne', x: 3.85, z: -2.65, yaw: -0.85, when: () => g.story.dunneHere() });
    r.enemy({ key: 'dunneZ', type: 'hollow', kind: 'dunne', seed: 1, x: 3.4, z: -2.4, yaw: -0.85, mode: 'dormant', wake: 'dunneTurned', when: () => !!g.state.flags.dunneTurned });
    r.enemy({ key: 's1', type: 'hollow', kind: 'officer', seed: 15, x: -3.9, z: -2.5, yaw: 1.2, mode: 'dormant', wake: 'gotKeycard' });
    r.enemy({ key: 's2', type: 'hollow', kind: 'civilian', seed: 16, x: 0.3, z: 2.65, yaw: -1.9, mode: 'dormant', wake: 'gotKeycard' });
    r.trigger({ key: 'meet', rect: [-5, -4, 5, 2.6], run: (gm) => gm.script('dunneMeet'), when: () => !g.state.flags.metDunne });
  },
};

// ================================================================ chief office
export const chief = {
  id: 'chief', name: "Chief's Office", ambience: 'office',
  map: { floor: '2F', rect: [50, 12, 18, 18], label: 'Chief' },
  build(r, g) {
    const solved = !!g.state.flags.balanceSolved;
    r.hemi(0x7c7488, 0x24160e, 1.2);
    r.sun(0xa8b4e0, 0.5, [3, 8, 4], [0, 0, 0], 5);
    r.area(-3.35, -2.95, 3.35, 2.95);
    r.shell(-3.6, -3.2, 3.6, 3.2, 3.6, { wall: 'wallpaper', wains: 'panel', floor: 'carpetGreen', surface: 'carpet', wh: 1.3 });
    deskSet(r, 0.35, -1.5, 0, { lamp: true, phone: true, w: 1.95, papersSeed: 14 });
    r.put(P.highChair(), 0.4, 0, -2.5, 0, { solid: [0.9, 0.7] });
    r.put(P.portrait(44, 1.05, 1.35), 0.4, 2.7, -3.17, 0, { group: 'n' });
    r.put(P.bookshelf(1.35, 2.55, 31), -2.35, 0, -2.97, 0, { solid: [1.43, 0.46], sight: true });
    r.put(P.bookshelf(1.05, 2.55, 32), 2.62, 0, -2.97, 0, { solid: [1.13, 0.46], sight: true });
    const bal = P.balance(); r.put(bal, -3.0, 0, 0.1, H, { dynamic: true, solid: [1.02, 0.66] });
    r.dyn.balance = bal;
    bal.userData.set = (diff) => { const a = Math.max(-0.2, Math.min(0.2, diff * 0.025)); bal.userData.beam.rotation.z = a; for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; bal.userData.pans[i].position.y = 1.42 + Math.sin(a) * s * 0.45; } };
    bal.userData.set(solved ? 0 : -14);
    // drawer under the balance opens when level
    const dk = new P.Kit(); dk.add('darkwood', P.box(0, 0, 0, 0.55, 0.16, 0.3)); dk.add('brass', P.ball(0, 0, 0.17, 0.028)); const drawer = dk.build();
    drawer.position.set(solved ? -2.5 : -2.74, 0.55, 0.1); drawer.rotation.y = H; r.dynamicRoot.add(drawer); r.dyn.drawer = drawer;
    r.put(P.sofa(1.65), 3.1, 0, 0.25, -H, { solid: [1.72, 0.82] });
    r.put(P.desk({ w: 0.8, d: 0.5, blotter: false }), 3.15, 0, -1.4, -H, { solid: [0.85, 0.55] });
    r.put(P.plant(14, { dead: false }), -3.0, 0, 2.55, 0, { circle: 0.28 });
    r.put(P.banner(0.7, 2.2), -1.0, 2.2, -3.15);
    r.put(P.banner(0.7, 2.2, 0x1c2a4a), 1.75, 2.2, -3.15);
    r.put(P.windowUnit(1.4, 2.0, 81, { curtain: 'wallpaperRed' }), -3.57, 1.25, -1.6, H, { group: 'w' });
    r.put(P.windowUnit(1.4, 2.0, 82, { curtain: 'wallpaperRed' }), 3.57, 1.25, 1.9, -H, { group: 'e' });
    r.put(P.wallClock(4, 17, 0.25), -1.7, 2.45, 3.17, PI, { group: 's' });
    r.put(P.noticeBoard(0.9, 0.65, 29, { papers: 5 }), 1.7, 1.85, 3.17, PI, { group: 's' });
    r.put(P.chandelier(true), 0, 3.05, 0.1);
    r.put(P.chair('leather'), -0.6, 0, -0.3, PI + 0.4); r.circle(-0.6, -0.3, 0.27);
    r.put(P.papers(51, 0.7, 9), 1.0, 0, 0.3);
    r.grime(4, -3, -2.5, 3, 2.5, 103);
    r.lamp(0, 2.65, 0.1, 0xffc890, 14, 8);
    r.lamp(-0.3, 1.4, -1.65, 0xffb458, 4, 4);
    r.lamp(-2.9, 2.2, -1.5, 0x7090e0, 3, 4);
    lightning(r, g, { min: 10, max: 22, strength: 0.7 });
    r.cam([3.35, 3.35, 3.0], [-1.15, 0.45, -1.05], [[-3.6, -3.2, 0.85, 3.2]], { fov: 60 });
    r.cam([-3.35, 3.35, 3.0], [1.35, 0.45, -0.95], [[0.85, -3.2, 3.6, 3.2]], { fov: 60 });
    r.entry('squad', 0.1, 2.05, PI);
    r.door({ key: 'squad', x: 0.1, z: 3.2, ry: PI, group: 's', to: 'squad', entry: 'chief' });
    r.interact({ key: 'balance', x: -2.55, z: 0.1, r: 0.85, run: (gm) => gm.script('balance') });
    r.interact({ key: 'portrait', x: 1.6, z: -2.4, r: 0.65, run: (gm) => gm.msg('Chief Armand Roe, painted holding a handbell. Someone has since painted over his ears.') });
    r.file({ key: 'meridian', doc: 'meridian', x: 0.85, y: 0.8, z: -1.35, ry: -0.35, r: 1.05 });
    r.file({ key: 'roe', doc: 'roe', x: 3.1, y: 0.8, z: -1.35, ry: 0.5, r: 0.9 });
    r.item({ key: 'spray', id: 'spray', x: 3.2, y: 0.8, z: -1.6, r: 0.9 });
    r.item({ key: 'ammo44', id: 'ammo44', qty: 6, x: 3.05, y: 0.47, z: 0.55, ry: 0.8 });
    r.item({ key: 'tape', id: 'tape', qty: 2, x: -0.3, y: 0.8, z: -1.4, ry: 0.3, r: 1.05 });
  },
};

// ==================================================================== evidence
export const evidence = {
  id: 'evidence', name: 'Evidence Lock-up', ambience: 'basement',
  map: { floor: '2F', rect: [76, 36, 18, 18], label: 'Evidence' },
  build(r, g) {
    r.hemi(0x74807c, 0x181612, 0.95);
    r.sun(0xb0c0c8, 0.35, [3, 8, 4], [0, 0, 0], 6);
    r.area(-3.75, -2.75, 3.75, 2.75);
    r.shell(-4, -3, 4, 3, 3.4, { wall: 'concrete', floor: 'concrete', surface: 'stone', trim: 'darkmetal' });
    for (const [x, s] of [[-3.2, 41], [-1.6, 42], [0.0, 43]]) r.put(P.bookshelf(1.5, 2.45, s, { boxes: true, mat: 'greenmetal', d: 0.5 }), x, 0, -2.72, 0, { solid: [1.58, 0.56], sight: true });
    r.put(P.bookshelf(1.7, 1.45, 46, { boxes: true, mat: 'greenmetal', d: 0.55 }), -0.65, 0, -0.35, 0, { solid: [1.78, 0.6] });
    r.put(P.gunCage(false), 2.85, 0, -2.65, 0, { dynamic: true, solid: [1.38, 0.66], sight: true, id: 'cage' });
    r.dyn.cage = r.dynamicRoot.children[r.dynamicRoot.children.length - 1];
    if (g.state.flags.cageOpen) { r.dynamicRoot.remove(r.dyn.cage); const c = P.gunCage(true); r.put(c, 2.85, 0, -2.65, 0); }
    deskSet(r, 2.85, 1.25, -H, { lamp: true, papersSeed: 18, w: 1.45 });
    r.put(P.chair('office'), 1.95, 0, 1.75, H + 0.5); r.circle(1.95, 1.75, 0.25);
    // key board
    const k = new P.Kit();
    k.add('darkwood', P.box(3.965, 1.45, -0.5, 0.05, 0.6, 0.85));
    for (let i = 0; i < 10; i++) k.add('brass', P.rod([3.94, 1.6 - Math.floor(i / 5) * 0.26, -0.82 + (i % 5) * 0.16], [3.89, 1.61 - Math.floor(i / 5) * 0.26, -0.82 + (i % 5) * 0.16], 0.008));
    r.staticRoot.add(k.build());
    r.put(P.crate(0.72, 31), -3.45, 0, 0.75, 0.15, { solid: [0.78, 0.78] });
    r.put(P.crate(0.52, 32), -3.5, 0.72, 0.72, -0.3);
    r.put(P.crate(0.6, 33), -3.5, 0, -0.15, -0.2, { solid: [0.66, 0.66] });
    r.put(P.barrel({ mat: 'greenmetal' }), 1.35, 0, -2.55, 0, { circle: 0.33 });
    r.put(P.sign(['CHAIN OF CUSTODY', 'SIGN EVERYTHING OUT'], 1.25, 0.4, { bg: 0xc8c0a0, fg: 0x18140c, border: 0x7a1c10 }), -3.97, 2.0, 1.6, H, { group: 'w' });
    r.put(P.vending(), -3.55, 0, 2.2, H, { solid: [0.98, 0.8] });
    r.put(P.hangingLamp(0.55), -1.6, 3.4, 0.7);
    r.put(P.hangingLamp(0.55), 2.0, 3.4, -0.7);
    r.put(P.papers(61, 1.3, 18), 0.4, 0, 1.2);
    r.decal('splat', 1.4, -1.5, 1.1, { seed: 6 });
    r.grime(8, -3.5, -2.5, 3.5, 2.5, 113);
    r.lamp(-1.6, 2.6, 0.7, 0xd8e0d0, 10, 7);
    const l = r.lamp(2.0, 2.6, -0.7, 0xd8e0d0, 8, 6);
    r.lamp(3.0, 1.35, 1.75, 0xffb458, 3.5, 4);
    r.lamp(-3.3, 1.5, 2.1, 0xff7050, 2, 3);
    if (!g.state.flags.power) r.flicker({ pos: [2.0, 2.4, -0.7], radius: 3.5, color: [0.16, 0.18, 0.15], speed: 19, amp: 1.1, base: 0, lamp: l });
    r.cam([3.75, 3.2, 2.8], [-1.25, 0.35, -0.85], [[-4, -3, 0.45, 3]], { fov: 60 });
    r.cam([-3.7, 3.2, 2.8], [1.45, 0.35, -0.85], [[0.45, -3, 4, 3]], { fov: 60 });
    r.entry('gallery', -2.0, 1.85, PI);
    r.door({ key: 'gallery', x: -2.0, z: 3, ry: PI, kind: 'metal', group: 's', to: 'gallery', entry: 'evidence' });
    r.interact({ key: 'cage', x: 2.85, z: -2.1, r: 0.9, when: () => !g.state.flags.cageOpen, run: (gm) => gm.script('cage') });
    r.interact({ key: 'shelves', x: -1.6, z: -2.2, r: 0.8, run: (gm) => gm.msg('Row after row of tagged cartons. One reads: HANDBELLS, 41, SEIZED. They have been packed in cotton wool.') });
    r.file({ key: 'intake', doc: 'intake', x: 2.85, y: 0.8, z: 0.9, ry: -1.2, r: 1.0 });
    r.item({ key: 'antigen', id: 'antigen', x: 2.85, y: 0.8, z: 1.55, r: 1.0 });
    r.item({ key: 'boilerKey', id: 'keyBoiler', x: 3.9, y: 1.43, z: -0.5, ry: -H, r: 0.95, tilt: [0, 0, -H] });
    r.item({ key: 'satchel', id: 'satchel', x: -2.65, y: 0.02, z: 0.45, ry: 0.7, r: 0.9 });
    r.item({ key: 'ammo', id: 'ammo9', qty: 14, x: -0.2, y: 1.47, z: -0.3, ry: 0.4, r: 1.0 });
    r.item({ key: 'shells', id: 'shells', qty: 6, x: 1.35, y: 0.95, z: -2.5, r: 0.95 });
    r.enemy({ key: 'e1', type: 'hollow', kind: 'officer', seed: 17, x: 1.1, z: -1.35, yaw: -0.4, mode: 'idle' });
  },
};
