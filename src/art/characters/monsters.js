// Creatures: the Keener and the three forms of the Magistrate. All original
// designs, sculpted from lofted sections with displacement detail and skinned to
// their own skeletons. Glowing organs live in a second material group.
import * as THREE from 'three';
import { Part, loft, tube, spike, ellipsoid, assemble, paintRect } from '../loft.js';
import { Rig } from '../rig.js';
import { actorMaterial } from '../../engine/ps1.js';
import { makeCanvas, canvasTexture, css, pixels, stain, blood } from '../textures.js';
import { rng, fbm, lerp, clamp, TAU } from '../../core/util.js';
import { headParts, paintFace, ATLAS as HUMAN_ATLAS } from './humanoid.js';

const R_ = {
  skin: [0, 0, 0.5, 0.5], cloth: [0.5, 0, 0.5, 0.5], face: [0, 0.5, 0.375, 0.375], bone: [0.375, 0.5, 0.25, 0.25],
  gore: [0.625, 0.5, 0.25, 0.25], tooth: [0.875, 0.5, 0.125, 0.25], pants: [0.375, 0.75, 0.25, 0.25],
  sac: [0.625, 0.75, 0.25, 0.25], dark: [0.875, 0.75, 0.125, 0.25], core: [0, 0.875, 0.25, 0.125], wet: [0.25, 0.875, 0.125, 0.125],
};

// ------------------------------------------------------------------ painting
function tint(ctx, w, h, hex, amp, seed, scale = 9) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  const tmp = makeCanvas(w, h);
  pixels(tmp.getContext('2d'), w, h, (u, v) => {
    const n = fbm(u * scale, v * scale, seed, 4) - 0.5, m = fbm(u * scale * 5, v * scale * 5, seed + 3, 2) - 0.5;
    const k = 1 + n * amp + m * amp * 0.55;
    return [clamp(r * k, 0, 255), clamp(g * k, 0, 255), clamp(b * k, 0, 255)];
  });
  ctx.drawImage(tmp, 0, 0);
}

function veins(ctx, w, h, R, n, color, alpha, width = 1.6) {
  for (let i = 0; i < n; i++) {
    let x = R() * w, y = R() * h, a = R() * TAU;
    ctx.strokeStyle = css(color, alpha); ctx.lineCap = 'round';
    for (let j = 0; j < 14; j++) {
      ctx.lineWidth = width * (1 - j / 16);
      ctx.beginPath(); ctx.moveTo(x, y); a += R.range(-0.7, 0.7); x += Math.cos(a) * 9; y += Math.sin(a) * 9; ctx.lineTo(x, y); ctx.stroke();
      if (R() < 0.12) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + R.range(-18, 18), y + R.range(-18, 18)); ctx.stroke(); }
    }
  }
}

function makeAtlas(pal, seed) {
  const c = makeCanvas(1024, 1024), x = c.getContext('2d'), R = rng(seed);
  x.fillStyle = css(pal.skin); x.fillRect(0, 0, 1024, 1024);
  const P = (rect, fn) => paintRect(x, rect, fn);
  P(R_.skin, (g, w, h) => {
    tint(g, w, h, pal.skin, 0.42, seed);
    for (let i = 0; i < 26; i++) stain(g, R() * w, R() * h, 14 + R() * 40, R.pick([pal.bruise, 0x2a1418, pal.pale]), 0.5, R);
    veins(g, w, h, R, 46, pal.vein, 0.6, 2.6); veins(g, w, h, R, 30, 0x3a0c10, 0.45, 1.5);
    for (let i = 0; i < pal.sores; i++) { const px = R() * w, py = R() * h, r = 4 + R() * 12; blood(g, px, py, r, R, 0.85); g.strokeStyle = 'rgba(225,205,180,.5)'; g.lineWidth = 2; g.beginPath(); g.ellipse(px, py, r * 0.8, r * 0.55, R() * 3, 0, TAU); g.stroke(); }
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; for (let i = 0; i < 240; i++) { const px = R() * w, py = R() * h; g.beginPath(); g.moveTo(px, py); g.lineTo(px + R.range(-14, 14), py + R.range(-3, 3)); g.stroke(); }
  });
  P(R_.cloth, (g, w, h) => {
    tint(g, w, h, pal.cloth ?? 0x16141a, 0.35, seed + 1, 14);
    for (let i = 0; i < 60; i++) { g.strokeStyle = R() < 0.5 ? 'rgba(0,0,0,.5)' : 'rgba(170,150,170,.09)'; g.lineWidth = 2 + R() * 4; const px = R() * w; g.beginPath(); g.moveTo(px, h * R.range(0.1, 0.5)); g.quadraticCurveTo(px + R.range(-20, 20), h * 0.7, px + R.range(-30, 30), h); g.stroke(); }
    for (let i = 0; i < 10; i++) blood(g, R() * w, R() * h, 6 + R() * 22, R, 0.65);
    g.strokeStyle = 'rgba(190,150,70,.55)'; g.lineWidth = 3; for (const u of [0.46, 0.54]) { g.beginPath(); g.moveTo(u * w, 0); g.lineTo(u * w, h); g.stroke(); }
    for (let i = 0; i < 9; i++) { g.fillStyle = '#060406'; const px = R() * w, py = h * R.range(0.55, 0.97); g.beginPath(); g.moveTo(px, py); for (let k = 0; k < 7; k++) g.lineTo(px + R.range(-22, 22), py + R.range(-14, 30)); g.fill(); }
    g.fillStyle = 'rgba(70,6,10,.9)'; g.fillRect(0, h * 0.96, w, h * 0.04);
  });
  P(R_.bone, (g, w, h) => {
    tint(g, w, h, pal.bone ?? 0xc4b48e, 0.34, seed + 2);
    veins(g, w, h, R, 18, 0x4a3418, 0.55, 1.4);
    for (let i = 0; i < 16; i++) stain(g, R() * w, R() * h, 8 + R() * 26, R.pick([0x4a1c0c, 0x6a4a20]), 0.45, R);
    for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(40,24,10,.35)'; g.fillRect(0, (i / 10) * h + R() * 8, w, 2); }
  });
  P(R_.gore, (g, w, h) => {
    tint(g, w, h, 0x54100f, 0.7, seed + 3, 14);
    veins(g, w, h, R, 26, 0x1c0305, 0.85, 3); veins(g, w, h, R, 14, 0xc4574a, 0.45, 1.2);
    g.fillStyle = 'rgba(255,210,200,.3)'; for (let i = 0; i < 130; i++) g.fillRect(R() * w, R() * h, 1 + R() * 6, 1 + R() * 1.5);
  });
  P(R_.tooth, (g, w, h) => { tint(g, w, h, 0xcfc29a, 0.3, seed + 4); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(40,18,8,.1)'); gr.addColorStop(1, 'rgba(70,16,10,.75)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  P(R_.pants, (g, w, h) => { tint(g, w, h, pal.pants ?? 0x26232a, 0.3, seed + 5, 18); for (let i = 0; i < 8; i++) blood(g, R() * w, R() * h, 4 + R() * 14, R, 0.6); for (let i = 0; i < 6; i++) { g.fillStyle = css(pal.skin, 0.9); const px = R() * w, py = R() * h; g.beginPath(); g.moveTo(px, py); for (let k = 0; k < 6; k++) g.lineTo(px + R.range(-16, 16), py + R.range(-10, 16)); g.fill(); } });
  P(R_.sac, (g, w, h) => { tint(g, w, h, pal.sac ?? 0x9a5448, 0.4, seed + 6); veins(g, w, h, R, 26, 0x45080e, 0.8, 3.4); veins(g, w, h, R, 18, 0xe8b48a, 0.5, 1.6); for (let i = 0; i < 14; i++) stain(g, R() * w, R() * h, 8 + R() * 22, 0xf0d0a0, 0.28, R); });
  P(R_.dark, (g, w, h) => tint(g, w, h, 0x140608, 0.5, seed + 7));
  P(R_.core, (g, w, h) => { tint(g, w, h, pal.core ?? 0xe86a1c, 0.55, seed + 8, 7); for (let i = 0; i < 22; i++) stain(g, R() * w, R() * h, 6 + R() * 18, 0xffe070, 0.7, R); veins(g, w, h, R, 18, 0x5a0004, 0.9, 3.4); });
  P(R_.wet, (g, w, h) => { tint(g, w, h, 0x7a1614, 0.5, seed + 9); g.fillStyle = 'rgba(255,230,220,.45)'; for (let i = 0; i < 40; i++) g.fillRect(R() * w, R() * h, 2 + R() * 8, 1.5); });
  return c;
}

function finish(rig, parts, atlas, extra = {}) {
  const tex = canvasTexture(atlas, { wrap: false });
  tex.minFilter = THREE.LinearMipmapNearestFilter; tex.magFilter = THREE.NearestFilter;
  const geo = assemble(parts, rig.index);
  const mat = actorMaterial({ map: tex, side: THREE.DoubleSide });
  const glow = actorMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(1, 0.72, 0.5), emissiveIntensity: 0.85 });
  const hasGlow = geo.groups.length > 1;
  const mesh = rig.skin(geo, hasGlow ? [mat, glow] : mat);
  const group = new THREE.Group();
  group.add(mesh);
  return { group, mesh, rig, material: mat, glow: hasGlow ? glow : null, atlas, triangles: geo.index.count / 3, ...extra };
}

// ------------------------------------------------------------------ helpers
/** Lofted limb through [point, radiusX, radiusZ, weights]. */
const limb = (rows, rect, o = {}) => loft(rows.map(([c, rx, rz, w, rb], i) => ({ c, rx, rz: rz ?? rx, rb: rb ?? rz ?? rx, w, v: i / (rows.length - 1) })), { seg: o.seg ?? 14, sub: o.sub ?? 3, rect, ...o });
const mid = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const muscle = (part, seed, amp = 0.012, f = 17) => part.inflate((p) => (fbm(p[0] * f + 11, p[1] * f + p[2] * f * 0.8, seed, 3) - 0.5) * amp * 2);
const claw = (from, dir, len, r, w, curl = 0.5, rect = R_.tooth) => spike([from, [from[0] + dir[0] * len * 0.55, from[1] + dir[1] * len * 0.55 + len * 0.14, from[2] + dir[2] * len * 0.55], [from[0] + dir[0] * len, from[1] + dir[1] * len - len * curl * 0.45, from[2] + dir[2] * len]], r, { rect, w, seg: 5, sub: 3 });

