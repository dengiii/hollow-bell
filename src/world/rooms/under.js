// Below street level: the plant room and the coroner's morgue.
import * as THREE from 'three';
import * as P from '../../art/props.js';
import { steam, deskSet } from './common.js';

const PI = Math.PI, H = Math.PI / 2;

// ================================================================== plant room
export const boiler = {
  id: 'boiler', name: 'Plant Room', ambience: 'basement', music: 'tension',
  map: { floor: 'B1', rect: [52, 40, 34, 26], label: 'Plant Room' },
  build(r, g) {
    const power = !!g.state.flags.power;
    r.hemi(power ? 0x848c98 : 0x6a6470, 0x24180e, power ? 1.15 : 0.9);
    r.sun(0xffc8a0, 0.35, [3, 9, 5], [0, 0, 0], 8);
    r.area(-5.75, -4.2, 5.75, 4.25);
    r.shell(-6, -4.5, 6, 4.5, 4.0, { wall: 'brick', floor: 'concrete', surface: 'stone', trim: 'darkmetal', cornice: false });
    r.floor(-2.0, -2.0, 2.0, -0.6, 'rivets', { y: 0.008, surface: 'metal' });
    r.put(P.boiler(), 0, 0, -3.15); r.solid(0, -3.3, 2.3, 2.4, 0, { sight: true });
    const k = new P.Kit();
    k.add('copper', P.pipe([[1.7, 3.15, -3.6], [2.6, 3.2, -4.25], [5.7, 3.2, -4.3], [5.8, 3.2, -3.6], [5.8, 3.2, 4.4]], 0.12, { sub: 2 }));
    k.add('darkmetal', P.pipe([[-6, 3.55, -4.25], [-1.4, 3.55, -4.3], [-1.35, 3.55, -3.3]], 0.1, { sub: 2 }), P.pipe([[-5.82, 3.3, -4.5], [-5.82, 3.3, 4.5]], 0.075));
    k.add('rustmetal', P.pipe([[2.45, 0.35, -4.38], [5.55, 0.35, -4.38]], 0.09), P.pipe([[2.2, 2.45, -4.4], [5.3, 2.45, -4.4]], 0.07));
    for (const x of [2.7, 3.8, 4.9]) k.add('rustmetal', P.pipe([[x, 0.35, -4.38], [x, 2.45, -4.4]], 0.06)).add('darkmetal', P.ring([x, 0.7, -4.38], 0.085, 0.022), P.ring([x, 2.15, -4.38], 0.085, 0.022));
    for (const z of [-2, 0.8, 3.4]) k.add('darkmetal', P.ring([5.8, 3.2, z], 0.135, 0.028, { axis: 'z' }), P.box(5.9, 3.38, z, 0.2, 0.06, 0.09));
    k.add('darkmetal', P.box(3.8, 1.64, -4.43, 3.2, 0.07, 0.06));
    r.staticRoot.add(k.build());
    // pressure manifold: three gauges and three valves
    const gauges = [], wheels = [];
    [2.7, 3.8, 4.9].forEach((x, i) => {
      const gauge = P.gauge(g.state.puzzles.gauges[i], { label: ['I', 'II', 'III'][i], r: 0.2 });
      r.put(gauge, x, 1.98, -4.2, 0, { dynamic: true });
      const w = P.valveWheel(i === 1 ? 'yellow' : 'red');
      r.put(w, x, 1.18, -4.2, 0, { dynamic: true });
      r.put(P.sign([['A', 'B', 'C'][i]], 0.17, 0.12), x, 0.82, -4.28);
      gauges.push({ gauge, v: g.state.puzzles.gauges[i] }); wheels.push({ w, a: 0 });
    });
    r.dyn.gauges = gauges; r.dyn.wheels = wheels;
    r.update((dt) => {
      gauges.forEach((gg, i) => { const target = g.state.puzzles.gauges[i]; if (Math.abs(target - gg.v) > 0.002) { gg.v += (target - gg.v) * Math.min(1, dt * 4); gg.gauge.userData.set(gg.v); } });
      wheels.forEach((ww) => { ww.w.rotation.z += (ww.a - ww.w.rotation.z) * Math.min(1, dt * 6); });
    });
    const fb = P.fuseBox(!!g.state.flags.fuseIn, power);
    r.put(fb, -3.35, 1.5, -4.38, 0, { dynamic: true }); r.dyn.fusebox = fb;
    r.setFuseBox = () => { r.dynamicRoot.remove(r.dyn.fusebox); r.dyn.fusebox = P.fuseBox(!!g.state.flags.fuseIn, !!g.state.flags.power); r.put(r.dyn.fusebox, -3.35, 1.5, -4.38, 0, { dynamic: true }); };
    deskSet(r, -5.45, -2.3, H, { lamp: true, w: 1.5, papersSeed: 22 });
    r.put(P.lockers(3), -5.74, 0, -0.35, H, { solid: [1.42, 0.48], sight: true });
    r.put(P.barrel(), -5.35, 0, 3.8, 0, { circle: 0.34 });
    r.put(P.barrel(), -4.65, 0, 3.95, 0, { circle: 0.34 });
    r.put(P.barrel({ mat: 'bluemetal' }), -1.6, 0, 0.9, 0, { circle: 0.34, sight: true });
    r.put(P.crate(0.8, 41), 4.9, 0, 3.7, 0.2, { solid: [0.86, 0.86] });
    r.put(P.crate(0.55, 42), 5.0, 0.8, 3.7, -0.2);
    r.put(P.crate(0.6, 43), 4.05, 0, 3.9, -0.4, { solid: [0.66, 0.66] });
    r.put(P.crate(0.72, 44), 2.2, 0, 3.8, 0.1, { solid: [0.78, 0.78] });
    r.put(P.barrel(), 5.4, 0, 0.8, 0, { circle: 0.34 });
    r.put(P.gauge(2.2, { r: 0.15 }), -1.9, 2.1, -4.44);
    r.put(P.sign(['DANGER', 'LIVE STEAM'], 0.75, 0.36, { bg: 0xb89a18, fg: 0x141008, border: 0x141008 }), 1.75, 2.9, -4.47);
    r.put(P.sign(['RESTORE MAIN BUS', 'ONLY AT PRESSURE'], 1.2, 0.36, { bg: 0xc8c0a0, fg: 0x18140c, border: 0x7a1c10 }), -3.35, 2.65, -4.47);
    r.put(P.rubble(9, 0.55, 10), -0.9, 0, 4.1); r.solid(-0.9, 4.15, 0.9, 0.6);
    r.put(P.hangingLamp(0.75), -3.0, 4.0, 0.3);
    r.put(P.hangingLamp(0.75), 3.0, 4.0, 0.6);
    r.corpse('worker', 44, 3.55, 1.7, 0.7, { pool: 1.5 }); r.circle(3.55, 1.7, 0.34);
    r.decal('drag', 4.4, 0.2, 2.6, { rot: 2.7, seed: 7 });
    r.decal('scorch', 1.7, -1.8, 1.4, { seed: 2 });
    r.grime(14, -5.5, -3, 5.5, 4, 127);
    const glow = r.lamp(0, 0.85, -1.75, 0xff6a1c, 8, 6);
    r.lamp(-3.0, 3.0, 0.3, power ? 0xffe0b0 : 0xffb070, power ? 15 : 8, 9);
    r.lamp(3.0, 3.0, 0.6, power ? 0xffe0b0 : 0xffb070, power ? 14 : 7, 9);
    r.lamp(3.8, 2.7, -3.3, 0xc0d8e8, power ? 7 : 3.5, 4.5);
    r.flicker({ pos: [0, 0.7, -1.9], radius: 3.6, color: [0.5, 0.17, 0.03], speed: 9, amp: 0.9, base: 0.22, lamp: glow });
    steam(r, g, -1.28, 1.95, -2.8, [-1, 0, 0.3], { every: 3 });
    steam(r, g, 5.75, 3.1, 1.6, [-1, -0.4, 0], { every: 4.5, when: () => !g.state.flags.power });
    r.cam([2.05, 3.85, 4.35], [-3.5, 0.5, -1.0], [[-6, -4.5, -0.2, 4.5]], { fov: 58 });
    r.cam([-2.22, 3.2, 3.95], [3.8, 0.3, -0.5], [[-0.2, -4.5, 6, 4.5]], { fov: 62 });
    r.entry('atrium', -4.75, 1.85, H);
    r.entry('morgue', 4.75, -1.85, -H);
    r.door({ key: 'atrium', x: -6, z: 1.85, ry: H, kind: 'metal', group: 'w', to: 'atrium', entry: 'boiler' });
    r.door({ key: 'morgue', x: 6, z: -1.85, ry: -H, kind: 'metal', label: 'CORONER', group: 'e', to: 'morgue', entry: 'boiler' });
    r.interact({ key: 'fuse', x: -3.35, z: -3.85, r: 0.9, run: (gm) => gm.script('fusebox') });
    r.interact({ key: 'valves', x: 3.8, z: -3.7, r: 1.35, run: (gm) => gm.script('valves') });
    r.interact({ key: 'boiler', x: 0, z: -1.8, r: 0.75, run: (gm) => gm.msg('The old coal boiler, converted to oil and never quite trusted. Something knocks inside it, in a slow count of three.') });
    r.interact({ key: 'body', x: 3.55, z: 1.7, r: 0.95, y: 0.2, run: (gm) => gm.msg('A maintenance man. He packed his own ears with rag before the end.') });
    r.file({ key: 'card', doc: 'boilercard', x: -5.35, y: 0.8, z: -1.95, ry: 1.9, r: 1.0 });
    r.item({ key: 'shells', id: 'shells', qty: 6, x: -5.4, y: 0.8, z: -2.7, ry: 0.4, r: 1.05 });
    r.item({ key: 'powder', id: 'powderB', x: 4.05, y: 0.62, z: 3.85, r: 1.0 });
    r.item({ key: 'casings', id: 'casings', x: 2.2, y: 0.74, z: 3.7, ry: 0.6, r: 1.0 });
    r.item({ key: 'ammo', id: 'ammo9', qty: 14, x: -4.0, y: 0.02, z: 3.9 });
    r.enemy({ key: 'b1', type: 'hollow', kind: 'worker', seed: 31, x: 1.8, z: 2.3, yaw: -2.4, mode: 'idle' });
    r.enemy({ key: 'b2', type: 'hollow', kind: 'worker', seed: 32, x: -2.8, z: -1.4, yaw: 1.4, mode: 'patrol', path: [[-3.6, -2.2], [0.6, 0.4], [3.6, -1.6], [0.6, 0.4]] });
    r.enemy({ key: 'b3', type: 'hollow', kind: 'orderly', seed: 33, x: 4.6, z: -0.6, yaw: -1.6, mode: 'idle', when: () => !!g.state.flags.power });
  },
};

