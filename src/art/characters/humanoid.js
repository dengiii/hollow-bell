// Human body sculptor. Builds a fully skinned person from anatomical cross-sections,
// sculpts the face with displacement brushes, dresses it, paints a 512px texture
// atlas and binds everything to a 27-bone rig with IK chains.
import * as THREE from 'three';
import { loft, tube, slab, loop, ellipsoid, assemble, Part, paintRect } from '../loft.js';
import { Rig } from '../rig.js';
import { actorMaterial } from '../../engine/ps1.js';
import { makeCanvas, canvasTexture, css, shade, pixels, speckle, stain, blood, rgb } from '../textures.js';
import { rng, lerp, clamp, fbm } from '../../core/util.js';

export const ATLAS = {
  face: [0, 0, 0.5, 0.5], torso: [0.5, 0, 0.5, 0.5], legs: [0, 0.5, 0.375, 0.5], arms: [0.375, 0.5, 0.25, 0.5],
  hands: [0.625, 0.5, 0.125, 0.25], hair: [0.625, 0.75, 0.125, 0.25], boots: [0.75, 0.5, 0.25, 0.25], acc: [0.75, 0.75, 0.25, 0.25],
};
export const SW = { skin: 0, leather: 1, steel: 2, brass: 3, dgray: 4, brown: 5, accent: 6, red: 7, white: 8, navy: 9, charcoal: 10, gore: 11, bone: 12, teeth: 13, glass: 14, custom: 15 };
export const swatch = (i) => [0.75 + (i % 4) * 0.0625 + 0.008, 0.75 + Math.floor(i / 4) * 0.0625 + 0.008, 0.0465, 0.0465];

// Head profile: [height above chin, half width, front depth, back depth, centre z]
const HEAD = [
  [-0.004, 0.022, 0.040, 0.018, 0.030], [0.012, 0.043, 0.064, 0.030, 0.026], [0.032, 0.056, 0.078, 0.052, 0.016],
  [0.052, 0.064, 0.086, 0.068, 0.008], [0.072, 0.070, 0.089, 0.080, 0.004], [0.092, 0.074, 0.089, 0.090, 0],
  [0.112, 0.076, 0.087, 0.097, 0], [0.132, 0.078, 0.092, 0.101, 0], [0.154, 0.078, 0.090, 0.102, 0],
  [0.176, 0.074, 0.081, 0.098, -0.002], [0.196, 0.064, 0.065, 0.087, -0.004], [0.212, 0.047, 0.044, 0.067, -0.006],
  [0.222, 0.022, 0.020, 0.036, -0.008],
];
const HEAD_DROP = 0.015;
const HEAD_N = 2.15, HY0 = HEAD[0][0], HY1 = HEAD[HEAD.length - 1][0];
const headRow = (y) => {
  let i = 0; while (i < HEAD.length - 2 && HEAD[i + 1][0] < y) i++;
  const a = HEAD[i], b = HEAD[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]));
  return a.map((v, k) => lerp(v, b[k], t));
};
/** Texture coordinate of a point on the front of the head, in face-rect space. */
export function headUV(x, y, wk = 1) {
  const r = headRow(y)[1] * wk;
  const th = Math.acos(clamp(Math.sign(x) * Math.pow(Math.min(1, Math.abs(x) / r), HEAD_N / 2), -1, 1));
  return [1 + (-Math.PI / 2 - th) / (Math.PI * 2), (y - HY0) / (HY1 - HY0)];
}

export function humanoidDefs(P) {
  const sx = 0.176 * P.shoulder, lx = 0.092 * P.hip;
  const d = [
    ['root', null, [0, 0, 0]], ['hips', 'root', [0, 0.95, 0]], ['spine', 'hips', [0, 1.07, -0.012]], ['chest', 'spine', [0, 1.23, -0.015]],
    ['neck', 'chest', [0, 1.47, -0.006]], ['head', 'neck', [0, 1.54, 0.006]], ['jaw', 'head', [0, 1.59, 0.0]],
    ['satchel', 'hips', [0.17 * P.hip, 1.02, -0.02]],
  ];
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    d.push([`clav${S}`, 'chest', [0.035 * s, 1.43, -0.008]], [`arm${S}`, `clav${S}`, [sx * s, 1.425, -0.016]],
      [`fore${S}`, `arm${S}`, [(sx + 0.032) * s, 1.14, -0.03]], [`hand${S}`, `fore${S}`, [(sx + 0.055) * s, 0.885, -0.006]],
      [`thigh${S}`, 'hips', [lx * s, 0.925, 0]], [`shin${S}`, `thigh${S}`, [(lx + 0.006) * s, 0.505, 0.012]],
      [`foot${S}`, `shin${S}`, [(lx + 0.012) * s, 0.085, -0.012]], [`toe${S}`, `foot${S}`, [(lx + 0.014) * s, 0.03, 0.11]]);
  }
  return d;
}

export const HUMAN_CHAINS = {
  armL: { upper: 'armL', lower: 'foreL', end: 'handL', hint: [0, 0, -1] },
  armR: { upper: 'armR', lower: 'foreR', end: 'handR', hint: [0, 0, -1] },
  legL: { upper: 'thighL', lower: 'shinL', end: 'footL', hint: [0, 0, 1] },
  legR: { upper: 'thighR', lower: 'shinR', end: 'footR', hint: [0, 0, 1] },
};

const W = (o) => o;

// ------------------------------------------------------------------ body parts
function torsoPart(P, o = {}) {
  const f = P.female, k = o.puff ?? 1;
  const rows = [
    [o.hem ?? 0.945, 0.152 * P.hip, 0.097, 0.108, W({ hips: 1 })],
    [1.0, 0.141 * P.waist, 0.092 + P.belly * 0.6, 0.096, W({ hips: 0.65, spine: 0.35 })],
    [1.07, (f ? 0.117 : 0.131) * P.waist, 0.09 + P.belly, 0.087, W({ spine: 1 })],
    [1.15, (f ? 0.126 : 0.144) * P.waist, 0.097 + P.belly * 0.55, 0.092, W({ spine: 0.55, chest: 0.45 })],
    [1.23, (f ? 0.14 : 0.163) * P.chest, f ? 0.106 : 0.111, 0.103, W({ chest: 1 })],
    [1.31, (f ? 0.149 : 0.176) * P.chest, f ? 0.112 : 0.118, 0.11, W({ chest: 1 })],
    [1.38, (f ? 0.153 : 0.182) * P.chest, f ? 0.096 : 0.106, 0.107, W({ chest: 1 })],
    [1.43, (f ? 0.146 : 0.172) * P.shoulder, 0.078, 0.09, W({ chest: 1 })],
    [1.468, 0.108 * P.shoulder, 0.062, 0.07, W({ chest: 0.85, neck: 0.15 })],
    [1.495, 0.06, 0.05, 0.055, W({ chest: 0.5, neck: 0.5 })],
  ];
  const t = loft(rows.map(([y, rx, rz, rb, w]) => ({ c: [0, y, -0.008], rx: rx * k, rz: rz * k, rb: rb * k, w, v: clamp((y - 0.93) / 0.57) })), { seg: 28, sub: 2, n: 2.35, axis: [0, 1, 0], rect: ATLAS.torso, capStart: o.open ? 'none' : 'round', capEnd: 'flat' });
  const b = [
    { at: [0, 1.25, -0.115 * k], r: [0.014, 0.2, 0.04], d: [0, 0, 0.012] },
    { at: [0.075 * P.chest, 1.33, -0.105 * k], r: [0.07, 0.08, 0.05], d: [0, 0, -0.012], mirror: true },
    { at: [0, 1.17, 0.1 * k], r: [0.012, 0.1, 0.04], d: [0, 0, -0.004] },
  ];
  if (f) b.push({ at: [0.062, 1.29, 0.1 * k], r: [0.062, 0.062, 0.07], d: [0.003, -0.004, 0.022], mirror: true });
  else b.push({ at: [0.075, 1.33, 0.11 * k], r: [0.08, 0.062, 0.06], d: [0, 0, 0.011 * P.chest], mirror: true });
  t.sculpt(b);
  if (o.wrinkle ?? true) t.inflate((p) => (p[1] < 1.22 && p[1] > 0.98 ? Math.sin(p[1] * 150 + p[0] * 31) * 0.0022 : 0) + (fbm(p[0] * 28 + 5, p[1] * 28 + p[2] * 20, 7, 3) - 0.5) * 0.006);
  return t;
}