const group1 = (p) => { p.group = 1; return p; };

/** A torn sheet of cloth. fn(u, t) -> point on the sheet (t runs from the anchored edge to the hem). */
function drape(fn, weights, seed, { nu = 18, nt = 9, tear = 0.34, rect = R_.cloth } = {}) {
  const part = new Part(rect), R = rng(seed);
  const len = Array.from({ length: nu + 1 }, (_, i) => 1 - (i % 2 ? R() * tear : R() * tear * 0.35) - (R() < 0.12 ? tear * 0.6 : 0));
  for (let j = 0; j <= nt; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, t = (j / nt) * len[i], q = fn(u, t);
    const f = Math.sin(u * 31 + seed) * 0.5 + Math.sin(u * 13 + t * 4) * 0.5;
    part.add([q[0] + f * 0.012 * t, q[1], q[2] + f * 0.017 * t], u, 1 - t, weights(u, t, q));
  }
  for (let j = 0; j < nt; j++) for (let i = 0; i < nu; i++) {
    if (j > nt * 0.35 && R() < 0.028) continue; // moth holes
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    part.idx.push(a, c, b, b, c, d);
  }
  return part;
}
function organ(c, rx, ry, rz, w, rect, seed, bumps = 0.18) {
  const e = ellipsoid(c, rx, ry, rz, { rect, w, rings: 12, seg: 18 });
  e.inflate((p) => (fbm((p[0] - c[0]) / rx * 2.4 + 5, (p[1] - c[1]) / ry * 2.4 + (p[2] - c[2]) / rz * 1.7, seed, 3) - 0.5) * Math.min(rx, ry, rz) * bumps * 2);
  return e;
}

// ==================================================================== KEENER
export function quadDefs(k = 1, wide = 1) {
  const p = (x, y, z) => [x * k * wide, y * k, z * k];
  const d = [['root', null, [0, 0, 0]], ['hips', 'root', p(0, 0.56, -0.34)], ['spine', 'hips', p(0, 0.62, -0.12)], ['chest', 'spine', p(0, 0.66, 0.12)],
    ['neck', 'chest', p(0, 0.67, 0.33)], ['head', 'neck', p(0, 0.72, 0.47)], ['jaw', 'head', p(0, 0.69, 0.51)], ['sac', 'neck', p(0, 0.6, 0.39)],
    ['sacA', 'chest', p(0, 0.82, 0.1)], ['sacB', 'spine', p(0.1, 0.79, -0.13)], ['sacC', 'spine', p(-0.11, 0.78, -0.2)]];
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    d.push([`arm${S}`, 'chest', p(0.16 * s, 0.62, 0.19)], [`fore${S}`, `arm${S}`, p(0.29 * s, 0.37, 0.07)], [`hand${S}`, `fore${S}`, p(0.25 * s, 0.085, 0.29)], [`fingers${S}`, `hand${S}`, p(0.25 * s, 0.035, 0.39)],
      [`thigh${S}`, 'hips', p(0.12 * s, 0.53, -0.37)], [`shin${S}`, `thigh${S}`, p(0.24 * s, 0.37, -0.11)], [`foot${S}`, `shin${S}`, p(0.2 * s, 0.17, -0.47)], [`toe${S}`, `foot${S}`, p(0.215 * s, 0.035, -0.35)]);
  }
  return d;
}
const quadChains = {
  armL: { upper: 'armL', lower: 'foreL', end: 'handL', hint: [0.6, 0, -1] }, armR: { upper: 'armR', lower: 'foreR', end: 'handR', hint: [-0.6, 0, -1] },
  legL: { upper: 'thighL', lower: 'shinL', end: 'footL', hint: [0.5, 0, 1] }, legR: { upper: 'thighR', lower: 'shinR', end: 'footR', hint: [-0.5, 0, 1] },
};

function quadBody(rig, o) {
  const k = o.k, bulk = o.bulk, at = (n) => rig.restOf(n).toArray();
  const v = (x, y, z) => [x * k * o.wide, y * k, z * k];
  const parts = [];
  // trunk: gaunt pelvis, pinched waist, deep keel of a chest
  const rows = [
    [-0.47, 0.545, 0.055, 0.05, 0.055, { hips: 1 }], [-0.39, 0.56, 0.12, 0.085, 0.1, { hips: 1 }], [-0.27, 0.585, 0.098, 0.085, 0.078, { hips: 0.7, spine: 0.3 }],
    [-0.13, 0.615, 0.082, 0.083, 0.07, { spine: 1 }], [0.0, 0.63, 0.128, 0.102, 0.13, { spine: 0.5, chest: 0.5 }], [0.12, 0.64, 0.168, 0.13, 0.168, { chest: 1 }],
    [0.22, 0.65, 0.16, 0.125, 0.135, { chest: 1 }], [0.31, 0.66, 0.095, 0.085, 0.08, { chest: 0.6, neck: 0.4 }],
  ];
  const trunk = loft(rows.map(([z, y, rx, up, dn, w], i) => ({ c: v(0, y, z), rx: rx * k * bulk * o.wide, rz: up * k * bulk, rb: dn * k * bulk, w, v: i / (rows.length - 1) })), { seg: 28, sub: 4, n: 2.15, rect: R_.skin });
  trunk.inflate((p) => {
    const z = p[2] / k, side = Math.abs(p[0]) / (0.16 * k * bulk * o.wide), y = p[1] / k;
    let d = (fbm(p[0] * 20 / k, p[2] * 20 / k + p[1] * 13, o.seed, 3) - 0.5) * 0.012;
    if (z > -0.02 && z < 0.25 && side > 0.45 && y < 0.72) d += Math.max(0, Math.sin(z * 118 + y * 22)) * 0.011 - 0.004; // ribs
    if (Math.abs(p[0]) < 0.028 * k && y > 0.65) d -= 0.007;
    return d * k;
  });
  trunk.sculpt([
    { at: v(0.1, 0.71, 0.17), r: [0.1 * k, 0.1 * k, 0.1 * k], d: [0.012 * k, 0.028 * k, 0], mirror: true }, // shoulder blades
    { at: v(0.09, 0.62, -0.39), r: [0.09 * k, 0.09 * k, 0.09 * k], d: [0.012 * k, 0.018 * k, 0], mirror: true }, // iliac crests
    { at: v(0, 0.52, -0.12), r: [0.1 * k, 0.1 * k, 0.12 * k], d: [0, 0.028 * k, 0] },
  ]);
  parts.push(trunk);
  // vertebral ridge
  const ridge = [[-0.43, 0.63, 'hips'], [-0.35, 0.66, 'hips'], [-0.26, 0.668, 'hips'], [-0.18, 0.69, 'spine'], [-0.1, 0.7, 'spine'], [-0.02, 0.73, 'spine'], [0.06, 0.765, 'chest'], [0.14, 0.775, 'chest'], [0.22, 0.765, 'chest'], [0.29, 0.745, 'chest']];
  ridge.forEach(([z, y, bone], i) => {
    const h = (0.035 + Math.sin((i / 9) * Math.PI) * 0.03) * o.spines;
    const yy = 0.62 + (y - 0.62) * bulk;
    parts.push(spike([v(0, yy - 0.03, z), v(0, yy + h * 0.55, z - 0.015), v(0, yy + h, z - 0.05)], 0.017 * k * bulk, { rect: R_.bone, w: { [bone]: 1 }, seg: 6, flat: 0.8 }));
    parts.push(ellipsoid(v(0, yy - 0.012, z), 0.024 * k * bulk, 0.015 * k, 0.027 * k, { rect: R_.bone, w: { [bone]: 1 }, seg: 8, rings: 4 }));
  });
  // limbs
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const A = at(`arm${S}`), E = at(`fore${S}`), H = at(`hand${S}`), F = at(`fingers${S}`);
    const ak = o.arm * k;
    parts.push(muscle(limb([
      [[A[0] - s * 0.06 * k, A[1] + 0.025 * k, A[2]], 0.045 * ak, 0.062 * ak, { chest: 0.7, [`arm${S}`]: 0.3 }],
      [A, 0.064 * ak, 0.074 * ak, { [`arm${S}`]: 0.75, chest: 0.25 }], [mid(A, E, 0.35), 0.056 * ak, 0.062 * ak, { [`arm${S}`]: 1 }], [mid(A, E, 0.72), 0.034 * ak, 0.04 * ak, { [`arm${S}`]: 1 }],
      [E, 0.039 * ak, 0.043 * ak, { [`arm${S}`]: 0.5, [`fore${S}`]: 0.5 }], [mid(E, H, 0.24), 0.05 * ak, 0.047 * ak, { [`fore${S}`]: 1 }], [mid(E, H, 0.66), 0.028 * ak, 0.028 * ak, { [`fore${S}`]: 1 }],
      [H, 0.027 * ak, 0.025 * ak, { [`fore${S}`]: 0.4, [`hand${S}`]: 0.6 }],
    ], R_.skin), o.seed + 1, 0.006 * k, 22 / k));
    parts.push(spike([[E[0], E[1], E[2]], [E[0] + s * 0.03 * k, E[1] + 0.04 * k, E[2] - 0.07 * k], [E[0] + s * 0.045 * k, E[1] + 0.06 * k, E[2] - 0.14 * k]], 0.022 * ak, { rect: R_.bone, w: { [`fore${S}`]: 1 } }));
    parts.push(limb([[H, 0.029 * ak, 0.024 * ak, { [`hand${S}`]: 1 }], [mid(H, F, 0.55), 0.052 * ak, 0.022 * ak, { [`hand${S}`]: 1 }], [F, 0.054 * ak, 0.017 * ak, { [`hand${S}`]: 0.4, [`fingers${S}`]: 0.6 }]], R_.skin, { seg: 10 }));
    for (let i = 0; i < 4; i++) {
      const off = (i - 1.5) * 0.031 * ak, inner = i === (s > 0 ? 0 : 3);
      const base = [F[0] + off, F[1] + 0.006 * k, F[2] - (inner ? 0.035 * k : 0)];
      const tip = [F[0] + off * 2.0 - (inner ? s * 0.025 * k : 0), 0.026 * k, F[2] + (inner ? 0.055 : 0.1) * k];
      parts.push(tube([base, [mid(base, tip, 0.5)[0], 0.05 * k, mid(base, tip, 0.5)[2]], tip], [0.0145 * ak, 0.0125 * ak, 0.0095 * ak], { rect: R_.skin, w: { [`fingers${S}`]: 1 }, seg: 7, sub: 3 }));
      parts.push(claw(tip, [off * 1.2 / k, -0.1, 0.99], 0.1 * k * o.claws, 0.0105 * ak, { [`fingers${S}`]: 1 }, 0.55));
    }
    const T = at(`thigh${S}`), K = at(`shin${S}`), A2 = at(`foot${S}`), TO = at(`toe${S}`);
    const lk = o.leg * k;
    parts.push(muscle(limb([
      [[T[0] - s * 0.04 * k, T[1] + 0.03 * k, T[2]], 0.05 * lk, 0.065 * lk, { hips: 0.7, [`thigh${S}`]: 0.3 }],
      [mid(T, K, 0.2), 0.072 * lk, 0.092 * lk, { [`thigh${S}`]: 0.85, hips: 0.15 }], [mid(T, K, 0.58), 0.058 * lk, 0.07 * lk, { [`thigh${S}`]: 1 }], [mid(T, K, 0.9), 0.034 * lk, 0.04 * lk, { [`thigh${S}`]: 0.85, [`shin${S}`]: 0.15 }],
      [K, 0.037 * lk, 0.041 * lk, { [`thigh${S}`]: 0.5, [`shin${S}`]: 0.5 }], [mid(K, A2, 0.28), 0.044 * lk, 0.047 * lk, { [`shin${S}`]: 1 }], [mid(K, A2, 0.72), 0.023 * lk, 0.025 * lk, { [`shin${S}`]: 1 }],
      [A2, 0.027 * lk, 0.029 * lk, { [`shin${S}`]: 0.5, [`foot${S}`]: 0.5 }], [mid(A2, TO, 0.55), 0.02 * lk, 0.022 * lk, { [`foot${S}`]: 1 }], [TO, 0.034 * lk, 0.024 * lk, { [`foot${S}`]: 0.5, [`toe${S}`]: 0.5 }],
    ], R_.skin), o.seed + 2, 0.006 * k, 22 / k));
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 0.034 * lk, tip = [TO[0] + off * 1.7, 0.022 * k, TO[2] + (i === 1 ? 0.085 : 0.065) * k];
      parts.push(tube([[TO[0] + off * 0.5, TO[1], TO[2]], [tip[0] - off * 0.3, 0.038 * k, tip[2] - 0.03 * k], tip], [0.016 * lk, 0.012 * lk, 0.009 * lk], { rect: R_.skin, w: { [`toe${S}`]: 1 }, seg: 7, sub: 2 }));
      parts.push(claw(tip, [off / k, -0.15, 0.99], 0.052 * k * o.claws, 0.0095 * lk, { [`toe${S}`]: 1 }));
    }
    // sinew strands over the shoulder
    parts.push(tube([v(0.06 * s, 0.76, 0.1), v(0.17 * s, 0.7, 0.19), mid(A, E, 0.55)], [0.012 * k, 0.014 * k, 0.007 * k], { rect: R_.gore, w: { chest: 0.4, [`arm${S}`]: 0.6 }, seg: 6, sub: 4 }));
  }
  return parts;
}

