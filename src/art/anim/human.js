// Animation sets for human-rigged characters. Locomotion is procedural: each leg
// follows a foot trajectory (stance, then swing) solved with two-bone IK, so feet
// stay planted instead of skating. Arms use IK whenever hands must hit a target.
import * as THREE from 'three';
import { clamp, lerp, smooth, smoother, TAU } from '../../core/util.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const env = (k, a, b) => smooth(k / a) * smooth((1 - k) / (1 - b)); // ramp up to 1 at a, hold until b
const seg = (k, a, b) => clamp((k - a) / (b - a));
const frac = (v) => v - Math.floor(v);
const KNEE = [0, 0, 1];

export function dims(rig) {
  const f = rig.restOf('footL'), h = rig.restOf('hips'), a = rig.restOf('armL'), ha = rig.restOf('handL');
  return { legX: f.x, ankle: f.y, hip: h.y, shoulderX: a.x, shoulderY: a.y, handX: ha.x, handY: ha.y };
}

export const GAIT = {
  walk: { travel: 0.56, stance: 0.6, lift: 0.085, bob: 0.017, drop: 0.04 },
  back: { travel: 0.42, stance: 0.62, lift: 0.06, bob: 0.012, drop: 0.038 },
  run: { travel: 0.64, stance: 0.36, lift: 0.22, bob: 0.032, drop: 0.082 },
  limp: { travel: 0.44, stance: 0.62, lift: 0.055, bob: 0.02, drop: 0.07 },
  shamble: { travel: 0.38, stance: 0.68, lift: 0.04, bob: 0.015, drop: 0.07 },
};
/** Cycles per second needed so the planted foot matches ground speed. */
export const cadence = (g, speed) => (GAIT[g].stance * Math.abs(speed)) / GAIT[g].travel;

function makeTools(rig) {
  const D = dims(rig);
  const foot = (P, S, x, y, z, pitch = 0, yaw = 0) => P.setIK(`leg${S}`, [x, y, z], KNEE, [pitch, yaw, 0]);
  const plant = (P, o = {}) => {
    foot(P, 'L', D.legX * (o.w ?? 1.08), D.ankle, o.zl ?? 0.035, 0, o.yl ?? 0.1);
    foot(P, 'R', -D.legX * (o.w ?? 1.08), D.ankle, o.zr ?? -0.035, 0, o.yr ?? -0.12);
  };
  const leg = (P, S, ph, g, o = {}) => {
    const s = S === 'L' ? 1 : -1;
    const p = frac(ph + (S === 'L' ? 0 : 0.5));
    const travel = g.travel * (o.travel ?? 1), stance = g.stance;
    let z, y = 0, pitch = 0;
    if (p < stance) {
      const k = p / stance;
      z = lerp(travel / 2, -travel / 2, k);
      pitch = k < 0.18 ? lerp(-0.26, 0, k / 0.18) : k > 0.66 ? lerp(0, 0.52, (k - 0.66) / 0.34) : 0;
      y = Math.max(0, pitch) * 0.11;
    } else {
      const k = (p - stance) / (1 - stance);
      z = lerp(-travel / 2, travel / 2, smooth(k));
      pitch = lerp(0.52, -0.26, smooth(k));
      y = sin(PI * k) * g.lift * (o.lift ?? 1) + (1 - k) * 0.057;
    }
    foot(P, S, s * D.legX * (o.w ?? 1.0), D.ankle + y, z + (o.z ?? 0), pitch, s * (o.toe ?? 0.07));
  };
  const hand = (P, S, t, pole, e, w) => P.setIK(`arm${S}`, t, pole, e, w);
  const armsDown = (P, a = 0.06, bend = -0.18) => { P.r('armL', 0.03, 0, a).r('armR', 0.03, 0, -a).r('foreL', bend, 0, 0).r('foreR', bend, 0, 0); };
  return { D, foot, plant, leg, hand, armsDown };
}