function pelvisPart(P) {
  const rows = [[0.842, 0.062, 0.058, 0.068], [0.875, 0.128, 0.082, 0.108], [0.935, 0.148, 0.092, 0.11], [1.0, 0.137, 0.088, 0.096], [1.05, 0.128, 0.086, 0.086]];
  const p = loft(rows.map(([y, rx, rz, rb], i) => ({ c: [0, y, -0.006], rx: rx * (i < 3 ? P.hip : P.waist), rz: rz + (i > 2 ? P.belly * 0.6 : 0), rb, w: y > 1.02 ? { hips: 0.6, spine: 0.4 } : { hips: 1 }, v: clamp((y - 0.085) / 0.875) })), { seg: 24, sub: 2, n: 2.3, axis: [0, 1, 0], rect: ATLAS.legs, capEnd: 'flat' });
  p.sculpt([{ at: [0.065, 0.91, -0.105], r: [0.075, 0.075, 0.06], d: [0, -0.002, -0.016], mirror: true }, { at: [0, 0.9, -0.11], r: [0.014, 0.07, 0.05], d: [0, 0, 0.014] }]);
  return p;
}

function legPart(P, o = {}) {
  const lx = 0.092 * P.hip, k = P.leg * (o.baggy ?? 1);
  const rows = [
    [0.095, lx + 0.012, -0.012, 0.045, 0.047, 0.05, { shinL: 0.65, footL: 0.35 }],
    [0.15, lx + 0.011, -0.013, 0.052 * (o.blouse ?? 0.92), 0.052 * (o.blouse ?? 0.92), 0.056 * (o.blouse ?? 0.92), { shinL: 1 }],
    [0.2, lx + 0.01, -0.014, 0.05, 0.048, 0.058, { shinL: 1 }],
    [0.33, lx + 0.008, -0.012, 0.061, 0.054, 0.074, { shinL: 1 }],
    [0.45, lx + 0.006, 0.004, 0.056, 0.058, 0.056, { shinL: 0.78, thighL: 0.22 }],
    [0.505, lx + 0.006, 0.012, 0.059, 0.064, 0.055, { shinL: 0.5, thighL: 0.5 }],
    [0.565, lx + 0.005, 0.007, 0.062, 0.063, 0.06, { thighL: 0.8, shinL: 0.2 }],
    [0.71, lx + 0.003, 0.003, 0.074, 0.075, 0.078, { thighL: 1 }],
    [0.85, lx, 0, 0.086, 0.086, 0.092, { thighL: 0.85, hips: 0.15 }],
    [0.95, lx - 0.012, -0.004, 0.07, 0.072, 0.084, { thighL: 0.42, hips: 0.58 }],
  ];
  const p = loft(rows.map(([y, x, z, rx, rz, rb, w]) => ({ c: [x, y, z], rx: rx * k, rz: rz * k, rb: rb * k, w, v: clamp((y - 0.085) / 0.875) })), { seg: 18, sub: 2, n: 2.15, rect: ATLAS.legs, capEnd: 'flat', capStart: 'flat' });
  p.inflate((q) => {
    let d = (fbm(q[0] * 34, q[1] * 34 + q[2] * 21, 13, 3) - 0.5) * 0.006;
    if (Math.abs(q[1] - 0.5) < 0.075) d += Math.sin(q[1] * 260 + q[0] * 90) * 0.0024;
    if (q[1] < 0.22) d += Math.sin(q[1] * 230 + q[2] * 80) * 0.0027;
    return d;
  });
  p.sculpt([{ at: [lx + 0.006, 0.505, 0.075], r: [0.035, 0.04, 0.03], d: [0, 0, 0.006] }]);
  return p;
}

function armPart(P, o = {}) {
  const sx = 0.176 * P.shoulder, k = P.arm * (o.baggy ?? 1);
  const S = [sx, 1.425, -0.016], E = [sx + 0.032, 1.14, -0.03], H = [sx + 0.055, 0.885, -0.006];
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rows = [
    [mix(E, H, 1.0), 0.029, 0.026, { foreL: 0.65, handL: 0.35 }],
    [mix(E, H, 0.86), o.cuff ?? 0.031, o.cuff ? o.cuff * 0.93 : 0.029, { foreL: 1 }],
    [mix(E, H, 0.6), 0.038, 0.037, { foreL: 1 }],
    [mix(E, H, 0.24), 0.046, 0.045, { foreL: 0.82, armL: 0.18 }],
    [E, 0.041, 0.043, { foreL: 0.5, armL: 0.5 }],
    [mix(S, E, 0.78), 0.043, 0.044, { armL: 0.82, foreL: 0.18 }],
    [mix(S, E, 0.52), 0.05, 0.053, { armL: 1 }],
    [mix(S, E, 0.26), 0.052, 0.054, { armL: 1 }],
    [[sx + 0.002, 1.398, -0.016], 0.055, 0.058, { armL: 0.82, clavL: 0.18 }],
    [[sx - 0.04, 1.428, -0.015], 0.036, 0.048, { armL: 0.38, clavL: 0.42, chest: 0.2 }],
  ];
  const p = loft(rows.map(([c, rx, rz, w], i) => ({ c, rx: rx * k, rz: rz * k, w, v: i / (rows.length - 1) })), { seg: 16, sub: 2, rect: ATLAS.arms, capStart: 'flat', capEnd: 'round' });
  p.inflate((q) => {
    let d = (fbm(q[0] * 40, q[1] * 40 + q[2] * 30, 31, 3) - 0.5) * 0.0045;
    if (Math.abs(q[1] - 1.14) < 0.055) d += Math.sin(q[1] * 340 + q[2] * 120) * 0.0022;
    return d * (o.sleeve === false ? 0.25 : 1);
  });
  if (o.sleeve === false) p.sculpt([{ at: [sx + 0.02, 1.27, 0.03], r: [0.05, 0.07, 0.05], d: [0, 0, 0.007] }]);
  return p;
}