function keenerHead(k) {
  const v = (x, y, z) => [x * k, y * k, z * k];
  const parts = [];
  // neck with exposed cords
  parts.push(muscle(limb([[v(0, 0.66, 0.28), 0.085 * k, 0.08 * k, { chest: 0.8, neck: 0.2 }], [v(0, 0.675, 0.36), 0.062 * k, 0.062 * k, { neck: 1 }], [v(0, 0.71, 0.44), 0.056 * k, 0.055 * k, { neck: 0.6, head: 0.4 }], [v(0, 0.727, 0.49), 0.056 * k, 0.05 * k, { head: 1 }]], R_.skin, { seg: 18 }), 9, 0.006 * k, 30 / k));
  for (const s of [-1, 1]) parts.push(tube([v(0.045 * s, 0.7, 0.28), v(0.06 * s, 0.66, 0.39), v(0.042 * s, 0.69, 0.5)], [0.012 * k, 0.01 * k, 0.007 * k], { rect: R_.gore, w: { neck: 0.7, head: 0.3 }, seg: 6, sub: 4 }));
  // eyeless cranium: a smooth swollen dome sealed over where eyes were
  const skull = loft([[0.43, 0.742, 0.047, 0.04, 0.02], [0.47, 0.755, 0.082, 0.07, 0.038], [0.525, 0.757, 0.087, 0.076, 0.035], [0.58, 0.742, 0.07, 0.054, 0.024], [0.635, 0.728, 0.055, 0.034, 0.018], [0.69, 0.72, 0.043, 0.026, 0.014], [0.715, 0.716, 0.024, 0.016, 0.01]].map(([z, y, rx, up, dn], i) => ({ c: v(0, y, z), rx: rx * k, rz: up * k, rb: dn * k, w: { head: 1 }, v: i / 6 })), { seg: 28, sub: 3, rect: R_.skin });
  skull.sculpt([
    { at: v(0.047, 0.77, 0.575), r: [0.032 * k, 0.026 * k, 0.034 * k], d: [-0.012 * k, -0.01 * k, 0], mirror: true },
    { at: v(0.045, 0.797, 0.57), r: [0.045 * k, 0.018 * k, 0.045 * k], d: [0.004 * k, 0.011 * k, 0], mirror: true },
    { at: v(0, 0.84, 0.49), r: [0.022 * k, 0.03 * k, 0.08 * k], d: [0, -0.012 * k, 0] },
    { at: v(0.015, 0.733, 0.715), r: [0.012 * k, 0.01 * k, 0.016 * k], d: [-0.004 * k, -0.006 * k, -0.004 * k], mirror: true },
  ]);
  skull.inflate((p) => (Math.sin(p[2] * 190 / k + Math.sin(p[0] * 90 / k) * 2.4) * 0.0026 + (fbm(p[0] * 60, p[2] * 60, 4, 3) - 0.5) * 0.006) * k);
  parts.push(skull);
  // brain folds splitting the crown
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.015; parts.push(tube([v(x, 0.815, 0.455), v(x * 1.9 + 0.006, 0.836 - Math.abs(i - 2) * 0.008, 0.51), v(x * 1.1 - 0.004, 0.8 - Math.abs(i - 2) * 0.006, 0.562)], 0.0085 * k, { rect: R_.gore, w: { head: 1 }, seg: 6, sub: 5 })); }
  // upper mouth and lower jaw
  const jaw = loft([[0.475, 0.682, 0.06, 0.014, 0.03], [0.53, 0.668, 0.062, 0.012, 0.027], [0.6, 0.668, 0.046, 0.01, 0.019], [0.665, 0.674, 0.033, 0.009, 0.014], [0.695, 0.678, 0.016, 0.006, 0.008]].map(([z, y, rx, up, dn], i) => ({ c: v(0, y, z), rx: rx * k, rz: up * k, rb: dn * k, w: { jaw: 1 }, v: i / 4 })), { seg: 18, sub: 3, rect: R_.skin });
  parts.push(jaw);
  parts.push(organ(v(0, 0.694, 0.56), 0.046 * k, 0.013 * k, 0.1 * k, { head: 0.5, jaw: 0.5 }, R_.dark, 3));
  parts.push(tube([v(0, 0.685, 0.5), v(0.008, 0.682, 0.61), v(-0.006, 0.678, 0.7), v(0.012, 0.65, 0.755)], [0.019 * k, 0.015 * k, 0.01 * k, 0.003 * k], { rect: R_.wet, w: { jaw: 1 }, flat: 0.45, seg: 8, sub: 4 }));
  for (let i = 0; i < 9; i++) {
    const t = i / 8, z = 0.54 + t * 0.15, x = lerp(0.052, 0.018, t), len = (0.022 + (i % 3 === 0 ? 0.018 : 0) + (i > 6 ? 0.01 : 0)) * k;
    for (const s of [-1, 1]) {
      parts.push(spike([v(x * s, 0.713, z), [x * s * 1.06 * k, 0.713 * k - len, z * k + 0.003 * k]], 0.0052 * k, { rect: R_.tooth, w: { head: 1 }, seg: 4, sub: 1 }));
      parts.push(spike([v(x * s * 0.93, 0.672, z + 0.007), [x * s * k, 0.672 * k + len * 0.82, z * k + 0.007 * k]], 0.0048 * k, { rect: R_.tooth, w: { jaw: 1 }, seg: 4, sub: 1 }));
    }
  }
  for (const x of [-0.012, 0, 0.012]) parts.push(spike([v(x, 0.708, 0.71), v(x * 1.2, 0.68, 0.718)], 0.0045 * k, { rect: R_.tooth, w: { head: 1 }, seg: 4, sub: 1 }));
  // resonating throat sac
  parts.push(organ(v(0, 0.595, 0.405), 0.06 * k, 0.058 * k, 0.082 * k, { sac: 1 }, R_.sac, 12, 0.12));
  return parts;
}

