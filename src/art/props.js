// Set dressing. Furniture, architecture and machinery are assembled from bevelled
// solids, turned (lathed) profiles and swept tubes, textured in world space and
// merged to one mesh per material.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Part, loft, tube, loop, spike, ellipsoid, assemble } from './loft.js';
import { surface, signTexture, windowTexture, clockTexture, paperTexture, makeCanvas, canvasTexture, stain, speckle } from './textures.js';
import { rng, TAU } from '../core/util.js';

export { spike };

// ------------------------------------------------------------------ materials
const SURF = {
  wood: ['wood', 0x6a4226, 1.1], darkwood: ['wood', 0x3c2416, 1.1], oak: ['wood', 0x8c6638, 1.1], planks: ['planks', 0x594028, 0.55], panel: ['panel', 0x4c2e1c, 0.8],
  marble: ['marble', 0xb9ae9a, 0.55, { plain: true }], marbleDark: ['marble', 0x5c544a, 0.6, { plain: true }], marbleFloor: ['marble', 0xb9ae9a, 0.28], stone: ['stone', 0x77736a, 0.45], concrete: ['concrete', 0x66635c, 0.42],
  plaster: ['plaster', 0x938a76, 0.4], plasterGreen: ['plaster', 0x65715f, 0.4], plasterBlue: ['plaster', 0x586470, 0.4], wallpaper: ['wallpaper', 0x4a5a48, 0.65], wallpaperRed: ['wallpaper', 0x54302c, 0.65],
  brick: ['brick', 0x6c4232, 0.55], carpet: ['carpet', 0x5a2222, 0.4], carpetGreen: ['carpet', 0x2c4434, 0.4], tiles: ['tiles', 0x93a29a, 0.7], tilesDark: ['tiles', 0x4c5654, 0.7], asphalt: ['asphalt', 0x34363a, 0.3],
  metal: ['metal', 0x6a6e70, 0.9, { rust: 0.2 }], greenmetal: ['metal', 0x47584a, 0.9, { rust: 0.17 }], bluemetal: ['metal', 0x3a4656, 0.9, { rust: 0.15 }], rustmetal: ['metal', 0x6e4c34, 0.8, { rust: 1 }], darkmetal: ['metal', 0x2b2e31, 0.9, { rust: 0.12 }], rivets: ['metal', 0x50504c, 0.7, { rivets: true, rust: 0.55 }],
  fabric: ['fabric', 0x5c2f2a, 1.4], fabricGreen: ['fabric', 0x3a4c3a, 1.4], fabricGray: ['fabric', 0x5a5c60, 1.4], leather: ['leather', 0x4a2a1c, 1.2], leatherBlack: ['leather', 0x1c1a1a, 1.2],
};
const PLAIN = {
  brass: [0xb08c42, 60], gold: [0xd0ac52, 70], steel: [0xa0a8ae, 55], chrome: [0xc8d0d6, 90], black: [0x121213, 12], rubber: [0x161616, 4], white: [0xd6d4cb, 20], cream: [0xcabf9c, 12], red: [0x8e1e18, 30], darkred: [0x4c100e, 16],
  green: [0x2e5a3a, 24], blue: [0x24407a, 28], navy: [0x1a2438, 20], yellow: [0xc4a018, 24], paintWhite: [0xb8bcb6, 40], ambulance: [0xcfd0c8, 55], bronze: [0x6c5634, 45], iron: [0x2c2a28, 24], copper: [0x9a5a38, 55], bone: [0xc8bc98, 8],
};
/** World units to texture repeats for a named surface. */
export const texScale = (name) => SURF[name]?.[2] ?? 1;
const matCache = new Map();
export function mat(name) {
  let m = matCache.get(name);
  if (m) return m;
  if (SURF[name]) {
    const [kind, color, , opt] = SURF[name];
    const t = surface(kind, color, opt || {});
    m = new THREE.MeshLambertMaterial({ map: t.map, bumpMap: t.bump || null, bumpScale: 1.6 });
  } else if (PLAIN[name]) {
    const [color, shin] = PLAIN[name];
    m = new THREE.MeshPhongMaterial({ color, shininess: shin, specular: new THREE.Color(shin > 40 ? 0x666050 : 0x1c1c1c) });
  } else if (name === 'glass') m = new THREE.MeshPhongMaterial({ color: 0x9ab8c4, transparent: true, opacity: 0.2, shininess: 120, specular: 0xffffff, depthWrite: false });
  else if (name === 'glassDirty') m = new THREE.MeshPhongMaterial({ color: 0x6a7a68, transparent: true, opacity: 0.38, shininess: 80, depthWrite: false });
  else if (name === 'water') m = new THREE.MeshPhongMaterial({ color: 0x142028, transparent: true, opacity: 0.82, shininess: 160, specular: 0x8899aa });
  else if (name === 'glowWarm') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.75, 0.95) });
  else if (name === 'glowCool') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.9, 2.3) });
  else if (name === 'glowGreen') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.1, 0.7) });
  else if (name === 'glowRed') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.22, 0.1) });
  else if (name === 'glowBlue') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.7, 2.4) });
  else if (name === 'glowAmber') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.05, 0.15) });
  else if (name === 'dim') m = new THREE.MeshLambertMaterial({ color: 0x1a1a18 });
  else throw new Error(`Unknown material ${name}`);
  m.name = name;
  matCache.set(name, m);
  return m;
}
export const texMat = (tex, o = {}) => (o.glow ? new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(o.glow, o.glow, o.glow), transparent: !!o.transparent }) : new THREE.MeshLambertMaterial({ map: tex, transparent: !!o.transparent, alphaTest: o.alphaTest ?? 0 }));

function worldUV(geo, k) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    f.copy(b).sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
    for (let j = 0; j < 3; j++) {
      const v = j === 0 ? a : j === 1 ? b : c;
      let u, w;
      if (ay >= ax && ay >= az) { u = v.x; w = v.z; } else if (ax >= az) { u = v.z; w = v.y; } else { u = v.x; w = v.y; }
      uv[(i + j) * 2] = u * k; uv[(i + j) * 2 + 1] = w * k;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler();
/** Collects solids per material and merges them. */
export class Kit {
  constructor() { this.m = new Map(); this.extra = []; }

  add(name, ...things) {
    let list = this.m.get(name);
    if (!list) this.m.set(name, (list = []));
    for (const t of things.flat(3)) {
      if (!t) continue;
      if (t instanceof Part) { const g = assemble([t]).toNonIndexed(); list.push(g); } else list.push(t.index ? t.toNonIndexed() : t);
    }
    return this;
  }

  obj(o) { this.extra.push(o); return this; }

  build({ cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [name, list] of this.m) {
      for (const g of list) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.clearGroups(); }
      const merged = mergeGeometries(list, false);
      worldUV(merged, SURF[name]?.[2] ?? 1);
      const mesh = new THREE.Mesh(merged, mat(name));
      const clear = name.startsWith('glass') || name === 'water' || name.startsWith('glow');
      mesh.castShadow = cast && !clear; mesh.receiveShadow = receive && !clear;
      group.add(mesh);
    }
    for (const o of this.extra) group.add(o);
    return group;
  }
}

// --------------------------------------------------------------------- solids
/** Bevelled box centred at (x,y,z). */
export function box(x, y, z, w, h, d, o = {}) {
  const b = Math.min(o.b ?? 0.012, w * 0.45, h * 0.45, d * 0.45);
  const pts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const hx = (w / 2) * sx, hy = (h / 2) * sy, hz = (d / 2) * sz;
    pts.push(new THREE.Vector3(hx, hy - b * sy, hz - b * sz), new THREE.Vector3(hx - b * sx, hy, hz - b * sz), new THREE.Vector3(hx - b * sx, hy - b * sy, hz));
  }
  const g = new ConvexGeometry(pts);
  if (o.rx || o.ry || o.rz) g.applyQuaternion(_q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)));
  g.translate(x, y, z);
  return g;
}
/** Turned profile standing on Y: [[y, radius], ...] */
export const lathe = (x, z, profile, o = {}) => loft(profile.map(([y, r]) => ({ c: [x, y, z], rx: r, rz: r * (o.squash ?? 1) })), { seg: o.seg ?? 16, caps: 'flat', axis: [0, 1, 0], n: o.n ?? 2, mod: o.mod });
export const rod = (a, b, r, o = {}) => tube([a, b], r, { seg: o.seg ?? 8, caps: 'flat', ...o });
export const pipe = (points, r, o = {}) => tube(points, r, { seg: o.seg ?? 10, sub: o.sub ?? 1, caps: 'flat' });
export const ring = (c, radius, thick, o = {}) => {
  const ax = o.axis ?? 'y';
  return loop((t) => { const a = t * TAU, u = Math.cos(a) * radius, v = Math.sin(a) * radius; return ax === 'y' ? [c[0] + u, c[1], c[2] + v] : ax === 'z' ? [c[0] + u, c[1] + v, c[2]] : [c[0], c[1] + v, c[2] + u]; }, thick, { steps: o.steps ?? 24, seg: o.seg ?? 6, front: ax === 'y' ? [0, 1, 0] : ax === 'z' ? [0, 0, 1] : [1, 0, 0] });
};
export const ball = (x, y, z, r, o = {}) => ellipsoid([x, y, z], r, o.ry ?? r, o.rz ?? r, { seg: o.seg ?? 12, rings: o.rings ?? 7 });
/** Flat textured panel facing +Z. */
export function panel(w, h, material, x = 0, y = 0, z = 0, ry = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ');
  return m;
}
export const sign = (lines, w, h, o = {}) => panel(w, h, texMat(signTexture(lines, { w: Math.round(w * 400), h: Math.round(h * 400), size: Math.round(h * 400 / (lines.length + 1)), ...o }), { glow: o.glow }), o.x || 0, o.y || 0, o.z || 0, o.ry || 0, o.rx || 0);

// ------------------------------------------------------------- architecture
export function column(h = 4.2, r = 0.26, material = 'marble') {
  const k = new Kit();
  k.add('marbleDark', box(0, 0.09, 0, r * 2.9, 0.18, r * 2.9, { b: 0.03 }));
  k.add(material, lathe(0, 0, [[0.18, r * 1.34], [0.23, r * 1.4], [0.28, r * 1.3], [0.31, r * 1.12], [0.35, r * 1.2], [0.38, r * 1.04]], { seg: 28 }));
  k.add(material, lathe(0, 0, [[0.38, r], [1.1, r * 1.02], [h * 0.65, r * 0.94], [h - 0.42, r * 0.86]], { seg: 64, mod: (u) => 1 - Math.pow(Math.abs(Math.sin(u * Math.PI * 16)), 0.6) * 0.055 }));
  k.add(material, lathe(0, 0, [[h - 0.42, r * 0.9], [h - 0.38, r * 1.04], [h - 0.34, r * 0.92], [h - 0.28, r * 1.02], [h - 0.16, r * 1.36]], { seg: 28 }));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.add(material, spike([[Math.cos(a) * r, h - 0.36, Math.sin(a) * r], [Math.cos(a) * r * 1.3, h - 0.24, Math.sin(a) * r * 1.3], [Math.cos(a) * r * 1.52, h - 0.21, Math.sin(a) * r * 1.52]], 0.045, { flat: 0.5 })); }
  k.add('marbleDark', box(0, h - 0.08, 0, r * 3.1, 0.16, r * 3.1, { b: 0.03 }));
  return k.build();
}

export function balustrade(len, o = {}) {
  const k = new Kit(), n = Math.max(2, Math.round(len / 0.24)), m = o.mat ?? 'darkwood';
  for (let i = 0; i <= n; i++) { const x = -len / 2 + (i / n) * len; k.add(m, lathe(x, 0, [[0.06, 0.032], [0.14, 0.045], [0.2, 0.022], [0.34, 0.05], [0.5, 0.025], [0.72, 0.018], [0.8, 0.03], [0.86, 0.026]], { seg: 10 })); }
  k.add(m, box(0, 0.035, 0, len + 0.1, 0.07, 0.14), box(0, 0.9, 0, len + 0.1, 0.085, 0.15, { b: 0.035 }));
  for (const s of [-1, 1]) { k.add(m, box((s * len) / 2, 0.52, 0, 0.14, 1.04, 0.14, { b: 0.02 })); k.add('brass', ball((s * len) / 2, 1.1, 0, 0.062)); }
  return k.build();
}