function handParts(P, o = {}) {
  const sx = 0.176 * P.shoulder + 0.055, y = 0.888, z = -0.006, k = P.female ? 0.9 : 1.03;
  const out = [];
  const rows = [[0, 0.019, 0.027], [-0.022, 0.019, 0.037], [-0.052, 0.018, 0.042], [-0.08, 0.013, 0.039]];
  out.push(loft(rows.map(([dy, rx, rz]) => ({ c: [sx, y + dy * k, z], rx: rx * k, rz: rz * k })).reverse(), { seg: 12, n: 2.6, rect: ATLAS.hands, w: { handL: 1 } }));
  const fz = [0.027, 0.0093, -0.0085, -0.026], fl = [0.94, 1.04, 0.98, 0.8];
  for (let i = 0; i < 4; i++) {
    const L = fl[i] * k, bz = z + fz[i] * k, by = y - 0.076 * k;
    const pts = [[sx + 0.001, by, bz], [sx - 0.003, by - 0.03 * L, bz + 0.001], [sx - 0.013, by - 0.05 * L, bz + 0.001], [sx - 0.027, by - 0.055 * L, bz]];
    out.push(tube(pts, [0.0097 * k, 0.0094 * k, 0.0086 * k, 0.0066 * k], { seg: 6, sub: 2, rect: ATLAS.hands, w: { handL: 1 } }));
  }
  out.push(tube([[sx - 0.002, y - 0.018, z + 0.026], [sx - 0.012, y - 0.045, z + 0.047], [sx - 0.022, y - 0.068, z + 0.05], [sx - 0.029, y - 0.082, z + 0.045]], [0.017 * k, 0.012 * k, 0.0105 * k, 0.0075 * k], { seg: 7, sub: 2, rect: ATLAS.hands, w: { handL: 1 } }));
  return out;
}

function bootParts(P, o = {}) {
  const x = 0.092 * P.hip + 0.013, shoe = o.type === 'shoe';
  const rows = [[-0.078, 0.05, 0.026, 0.028, 0.036], [-0.056, 0.058, 0.047, 0.047, 0.046], [-0.012, 0.062, 0.05, shoe ? 0.034 : 0.058, 0.05], [0.04, 0.05, 0.05, 0.042, 0.04], [0.095, 0.039, 0.053, 0.03, 0.031], [0.14, 0.035, 0.048, 0.026, 0.027], [0.172, 0.033, 0.027, 0.016, 0.02]];
  const foot = loft(rows.map(([z, y, rx, up, dn], i) => ({ c: [x, y, z - 0.008], rx: rx * (shoe ? 0.94 : 1.04), rz: up, rb: dn, w: z < 0.06 ? { footL: 1 } : z < 0.12 ? { footL: 0.5, toeL: 0.5 } : { toeL: 1 }, v: i / 6 })), { seg: 16, sub: 2, n: 2.4, front: [0, 1, 0], rect: ATLAS.boots });
  const sole = loft(rows.map(([z, , rx], i) => ({ c: [x, 0.0135, z - 0.008], rx: rx * (shoe ? 1.0 : 1.12) + 0.002, rz: 0.0135, w: z < 0.06 ? { footL: 1 } : z < 0.12 ? { footL: 0.5, toeL: 0.5 } : { toeL: 1 }, v: i / 6 })), { seg: 16, sub: 2, n: 5, front: [0, 1, 0], rect: swatch(SW.leather), caps: 'flat' });
  const out = [foot, sole];
  if (!shoe) {
    out.push(loft([[0.055, 0.05, 0.056, 0.058, { footL: 1 }], [0.11, 0.052, 0.055, 0.061, { footL: 0.65, shinL: 0.35 }], [0.165, 0.056, 0.058, 0.064, { shinL: 0.9, footL: 0.1 }], [0.215, 0.059, 0.06, 0.066, { shinL: 1 }]].map(([y, rx, rz, rb, w], i) => ({ c: [x, y, -0.014], rx: rx * P.leg, rz: rz * P.leg, rb: rb * P.leg, w, v: i / 3 })), { seg: 16, sub: 2, rect: ATLAS.boots, capStart: 'flat', capEnd: 'none' }));
    out.push(loop((t) => [x + Math.cos(t * 6.283) * 0.06 * P.leg, 0.214, -0.014 + Math.sin(t * 6.283) * 0.064 * P.leg], 0.0065, { rect: swatch(SW.leather), w: { shinL: 1 }, steps: 18 }));
    for (let i = 0; i < 4; i++) { const yy = 0.088 + i * 0.03, zz = 0.043 - i * 0.002 - (i === 0 ? -0.004 : 0); out.push(tube([[x - 0.024, yy - 0.006, zz - 0.008], [x, yy + 0.006, zz + 0.006], [x + 0.024, yy - 0.006, zz - 0.008]], 0.0033, { seg: 5, rect: swatch(SW.dgray), w: { shinL: 0.5, footL: 0.5 } })); }
  }
  return out;
}

const both = (part) => { const list = Array.isArray(part) ? part : [part]; return [...list, ...list.map((p) => p.mirrored())]; };

function neckPart(P) {
  const k = P.female ? 0.86 : 1.04;
  const p = loft([[1.452, 0.062, 0.056, 0.06, { chest: 0.8, neck: 0.2 }, 0], [1.49, 0.05, 0.047, 0.052, { neck: 0.8, chest: 0.2 }, 0.004], [1.535, 0.047, 0.047, 0.05, { neck: 1 }, 0.006], [1.585, 0.047, 0.046, 0.05, { neck: 0.35, head: 0.65 }, 0.004], [1.615, 0.04, 0.036, 0.046, { head: 1 }, 0]].map(([y, rx, rz, rb, w, zc], i) => ({ c: [0, y, zc - 0.012], rx: rx * k, rz: rz * k, rb: rb * k, w, v: i / 4 })), { seg: 16, sub: 2, axis: [0, 1, 0], rect: swatch(SW.skin), caps: 'flat' });
  p.sculpt([{ at: [0.028, 1.52, 0.025], r: [0.014, 0.06, 0.03], d: [0.002, 0, 0.004], mirror: true }, { at: [0, 1.53, 0.04], r: [0.012, 0.014, 0.02], d: [0, 0, P.female ? 0 : 0.006] }]);
  return p;
}