export function buildKeener(seed = 1) {
  const k = 1.08;
  const rig = new Rig(quadDefs(k), quadChains);
  const parts = [...quadBody(rig, { k, wide: 1, bulk: 0.96, arm: 1.02, leg: 1, spines: 1, claws: 1, seed }), ...keenerHead(k)];
  const atlas = makeAtlas({ skin: 0xa4887c, bruise: 0x5a3a52, pale: 0xd0baa8, vein: 0x4a2c4c, sores: 14, sac: 0xb06a58 }, 100 + seed);
  return finish(rig, parts, atlas, { kind: 'keener', quad: true, k });
}

// ========================================================= MAGISTRATE, FORM I
export function magistrateDefs() {
  const d = [['root', null, [0, 0, 0]], ['hips', 'root', [0, 1.13, 0]], ['spine', 'hips', [0, 1.31, -0.03]], ['chest', 'spine', [0, 1.54, -0.05]], ['neck', 'chest', [0, 1.94, 0.01]], ['head', 'neck', [0, 2.03, 0.08]], ['jaw', 'head', [0, 2.08, 0.075]], ['core', 'chest', [0.09, 1.67, 0.16]]];
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    d.push([`clav${S}`, 'chest', [0.09 * s, 1.85, -0.03]], [`arm${S}`, `clav${S}`, [0.36 * s, 1.84, -0.05]], [`fore${S}`, `arm${S}`, [0.5 * s, 1.43, -0.08]], [`hand${S}`, `fore${S}`, [0.56 * s, 1.03, 0.02]],
      [`thigh${S}`, 'hips', [0.17 * s, 1.08, 0]], [`shin${S}`, `thigh${S}`, [0.205 * s, 0.6, 0.035]], [`foot${S}`, `shin${S}`, [0.22 * s, 0.12, -0.04]], [`toe${S}`, `foot${S}`, [0.23 * s, 0.04, 0.14]],
      [`tail${S}`, 'hips', [0.13 * s, 1.06, -0.13]], [`tail2${S}`, `tail${S}`, [0.17 * s, 0.68, -0.18]]);
  }
  return d;
}
const bipedChains = {
  armL: { upper: 'armL', lower: 'foreL', end: 'handL', hint: [0, 0, -1] }, armR: { upper: 'armR', lower: 'foreR', end: 'handR', hint: [0, 0, -1] },
  legL: { upper: 'thighL', lower: 'shinL', end: 'footL', hint: [0, 0, 1] }, legR: { upper: 'thighR', lower: 'shinR', end: 'footR', hint: [0, 0, 1] },
};

/** Ashby's face, warped, re-used as the Magistrate's head. */
function warpedHead(offset, scale, bones = { head: 'head', jaw: 'jaw' }, atlas) {
  const parts = headParts({ female: false }, { jaw: 0.85, chin: 1.45, brow: 1.9, hollow: 2.4, nose: 1.15, lip: 0.3, width: 0.98 });
  const face = parts[0];
  for (const p of parts) {
    const isSkull = p === face;
    // move from the human head position to the new one
    p.translate(0, -1.553, 0).scale(scale).translate(offset[0], offset[1], offset[2]);
    const remap = (w) => { if (!w) return w; const o = {}; for (const [b, x] of Object.entries(w)) o[bones[b] || bones.head] = (o[bones[b] || bones.head] || 0) + x; return o; };
    p.w = p.w.map(remap);
    const [rx, ry, rw, rh] = p.rect;
    if (rx === HUMAN_ATLAS.face[0] && ry === HUMAN_ATLAS.face[1] && rw === HUMAN_ATLAS.face[2]) p.rect = R_.face;
    else p.rect = isSkull ? R_.face : R_.skin;
  }
  paintRect(atlas.getContext('2d'), R_.face, (c, w, h) => paintFace(c, w, h, { skin: 0x9c8890, zombie: true, width: face.wk, age: 0.9, iris: 0xffb030, brow: 0x9c9890, hair: null, wounds: 3, seed: 41 }));
  return parts;
}