/** Door leaf + frame centred on x=0, standing at z=0, facing +Z. */
export function door(kind = 'wood', w = 1.15, h = 2.35, o = {}) {
  const k = new Kit();
  const frame = kind === 'metal' || kind === 'gate' ? 'darkmetal' : 'darkwood';
  k.add(frame, box(-w / 2 - 0.07, h / 2 + 0.04, 0, 0.14, h + 0.08, 0.2), box(w / 2 + 0.07, h / 2 + 0.04, 0, 0.14, h + 0.08, 0.2), box(0, h + 0.1, 0, w + 0.34, 0.15, 0.24), box(0, h + 0.2, 0.01, w + 0.44, 0.06, 0.28));
  const leaf = (cx, lw, hinge) => {
    if (kind === 'wood' || kind === 'double') {
      k.add('wood', box(cx, h / 2, -0.015, lw - 0.012, h - 0.01, 0.07));
      for (const [y, ph] of [[h * 0.2, h * 0.26], [h * 0.52, h * 0.28], [h * 0.82, h * 0.2]]) {
        k.add('darkwood', box(cx, y, 0.022, lw * 0.72, ph, 0.022, { b: 0.01 }));
        k.add('wood', box(cx, y, 0.036, lw * 0.56, ph - lw * 0.15, 0.02, { b: 0.018 }));
      }
      const kx = cx + hinge * (lw / 2 - 0.11);
      k.add('brass', ball(kx, 1.05, 0.095, 0.036), rod([kx, 1.05, 0.03], [kx, 1.05, 0.08], 0.013), box(kx, 1.02, 0.028, 0.055, 0.17, 0.012));
    } else if (kind === 'metal') {
      k.add('greenmetal', box(cx, h / 2, -0.015, lw - 0.012, h - 0.01, 0.075));
      for (const y of [0.18, h * 0.5, h - 0.18]) k.add('darkmetal', box(cx, y, 0.028, lw * 0.9, 0.09, 0.018));
      for (let i = 0; i < 6; i++) for (const y of [0.18, h * 0.5, h - 0.18]) k.add('steel', ball(cx - lw * 0.4 + i * lw * 0.16, y, 0.04, 0.012, { seg: 6, rings: 4 }));
      const kx = cx + hinge * (lw / 2 - 0.12);
      k.add('steel', rod([kx, 1.06, 0.03], [kx, 1.06, 0.09], 0.016), rod([kx, 1.06, 0.09], [kx - hinge * 0.13, 1.06, 0.09], 0.017));
    }
  };
  if (kind === 'double' || kind === 'grand') {
    if (kind === 'grand') {
      for (const s of [-1, 1]) {
        k.add('darkwood', box((s * w) / 4, h / 2, -0.02, w / 2 - 0.012, h - 0.01, 0.1));
        for (let r = 0; r < 4; r++) { k.add('wood', box((s * w) / 4, 0.34 + r * (h - 0.4) / 4, 0.045, w * 0.35, (h - 0.7) / 4, 0.035, { b: 0.025 })); k.add('bronze', ball((s * w) / 4, 0.34 + r * (h - 0.4) / 4, 0.075, 0.045, { rz: 0.022 })); }
        k.add('brass', ring([s * 0.13, 1.12, 0.1], 0.085, 0.014, { axis: 'z' }), ball(s * 0.13, 1.21, 0.075, 0.033), box(s * 0.055, h / 2, 0.045, 0.034, h - 0.1, 0.02));
      }
    } else { leaf(-w / 4, w / 2, 1); leaf(w / 4, w / 2, -1); }
  } else if (kind === 'gate') {
    for (let i = 0; i <= 10; i++) { const x = -w / 2 + 0.04 + (i * (w - 0.08)) / 10; k.add('iron', rod([x, 0.02, 0], [x, h - 0.08, 0], 0.021)); k.add('brass', spike([[x, h - 0.09, 0], [x, h + 0.01, 0]], 0.035, { flat: 0.4 })); }
    for (const y of [0.16, 1.05, h - 0.3]) k.add('iron', box(0, y, 0, w, 0.07, 0.06));
    for (const s of [-1, 1]) k.add('brass', ring([s * w * 0.22, 1.55, 0.02], 0.13, 0.014, { axis: 'z' }));
    k.add('bronze', ball(0, 1.12, 0.05, 0.15, { rz: 0.035, seg: 20 })).add('black', ball(0, 1.12, 0.083, 0.05, { rz: 0.012 }));
  } else if (kind === 'shutter') {
    for (let y = 0.07; y < h; y += 0.115) k.add('metal', box(0, y, 0, w - 0.02, 0.105, 0.05, { b: 0.022 }));
    k.add('darkmetal', box(0, 0.05, 0.035, w - 0.05, 0.09, 0.03));
  } else leaf(0, w, o.hinge ?? 1);
  if (o.label) k.obj(sign([o.label], Math.min(w * 0.86, 0.9), 0.16, { y: h + 0.1, z: 0.125 }));
  if (o.reader) { k.add('darkmetal', box(w / 2 + 0.25, 1.2, 0.04, 0.11, 0.17, 0.06)); k.add(o.reader === 'on' ? 'glowGreen' : 'glowRed', box(w / 2 + 0.25, 1.25, 0.075, 0.05, 0.016, 0.01, { b: 0.003 })); k.add('black', box(w / 2 + 0.25, 1.17, 0.072, 0.07, 0.012, 0.012, { b: 0.002 })); }
  return k.build();
}

export function windowUnit(w = 1.3, h = 1.9, seed = 1, o = {}) {
  const k = new Kit();
  k.obj(panel(w, h, texMat(windowTexture(seed, o.lit), { glow: o.glow ?? 0.85 }), 0, h / 2, 0.005));
  k.add('darkwood', box(-w / 2 - 0.05, h / 2, 0.05, 0.11, h + 0.14, 0.12), box(w / 2 + 0.05, h / 2, 0.05, 0.11, h + 0.14, 0.12), box(0, h + 0.07, 0.05, w + 0.24, 0.12, 0.14), box(0, -0.06, 0.09, w + 0.32, 0.09, 0.22));
  k.add('darkwood', box(0, h / 2, 0.03, 0.05, h, 0.045), box(0, h * 0.66, 0.03, w, 0.05, 0.045), box(0, h * 0.33, 0.03, w, 0.04, 0.04));
  if (o.broken) { for (let i = 0; i < 7; i++) { const R = rng(seed + i), x = R.range(-w / 2, w / 2), y = R.range(0.1, h * 0.7); k.add('glass', spike([[x, y, 0.03], [x + R.range(-0.2, 0.2), y + R.range(-0.25, 0.25), 0.04]], 0.06, { flat: 0.08 })); } }
  if (o.boards) for (let i = 0; i < 4; i++) k.add('oak', box(rng(seed + i)() * 0.1 - 0.05, 0.25 + i * (h / 4.3), 0.13, w + 0.25, 0.17, 0.035, { rz: (rng(seed * 3 + i)() - 0.5) * 0.28 }));
  if (o.curtain) for (const s of [-1, 1]) k.add(o.curtain, loft([[h + 0.12, 0.2], [h * 0.66, 0.18], [h * 0.36, 0.075], [h * 0.16, 0.14], [-0.25, 0.2]].map(([y, rx]) => ({ c: [s * (w / 2 + 0.07 + (0.2 - rx) * 0.5 * 0), y, 0.14], rx, rz: 0.055 })), { seg: 28, sub: 4, axis: [0, 1, 0], mod: (u) => 1 + Math.sin(u * TAU * 7) * 0.2 }));
  return k.build({ cast: false });
}

export function stairs(w = 2, steps = 9, rise = 0.18, run = 0.3, material = 'marble', carpet = true) {
  const k = new Kit();
  for (let i = 0; i < steps; i++) {
    k.add(material, box(0, (rise * (i + 1)) / 2, -i * run, w, rise * (i + 1), run, { b: 0.008 }), box(0, rise * (i + 1) - 0.015, -i * run + run / 2, w + 0.02, 0.035, 0.05, { b: 0.014 }));
    if (carpet) { k.add('carpet', box(0, rise * (i + 1) + 0.006, -i * run, w * 0.56, 0.014, run, { b: 0.004 })); k.add('brass', rod([-w * 0.29, rise * i + 0.025, -i * run + run / 2 + 0.012], [w * 0.29, rise * i + 0.025, -i * run + run / 2 + 0.012], 0.01)); }
  }
  return k.build();
}

// ------------------------------------------------------------------ furniture
export function desk(o = {}) {
  const k = new Kit(), w = o.w ?? 1.6, d = o.d ?? 0.8, m = o.mat ?? 'wood';
  k.add(m, box(0, 0.76, 0, w, 0.055, d, { b: 0.014 }), box(0, 0.718, 0, w - 0.07, 0.035, d - 0.07));
  if (o.blotter ?? true) k.add('fabricGreen', box(0.02, 0.791, 0.09, 0.62, 0.008, 0.42, { b: 0.003 }));
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.23);
    if (s > 0 || o.double) {
      k.add(m, box(x, 0.37, -0.01, 0.4, 0.68, d - 0.1));
      for (let i = 0; i < 3; i++) { const y = 0.56 - i * 0.205; k.add('darkwood', box(x, y, d / 2 - 0.058, 0.34, 0.175, 0.022)); k.add('brass', rod([x - 0.06, y + 0.02, d / 2 - 0.027], [x + 0.06, y + 0.02, d / 2 - 0.027], 0.011), rod([x - 0.05, y + 0.02, d / 2 - 0.05], [x - 0.05, y + 0.02, d / 2 - 0.027], 0.006), rod([x + 0.05, y + 0.02, d / 2 - 0.05], [x + 0.05, y + 0.02, d / 2 - 0.027], 0.006)); }
    } else for (const z of [-d / 2 + 0.09, d / 2 - 0.09]) k.add(m, lathe(x - 0.08 * s * -1, z, [[0, 0.025], [0.05, 0.038], [0.11, 0.025], [0.5, 0.044], [0.6, 0.032], [0.72, 0.044]], { seg: 10 }));
  }
  k.add(m, box(0, 0.46, -d / 2 + 0.07, w - 0.14, 0.46, 0.03));
  return k.build();
}

export function deskLamp(on = true) {
  const k = new Kit();
  k.add('brass', lathe(0, 0, [[0, 0.085], [0.016, 0.082], [0.03, 0.026], [0.05, 0.014]]), pipe([[0, 0.04, 0], [0, 0.22, -0.02], [0, 0.31, 0.02], [0, 0.32, 0.07]], 0.0095, { sub: 3 }));
  k.add('green', loft([{ c: [-0.13, 0.31, 0.09], rx: 0.02, rz: 0.012 }, { c: [-0.11, 0.31, 0.09], rx: 0.062, rz: 0.048, rb: 0.008 }, { c: [0.11, 0.31, 0.09], rx: 0.062, rz: 0.048, rb: 0.008 }, { c: [0.13, 0.31, 0.09], rx: 0.02, rz: 0.012 }], { seg: 14, front: [0, 1, 0], caps: 'flat' }));
  k.add(on ? 'glowWarm' : 'white', box(0, 0.298, 0.09, 0.2, 0.012, 0.07, { b: 0.004 }));
  k.add('brass', rod([0.06, 0.3, 0.09], [0.066, 0.21, 0.09], 0.0022));
  return k.build({ cast: false });
}

export function typewriter() {
  const k = new Kit();
  k.add('black', loft([[-0.15, 0.17, 0.075, 0.055], [-0.07, 0.19, 0.095, 0.07], [0.0, 0.185, 0.07, 0.055], [0.15, 0.17, 0.035, 0.032]].map(([z, rx, rz, y]) => ({ c: [0, y, z], rx, rz: rz * 0.62 })), { seg: 18, sub: 3, n: 4, caps: 'flat' }));
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { const x = -0.12 + i * 0.03 + r * 0.008, y = 0.075 - r * 0.012, z = 0.045 + r * 0.032; k.add('cream', lathe(x, z, [[y, 0.011], [y + 0.007, 0.0115]], { seg: 8 })); k.add('steel', rod([x, y - 0.025, z - 0.008], [x, y, z], 0.0018)); }
  k.add('black', rod([-0.21, 0.14, -0.1], [0.21, 0.14, -0.1], 0.026)); k.add('steel', ball(-0.225, 0.14, -0.1, 0.018), ball(0.225, 0.14, -0.1, 0.018), rod([-0.21, 0.15, -0.075], [-0.27, 0.175, -0.04], 0.005));
  k.obj(panel(0.19, 0.2, texMat(paperTexture(4, 'WATCH LOG')), 0, 0.245, -0.115, 0, -0.18));
  return k.build();
}