// ============================================================ PLAYER / HUMANS
export function humanClips(rig) {
  const { D, foot, plant, leg, hand, armsDown } = makeTools(rig);
  const SY = D.shoulderY - 0.02;
  const _v = new THREE.Vector3(), _x = new THREE.Vector3(1, 0, 0);
  /** A point relative to the shoulder pivot, rotated by aim pitch (up positive). */
  const aimAt = (x, y, z, pitch) => { _v.set(x, y, z).applyAxisAngle(_x, -pitch); return [_v.x, SY + _v.y, _v.z]; };

  const idle = (P, t) => {
    const b = sin(t * 1.75);
    P.hips.set(sin(t * 0.47) * 0.012, -0.012 + b * 0.0035, 0);
    plant(P);
    P.r('spine', 0.025, 0, 0).r('chest', -0.015 + b * 0.014, 0, sin(t * 0.47) * -0.012);
    P.r('neck', 0.02, 0, 0).r('head', 0.01 - b * 0.008, sin(t * 0.29) * 0.13 + sin(t * 0.11) * 0.08, 0);
    armsDown(P, 0.075 + b * 0.008, -0.17 - b * 0.02);
    P.r('handL', 0, 0, 0.04).r('handR', 0, 0, -0.04);
  };

  const idleHurt = (P, t) => {
    const b = sin(t * 3.1);
    P.hips.set(0.012 + sin(t * 0.9) * 0.012, -0.055 + b * 0.005, -0.01);
    plant(P, { zl: 0.09, zr: -0.07, w: 1.2 });
    P.r('spine', 0.24 + b * 0.022, 0.05, 0.07).r('chest', 0.12 + b * 0.03, 0, 0.04).r('neck', 0.06).r('head', 0.06 + b * 0.03, 0.06, -0.1);
    hand(P, 'R', [0.015, D.hip + 0.12 + b * 0.006, 0.19], [-1, -0.25, -0.35], [-0.45, 0.2, 1.15]);
    P.r('armL', 0.08, 0, 0.13).r('foreL', -0.34, 0, 0);
  };

  const walk = (P, t, p) => {
    const g = GAIT.walk, ph = p.phase, c = cos(TAU * ph);
    P.hips.set(sin(TAU * ph) * 0.016, -g.drop - g.bob * cos(TAU * 2 * ph), 0);
    P.r('hips', 0, -0.075 * c, 0.018 * sin(TAU * ph));
    leg(P, 'L', ph, g); leg(P, 'R', ph, g);
    P.r('spine', 0.065, 0.06 * c, 0).r('chest', 0.01, 0.085 * c, 0).r('neck', -0.01).r('head', -0.035, -0.06 * c, 0);
    P.r('armL', 0.36 * c, 0, 0.085).r('armR', -0.36 * c, 0, -0.085);
    P.r('foreL', -0.26 - 0.22 * Math.max(0, -c)).r('foreR', -0.26 - 0.22 * Math.max(0, c));
  };

  const back = (P, t, p) => {
    const g = GAIT.back, ph = p.phase, c = cos(TAU * ph);
    P.hips.set(sin(TAU * ph) * 0.012, -g.drop - g.bob * cos(TAU * 2 * ph), -0.015);
    leg(P, 'L', ph, g, { w: 1.1 }); leg(P, 'R', ph, g, { w: 1.1 });
    P.r('spine', 0.085).r('chest', 0, 0.045 * c, 0).r('head', -0.06);
    P.r('armL', 0.17 * c - 0.05, 0, 0.14).r('armR', -0.17 * c - 0.05, 0, -0.14).r('foreL', -0.42).r('foreR', -0.42);
  };

  const run = (P, t, p) => {
    const g = GAIT.run, ph = p.phase, c = cos(TAU * ph);
    P.hips.set(sin(TAU * ph) * 0.012, -g.drop + g.bob * cos(TAU * 2 * (ph - 0.43)), 0.02);
    P.r('hips', 0.08, -0.13 * c, 0);
    leg(P, 'L', ph, g, { w: 0.84, z: -0.06 }); leg(P, 'R', ph, g, { w: 0.84, z: -0.06 });
    P.r('spine', 0.17, 0.11 * c, 0).r('chest', 0.06, 0.17 * c, 0).r('neck', -0.08).r('head', -0.16, -0.13 * c, 0);
    P.r('armL', 0.86 * c - 0.08, 0, 0.17).r('armR', -0.86 * c - 0.08, 0, -0.17);
    P.r('foreL', -1.35 - 0.3 * Math.max(0, -c)).r('foreR', -1.35 - 0.3 * Math.max(0, c));
  };

  const walkHurt = (P, t, p) => {
    const g = GAIT.limp, ph = p.phase;
    const bad = frac(ph + 0.5) < g.stance ? sin((PI * frac(ph + 0.5)) / g.stance) : 0;
    P.hips.set(sin(TAU * ph) * 0.03 - bad * 0.025, -g.drop - g.bob * cos(TAU * 2 * ph) - bad * 0.035, 0);
    P.r('hips', 0, -0.05 * cos(TAU * ph), -bad * 0.06);
    leg(P, 'L', ph, g, { w: 1.12 }); leg(P, 'R', ph, g, { w: 1.2, lift: 0.4, toe: 0.22 });
    P.r('spine', 0.27 + bad * 0.09, 0, 0.06 + bad * 0.07).r('chest', 0.11, 0.06 * cos(TAU * ph), 0).r('head', -0.05 + bad * 0.1, 0, -0.09);
    hand(P, 'R', [0.02, D.hip + 0.1 - bad * 0.04, 0.2], [-1, -0.25, -0.35], [-0.45, 0.2, 1.15]);
    P.r('armL', 0.22 * cos(TAU * ph), 0, 0.16).r('foreL', -0.45);
  };

  const runHurt = (P, t, p) => {
    run(P, t, p);
    const ph = p.phase, bad = Math.max(0, sin(TAU * (ph + 0.25)));
    P.hips.y -= bad * 0.035;
    P.r('spine', 0.34 + bad * 0.1, 0, 0.1).r('chest', 0.12).r('head', -0.16, 0, -0.12);
    hand(P, 'R', [0.02, D.hip + 0.1, 0.24], [-1, -0.2, -0.35], [-0.45, 0.2, 1.15]);
  };

  const turn = (P, t, p) => {
    idle(P, t);
    const ph = frac(t * 1.65);
    const l = ph < 0.5 ? sin(ph * TAU) : 0, r = ph >= 0.5 ? sin((ph - 0.5) * TAU) : 0;
    P.hips.y -= 0.012; P.hips.x += (r - l) * 0.014;
    foot(P, 'L', D.legX * 1.12, D.ankle + l * 0.075, 0.03 + (p.turnDir || 0) * -0.03 * l, l * 0.22, 0.1);
    foot(P, 'R', -D.legX * 1.12, D.ankle + r * 0.075, -0.03 + (p.turnDir || 0) * 0.03 * r, r * 0.22, -0.12);
    P.r('chest', 0, (p.turnDir || 0) * -0.1, 0).r('head', 0, (p.turnDir || 0) * -0.2, 0);
  };

  const quickturn = (P, t) => {
    const k = clamp(t / 0.46), a = sin(PI * k);
    P.hips.set(0, -0.02 - a * 0.085, 0);
    foot(P, 'L', D.legX * (1.1 + a * 0.35), D.ankle + sin(PI * seg(k, 0, 0.55)) * 0.12, 0.06 * a, 0.2 * a, 0.1);
    foot(P, 'R', -D.legX * (1.1 + a * 0.35), D.ankle + sin(PI * seg(k, 0.4, 1)) * 0.12, -0.06 * a, 0.2 * a, -0.12);
    P.r('spine', 0.18 * a).r('chest', 0.08, -0.35 * a, 0).r('head', 0, -0.4 * a, 0);
    armsDown(P, 0.12 + 0.4 * a, -0.3 - a * 0.5);
  };

  // ------------------------------------------------------------ aiming & weapons
  const stance = (P, t, p, o = {}) => {
    const pitch = p.pitch || 0, b = sin(t * 2.4);
    P.hips.set(0, -0.058 + b * 0.002, -0.008);
    foot(P, 'L', D.legX * 1.2, D.ankle, 0.19, 0, 0.06);
    foot(P, 'R', -D.legX * 1.32, D.ankle, -0.15, 0, -0.52);
    P.r('hips', 0, -0.16, 0);
    P.r('spine', 0.07 - pitch * 0.17, -0.02, 0).r('chest', 0.025 - pitch * 0.2 + b * 0.006, o.twist ?? -0.04, 0);
    P.r('neck', -pitch * 0.22 + 0.04).r('head', -pitch * 0.24 + 0.075, 0.17, 0.055);
    return pitch;
  };

  const aimPistol = (P, t, p) => {
    const pitch = stance(P, t, p), s = sin(t * 2.4) * 0.0025;
    hand(P, 'R', aimAt(-0.058, -0.005 + s, 0.44, pitch), [-0.75, -0.75, -0.15], [-PI / 2 - pitch + 0.01, 0.07, 0]);
    hand(P, 'L', aimAt(0.006, -0.047 + s, 0.422, pitch), [0.75, -0.75, -0.1], [-PI / 2 - pitch + 0.06, -0.55, -0.28]);
  };

  const aimLong = (P, t, p) => {
    const pitch = stance(P, t, p, { twist: -0.2 }), s = sin(t * 2.4) * 0.003;
    hand(P, 'R', aimAt(-0.115, -0.15 + s, 0.17, pitch), [-0.85, -0.5, -0.35], [-PI / 2 - pitch + 0.03, 0.05, 0]);
    hand(P, 'L', aimAt(-0.04, -0.176 + s, 0.47, pitch), [0.8, -0.8, 0], [-PI / 2 - pitch + 0.02, -1.05, -0.5]);
  };

  const aimKnife = (P, t, p) => {
    const pitch = stance(P, t, p);
    hand(P, 'R', aimAt(-0.17, -0.16, 0.34 + sin(t * 2.4) * 0.008, pitch * 0.9), [-0.8, -0.6, -0.4], [-PI / 2 - pitch * 0.9 + 0.35, 0.25, 0.15]);
    hand(P, 'L', aimAt(0.13, -0.11, 0.25, pitch * 0.5), [0.8, -0.7, -0.2], [-PI / 2 - 0.5, -0.3, -0.2]);
  };

  const slash = (P, t, p) => {
    const k = clamp(t / 0.52), pitch = stance(P, t, p);
    const wind = smooth(k / 0.28), cut = smoother(seg(k, 0.28, 0.55)), rec = smooth(seg(k, 0.62, 1));
    const x = lerp(lerp(lerp(-0.17, -0.42, wind), 0.2, cut), -0.17, rec);
    const y = lerp(lerp(lerp(-0.16, 0.09, wind), -0.26, cut), -0.16, rec);
    const z = lerp(lerp(lerp(0.34, 0.17, wind), 0.43, cut), 0.34, rec);
    hand(P, 'R', aimAt(x, y, z, pitch), [-0.8, -0.35, -0.5], [-PI / 2 - pitch + 0.3 - wind * 0.5 * (1 - cut), lerp(-0.5 * wind, 0.9, cut) * (1 - rec), 0.1]);
    hand(P, 'L', aimAt(0.17, -0.2, 0.16, pitch * 0.4), [0.9, -0.5, -0.3], [-1.9, -0.2, 0]);
    P.r('chest', 0.025 - pitch * 0.2, lerp(lerp(-0.04, -0.4, wind), 0.35, cut) * (1 - rec), 0);
  };

  const reload = (P, t, p) => {
    const k = clamp(t / (p.reloadTime || 1.15));
    stance(P, t, { pitch: 0 });
    const toBelt = smooth(seg(k, 0.05, 0.3)), toGun = smooth(seg(k, 0.36, 0.62)), rack = sin(PI * seg(k, 0.74, 0.94));
    hand(P, 'R', [-0.1, SY - 0.1, 0.29], [-0.9, -0.6, -0.2], [-PI / 2 - 0.5, 0.35, -0.35 * (1 - seg(k, 0.65, 0.85))]);
    const bx = lerp(lerp(0.0, 0.17, toBelt), -0.06, toGun), by = lerp(lerp(SY - 0.15, D.hip + 0.07, toBelt), SY - 0.17, toGun), bz = lerp(lerp(0.28, 0.12, toBelt), 0.28, toGun);
    hand(P, 'L', [bx + rack * 0.0, by + seg(k, 0.65, 0.78) * 0.11, bz - rack * 0.09], [0.9, -0.5, -0.3], [-PI / 2 - 0.1, -0.7, -0.5]);
    P.r('head', 0.3, 0.05, 0).r('neck', 0.1);
  };

  const reloadShell = (P, t) => {
    const k = frac(t / 0.62);
    stance(P, t, { pitch: 0 });
    hand(P, 'R', [-0.13, SY - 0.2, 0.2], [-0.9, -0.5, -0.35], [-PI / 2 - 0.25, 0.15, -0.5]);
    const go = k < 0.5 ? smooth(k / 0.4) : 1 - smooth((k - 0.62) / 0.38);
    hand(P, 'L', [lerp(0.17, -0.07, go), lerp(D.hip + 0.07, SY - 0.24, go), lerp(0.1, 0.29, go) - sin(PI * seg(k, 0.45, 0.65)) * 0.03], [0.9, -0.5, -0.3], [-PI / 2 + 0.1, -0.9, -0.3]);
    P.r('head', 0.33, 0.02, 0).r('neck', 0.12);
  };

  // ------------------------------------------------------------------ actions
  const pickup = (P, t) => {
    const k = clamp(t / 1.05), e = env(k, 0.36, 0.62);
    P.hips.set(0, -0.012 - e * 0.46, -e * 0.07);
    foot(P, 'L', D.legX * 1.15, D.ankle, 0.035 + e * 0.16, 0, 0.1);
    foot(P, 'R', -D.legX * 1.15, D.ankle + e * 0.075, -0.035 - e * 0.22, e * 0.75, -0.1);
    P.r('spine', 0.03 + e * 0.6).r('chest', e * 0.28).r('neck', -e * 0.1).r('head', -e * 0.12);
    const rx = lerp(-D.handX, -0.07, e), ry = lerp(D.handY, 0.19, e), rz = lerp(0.02, 0.52, e);
    hand(P, 'R', [rx, ry, rz], [-1, 0.1, -0.5], [-0.5 * e, 0, 0], smooth(e * 3));
    P.r('armR', 0.03, 0, -0.07);
    P.r('armL', -e * 0.55, 0, 0.1 + e * 0.12).r('foreL', -0.2 - e * 0.7);
  };

  const reach = (P, t) => {
    const k = clamp(t / 0.85), e = sin(PI * k);
    idle(P, 0);
    P.hips.z += e * 0.04;
    P.r('spine', 0.03 + e * 0.12).r('chest', 0, e * 0.14, 0).r('head', e * 0.08);
    hand(P, 'R', [lerp(-D.handX, -0.1, e), lerp(D.handY, 1.14, e), lerp(0.02, 0.47, e)], [-0.9, -0.6, -0.4], [-1.3 * e, 0, 0], smooth(e * 2.5));
  };

  const hurt = (P, t) => {
    const k = clamp(t / 0.55), a = Math.pow(sin(PI * k), 0.7);
    P.hips.set(a * 0.02, -0.02 - a * 0.06, -a * 0.085);
    foot(P, 'L', D.legX * 1.1, D.ankle, 0.05, 0, 0.1);
    foot(P, 'R', -D.legX * 1.2, D.ankle + sin(PI * seg(k, 0, 0.5)) * 0.08, -0.035 - a * 0.15, 0, -0.2);
    P.r('spine', -0.14 * a).r('chest', -0.32 * a, 0.2 * a, 0).r('neck', -0.14 * a).r('head', -0.34 * a, -0.22 * a, 0.2 * a);
    P.r('armL', -0.35 * a, 0, 0.08 + 0.72 * a).r('armR', -0.65 * a, 0, -0.08 - 0.46 * a).r('foreL', -0.2 - a * 0.85).r('foreR', -0.2 - a * 1.3);
  };

  const grabbed = (P, t) => {
    const j = sin(t * 19) * 0.5 + sin(t * 31) * 0.5;
    P.hips.set(j * 0.016, -0.065, -0.035);
    plant(P, { zl: 0.14, zr: -0.2, w: 1.28, yr: -0.4 });
    P.r('spine', -0.13 + j * 0.04, j * 0.06, 0).r('chest', -0.1, sin(t * 11) * 0.12, 0).r('neck', -0.14).r('head', -0.22, sin(t * 9) * 0.3, j * 0.09);
    hand(P, 'L', [0.12 + j * 0.02, 1.31 + sin(t * 13) * 0.045, 0.34], [1, -0.7, -0.2], [-1.25, -0.2, -0.3]);
    hand(P, 'R', [-0.12 + j * 0.02, 1.29 - sin(t * 13) * 0.045, 0.32], [-1, -0.7, -0.2], [-1.25, 0.2, 0.3]);
  };

  const shove = (P, t) => {
    const k = clamp(t / 0.6), e = k < 0.3 ? smoother(k / 0.3) : 1 - smooth((k - 0.45) / 0.55);
    P.hips.set(0, -0.06, -0.03 + e * 0.12);
    plant(P, { zl: 0.2, zr: -0.2, w: 1.25, yr: -0.4 });
    P.r('spine', -0.1 + e * 0.34).r('chest', -0.07 + e * 0.15).r('head', -0.08);
    hand(P, 'L', [0.13, 1.3, 0.3 + e * 0.27], [1, -0.7, -0.2], [-1.45, 0, -0.2]);
    hand(P, 'R', [-0.13, 1.28, 0.3 + e * 0.27], [-1, -0.7, -0.2], [-1.45, 0, 0.2]);
  };

  const die = (P, t) => {
    const k = clamp(t / 2.1);
    const s1 = smooth(seg(k, 0, 0.42)), s2 = smoother(seg(k, 0.4, 0.86)), bounce = sin(PI * seg(k, 0.86, 1)) * 0.025;
    P.hips.set(s2 * 0.05, lerp(lerp(-0.012, -0.44, s1), -(D.hip - 0.165), s2 * s2) + bounce, -s1 * 0.07 + s2 * 0.34);
    P.r('hips', s2 * 1.47, 0, s2 * 0.08);
    P.r('thighL', -s1 * 1.0 * (1 - s2), 0, s2 * 0.06).r('thighR', -s1 * 0.78 * (1 - s2) + s2 * 0.05, 0, -s2 * 0.13);
    P.r('shinL', s1 * 1.92 * (1 - s2) + s2 * 0.12).r('shinR', s1 * 1.62 * (1 - s2) + s2 * 0.34);
    P.r('footL', -s1 * 0.88 * (1 - s2) + s2 * 0.9).r('footR', -s1 * 0.7 * (1 - s2) + s2 * 0.75);
    P.r('spine', s1 * 0.34 - s2 * 0.3).r('chest', s1 * 0.18 - s2 * 0.24, 0, s2 * 0.06).r('neck', s1 * 0.12 - s2 * 0.25).r('head', s1 * 0.32 - s2 * 0.62, s2 * 0.85, 0);
    P.r('armL', -s1 * 0.3 - s2 * 2.15, 0, 0.12 + s2 * 0.42).r('armR', -s1 * 0.42 - s2 * 0.1, 0, -0.1 - s2 * 0.62);
    P.r('foreL', -s1 * 0.55 - s2 * 0.35).r('foreR', -s1 * 0.8 + s2 * 0.35);
  };

  const stunned = (P, t) => {
    const j = sin(t * 23) * 0.012;
    P.hips.set(j, -0.14, -0.04);
    plant(P, { zl: 0.13, zr: -0.13, w: 1.3 });
    P.r('spine', 0.24).r('chest', 0.14, j * 4, 0).r('neck', 0.08).r('head', 0.24, sin(t * 3) * 0.2, j * 7);
    hand(P, 'L', [0.11, 1.45, 0.13], [1, -0.55, 0.1], [-2.75, 0, -0.35]);
    hand(P, 'R', [-0.11, 1.45, 0.13], [-1, -0.55, 0.1], [-2.75, 0, 0.35]);
  };

  const useItem = (P, t) => {
    const k = clamp(t / 1.15), e = env(k, 0.25, 0.75);
    idle(P, t * 0.4);
    P.r('spine', 0.03 + e * 0.12).r('head', 0.02 + e * 0.32, -e * 0.1, 0);
    hand(P, 'R', [lerp(-D.handX, -0.07, e), lerp(D.handY, 1.24 + sin(t * 17) * 0.012 * e, e), lerp(0.02, 0.24, e)], [-0.9, -0.6, -0.3], [-2.2 * e, 0.4 * e, 0], smooth(e * 2));
    hand(P, 'L', [lerp(D.handX, 0.075, e), lerp(D.handY, 1.12, e), lerp(0.02, 0.24, e)], [0.9, -0.6, -0.3], [-1.7 * e, -0.4 * e, 0], smooth(e * 2));
  };

  const radio = (P, t) => {
    idle(P, t);
    P.r('head', 0.14, 0.34, 0.12).r('neck', 0.04, 0.1, 0.03);
    hand(P, 'L', [0.105, 1.335, 0.19], [1, -0.7, -0.15], [-2.45, -0.15, -0.55]);
  };

  const kneel = (P, t) => {
    const e = smooth(t / 0.7), b = sin(t * 1.8) * 0.006;
    P.hips.set(0, -0.012 - e * 0.44 + b, -e * 0.03);
    foot(P, 'L', D.legX * 1.2, D.ankle, e * 0.33, 0, 0.12);
    foot(P, 'R', -D.legX * 1.1, D.ankle + e * 0.05, -e * 0.43, e * 1.15, -0.1);
    P.r('spine', 0.03 + e * 0.17).r('chest', e * 0.1).r('head', e * 0.16);
    P.r('armL', -e * 0.65, 0, 0.1).r('foreL', -0.18 - e * 0.55).r('armR', -e * 0.38, 0, -0.1).r('foreR', -0.18 - e * 0.62);
  };

  /** Slumped on the floor against a support, wounded. */
  const sit = (P, t, p) => {
    const b = sin(t * 2.2) * 0.5 + sin(t * 3.7) * 0.18;
    P.hips.set(0, -(D.hip - 0.15), 0);
    P.r('hips', -0.2, 0, 0.03);
    P.setIK('legL', [0.22, 0.1, 0.74], [0.25, 1, 0.1], [-0.55, 0.3, 0]);
    P.setIK('legR', [-0.17, 0.13, 0.56], [-0.2, 1, 0.1], [-0.2, -0.3, 0]);
    P.r('spine', 0.01 + b * 0.02, 0, -0.04).r('chest', 0.12 + b * 0.028, 0, -0.03).r('neck', 0.15).r('head', 0.21 + b * 0.03 - (p.talk || 0) * 0.2 + (p.talk || 0) * sin(t * 6) * 0.05, (p.talk || 0) * 0.15 - 0.08, 0.13 * (1 - (p.talk || 0)));
    hand(P, 'R', [-0.015, 0.34 + b * 0.008, 0.115], [-1, 0.1, -0.2], [-1.0, 0.5, 1.2]);
    if (p.give) hand(P, 'L', [0.14, 0.52, 0.5], [1, -0.5, -0.2], [-1.4, -0.3, -0.8]);
    else hand(P, 'L', [0.35, 0.075 + (p.talk || 0) * (0.2 + sin(t * 4.3) * 0.045), 0.17 + (p.talk || 0) * 0.15], [1, 0.1, -0.7], [-0.35, 0, 0.9 * (1 - (p.talk || 0))]);
  };

  const surprised = (P, t) => {
    const e = smooth(t / 0.28);
    P.hips.set(0, -0.012 - e * 0.04, -e * 0.09);
    foot(P, 'L', D.legX * 1.12, D.ankle, 0.04, 0, 0.1);
    foot(P, 'R', -D.legX * 1.2, D.ankle + sin(PI * clamp(t / 0.3)) * 0.07, -0.035 - e * 0.2, 0, -0.25);
    P.r('spine', -e * 0.07).r('chest', -e * 0.08 + sin(t * 4) * 0.012).r('head', -e * 0.04);
    hand(P, 'R', [lerp(-D.handX, -0.12, e), lerp(D.handY, 1.21, e), lerp(0, 0.25, e)], [-1, -0.7, -0.2], [-1.7 * e, 0, 0]);
    hand(P, 'L', [lerp(D.handX, 0.14, e), lerp(D.handY, 1.12, e), lerp(0, 0.2, e)], [1, -0.7, -0.2], [-1.5 * e, 0, 0]);
  };

  const talk = (P, t) => {
    idle(P, t);
    const a = sin(t * 2.3), b = sin(t * 3.9);
    P.r('head', 0.01 + b * 0.05, a * 0.1, b * 0.025);
    P.r('armR', -0.22 - Math.max(0, a) * 0.24, 0, -0.17).r('foreR', -0.75 - Math.max(0, a) * 0.4, 0, 0).r('handR', -0.2 + b * 0.18, 0, 0);
  };

  const inject = (P, t) => {
    const e = env(clamp(t / 2.2), 0.3, 0.85);
    idle(P, t);
    P.r('head', 0.26 * e, -0.5 * e, 0).r('chest', 0, 0.08 * e, 0);
    hand(P, 'L', [lerp(D.handX, 0.07, e), lerp(D.handY, 1.2, e), lerp(0, 0.28, e)], [1, -0.6, -0.2], [-1.5 * e, -0.4, 0]);
    hand(P, 'R', [lerp(-D.handX, 0.04, e), lerp(D.handY, 1.25 - 0.04 * smooth(seg(t, 0.8, 1.3)), e), lerp(0, 0.33, e)], [-0.9, -0.7, -0.2], [-1.4 * e, 0.9 * e, 0]);
  };

  const convulse = (P, t) => {
    const j = sin(t * 31) * 0.5 + sin(t * 47) * 0.5, a = smooth(t / 0.6);
    P.hips.set(j * 0.02, -0.12 * a, 0);
    plant(P, { zl: 0.1, zr: -0.15, w: 1.35 });
    P.r('spine', (0.4 + j * 0.12) * a, sin(t * 7) * 0.2, 0).r('chest', 0.25 * a + j * 0.1, 0, sin(t * 5) * 0.2).r('head', -0.45 * a + j * 0.25, sin(t * 13) * 0.35, j * 0.2).r('jaw', 0.5 * a);
    P.r('armL', -0.5 + j * 0.4, 0, 0.8 * a).r('armR', -0.7 - j * 0.4, 0, -0.7 * a).r('foreL', -1.4 + j * 0.5).r('foreR', -1.2 - j * 0.5);
  };

  const L = (fn) => ({ fn, loop: true });
  const O = (fn, dur) => ({ fn, dur });
  return {
    idle: L(idle), idleHurt: L(idleHurt), walk: L(walk), back: L(back), run: L(run), walkHurt: L(walkHurt), runHurt: L(runHurt), turn: L(turn),
    quickturn: O(quickturn, 0.46), aimPistol: L(aimPistol), aimLong: L(aimLong), aimKnife: L(aimKnife), slash: O(slash, 0.52),
    reload: O(reload, 1.15), reloadShell: L(reloadShell), pickup: O(pickup, 1.05), reach: O(reach, 0.85), hurt: O(hurt, 0.55),
    grabbed: L(grabbed), shove: O(shove, 0.6), die: O(die, 2.1), stunned: L(stunned), useItem: O(useItem, 1.15), radio: L(radio),
    kneel: O(kneel, 0.7), sit: L(sit), surprised: L(surprised), talk: L(talk), inject: O(inject, 2.2), convulse: L(convulse),
  };
}