export function buildMagistrate() {
  const rig = new Rig(magistrateDefs(), bipedChains);
  const at = (n) => rig.restOf(n).toArray();
  const atlas = makeAtlas({ skin: 0x8a767c, bruise: 0x3c2440, pale: 0xb4a2a4, vein: 0x2c1434, sores: 18, cloth: 0x2e2332, pants: 0x2c2832, core: 0xe05a14 }, 220);
  const parts = [];
  // trunk: swollen, asymmetric, split down the left breast
  const rows = [[1.04, 0.2, 0.13, 0.15, { hips: 1 }, 0], [1.15, 0.19, 0.125, 0.135, { hips: 0.6, spine: 0.4 }, 0], [1.28, 0.165, 0.12, 0.125, { spine: 1 }, -0.025], [1.42, 0.215, 0.14, 0.155, { spine: 0.5, chest: 0.5 }, -0.04], [1.57, 0.29, 0.17, 0.2, { chest: 1 }, -0.05], [1.71, 0.35, 0.18, 0.23, { chest: 1 }, -0.055], [1.83, 0.345, 0.155, 0.235, { chest: 1 }, -0.06], [1.91, 0.25, 0.12, 0.19, { chest: 0.9, neck: 0.1 }, -0.05], [1.975, 0.11, 0.09, 0.12, { chest: 0.5, neck: 0.5 }, -0.01]];
  const trunk = loft(rows.map(([y, rx, rz, rb, w, z]) => ({ c: [0, y, z], rx, rz, rb, w, v: (y - 1.04) / 0.94 })), { seg: 40, sub: 3, n: 2.3, axis: [0, 1, 0], rect: R_.skin, capStart: 'flat', capEnd: 'flat' });
  trunk.sculpt([
    { at: [0.1, 1.67, 0.14], r: [0.14, 0.17, 0.13], d: [0, 0, -0.14] }, // the open cavity
    { at: [-0.16, 1.73, 0.12], r: [0.17, 0.13, 0.12], d: [-0.005, 0, 0.045] }, // right pectoral
    { at: [-0.22, 1.86, -0.22], r: [0.26, 0.2, 0.18], d: [-0.05, 0.09, -0.07] }, // hump
    { at: [0, 1.7, -0.29], r: [0.04, 0.4, 0.1], d: [0, 0, 0.03] },
  ]);
  trunk.inflate((p) => {
    let d = (fbm(p[0] * 13, p[1] * 13 + p[2] * 9, 51, 4) - 0.5) * 0.034;
    if (p[1] < 1.45 && p[1] > 1.18 && p[2] > 0) d += Math.max(0, Math.sin(p[1] * 66)) * 0.013 * Math.max(0, 1 - Math.abs(p[0]) * 4) - 0.004;
    if (Math.abs(p[0]) < 0.014 && p[2] > 0.06) d -= 0.011;
    return d;
  });
  parts.push(trunk);
  // cavity lining, glowing heart and the ribs that cage it
  parts.push(organ([0.1, 1.665, 0.045], 0.115, 0.15, 0.055, { chest: 1 }, R_.gore, 6, 0.3));
  parts.push(group1(organ([0.088, 1.67, 0.1], 0.062, 0.08, 0.052, { core: 1 }, R_.core, 15, 0.26)));
  for (const [dx, dy] of [[-0.052, 0.07], [0.055, 0.042], [-0.045, -0.062]]) parts.push(group1(tube([[0.088 + dx * 0.6, 1.67 + dy * 0.6, 0.11], [0.088 + dx * 1.3, 1.67 + dy * 1.4, 0.08], [0.088 + dx * 1.8, 1.67 + dy * 2.0, 0.045]], [0.016, 0.012, 0.007], { rect: R_.core, w: { core: 0.5, chest: 0.5 }, seg: 6, sub: 4 })));
  for (let i = 0; i < 5; i++) {
    const y = 1.79 - i * 0.068, g = 0.006 + Math.sin((i / 4) * Math.PI) * 0.012;
    parts.push(tube([[0.268, y + 0.022, 0.025], [0.232, y + 0.008, 0.14], [0.168, y - 0.012, 0.188], [0.105 + g * 1.4, y - 0.03, 0.18]], [0.017, 0.019, 0.015, 0.0035], { rect: R_.bone, w: { chest: 1 }, seg: 8, sub: 4 }));
    parts.push(tube([[-0.024, y + 0.006, 0.145], [0.012, y - 0.012, 0.178], [0.052 - g * 1.4, y - 0.026, 0.183]], [0.017, 0.014, 0.0035], { rect: R_.bone, w: { chest: 1 }, seg: 8, sub: 4 }));
  }
  parts.push(tube([[-0.035, 1.84, 0.13], [-0.028, 1.65, 0.165], [-0.02, 1.47, 0.115]], [0.02, 0.025, 0.012], { rect: R_.bone, w: { chest: 1 }, seg: 8, sub: 4 }));
  // neck: thick, corded
  parts.push(muscle(limb([[[0, 1.9, -0.045], 0.13, 0.12, { chest: 0.85, neck: 0.15 }], [[0, 1.975, 0.0], 0.082, 0.082, { neck: 1 }], [[0, 2.045, 0.045], 0.068, 0.068, { neck: 0.5, head: 0.5 }], [[0, 2.085, 0.062], 0.056, 0.056, { head: 1 }]], R_.skin, { seg: 20 }), 8, 0.007, 28));
  for (const s of [-1, 1]) parts.push(tube([[0.17 * s, 1.88, 0.02], [0.082 * s, 1.97, 0.052], [0.056 * s, 2.075, 0.06]], [0.024, 0.019, 0.011], { rect: R_.gore, w: { neck: 0.7, chest: 0.3 }, seg: 8, sub: 4 }));
  // head and the crown of vertebrae, worn like a judge's wig
  const head = warpedHead([0, 2.035, 0.082], 1.14, { head: 'head', jaw: 'jaw' }, atlas);
  parts.push(...head);
  for (const s of [-1, 1]) {
    for (let col = 0; col < 3; col++) {
      for (let j = 0; j < 6 - col; j++) {
        const y = 2.26 - j * 0.055 - col * 0.016, x = (0.083 + Math.sin(Math.min(1, j / 2) * 1.57) * 0.018 - col * 0.012) * s, z = 0.075 - col * 0.052 - j * 0.006;
        parts.push(ellipsoid([x, y, z], 0.028 - col * 0.002, 0.022, 0.027, { rect: R_.bone, w: j < 3 ? { head: 1 } : { head: 0.6, neck: 0.4 }, seg: 10, rings: 5 }));
        parts.push(spike([[x, y, z], [x + 0.04 * s, y + 0.008 - j * 0.003, z - 0.012], [x + 0.062 * s, y - 0.012, z - 0.028]], 0.011, { rect: R_.bone, w: j < 3 ? { head: 1 } : { head: 0.6, neck: 0.4 }, seg: 5 }));
      }
    }
  }
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.1, x = Math.sin(a) * 0.078, h = 0.075 + (i % 2) * 0.035 + (i === 3 ? 0.04 : 0); parts.push(spike([[x, 2.265, 0.075 + Math.cos(a) * 0.03], [x * 1.4, 2.265 + h * 0.65, 0.045], [x * 1.65, 2.265 + h, -0.012]], 0.018, { rect: R_.bone, w: { head: 1 }, seg: 6 })); }
  // upper-back spurs
  for (let i = 0; i < 7; i++) { const y = 1.42 + i * 0.086, h = 0.08 + Math.sin((i / 6) * Math.PI) * 0.11; const z = -0.19 - Math.sin(Math.min(1, i / 4) * 1.57) * 0.07; parts.push(spike([[-0.02 - i * 0.012, y, z + 0.04], [-0.03 - i * 0.017, y + 0.05, z - h * 0.65], [-0.035 - i * 0.022, y + 0.12, z - h]], 0.032, { rect: R_.bone, w: i > 1 ? { chest: 1 } : { spine: 1 }, seg: 7 })); }

  // RIGHT ARM: calcified into a gavel
  {
    const A = at('armR'), E = at('foreR'), H = at('handR');
    parts.push(muscle(limb([[[-0.2, 1.86, -0.055], 0.11, 0.13, { chest: 0.6, armR: 0.4 }], [A, 0.145, 0.14, { armR: 0.8, clavR: 0.2 }], [mid(A, E, 0.4), 0.103, 0.108, { armR: 1 }], [mid(A, E, 0.78), 0.078, 0.082, { armR: 1 }], [E, 0.087, 0.088, { armR: 0.5, foreR: 0.5 }], [mid(E, H, 0.3), 0.105, 0.1, { foreR: 1 }], [mid(E, H, 0.7), 0.092, 0.09, { foreR: 1 }], [H, 0.075, 0.075, { foreR: 0.5, handR: 0.5 }]], R_.skin, { seg: 20 }), 61, 0.014, 21));
    // bone plates sheathing the forearm
    for (let i = 0; i < 4; i++) { const c = mid(E, H, 0.25 + i * 0.22); parts.push(organ([c[0] - 0.055, c[1], c[2]], 0.052, 0.058, 0.082, { foreR: i > 2 ? 0.5 : 1, ...(i > 2 ? { handR: 0.5 } : {}) }, R_.bone, 30 + i, 0.2)); }
    // the head of the gavel
    const cy = H[1] - 0.17, cx = H[0] - 0.005, cz = H[2] + 0.015;
    parts.push(limb([[H, 0.072, 0.072, { handR: 1 }], [[cx, cy + 0.07, cz], 0.078, 0.082, { handR: 1 }]], R_.bone, { seg: 14 }));
    const prof = [[-0.25, 0.085], [-0.232, 0.128], [-0.19, 0.134], [-0.172, 0.11], [-0.15, 0.103], [0, 0.115], [0.15, 0.103], [0.172, 0.11], [0.19, 0.134], [0.232, 0.128], [0.25, 0.085]];
    const mallet = loft(prof.map(([z, r], i) => ({ c: [cx, cy, cz + z], rx: r, rz: r, w: { handR: 1 }, v: i / 10 })), { seg: 26, sub: 2, n: 2.8, rect: R_.bone, caps: 'flat' });
    mallet.inflate((p) => (fbm(p[0] * 24, p[1] * 24 + p[2] * 17, 77, 4) - 0.5) * 0.03);
    parts.push(mallet);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; parts.push(spike([[cx + Math.cos(a) * 0.065, cy + Math.sin(a) * 0.065, cz + s * 0.235], [cx + Math.cos(a) * 0.085, cy + Math.sin(a) * 0.085, cz + s * 0.31]], 0.022, { rect: R_.tooth, w: { handR: 1 }, seg: 5, sub: 1 })); }
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; parts.push(tube([[H[0], H[1] + 0.05, H[2]], [cx + Math.sin(a) * 0.12, cy + Math.cos(a) * 0.1, cz + a * 0.12], [cx + Math.sin(a) * 0.11, cy - 0.06, cz + a * 0.15]], [0.024, 0.017, 0.007], { rect: R_.gore, w: { handR: 1 }, seg: 6, sub: 4 })); }
  }
  // LEFT ARM: flayed, ending in a long blade of fused bone
  {
    const A = at('armL'), E = at('foreL'), H = at('handL');
    parts.push(muscle(limb([[[0.21, 1.85, -0.05], 0.09, 0.11, { chest: 0.6, armL: 0.4 }], [A, 0.102, 0.11, { armL: 0.8, clavL: 0.2 }], [mid(A, E, 0.45), 0.07, 0.076, { armL: 1 }], [mid(A, E, 0.8), 0.048, 0.054, { armL: 1 }], [E, 0.058, 0.062, { armL: 0.5, foreL: 0.5 }], [mid(E, H, 0.3), 0.068, 0.062, { foreL: 1 }], [mid(E, H, 0.75), 0.04, 0.04, { foreL: 1 }], [H, 0.04, 0.036, { foreL: 0.5, handL: 0.5 }]], R_.skin, { seg: 18 }), 67, 0.011, 24));
    for (const s of [-1, 1]) parts.push(tube([[A[0] + 0.05, A[1], A[2] + s * 0.05], [E[0] + 0.045, E[1] + 0.02, E[2] + s * 0.055], [H[0] + 0.02, H[1] + 0.05, H[2] + s * 0.02]], [0.017, 0.019, 0.008], { rect: R_.gore, w: { armL: 0.5, foreL: 0.5 }, seg: 6, sub: 4 }));
    parts.push(limb([[H, 0.042, 0.038, { handL: 1 }], [[H[0] + 0.005, H[1] - 0.085, H[2] + 0.012], 0.035, 0.055, { handL: 1 }]], R_.skin, { seg: 12 }));
    for (let i = 0; i < 3; i++) { const b = [H[0] - 0.012, H[1] - 0.09, H[2] + 0.052 - i * 0.04]; parts.push(tube([b, [b[0] - 0.02, b[1] - 0.075, b[2] + 0.008]], [0.015, 0.011], { rect: R_.skin, w: { handL: 1 }, seg: 6 })); parts.push(claw([b[0] - 0.02, b[1] - 0.075, b[2] + 0.008], [-0.3, -0.95, 0.1], 0.085, 0.012, { handL: 1 }, 0.2)); }
    const blade = loft([[0.1, 0.018, 0.045], [-0.05, 0.016, 0.062], [-0.27, 0.014, 0.07], [-0.5, 0.011, 0.058], [-0.68, 0.007, 0.036], [-0.8, 0.0015, 0.004]].map(([dy, rx, rz], i) => ({ c: [E[0] + 0.1 + Math.sin(i / 5 * 2.4) * 0.03, H[1] + dy, H[2] - 0.01 + (i / 5) ** 2 * 0.2], rx, rz, w: dy > 0 ? { foreL: 0.7, handL: 0.3 } : { handL: 1 }, v: i / 5 })), { seg: 12, sub: 4, n: 1.5, rect: R_.bone, caps: 'flat' });
    parts.push(blade);
    for (let i = 0; i < 7; i++) { const y = H[1] - 0.04 - i * 0.087, z = H[2] - 0.058 + (i / 8) ** 2 * 0.24; parts.push(spike([[E[0] + 0.12, y, z], [E[0] + 0.125, y - 0.012, z - 0.045], [E[0] + 0.128, y - 0.045, z - 0.055]], 0.012, { rect: R_.tooth, w: { handL: 1 }, seg: 5 })); }
  }
  // legs: heavy, trousers burst at the knees, taloned bare feet
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const T = at(`thigh${S}`), K = at(`shin${S}`), F = at(`foot${S}`), TO = at(`toe${S}`);
    parts.push(muscle(limb([[[T[0] - s * 0.05, T[1] + 0.07, T[2]], 0.1, 0.12, { hips: 0.7, [`thigh${S}`]: 0.3 }], [mid(T, K, 0.12), 0.13, 0.14, { [`thigh${S}`]: 0.8, hips: 0.2 }], [mid(T, K, 0.5), 0.107, 0.115, { [`thigh${S}`]: 1 }], [mid(T, K, 0.87), 0.08, 0.087, { [`thigh${S}`]: 0.8, [`shin${S}`]: 0.2 }], [K, 0.084, 0.092, { [`thigh${S}`]: 0.5, [`shin${S}`]: 0.5 }], [mid(K, F, 0.18), 0.086, 0.092, { [`shin${S}`]: 1 }]], R_.pants, { seg: 20 }), 80, 0.009, 22));
    parts.push(muscle(limb([[mid(K, F, 0.1), 0.075, 0.078, { [`shin${S}`]: 1 }], [mid(K, F, 0.32), 0.09, 0.082, { [`shin${S}`]: 1 }, 0.115], [mid(K, F, 0.7), 0.055, 0.056, { [`shin${S}`]: 1 }], [F, 0.058, 0.062, { [`shin${S}`]: 0.5, [`foot${S}`]: 0.5 }]], R_.skin, { seg: 16 }), 81, 0.009, 26));
    parts.push(spike([[K[0], K[1] + 0.01, K[2] + 0.07], [K[0] + 0.01 * s, K[1] + 0.07, K[2] + 0.13], [K[0] + 0.015 * s, K[1] + 0.15, K[2] + 0.14]], 0.037, { rect: R_.bone, w: { [`shin${S}`]: 1 }, seg: 7 }));
    parts.push(loft([[-0.12, 0.07, 0.062, 0.05], [-0.03, 0.087, 0.075, 0.075], [0.08, 0.057, 0.094, 0.052], [0.16, 0.036, 0.098, 0.034]].map(([z, y, rx, ry], i) => ({ c: [F[0], y, z], rx, rz: ry, w: z < 0.1 ? { [`foot${S}`]: 1 } : { [`toe${S}`]: 1 }, v: i / 3 })), { seg: 16, sub: 3, rect: R_.skin, front: [0, 1, 0] }));
    for (let i = 0; i < 4; i++) { const x = F[0] + (i - 1.5) * 0.047, z = 0.2 - Math.abs(i - 1.5) * 0.016; parts.push(tube([[x, 0.045, 0.14], [x + (i - 1.5) * 0.007, 0.042, z + 0.02]], [0.027, 0.019], { rect: R_.skin, w: { [`toe${S}`]: 1 }, seg: 8 })); parts.push(claw([x + (i - 1.5) * 0.007, 0.042, z + 0.025], [(i - 1.5) * 0.1, -0.1, 0.99], 0.075, 0.016, { [`toe${S}`]: 1 }, 0.5)); }
  }
  // the robe: torn judicial gown hanging from shoulders and hips
  const robeTop = loft([[1.42, 0.225, 0.155, 0.175, { spine: 0.5, chest: 0.5 }, -0.038], [1.57, 0.305, 0.19, 0.218, { chest: 1 }, -0.05], [1.73, 0.37, 0.2, 0.258, { chest: 1 }, -0.06], [1.855, 0.362, 0.17, 0.258, { chest: 1 }, -0.065], [1.935, 0.25, 0.135, 0.205, { chest: 0.9, neck: 0.1 }, -0.05]].map(([y, rx, rz, rb, w, z]) => ({ c: [0, y, z], rx, rz, rb, w, v: (y - 1.02) / 0.95 })), { seg: 36, sub: 3, n: 2.3, axis: [0, 1, 0], rect: R_.cloth, caps: 'none', gap: (v) => 0.13 + (1 - clamp((v - 0.42) / 0.5)) * 0.05 });
  robeTop.sculpt([{ at: [-0.24, 1.87, -0.26], r: [0.28, 0.22, 0.2], d: [-0.055, 0.1, -0.082] }]);
  robeTop.inflate((p) => (fbm(p[0] * 11, p[1] * 11 + p[2] * 8, 99, 3) - 0.5) * 0.02);
  parts.push(robeTop);
  const skirt = loft([[0.34, 0.4, 0.25, 0.33], [0.55, 0.36, 0.22, 0.28], [0.8, 0.3, 0.19, 0.23], [1.0, 0.235, 0.155, 0.185], [1.17, 0.205, 0.135, 0.15], [1.44, 0.222, 0.152, 0.17]].map(([y, rx, rz, rb]) => ({ c: [0, y, -0.035], rx, rz, rb, w: { hips: 1 }, v: (y - 0.3) / 1.15 })), { seg: 40, sub: 4, axis: [0, 1, 0], rect: R_.cloth, caps: 'none', gap: (v) => 0.13 + (1 - v) * 0.05 });
  skirt.weights((p) => {
    const t = clamp((1.12 - p[1]) / 0.55), back = clamp(-p[2] * 5), S = p[0] > 0 ? 'L' : 'R';
    if (p[1] > 1.22) return { spine: 0.7, hips: 0.3 };
    const leg = t * (1 - back * 0.85) * clamp(Math.abs(p[0]) * 7), tail = t * back;
    return { hips: Math.max(0.001, 1 - leg * 0.75 - tail), [`thigh${S}`]: leg * 0.75, [p[1] > 0.72 ? `tail${S}` : `tail2${S}`]: tail };
  });
  skirt.warp((p) => { if (p[1] < 0.66) { const a = Math.atan2(p[0], p[2]); const cut = (Math.sin(a * 9) * 0.5 + 0.5) * 0.17 + (Math.sin(a * 23 + 2) * 0.5 + 0.5) * 0.1; p[1] += cut * clamp((0.66 - p[1]) / 0.3); } });
  skirt.inflate((p) => Math.sin(Math.atan2(p[0], p[2]) * 17) * 0.017 * clamp((1.1 - p[1]) / 0.5));
  parts.push(skirt);
  // shoulder mantle and the remains of one sleeve
  for (const side of [-1, 1]) {
    parts.push(drape((u, t) => {
      const a = lerp(-0.35, 3.45, u), c = Math.cos(a), n = Math.sin(a); // front, outward, back
      const hump = side < 0 ? 0.075 : 0;
      const x = side * (lerp(0.14, 0.3, Math.max(0, n)) + Math.max(0, n) * t * 0.2 + t * 0.07), z = -0.055 + c * (0.17 + t * 0.075) - (c < 0 ? hump * (1 - t) : 0);
      const y = 1.965 - t * (side < 0 ? 0.36 : 0.43) - Math.max(0, n) * (1 - t) * 0.012 + (side < 0 && c < 0 ? 0.08 * (1 - t) : 0) + (1 - t) * Math.max(0, n) * 0.02;
      return [x, y, z];
    }, (u, t) => { const out = Math.max(0, Math.sin(lerp(-0.35, 3.45, u))) * clamp(t * 1.6); return { chest: 1 - out * 0.75, [side > 0 ? 'armL' : 'armR']: out * 0.75 }; }, 810 + side, { nu: 24, tear: 0.42 }));
  }
  {
    const A = at('armL'), E = at('foreL');
    parts.push(drape((u, t) => { const a = u * TAU, c = mid(A, E, lerp(0.05, 0.92, t)), r = lerp(0.128, 0.098, t) + t * t * 0.025; return [c[0] + Math.sin(a) * r, c[1], c[2] + Math.cos(a) * r * 1.06]; }, (u, t) => (t > 0.86 ? { armL: 0.75, foreL: 0.25 } : { armL: 1 }), 820, { nu: 22, tear: 0.5 }));
  }
  // collar bands and a heavy chain of office
  for (const s of [-1, 1]) parts.push(loft([{ c: [0.04 * s, 1.95, 0.11], rx: 0.028, rz: 0.006 }, { c: [0.056 * s, 1.87, 0.165], rx: 0.036, rz: 0.006 }, { c: [0.062 * s, 1.74, 0.175], rx: 0.031, rz: 0.005 }], { seg: 8, sub: 3, rect: R_.tooth, w: { chest: 1 }, caps: 'flat' }));
  for (let i = 0; i <= 22; i++) { const t = i / 22, a = (t - 0.5) * 2, x = a * 0.285, y = 1.9 - (1 - a * a) * 0.42, z = 0.13 + (1 - a * a) * 0.075 - Math.abs(a) ** 4 * 0.08; parts.push(ellipsoid([x, y, z], 0.019, 0.014, 0.01, { rect: R_.tooth, w: y < 1.55 ? { spine: 0.5, chest: 0.5 } : { chest: 1 }, seg: 8, rings: 4 })); }
  parts.push(ellipsoid([0, 1.455, 0.2], 0.047, 0.056, 0.016, { rect: R_.tooth, w: { spine: 0.5, chest: 0.5 }, seg: 16, rings: 8 }));
  return finish(rig, parts, atlas, { kind: 'magistrate', height: 2.4 });
}