export function telephone(color = 'black') {
  const k = new Kit();
  k.add(color, loft([[0, 0.1, 0.085], [0.025, 0.098, 0.083], [0.075, 0.066, 0.052], [0.09, 0.05, 0.04]].map(([y, rx, rz]) => ({ c: [0, y, 0], rx, rz })), { seg: 20, n: 3.5, axis: [0, 1, 0], caps: 'flat' }));
  k.add(color, pipe([[-0.11, 0.1, -0.01], [-0.075, 0.132, -0.014], [0, 0.138, -0.016], [0.075, 0.132, -0.014], [0.11, 0.1, -0.01]], 0.0165, { sub: 3 }), ball(-0.11, 0.093, -0.01, 0.034, { ry: 0.022 }), ball(0.11, 0.093, -0.01, 0.034, { ry: 0.022 }));
  k.add('steel', ring([0, 0.062, 0.053], 0.03, 0.006, { axis: 'z' }), ball(0, 0.062, 0.05, 0.011));
  k.add('black', pipe([[0.12, 0.09, -0.01], [0.17, 0.02, 0.02], [0.12, 0.008, 0.1], [0.19, 0.008, 0.14]], 0.0045, { sub: 5 }));
  return k.build();
}

export function chair(kind = 'wood') {
  const k = new Kit();
  if (kind === 'office') {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; k.add('darkmetal', pipe([[0, 0.14, 0], [Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17], [Math.cos(a) * 0.29, 0.065, Math.sin(a) * 0.29]], 0.02, { sub: 3 })); k.add('rubber', ball(Math.cos(a) * 0.29, 0.032, Math.sin(a) * 0.29, 0.031)); }
    k.add('steel', rod([0, 0.12, 0], [0, 0.45, 0], 0.028));
    k.add('leatherBlack', lathe(0, 0, [[0.44, 0.19], [0.465, 0.245], [0.52, 0.24], [0.54, 0.18]], { seg: 24, n: 3 }));
    k.add('darkmetal', pipe([[0, 0.46, -0.2], [0, 0.56, -0.28], [0, 0.78, -0.27]], 0.017, { sub: 3 }));
    k.add('leatherBlack', loft([[0.68, 0.17, 0.028], [0.76, 0.215, 0.042], [0.92, 0.22, 0.045], [1.06, 0.19, 0.035], [1.1, 0.12, 0.02]].map(([y, rx, rz]) => ({ c: [0, y, -0.255], rx, rz })), { seg: 24, sub: 3, n: 3, axis: [0, 1, 0] }));
  } else {
    const m = 'darkwood';
    k.add(m, box(0, 0.46, 0, 0.46, 0.05, 0.45, { b: 0.016 }));
    if (kind === 'leather') k.add('leather', lathe(0, 0.01, [[0.48, 0.19], [0.505, 0.205], [0.53, 0.17]], { seg: 24, n: 4 }));
    for (const x of [-0.19, 0.19]) { k.add(m, lathe(x, 0.18, [[0, 0.018], [0.08, 0.028], [0.13, 0.019], [0.34, 0.03], [0.44, 0.024]], { seg: 10 })); k.add(m, pipe([[x * 1.06, 0, -0.22], [x, 0.46, -0.18], [x * 0.98, 0.72, -0.21], [x * 0.96, 0.98, -0.25]], 0.024, { sub: 4 })); k.add(m, rod([x, 0.18, 0.18], [x, 0.18, -0.2], 0.012)); }
    k.add(m, pipe([[-0.19, 0.95, -0.245], [0, 1.0, -0.265], [0.19, 0.95, -0.245]], 0.034, { sub: 4 }), box(0, 0.62, -0.2, 0.36, 0.05, 0.025));
    for (const x of [-0.09, 0, 0.09]) k.add(m, rod([x, 0.62, -0.2], [x, 0.97, -0.253], 0.012));
  }
  return k.build();
}

export function bench(w = 1.8) {
  const k = new Kit();
  for (let i = 0; i < 4; i++) k.add('wood', box(0, 0.45, -0.17 + i * 0.115, w, 0.04, 0.1, { b: 0.014 }));
  for (let i = 0; i < 3; i++) k.add('wood', box(0, 0.62 + i * 0.125, -0.245 - i * 0.022, w, 0.1, 0.032, { b: 0.012, rx: -0.17 }));
  for (const x of [-w / 2 + 0.08, 0, w / 2 - 0.08]) k.add('iron', pipe([[x, 0, 0.21], [x, 0.2, 0.15], [x, 0.42, 0.2]], 0.025, { sub: 3 }), pipe([[x, 0, -0.27], [x, 0.22, -0.18], [x, 0.46, -0.22], [x, 0.94, -0.31]], 0.027, { sub: 3 }), rod([x, 0.42, 0.2], [x, 0.42, -0.22], 0.022));
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) k.add('iron', pipe([[x, 0.42, 0.22], [x, 0.64, 0.23], [x, 0.66, 0.05], [x, 0.65, -0.24]], 0.022, { sub: 4 }));
  return k.build();
}

export function cabinet(drawers = 4, o = {}) {
  const k = new Kit(), w = 0.52, h = drawers * 0.34 + 0.09, m = o.mat ?? 'greenmetal';
  k.add(m, box(0, h / 2, 0, w, h, 0.62, { b: 0.012 }));
  for (let i = 0; i < drawers; i++) {
    const y = 0.07 + i * 0.34 + 0.16, open = o.open === i ? 0.3 : 0;
    k.add(m, box(0, y, 0.318 + open, w - 0.06, 0.3, 0.022, { b: 0.008 }));
    if (open) { k.add(m, box(0, y - 0.12, 0.16 + open, w - 0.08, 0.02, 0.32), box(-w / 2 + 0.05, y - 0.04, 0.16 + open, 0.015, 0.16, 0.32), box(w / 2 - 0.05, y - 0.04, 0.16 + open, 0.015, 0.16, 0.32)); for (let j = 0; j < 6; j++) k.add('cream', box(0, y - 0.02, 0.05 + open + j * 0.04, w - 0.15, 0.17, 0.006, { b: 0.001 })); }
    k.add('steel', rod([-0.07, y + 0.01, 0.35 + open], [0.07, y + 0.01, 0.35 + open], 0.01), box(0, y + 0.085, 0.333 + open, 0.12, 0.05, 0.008), box(-0.06, y + 0.01, 0.337 + open, 0.012, 0.02, 0.025), box(0.06, y + 0.01, 0.337 + open, 0.012, 0.02, 0.025));
    k.add('cream', box(0, y + 0.085, 0.339 + open, 0.095, 0.03, 0.003, { b: 0.001 }));
  }
  k.add('darkmetal', box(0, 0.025, 0, w - 0.04, 0.05, 0.57));
  return k.build();
}

export function bookshelf(w = 1.4, h = 2.4, seed = 1, o = {}) {
  const k = new Kit(), R = rng(seed + 100), m = o.mat ?? 'darkwood', d = o.d ?? 0.4;
  k.add(m, box(-w / 2, h / 2, 0, 0.06, h, d), box(w / 2, h / 2, 0, 0.06, h, d), box(0, h - 0.02, 0, w + 0.1, 0.08, d + 0.05), box(0, 0.06, 0, w, 0.12, d), box(0, h / 2, -d / 2 + 0.015, w, h, 0.02, { b: 0.003 }));
  const cols = ['darkred', 'navy', 'green', 'leather', 'cream', 'leatherBlack', 'bronze'];
  const rows = Math.floor((h - 0.2) / 0.42);
  for (let r = 0; r < rows; r++) {
    const y = 0.13 + r * ((h - 0.2) / rows), gap = (h - 0.2) / rows;
    k.add(m, box(0, y - 0.012, 0, w - 0.04, 0.035, d - 0.02, { b: 0.006 }));
    let x = -w / 2 + 0.07;
    while (x < w / 2 - 0.1) {
      if (R() < (o.sparse ?? 0.1)) { x += R.range(0.07, 0.2); continue; }
      if (o.boxes) { const bw = R.range(0.2, 0.34), bh = R.range(0.16, gap - 0.1); if (x + bw > w / 2 - 0.04) break; k.add(R() < 0.6 ? 'cream' : 'oak', box(x + bw / 2, y + bh / 2 + 0.008, R.range(-0.02, 0.04), bw - 0.025, bh, d - 0.1, { b: 0.012, ry: R.range(-0.08, 0.08) })); k.add('white', box(x + bw / 2, y + bh * 0.55, d / 2 - 0.035, bw * 0.45, 0.06, 0.004, { b: 0.001 })); x += bw; continue; }
      const bw = R.range(0.028, 0.065), bh = R.range(gap * 0.55, gap - 0.075), lean = R() < 0.08 ? R.range(-0.22, 0.22) : 0, c = R.pick(cols);
      k.add(c, box(x + bw / 2, y + bh / 2 + 0.01, R.range(-0.03, 0.025), bw - 0.004, bh, d * R.range(0.6, 0.78), { b: 0.006, rz: lean }));
      if (R() < 0.6) k.add('gold', box(x + bw / 2, y + bh * R.range(0.65, 0.8), d * 0.34, bw - 0.008, 0.012, 0.004, { b: 0.001, rz: lean }));
      x += bw + (lean ? 0.04 : 0.002);
    }
  }
  return k.build();
}

export function lockers(n = 4, o = {}) {
  const k = new Kit(), w = 0.46;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w, open = o.open === i;
    k.add('bluemetal', box(x, 0.98, -0.03, w - 0.012, 1.9, 0.42));
    if (open) { k.add('dim', box(x, 0.98, 0.17, w - 0.07, 1.78, 0.015)); k.add('bluemetal', box(x - w / 2 + 0.03, 0.98, 0.38, 0.025, 1.8, w - 0.05, { ry: 0.35 })); }
    else { k.add('bluemetal', box(x, 0.98, 0.19, w - 0.045, 1.82, 0.02)); for (let j = 0; j < 5; j++) k.add('black', box(x, 1.72 - j * 0.04, 0.202, w * 0.55, 0.012, 0.006, { b: 0.002 })); k.add('steel', box(x + w * 0.28, 1.02, 0.212, 0.03, 0.12, 0.025)); k.add('cream', box(x, 1.45, 0.202, 0.11, 0.06, 0.004, { b: 0.001 })); }
    for (const s of [-1, 1]) k.add('darkmetal', lathe(x + s * (w / 2 - 0.06), 0.1, [[0, 0.025], [0.04, 0.02]], { seg: 8 }));
  }
  return k.build();
}

export function crate(s = 0.7, seed = 1) {
  const k = new Kit(), R = rng(seed);
  k.add('oak', box(0, s / 2, 0, s - 0.06, s - 0.06, s - 0.06));
  for (const a of [-1, 1]) for (const b of [-1, 1]) { k.add('wood', box((a * (s - 0.07)) / 2, s / 2, (b * (s - 0.07)) / 2, 0.085, s, 0.085), box(0, s / 2 + (a * (s - 0.07)) / 2, (b * (s - 0.07)) / 2, s, 0.085, 0.085), box((a * (s - 0.07)) / 2, s / 2 + (b * (s - 0.07)) / 2, 0, 0.085, 0.085, s)); }
  for (const b of [-1, 1]) k.add('wood', box(0, s / 2, b * (s / 2 - 0.028), s * 1.18, 0.075, 0.035, { rz: b * 0.74 + R.range(-0.03, 0.03) }));
  for (let i = 0; i < 10; i++) k.add('iron', ball(R.range(-1, 1) * s * 0.44, R() < 0.5 ? 0.04 : s - 0.04, s / 2, 0.01, { seg: 6, rings: 4 }));
  return k.build();
}

export function barrel(o = {}) {
  const k = new Kit(), m = o.mat ?? 'rustmetal';
  k.add(m, lathe(0, 0, [[0.02, 0.26], [0.05, 0.285], [0.3, 0.288], [0.33, 0.305], [0.36, 0.288], [0.6, 0.288], [0.63, 0.305], [0.66, 0.288], [0.9, 0.285], [0.93, 0.26]], { seg: 24 }));
  for (const y of [0.025, 0.925]) k.add('darkmetal', ring([0, y, 0], 0.275, 0.016));
  k.add('darkmetal', lathe(0.12, 0.05, [[0.93, 0.045], [0.95, 0.04]], { seg: 10 }));
  return k.build();
}