// ================================================================== HOLLOWS
export function hollowClips(rig) {
  const { D, foot, plant, leg, hand } = makeTools(rig);
  const lie = D.hip - 0.15;

  const twitch = (t, s) => { const f = frac(t * 0.31 + s); return f < 0.09 ? sin((f / 0.09) * PI * 3) : 0; };

  const arms = (P, t, p, reachAmt = 0) => {
    const v = p.variant || 0, a = sin(t * 1.3 + (p.seed || 0)), b = sin(t * 1.7 + 2);
    if (v === 0 || reachAmt > 0.5) {
      hand(P, 'L', [0.17 + a * 0.03, 1.22 + b * 0.045, 0.49], [1, -0.8, -0.1], [-1.35 + a * 0.2, -0.2, -0.3]);
      hand(P, 'R', [-0.18 + b * 0.03, 1.17 + a * 0.05, 0.47], [-1, -0.8, -0.1], [-1.2 + b * 0.2, 0.2, 0.3]);
    } else if (v === 1) {
      hand(P, 'L', [0.19, 1.19 + a * 0.05, 0.45], [1, -0.8, -0.1], [-1.2, -0.3, -0.4]);
      P.r('armR', 0.08 + b * 0.1, 0, -0.1).r('foreR', -0.15).r('handR', 0.3, 0, 0);
    } else {
      P.r('armL', -0.12 + a * 0.14, 0, 0.1).r('armR', -0.17 - a * 0.12, 0, -0.1).r('foreL', -0.28).r('foreR', -0.4).r('handL', 0.2 + b * 0.2).r('handR', 0.3);
    }
  };

  const idle = (P, t, p) => {
    const s = p.seed || 0, w = sin(t * 0.83 + s), tw = twitch(t, s);
    P.hips.set(w * 0.032, -0.055 + sin(t * 1.66 + s) * 0.006, 0);
    plant(P, { zl: 0.08, zr: -0.06, w: 1.25, yl: 0.28, yr: -0.1 });
    P.r('hips', 0, w * 0.06, 0);
    P.r('spine', 0.21 + sin(t * 0.67 + s) * 0.045, 0, w * 0.05).r('chest', 0.12 + sin(t * 1.5) * 0.025, 0, sin(t * 0.79 + s) * 0.085);
    P.r('neck', 0.13, tw * 0.2, 0).r('head', 0.05 + tw * 0.17, sin(t * 0.43 + s) * 0.22 + tw * 0.4, sin(t * 0.57 + s) * 0.3 + (p.variant === 1 ? 0.25 : 0));
    P.r('jaw', 0.2 + sin(t * 2.1 + s) * 0.09);
    P.r('armL', -0.1 + sin(t * 1.1 + s) * 0.07, 0, 0.11).r('armR', -0.16 - sin(t * 0.9) * 0.07, 0, -0.09).r('foreL', -0.3).r('foreR', -0.42).r('handL', 0.25).r('handR', 0.15);
  };

  const walk = (P, t, p) => {
    const g = GAIT.shamble, ph = p.phase, s = p.seed || 0, sw = sin(TAU * ph);
    const drag = (p.variant || 0) === 2 || (s | 0) % 2 === 0;
    P.hips.set(sw * 0.042, -g.drop - g.bob * cos(TAU * 2 * ph) - (drag ? Math.max(0, -sw) * 0.022 : 0), 0.02);
    P.r('hips', 0.03, -0.08 * cos(TAU * ph), 0.075 * sw);
    leg(P, 'L', ph, g, { w: 1.15, toe: 0.17 });
    leg(P, 'R', ph, g, { w: 1.2, lift: drag ? 0.16 : 1, toe: drag ? 0.45 : 0.1 });
    P.r('spine', 0.26 + cos(TAU * 2 * ph) * 0.035, 0.07 * cos(TAU * ph), -0.1 * sw).r('chest', 0.14, 0.07 * cos(TAU * ph), -0.075 * sw);
    P.r('neck', 0.1).r('head', -0.17 + sin(TAU * ph * 2 + s) * 0.07, sin(t * 0.7 + s) * 0.19, 0.23 * sin(TAU * ph + s) + (p.variant === 1 ? 0.2 : 0));
    P.r('jaw', 0.28 + sin(t * 3 + s) * 0.12);
    arms(P, t, p);
  };

  const lunge = (P, t, p) => {
    const k = clamp(t / 0.62), wind = sin(PI * seg(k, 0, 0.35)), e = smoother(seg(k, 0.25, 0.72));
    P.hips.set(0, -0.07 - e * 0.035, -wind * 0.09 + e * 0.23);
    foot(P, 'L', D.legX * 1.2, D.ankle + sin(PI * seg(k, 0.2, 0.62)) * 0.13, 0.08 + e * 0.35, 0, 0.15);
    foot(P, 'R', -D.legX * 1.25, D.ankle + e * 0.045, -0.12, e * 0.45, -0.2);
    P.r('spine', 0.2 - wind * 0.25 + e * 0.33).r('chest', 0.12 + e * 0.16).r('neck', -0.05).r('head', -0.22 - e * 0.17, 0, 0.14 * (1 - e)).r('jaw', 0.3 + e * 0.4);
    hand(P, 'L', [0.26 - e * 0.12, 1.38 - wind * 0.05, 0.28 + e * 0.38], [1, -0.7, -0.15], [-1.55, 0, -0.35 - wind * 0.4]);
    hand(P, 'R', [-0.26 + e * 0.12, 1.34 - wind * 0.05, 0.26 + e * 0.38], [-1, -0.7, -0.15], [-1.55, 0, 0.35 + wind * 0.4]);
  };

  const bite = (P, t) => {
    const g = sin(t * 8.6), h = sin(t * 13);
    P.hips.set(g * 0.014, -0.09, 0.16);
    foot(P, 'L', D.legX * 1.25, D.ankle, 0.29, 0, 0.14); foot(P, 'R', -D.legX * 1.35, D.ankle + 0.035, -0.14, 0.35, -0.25);
    P.r('spine', 0.39 + g * 0.06, g * 0.09, 0).r('chest', 0.21 + h * 0.025).r('neck', 0.02 + g * 0.14).r('head', -0.12 + g * 0.26, h * 0.11, 0.38).r('jaw', 0.33 + h * 0.27);
    hand(P, 'L', [0.13 + g * 0.015, 1.34, 0.56], [1, -0.55, 0], [-1.55, -0.8, -0.2]);
    hand(P, 'R', [-0.14 + g * 0.015, 1.27, 0.55], [-1, -0.55, 0], [-1.5, 0.8, 0.2]);
  };

  const stagger = (P, t, p) => {
    const k = clamp(t / 0.72), a = Math.pow(sin(PI * k), 0.75), s = p.hitSide || 1;
    P.hips.set(-s * a * 0.045, -0.055 - a * 0.035, -a * 0.17);
    foot(P, 'L', D.legX * 1.2, D.ankle + sin(PI * seg(k, 0.1, 0.55)) * 0.07 * (s > 0 ? 1 : 0), 0.07 - a * (s > 0 ? 0.28 : 0), 0, 0.2);
    foot(P, 'R', -D.legX * 1.2, D.ankle + sin(PI * seg(k, 0.1, 0.55)) * 0.07 * (s < 0 ? 1 : 0), -0.05 - a * (s < 0 ? 0.24 : 0.03), 0, -0.2);
    P.r('hips', -0.07 * a, s * 0.22 * a, 0);
    P.r('spine', 0.2 - 0.34 * a).r('chest', 0.12 - 0.45 * a, s * 0.36 * a, 0).r('neck', 0.1 - 0.3 * a).r('head', 0.05 - 0.48 * a, -s * 0.3 * a, s * 0.2).r('jaw', 0.25 + a * 0.35);
    P.r('armL', -0.12 - a * 0.7, 0, 0.14 + a * 0.85).r('armR', -0.15 - a * 0.35, 0, -0.12 - a * 0.66).r('foreL', -0.35 - a * 0.5).r('foreR', -0.4 - a * 0.9);
  };

  const supine = (P, s, p, wig = 0) => {
    const side = (p.seed || 0) % 2 > 1 ? 1 : -1;
    P.r('hips', -1.52 * s, 0, 0.06 * s * side);
    P.r('thighL', -0.1 * s, 0, 0.16 * s).r('thighR', -0.3 * s + wig, 0, -0.1 * s);
    P.r('shinL', 0.14 * s).r('shinR', 0.52 * s - wig).r('footL', 0.5 * s).r('footR', 0.2 * s);
    P.r('spine', 0.02 * s, 0, 0.05 * side * s).r('chest', 0.03 * s).r('neck', 0.06 * s).r('head', -0.04 * s + wig * 0.5, 0.65 * s * side, 0.1 * s).r('jaw', 0.45 * s);
    P.r('armL', -0.1 * s, 0, 0.1 + 1.12 * s).r('armR', -0.18 * s, 0, -0.1 - 0.42 * s).r('foreL', -0.42 * s - 0.2).r('foreR', -0.25 * s - 0.2).r('handL', 0.3 * s).r('handR', 0.15 * s);
  };

  const fall = (P, t, p) => {
    const k = clamp(t / 1.15), s = smoother(seg(k, 0.05, 0.82)), b = sin(PI * seg(k, 0.82, 1)) * 0.035, flail = sin(PI * seg(k, 0, 0.75));
    P.hips.set(0, lerp(-0.055, -lie, s * s) + b, -0.42 * s);
    supine(P, s, p);
    P.r('thighL', -0.1 * s - flail * 0.55, 0, 0.16 * s).r('shinL', 0.14 * s + flail * 0.75);
    P.r('armL', -flail * 1.3, 0, 0.1 + 1.12 * s + flail * 0.2).r('armR', -flail * 1.05, 0, -0.1 - 0.42 * s - flail * 0.3);
  };

  const down = (P, t, p) => { P.hips.set(0, -lie, -0.42); supine(P, 1, p, twitch(t, p.seed || 0) * 0.07); };
  const corpse = (P, t, p) => { P.hips.set(0, -lie, -0.42); supine(P, 1, p); };

  const getup = (P, t, p) => {
    const k = clamp(t / 2.1);
    const sit = smooth(seg(k, 0, 0.42)), rise = smoother(seg(k, 0.4, 0.95)), s = 1 - sit;
    P.hips.set(0, lerp(lerp(-lie, -0.56, sit), -0.055, rise), lerp(-0.42, 0, smooth(k * 1.2)));
    supine(P, s * (1 - rise), p);
    const cr = sin(PI * seg(k, 0.2, 0.95));
    P.r('hips', -1.52 * s * (1 - rise) + cr * 0.35, 0, 0);
    P.r('thighL', -sit * 1.55 * (1 - rise) - cr * 0.1, 0, 0.18 * (1 - rise)).r('thighR', -sit * 1.15 * (1 - rise), 0, -0.14 * (1 - rise));
    P.r('shinL', sit * 1.9 * (1 - rise) + 0.1).r('shinR', sit * 2.1 * (1 - rise) + 0.1).r('footL', -0.35 * sit * (1 - rise)).r('footR', 0.35 * sit * (1 - rise));
    P.r('spine', 0.2 + cr * 0.5).r('chest', 0.12 + cr * 0.25).r('neck', -cr * 0.2).r('head', -cr * 0.2, 0, cr * 0.35).r('jaw', 0.3);
    P.r('armL', -cr * 1.05 + 0.1 * s, 0, 0.12 + s * 0.8).r('armR', -cr * 0.8, 0, -0.12 - s * 0.35).r('foreL', -0.35).r('foreR', -0.35);
    if (k > 0.82) plant(P, { zl: 0.08, zr: -0.06, w: 1.25, yl: 0.28 });
    if (k > 0.82) for (const c of ['legL', 'legR']) P.ik[c].w = smooth((k - 0.82) / 0.18);
  };

  const dieFront = (P, t) => {
    const k = clamp(t / 1.5), s1 = smooth(seg(k, 0, 0.36)), s2 = smoother(seg(k, 0.3, 0.84)), b = sin(PI * seg(k, 0.84, 1)) * 0.03;
    P.hips.set(0, lerp(lerp(-0.055, -0.38, s1), -lie, s2 * s2) + b, s2 * 0.42);
    P.r('hips', s2 * 1.5, s2 * 0.12, 0);
    P.r('thighL', -s1 * 0.85 * (1 - s2), 0, s2 * 0.1).r('thighR', -s1 * 0.6 * (1 - s2), 0, -s2 * 0.2).r('shinL', s1 * 1.65 * (1 - s2) + s2 * 0.1).r('shinR', s1 * 1.35 * (1 - s2) + s2 * 0.42).r('footL', -s1 * 0.7 * (1 - s2) + s2 * 0.9).r('footR', -s1 * 0.6 * (1 - s2) + s2 * 0.8);
    P.r('spine', 0.2 + s1 * 0.2 - s2 * 0.42).r('chest', 0.12 - s2 * 0.2).r('neck', -s2 * 0.18).r('head', 0.2 * s1 - 0.5 * s2, -0.9 * s2, 0).r('jaw', 0.4);
    P.r('armL', -0.15 - s2 * 2.35, 0, 0.12 + s2 * 0.38).r('armR', -0.2 - s1 * 0.3, 0, -0.12 - s2 * 0.5).r('foreL', -0.35).r('foreR', -0.45 + s2 * 0.2);
  };

  const proneCorpse = (P, t, p) => dieFront(P, 1.5, p);

  const crawlPose = (P, t, p, biting = false) => {
    const ph = p.phase || 0;
    const y = 0.19;
    P.hips.set(sin(TAU * ph) * 0.028, -(D.hip - y), -0.12);
    P.r('hips', 1.48, 0, sin(TAU * ph) * 0.08);
    P.r('thighL', 0.04, 0, 0.13 + sin(TAU * ph) * 0.06).r('thighR', 0.02, 0, -0.17 + sin(TAU * ph) * 0.05).r('shinL', 0.17 + Math.max(0, sin(TAU * ph)) * 0.3).r('shinR', 0.28).r('footL', 1.0).r('footR', 0.85);
    P.r('spine', -0.14, -0.07 * sin(TAU * ph), 0).r('chest', -0.22, -0.09 * sin(TAU * ph), 0).r('neck', -0.45).r('head', -0.66 + (biting ? sin(t * 11) * 0.22 : 0), sin(t * 0.9) * 0.18, 0.12).r('jaw', biting ? 0.4 + sin(t * 14) * 0.3 : 0.3);
    for (const [S, s, off] of [['L', 1, 0], ['R', -1, 0.5]]) {
      const q = frac(ph + off);
      let z, h = 0.06;
      if (biting) { z = 0.8; h = 0.12; } else if (q < 0.66) z = lerp(0.86, 0.46, q / 0.66); else { const k = (q - 0.66) / 0.34; z = lerp(0.46, 0.86, smooth(k)); h = 0.06 + sin(PI * k) * 0.15; }
      hand(P, S, [s * (biting ? 0.13 : 0.25), h, z], [s, 0.75, -0.2], [-1.5, s * -0.3, s * -0.9]);
    }
  };
  const crawl = (P, t, p) => crawlPose(P, t, p);
  const crawlBite = (P, t, p) => crawlPose(P, t, { ...p, phase: 0 }, true);

  const feed = (P, t) => {
    const g = sin(t * 6.4), h = sin(t * 2.1);
    P.hips.set(h * 0.02, -0.5, -0.02);
    foot(P, 'L', D.legX * 1.5, D.ankle + 0.045, -0.33, 1.35, 0.1); foot(P, 'R', -D.legX * 1.5, D.ankle + 0.045, -0.37, 1.35, -0.1);
    P.r('spine', 0.62 + g * 0.04).r('chest', 0.35 + h * 0.06).r('neck', 0.1 + g * 0.1).r('head', 0.12 + g * 0.2, h * 0.2, g * 0.12).r('jaw', 0.3 + g * 0.3);
    hand(P, 'L', [0.14, 0.2 + Math.max(0, g) * 0.14, 0.48], [1, 0.1, -0.4], [-0.8, 0, -0.3]);
    hand(P, 'R', [-0.14, 0.2 + Math.max(0, -g) * 0.14, 0.48], [-1, 0.1, -0.4], [-0.8, 0, 0.3]);
  };

  const bang = (P, t, p) => {
    idle(P, t, p);
    const a = sin(t * 5.2);
    hand(P, 'L', [0.18, 1.38 + a * 0.05, 0.34 + Math.max(0, a) * 0.22], [1, -0.7, -0.1], [-1.6, 0, -0.3]);
    hand(P, 'R', [-0.18, 1.34 - a * 0.05, 0.34 + Math.max(0, -a) * 0.22], [-1, -0.7, -0.1], [-1.6, 0, 0.3]);
    P.r('spine', 0.18 + Math.abs(a) * 0.09);
  };

  const L = (fn) => ({ fn, loop: true });
  const O = (fn, dur) => ({ fn, dur });
  return { idle: L(idle), walk: L(walk), lunge: O(lunge, 0.62), bite: L(bite), stagger: O(stagger, 0.72), fall: O(fall, 1.15), down: L(down), corpse: L(corpse), getup: O(getup, 2.1), dieFront: O(dieFront, 1.5), proneCorpse: L(proneCorpse), crawl: L(crawl), crawlBite: L(crawlBite), feed: L(feed), bang: L(bang) };
}