// ======================================================== MAGISTRATE, FORM II
export function buildBeast() {
  const k = 1.95, wide = 1.08;
  const rig = new Rig(quadDefs(k, wide), quadChains);
  const atlas = makeAtlas({ skin: 0x80545a, bruise: 0x38182e, pale: 0xb08c88, vein: 0x28081a, sores: 30, cloth: 0x191418, core: 0xf0701a }, 330);
  const parts = quadBody(rig, { k, wide, bulk: 1.28, arm: 1.5, leg: 1.34, spines: 2.0, claws: 1.15, seed: 9 });
  const v = (x, y, z) => [x * k * wide, y * k, z * k];
  // neck and the remains of the face, now framed by mandibles
  parts.push(muscle(limb([[v(0, 0.66, 0.26), 0.2, 0.19, { chest: 0.8, neck: 0.2 }], [v(0, 0.665, 0.37), 0.14, 0.14, { neck: 1 }], [v(0, 0.71, 0.46), 0.1, 0.1, { neck: 0.4, head: 0.6 }]], R_.skin, { seg: 22 }), 19, 0.016, 15));
  const head = warpedHead([0, 0.648 * k, 0.51 * k], 1.82, { head: 'head', jaw: 'jaw' }, atlas);
  parts.push(...head);
  for (const s of [-1, 1]) {
    parts.push(spike([v(0.05 * s, 0.69, 0.47), v(0.12 * s, 0.67, 0.55), v(0.1 * s, 0.62, 0.63), v(0.035 * s, 0.6, 0.66)], 0.062, { rect: R_.bone, w: { jaw: 0.8, head: 0.2 }, seg: 8, sub: 4 }));
    for (let i = 0; i < 4; i++) parts.push(spike([v((0.115 - i * 0.016) * s, 0.66 - i * 0.013, 0.555 + i * 0.026), v((0.08 - i * 0.016) * s, 0.66 - i * 0.012, 0.56 + i * 0.028)], 0.017, { rect: R_.tooth, w: { jaw: 0.8, head: 0.2 }, seg: 5, sub: 1 }));
    parts.push(spike([v(0.04 * s, 0.8, 0.5), v(0.1 * s, 0.9, 0.47), v(0.17 * s, 0.94, 0.37), v(0.21 * s, 0.91, 0.27)], 0.052, { rect: R_.bone, w: { head: 1 }, seg: 8, sub: 4 }));
  }
  for (let i = 0; i < 6; i++) parts.push(ellipsoid(v((i - 2.5) * 0.024, 0.815 - Math.abs(i - 2.5) * 0.008, 0.49), 0.035, 0.032, 0.035, { rect: R_.bone, w: { head: 1 }, seg: 8, rings: 5 }));
  parts.push(organ(v(0, 0.57, 0.4), 0.11, 0.1, 0.14, { sac: 1 }, R_.sac, 5, 0.18));
  // glowing sacs along the back: the weak points
  const sac = (bone, r, seed) => {
    const c = rig.restOf(bone).toArray();
    parts.push(group1(organ([c[0], c[1] + r * 0.4, c[2]], r, r * 0.92, r * 1.08, { [bone]: 1 }, R_.core, seed, 0.2)));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; parts.push(tube([[c[0] + Math.cos(a) * r * 1.2, c[1] - r * 0.2, c[2] + Math.sin(a) * r * 1.25], [c[0] + Math.cos(a) * r * 1.03, c[1] + r * 0.45, c[2] + Math.sin(a) * r * 1.08], [c[0] + Math.cos(a + 0.35) * r * 0.58, c[1] + r * 1.14, c[2] + Math.sin(a + 0.35) * r * 0.62]], [r * 0.2, r * 0.13, r * 0.045], { rect: R_.gore, w: { [bone]: 1 }, seg: 6, sub: 4 })); }
  };
  sac('sacA', 0.16, 41); sac('sacB', 0.125, 42); sac('sacC', 0.105, 43);
  // rags of the gown still caught on the spurs
  for (const side of [-1, 1]) {
    parts.push(drape((u, t) => {
      const z = lerp(-0.3, 0.17, u), swell = 0.5 + 0.5 * Math.sin(u * 2.7 + 0.3);
      const x = side * (0.04 + Math.sin(t * 1.75) * (0.15 + swell * 0.075)), y = 0.768 + Math.sin(u * 3.1) * 0.012 - Math.pow(t, 1.5) * (side > 0 ? 0.29 : 0.37);
      return v(x, y, z - t * 0.075);
    }, (u) => (u < 0.4 ? { spine: 1 } : u < 0.6 ? { spine: 0.5, chest: 0.5 } : { chest: 1 }), 700 + side, { nu: 22, tear: 0.55 }));
  }
  return finish(rig, parts, atlas, { kind: 'beast', quad: true, k });
}