export function counter(w = 3.2, o = {}) {
  const k = new Kit();
  k.add('marbleDark', box(0, 1.08, 0.02, w + 0.14, 0.075, 0.74, { b: 0.026 }));
  k.add('panel', box(0, 0.54, 0.18, w, 0.98, 0.2));
  for (let x = -w / 2 + 0.34; x < w / 2; x += 0.62) { k.add('darkwood', box(x, 0.56, 0.292, 0.46, 0.66, 0.025)); k.add('wood', box(x, 0.56, 0.312, 0.32, 0.5, 0.02, { b: 0.016 })); }
  for (let x = -w / 2 + 0.03; x <= w / 2; x += (w - 0.06) / 5) k.add('darkwood', lathe(x, 0.31, [[0.06, 0.045], [0.14, 0.035], [0.9, 0.032], [1.0, 0.048]], { seg: 10 }));
  k.add('marbleDark', box(0, 0.05, 0.2, w + 0.08, 0.1, 0.28));
  k.add('wood', box(0, 0.78, -0.2, w - 0.1, 0.05, 0.48));
  for (const x of [-w / 2 + 0.04, 0, w / 2 - 0.04]) k.add('darkwood', box(x, 0.38, -0.2, 0.06, 0.76, 0.46));
  if (o.bars) for (let x = -w / 2 + 0.1; x < w / 2; x += 0.17) k.add('brass', rod([x, 1.1, 0.1], [x, 1.75, 0.1], 0.011));
  if (o.bars) k.add('brass', box(0, 1.77, 0.1, w, 0.05, 0.06));
  return k.build();
}

export function sofa(w = 1.7, m = 'leather') {
  const k = new Kit();
  k.add(m, box(0, 0.26, 0, w, 0.24, 0.76, { b: 0.06 }));
  const n = Math.max(1, Math.round(w / 0.62));
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.14 + ((w - 0.28) / n) * (i + 0.5); k.add(m, box(x, 0.43, 0.05, (w - 0.28) / n - 0.02, 0.14, 0.6, { b: 0.065 }), box(x, 0.7, -0.25, (w - 0.28) / n - 0.02, 0.48, 0.17, { b: 0.08, rx: -0.14 })); k.add('black', ball(x, 0.72, -0.155, 0.014)); }
  for (const s of [-1, 1]) k.add(m, box(s * (w / 2 - 0.075), 0.5, 0, 0.15, 0.3, 0.74, { b: 0.07 }), rod([s * (w / 2 - 0.075), 0.65, -0.36], [s * (w / 2 - 0.075), 0.65, 0.37], 0.078));
  k.add(m, box(0, 0.62, -0.34, w - 0.05, 0.56, 0.12, { b: 0.055 }));
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [-0.3, 0.3]) k.add('darkwood', lathe(x, z, [[0, 0.025], [0.05, 0.043], [0.15, 0.032]], { seg: 8 }));
  return k.build();
}

/** The storage trunk found in safe rooms. */
export function itemBox() {
  const k = new Kit();
  k.add('greenmetal', box(0, 0.28, 0, 1.0, 0.48, 0.56, { b: 0.03 }));
  k.add('greenmetal', loft([{ c: [-0.5, 0.52, 0], rx: 0.28, rz: 0.17, rb: 0.01 }, { c: [0.5, 0.52, 0], rx: 0.28, rz: 0.17, rb: 0.01 }], { seg: 24, caps: 'flat', front: [0, 1, 0] }));
  for (const x of [-0.36, 0, 0.36]) k.add('darkmetal', box(x, 0.28, 0, 0.075, 0.5, 0.585, { b: 0.01 }), pipe([[x, 0.52, -0.292], [x, 0.65, -0.23], [x, 0.705, 0], [x, 0.65, 0.23], [x, 0.52, 0.292]], 0.024, { sub: 4 }));
  for (const x of [-0.18, 0.18]) k.add('brass', box(x, 0.49, 0.295, 0.085, 0.11, 0.025), ball(x, 0.47, 0.312, 0.016));
  for (const s of [-1, 1]) k.add('steel', ring([s * 0.515, 0.34, 0], 0.07, 0.014, { axis: 'x' }));
  for (const x of [-0.44, 0.44]) for (const z of [-0.23, 0.23]) k.add('darkmetal', box(x, 0.025, z, 0.11, 0.05, 0.11));
  k.obj(sign(['STORES'], 0.24, 0.075, { y: 0.27, z: 0.3 }));
  return k.build();
}

/** Reel-to-reel dictation recorder: the save point. */
export function recorder() {
  const k = new Kit();
  k.add('darkwood', box(0, 0.74, 0, 0.7, 0.045, 0.52));
  for (const x of [-0.3, 0.3]) for (const z of [-0.2, 0.2]) k.add('darkwood', lathe(x, z, [[0, 0.018], [0.1, 0.03], [0.72, 0.03]], { seg: 8 }));
  k.add('leatherBlack', box(0, 0.84, 0, 0.5, 0.16, 0.38, { b: 0.024 }));
  k.add('steel', box(0, 0.925, 0, 0.47, 0.014, 0.35, { b: 0.004 }));
  for (const x of [-0.12, 0.12]) {
    k.add('chrome', ring([x, 0.945, -0.045], 0.097, 0.007), lathe(x, -0.045, [[0.932, 0.02], [0.958, 0.02]], { seg: 10 }));
    k.add('leather', lathe(x, -0.045, [[0.934, x < 0 ? 0.082 : 0.048], [0.943, x < 0 ? 0.082 : 0.048]], { seg: 24 }));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + x * 4; k.add('chrome', rod([x, 0.949, -0.045], [x + Math.cos(a) * 0.095, 0.949, -0.045 + Math.sin(a) * 0.095], 0.0065)); }
  }
  for (let i = 0; i < 5; i++) k.add(i === 4 ? 'red' : 'cream', box(-0.13 + i * 0.065, 0.945, 0.13, 0.048, 0.025, 0.055, { b: 0.008 }));
  k.add('glowAmber', box(0.2, 0.936, 0.12, 0.035, 0.008, 0.035, { b: 0.003 }));
  k.add('steel', rod([0.27, 0.86, 0.05], [0.31, 0.86, 0.05], 0.025)); k.add('black', pipe([[0.26, 0.82, -0.15], [0.34, 0.768, -0.12], [0.32, 0.768, 0.12], [0.2, 0.775, 0.22]], 0.006, { sub: 5 }));
  k.add('darkmetal', ball(0.2, 0.805, 0.23, 0.04, { rz: 0.025 }), rod([0.2, 0.765, 0.23], [0.2, 0.8, 0.23], 0.008));
  return k.build();
}

export function plant(seed = 1, o = {}) {
  const k = new Kit(), R = rng(seed + 7);
  k.add('bronze', lathe(0, 0, [[0, 0.13], [0.03, 0.16], [0.06, 0.13], [0.3, 0.2], [0.36, 0.23], [0.39, 0.2]], { seg: 20 }));
  k.add('dim', lathe(0, 0, [[0.36, 0.19], [0.375, 0.17]], { seg: 16 }));
  const dead = o.dead ?? true;
  for (let i = 0; i < 18; i++) {
    const a = R() * TAU, r = R.range(0.2, 0.55), h = R.range(0.35, 0.95);
    k.add(dead ? 'leather' : 'green', loft([{ c: [0, 0.36, 0], rx: 0.006, rz: 0.004 }, { c: [Math.cos(a) * r * 0.35, 0.36 + h * 0.7, Math.sin(a) * r * 0.35], rx: 0.045, rz: 0.004 }, { c: [Math.cos(a) * r * 0.75, 0.36 + h, Math.sin(a) * r * 0.75], rx: 0.036, rz: 0.003 }, { c: [Math.cos(a) * r, 0.36 + h * (dead ? 0.55 : 0.82), Math.sin(a) * r], rx: 0.003, rz: 0.002 }], { seg: 6, sub: 3, caps: 'flat' }));
  }
  return k.build();
}

export function radiator(w = 0.9) {
  const k = new Kit();
  for (let x = -w / 2; x <= w / 2; x += 0.085) k.add('cream', loft([[0.12, 0.024, 0.04], [0.16, 0.031, 0.07], [0.66, 0.031, 0.07], [0.71, 0.022, 0.038]].map(([y, rx, rz]) => ({ c: [x, y, 0], rx, rz })), { seg: 12, axis: [0, 1, 0] }));
  k.add('darkmetal', rod([-w / 2 - 0.08, 0.17, 0], [w / 2 + 0.03, 0.17, 0], 0.022), rod([-w / 2 - 0.08, 0.64, 0], [w / 2 + 0.03, 0.64, 0], 0.022), rod([-w / 2 - 0.08, 0, 0], [-w / 2 - 0.08, 0.17, 0], 0.02));
  return k.build();
}

export function hangingLamp(drop = 0.8, on = true) {
  const k = new Kit();
  k.add('black', rod([0, 0, 0], [0, -drop, 0], 0.007));
  k.add('darkmetal', lathe(0, 0, [[-drop - 0.17, 0.26], [-drop - 0.15, 0.255], [-drop - 0.05, 0.12], [-drop, 0.04], [-drop + 0.04, 0.025]], { seg: 20 }));
  k.add(on ? 'glowWarm' : 'white', ball(0, -drop - 0.15, 0, 0.065, { ry: 0.05 }));
  return k.build({ cast: false });
}