// ====================================================================== morgue
export const morgue = {
  id: 'morgue', name: 'Coroner', ambience: 'morgue',
  map: { floor: 'B1', rect: [18, 40, 28, 26], label: 'Coroner' },
  build(r, g) {
    const power = !!g.state.flags.power;
    r.hemi(0x86a0a8, 0x182020, power ? 1.15 : 0.85);
    r.sun(0xb8d4e0, 0.45, [2, 8, 4], [0, 0, 0], 6);
    r.area(-4.25, -3.75, 4.25, 3.75);
    r.shell(-4.5, -4, 4.5, 4, 3.4, { wall: 'tiles', floor: 'tilesDark', surface: 'tile', trim: 'darkmetal' });
    // refrigerated drawers
    const k = new P.Kit();
    k.add('metal', P.box(-1.78, 1.02, -3.72, 0.22, 2.1, 0.56), P.box(1.78, 1.02, -3.72, 0.22, 2.1, 0.56), P.box(0, 2.0, -3.72, 3.78, 0.22, 0.58), P.box(0, 0.11, -3.72, 3.78, 0.22, 0.56), P.box(0, 1.05, -3.96, 3.6, 2.0, 0.06));
    for (const x of [-0.78, 0, 0.78]) k.add('metal', P.box(x, 1.06, -3.72, 0.035, 1.75, 0.54, { b: 0.006 }));
    for (const y of [0.78, 1.34]) k.add('metal', P.box(0, y, -3.72, 3.4, 0.035, 0.54, { b: 0.006 }));
    r.staticRoot.add(k.build());
    r.solid(0, -3.72, 3.8, 0.6, 0, { sight: true });
    const drawers = [];
    for (let i = 0; i < 12; i++) {
      const d = P.morgueDrawer(i + 1), x = -1.17 + (i % 4) * 0.78, y = 1.62 - Math.floor(i / 4) * 0.56;
      const open = !!g.state.puzzles.drawers[i + 1];
      r.put(d, x, y, -3.42, 0, { dynamic: true });
      d.userData.open = open ? 1 : 0; d.userData.target = open ? 1 : 0;
      if (open) { d.position.z = -3.42 + 0.62; d.userData.tray.visible = true; }
      drawers.push(d);
    }
    r.dyn.drawers = drawers;
    r.update((dt) => drawers.forEach((d) => { const u = d.userData; if (u.open === u.target) return; u.open += Math.sign(u.target - u.open) * Math.min(Math.abs(u.target - u.open), dt * 1.8); d.position.z = -3.42 + u.open * 0.62; u.tray.visible = u.open > 0.02; }));
    r.put(P.autopsyTable(), -0.25, 0, 0.35, 0.12, { solid: [0.9, 2.12] });
    r.put(P.gurney({ sheet: true }), 2.85, 0, 1.45, 0.62, { solid: [0.76, 1.95] });
    r.put(P.gurney({ sheet: true }), -3.5, 0, -2.5, 1.45, { solid: [0.76, 1.95] });
    r.put(P.instrumentTray(), 0.95, 0, 0.95, 0.4, { circle: 0.33 });
    r.put(P.sinkUnit(), 4.18, 0, -1.7, -H, { solid: [1.28, 0.62] });
    r.put(P.cabinet(2, { mat: 'metal' }), 4.14, 0, -2.85, -H, { solid: [0.58, 0.66] });
    deskSet(r, 2.75, 3.45, PI, { lamp: true, phone: true, w: 1.6, papersSeed: 26 });
    r.put(P.chair('office'), 2.55, 0, 2.7, 0.3); r.circle(2.55, 2.7, 0.25);
    r.put(P.bookshelf(1.2, 2.2, 51, { mat: 'metal', sparse: 0.3 }), -3.8, 0, 3.74, PI, { solid: [1.28, 0.46] });
    r.put(P.lockers(2, { open: 0 }), -2.45, 0, 3.74, PI, { solid: [0.96, 0.48] });
    r.put(P.sign(['CORONER — AUTOPSY SUITE', 'HIC LOCUS EST UBI MORS GAUDET'], 1.8, 0.42, { bg: 0xc8c8bc, fg: 0x18201c, border: 0x4a5650 }), 0, 2.55, -3.97);
    r.put(P.noticeBoard(0.9, 0.65, 39, { papers: 6 }), -4.46, 1.75, 1.55, H, { group: 'w' });
    r.put(P.trashBin(), 3.95, 0, -0.65, 0, { circle: 0.2 });
    r.put(P.barrel({ mat: 'bluemetal' }), -4.0, 0, -3.55, 0, { circle: 0.34 });
    r.put(P.hangingLamp(0.65), -0.25, 3.4, 0.35);
    r.put(P.hangingLamp(0.65, power), -2.8, 3.4, -1.0);
    r.decal('pool', -0.3, 0.9, 1.2, { seed: 5 });
    r.decal('drag', -1.9, -1.8, 2.5, { rot: 0.9, seed: 9, opacity: 0.7 });
    r.wallDecal('hand', -2.6, 1.7, -3.99, 0, 0.7, { seed: 8, group: 'n' });
    r.wallDecal('splat', 4.49, 1.9, 1.2, -H, 1.1, { seed: 9, group: 'e' });
    r.grime(10, -4, -3.2, 4, 3.5, 137);
    r.lamp(-0.25, 2.55, 0.35, 0xd8f4ff, 13, 7);
    const f = r.lamp(3.4, 2.5, -1.9, 0xb8ffe0, 7, 6);
    r.lamp(0, 2.55, -2.65, power ? 0xd0e8ff : 0x8098c0, power ? 7 : 3.5, 4.5);
    r.lamp(2.2, 1.35, 3.25, 0xffb458, 3.5, 4);
    r.flicker({ pos: [3.6, 2.4, -1.9], radius: 3.8, color: [0.09, 0.2, 0.15], speed: 21, amp: 1.3, base: 0, lamp: f });
    steam(r, g, -1.7, 0.35, -3.35, [0.2, 0, 1], { every: 5 });
    r.cam([4.25, 3.2, 3.8], [-1.35, 0.35, -1.15], [[-4.5, -4, 0.75, 4]], { fov: 60 });
    r.cam([-4.25, 3.2, 3.8], [1.5, 0.35, -1.15], [[0.75, -4, 4.5, 4]], { fov: 60 });
    r.entry('boiler', -3.3, 0.1, H);
    r.door({ key: 'boiler', x: -4.5, z: 0.1, ry: H, kind: 'metal', group: 'w', to: 'boiler', entry: 'morgue' });
    r.interact({ key: 'drawers', x: 0, z: -3.0, r: 1.55, run: (gm) => gm.script('drawers') });
    r.interact({ key: 'table', x: -0.9, z: 0.3, r: 0.6, run: (gm) => gm.msg('The restraint straps on the autopsy table are buckled shut. Whatever they held slid out without undoing them.') });
    r.interact({ key: 'sink', x: 3.65, z: -1.7, r: 0.7, run: (gm) => gm.msg('The tap drips. Each drop rings the steel basin. You tighten it until your wrist hurts.') });
    r.interact({ key: 'sheet', x: 2.85, z: 1.45, r: 0.9, run: (gm) => gm.msg('You do not lift the sheet.') });
    r.file({ key: 'coroner', doc: 'coroner', x: 3.2, y: 0.8, z: 3.35, ry: 2.7, r: 1.1 });
    r.file({ key: 'ashby', doc: 'ashby', x: 0.95, y: 0.93, z: 1.1, ry: 0.3, r: 1.0 });
    r.item({ key: 'locker', id: 'keyLocker', x: 2.4, y: 0.8, z: 3.35, ry: 0.4, r: 1.1 });
    r.item({ key: 'syringe', id: 'syringe', x: 0.9, y: 0.92, z: 0.82, ry: 1.9, r: 1.0 });
    r.item({ key: 'coag', id: 'coagulant', x: 4.0, y: 0.74, z: -2.85, r: 1.0 });
    r.item({ key: 'ammo', id: 'ammo9', qty: 14, x: -3.9, y: 0.02, z: 2.3 });
    r.enemy({ key: 'k1', type: 'keener', seed: 1, x: -0.4, z: -1.85, yaw: 0.3, mode: 'idle', when: () => !!g.state.flags.keenerSeen });
    r.enemy({ key: 'drawer', type: 'hollow', kind: 'civilian', seed: 41, x: -0.4, z: -2.8, yaw: 0, mode: 'idle', when: () => !!g.state.flags.drawerHollow });
    r.trigger({ key: 'keener', rect: [-2.9, -4, 4.5, 4], run: (gm) => gm.script('keenerIntro'), when: () => !g.state.flags.keenerSeen });
  },
};