// ======================================================= MAGISTRATE, FORM III
export const TENDRILS = 6, TSEG = 7;
const tendrilBase = (i) => { const a = [-2.35, -1.55, -0.85, 0.85, 1.55, 2.35][i]; return { a, base: [Math.sin(a) * 0.82, 0.38, Math.cos(a) * 0.62 - 0.1] }; };

export function colossusDefs() {
  const d = [['root', null, [0, 0, 0]], ['base', 'root', [0, 0.35, -0.2]], ['spine', 'base', [0, 0.95, -0.22]], ['chest', 'spine', [0, 1.55, -0.12]], ['neck', 'chest', [0, 2.35, 0.05]], ['head', 'neck', [0, 2.55, 0.17]], ['jaw', 'head', [0, 2.6, 0.16]], ['heart', 'chest', [0, 1.62, 0.3]], ['ribL', 'chest', [0.42, 1.65, 0.15]], ['ribR', 'chest', [-0.42, 1.65, 0.15]]];
  for (const [S, s] of [['L', 1], ['R', -1]]) d.push([`arm${S}`, 'chest', [0.55 * s, 2.12, -0.1]], [`fore${S}`, `arm${S}`, [1.18 * s, 1.55, -0.02]], [`hand${S}`, `fore${S}`, [1.3 * s, 0.72, 0.42]]);
  for (let i = 0; i < TENDRILS; i++) {
    const { a, base } = tendrilBase(i);
    for (let j = 0; j < TSEG; j++) d.push([`t${i}_${j}`, j ? `t${i}_${j - 1}` : 'base', [base[0] + Math.sin(a) * j * 0.27, base[1] - Math.min(j, 3) * 0.095, base[2] + Math.cos(a) * j * 0.27]]);
  }
  return d;
}