export function chandelier(on = true) {
  const k = new Kit();
  k.add('bronze', rod([0, 1.4, 0], [0, 0.45, 0], 0.018), lathe(0, 0, [[-0.18, 0.012], [-0.1, 0.07], [0.0, 0.04], [0.12, 0.12], [0.2, 0.05], [0.45, 0.025], [0.52, 0.08]], { seg: 14 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, c = Math.cos(a), s = Math.sin(a);
    k.add('bronze', pipe([[c * 0.08, 0.08, s * 0.08], [c * 0.34, -0.14, s * 0.34], [c * 0.6, -0.04, s * 0.6], [c * 0.66, 0.1, s * 0.66]], 0.017, { sub: 4 }), lathe(c * 0.66, s * 0.66, [[0.09, 0.025], [0.12, 0.06], [0.135, 0.03]], { seg: 10 }));
    k.add('cream', lathe(c * 0.66, s * 0.66, [[0.13, 0.016], [0.26, 0.016]], { seg: 8 }));
    if (on && i % 3 !== 1) k.add('glowWarm', spike([[c * 0.66, 0.265, s * 0.66], [c * 0.66, 0.34, s * 0.66]], 0.018));
    for (let j = 1; j < 6; j++) { const t = j / 6, a2 = a + (t * TAU) / 8; k.add('glass', ball(Math.cos(a2) * 0.64, -0.02 - Math.sin(t * Math.PI) * 0.17, Math.sin(a2) * 0.64, 0.024, { ry: 0.042, seg: 6, rings: 4 })); }
  }
  k.add('bronze', ring([0, -0.05, 0], 0.34, 0.018, { steps: 32 }));
  return k.build({ cast: false });
}

export function wallClock(hour = 4, minute = 17, r = 0.55) {
  const k = new Kit();
  k.add('darkwood', loft([{ c: [0, 0, -0.04], rx: r * 1.17 }, { c: [0, 0, 0.04], rx: r * 1.17 }, { c: [0, 0, 0.07], rx: r * 1.08 }], { seg: 40, caps: 'flat' }));
  const face = new THREE.Mesh(new THREE.CircleGeometry(r, 40), texMat(clockTexture(hour, minute)));
  face.position.z = 0.074; k.obj(face);
  k.add('brass', ring([0, 0, 0.082], r * 1.02, r * 0.045, { axis: 'z', steps: 48 }));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.add('brass', ball(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, 0.068, r * 0.035)); }
  return k.build({ cast: false });
}

export function noticeBoard(w = 1.2, h = 0.85, seed = 3, o = {}) {
  const k = new Kit(), R = rng(seed);
  k.add('darkwood', box(0, 0, 0, w + 0.09, h + 0.09, 0.04)); k.add('leather', box(0, 0, 0.016, w, h, 0.02));
  for (let i = 0; i < (o.papers ?? 8); i++) { const pw = R.range(0.15, 0.24), ph = pw * 1.28, x = R.range(-w / 2 + pw / 2, w / 2 - pw / 2), y = R.range(-h / 2 + ph / 2, h / 2 - ph / 2); const p = panel(pw, ph, texMat(paperTexture(seed * 13 + i, R() < 0.4 ? R.pick(['NOTICE', 'CURFEW', 'MISSING', 'DUTY ROTA', 'QUARANTINE']) : '')), x, y, 0.029 + i * 0.0006); p.rotation.z = R.range(-0.13, 0.13); k.obj(p); k.add(R.pick(['red', 'blue', 'brass']), ball(x, y + ph * 0.42, 0.036 + i * 0.0006, 0.011, { seg: 6, rings: 4 })); }
  return k.build({ cast: false });
}

export function plaque(lines, w = 1.0, h = 0.62) {
  const k = new Kit();
  k.add('bronze', box(0, 0, 0, w + 0.08, h + 0.08, 0.045, { b: 0.018 }));
  k.obj(sign(lines, w, h, { z: 0.026, bg: 0x4a3a20, fg: 0xead9a0, border: 0xa8884a, grime: true }));
  for (const x of [-w / 2, w / 2]) for (const y of [-h / 2, h / 2]) k.add('brass', ball(x, y, 0.028, 0.018));
  return k.build({ cast: false });
}

/** "Lady Concord": the Hall's blindfolded figure holding a handbell and a ledger. */
export function statue() {
  const k = new Kit(), m = 'marble';
  k.add('marbleDark', box(0, 0.12, 0, 1.15, 0.24, 1.15, { b: 0.05 }), box(0, 0.5, 0, 0.82, 0.52, 0.82, { b: 0.025 }), box(0, 0.8, 0, 0.98, 0.1, 0.98, { b: 0.035 }));
  const robe = loft([[0.85, 0.34, 0.3], [1.0, 0.285, 0.255], [1.35, 0.205, 0.17], [1.62, 0.17, 0.125], [1.82, 0.135, 0.11], [2.02, 0.175, 0.13], [2.16, 0.19, 0.11], [2.24, 0.08, 0.065]].map(([y, rx, rz]) => ({ c: [0, y, 0], rx, rz })), { seg: 72, sub: 5, axis: [0, 1, 0], mod: (u, v) => 1 + (Math.pow(Math.abs(Math.sin(u * Math.PI * 13 + Math.sin(v * 7))), 0.5) - 0.6) * 0.2 * (1 - v) });
  k.add(m, robe);
  k.add(m, ball(0, 2.41, 0.01, 0.105, { ry: 0.135, rz: 0.112, seg: 20, rings: 12 }), lathe(0, 0, [[2.2, 0.048], [2.32, 0.045]], { seg: 12 }), spike([[0, 2.43, 0.115], [0, 2.39, 0.135], [0, 2.37, 0.115]], 0.016));
  k.add('marbleDark', ring([0, 2.44, 0.008], 0.108, 0.019));
  k.add(m, pipe([[0, 2.5, -0.06], [0, 2.42, -0.145], [-0.03, 2.2, -0.15], [0.02, 2.0, -0.17]], [0.095, 0.1, 0.085, 0.035], { sub: 4 }));
  k.add(m, pipe([[0.17, 2.14, 0], [0.34, 2.02, 0.07], [0.46, 2.22, 0.2], [0.49, 2.43, 0.23]], [0.075, 0.057, 0.043, 0.03], { sub: 4 }), pipe([[-0.17, 2.14, 0], [-0.27, 1.85, 0.07], [-0.12, 1.77, 0.21], [0.0, 1.8, 0.23]], [0.075, 0.057, 0.043, 0.03], { sub: 4 }));
  k.add('bronze', lathe(0.49, 0.23, [[2.45, 0.125], [2.47, 0.12], [2.52, 0.085], [2.6, 0.07], [2.65, 0.03], [2.72, 0.018]], { seg: 20 }), ring([0.49, 2.75, 0.23], 0.032, 0.009, { axis: 'z' }), ball(0.49, 2.44, 0.23, 0.028));
  k.add('marbleDark', box(-0.09, 1.78, 0.2, 0.27, 0.35, 0.075, { rz: 0.28, rx: -0.2 }));
  k.add(m, ball(0, 1.8, 0.25, 0.038, { rz: 0.025 }), ball(0.49, 2.43, 0.235, 0.034));
  return k.build();
}

export function safe() {
  const k = new Kit();
  k.add('darkmetal', box(0, 0.52, -0.04, 0.9, 1.0, 0.7, { b: 0.05 }));
  k.add('greenmetal', box(0, 0.54, 0.325, 0.74, 0.84, 0.05, { b: 0.02 }));
  k.add('brass', ring([0, 0.54, 0.352], 0.33, 0.006, { axis: 'z' }));
  k.add('chrome', loft([{ c: [-0.1, 0.66, 0.34], rx: 0.11 }, { c: [-0.1, 0.66, 0.385], rx: 0.1 }, { c: [-0.1, 0.66, 0.395], rx: 0.06 }], { seg: 32, caps: 'flat' }));
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; k.add('black', ball(-0.1 + Math.cos(a) * 0.083, 0.66 + Math.sin(a) * 0.083, 0.388, 0.006, { seg: 5, rings: 3 })); }
  k.add('darkmetal', ball(-0.1, 0.66, 0.405, 0.03));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; k.add('chrome', rod([0.17, 0.46, 0.38], [0.17 + Math.cos(a) * 0.13, 0.46 + Math.sin(a) * 0.13, 0.38], 0.015), ball(0.17 + Math.cos(a) * 0.13, 0.46 + Math.sin(a) * 0.13, 0.38, 0.027)); }
  k.add('chrome', rod([0.17, 0.46, 0.34], [0.17, 0.46, 0.4], 0.035));
  for (const y of [0.27, 0.82]) k.add('brass', lathe(-0.39, 0.335, [[y - 0.07, 0.025], [y + 0.07, 0.025]], { seg: 10 }));
  for (const x of [-0.36, 0.36]) for (const z of [-0.28, 0.22]) k.add('darkmetal', lathe(x, z, [[0, 0.06], [0.04, 0.045]], { seg: 10 }));
  k.obj(sign(['MERRIT & SONS'], 0.34, 0.055, { y: 0.86, z: 0.353 }));
  return k.build();
}

/** The Chief's balance: two pans on a beam over a pedestal. Returns parts that tilt. */
export function balance() {
  const k = new Kit();
  k.add('darkwood', box(0, 0.45, 0, 0.9, 0.9, 0.55, { b: 0.02 }), box(0, 0.92, 0, 1.0, 0.06, 0.63, { b: 0.02 }), box(0, 0.05, 0, 0.98, 0.1, 0.62));
  k.add('brass', lathe(0, 0, [[0.95, 0.13], [0.98, 0.1], [1.0, 0.035], [1.25, 0.024], [1.42, 0.036], [1.46, 0.02]], { seg: 18 }), spike([[0, 1.45, 0.02], [0, 1.62, 0.02]], 0.02, { flat: 0.5 }));
  const group = k.build();
  const beam = new Kit();
  beam.add('brass', pipe([[-0.46, 0, 0], [-0.2, 0.035, 0], [0, 0.04, 0], [0.2, 0.035, 0], [0.46, 0, 0]], 0.014, { sub: 3 }), ball(0, 0.035, 0, 0.034));
  const b = beam.build(); b.position.set(0, 1.42, 0); group.add(b);
  const pans = [-1, 1].map((s) => {
    const p = new Kit();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; p.add('brass', rod([0, 0, 0], [Math.cos(a) * 0.14, -0.3, Math.sin(a) * 0.14], 0.0035)); }
    p.add('brass', lathe(0, 0, [[-0.325, 0.06], [-0.315, 0.13], [-0.292, 0.165]], { seg: 24 }), ball(0, 0, 0, 0.018));
    const m = p.build(); m.position.set(s * 0.45, 1.42, 0); group.add(m);
    return m;
  });
  group.userData = { beam: b, pans };
  return group;
}

export function brassWeight(n) {
  const k = new Kit(), s = 0.55 + Math.cbrt(n) * 0.28;
  k.add('brass', lathe(0, 0, [[0, 0.05 * s], [0.012, 0.056 * s], [0.085 * s, 0.05 * s], [0.095 * s, 0.032 * s], [0.108 * s, 0.015 * s], [0.12 * s, 0.022 * s], [0.135 * s, 0.014 * s]], { seg: 16 }));
  k.obj(sign([String(n)], 0.05 * s, 0.045 * s, { y: 0.048 * s, z: 0.056 * s, bg: 0x7a6028, fg: 0x120c04, grime: false }));
  return k.build();
}

export function gunCage(open = false) {
  const k = new Kit(), w = 1.3, h = 1.9;
  k.add('darkmetal', box(0, h / 2, -0.28, w, h, 0.06), box(-w / 2, h / 2, 0, 0.06, h, 0.6), box(w / 2, h / 2, 0, 0.06, h, 0.6), box(0, h, 0, w + 0.06, 0.07, 0.62), box(0, 0.03, 0, w, 0.06, 0.6));
  const dk = new Kit();
  for (let x = 0.05; x < w - 0.05; x += 0.105) dk.add('iron', rod([x, 0.07, 0], [x, h - 0.07, 0], 0.011));
  for (const y of [0.1, 0.95, h - 0.1]) dk.add('iron', box((w - 0.06) / 2 + 0.02, y, 0, w - 0.07, 0.05, 0.035));
  dk.add('brass', box(w - 0.16, 0.95, 0.035, 0.13, 0.17, 0.045), ring([w - 0.16, 1.06, 0.035], 0.04, 0.009, { axis: 'z' }));
  const d = dk.build(); d.position.set(-w / 2 + 0.03, 0, 0.29); d.rotation.y = open ? -1.9 : 0; k.obj(d);
  for (let i = 0; i < 4; i++) k.add('wood', box(-0.42 + i * 0.28, 0.4, -0.18, 0.08, 0.1, 0.12));
  return k.build();
}

export function boiler() {
  const k = new Kit();
  k.add('rivets', lathe(0, 0, [[0.3, 0.7], [0.36, 0.86], [0.5, 0.9], [2.1, 0.9], [2.3, 0.82], [2.45, 0.55], [2.52, 0.2]], { seg: 40 }));
  for (const y of [0.55, 1.15, 1.75]) { k.add('darkmetal', ring([0, y, 0], 0.912, 0.028, { steps: 48 })); for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; k.add('steel', ball(Math.cos(a) * 0.935, y, Math.sin(a) * 0.935, 0.018, { seg: 5, rings: 3 })); } }
  k.add('brick', box(0, 0.16, 0, 2.1, 0.32, 2.0, { b: 0.02 }));
  k.add('iron', box(0, 0.66, 0.9, 0.62, 0.5, 0.1, { b: 0.03 }));
  for (let i = 0; i < 5; i++) k.add('glowAmber', box(-0.2 + i * 0.1, 0.62, 0.945, 0.035, 0.24, 0.02, { b: 0.008 }));
  k.add('darkmetal', box(0, 0.62, 0.968, 0.52, 0.025, 0.012), rod([0.2, 0.8, 0.96], [0.31, 0.74, 1.0], 0.018));
  for (const [x, y] of [[-0.35, 1.5], [0.02, 1.6], [0.38, 1.48]]) { const z = Math.sqrt(0.81 - x * x) + 0.03; k.add('brass', ring([x, y, z + 0.035], 0.105, 0.018, { axis: 'z' }), rod([x, y, z - 0.07], [x, y, z + 0.03], 0.075)); k.add('cream', loft([{ c: [x, y, z + 0.028], rx: 0.098 }, { c: [x, y, z + 0.036], rx: 0.098 }], { seg: 20, caps: 'flat' })); k.add('black', rod([x, y, z + 0.043], [x + 0.055, y + 0.04, z + 0.043], 0.0055), ball(x, y, z + 0.045, 0.012)); }
  k.add('copper', pipe([[0, 2.5, 0], [0, 2.9, 0], [0.25, 3.1, -0.1], [1.4, 3.15, -0.3], [2.4, 3.15, -0.5]], 0.11, { sub: 3 }), pipe([[-0.78, 1.9, 0.3], [-1.25, 1.95, 0.35], [-1.35, 2.3, 0.3], [-1.35, 3.6, 0.2]], 0.075, { sub: 3 }), pipe([[0.78, 0.7, 0.38], [1.2, 0.7, 0.45], [1.32, 0.4, 0.48], [1.32, 0.02, 0.48]], 0.085, { sub: 3 }));
  for (const [x, y, z] of [[-1.3, 1.96, 0.35], [1.28, 0.62, 0.47], [0, 2.7, 0]]) k.add('bronze', ball(x, y, z, 0.13, { seg: 14 }));
  return k.build();
}

export function valveWheel(color = 'red') {
  const k = new Kit();
  k.add(color, ring([0, 0, 0], 0.19, 0.023, { axis: 'z', steps: 32, seg: 8 }));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; k.add(color, rod([0, 0, 0.01], [Math.cos(a) * 0.185, Math.sin(a) * 0.185, 0], 0.014)); }
  k.add('brass', ball(0, 0, 0.025, 0.048, { rz: 0.03 }), box(0, 0.19, 0.027, 0.032, 0.05, 0.025));
  return k.build();
}