// ------------------------------------------------------------------------ head
export function headParts(P, face = {}) {
  const base = 1.553, zo = 0.0;
  const wk = (face.width ?? (P.female ? 0.96 : 1)) * 1.045;
  const jawW = face.jaw ?? (P.female ? 0.3 : 1.1), chin = face.chin ?? (P.female ? 0.7 : 1.15), brow = face.brow ?? (P.female ? 0.55 : 1.1), lip = face.lip ?? (P.female ? 1.2 : 0.75), hollow = face.hollow ?? 0.5, nose = face.nose ?? (P.female ? 0.85 : 1.05);
  const w = (y) => (y < 0.05 ? { head: 0.15, jaw: 0.85 } : y < 0.062 ? { head: 0.6, jaw: 0.4 } : { head: 1 });
  const skull = loft(HEAD.map(([y, rx, rz, rb, zc]) => ({ c: [0, base + y, zc + zo], rx: rx * wk * (y < 0.06 && P.female ? 0.93 : 1), rz, rb, w: { head: 1 }, v: (y - HY0) / (HY1 - HY0) })), { seg: 36, sub: 3, n: HEAD_N, axis: [0, 1, 0], rect: ATLAS.face, capStart: 'flat', capEnd: 'round' });
  skull.weights((p, cur) => (p[2] > -0.005 ? w(p[1] - base) : cur));
  const B = (x, y, z, r, d, mirror) => ({ at: [x, base + y, z], r, d, mirror });
  skull.sculpt([
    B(0.030, 0.112, 0.090, [0.023, 0.0155, 0.032], [0, 0, -0.0095], true),
    B(0.030, 0.1195, 0.086, [0.020, 0.0058, 0.022], [0, -0.0006, 0.0048], true),
    B(0.030, 0.1030, 0.085, [0.018, 0.0052, 0.022], [0, 0, 0.0026], true),
    B(0.033, 0.133, 0.090, [0.034, 0.0115, 0.032], [0, 0.0012, 0.0066 * brow], true),
    B(0, 0.128, 0.093, [0.011, 0.012, 0.02], [0, 0, -0.0022]),
    B(0.053, 0.090, 0.062, [0.028, 0.022, 0.032], [0.0042, 0, 0.0045], true),
    B(0.049, 0.054, 0.064, [0.026, 0.024, 0.03], [-0.0044 * hollow, 0, -0.0045 * hollow], true),
    B(0.077, 0.142, 0.035, [0.032, 0.032, 0.036], [-0.0045, 0, 0], true),
    B(0.056, 0.032, 0.014, [0.03, 0.025, 0.035], [0.0048 * jawW, -0.001, 0], true),
    B(0, 0.012, 0.088, [0.026, 0.017, 0.028], [0, -0.002, 0.0052 * chin]),
    B(0, 0.0545, 0.095, [0.028, 0.0044, 0.028], [0, 0, -0.0062]),
    B(0, 0.0622, 0.093, [0.022, 0.0063, 0.024], [0, 0, 0.0048 * lip]),
    B(0, 0.0462, 0.091, [0.019, 0.0068, 0.024], [0, 0, 0.0055 * lip]),
    B(0, 0.031, 0.089, [0.019, 0.0075, 0.022], [0, 0, -0.0032]),
    B(0, 0.071, 0.095, [0.0042, 0.0085, 0.012], [0, 0, -0.0016]),
    B(0, 0.100, 0.093, [0.0105, 0.03, 0.02], [0, 0, 0.0055]),
    ...(face.sculpt || []).map((b) => ({ ...b, at: [b.at[0], base + b.at[1], b.at[2]] })),
  ]);
  const nw = nose;
  const noseP = loft([[0.124, 0.083, 0.0042, 0.003], [0.108, 0.0915, 0.0052, 0.0048], [0.095, 0.0985, 0.0064, 0.0068], [0.0858, 0.1052, 0.0104, 0.0084], [0.0793, 0.1008, 0.0112, 0.0052], [0.0765, 0.091, 0.0078, 0.0028]].map(([y, z, rx, rz]) => ({ c: [0, base + y, 0.0885 + (z - 0.0885) * nw], rx: rx * nw, rz: rz * nw, rb: 0.014, w: { head: 1 } })), { seg: 12, sub: 2, rect: ATLAS.face, caps: 'flat' });
  noseP.sculpt([{ at: [0.0085, base + 0.081, 0.1], r: 0.0075, n: 0.0022, mirror: true }]);
  noseP.uv = noseP.pos.map((p) => headUV(p[0], p[1] - base, wk));
  const parts = [skull, noseP];
  // ears
  const ear = loft([[0.071, 0.0035, 0.007, 0.001], [0.084, 0.0052, 0.0122, -0.001], [0.101, 0.006, 0.0158, -0.004], [0.117, 0.0056, 0.0166, -0.007], [0.128, 0.0036, 0.0088, -0.009]].map(([y, rx, rz, z]) => ({ c: [0.0755 * wk + (y - 0.1) * 0.06, base + y, z - 0.002], rx, rz, w: { head: 1 } })), { seg: 12, sub: 2, rect: swatch(SW.skin), n: 2.4 });
  ear.sculpt([{ at: [0.082 * wk, base + 0.1, 0.0], r: [0.012, 0.016, 0.009], d: [-0.0042, 0, 0] }]);
  parts.push(...both(ear));
  skull.base = base; skull.wk = wk;
  return parts;
}

/** Teeth rows and a dark mouth cavity, for open-jawed things. */
export function mouthParts() {
  const base = 1.553, out = [];
  out.push(ellipsoid([0, base + 0.047, 0.064], 0.024, 0.012, 0.018, { rect: swatch(SW.gore), w: { head: 0.5, jaw: 0.5 } }));
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.17, x = Math.sin(a) * 0.027, z = 0.062 + Math.cos(a) * 0.0285;
    out.push(tube([[x, base + 0.0625, z], [x, base + 0.0545 - (i % 3 === 0 ? 0.002 : 0), z + 0.0005]], [0.0026, 0.0015], { seg: 4, rect: swatch(SW.teeth), w: { head: 1 } }));
    out.push(tube([[x * 0.95, base + 0.0435, z - 0.002], [x * 0.95, base + 0.0505, z - 0.0015]], [0.0024, 0.0013], { seg: 4, rect: swatch(SW.teeth), w: { jaw: 1 } }));
  }
  return out;
}

const hairline = (a) => (a < 0.55 ? 0.176 : a < 0.95 ? lerp(0.176, 0.163, (a - 0.55) / 0.4) : a < 1.4 ? lerp(0.163, 0.124, (a - 0.95) / 0.45) : a < 2.1 ? lerp(0.124, 0.07, (a - 1.4) / 0.7) : 0.05);

/** A scalp shell that follows the skull, cut along a hairline. */
function hairCap(skull, thick, o = {}) {
  const base = skull.base, p = new Part(ATLAS.hair);
  skull.computeNormals();
  const map = new Map();
  const line = (q) => { const a = Math.abs(Math.atan2(q[0], q[2])); return (o.line ? o.line(a) : hairline(a)) + (fbm(a * 9, q[0] * 40, 3, 2) - 0.5) * (o.ragged ?? 0.012); };
  const keep = skull.pos.map((q) => q[1] - base >= line(q) - 0.006);
  const vert = (i) => {
    if (map.has(i)) return map.get(i);
    const q = skull.pos[i], n = skull.nrm[i], y = q[1] - base, th = line(q);
    const edge = clamp((y - th + 0.006) / 0.022);
    const a = Math.atan2(q[0], q[2]);
    const t = thick * edge * (1 + Math.sin(a * 29 + y * 90) * 0.16 + (fbm(a * 14, y * 70, 9, 2) - 0.5) * (o.mess ?? 0.4)) + 0.0014;
    const r = p.add([q[0] + n[0] * t, Math.max(q[1], base + th) + n[1] * t, q[2] + n[2] * t], (a / 6.283 + 0.5), clamp(y / 0.23), { head: 1 });
    map.set(i, r); return r;
  };
  for (let i = 0; i < skull.idx.length; i += 3) {
    const t = [skull.idx[i], skull.idx[i + 1], skull.idx[i + 2]];
    if (t.filter((k) => keep[k]).length >= 2) {
      const [a, b, c] = t.map(vert);
      // skip triangles spanning the texture seam
      const us = [p.uv[a][0], p.uv[b][0], p.uv[c][0]];
      if (Math.max(...us) - Math.min(...us) < 0.5) p.idx.push(a, b, c);
      else { const fix = [a, b, c].map((k) => (p.uv[k][0] < 0.5 ? p.add(p.pos[k], p.uv[k][0] + 1, p.uv[k][1], p.w[k]) : k)); p.idx.push(...fix); }
    }
  }
  return p;
}