export function buildColossus() {
  const rig = new Rig(colossusDefs(), { armL: { upper: 'armL', lower: 'foreL', end: 'handL', hint: [0, 0.5, -1] }, armR: { upper: 'armR', lower: 'foreR', end: 'handR', hint: [0, 0.5, -1] } });
  const at = (n) => rig.restOf(n).toArray();
  const atlas = makeAtlas({ skin: 0x76585a, bruise: 0x2c1428, pale: 0xa88c84, vein: 0x1c0612, sores: 44, cloth: 0x161216, core: 0xff7a14, sac: 0x8c4438 }, 440);
  const parts = [], R = rng(901);
  // the rooted mass
  const mound = loft([[0.02, 1.12, 0.86], [0.16, 1.0, 0.77], [0.38, 0.8, 0.62], [0.66, 0.58, 0.47], [0.95, 0.44, 0.36], [1.12, 0.38, 0.3]].map(([y, rx, rz], i) => ({ c: [0, y, -0.2], rx, rz, w: y < 0.5 ? { base: 1 } : y < 0.8 ? { base: 0.5, spine: 0.5 } : { spine: 1 }, v: i / 5 })), { seg: 44, sub: 4, axis: [0, 1, 0], rect: R_.skin, capStart: 'flat', capEnd: 'flat' });
  mound.inflate((p) => (fbm(p[0] * 5.5, p[1] * 6 + p[2] * 4, 5, 4) - 0.5) * 0.24 + Math.sin(Math.atan2(p[0], p[2] + 0.2) * 13 + p[1] * 7) * 0.032);
  parts.push(mound);
  for (let i = 0; i < 17; i++) { const a = (i / 17) * TAU + R() * 0.2, y = R.range(0.12, 0.6), rr = 0.95 - y * 0.7; parts.push(organ([Math.sin(a) * rr, y, Math.cos(a) * rr * 0.76 - 0.2], 0.08 + R() * 0.09, 0.07 + R() * 0.08, 0.08 + R() * 0.07, { base: 1 }, R() < 0.5 ? R_.sac : R_.gore, 200 + i, 0.24)); }
  // swallowed victims: skulls and limbs surfacing from the mass
  for (let i = 0; i < 5; i++) { const a = [-0.65, 0.35, 0.9, -1.4, 1.9][i], y = [0.42, 0.58, 0.28, 0.3, 0.4][i], rr = 0.98 - y * 0.68, c = [Math.sin(a) * rr, y, Math.cos(a) * rr * 0.78 - 0.18];
    parts.push(organ(c, 0.082, 0.1, 0.08, { base: 1 }, R_.bone, 300 + i, 0.1));
    for (const s of [-1, 1]) parts.push(ellipsoid([c[0] + Math.cos(a) * s * 0.032 + Math.sin(a) * 0.068, c[1] + 0.016, c[2] - Math.sin(a) * s * 0.032 + Math.cos(a) * 0.068], 0.02, 0.023, 0.018, { rect: R_.dark, w: { base: 1 }, seg: 8, rings: 5 }));
    parts.push(ellipsoid([c[0] + Math.sin(a) * 0.072, c[1] - 0.046, c[2] + Math.cos(a) * 0.072], 0.028, 0.034, 0.018, { rect: R_.dark, w: { base: 1 }, seg: 8, rings: 5 }));
    const h = [c[0] + Math.sin(a + 0.5) * 0.28, c[1] + 0.14, c[2] + Math.cos(a + 0.5) * 0.26];
    parts.push(tube([[c[0], c[1] - 0.08, c[2]], [(c[0] + h[0]) / 2, c[1] + 0.17, (c[2] + h[2]) / 2], h], [0.047, 0.032, 0.021], { rect: R_.skin, w: { base: 1 }, seg: 8, sub: 4 }));
    for (let f = 0; f < 4; f++) parts.push(tube([h, [h[0] + Math.sin(a) * 0.045 + (f - 1.5) * 0.019, h[1] + 0.05, h[2] + Math.cos(a) * 0.045], [h[0] + Math.sin(a) * 0.08 + (f - 1.5) * 0.03, h[1] + 0.025, h[2] + Math.cos(a) * 0.08]], [0.012, 0.009, 0.005], { rect: R_.skin, w: { base: 1 }, seg: 5, sub: 3 }));
  }
  // torso rising out of it
  const torso = loft([[0.9, 0.4, 0.28, 0.31, { spine: 1 }, -0.22], [1.15, 0.35, 0.2, 0.3, { spine: 0.8, chest: 0.2 }, -0.22], [1.4, 0.48, 0.2, 0.34, { chest: 0.8, spine: 0.2 }, -0.17], [1.65, 0.61, 0.22, 0.39, { chest: 1 }, -0.14], [1.95, 0.69, 0.28, 0.43, { chest: 1 }, -0.13], [2.16, 0.6, 0.25, 0.39, { chest: 1 }, -0.11], [2.32, 0.35, 0.18, 0.27, { chest: 0.8, neck: 0.2 }, -0.05], [2.4, 0.16, 0.13, 0.15, { chest: 0.4, neck: 0.6 }, 0.03]].map(([y, rx, rz, rb, w, z]) => ({ c: [0, y, z], rx, rz, rb, w, v: (y - 0.9) / 1.5 })), { seg: 48, sub: 4, n: 2.25, axis: [0, 1, 0], rect: R_.skin, capStart: 'flat', capEnd: 'flat' });
  torso.sculpt([{ at: [0, 1.62, 0.1], r: [0.35, 0.38, 0.3], d: [0, 0, -0.27] }, { at: [0.33, 2.02, 0.12], r: [0.28, 0.2, 0.22], d: [0.02, 0, 0.075], mirror: true }, { at: [0, 1.95, -0.55], r: [0.07, 0.7, 0.2], d: [0, 0, 0.07] }, { at: [0.4, 2.12, -0.42], r: [0.32, 0.3, 0.3], d: [0.06, 0.1, -0.1], mirror: true }]);
  torso.inflate((p) => (fbm(p[0] * 8, p[1] * 8 + p[2] * 6, 15, 4) - 0.5) * 0.075 + (p[1] < 1.45 && p[2] > -0.1 ? Math.max(0, Math.sin(p[1] * 38)) * 0.024 - 0.008 : 0));
  parts.push(torso);
  // the exposed heart and the vessels feeding it
  parts.push(organ([0, 1.62, 0.03], 0.3, 0.34, 0.09, { chest: 1 }, R_.gore, 21, 0.35));
  const heart = organ([0, 1.62, 0.17], 0.17, 0.215, 0.14, { heart: 1 }, R_.core, 33, 0.22);
  heart.sculpt([{ at: [0, 1.84, 0.2], r: [0.07, 0.1, 0.15], d: [0, -0.06, 0] }, { at: [-0.05, 1.4, 0.18], r: [0.18, 0.15, 0.18], d: [-0.02, -0.035, 0] }]);
  parts.push(group1(heart));
  for (const [dx, dy, dz] of [[0.3, 0.28, -0.04], [-0.31, 0.24, -0.02], [0.28, -0.28, -0.05], [-0.25, -0.32, -0.03], [0.04, 0.36, 0.02], [-0.02, -0.4, -0.02]]) parts.push(group1(tube([[dx * 0.35, 1.62 + dy * 0.45, 0.24], [dx * 0.8, 1.62 + dy * 0.78, 0.22 + dz], [dx * 1.12, 1.62 + dy * 1.14, 0.09 + dz]], [0.05, 0.034, 0.024], { rect: R_.core, w: { heart: 0.45, chest: 0.55 }, seg: 8, sub: 5 })));
  // ribs that swing open like doors
  for (const [S, s] of [['L', 1], ['R', -1]]) for (let i = 0; i < 5; i++) {
    const y = 1.96 - i * 0.16, len = 1 - Math.abs(i - 2) * 0.07;
    parts.push(tube([[0.52 * s, y + 0.06, 0.04], [0.44 * s * len, y + 0.025, 0.28], [0.25 * s * len, y - 0.018, 0.38], [0.035 * s, y - 0.075 + (s > 0 ? 0.03 : 0), 0.355]], [0.052, 0.052, 0.036, 0.007], { rect: R_.bone, w: { [`rib${S}`]: 1 }, seg: 10, sub: 5 }));
    parts.push(spike([[0.44 * s * len, y + 0.035, 0.28], [0.5 * s * len, y + 0.09, 0.39]], 0.027, { rect: R_.tooth, w: { [`rib${S}`]: 1 }, seg: 5, sub: 1 }));
  }
  // neck, head, crown
  parts.push(muscle(limb([[[0, 2.27, -0.04], 0.21, 0.19, { chest: 0.85, neck: 0.15 }], [[0, 2.42, 0.07], 0.13, 0.13, { neck: 1 }], [[0, 2.54, 0.12], 0.115, 0.115, { neck: 0.4, head: 0.6 }]], R_.skin, { seg: 24 }), 28, 0.022, 14));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) parts.push(tube([[(0.38 - i * 0.07) * s, 2.18 - i * 0.02, 0.05 + i * 0.05], [(0.17 - i * 0.02) * s, 2.38, 0.14 + i * 0.02], [(0.09 - i * 0.015) * s, 2.57, 0.15 + i * 0.02]], [0.043, 0.027, 0.015], { rect: R_.gore, w: { neck: 0.7, chest: 0.3 }, seg: 8, sub: 4 }));
  parts.push(...warpedHead([0, 2.46, 0.16], 1.95, { head: 'head', jaw: 'jaw' }, atlas));
  for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 3.7, h = 0.19 + (i % 2) * 0.13 + (i === 6 ? 0.1 : 0); parts.push(spike([[Math.sin(a) * 0.14, 2.86, 0.14 + Math.cos(a) * 0.09], [Math.sin(a) * 0.27, 2.88 + h * 0.65, 0.08 + Math.cos(a) * 0.1], [Math.sin(a) * 0.33, 2.86 + h, -0.03 + Math.cos(a) * 0.07]], 0.04, { rect: R_.bone, w: { head: 1 }, seg: 7 })); parts.push(ellipsoid([Math.sin(a) * 0.145, 2.855, 0.14 + Math.cos(a) * 0.095], 0.047, 0.04, 0.044, { rect: R_.bone, w: { head: 1 }, seg: 9, rings: 5 })); }
  // great spurs from the back
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, y = 1.35 + (i >> 1) * 0.19, h = 0.28 + R() * 0.36; parts.push(spike([[s * (0.16 + R() * 0.22), y, -0.44], [s * (0.32 + R() * 0.28), y + h * 0.55, -0.5 - h * 0.55], [s * (0.38 + R() * 0.42), y + h * 1.16, -0.48 - h * 0.68]], 0.075, { rect: R_.bone, w: { chest: 1 }, seg: 8, sub: 4 })); }
  // arms: long, knuckled, ending in rakes of bone
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const A = at(`arm${S}`), E = at(`fore${S}`), H = at(`hand${S}`);
    parts.push(muscle(limb([[[0.34 * s, 2.15, -0.12], 0.17, 0.2, { chest: 0.7, [`arm${S}`]: 0.3 }], [A, 0.21, 0.2, { [`arm${S}`]: 0.8, chest: 0.2 }], [mid(A, E, 0.45), 0.135, 0.14, { [`arm${S}`]: 1 }], [mid(A, E, 0.83), 0.09, 0.095, { [`arm${S}`]: 1 }], [E, 0.115, 0.115, { [`arm${S}`]: 0.5, [`fore${S}`]: 0.5 }], [mid(E, H, 0.25), 0.155, 0.15, { [`fore${S}`]: 1 }], [mid(E, H, 0.65), 0.105, 0.1, { [`fore${S}`]: 1 }], [H, 0.082, 0.082, { [`fore${S}`]: 0.5, [`hand${S}`]: 0.5 }]], R_.skin, { seg: 24 }), 90 + s, 0.027, 13));
    parts.push(spike([E, [E[0] + 0.14 * s, E[1] + 0.16, E[2] - 0.18], [E[0] + 0.18 * s, E[1] + 0.34, E[2] - 0.25]], 0.085, { rect: R_.bone, w: { [`fore${S}`]: 1 }, seg: 8, sub: 4 }));
    for (let i = 0; i < 3; i++) { const c = mid(A, E, 0.2 + i * 0.27); parts.push(organ([c[0] + 0.06 * s, c[1] + 0.085, c[2]], 0.085, 0.065, 0.1, { [`arm${S}`]: 1 }, R_.bone, 400 + i, 0.24)); }
    parts.push(organ([H[0], H[1] - 0.08, H[2] + 0.03], 0.125, 0.13, 0.12, { [`hand${S}`]: 1 }, R_.skin, 95, 0.2));
    for (let i = 0; i < 4; i++) {
      const sp = (i - 1.5) * 0.085, b = [H[0] + sp * 0.7, H[1] - 0.13, H[2] + 0.075 - Math.abs(i - 1.5) * 0.015];
      const m = [H[0] + sp * 1.35, H[1] - 0.36, H[2] + 0.18], t = [H[0] + sp * 1.7, H[1] - 0.58, H[2] + 0.2];
      parts.push(tube([b, m], [0.048, 0.034], { rect: R_.skin, w: { [`hand${S}`]: 1 }, seg: 9 }));
      parts.push(spike([m, [t[0], (m[1] + t[1]) / 2, t[2] + 0.04], t, [t[0] - sp * 0.2, t[1] - 0.08, t[2] - 0.075]], 0.036, { rect: R_.bone, w: { [`hand${S}`]: 1 }, seg: 7, sub: 3 }));
    }
  }
  // tendrils
  for (let i = 0; i < TENDRILS; i++) {
    const rows = [];
    for (let j = 0; j < TSEG; j++) { const c = at(`t${i}_${j}`), r = 0.14 * (1 - j / (TSEG + 0.6)); rows.push([c, r, r * 0.9, { [`t${i}_${j}`]: 1 }]); if (j < TSEG - 1) { const n = at(`t${i}_${j + 1}`); rows.push([mid(c, n, 0.5), r * 0.94, r * 0.86, { [`t${i}_${j}`]: 0.5, [`t${i}_${j + 1}`]: 0.5 }]); } }
    const t = limb(rows, R_.skin, { seg: 14, sub: 2 });
    t.inflate((p) => Math.sin(Math.hypot(p[0], p[2]) * 52) * 0.0105);
    parts.push(t);
    const tip = at(`t${i}_${TSEG - 1}`), { a } = tendrilBase(i);
    parts.push(spike([tip, [tip[0] + Math.sin(a) * 0.2, tip[1] + 0.025, tip[2] + Math.cos(a) * 0.2], [tip[0] + Math.sin(a) * 0.36, tip[1] - 0.012, tip[2] + Math.cos(a) * 0.36]], 0.047, { rect: R_.bone, w: { [`t${i}_${TSEG - 1}`]: 1 }, seg: 7, sub: 4 }));
    for (let j = 1; j < TSEG - 1; j += 2) { const c = at(`t${i}_${j}`), r = 0.14 * (1 - j / (TSEG + 0.6)); parts.push(spike([[c[0], c[1] + r * 0.7, c[2]], [c[0] + Math.sin(a) * 0.05, c[1] + r + 0.11, c[2] + Math.cos(a) * 0.05]], r * 0.33, { rect: R_.tooth, w: { [`t${i}_${j}`]: 1 }, seg: 5, sub: 1 })); }
  }
  // the gown, now a shredded mantle
  for (const side of [-1, 1]) {
    parts.push(drape((u, t) => {
      const a = side * lerp(1.15, 2.85, u), r = 0.55 + Math.sin(t * 2.4) * 0.26 + t * 0.09;
      return [Math.sin(a) * r, 2.22 - t * 1.42 - (1 - u) * t * 0.09, Math.cos(a) * r * 0.7 - 0.17];
    }, () => ({ chest: 1 }), 830 + side, { nu: 22, nt: 14, tear: 0.4 }));
  }
  return finish(rig, parts, atlas, { kind: 'colossus', height: 3.1 });
}