export function gauge(value = 0, o = {}) {
  const k = new Kit(), r = o.r ?? 0.16;
  k.add('brass', loft([{ c: [0, 0, -0.07], rx: r * 1.12 }, { c: [0, 0, 0], rx: r * 1.12 }], { seg: 28, caps: 'flat' }), ring([0, 0, 0.012], r, 0.017, { axis: 'z', steps: 32 }));
  const c = makeCanvas(128, 128), g = c.getContext('2d');
  g.fillStyle = '#ddd5b8'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill();
  g.strokeStyle = '#221a10'; g.fillStyle = '#221a10'; g.font = 'bold 18px Georgia'; g.textAlign = 'center';
  for (let i = 0; i < 4; i++) { const a = Math.PI * (0.8 + i * 0.466); g.lineWidth = 4; g.beginPath(); g.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); g.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60); g.stroke(); g.fillText(String(i), 64 + Math.cos(a) * 36, 70 + Math.sin(a) * 36); }
  g.fillText(o.label ?? '', 64, 108);
  stain(g, 40, 90, 30, 0x503a14, 0.35, rng(5));
  const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 28), texMat(canvasTexture(c, { wrap: false }), { glow: 0.55 }));
  face.position.z = 0.006; k.obj(face);
  const group = k.build({ cast: false });
  const nk = new Kit(); nk.add('red', spike([[0, -r * 0.2, 0], [0, r * 0.8, 0]], 0.011, { flat: 0.4 })); nk.add('black', ball(0, 0, 0.006, 0.019));
  const needle = nk.build({ cast: false }); needle.position.z = 0.02; group.add(needle);
  const set = (v) => { const a = Math.PI * (0.8 + v * 0.466); needle.rotation.z = -a - Math.PI / 2; };
  set(value); group.userData.set = set;
  return group;
}

export function fuseBox(hasFuse = false, powered = false) {
  const k = new Kit();
  k.add('greenmetal', box(0, 0, -0.04, 0.9, 1.1, 0.18, { b: 0.025 }));
  k.add('darkmetal', box(0, 0.12, 0.055, 0.72, 0.5, 0.02));
  for (let i = 0; i < 3; i++) { const x = -0.24 + i * 0.24; k.add('cream', box(x, 0.12, 0.075, 0.13, 0.28, 0.035)); k.add('brass', box(x, 0.23, 0.098, 0.075, 0.04, 0.025), box(x, 0.01, 0.098, 0.075, 0.04, 0.025)); if (i !== 1 || hasFuse) k.add('glowAmber', rod([x, 0.04, 0.115], [x, 0.2, 0.115], 0.029)); else k.add('black', box(x, 0.12, 0.093, 0.06, 0.14, 0.006, { b: 0.001 })); }
  k.add(powered ? 'glowGreen' : 'glowRed', ball(-0.25, 0.44, 0.07, 0.034), ball(0.25, 0.44, 0.07, 0.034, { seg: 10 }));
  k.add('darkmetal', box(0, -0.3, 0.07, 0.16, 0.28, 0.05)); k.add('red', rod([0, -0.3, 0.09], [0, powered ? -0.17 : -0.43, 0.2], 0.022), ball(0, powered ? -0.165 : -0.435, 0.205, 0.045));
  k.obj(sign(['MAIN BUS 4'], 0.5, 0.09, { y: -0.5, z: 0.056 }));
  k.add('darkmetal', pipe([[-0.35, 0.55, -0.05], [-0.35, 0.9, -0.08], [-0.35, 1.5, -0.08]], 0.032), pipe([[0.35, -0.55, -0.05], [0.35, -1.3, -0.08]], 0.032));
  return k.build({ cast: false });
}

/** One refrigerated drawer front plus its sliding tray. */
export function morgueDrawer(n) {
  const k = new Kit();
  k.add('steel', box(0, 0, 0, 0.74, 0.5, 0.06, { b: 0.018 }));
  k.add('chrome', box(0.22, 0, 0.055, 0.2, 0.045, 0.04, { b: 0.016 }), box(0.14, 0, 0.035, 0.03, 0.035, 0.04), box(0.3, 0, 0.035, 0.03, 0.035, 0.04));
  for (const y of [-0.16, 0.16]) k.add('darkmetal', box(-0.34, y, 0.04, 0.05, 0.09, 0.03));
  k.obj(sign([String(n)], 0.15, 0.095, { x: -0.17, y: 0.1, z: 0.032, bg: 0xc8c4b4, fg: 0x14120e, border: 0x555048 }));
  const g = k.build();
  const tray = new Kit();
  tray.add('metal', box(0, -0.17, -0.82, 0.64, 0.035, 1.6), box(-0.32, -0.12, -0.82, 0.025, 0.1, 1.6), box(0.32, -0.12, -0.82, 0.025, 0.1, 1.6));
  const t = tray.build(); t.visible = false; g.add(t); g.userData.tray = t;
  return g;
}

export function gurney(o = {}) {
  const k = new Kit();
  k.add('chrome', pipe([[-0.34, 0.76, -0.95], [0.34, 0.76, -0.95]], 0.019), pipe([[-0.34, 0.76, 0.95], [0.34, 0.76, 0.95]], 0.019), rod([-0.34, 0.76, -0.95], [-0.34, 0.76, 0.95], 0.019), rod([0.34, 0.76, -0.95], [0.34, 0.76, 0.95], 0.019));
  for (const x of [-0.31, 0.31]) { for (const z of [-0.78, 0.78]) { k.add('chrome', rod([x, 0.14, z], [x, 0.76, z], 0.017)); k.add('rubber', ring([x, 0.075, z], 0.052, 0.022, { axis: 'x', steps: 14 })); k.add('darkmetal', box(x, 0.12, z, 0.035, 0.07, 0.09)); } k.add('chrome', rod([x, 0.2, -0.78], [x, 0.7, 0.78], 0.012), rod([x, 0.3, -0.78], [x, 0.3, 0.78], 0.012)); }
  k.add(o.pad ?? 'fabricGray', box(0, 0.815, 0, 0.66, 0.11, 1.84, { b: 0.05 }));
  k.add('white', box(0, 0.9, -0.68, 0.46, 0.085, 0.32, { b: 0.04 }));
  if (o.sheet) { const s = loft([[-0.88, 0.2, 0.07], [-0.66, 0.15, 0.17], [-0.46, 0.12, 0.1], [-0.28, 0.27, 0.17], [0.05, 0.25, 0.16], [0.45, 0.2, 0.12], [0.78, 0.17, 0.1], [0.9, 0.13, 0.17]].map(([z, rx, h]) => ({ c: [0, 0.865, z], rx: rx + 0.09, rz: h * 1.25, rb: 0.02 })), { seg: 28, sub: 4, caps: 'flat' }); s.inflate((p) => (Math.sin(p[0] * 61 + p[2] * 23) + Math.sin(p[2] * 47 - p[0] * 19)) * 0.0042); k.add('white', s); }
  return k.build();
}

export function autopsyTable() {
  const k = new Kit();
  k.add('steel', box(0, 0.86, 0, 0.82, 0.06, 2.05, { b: 0.025 }));
  for (const x of [-0.4, 0.4]) k.add('chrome', box(x, 0.915, 0, 0.045, 0.055, 2.05, { b: 0.02 }));
  for (const z of [-1.0, 1.0]) k.add('chrome', box(0, 0.915, z, 0.8, 0.055, 0.045, { b: 0.02 }));
  k.add('steel', lathe(0, -0.2, [[0.02, 0.38], [0.07, 0.3], [0.14, 0.12], [0.75, 0.13], [0.84, 0.25]], { seg: 20 }));
  k.add('darkmetal', ring([0, 0.896, 0.75], 0.06, 0.008), pipe([[0, 0.83, 0.75], [0, 0.5, 0.74], [0.05, 0.1, 0.5]], 0.028, { sub: 3 }));
  k.add('white', box(0, 0.93, -0.75, 0.26, 0.07, 0.16, { b: 0.03 }));
  return k.build();
}

export function instrumentTray() {
  const k = new Kit();
  k.add('chrome', box(0, 0.9, 0, 0.6, 0.025, 0.4, { b: 0.008 }), rod([0, 0.1, 0], [0, 0.89, 0], 0.022));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.add('chrome', rod([0, 0.13, 0], [Math.cos(a) * 0.25, 0.04, Math.sin(a) * 0.25], 0.017)); k.add('rubber', ball(Math.cos(a) * 0.25, 0.03, Math.sin(a) * 0.25, 0.029)); }
  const R = rng(12);
  for (let i = 0; i < 6; i++) { const x = -0.23 + i * 0.09; k.add('steel', rod([x, 0.922, -0.11], [x + R.range(-0.02, 0.02), 0.922, 0.04], 0.006), spike([[x, 0.922, 0.04], [x + R.range(-0.01, 0.02), 0.922, 0.13]], 0.012, { flat: 0.25 })); }
  k.add('glassDirty', lathe(0.2, 0.12, [[0.915, 0.04], [1.02, 0.04], [1.04, 0.025]], { seg: 12 }));
  return k.build();
}

export function sinkUnit() {
  const k = new Kit();
  k.add('steel', box(0, 0.8, 0, 1.2, 0.2, 0.55, { b: 0.03 }));
  k.add('darkmetal', box(-0.25, 0.9, 0.01, 0.42, 0.015, 0.36), box(0.28, 0.9, 0.01, 0.42, 0.015, 0.36));
  for (const x of [-0.25, 0.28]) k.add('chrome', pipe([[x, 0.9, -0.22], [x, 1.18, -0.21], [x, 1.2, -0.08], [x, 1.12, -0.04]], 0.017, { sub: 4 }), ball(x - 0.09, 0.93, -0.22, 0.028), ball(x + 0.09, 0.93, -0.22, 0.028));
  for (const x of [-0.55, 0.55]) k.add('chrome', rod([x, 0, 0.2], [x, 0.72, 0.2], 0.024), rod([x, 0, -0.2], [x, 0.72, -0.2], 0.024));
  k.add('darkmetal', pipe([[-0.25, 0.7, 0], [-0.25, 0.45, 0], [-0.1, 0.4, -0.1], [-0.1, 0.45, -0.27]], 0.032, { sub: 3 }));
  return k.build();
}

export function councilBench(w = 4.4) {
  const k = new Kit();
  const seg = 5;
  for (let i = 0; i < seg; i++) {
    const t = i / (seg - 1) - 0.5, x = t * (w - w / seg), z = t * t * 1.1, ry = -t * 0.45;
    const sw = w / seg + 0.04;
    k.add('panel', box(x, 0.58, z, sw, 1.12, 0.5, { ry }));
    k.add('darkwood', box(x, 1.17, z, sw + 0.04, 0.085, 0.62, { ry, b: 0.028 }), box(x, 0.07, z, sw + 0.03, 0.14, 0.58, { ry }), box(x + Math.sin(ry) * 0.27, 0.62, z + Math.cos(ry) * 0.27, sw * 0.68, 0.68, 0.03, { ry }));
    k.add('wood', box(x + Math.sin(ry) * 0.29, 0.62, z + Math.cos(ry) * 0.29, sw * 0.5, 0.5, 0.025, { ry, b: 0.018 }));
    k.add('bronze', ball(x + Math.sin(ry) * 0.31, 0.62, z + Math.cos(ry) * 0.31, 0.055, { rz: 0.025 }));
    k.add('brass', lathe(x, z, [[1.21, 0.045], [1.225, 0.015], [1.35, 0.008]], { seg: 10 }), ball(x, 1.36, z, 0.016));
  }
  return k.build();
}

export function highChair() {
  const k = new Kit();
  k.add('darkwood', box(0, 0.62, 0, 0.78, 0.14, 0.64, { b: 0.03 }), box(0, 0.28, 0, 0.7, 0.56, 0.58));
  k.add('wallpaperRed', box(0, 1.45, -0.28, 0.6, 1.45, 0.1, { b: 0.045 }));
  for (const s of [-1, 1]) k.add('darkwood', lathe(s * 0.37, -0.28, [[0.5, 0.06], [1.0, 0.05], [1.9, 0.045], [2.16, 0.07], [2.24, 0.035], [2.32, 0.055], [2.42, 0.01]], { seg: 12 }), box(s * 0.37, 0.9, 0.02, 0.12, 0.075, 0.58, { b: 0.032 }), lathe(s * 0.37, 0.26, [[0.68, 0.035], [0.87, 0.028]], { seg: 8 }));
  k.add('darkwood', pipe([[-0.36, 2.14, -0.28], [-0.2, 2.34, -0.28], [0, 2.42, -0.28], [0.2, 2.34, -0.28], [0.36, 2.14, -0.28]], 0.052, { sub: 4 }));
  k.add('gold', ball(0, 2.52, -0.28, 0.085), spike([[0, 2.57, -0.28], [0, 2.74, -0.28]], 0.034));
  return k.build();
}