const strand = (pts, r, flat = 0.34, w = { head: 1 }) => loft(pts.map((c, i) => { const k = i === 0 ? 0.7 : i === pts.length - 1 ? 0.1 : 1 - (i / pts.length) * 0.35; return { c, rx: r * k, rz: r * flat * k, w }; }), { seg: 7, sub: 3, rect: ATLAS.hair, caps: 'flat' });

export function hairParts(style, skull) {
  const b = skull.base, y = (v) => b + v, out = [];
  if (style === 'none') return out;
  if (style === 'buzz') { out.push(hairCap(skull, 0.0034, { ragged: 0.006, mess: 0.25 })); return out; }
  if (style === 'patchy') {
    const c = hairCap(skull, 0.0045, { ragged: 0.035, mess: 1.5 });
    const keepIdx = [];
    for (let i = 0; i < c.idx.length; i += 3) { const q = c.pos[c.idx[i]]; if (fbm(q[0] * 46, q[1] * 46 + q[2] * 33, 21, 3) > 0.44) keepIdx.push(c.idx[i], c.idx[i + 1], c.idx[i + 2]); }
    c.idx = keepIdx; out.push(c);
    const R = rng(5);
    for (let i = 0; i < 9; i++) { const a = R.range(-2.8, 2.8); const sx = Math.sin(a) * 0.072, sz = Math.cos(a) * 0.075 - 0.012; out.push(strand([[sx * 0.7, y(0.21), sz * 0.7], [sx * 1.13, y(0.17), sz * 1.12], [sx * 1.22, y(0.1 - R() * 0.05), sz * 1.18]], 0.008 + R() * 0.007)); }
    return out;
  }
  if (style === 'bob') {
    // asymmetric short bob with side-swept fringe
    out.push(hairCap(skull, 0.0105, { line: (a) => (a < 0.6 ? 0.172 : a < 1.25 ? lerp(0.172, 0.12, (a - 0.6) / 0.65) : a < 2 ? lerp(0.12, 0.075, (a - 1.25) / 0.75) : 0.058), mess: 0.25, ragged: 0.006 }));
    const rows = [[0.022, 0.083, 0.062, 0.083], [0.045, 0.094, 0.074, 0.102], [0.085, 0.101, 0.09, 0.119], [0.135, 0.1, 0.096, 0.122], [0.18, 0.09, 0.088, 0.112], [0.213, 0.064, 0.062, 0.086], [0.234, 0.026, 0.028, 0.04]];
    const curtain = loft(rows.map(([h, rx, rz, rb], i) => ({ c: [0, y(h), -0.01], rx, rz, rb, w: { head: 1 }, v: i / 6 })), { seg: 40, sub: 3, axis: [0, 1, 0], rect: ATLAS.hair, caps: 'none', gap: (v) => (v < 0.6 ? 0.2 - v * 0.03 : Math.max(0.02, 0.182 - (v - 0.6) * 0.6)) });
    curtain.warp((p) => { if (p[0] < 0 && p[1] < y(0.07)) p[1] -= 0.018 * Math.min(1, -p[0] / 0.06); });
    curtain.inflate((p) => { const a = Math.atan2(p[0], p[2]); return Math.sin(a * 26 + p[1] * 60) * 0.0022 + Math.sin(a * 11) * 0.0016; });
    out.push(curtain);
    out.push(strand([[0.028, y(0.222), 0.02], [0.005, y(0.206), 0.076], [-0.036, y(0.178), 0.094], [-0.066, y(0.147), 0.076], [-0.081, y(0.108), 0.05]], 0.024, 0.25));
    out.push(strand([[0.03, y(0.22), 0.03], [0.016, y(0.194), 0.088], [-0.014, y(0.171), 0.1], [-0.047, y(0.15), 0.091]], 0.014, 0.25));
    out.push(strand([[0.033, y(0.221), 0.015], [0.061, y(0.19), 0.067], [0.079, y(0.147), 0.06], [0.084, y(0.095), 0.045], [0.076, y(0.055), 0.048]], 0.017, 0.28));
    return out;
  }
  if (style === 'slick') {
    const c = hairCap(skull, 0.0085, { line: (a) => (a < 0.45 ? 0.188 : a < 0.85 ? 0.193 - (a - 0.45) * 0.02 : hairline(a)), mess: 0.15, ragged: 0.005 });
    c.sculpt([{ at: [0, y(0.21), 0.04], r: [0.07, 0.05, 0.08], d: [0, 0.011, -0.004] }]); out.push(c);
    for (let i = -3; i <= 3; i++) out.push(strand([[i * 0.015, y(0.19), 0.082 - Math.abs(i) * 0.006], [i * 0.019, y(0.236 - Math.abs(i) * 0.006), 0.02], [i * 0.021, y(0.205 - Math.abs(i) * 0.006), -0.076], [i * 0.019, y(0.12), -0.113]], 0.0085, 0.3));
    return out;
  }
  if (style === 'bun') {
    out.push(hairCap(skull, 0.008, { mess: 0.5 }));
    const bun = ellipsoid([0, y(0.12), -0.125], 0.045, 0.042, 0.036, { rect: ATLAS.hair, w: { head: 1 } });
    bun.inflate((q) => Math.sin(q[0] * 260 + q[1] * 170) * 0.0035); out.push(bun);
    for (let i = 0; i < 4; i++) out.push(strand([[0.06 - i * 0.04, y(0.19), 0.06], [0.08 - i * 0.05, y(0.12), 0.075 - i * 0.002], [0.082 - i * 0.052, y(0.05), 0.055]], 0.006));
    return out;
  }
  // 'short' parted crop
  out.push(hairCap(skull, 0.0095, { mess: 0.65 }));
  for (let i = 0; i < 6; i++) { const x = -0.05 + i * 0.019; out.push(strand([[x + 0.012, y(0.222), -0.01], [x, y(0.208), 0.063], [x - 0.016, y(0.176 + Math.abs(x) * 0.1), 0.092 - Math.abs(x) * 0.2]], 0.012, 0.3)); }
  return out;
}

export function mustacheParts(base = 1.553) {
  return [strand([[0, base + 0.0695, 0.103], [0.016, base + 0.0665, 0.1015], [0.031, base + 0.054, 0.09]], 0.0075, 0.55), strand([[0, base + 0.0695, 0.103], [-0.016, base + 0.0665, 0.1015], [-0.031, base + 0.054, 0.09]], 0.0075, 0.55)];
}

export function glassesParts(base = 1.553) {
  const out = [];
  for (const s of [1, -1]) {
    out.push(loop((t) => [s * 0.031 + Math.cos(t * 6.283) * 0.0205, base + 0.112 + Math.sin(t * 6.283) * 0.0145, 0.1065 - Math.abs(Math.cos(t * 6.283)) * 0.002], 0.0017, { rect: swatch(SW.steel), w: { head: 1 }, steps: 18, seg: 5, front: [0, 0, 1] }));
    out.push(tube([[s * 0.051, base + 0.118, 0.103], [s * 0.077, base + 0.12, 0.072], [s * 0.084, base + 0.119, 0.002], [s * 0.081, base + 0.094, -0.022]], 0.0016, { seg: 4, sub: 2, rect: swatch(SW.steel), w: { head: 1 } }));
  }
  out.push(tube([[-0.011, base + 0.117, 0.108], [0, base + 0.121, 0.111], [0.011, base + 0.117, 0.108]], 0.0016, { seg: 4, rect: swatch(SW.steel), w: { head: 1 } }));
  return out;
}

