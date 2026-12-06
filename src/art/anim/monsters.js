// Animation sets for the Keener, and the three forms of the Magistrate.
import * as THREE from 'three';
import { clamp, lerp, smooth, smoother, TAU } from '../../core/util.js';
import { TENDRILS, TSEG } from '../characters/monsters.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const seg = (k, a, b) => clamp((k - a) / (b - a));
const env = (k, a, b) => smooth(k / a) * smooth((1 - k) / (1 - b));
const frac = (v) => v - Math.floor(v);
const L = (fn) => ({ fn, loop: true });
const O = (fn, dur) => ({ fn, dur });

// =========================================================== QUADRUPEDS
export function quadClips(rig, o = {}) {
  const hf = rig.restOf('handL'), ff = rig.restOf('footL'), hp = rig.restOf('hips');
  const k = hp.y / 0.56;
  const heavy = o.heavy ? 0.72 : 1;

  const hand = (P, S, dx = 0, dy = 0, dz = 0, pitch = 0, w = 1) => { const s = S === 'L' ? 1 : -1; P.setIK(`arm${S}`, [s * hf.x + s * dx * k, hf.y + dy * k, hf.z + dz * k], [s * 0.6, 0.05, -1], [pitch, 0, 0], w); };
  const foot = (P, S, dx = 0, dy = 0, dz = 0, pitch = 0, w = 1) => { const s = S === 'L' ? 1 : -1; P.setIK(`leg${S}`, [s * ff.x + s * dx * k, ff.y + dy * k, ff.z + dz * k], [s * 0.5, 0.1, 1], [pitch, 0, 0], w); };
  const all = (P) => { hand(P, 'L'); hand(P, 'R'); foot(P, 'L'); foot(P, 'R'); };
  const sacs = (P, t, amp = 0.09) => { for (const [i, n] of ['sacA', 'sacB', 'sacC'].entries()) { const s = 1 + sin(t * 3.4 + i * 2.1) * amp; P.scale(n, s, s, s); } };
  const move = (P, x, y, z) => P.hips.set(x * k, y * k, z * k);

  const crouch = (P, t, p) => {
    const b = sin(t * 2.3), s = p.seed || 0;
    const sweep = sin(t * 0.72 + s) * 0.55 + sin(t * 1.9 + s) * 0.16;
    const snap = frac(t * 0.43 + s) < 0.14 ? Math.abs(sin(t * 38)) : 0;
    move(P, sin(t * 0.6) * 0.012, -0.015 + b * 0.008, 0);
    all(P);
    P.r('spine', 0.015 * b, sweep * 0.06, 0).r('chest', -0.018 * b, sweep * 0.1, sin(t * 0.9) * 0.04);
    P.r('neck', 0.06 + sin(t * 1.3) * 0.08, sweep * 0.45, 0).r('head', -0.04 + sin(t * 2.9) * 0.06, sweep * 0.45, sin(t * 1.7 + s) * 0.18);
    P.r('jaw', 0.14 + b * 0.05 + snap * 0.35);
    const sv = 1 + b * 0.09 + snap * 0.16; P.scale('sac', sv, sv, sv);
    sacs(P, t);
  };

  const dormant = (P, t) => {
    const b = sin(t * 1.4);
    move(P, 0, -0.2 + b * 0.006, 0);
    all(P);
    P.r('chest', 0.08 + b * 0.015).r('neck', 0.55).r('head', 0.35, 0.25, 0.2).r('jaw', 0.04);
    P.scale('sac', 0.85 + b * 0.04);
    sacs(P, t * 0.5, 0.05);
  };

  const gait = (P, t, p, g) => {
    const ph = p.phase || 0;
    const limb = (isHand, S, off) => {
      const q = frac(ph + off);
      let z, y = 0, pitch = 0;
      if (q < g.stance) { z = lerp(g.travel / 2, -g.travel / 2, q / g.stance); pitch = smooth(seg(q / g.stance, 0.7, 1)) * 0.45; }
      else { const s = (q - g.stance) / (1 - g.stance); z = lerp(-g.travel / 2, g.travel / 2, smooth(s)); y = sin(PI * s) * g.lift; pitch = lerp(0.8, -0.2, s); }
      (isHand ? hand : foot)(P, S, 0, y + Math.max(0, pitch) * 0.04, z, pitch);
    };
    limb(true, 'L', g.o[0]); limb(true, 'R', g.o[1]); limb(false, 'L', g.o[2]); limb(false, 'R', g.o[3]);
  };

  const creep = (P, t, p) => {
    const ph = p.phase || 0, s = sin(TAU * ph);
    move(P, s * 0.018, -0.05 - cos(TAU * ph * 2) * 0.012, 0.015);
    gait(P, t, p, { travel: 0.38, stance: 0.66, lift: 0.12, o: [0, 0.5, 0.55, 0.05] });
    P.r('hips', 0, s * 0.09, s * 0.045).r('spine', 0.02, -s * 0.12, 0).r('chest', 0.05, -s * 0.09, -s * 0.07);
    P.r('neck', 0.16, s * 0.1 + sin(t * 1.4) * 0.24, 0).r('head', -0.12, sin(t * 2.2) * 0.22, sin(t * 1.1) * 0.15).r('jaw', 0.22 + sin(t * 6) * 0.05);
    P.scale('sac', 1 + sin(t * 4) * 0.07);
    sacs(P, t);
  };

  const run = (P, t, p) => {
    const ph = p.phase || 0, c = cos(TAU * ph), s = sin(TAU * ph);
    move(P, 0, -0.045 + Math.max(0, s) * 0.12 * heavy, c * 0.025);
    gait(P, t, p, { travel: 0.62, stance: 0.4, lift: 0.22 * heavy + 0.03, o: [0, 0.09, 0.5, 0.6] });
    P.r('hips', s * 0.17, 0, 0).r('spine', -s * 0.16 + 0.03).r('chest', -s * 0.13);
    P.r('neck', 0.06 + s * 0.16).r('head', -0.1 + s * 0.08).r('jaw', 0.55 + c * 0.2);
    P.scale('sac', 1.1);
    sacs(P, t * 2);
  };

  const shriek = (P, t) => {
    const dur = o.heavy ? 2.0 : 1.7, q = clamp(t / dur);
    const e = env(q, 0.24, 0.8), j = sin(t * 47) * e;
    move(P, j * 0.006, e * 0.025, -e * 0.09);
    foot(P, 'L', 0.02 * e, 0, 0.02); foot(P, 'R', 0.02 * e, 0, 0.02);
    hand(P, 'L', 0.13 * e, e * (0.44 * heavy + sin(t * 9) * 0.03), e * 0.08, -0.6 * e);
    hand(P, 'R', 0.13 * e, e * (0.44 * heavy - sin(t * 9) * 0.03), e * 0.08, -0.6 * e);
    P.r('hips', -0.2 * e).r('spine', -0.24 * e).r('chest', -0.24 * e + j * 0.014).r('neck', -0.24 * e + j * 0.025).r('head', -0.22 * e + j * 0.04, j * 0.05, j * 0.07);
    P.r('jaw', 0.14 + e * 0.88 + j * 0.05);
    const sv = 1 + e * (0.95 + sin(t * 30) * 0.08); P.scale('sac', sv, sv, sv * 0.96);
    sacs(P, t * 3, 0.12);
  };

  const windup = (P, t) => {
    const e = smooth(t / 0.45), j = sin(t * 33) * e;
    move(P, j * 0.008, -0.17 * e, -0.14 * e);
    all(P);
    P.r('hips', -0.08 * e).r('spine', 0.04 * e).r('chest', 0.13 * e).r('neck', -0.12 * e).r('head', -0.12 * e, j * 0.05, 0).r('jaw', 0.14 + 0.45 * e);
    P.scale('sac', 1 + 0.3 * e);
    sacs(P, t * 2);
  };

  const pounce = (P, t) => {
    const q = clamp(t / 0.7), air = sin(PI * seg(q, 0, 0.86)), land = sin(PI * seg(q, 0.74, 1));
    move(P, 0, air * 0.52 * heavy - land * 0.14, 0);
    hand(P, 'L', 0.02, air * 0.44 * heavy, air * 0.3, -0.35 * air);
    hand(P, 'R', 0.02, air * 0.4 * heavy, air * 0.34, -0.35 * air);
    foot(P, 'L', 0.04 * air, air * 0.3 * heavy, -air * 0.26, air * 1.0);
    foot(P, 'R', 0.04 * air, air * 0.34 * heavy, -air * 0.22, air * 1.0);
    P.r('hips', -air * 0.18 + seg(q, 0.55, 0.9) * 0.12).r('spine', -air * 0.08).r('chest', -air * 0.07 + land * 0.18).r('neck', -air * 0.18 + land * 0.2).r('head', -0.08).r('jaw', 0.2 + air * 0.7);
    sacs(P, t * 3);
  };

  const claw = (P, t, p) => {
    const q = clamp(t / 0.75), S = p.swipe === 'L' ? 'L' : 'R', Q = S === 'L' ? 'R' : 'L', s = S === 'L' ? 1 : -1;
    const wind = smooth(seg(q, 0, 0.34)), cut = smoother(seg(q, 0.34, 0.56)), rec = smooth(seg(q, 0.62, 1));
    const up = wind * (1 - rec);
    move(P, -s * 0.03 * up, -0.02, 0.05 * cut * (1 - rec) - 0.04 * wind * (1 - cut));
    foot(P, 'L'); foot(P, 'R'); hand(P, Q);
    hand(P, S, lerp(lerp(0, 0.24, wind), -0.38, cut) * (1 - rec), lerp(lerp(0, 0.55 * heavy, wind), 0.13, cut) * (1 - rec), lerp(lerp(0, -0.02, wind), 0.34, cut) * (1 - rec), -0.5 * up);
    P.r('chest', -0.1 * up, s * lerp(0.28 * wind, -0.3, cut) * (1 - rec), s * 0.12 * up).r('spine', -0.06 * up);
    P.r('neck', -0.06, -s * 0.2 * cut * (1 - rec), 0).r('head', -0.05).r('jaw', 0.2 + up * 0.55);
    sacs(P, t * 2);
  };

  const hurt = (P, t, p) => {
    const q = clamp(t / 0.45), a = Math.pow(sin(PI * q), 0.7), s = p.hitSide || 1;
    move(P, -s * 0.035 * a, -0.06 * a, -0.08 * a);
    all(P);
    P.r('spine', 0, s * 0.14 * a, s * 0.08 * a).r('chest', -0.12 * a, s * 0.18 * a, 0).r('neck', -0.28 * a, -s * 0.34 * a, 0).r('head', -0.24 * a, -s * 0.3 * a, s * 0.36 * a).r('jaw', 0.2 + 0.7 * a);
    P.scale('sac', 1 - 0.18 * a);
    sacs(P, t * 4, 0.16);
  };

  const winded = (P, t) => {
    const b = sin(t * 4.1);
    move(P, 0, -0.23 + b * 0.016, 0.02);
    hand(P, 'L', 0.12, 0, 0.13); hand(P, 'R', 0.1, 0, 0.08); foot(P, 'L', 0.06, 0, 0.03); foot(P, 'R', 0.07, 0, -0.03);
    P.r('chest', 0.13 + b * 0.035).r('spine', -0.05 - b * 0.018).r('neck', 0.34 + b * 0.04).r('head', 0.13, sin(t * 0.9) * 0.2, 0.18).r('jaw', 0.5 + b * 0.18);
    P.scale('sac', 1.15 + b * 0.18);
    sacs(P, t * 1.7, 0.26);
  };

  const dying = (P, q, t) => {
    const buckle = smooth(seg(q, 0, 0.4)), roll = smoother(seg(q, 0.28, 0.82)), bounce = sin(PI * seg(q, 0.82, 1)) * 0.025;
    const spasm = sin(t * 29) * (1 - seg(q, 0.45, 1)) * buckle;
    move(P, -roll * 0.1, -buckle * 0.23 - roll * (0.56 - 0.15 - 0.23) + bounce, 0);
    const w = 1 - smooth(seg(q, 0.22, 0.6));
    hand(P, 'L', 0.1 * buckle, 0, 0.1 * buckle, 0, w); hand(P, 'R', 0.1 * buckle, 0, 0.08 * buckle, 0, w);
    foot(P, 'L', 0.06 * buckle, 0, 0, 0, w); foot(P, 'R', 0.06 * buckle, 0, 0, 0, w);
    P.r('hips', 0, 0, roll * 1.38).r('spine', 0, roll * 0.1, roll * 0.06).r('chest', 0.1 * buckle, roll * 0.12 + spasm * 0.08, 0);
    P.r('neck', buckle * 0.2 - roll * 0.1, roll * 0.28, roll * 0.16).r('head', roll * 0.14 + spasm * 0.12, roll * 0.2, 0).r('jaw', 0.15 + roll * 0.55 + spasm * 0.2);
    P.r('armL', -roll * 0.35 + spasm * 0.25, 0, -roll * 0.2).r('armR', roll * 0.3 - spasm * 0.2, 0, -roll * 0.35).r('foreL', -roll * 0.35).r('foreR', -roll * 0.15);
    P.r('thighL', roll * 0.25 + spasm * 0.2, 0, -roll * 0.15).r('thighR', -roll * 0.25, 0, -roll * 0.4).r('shinL', roll * 0.3).r('shinR', roll * 0.12);
    P.scale('sac', 1 - roll * 0.35);
    for (const n of ['sacA', 'sacB', 'sacC']) P.scale(n, 1 - roll * 0.42 + spasm * 0.1);
  };
  const death = (P, t) => dying(P, clamp(t / 1.7), t);
  const dead = (P) => dying(P, 1, 0);

  return { idle: L(crouch), crouch: L(crouch), dormant: L(dormant), creep: L(creep), run: L(run), shriek: O(shriek, o.heavy ? 2.0 : 1.7), windup: L(windup), pounce: O(pounce, 0.7), claw: O(claw, 0.75), hurt: O(hurt, 0.45), winded: L(winded), death: O(death, 1.7), dead: L(dead) };
}
export const QUAD_GAIT = { creep: { travel: 0.38, stance: 0.66 }, run: { travel: 0.62, stance: 0.4 } };