export function bell(s = 1) {
  const k = new Kit();
  k.add('bronze', lathe(0, 0, [[-1.5, 0.86], [-1.46, 0.9], [-1.36, 0.84], [-1.2, 0.7], [-0.95, 0.58], [-0.6, 0.5], [-0.34, 0.46], [-0.18, 0.37], [-0.1, 0.2], [-0.06, 0.12]], { seg: 48 }));
  for (const [y, r] of [[-1.38, 0.862], [-1.22, 0.718], [-0.5, 0.488], [-0.36, 0.47]]) k.add('copper', ring([0, y, 0], r, 0.016, { steps: 56 }));
  k.add('dim', lathe(0, 0, [[-1.49, 0.8], [-1.1, 0.5], [-0.5, 0.34]], { seg: 32 }));
  k.add('bronze', ring([0, 0.02, 0], 0.11, 0.045, { axis: 'z' }), ring([0, 0.02, 0], 0.11, 0.045, { axis: 'x' }));
  k.add('iron', rod([0, -0.5, 0], [0, -1.5, 0], 0.035), ball(0, -1.55, 0, 0.11));
  const g = k.build(); g.scale.setScalar(s);
  return g;
}

export function bellFrame(w = 2.6, h = 4.2) {
  const k = new Kit();
  for (const x of [-w / 2, w / 2]) { k.add('darkwood', box(x, h / 2, 0, 0.24, h, 0.3, { b: 0.03 }), box(x, 0.1, 0, 0.5, 0.2, 1.2, { b: 0.03 })); for (const s of [-1, 1]) k.add('darkwood', box(x, h * 0.28, s * 0.38, 0.17, h * 0.58, 0.15, { rx: -s * 0.42 })); for (const y of [0.9, h - 0.45]) k.add('iron', box(x, y, 0, 0.27, 0.09, 0.34)); }
  k.add('darkwood', box(0, h - 0.12, 0, w + 0.55, 0.32, 0.36, { b: 0.035 }));
  for (const s of [-1, 1]) k.add('darkwood', box(s * (w / 2 - 0.35), h - 0.58, 0, 0.9, 0.15, 0.2, { rz: s * 0.74 }));
  k.add('iron', rod([-w / 2 - 0.2, h - 0.35, 0], [w / 2 + 0.2, h - 0.35, 0], 0.075));
  for (const x of [-0.18, 0.18]) k.add('iron', box(x, h - 0.2, 0, 0.09, 0.45, 0.4));
  return k.build();
}

export function lever(pulled = false) {
  const k = new Kit();
  k.add('iron', box(0, 0.09, 0, 0.55, 0.18, 0.75, { b: 0.04 }), box(-0.11, 0.3, 0, 0.07, 0.3, 0.45, { b: 0.025 }), box(0.11, 0.3, 0, 0.07, 0.3, 0.45, { b: 0.025 }), rod([-0.17, 0.34, 0], [0.17, 0.34, 0], 0.04));
  const group = k.build();
  const a = new Kit();
  a.add('darkmetal', rod([0, 0, 0], [0, 1.02, 0], 0.035)); a.add('red', lathe(0, 0, [[0.86, 0.045], [0.9, 0.062], [1.08, 0.052], [1.12, 0.03]], { seg: 12 })); a.add('brass', ring([0, 0.84, 0], 0.045, 0.014));
  const arm = a.build(); arm.position.set(0, 0.34, 0); arm.rotation.x = pulled ? 0.7 : -0.6; group.add(arm);
  group.userData.arm = arm;
  return group;
}

function wheelParts(k, x, z, r = 0.4) {
  k.add('rubber', loop((t) => [x, r + Math.sin(t * TAU) * (r - 0.1), z + Math.cos(t * TAU) * (r - 0.1)], 0.1, { steps: 28, seg: 10, front: [1, 0, 0], flat: 1.0 }));
  k.add('steel', loft([{ c: [x - 0.09, r, z], rx: r * 0.55 }, { c: [x + 0.09, r, z], rx: r * 0.55 }], { seg: 24, caps: 'flat' }).rotate(0, 0, 0));
}
export function ambulance() {
  const k = new Kit();
  const sec = (z, hw, yb, yt, n = 5) => ({ c: [0, (yb + yt) / 2, z], rx: hw, rz: (yt - yb) / 2, n });
  // patient module
  k.add('ambulance', loft([sec(-2.75, 0.98, 0.78, 2.5), sec(-2.68, 1.06, 0.72, 2.6), sec(0.35, 1.06, 0.72, 2.6), sec(0.42, 0.98, 0.78, 2.5)], { seg: 40, caps: 'flat' }));
  // cab with sloped windscreen and bonnet
  k.add('ambulance', loft([sec(0.45, 0.95, 0.66, 2.2), sec(1.2, 0.98, 0.62, 2.14), sec(1.62, 0.96, 0.62, 1.7), sec(1.75, 0.95, 0.62, 1.45), sec(2.42, 0.9, 0.62, 1.3), sec(2.6, 0.82, 0.68, 1.12)], { seg: 40, sub: 2, caps: 'flat' }));
  for (const s of [-1, 1]) {
    k.add('black', box(s * 0.972, 1.75, 0.92, 0.03, 0.52, 0.68, { b: 0.012 }));
    k.add('red', box(s * 1.067, 1.38, -1.15, 0.012, 0.24, 3.05, { b: 0.004 }), box(s * 0.975, 1.2, 1.1, 0.012, 0.17, 1.1, { b: 0.004 }));
    k.add('darkmetal', box(s * 1.07, 1.95, -1.9, 0.012, 0.42, 0.62), rod([s * 0.97, 1.55, 1.42], [s * 1.2, 1.62, 1.55], 0.022), box(s * 1.21, 1.62, 1.55, 0.06, 0.3, 0.17, { b: 0.025 }));
    for (const z of [-1.9, 1.75]) { wheelParts(k, s * 0.94, z, 0.44); k.add('darkmetal', loop((t) => [s * 1.04, 0.44 + Math.sin(t * Math.PI) * 0.54, z - Math.cos(t * Math.PI) * 0.54], 0.045, { steps: 20, front: [1, 0, 0] })); }
    k.add('chrome', box(s * 1.075, 1.6, 0.05, 0.02, 0.05, 0.16));
    k.add('glowWarm', ball(s * 0.58, 0.93, 2.585, 0.12, { ry: 0.085, rz: 0.04 }));
    k.add('glowRed', box(s * 0.82, 1.0, -2.765, 0.13, 0.22, 0.03));
    k.obj(sign(['PORT CALDER E.M.S.'], 1.5, 0.22, { x: s * 1.08, y: 1.95, z: -0.6, ry: (s * Math.PI) / 2, bg: 0xcfd0c8, fg: 0x15483f, border: 0xcfd0c8 }));
    k.add('darkmetal', box(s * 0.45, 1.75, -2.77, 0.7, 0.55, 0.025));
  }
  k.add('black', box(0, 1.82, 1.5, 1.72, 0.58, 0.03, { rx: -0.78, b: 0.012 }));
  k.add('darkmetal', box(0, 0.64, 2.62, 1.9, 0.24, 0.2, { b: 0.07 }), box(0, 0.6, -2.84, 1.9, 0.16, 0.24, { b: 0.04 }), box(0, 0.55, 0, 1.7, 0.3, 4.9));
  for (let i = 0; i < 6; i++) k.add('chrome', box(0, 0.83 + i * 0.045, 2.6, 0.7, 0.018, 0.03, { b: 0.006 }));
  k.add('darkmetal', box(0, 2.68, 0.0, 1.5, 0.08, 0.32));
  for (let i = 0; i < 6; i++) k.add(i % 2 ? 'glowRed' : 'glowBlue', box(-0.6 + i * 0.24, 2.76, 0, 0.2, 0.13, 0.26, { b: 0.05 }));
  return k.build();
}

export function helicopter() {
  const k = new Kit();
  k.add('navy', loft([[-1.5, 1.35, 0.35, 0.4], [-1.0, 1.28, 0.72, 0.68], [0.0, 1.25, 0.86, 0.8], [0.9, 1.2, 0.82, 0.74], [1.55, 1.08, 0.58, 0.52], [1.95, 0.98, 0.24, 0.22]].map(([z, y, rx, rz]) => ({ c: [0, y, z], rx, rz })), { seg: 32, sub: 4, n: 2.6 }));
  k.add('black', loft([[0.65, 1.46, 0.79, 0.52], [1.2, 1.36, 0.7, 0.46], [1.6, 1.22, 0.5, 0.32], [1.92, 1.08, 0.21, 0.15]].map(([z, y, rx, rz]) => ({ c: [0, y, z], rx: rx * 1.03, rz: rz, rb: rz * 0.55 })), { seg: 32, sub: 4, n: 2.6 }));
  k.add('navy', loft([[-1.3, 1.55, 0.36], [-2.6, 1.68, 0.18], [-4.2, 1.82, 0.11]].map(([z, y, r]) => ({ c: [0, y, z], rx: r, rz: r * 1.1 })), { seg: 18, sub: 3 }));
  k.add('white', loft([{ c: [0, 1.7, -3.9], rx: 0.035, rz: 0.2 }, { c: [0, 2.45, -4.4], rx: 0.025, rz: 0.13 }], { seg: 10, caps: 'flat' }), box(0, 1.78, -3.35, 1.0, 0.045, 0.25, { b: 0.018 }), box(0, 1.3, 0, 1.74, 0.17, 1.9, { b: 0.07 }));
  k.add('darkmetal', loft([[1.95, 0.45, 0.62], [2.25, 0.32, 0.45], [2.38, 0.14, 0.2]].map(([y, rx, rz]) => ({ c: [0, y, -0.2], rx, rz })), { seg: 20, axis: [0, 1, 0] }), rod([0, 2.3, -0.15], [0, 2.66, -0.15], 0.07));
  for (const s of [-1, 1]) { k.add('chrome', pipe([[s * 0.9, 0.08, -1.2], [s * 0.9, 0.08, 1.2], [s * 0.9, 0.22, 1.55]], 0.055, { sub: 3 })); for (const z of [-0.65, 0.65]) k.add('chrome', pipe([[s * 0.9, 0.09, z], [s * 0.72, 0.42, z], [s * 0.5, 0.68, z]], 0.043, { sub: 3 })); k.add('glowWarm', ball(s * 0.86, 1.22, 0.5, 0.03)); }
  k.obj(sign(['NORTHGATE AIR RESCUE'], 1.7, 0.2, { x: 0.89, y: 0.98, z: -0.1, ry: Math.PI / 2, bg: 0x1a2438, fg: 0xe4e0d0, border: 0x1a2438 }));
  const g = k.build();
  const rk = new Kit();
  for (let i = 0; i < 2; i++) rk.add('black', box(0, 0, 0, 7.4, 0.035, 0.24, { ry: (i * Math.PI) / 2, b: 0.012 }));
  rk.add('chrome', ball(0, 0.02, 0, 0.13, { ry: 0.08 }));
  const rotor = rk.build({ cast: false }); rotor.position.set(0, 2.68, -0.15); g.add(rotor);
  const tk = new Kit();
  for (let i = 0; i < 2; i++) tk.add('black', box(0, 0, 0, 0.02, 1.05, 0.1, { rx: (i * Math.PI) / 2, b: 0.006 }));
  const tail = tk.build({ cast: false }); tail.position.set(0.16, 1.85, -4.2); g.add(tail);
  g.userData = { rotor, tail };
  return g;
}

export function streetLamp(on = true) {
  const k = new Kit();
  k.add('iron', lathe(0, 0, [[0, 0.2], [0.1, 0.19], [0.18, 0.11], [0.5, 0.085], [0.56, 0.11], [0.62, 0.065], [3.2, 0.045], [3.3, 0.075], [3.36, 0.04]], { seg: 16 }));
  k.add('iron', lathe(0, 0, [[3.36, 0.11], [3.4, 0.13]], { seg: 8 }), lathe(0, 0, [[3.84, 0.2], [3.9, 0.12], [3.98, 0.03], [4.06, 0.04]], { seg: 8 }));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; k.add('iron', rod([Math.cos(a) * 0.125, 3.4, Math.sin(a) * 0.125], [Math.cos(a) * 0.175, 3.84, Math.sin(a) * 0.175], 0.011)); }
  k.add(on ? 'glowWarm' : 'glassDirty', lathe(0, 0, [[3.42, 0.105], [3.82, 0.15]], { seg: 8 }));
  return k.build({ cast: false });
}