// ----------------------------------------------------------------- face paint
export function paintFace(ctx, w, h, o) {
  const R = rng(o.seed ?? 3), wk = o.width ?? 1;
  const P = (x, y) => { const [u, v] = headUV(x, y, wk); return [u * w, (1 - v) * h]; };
  const sx = (m) => (m / (6.283 * 0.076 * wk)) * w, sy = (m) => (m / (HY1 - HY0)) * h;
  const [r, g, b] = rgb(o.skin);
  pixels2(ctx, w, h, (u, v) => { const n = fbm(u * 18, v * 18, o.seed ?? 3, 4) - 0.5, m = fbm(u * 70, v * 70, 8, 2) - 0.5; const k = 1 + n * (o.zombie ? 0.42 : 0.13) + m * 0.1; return [r * k, g * k * (o.zombie ? 1 + n * 0.12 : 1), b * k]; });
  const soft = (x, y, rx, ry, color, a) => { const [px, py] = P(x, y); ctx.save(); ctx.translate(px, py); ctx.scale(sx(rx), sy(ry)); const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, css(color, a)); gr.addColorStop(1, css(color, 0)); ctx.fillStyle = gr; ctx.fillRect(-1, -1, 2, 2); ctx.restore(); };
  const dark = shade(o.skin, -0.55), zom = !!o.zombie;
  for (const s of [-1, 1]) {
    soft(s * 0.03, 0.115, 0.026, 0.019, zom ? 0x1c0f16 : dark, zom ? 0.85 : 0.22);
    soft(s * 0.047, 0.068, 0.03, 0.026, zom ? 0x39452f : 0xc0524a, zom ? 0.5 : 0.2);
    soft(s * 0.058, 0.03, 0.03, 0.022, dark, 0.3);
    soft(s * 0.011, 0.088, 0.006, 0.018, dark, 0.35);
  }
  soft(0, 0.07, 0.015, 0.007, dark, 0.5); soft(0, 0.031, 0.022, 0.006, dark, 0.45); soft(0, 0.0, 0.1, 0.016, dark, 0.55);
  soft(0, 0.092, 0.01, 0.012, zom ? 0x501818 : 0xc86858, 0.22);
  // eyes
  for (const s of [-1, 1]) {
    const [ex, ey] = P(s * 0.0295, 0.1115);
    const eyew = sx(0.0136), eyeh = sy(0.0071) * (o.eyeOpen ?? 1);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(ex - eyew, ey + 0.5); ctx.quadraticCurveTo(ex, ey - eyeh * 1.5, ex + eyew, ey - 0.5); ctx.quadraticCurveTo(ex, ey + eyeh * 1.25, ex - eyew, ey + 0.5); ctx.closePath();
    ctx.fillStyle = zom ? '#c4c0a6' : '#ece6e0'; ctx.fill(); ctx.clip();
    ctx.fillStyle = css(o.iris ?? 0x4a3420); ctx.beginPath(); ctx.arc(ex - s * 0.4, ey, eyeh * 1.12, 0, 6.3); ctx.fill();
    ctx.fillStyle = zom ? 'rgba(230,225,205,.75)' : '#0c0806'; ctx.beginPath(); ctx.arc(ex - s * 0.4, ey, eyeh * (zom ? 0.8 : 0.52), 0, 6.3); ctx.fill();
    if (zom) { ctx.fillStyle = '#300'; ctx.beginPath(); ctx.arc(ex - s * 0.4, ey, 1.1, 0, 6.3); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(ex - s * 0.4 + 1, ey - 2.4, 1.7, 1.7);
    ctx.fillStyle = 'rgba(60,30,20,.3)'; ctx.fillRect(ex - eyew, ey - eyeh * 1.4, eyew * 2, eyeh * 0.7);
    ctx.restore();
    ctx.strokeStyle = css(zom ? 0x3a0e0e : 0x1e0f0a, 0.95); ctx.lineWidth = o.female ? 2.6 : 1.7;
    ctx.beginPath(); ctx.moveTo(ex - eyew - 0.5, ey + 0.6); ctx.quadraticCurveTo(ex, ey - eyeh * 1.55, ex + eyew + 0.5, ey - 0.8); ctx.stroke();
    if (o.female) { ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(ex + s * eyew, ey - 0.5); ctx.lineTo(ex + s * (eyew + 3), ey - 3); ctx.stroke(); }
    ctx.strokeStyle = css(dark, 0.6); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex - eyew, ey + 1); ctx.quadraticCurveTo(ex, ey + eyeh * 1.35, ex + eyew, ey); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex - eyew, ey - eyeh * 1.7); ctx.quadraticCurveTo(ex, ey - eyeh * 2.7, ex + eyew, ey - eyeh * 1.8); ctx.strokeStyle = css(dark, 0.45); ctx.stroke();
    // eyebrow strokes
    for (let i = 0; i < 44; i++) {
      const t = i / 43, bx = s * (0.0115 + t * 0.039), by = 0.1285 + Math.sin(t * 2.5) * (o.female ? 0.0062 : 0.0045) - t * 0.0006;
      const [px, py] = P(bx, by);
      ctx.strokeStyle = css(o.brow ?? 0x2a1a10, (1 - t * 0.55) * (zom ? 0.5 : 0.85)); ctx.lineWidth = o.female ? 1 : 1.4;
      ctx.beginPath(); ctx.moveTo(px, py + R() * (o.female ? 2 : 3.2)); ctx.lineTo(px + s * (2 + R() * 3), py - 1 - R() * 2); ctx.stroke();
    }
    // nostrils
    const [nx, ny] = P(s * 0.0058, 0.0762); ctx.fillStyle = 'rgba(40,14,10,.8)'; ctx.beginPath(); ctx.ellipse(nx, ny, sx(0.0032), sy(0.0016), 0, 0, 6.3); ctx.fill();
  }
  // mouth
  const lipC = o.lip ?? shade(o.skin, -0.22);
  const poly = (pts, color) => { ctx.beginPath(); pts.forEach(([x, y], i) => { const [px, py] = P(x, y); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); };
  poly([[-0.025, 0.0545], [-0.012, 0.0636], [-0.004, 0.066], [0, 0.0642], [0.004, 0.066], [0.012, 0.0636], [0.025, 0.0545], [0, 0.055]], css(shade(lipC, -0.18), 0.92));
  poly([[-0.025, 0.0545], [0, 0.054], [0.025, 0.0545], [0.015, 0.046], [0, 0.0432], [-0.015, 0.046]], css(lipC, 0.88));
  soft(0, 0.0475, 0.011, 0.0035, 0xffffff, zom ? 0.05 : 0.2);
  ctx.strokeStyle = css(0x2a0c0a, 0.92); ctx.lineWidth = zom ? 3 : 1.5; ctx.beginPath(); for (let i = -6; i <= 6; i++) { const [px, py] = P(i * 0.0043, 0.0545 - Math.abs(i) * 0.00003 + (zom ? (R() - 0.5) * 0.004 : 0)); if (i > -6) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke();
  if (o.stubble) for (let i = 0; i < 1500; i++) { const x = (R() - 0.5) * 0.125, y = R() * 0.08; if (Math.abs(x) < 0.026 && y > 0.041 && y < 0.068) continue; const [px, py] = P(x, y); ctx.fillStyle = css(o.stubble, 0.12 + R() * 0.3); ctx.fillRect(px, py, 1.3, 1.3); }
  if (o.age) { ctx.strokeStyle = css(dark, 0.45 * o.age); ctx.lineWidth = 1.2; const line = (a, c, d) => { ctx.beginPath(); ctx.moveTo(...P(...a)); ctx.quadraticCurveTo(...P(...c), ...P(...d)); ctx.stroke(); }; for (const s of [-1, 1]) { line([s * 0.014, 0.083], [s * 0.03, 0.07], [s * 0.033, 0.05]); line([s * 0.048, 0.115], [s * 0.058, 0.118], [s * 0.064, 0.126]); line([s * 0.018, 0.101], [s * 0.033, 0.096], [s * 0.046, 0.102]); } for (let k = 0; k < 3; k++) line([-0.038, 0.15 + k * 0.009], [0, 0.155 + k * 0.009], [0.038, 0.15 + k * 0.009]); }
  if (zom) {
    for (let i = 0; i < 24; i++) { let x = (R() - 0.5) * 0.14, y = R() * 0.19; ctx.strokeStyle = css(R() < 0.6 ? 0x2c2440 : 0x3c1414, 0.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(...P(x, y)); for (let j = 0; j < 5; j++) { x += (R() - 0.5) * 0.013; y += (R() - 0.5) * 0.013; ctx.lineTo(...P(x, y)); } ctx.stroke(); }
    const [mx, my] = P((R() - 0.5) * 0.02, 0.046); blood(ctx, mx, my, sx(0.012), R, 0.9);
    for (let i = 0; i < (o.wounds ?? 2); i++) { const [wx, wy] = P(R.sign() * R.range(0.018, 0.055), R.range(0.03, 0.17)); blood(ctx, wx, wy, 5 + R() * 6, R, 0.85); ctx.fillStyle = '#1c0303'; ctx.beginPath(); ctx.ellipse(wx, wy, 3 + R() * 4, 2 + R() * 3, R() * 3, 0, 6.3); ctx.fill(); ctx.strokeStyle = 'rgba(190,150,120,.6)'; ctx.stroke(); }
  }
  // painted hair under the geometry
  if (o.hair !== undefined && o.hair !== null) {
    ctx.fillStyle = css(shade(o.hair, -0.25), o.hairAlpha ?? 0.92);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, 0);
    for (let i = 36; i >= 0; i--) { const u = i / 36, a = Math.abs((u - 0.5) * 6.283); const yy = hairline(a) + 0.008 + (R() - 0.5) * 0.006; ctx.lineTo(u * w, (1 - (yy - HY0) / (HY1 - HY0)) * h); }
    ctx.closePath(); ctx.fill();
  }
}

function pixels2(ctx, w, h, fn) {
  const tmp = makeCanvas(w, h), g = tmp.getContext('2d');
  pixels(g, w, h, (u, v) => fn(u, v).map((c) => clamp(c, 0, 255)));
  ctx.drawImage(tmp, 0, 0);
}

/** Woven cloth base with folds and shading, drawn into a local rect. */
export function paintCloth(ctx, w, h, color, o = {}) {
  const [r, g, b] = rgb(color), seed = o.seed ?? 11;
  pixels2(ctx, w, h, (u, v) => {
    const fold = fbm(u * 6, v * 9, seed, 4) - 0.5, weave = fbm(u * 90, v * 90, seed + 1, 2) - 0.5;
    const side = 1 - Math.pow(Math.abs(Math.sin(u * 6.283)), 6) * 0.13;
    const k = (1 + fold * 0.34 + weave * (o.weave ?? 0.16)) * side;
    return [r * k, g * k, b * k];
  });
  const R = rng(seed * 7);
  for (let i = 0; i < (o.creases ?? 24); i++) {
    const x = R() * w, y = R() * h, len = 8 + R() * 34, ang = R.range(-0.5, 0.5);
    ctx.lineWidth = 1 + R() * 2;
    ctx.strokeStyle = `rgba(0,0,0,${0.1 + R() * 0.18})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y + (R() - 0.5) * 12, x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.055)'; ctx.beginPath(); ctx.moveTo(x, y + 2.4); ctx.quadraticCurveTo(x + len / 2, y + (R() - 0.5) * 12 + 2.4, x + Math.cos(ang) * len, y + Math.sin(ang) * len + 2.4); ctx.stroke();
  }
}

export const stitch = (ctx, x0, y0, x1, y1, color = 'rgba(0,0,0,.6)') => { ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0 + 2, y0 + 1); ctx.lineTo(x1 + 2, y1 + 1); ctx.stroke(); ctx.setLineDash([]); };
export const pocket = (ctx, x, y, w, h, flap = true) => { ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(x, y, w, h); stitch(ctx, x, y, x, y + h); stitch(ctx, x + w, y, x + w, y + h); stitch(ctx, x, y + h, x + w, y + h); if (flap) { ctx.fillStyle = 'rgba(0,0,0,.34)'; ctx.beginPath(); ctx.moveTo(x - 1, y); ctx.lineTo(x + w + 1, y); ctx.lineTo(x + w + 1, y + h * 0.28); ctx.lineTo(x + w / 2, y + h * 0.38); ctx.lineTo(x - 1, y + h * 0.28); ctx.fill(); ctx.fillStyle = '#9a9488'; ctx.fillRect(x + w / 2 - 2, y + h * 0.24, 4, 4); } };

function paintSwatches(ctx, o) {
  const W = ctx.canvas.width;
  const cols = [o.skin, 0x15130f, 0x9a9ea2, 0xb08c3c, 0x3a3b3c, 0x4a2e1a, o.accent ?? 0xc8d83a, 0x8c1c18, 0xd8d4ca, 0x1a2238, 0x24262a, 0x3c0606, 0xcfc2a0, 0xd6cca4, 0x9ab4c0, o.custom ?? 0x556655];
  cols.forEach((c, i) => {
    const x = (0.75 + (i % 4) * 0.0625) * W, y = (0.75 + Math.floor(i / 4) * 0.0625) * W, s = 0.0625 * W;
    ctx.fillStyle = css(c); ctx.fillRect(x, y, s, s);
    const gr = ctx.createLinearGradient(x, y, x, y + s); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.22)'); ctx.fillStyle = gr; ctx.fillRect(x, y, s, s);
    const R = rng(i * 13 + 2); for (let k = 0; k < 70; k++) { ctx.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.13})`; ctx.fillRect(x + R() * s, y + R() * s, 2, 2); }
    if (o.zombie && i === 0) { for (let k = 0; k < 6; k++) stain(ctx, x + R() * s, y + R() * s, 6 + R() * 10, 0x2a3024, 0.6, R); }
  });
}