// ========================================================= MAGISTRATE, FORM I
export function magistrateClips(rig) {
  const ff = rig.restOf('footL'), hips = rig.restOf('hips');
  const foot = (P, S, x, y, z, pitch = 0, yaw = 0) => P.setIK(`leg${S}`, [x, y, z], [0, 0, 1], [pitch, yaw, 0]);
  const plant = (P, o = {}) => { foot(P, 'L', ff.x * (o.w ?? 1.15), ff.y, o.zl ?? 0.08, 0, 0.2); foot(P, 'R', -ff.x * (o.w ?? 1.15), ff.y, o.zr ?? -0.08, 0, -0.2); };
  const hand = (P, S, t, pole, e) => P.setIK(`arm${S}`, t, pole, e);
  const coat = (P, t, sway = 0.05, lift = 0) => { P.r('tailL', lift + sin(t * 1.7) * sway, 0, sin(t * 1.1) * sway * 0.5).r('tailR', lift + sin(t * 1.9 + 1) * sway, 0, -sin(t * 1.3) * sway * 0.5).r('tail2L', lift * 0.7 + sin(t * 1.7 - 0.8) * sway * 1.4).r('tail2R', lift * 0.7 + sin(t * 1.9) * sway * 1.4); };
  const heart = (P, t, rate = 5.2, amp = 0.09) => { const s = 1 + Math.pow(Math.max(0, sin(t * rate)), 6) * amp * 2; P.scale('core', s, s, s); };

  const idle = (P, t) => {
    const b = sin(t * 1.9);
    P.hips.set(sin(t * 0.7) * 0.025, -0.06 + b * 0.014, 0);
    plant(P);
    P.r('spine', 0.1 + b * 0.012).r('chest', 0.08 - b * 0.035, sin(t * 0.7) * 0.05, -0.025);
    P.r('neck', 0.04).r('head', -0.1 + sin(t * 3.1) * 0.012, sin(t * 0.45) * 0.2, sin(t * 0.31) * 0.12).r('jaw', 0.1 + Math.max(0, b) * 0.1);
    P.r('armR', -0.07 + b * 0.018, 0, -0.14 - b * 0.02).r('foreR', -0.17).r('armL', -0.04 - b * 0.02, 0, 0.17 + b * 0.025).r('foreL', -0.28 - b * 0.04);
    coat(P, t); heart(P, t);
  };

  const walk = (P, t, p) => {
    const ph = p.phase || 0, c = cos(TAU * ph), s = sin(TAU * ph), travel = 0.74, stance = 0.65;
    P.hips.set(s * 0.055, -0.11 - cos(TAU * 2 * ph) * 0.028, 0);
    for (const [S, sd, off] of [['L', 1, 0], ['R', -1, 0.5]]) {
      const q = frac(ph + off); let z, y = 0, pitch = 0;
      if (q < stance) { const k = q / stance; z = lerp(travel / 2, -travel / 2, k); pitch = k > 0.68 ? ((k - 0.68) / 0.32) * 0.42 : k < 0.15 ? -0.2 * (1 - k / 0.15) : 0; y = Math.max(0, pitch) * 0.15; }
      else { const k = (q - stance) / (1 - stance); z = lerp(-travel / 2, travel / 2, smooth(k)); y = sin(PI * k) * 0.12 + (1 - k) * 0.063; pitch = lerp(0.42, -0.2, k); }
      foot(P, S, sd * ff.x * 1.12, ff.y + y, z, pitch, sd * 0.15);
    }
    P.r('hips', 0, -c * 0.11, s * 0.055).r('spine', 0.14, c * 0.07, -s * 0.04).r('chest', 0.11, c * 0.12, -s * 0.07).r('head', -0.2, -c * 0.1, s * 0.09).r('jaw', 0.15);
    P.r('armL', c * 0.34 - 0.08, 0, 0.19).r('foreL', -0.42 - Math.max(0, -c) * 0.2).r('armR', -c * 0.16 + 0.1, 0, -0.17).r('foreR', -0.12);
    coat(P, t, 0.09, 0.14); heart(P, t, 6);
  };

  const charge = (P, t, p) => {
    walk(P, t, p);
    P.hips.y -= 0.07; P.r('spine', 0.4, 0, 0).r('chest', 0.22, cos(TAU * (p.phase || 0)) * 0.1, 0).r('neck', -0.2).r('head', -0.42).r('jaw', 0.55);
    hand(P, 'R', [-0.33, 1.2, 0.56], [-1, -0.4, -0.5], [-0.9, 0.2, 0.2]);
    P.r('armL', 0.6, 0, 0.35).r('foreL', -0.35);
    coat(P, t * 2.4, 0.15, 0.5);
  };

  const slam = (P, t) => {
    const up = smoother(seg(t, 0, 0.72)), hit = smoother(seg(t, 0.86, 1.04)), rec = smooth(seg(t, 1.38, 1.9));
    const tremble = sin(t * 41) * 0.008 * seg(t, 0.6, 0.72) * (1 - hit);
    const a = [-0.58, 1.03, 0.04], b = [-0.38, 2.5, -0.2], c = [-0.15, 0.56, 0.86];
    const tg = [0, 1, 2].map((i) => lerp(lerp(lerp(a[i], b[i], up), c[i], hit), a[i], rec) + (i === 0 ? tremble : 0));
    const bend = hit * (1 - rec);
    P.hips.set(0, -0.07 - bend * 0.3 + up * (1 - hit) * 0.03, bend * 0.1);
    plant(P, { zl: 0.08 + up * 0.28 * (1 - rec), zr: -0.1 - up * 0.17 * (1 - rec), w: 1.2 });
    P.r('spine', 0.1 - up * 0.28 * (1 - hit) + bend * 0.42).r('chest', 0.07 - up * 0.24 * (1 - hit) + bend * 0.32, (-0.3 * up * (1 - hit) + 0.12 * bend) * (1 - rec), 0).r('head', -0.1 + up * 0.12 - bend * 0.3).r('jaw', 0.12 + up * (1 - rec) * 0.6);
    hand(P, 'R', tg, [-1, 0.1 + up * 0.3 * (1 - hit), -0.65], [lerp(lerp(0, -2.7, up), -0.35, hit) * (1 - rec), 0, 0]);
    P.r('armL', -0.5 * up * (1 - hit) + bend * 0.45, 0, 0.2 + up * (1 - rec) * 0.55).r('foreL', -0.4);
    coat(P, t, 0.06, bend * 0.3); heart(P, t, 9);
  };

  const sweep = (P, t) => {
    const wind = smoother(seg(t, 0, 0.55)), cut = smoother(seg(t, 0.6, 0.88)), rec = smooth(seg(t, 1.05, 1.5));
    const a = [0.57, 1.02, 0.04], b = [0.86, 1.62, -0.33], c = [-0.46, 1.36, 0.72];
    const mid = [0.66, 1.4, 0.62];
    const q = [0, 1, 2].map((i) => { const w = lerp(a[i], b[i], wind); const sw = (1 - cut) * (1 - cut) * w + 2 * cut * (1 - cut) * mid[i] + cut * cut * c[i]; return lerp(sw, a[i], rec); });
    P.hips.set(0, -0.07 - wind * 0.1 * (1 - rec), 0.04 * cut * (1 - rec));
    plant(P, { zl: -0.12 * wind + cut * 0.4 * (1 - rec), zr: 0.12 * wind - cut * 0.2, w: 1.28 });
    const tw = (wind * 0.62 - cut * 1.2) * (1 - rec);
    P.r('hips', 0, tw * 0.25, 0).r('spine', 0.14, tw * 0.45, 0).r('chest', 0.07, tw * 0.5, 0).r('head', -0.1, -tw * 0.75, 0).r('jaw', 0.15 + cut * (1 - rec) * 0.5);
    hand(P, 'L', q, [1, -0.35, -0.5], [-1.35 * wind * (1 - rec), (0.55 * wind - 1.3 * cut) * (1 - rec), (0.9 * wind) * (1 - rec)]);
    P.r('armR', 0.2 * wind - 0.55 * cut * (1 - rec), 0, -0.28).r('foreR', -0.4);
    coat(P, t * 2, 0.1, 0.2 * cut * (1 - rec)); heart(P, t, 9);
  };

  const roar = (P, t) => {
    const e = env(clamp(t / 2.3), 0.23, 0.82), j = sin(t * 37) * e;
    P.hips.set(j * 0.012, -0.06 - e * 0.1, -e * 0.05);
    plant(P, { zl: 0.2 * e + 0.08, zr: -0.1 - 0.13 * e, w: 1.15 + e * 0.2 });
    P.r('spine', 0.1 - e * 0.22).r('chest', 0.07 - e * 0.35 + j * 0.016).r('neck', -e * 0.16).r('head', -0.1 - e * 0.35 + j * 0.035, j * 0.06, j * 0.05).r('jaw', 0.1 + e * 0.72 + j * 0.05);
    P.r('armR', -e * 0.35, 0, -0.15 - e * 0.85).r('foreR', -0.17 - e * 0.65).r('armL', -e * 0.35, 0, 0.18 + e * 0.9).r('foreL', -0.28 - e * 0.75);
    coat(P, t * 3, 0.12 * e + 0.05, e * 0.2);
    P.scale('core', 1 + e * 0.35 + j * 0.05);
  };

  const stagger = (P, t) => {
    const q = clamp(t / 0.95), a = Math.pow(sin(PI * q), 0.8);
    P.hips.set(a * 0.05, -0.06 - a * 0.08, -a * 0.2);
    plant(P, { zl: 0.08 - a * 0.08, zr: -0.08 - a * 0.36, w: 1.2 });
    P.r('spine', 0.1 - a * 0.28).r('chest', 0.07 - a * 0.36, a * 0.32, 0).r('head', -0.1 - a * 0.35, -a * 0.3, a * 0.2).r('jaw', 0.15 + a * 0.5);
    P.r('armR', -a * 0.65, 0, -0.14 - a * 0.52).r('foreR', -0.17 - a * 0.45).r('armL', -a * 0.45, 0, 0.17 + a * 0.75).r('foreL', -0.28 - a * 0.65);
    coat(P, t * 3, 0.15); heart(P, t, 14, 0.18);
  };

  const downPose = (P, e, t) => {
    const b = sin(t * 3.7) * e;
    P.hips.set(0, -0.06 - e * 0.46 + b * 0.012, -e * 0.04);
    foot(P, 'L', ff.x * 1.3, ff.y, 0.08 + e * 0.42, 0, 0.2);
    foot(P, 'R', -ff.x * 1.2, ff.y + e * 0.05, -0.08 - e * 0.47, e * 1.15, -0.1);
    P.r('spine', 0.1 + e * 0.27 + b * 0.025).r('chest', 0.07 + e * 0.1 + b * 0.04, 0, e * 0.06).r('neck', e * 0.12).r('head', -0.1 + e * 0.35, e * 0.12, e * 0.14).r('jaw', 0.1 + e * 0.32 + b * 0.12);
    hand(P, 'R', [lerp(-0.58, -0.5, e), lerp(1.0, 0.45, e), lerp(0.05, 0.57, e)], [-1, 0, -0.55], [-0.3 * e, 0, 0]);
    P.r('armL', -e * 0.75, 0, 0.17 + e * 0.18).r('foreL', -0.28 - e * 0.45);
    coat(P, t, 0.03, -e * 0.1);
  };
  const weak = (P, t) => { downPose(P, smooth(t / 0.55), t); P.scale('core', 1.42 + Math.pow(Math.max(0, sin(t * 7)), 4) * 0.28); };
  const rise = (P, t) => { downPose(P, 1 - smoother(seg(t, 0.6, 2.4)), t * (1 - seg(t, 2, 2.4))); heart(P, t, 7, 0.14); };
  const collapse = (P, t) => {
    const k1 = smooth(seg(t, 0, 0.9)), k2 = smoother(seg(t, 1.4, 2.5)), j = sin(t * 34) * (1 - k2) * k1;
    downPose(P, k1, t * (1 - k2));
    P.hips.y -= k2 * 0.3; P.hips.z += k2 * 0.4;
    P.r('hips', k2 * 1.02, 0, k2 * 0.18 + j * 0.03).r('spine', 0.37 * k1 + k2 * 0.04 + j * 0.05).r('chest', 0.18 * k1 - k2 * 0.1, j * 0.1, 0).r('head', 0.25 * k1 - k2 * 0.4, k2 * 0.55 + j * 0.15, 0);
    foot(P, 'L', ff.x * 1.3, ff.y + k2 * 0.04, 0.5 - k2 * 0.55, k2 * 1.0, 0.2);
    P.r('armL', -0.75 * k1 - k2 * 1.3, 0, 0.35 + k2 * 0.35);
    P.scale('core', 1.4 + sin(t * 21) * 0.25 * (1 - k2));
  };

  return { idle: L(idle), walk: L(walk), charge: L(charge), slam: O(slam, 1.95), sweep: O(sweep, 1.55), roar: O(roar, 2.3), stagger: O(stagger, 0.95), weak: L(weak), rise: O(rise, 2.5), collapse: O(collapse, 2.7) };
}
export const MAGISTRATE_GAIT = { travel: 0.74, stance: 0.65 };