export function ironFence(len, h = 1.7) {
  const k = new Kit(), n = Math.round(len / 0.16);
  for (let i = 0; i <= n; i++) { const x = -len / 2 + (i / n) * len; k.add('iron', rod([x, 0.1, 0], [x, h, 0], 0.014, { seg: 6 }), spike([[x, h - 0.01, 0], [x, h + 0.11, 0]], 0.028, { flat: 0.4, seg: 5, sub: 1 })); }
  for (const y of [0.22, h - 0.18]) k.add('iron', box(0, y, 0, len, 0.045, 0.035));
  for (let x = -len / 2; x <= len / 2 + 0.01; x += len / Math.max(1, Math.round(len / 2.4))) k.add('stone', box(x, (h + 0.15) / 2, 0, 0.28, h + 0.15, 0.28, { b: 0.04 })).add('stone', ball(x, h + 0.28, 0, 0.12));
  return k.build();
}

export function rubble(seed = 1, r = 0.9, n = 22) {
  const k = new Kit(), R = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * r, s = R.range(0.07, 0.28) * (1 - d / r * 0.5);
    const pts = []; for (let j = 0; j < 9; j++) pts.push(new THREE.Vector3(R.range(-s, s), R.range(-s * 0.7, s * 0.7), R.range(-s, s)));
    const g = new ConvexGeometry(pts); g.translate(Math.cos(a) * d, s * 0.4, Math.sin(a) * d);
    k.add(R() < 0.6 ? 'concrete' : R() < 0.5 ? 'brick' : 'plaster', g);
  }
  for (let i = 0; i < 4; i++) k.add('darkwood', box(R.range(-r, r) * 0.7, R.range(0.05, 0.3), R.range(-r, r) * 0.7, R.range(0.5, 1.2), 0.07, 0.1, { ry: R() * 3, rz: R.range(-0.4, 0.4) }));
  return k.build();
}

export function papers(seed = 1, r = 1, n = 14) {
  const g = new THREE.Group(), R = rng(seed);
  for (let i = 0; i < n; i++) { const p = panel(0.2, 0.27, texMat(paperTexture(seed * 7 + (i % 5))), R.range(-r, r), 0.006 + i * 0.0004, R.range(-r, r)); p.rotation.set(-Math.PI / 2, 0, R() * TAU); p.receiveShadow = true; g.add(p); }
  return g;
}

export function shelfUnit(seed = 1) {
  // a rolling archive stack on rails, used by the motorised records puzzle
  const k = new Kit();
  const a = bookshelf(1.9, 2.3, seed, { boxes: true, mat: 'greenmetal', d: 0.42, sparse: 0.06 });
  a.position.z = 0.22; const b = bookshelf(1.9, 2.3, seed + 5, { boxes: true, mat: 'greenmetal', d: 0.42 }); b.position.z = -0.22; b.rotation.y = Math.PI;
  k.obj(a).obj(b);
  k.add('darkmetal', box(0, 0.045, 0, 2.05, 0.09, 0.95));
  for (const s of [-1, 1]) { k.add('greenmetal', box(s * 0.995, 1.18, 0, 0.08, 2.34, 0.92)); k.add('chrome', ring([s * 1.07, 1.15, 0], 0.17, 0.018, { axis: 'x' })); for (let i = 0; i < 3; i++) { const t = (i / 3) * TAU; k.add('chrome', rod([s * 1.07, 1.15, 0], [s * 1.07, 1.15 + Math.sin(t) * 0.17, Math.cos(t) * 0.17], 0.012)); } k.obj(sign(['K — M'], 0.34, 0.11, { x: s * 1.04, y: 1.72, z: 0, ry: (s * Math.PI) / 2 })); }
  return k.build();
}

export function vending() {
  const k = new Kit();
  k.add('darkred', box(0, 0.95, 0, 0.92, 1.9, 0.72, { b: 0.07 }));
  k.add('dim', box(-0.11, 1.17, 0.33, 0.6, 1.15, 0.05));
  for (let r = 0; r < 4; r++) { k.add('chrome', box(-0.11, 0.75 + r * 0.28, 0.36, 0.58, 0.016, 0.05, { b: 0.005 })); for (let i = 0; i < 5; i++) if ((r * 5 + i) % 4 !== 1) k.add(['blue', 'yellow', 'green', 'white'][(r + i) % 4], lathe(-0.34 + i * 0.115, 0.35, [[0.76 + r * 0.28, 0.034], [0.88 + r * 0.28, 0.034], [0.9 + r * 0.28, 0.02]], { seg: 8 })); }
  k.add('glass', box(-0.11, 1.17, 0.395, 0.6, 1.15, 0.008, { b: 0.002 }));
  k.add('chrome', box(0.32, 1.2, 0.37, 0.17, 0.5, 0.025), box(-0.11, 0.38, 0.37, 0.6, 0.2, 0.025));
  k.add('black', box(-0.11, 0.38, 0.385, 0.5, 0.13, 0.012));
  k.obj(sign(['FIZZ-O'], 0.7, 0.18, { y: 1.8, z: 0.363, bg: 0x6a100c, fg: 0xf4e8d0, glow: 1.2 }));
  return k.build();
}

export function trashBin() {
  const k = new Kit();
  k.add('darkmetal', lathe(0, 0, [[0.01, 0.13], [0.38, 0.17], [0.4, 0.18]], { seg: 14, mod: (u) => 1 + Math.sin(u * TAU * 14) * 0.025 }));
  k.add('cream', ball(0.03, 0.4, 0.02, 0.07), ball(-0.06, 0.38, -0.04, 0.055), ball(0.2, 0.05, 0.13, 0.05));
  return k.build();
}

export function mapBoard() {
  const k = new Kit();
  k.add('darkwood', box(0, 0, 0, 1.12, 0.86, 0.045));
  const c = makeCanvas(256, 192), g = c.getContext('2d'), R = rng(77);
  g.fillStyle = '#cfc39e'; g.fillRect(0, 0, 256, 192); g.strokeStyle = '#4a3822'; g.lineWidth = 2.5;
  for (const [x, y, w, h] of [[88, 60, 80, 70], [30, 70, 55, 40], [172, 66, 58, 56], [92, 20, 70, 36], [96, 134, 66, 36]]) { g.strokeRect(x, y, w, h); g.fillStyle = 'rgba(120,90,50,.14)'; g.fillRect(x, y, w, h); }
  g.fillStyle = '#3a2a16'; g.font = 'bold 15px Georgia'; g.textAlign = 'center'; g.fillText('VESPER HALL — EVACUATION', 128, 15);
  g.fillStyle = '#a8201a'; g.beginPath(); g.arc(54, 90, 5, 0, TAU); g.fill();
  for (let i = 0; i < 6; i++) stain(g, R() * 256, R() * 192, 24, 0x604418, 0.3, R); speckle(g, 256, 192, R, 200, [0x000000], 2, 0.2);
  k.obj(panel(1.02, 0.77, texMat(canvasTexture(c, { wrap: false }), { glow: 0.42 }), 0, 0, 0.026));
  for (const x of [-0.53, 0.53]) for (const y of [-0.4, 0.4]) k.add('brass', ball(x, y, 0.03, 0.018));
  return k.build({ cast: false });
}

/** Painted portrait of a past mayor in a heavy frame. */
export function portrait(seed = 1, w = 0.8, h = 1.05) {
  const k = new Kit(), R = rng(seed + 5);
  const c = makeCanvas(160, 210), g = c.getContext('2d');
  const gr = g.createRadialGradient(80, 80, 10, 80, 105, 140); gr.addColorStop(0, '#4a3c28'); gr.addColorStop(1, '#120c08'); g.fillStyle = gr; g.fillRect(0, 0, 160, 210);
  g.fillStyle = R.pick(['#1a1c24', '#26161a', '#161e18']); g.beginPath(); g.moveTo(22, 210); g.quadraticCurveTo(30, 128, 80, 122); g.quadraticCurveTo(132, 128, 140, 210); g.fill();
  g.fillStyle = '#d8d0bc'; g.beginPath(); g.moveTo(66, 124); g.lineTo(80, 158); g.lineTo(94, 124); g.fill();
  g.fillStyle = R.pick(['#a87c5c', '#b89070', '#8c6448']); g.beginPath(); g.ellipse(80, 86, 26, 34, 0, 0, TAU); g.fill();
  g.fillStyle = R.pick(['#cfc8bc', '#3a2a18', '#6a5a48']); g.beginPath(); g.ellipse(80, 62, 29, 17, 0, Math.PI, 0); g.fill(); g.fillRect(51, 60, 7, 26); g.fillRect(102, 60, 7, 26);
  g.fillStyle = 'rgba(20,10,6,.8)'; g.fillRect(66, 80, 9, 4); g.fillRect(86, 80, 9, 4); g.fillRect(72, 106, 17, 3); g.fillStyle = 'rgba(60,30,18,.4)'; g.fillRect(78, 84, 5, 16);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '200,170,120'},${R() * 0.11})`; g.fillRect(R() * 160, R() * 210, 2 + R() * 5, 1 + R() * 2); }
  k.obj(panel(w, h, texMat(canvasTexture(c, { wrap: false })), 0, 0, 0.022));
  for (const s of [-1, 1]) k.add('bronze', box((s * w) / 2, 0, 0.03, 0.09, h + 0.09, 0.06, { b: 0.028 }), box(0, (s * h) / 2, 0.03, w + 0.09, 0.09, 0.06, { b: 0.028 })).add('gold', box((s * (w - 0.1)) / 2, 0, 0.035, 0.016, h - 0.1, 0.025), box(0, (s * (h - 0.1)) / 2, 0.035, w - 0.1, 0.016, 0.025));
  for (const x of [-w / 2, w / 2]) for (const y of [-h / 2, h / 2]) k.add('gold', ball(x, y, 0.06, 0.042, { rz: 0.025 }));
  return k.build({ cast: false });
}

export function sconce(on = true) {
  const k = new Kit();
  k.add('bronze', box(0, 0, 0.02, 0.14, 0.3, 0.035, { b: 0.015 }), pipe([[0, -0.05, 0.04], [0, -0.11, 0.14], [0, -0.04, 0.19]], 0.012, { sub: 3 }), lathe(0, 0.19, [[-0.045, 0.02], [-0.02, 0.055], [-0.012, 0.03]], { seg: 10 }));
  k.add(on ? 'glowWarm' : 'glassDirty', lathe(0, 0.19, [[-0.015, 0.032], [0.05, 0.062], [0.14, 0.05], [0.17, 0.02]], { seg: 10 }));
  return k.build({ cast: false });
}

/** Hanging civic banner with the bell device. */
export function banner(w = 0.9, h = 2.8, color = 0x5a1c18) {
  const c = makeCanvas(128, 384), g = c.getContext('2d'), R = rng(61);
  g.fillStyle = `#${color.toString(16).padStart(6, '0')}`; g.fillRect(0, 0, 128, 384);
  g.strokeStyle = '#b09050'; g.lineWidth = 6; g.strokeRect(9, 9, 110, 366);
  g.fillStyle = '#c0a060';
  g.beginPath(); g.moveTo(34, 168); g.quadraticCurveTo(46, 160, 47, 128); g.quadraticCurveTo(48, 96, 64, 96); g.quadraticCurveTo(80, 96, 81, 128); g.quadraticCurveTo(82, 160, 94, 168); g.closePath(); g.fill();
  g.fillRect(60, 84, 8, 14); g.beginPath(); g.arc(64, 178, 8, 0, TAU); g.fill();
  g.font = 'bold 17px Georgia'; g.textAlign = 'center'; g.fillText('PORT', 64, 220); g.fillText('CALDER', 64, 242); g.font = '13px Georgia'; g.fillText('M·DCCC·LXXI', 64, 270);
  for (let i = 0; i < 10; i++) stain(g, R() * 128, R() * 384, 14 + R() * 40, 0x100806, 0.35, R);
  const geo = new THREE.PlaneGeometry(w, h, 12, 24), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const t = 0.5 - y / h; p.setZ(i, Math.sin((x / w) * 14 + y * 0.8) * 0.045 * t + 0.02); if (y < -h / 2 + 0.01) p.setY(i, y - (1 - Math.abs(x / w) * 2) * 0.22); }
  geo.computeVertexNormals();
  const group = new THREE.Group();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: canvasTexture(c, { wrap: false }), side: THREE.DoubleSide }));
  m.receiveShadow = true; group.add(m);
  const k = new Kit(); k.add('brass', rod([-w / 2 - 0.1, h / 2 + 0.02, 0.03], [w / 2 + 0.1, h / 2 + 0.02, 0.03], 0.022), ball(-w / 2 - 0.12, h / 2 + 0.02, 0.03, 0.042), ball(w / 2 + 0.12, h / 2 + 0.02, 0.03, 0.042));
  group.add(k.build({ cast: false }));
  return group;
}