export function paintHairTex(ctx, w, h, color) {
  ctx.fillStyle = css(color); ctx.fillRect(0, 0, w, h);
  const R = rng(color & 4095);
  for (let i = 0; i < 520; i++) {
    const x = R() * w, y = R() * h - 20; ctx.strokeStyle = css(shade(color, R.range(-0.55, 0.34)), 0.55); ctx.lineWidth = 0.7 + R() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + R.range(-6, 6), y + 22, x + R.range(-8, 8), y + 26 + R() * 40); ctx.stroke();
  }
  const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0.1, 'rgba(255,240,220,0)'); gr.addColorStop(0.3, 'rgba(255,240,220,.14)'); gr.addColorStop(0.45, 'rgba(255,240,220,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
}

function paintHands(ctx, w, h, o) {
  const [r, g, b] = rgb(o.skin);
  pixels2(ctx, w, h, (u, v) => { const k = 1 + (fbm(u * 12, v * 16, 41, 3) - 0.5) * (o.zombie ? 0.6 : 0.2); return [r * k, g * k, b * k]; });
  const R = rng(12);
  if (o.gloves) { ctx.fillStyle = css(o.gloves, 0.97); ctx.fillRect(0, h * 0.34, w, h * 0.66); for (let i = 0; i < 4; i++) stitch(ctx, (i / 4) * w + 4, h * 0.4, (i / 4) * w + 6, h * 0.9); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(0, h * 0.34, w, 3); }
  if (o.zombie) { for (let i = 0; i < 4; i++) blood(ctx, R() * w, R() * h * 0.6, 4 + R() * 9, R, 0.8); ctx.fillStyle = 'rgba(30,20,14,.85)'; ctx.fillRect(0, h * 0.88, w, h * 0.12); }
}