// ======================================================= MAGISTRATE, FORM III
const UP = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _a = new THREE.Vector3();
const T_ANGLE = [-2.35, -1.55, -0.85, 0.85, 1.55, 2.35];

export function colossusClips(rig) {
  const hl = rig.restOf('handL');
  const hand = (P, S, t, e) => { const s = S === 'L' ? 1 : -1; P.setIK(`arm${S}`, t, [s, 0.45, -0.75], e); };
  const rest = (S, dx = 0, dy = 0, dz = 0) => { const s = S === 'L' ? 1 : -1; return [s * (hl.x + dx), hl.y + dy, hl.z + dz]; };

  const tendrils = (P, t, p, mood = {}) => {
    for (let i = 0; i < TENDRILS; i++) {
      const a = T_ANGLE[i];
      const st = p.strikes?.[i] ?? -1; // 0..1 while this tendril attacks
      const raise = st >= 0 ? smoother(seg(st, 0, 0.55)) * (1 - smoother(seg(st, 0.6, 0.7))) : 0;
      const whip = st >= 0 ? smoother(seg(st, 0.6, 0.7)) * (1 - smooth(seg(st, 0.82, 1))) : 0;
      const aim = st >= 0 ? (p.aims?.[i] ?? 0) * smooth(seg(st, 0, 0.5)) * (1 - smooth(seg(st, 0.82, 1))) : 0;
      _a.set(cos(a), 0, -sin(a));
      for (let j = 0; j < TSEG; j++) {
        const idx = rig.index[`t${i}_${j}`];
        let lift = sin(t * (1.7 + (mood.fast || 0)) + j * 0.75 + i * 1.31) * 0.065 * (1 - raise) - (mood.up || 0) * (j < 3 ? 0.12 : -0.05);
        lift += raise * [-0.56, -0.4, -0.2, 0.08, 0.2, 0.28, 0.34][j] + whip * [0.1, 0.07, 0.015, -0.015, -0.015, -0.01, 0][j];
        lift += (mood.limp || 0) * [0.03, 0.02, 0, 0, 0, 0, 0][j];
        let yaw = sin(t * 1.13 + j * 0.55 + i * 2.2) * 0.12 * (1 - raise * 0.8) + (mood.curl || 0) * (i < 3 ? 0.4 : -0.4) * (j / TSEG);
        if (j === 0) yaw += aim;
        P.q[idx].setFromAxisAngle(_a, lift).premultiply(_q.setFromAxisAngle(UP, yaw));
      }
    }
  };
  const beat = (P, t, rate = 4.4, amp = 0.07, size = 1) => { const s = size * (1 + Math.pow(Math.max(0, sin(t * rate)), 5) * amp * 2); P.scale('heart', s, s, s); };
  const ribs = (P, open) => { P.r('ribL', 0, open * 1.35, -open * 0.12).r('ribR', 0, -open * 1.35, open * 0.12); };

  const body = (P, t) => {
    const b = sin(t * 1.5);
    P.r('spine', 0.04 + b * 0.025, sin(t * 0.53) * 0.08, sin(t * 0.71) * 0.035);
    P.r('chest', 0.02 - b * 0.03, sin(t * 0.53) * 0.07, 0);
    P.r('neck', 0.05 + sin(t * 0.9) * 0.05, sin(t * 0.37) * 0.2, 0).r('head', 0.05, sin(t * 0.61) * 0.18, sin(t * 0.43) * 0.14).r('jaw', 0.12 + Math.max(0, b) * 0.1);
  };

  const idle = (P, t, p) => {
    body(P, t);
    hand(P, 'L', rest('L', 0, Math.max(0, sin(t * 0.9)) * 0.07, 0), [-0.25, 0, 0]);
    hand(P, 'R', rest('R', 0, Math.max(0, sin(t * 0.9 + PI)) * 0.07, 0), [-0.25, 0, 0]);
    ribs(P, 0.04 + Math.max(0, sin(t * 1.5)) * 0.06);
    beat(P, t); tendrils(P, t, p);
  };

  const slamFor = (S) => (P, t, p) => {
    const s = S === 'L' ? 1 : -1, O2 = S === 'L' ? 'R' : 'L';
    const up = smoother(seg(t, 0, 0.9)), hit = smoother(seg(t, 1.05, 1.24)), rec = smooth(seg(t, 1.7, 2.4));
    body(P, t);
    const aimX = p.slamX ?? 0.45, aimZ = p.slamZ ?? 1.65;
    const a = rest(S), b = [s * 1.15, 3.25, -0.1], c = [aimX, 0.3, aimZ];
    const tg = [0, 1, 2].map((i) => lerp(lerp(lerp(a[i], b[i], up), c[i], hit), a[i], rec));
    const bend = hit * (1 - rec);
    P.r('spine', 0.04 - up * (1 - hit) * 0.16 + bend * 0.3, -s * (up * 0.2 - bend * 0.3) * (1 - rec), 0).r('chest', 0.02 + bend * 0.24 - up * (1 - hit) * 0.1, -s * (up * 0.18 - bend * 0.25) * (1 - rec), s * up * (1 - hit) * 0.14);
    P.r('head', -0.1 - bend * 0.15, 0, 0).r('jaw', 0.15 + up * (1 - rec) * 0.55);
    hand(P, S, tg, [lerp(lerp(-0.25, -2.2, up), -0.15, hit), 0, 0]);
    hand(P, O2, rest(O2, 0.06 * up, 0, 0), [-0.25, 0, 0]);
    ribs(P, 0.05); beat(P, t, 8); tendrils(P, t, p);
  };

  const cross = (P, t, p) => {
    const wind = smoother(seg(t, 0, 1.0)), cut = smoother(seg(t, 1.15, 1.55)), rec = smooth(seg(t, 1.9, 2.6));
    body(P, t);
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1;
      const a = rest(S), b = [s * 2.35, 1.35, 0.65], c = [-s * 0.28, S === 'L' ? 1.15 : 0.85, 1.72], m = [s * 1.5, 0.9, 1.9];
      const q = [0, 1, 2].map((i) => { const w = lerp(a[i], b[i], wind); return lerp((1 - cut) ** 2 * w + 2 * cut * (1 - cut) * m[i] + cut * cut * c[i], a[i], rec); });
      hand(P, S, q, [-0.4 - wind * 0.7, s * (0.8 * wind - 1.4 * cut) * (1 - rec), 0]);
    }
    P.r('spine', 0.04 - wind * 0.12 * (1 - cut) + cut * 0.2 * (1 - rec)).r('head', -0.1 - wind * 0.2 * (1 - rec)).r('jaw', 0.15 + wind * (1 - rec) * 0.6);
    ribs(P, wind * (1 - cut) * 0.2); beat(P, t, 9); tendrils(P, t, p, { up: wind * (1 - rec) * 0.6 });
  };

  const roar = (P, t, p) => {
    const e = env(clamp(t / 2.6), 0.24, 0.82), j = sin(t * 39) * e;
    body(P, t);
    P.r('spine', 0.04 - e * 0.18).r('chest', 0.02 - e * 0.22 + j * 0.012).r('neck', -e * 0.2).r('head', -e * 0.42 + j * 0.03, j * 0.05, j * 0.05).r('jaw', 0.12 + e * 0.8);
    hand(P, 'L', rest('L', e * 0.45, e * 1.35, -e * 0.15), [-0.25 - e, 0, e * 0.6]);
    hand(P, 'R', rest('R', e * 0.45, e * 1.35, -e * 0.15), [-0.25 - e, 0, -e * 0.6]);
    ribs(P, e * 0.42 + j * 0.03); beat(P, t, 12, 0.12, 1 + e * 0.15); tendrils(P, t * (1 + e), p, { up: e, fast: e * 2 });
  };

  const exposed = (P, t, p) => {
    const e = smooth(t / 0.8), b = sin(t * 3.3);
    P.r('spine', 0.04 + e * 0.17 + b * 0.02, sin(t * 0.8) * 0.05, 0).r('chest', 0.02 + e * 0.03 + b * 0.025).r('neck', e * 0.2).r('head', 0.05 + e * 0.35, sin(t * 0.7) * 0.2, e * 0.2).r('jaw', 0.2 + e * 0.35 + b * 0.1);
    hand(P, 'L', rest('L', e * 0.28, 0, -e * 0.2), [-0.25, 0, 0]);
    hand(P, 'R', rest('R', e * 0.28, 0, -e * 0.2), [-0.25, 0, 0]);
    ribs(P, e * (0.9 + b * 0.035));
    P.add('heart', 0, 0, 0); beat(P, t, 7.5, 0.13, 1 + e * 0.24);
    tendrils(P, t * 0.55, p, { limp: e });
  };

  const hurt = (P, t, p) => {
    const a = sin(PI * clamp(t / 0.55));
    idle(P, t + 3, p);
    P.r('chest', -a * 0.2, a * 0.15, 0).r('head', -a * 0.4, -a * 0.25, a * 0.2).r('jaw', 0.2 + a * 0.5);
    beat(P, t, 18, 0.2);
  };

  const death = (P, t, p) => {
    const k1 = smooth(seg(t, 0, 1.2)), k2 = smoother(seg(t, 2.2, 4.2)), j = sin(t * 33) * (1 - k2) * k1;
    P.r('spine', 0.04 - k1 * 0.2 + k2 * 0.78 + j * 0.05, j * 0.1, k2 * 0.1).r('chest', 0.02 - k1 * 0.2 + k2 * 0.55, j * 0.08, 0).r('neck', -k1 * 0.25 + k2 * 0.5).r('head', -k1 * 0.45 + k2 * 0.9, j * 0.2 + k2 * 0.4, 0).r('jaw', 0.3 + k1 * 0.55);
    hand(P, 'L', rest('L', k1 * 0.4 - k2 * 0.1, k1 * 1.3 * (1 - k2), k2 * 0.4), [-0.25 - k1 * (1 - k2), 0, 0]);
    hand(P, 'R', rest('R', k1 * 0.4 - k2 * 0.1, k1 * 1.3 * (1 - k2), k2 * 0.4), [-0.25 - k1 * (1 - k2), 0, 0]);
    ribs(P, k1 * 0.95 - k2 * 0.4);
    const h = Math.max(0.04, 1 + k1 * 0.4 + j * 0.2 - smooth(seg(t, 2.0, 2.35)) * 1.4); P.scale('heart', h, h, h);
    tendrils(P, t * (1 - k2 * 0.9), p, { up: k1 * (1 - k2) * 1.3, fast: 3 * (1 - k2), limp: k2, curl: k2 });
  };

  return { idle: L(idle), slamL: O(slamFor('L'), 2.4), slamR: O(slamFor('R'), 2.4), cross: O(cross, 2.6), roar: O(roar, 2.6), exposed: L(exposed), hurt: O(hurt, 0.55), death: O(death, 4.4) };
}