function paintBoots(ctx, w, h, color) {
  const [r, g, b] = rgb(color);
  pixels2(ctx, w, h, (u, v) => { const k = 0.85 + fbm(u * 24, v * 24, 51, 4) * 0.34; return [r * k, g * k, b * k]; });
  stitch(ctx, 0, h * 0.28, w, h * 0.28); stitch(ctx, 0, h * 0.7, w, h * 0.7);
  ctx.fillStyle = 'rgba(190,170,140,.14)'; const R = rng(4); for (let i = 0; i < 90; i++) ctx.fillRect(R() * w, R() * h, 1 + R() * 5, 1);
}

// ------------------------------------------------------------------- assembly
export function buildHumanoid(spec) {
  const P = { female: false, shoulder: 1, chest: 1, waist: 1, hip: 1, arm: 1, leg: 1, belly: 0, ...spec.build };
  if (P.female) Object.assign(P, { shoulder: 0.9, arm: 0.84, hip: 1.02, leg: 0.95, ...spec.build });
  const rig = new Rig(humanoidDefs(P), HUMAN_CHAINS);
  const parts = [];
  const top = spec.top || {}, pants = spec.pants || {}, sleeves = spec.sleeves || {}, shoes = spec.shoes || {};
  parts.push(torsoPart(P, { puff: top.puff ?? 1, hem: top.hem }));
  parts.push(pelvisPart(P));
  parts.push(...both(legPart(P, { baggy: pants.baggy ?? 1, blouse: pants.blouse })));
  parts.push(...both(armPart(P, { baggy: sleeves.baggy ?? 1, cuff: sleeves.cuff, sleeve: sleeves.cloth ?? true })));
  parts.push(...both(handParts(P)));
  parts.push(...both(bootParts(P, { type: shoes.type })));
  parts.push(neckPart(P));
  const head = headParts(P, spec.face || {});
  const skull = head[0];
  parts.push(...head);
  parts.push(...hairParts(spec.hair?.style || 'short', skull));
  if (spec.mustache) parts.push(...mustacheParts());
  if (spec.glasses) parts.push(...glassesParts());
  if (spec.openMouth) parts.push(...mouthParts());
  if (spec.extras) parts.push(...spec.extras({ P, both, swatch, SW, loft, tube, slab, loop, ellipsoid, ATLAS, torso: parts[0] }));
  // seat the head slightly lower on the neck: everything rigid to head/jaw moves together
  for (const part of parts) if (part.w.every((w) => w && Object.keys(w).every((k) => k === 'head' || k === 'jaw'))) part.translate(0, -HEAD_DROP, 0);

  // texture atlas
  const atlas = makeCanvas(1024, 1024), ctx = atlas.getContext('2d');
  const skin = spec.skin ?? 0xb98a70;
  ctx.fillStyle = css(skin); ctx.fillRect(0, 0, 1024, 1024);
  paintRect(ctx, ATLAS.face, (c, w, h) => paintFace(c, w, h, { skin, female: P.female, width: skull.wk, hair: spec.hair?.style === 'none' ? null : spec.hair?.color, hairAlpha: spec.hair?.style === 'patchy' ? 0.35 : spec.hair?.style === 'buzz' ? 0.75 : 0.92, brow: spec.hair?.brow ?? (spec.hair?.color !== undefined ? shade(spec.hair.color, -0.2) : undefined), ...spec.facePaint }));
  paintRect(ctx, ATLAS.torso, (c, w, h) => { paintCloth(c, w, h, top.color ?? 0x445566, { seed: 21 }); top.paint?.(c, w, h, (y) => (1 - clamp((y - 0.93) / 0.57)) * h); });
  paintRect(ctx, ATLAS.legs, (c, w, h) => { paintCloth(c, w, h, pants.color ?? 0x2c2e33, { seed: 33 }); pants.paint?.(c, w, h, (y) => (1 - clamp((y - 0.085) / 0.875)) * h); });
  paintRect(ctx, ATLAS.arms, (c, w, h) => { if (sleeves.cloth === false) { paintHandsBase(c, w, h, skin, spec.zombie); } else paintCloth(c, w, h, sleeves.color ?? top.color ?? 0x445566, { seed: 45 }); sleeves.paint?.(c, w, h); });
  paintRect(ctx, ATLAS.hands, (c, w, h) => paintHands(c, w, h, { skin, gloves: spec.gloves, zombie: spec.zombie }));
  paintRect(ctx, ATLAS.hair, (c, w, h) => paintHairTex(c, w, h, spec.hair?.color ?? 0x241810));
  paintRect(ctx, ATLAS.boots, (c, w, h) => paintBoots(c, w, h, shoes.color ?? 0x201c18));
  paintSwatches(ctx, { skin, accent: spec.accent, custom: spec.custom, zombie: spec.zombie });
  const tex = canvasTexture(atlas, { wrap: false, nearest: false });
  tex.minFilter = THREE.LinearMipmapNearestFilter; tex.magFilter = THREE.NearestFilter;

  const geo = assemble(parts, rig.index);
  const mat = actorMaterial({ map: tex, side: THREE.DoubleSide });
  const materials = geo.groups.length > 1 ? [mat, ...(spec.materials || [])] : mat;
  const mesh = rig.skin(geo, materials);
  const group = new THREE.Group();
  group.add(mesh);
  if (spec.scale) group.scale.setScalar(spec.scale);
  return { group, mesh, rig, material: mat, atlas, proportions: P, zombie: !!spec.zombie, triangles: geo.index.count / 3 };
}

function paintHandsBase(c, w, h, skin, zombie) {
  const [r, g, b] = rgb(skin);
  pixels2(c, w, h, (u, v) => { const n = fbm(u * 10, v * 22, 61, 4) - 0.5; const k = 1 + n * (zombie ? 0.55 : 0.2); return [r * k, g * k * (zombie ? 1.02 : 1), b * k]; });
  if (zombie) { const R = rng(88); for (let i = 0; i < 7; i++) blood(c, R() * w, R() * h, 4 + R() * 11, R, 0.8); for (let i = 0; i < 20; i++) { let x = R() * w, y = R() * h; c.strokeStyle = 'rgba(50,36,60,.45)'; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 5; j++) { x += R.range(-5, 5); y += R.range(2, 10); c.lineTo(x, y); } c.stroke(); } }
}
