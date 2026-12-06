// Weapons and inventory items, sculpted with the same loft toolkit as the cast.
// One painted atlas serves every model, so each item is a single draw call.
import * as THREE from 'three';
import { Part, loft, tube, slab, loop, spike, ellipsoid, assemble } from './loft.js';
import { makeCanvas, canvasTexture, pixels, blood, stain } from './textures.js';
import { rng, fbm } from '../core/util.js';
import { actorMaterial } from '../engine/ps1.js';

const N = 8; // swatch grid
const SWATCH = ['gunmetal', 'blued', 'steel', 'brass', 'copper', 'iron', 'wood', 'leather', 'polymer', 'white', 'red', 'blue', 'green', 'glassBlue', 'amber', 'paper', 'canvas', 'gold', 'darkred', 'silver', 'olive', 'yellow', 'teal', 'black', 'grip', 'rust', 'shellRed', 'lead', 'woodDark', 'liquidRed', 'liquidGreen', 'violet'];
const BASE = { gunmetal: 0x3c4045, blued: 0x23272e, steel: 0x8d949a, brass: 0xb08a3c, copper: 0xa8603a, iron: 0x45413c, wood: 0x6e4222, leather: 0x5a3b26, polymer: 0x1a1b1d, white: 0xd8d6cc, red: 0x9c1d18, blue: 0x244a9a, green: 0x35663a, glassBlue: 0x7fb0c4, amber: 0xa9701c, paper: 0xcdbf98, canvas: 0x6b6a4a, gold: 0xc9a54a, darkred: 0x55100e, silver: 0xb8bec4, olive: 0x565a34, yellow: 0xc9a817, teal: 0x1d5a5e, black: 0x0c0c0d, grip: 0x24201c, rust: 0x71401f, shellRed: 0x8e2018, lead: 0x6c6e72, woodDark: 0x3e2414, liquidRed: 0x7a0f14, liquidGreen: 0x5c9c3c, violet: 0x55356e };
// label rects (u, v, w, h) in the lower half of the atlas
const LABEL = {
  ammo9: [0, 0.5, 0.25, 0.125], shells: [0.25, 0.5, 0.25, 0.125], ammo44: [0.5, 0.5, 0.25, 0.125], saline: [0.75, 0.5, 0.25, 0.125],
  spray: [0, 0.625, 0.25, 0.125], coag: [0.25, 0.625, 0.25, 0.125], antigen: [0.5, 0.625, 0.25, 0.125], serum: [0.75, 0.625, 0.25, 0.125],
  powderA: [0, 0.75, 0.25, 0.125], powderB: [0.25, 0.75, 0.25, 0.125], powderC: [0.5, 0.75, 0.25, 0.125], tape: [0.75, 0.75, 0.25, 0.125],
  keycard: [0, 0.875, 0.25, 0.125], sun: [0.25, 0.875, 0.125, 0.125], moon: [0.375, 0.875, 0.125, 0.125], cross: [0.5, 0.875, 0.125, 0.125], map: [0.625, 0.875, 0.1875, 0.125], doc: [0.8125, 0.875, 0.1875, 0.125],
};

export const sw = (name) => { const i = SWATCH.indexOf(name); return [(i % N) / N + 0.012, Math.floor(i / N) / N + 0.012, 1 / N - 0.024, 1 / N - 0.024]; };

let atlas = null;
function paintAtlas() {
  const c = makeCanvas(1024, 1024), x = c.getContext('2d'), R = rng(17);
  SWATCH.forEach((name, i) => {
    const s = 1024 / N, ox = (i % N) * s, oy = Math.floor(i / N) * s;
    const base = BASE[name], wood = name.startsWith('wood'), metal = ['gunmetal', 'blued', 'steel', 'brass', 'copper', 'iron', 'gold', 'silver', 'lead', 'rust'].includes(name);
    const tile = makeCanvas(s, s), t = tile.getContext('2d');
    pixels(t, s, s, (u, v) => {
      const n = fbm(u * 9, v * 9, i * 7 + 3, 4) - 0.5;
      let k = 1 + n * (metal ? 0.28 : 0.2);
      if (wood) k = 1 + (Math.sin(u * 42 + fbm(u * 3, v * 14, 5, 4) * 11) * 0.17) + n * 0.25;
      if (metal) k += Math.pow(Math.max(0, Math.sin(u * 6.283 * 2 + 0.9)), 8) * 0.55 - Math.pow(Math.max(0, Math.sin(u * 6.283 * 2 + 4)), 4) * 0.18;
      if (name === 'grip') k = ((Math.floor(u * 26) + Math.floor(v * 26)) % 2 ? 1.25 : 0.8) + n * 0.15;
      if (name === 'canvas') k += ((Math.floor(u * 64) + Math.floor(v * 64)) % 2 ? 0.07 : -0.07);
      if (name.startsWith('glass') || name === 'amber') k += Math.pow(Math.max(0, Math.sin(u * 12.57 + 1)), 16) * 0.9;
      if (name.startsWith('liquid')) k += Math.pow(Math.max(0, Math.sin(u * 12.57 + 1)), 14) * 1.1;
      if (name === 'rust') k += (fbm(u * 24, v * 24, 91, 3) - 0.5) * 0.7;
      const r = (base >> 16) & 255, g = (base >> 8) & 255, b = base & 255;
      return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)];
    });
    if (metal) for (let j = 0; j < 40; j++) { t.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.22)'; t.fillRect(R() * s, R() * s, 2 + R() * 22, 1); }
    x.drawImage(tile, ox, oy);
  });
  const label = (key, fn) => { const [u, v, w, h] = LABEL[key]; x.save(); x.beginPath(); x.rect(u * 1024, v * 1024, w * 1024, h * 1024); x.clip(); x.translate(u * 1024, v * 1024); fn(w * 1024, h * 1024); x.restore(); };
  const text = (s, px, py, size, color, font = 'Arial Narrow, Arial, sans-serif', weight = 'bold') => { x.fillStyle = color; x.font = `${weight} ${size}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, px, py); };
  const box = (key, bg, band, title, sub, fg = '#f1ead2') => label(key, (w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = band; x.fillRect(0, h * 0.62, w, h * 0.22);
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 3; x.strokeRect(7, 7, w - 14, h - 14);
    text(title, w / 2, h * 0.36, 46, fg); text(sub, w / 2, h * 0.735, 20, '#fff');
    stain(x, R() * w, R() * h, 40, 0x1c140a, 0.35, R);
  });
  box('ammo9', '#2d3a2c', '#8c6f2a', '9mm', 'KESTREL  50 CTG');
  box('shells', '#5a1f18', '#b08a3c', '12 GA', 'BUCKSHOT  No.00');
  box('ammo44', '#1d2438', '#7a2a1c', '.44', 'CONSTABLE MAGNUM');
  box('saline', '#dcded8', '#2f6aa0', 'SALINE', '0.9% STERILE 250ml', '#1d3448');
  box('spray', '#e4e0d2', '#a31d18', 'TRAUMA', 'HAEMOSTATIC FOAM', '#7a1210');
  box('coag', '#d9d2bd', '#6a3a8a', 'COAG-V', 'ANTITOXIN 10ml', '#3a1d50');
  box('antigen', '#cfd8d0', '#1e6e52', 'MB-7 Ag', 'MERIDIAN BIOLOGIC', '#10402e');
  box('serum', '#e8e2c8', '#c09018', 'SERUM', 'FOR IMMEDIATE USE', '#4a3808');
  box('powderA', '#4a4636', '#a8401c', 'PWDR A', 'FAST BURN');
  box('powderB', '#3b4448', '#c09018', 'PWDR B', 'SLOW BURN');
  box('powderC', '#2c2226', '#7a1a30', 'PWDR C', 'MAGNUM BLEND');
  box('tape', '#cbbd94', '#35302a', 'BLANK', 'WATCH LOG  C-60', '#2a2018');
  label('keycard', (w, h) => { x.fillStyle = '#1e3f8c'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8e8ee'; x.fillRect(0, 12, w, 26); text('4th PRECINCT', w / 2, 25, 20, '#14285c'); x.fillStyle = '#c9a54a'; x.fillRect(22, 56, 44, 34); x.fillStyle = '#9db0d8'; x.fillRect(172, 50, 58, 66); text('EVIDENCE', 108, 74, 22, '#fff'); text('CLEARANCE B', 108, 100, 15, '#cdd8f4'); });
  const sealFace = (key, moon) => label(key, (w, h) => {
    x.fillStyle = '#8d7434'; x.fillRect(0, 0, w, h); const cx = w / 2, cy = h / 2;
    for (let i = 0; i < 4; i++) { x.strokeStyle = i % 2 ? '#e4cd86' : '#4c3a12'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 60 - i * 7, 0, 6.3); x.stroke(); }
    x.strokeStyle = '#f0dc9a'; x.fillStyle = '#f0dc9a'; x.lineWidth = 5;
    if (moon) { x.beginPath(); x.arc(cx, cy, 24, 0, 6.3); x.fill(); x.fillStyle = '#8d7434'; x.beginPath(); x.arc(cx + 12, cy - 5, 22, 0, 6.3); x.fill(); }
    else { x.beginPath(); x.arc(cx, cy, 13, 0, 6.3); x.fill(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; x.beginPath(); x.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18); x.lineTo(cx + Math.cos(a) * 31, cy + Math.sin(a) * 31); x.stroke(); } }
    stain(x, R() * w, R() * h, 40, 0x2a2008, 0.4, R);
  });
  sealFace('sun', false); sealFace('moon', true);
  label('cross', (w, h) => { x.fillStyle = '#e2ded0'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d6a52'; x.fillRect(w * 0.4, h * 0.2, w * 0.2, h * 0.6); x.fillRect(w * 0.2, h * 0.4, w * 0.6, h * 0.2); });
  label('map', (w, h) => { x.fillStyle = '#c9bc94'; x.fillRect(0, 0, w, h); x.strokeStyle = '#4a3c28'; x.lineWidth = 2; for (let i = 0; i < 12; i++) x.strokeRect(10 + R() * (w - 70), 28 + R() * (h - 70), 22 + R() * 42, 16 + R() * 32); text('VESPER HALL', w / 2, 15, 17, '#2c2014', 'Georgia, serif'); });
  label('doc', (w, h) => { x.fillStyle = '#d6cbab'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(40,30,20,.7)'; x.fillRect(18, 12, w * 0.55, 6); for (let i = 0; i < 11; i++) x.fillRect(14, 30 + i * 8, w * 0.5 + R() * w * 0.34, 2); blood(x, w * 0.78, h * 0.76, 13, R, 0.7); });
  const t = canvasTexture(c, { wrap: false });
  return t;
}

let mat = null;
export function itemMaterial() {
  if (!mat) { atlas = paintAtlas(); mat = actorMaterial({ map: atlas }); }
  return mat;
}

const mesh = (parts) => { const m = new THREE.Mesh(assemble(parts), itemMaterial()); m.castShadow = true; return m; };
const L = (name) => LABEL[name];

// ------------------------------------------------------------- shape helpers
/** Round section along +Z. profile: [[z, r, ry?]] */
const lathZ = (profile, swatch, o = {}) => loft(profile.map(([z, r, ry]) => ({ c: [o.x || 0, o.y || 0, z], rx: r, rz: ry ?? r })), { seg: o.seg ?? 12, rect: sw(swatch), caps: 'flat', ...o });
const lathY = (profile, swatch, o = {}) => loft(profile.map(([y, r, rz]) => ({ c: [o.x || 0, y, o.z || 0], rx: r, rz: rz ?? r })), { seg: o.seg ?? 14, rect: Array.isArray(swatch) ? swatch : sw(swatch), caps: 'flat', ...o });
/** Squared section along +Z. profile: [[z, halfW, top, bottom, centreY]] */
const barZ = (profile, swatch, o = {}) => loft(profile.map(([z, hw, top, bot, cy]) => ({ c: [o.x || 0, cy ?? o.y ?? 0, z], rx: hw, rz: top, rb: bot ?? top })), { seg: o.seg ?? 16, n: o.n ?? 5, rect: sw(swatch), caps: 'flat', ...o });
/** Wrap a label around the front arc of a cylinder standing on Y. */
const wrapY = (y0, y1, r, label, o = {}) => {
  const part = new Part(L(label)), n = 14, arc = o.arc ?? 2.5;
  for (let i = 0; i <= n; i++) {
    const a = -arc / 2 + (i / n) * arc, x = (o.x || 0) + Math.sin(a) * r, z = (o.z || 0) + Math.cos(a) * r;
    part.add([x, y0, z], i / n, 0, null); part.add([x, y1, z], i / n, 1, null);
  }
  for (let i = 0; i < n; i++) { const a = i * 2; part.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return part;
};
/** Flat printed face (a quad filling a label rect), facing +Z by default. */
function decal(w, h, label, o = {}) {
  const hw = w / 2, hh = h / 2, part = new Part(L(label));
  part.add([-hw, -hh, 0], 0, 0, null); part.add([hw, -hh, 0], 1, 0, null); part.add([hw, hh, 0], 1, 1, null); part.add([-hw, hh, 0], 0, 1, null);
  part.idx.push(0, 1, 2, 0, 2, 3);
  if (o.rx || o.ry || o.rz) part.rotate(o.rx || 0, o.ry || 0, o.rz || 0);
  part.translate(o.x || 0, o.y || 0, o.z || 0);
  return part;
}

// ================================================================== WEAPONS
function pistol() {
  const p = [];
  // slide with chamfered top and nose
  const slide = barZ([[-0.062, 0.0115, 0.012, 0.011, 0.038], [-0.056, 0.0138, 0.016, 0.012, 0.038], [0.07, 0.0138, 0.016, 0.012, 0.038], [0.104, 0.0134, 0.0155, 0.012, 0.038], [0.118, 0.0112, 0.011, 0.011, 0.0375]], 'blued', { sub: 1, n: 4.2 });
  p.push(slide);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) p.push(slab([s * 0.0142, 0.04, -0.05 + i * 0.0052], 0.0012, 0.021, 0.0023, { rect: sw('gunmetal') }));
  p.push(slab([0.0132, 0.047, 0.018], 0.0025, 0.0085, 0.034, { rect: sw('steel') })); // ejection port
  p.push(lathZ([[0.112, 0.0058], [0.131, 0.0058]], 'steel', { y: 0.04 }));
  p.push(lathZ([[0.1305, 0.0032], [0.1318, 0.0032]], 'black', { y: 0.04 }));
  p.push(slab([0, 0.058, 0.104], 0.0036, 0.008, 0.008, { rect: sw('gunmetal') }));
  for (const s of [-1, 1]) p.push(slab([s * 0.0058, 0.058, -0.05], 0.0046, 0.008, 0.007, { rect: sw('gunmetal') }));
  p.push(spike([[0, 0.044, -0.061], [0, 0.052, -0.072], [0, 0.056, -0.079]], 0.0046, { rect: sw('gunmetal') })); // hammer
  // frame and dust cover
  p.push(barZ([[-0.052, 0.0115, 0.006, 0.008, 0.02], [0.04, 0.012, 0.006, 0.008, 0.02], [0.098, 0.0108, 0.005, 0.007, 0.022]], 'gunmetal'));
  // grip, raked back, with panels and magazine base
  const grip = (hw, hd, sc, swn) => loft([{ c: [0, 0.02, -0.018], rx: hw, rz: hd * 1.12, n: 3.4 }, { c: [0, -0.018, -0.028], rx: hw * 0.96, rz: hd, n: 3.2 }, { c: [0, -0.058, -0.043], rx: hw, rz: hd * 1.03, n: 3.2 }, { c: [0, -0.082, -0.05], rx: hw * 1.1, rz: hd * 1.15, n: 3.6 }], { seg: 14, sub: 2, rect: sw(swn), caps: 'flat', axis: [0, 1, 0] });
  p.push(grip(0.0118, 0.02, 1, 'polymer'));
  for (const s of [-1, 1]) p.push(grip(0.0026, 0.0145, 1, 'grip').translate(s * 0.0108, -0.001, 0));
  p.push(slab([0, -0.087, -0.051], 0.027, 0.008, 0.046, { rect: sw('steel') }));
  p.push(spike([[0, 0.018, -0.036], [0, 0.012, -0.05], [0, 0.018, -0.062]], 0.007, { rect: sw('polymer'), flat: 0.7 })); // beavertail
  // trigger guard and trigger
  p.push(tube([[0, 0.014, 0.036], [0, -0.008, 0.038], [0, -0.022, 0.028], [0, -0.024, 0.006], [0, -0.016, -0.012]], 0.0029, { rect: sw('gunmetal'), seg: 6, sub: 3 }));
  p.push(spike([[0, 0.013, 0.012], [0, -0.002, 0.007], [0, -0.012, 0.012]], 0.0032, { rect: sw('steel'), flat: 0.8 }));
  p.push(lathZ([[0, 0.0019], [0.0016, 0.0019]], 'silver', { x: 0, y: 0.001, seg: 8 }).rotate(0, Math.PI / 2, 0, [0, 0.001, 0]).translate(0.0124, 0.009, -0.004));
  return { parts: p, muzzle: [0, 0.04, 0.14] };
}

function shotgun() {
  const p = [];
  // receiver
  p.push(barZ([[-0.07, 0.016, 0.022, 0.024, 0.026], [-0.05, 0.019, 0.029, 0.028, 0.026], [0.075, 0.019, 0.029, 0.028, 0.026], [0.092, 0.017, 0.025, 0.025, 0.026]], 'blued', { n: 3.8 }));
  p.push(slab([0.0188, 0.035, 0.022], 0.0022, 0.018, 0.058, { rect: sw('steel') }));
  // barrel, magazine tube, bead and clamp
  p.push(lathZ([[0.085, 0.0128], [0.12, 0.0118], [0.55, 0.0108], [0.556, 0.0122], [0.575, 0.0122]], 'gunmetal', { y: 0.043 }));
  p.push(lathZ([[0.5745, 0.0076], [0.577, 0.0076]], 'black', { y: 0.043 }));
  p.push(lathZ([[0.085, 0.0112], [0.47, 0.0112], [0.474, 0.0135], [0.494, 0.0135], [0.5, 0.009]], 'blued', { y: 0.015 }));
  p.push(barZ([[0.455, 0.0098, 0.03, 0.028, 0.029], [0.468, 0.0098, 0.03, 0.028, 0.029]], 'steel', { n: 2.4 }));
  p.push(ellipsoid([0, 0.0575, 0.562], 0.0033, 0.0033, 0.0033, { rect: sw('brass'), seg: 8, rings: 4 }));
  p.push(barZ([[0.1, 0.0026, 0.002, 0.002, 0.0565], [0.54, 0.0024, 0.002, 0.002, 0.0545]], 'blued', { n: 4 })); // rib
  // ribbed pump forend
  const rib = [];
  for (let i = 0; i <= 22; i++) { const z = 0.222 + i * 0.0072, k = i === 0 || i === 22 ? 0.8 : i % 2 ? 1 : 0.86; rib.push([z, 0.0212 * k, 0.012 * k, 0.027 * k, 0.015]); }
  p.push(barZ(rib, 'wood', { n: 2.6 }));
  for (const s of [-1, 1]) p.push(tube([[s * 0.014, 0.012, 0.2], [s * 0.016, 0.013, 0.088]], 0.0025, { rect: sw('steel'), seg: 6 }));
  // stock with pistol grip and comb
  p.push(loft([
    { c: [0, 0.022, -0.065], rx: 0.0165, rz: 0.022, rb: 0.024 }, { c: [0, 0.006, -0.098], rx: 0.0145, rz: 0.019, rb: 0.022 }, { c: [0, -0.007, -0.13], rx: 0.0152, rz: 0.021, rb: 0.027 },
    { c: [0, -0.012, -0.19], rx: 0.017, rz: 0.031, rb: 0.038 }, { c: [0, -0.021, -0.28], rx: 0.0188, rz: 0.04, rb: 0.049 }, { c: [0, -0.028, -0.345], rx: 0.019, rz: 0.044, rb: 0.058 },
  ], { seg: 16, sub: 3, n: 2.7, rect: sw('wood'), caps: 'flat' }));
  p.push(barZ([[-0.362, 0.0188, 0.044, 0.059, -0.029], [-0.345, 0.0196, 0.046, 0.06, -0.028]], 'polymer', { n: 2.7 }));
  p.push(loft([{ c: [0, 0.004, -0.075], rx: 0.0132, rz: 0.02 }, { c: [0, -0.03, -0.095], rx: 0.0138, rz: 0.019 }, { c: [0, -0.056, -0.116], rx: 0.0152, rz: 0.023 }], { seg: 12, sub: 3, n: 2.6, rect: sw('wood'), caps: 'round', axis: [0, 1, -0.4] }));
  p.push(tube([[0, -0.001, 0.028], [0, -0.027, 0.02], [0, -0.035, -0.012], [0, -0.028, -0.048], [0, -0.012, -0.072]], 0.0033, { rect: sw('blued'), seg: 6, sub: 3 }));
  p.push(spike([[0, 0.0, -0.018], [0, -0.016, -0.025], [0, -0.025, -0.018]], 0.0036, { rect: sw('brass') }));
  // spare shells on the side saddle
  for (let i = 0; i < 4; i++) { const z = -0.02 + i * 0.022; p.push(lathY([[0.004, 0.0083], [0.036, 0.0083], [0.038, 0.006]], 'shellRed', { x: -0.028, z, seg: 8 })); p.push(lathY([[-0.007, 0.0092], [0.005, 0.0092]], 'brass', { x: -0.028, z, seg: 8 })); }
  p.push(slab([-0.0215, 0.015, 0.013], 0.005, 0.016, 0.096, { rect: sw('polymer') }));
  return { parts: p, muzzle: [0, 0.043, 0.59] };
}

function magnum() {
  const p = [];
  p.push(lathZ([[0.045, 0.0105], [0.2, 0.0098], [0.205, 0.0108], [0.214, 0.0104]], 'steel', { y: 0.049 }));
  p.push(lathZ([[0.2135, 0.0058], [0.2155, 0.0058]], 'black', { y: 0.049 }));
  p.push(barZ([[0.045, 0.0068, 0.008, 0.012, 0.034], [0.19, 0.0066, 0.008, 0.011, 0.034], [0.208, 0.0045, 0.006, 0.006, 0.038]], 'steel', { n: 3.2 })); // underlug
  p.push(barZ([[0.047, 0.004, 0.0035, 0.003, 0.0615], [0.206, 0.0032, 0.003, 0.003, 0.0605]], 'gunmetal'));
  p.push(spike([[0, 0.062, 0.193], [0, 0.072, 0.197], [0, 0.07, 0.205]], 0.0034, { rect: sw('red'), flat: 1.6 }));
  // fluted cylinder
  p.push(loft([{ c: [0, 0.036, -0.004], rx: 0.0195 }, { c: [0, 0.036, 0], rx: 0.023 }, { c: [0, 0.036, 0.04], rx: 0.023 }, { c: [0, 0.036, 0.044], rx: 0.019 }], { seg: 36, rect: sw('steel'), caps: 'flat', mod: (u, v) => 1 - Math.pow(Math.max(0, Math.cos(u * Math.PI * 12)), 6) * 0.15 }));
  // frame around cylinder
  p.push(barZ([[-0.036, 0.008, 0.005, 0.005, 0.0625], [0.052, 0.008, 0.005, 0.005, 0.0625]], 'steel'));
  p.push(barZ([[-0.04, 0.0105, 0.016, 0.026, 0.038], [-0.006, 0.0105, 0.028, 0.03, 0.037]], 'steel', { n: 3 }));
  p.push(barZ([[-0.012, 0.0095, 0.006, 0.008, 0.009], [0.056, 0.0095, 0.007, 0.009, 0.014]], 'steel'));
  p.push(barZ([[0.043, 0.009, 0.026, 0.03, 0.038], [0.056, 0.0088, 0.022, 0.026, 0.038]], 'steel', { n: 3 }));
  p.push(spike([[0, 0.05, -0.04], [0, 0.062, -0.052], [0, 0.062, -0.064]], 0.0058, { rect: sw('gunmetal'), flat: 0.7 }));
  p.push(loft([{ c: [0, 0.024, -0.03], rx: 0.0102, rz: 0.017, n: 2.6 }, { c: [0, -0.008, -0.036], rx: 0.0128, rz: 0.017, n: 2.4 }, { c: [0, -0.042, -0.05], rx: 0.0148, rz: 0.022, n: 2.4 }, { c: [0, -0.07, -0.062], rx: 0.0158, rz: 0.027, n: 2.6 }], { seg: 14, sub: 3, rect: sw('wood'), caps: 'round', capH: 0.4, axis: [0, 1, 0] }));
  for (const s of [-1, 1]) p.push(ellipsoid([s * 0.0152, -0.012, -0.039], 0.0015, 0.0042, 0.0042, { rect: sw('brass'), seg: 8, rings: 4 }));
  p.push(tube([[0, 0.006, 0.034], [0, -0.014, 0.034], [0, -0.025, 0.018], [0, -0.022, -0.006], [0, -0.008, -0.022]], 0.003, { rect: sw('steel'), seg: 6, sub: 3 }));
  p.push(spike([[0, 0.006, 0.01], [0, -0.008, 0.004], [0, -0.017, 0.012]], 0.0034, { rect: sw('gunmetal') }));
  return { parts: p, muzzle: [0, 0.049, 0.23] };
}

function knife() {
  const p = [];
  // blade: thin section with a clipped point
  const blade = [[0.052, 0.0019, 0.0125, 0.0145, 0.004], [0.13, 0.0019, 0.0125, 0.015, 0.004], [0.185, 0.0016, 0.0105, 0.0135, 0.004], [0.222, 0.0011, 0.0035, 0.0085, 0.008], [0.245, 0.0003, 0.0006, 0.0008, 0.012]];
  p.push(barZ(blade, 'silver', { n: 1.15, seg: 12, sub: 2 }));
  p.push(barZ([[0.06, 0.0024, 0.0014, 0.0014, 0.0095], [0.175, 0.002, 0.0012, 0.0012, 0.0095]], 'gunmetal', { n: 2 }));
  for (let i = 0; i < 5; i++) p.push(spike([[0, 0.015, 0.064 + i * 0.0085], [0, 0.021, 0.062 + i * 0.0085]], 0.0032, { rect: sw('steel'), flat: 0.45 }));
  p.push(barZ([[0.04, 0.007, 0.022, 0.024, 0.004], [0.052, 0.006, 0.019, 0.022, 0.004]], 'gunmetal', { n: 2.4 }));
  const g = [];
  for (let i = 0; i <= 14; i++) g.push([-0.058 + i * 0.007, i % 2 ? 0.0092 : 0.0108, i % 2 ? 0.0128 : 0.0148]);
  p.push(lathZ(g, 'grip', { seg: 12 }));
  p.push(lathZ([[-0.074, 0.007, 0.01], [-0.068, 0.0118, 0.0165], [-0.057, 0.011, 0.0152]], 'steel'));
  p.push(loop((u) => [0, -0.002 + Math.sin(u * 6.283) * 0.009, -0.081 + Math.cos(u * 6.283) * 0.008], 0.0018, { front: [1, 0, 0], rect: sw('steel') }));
  return { parts: p, muzzle: [0, 0, 0.2] };
}

export const WEAPON_BUILDERS = { knife, pistol, shotgun, magnum };

/** Weapon mesh with origin at the grip, barrel along +Z, top along +Y. */
export function buildWeapon(kind) {
  const d = WEAPON_BUILDERS[kind]();
  const group = new THREE.Group();
  const m = mesh(d.parts);
  group.add(m);
  group.userData.muzzle = new THREE.Vector3(...d.muzzle);
  group.userData.kind = kind;
  return group;
}

/** Attach to a character's right hand, matching the aim poses. */
export function holdWeapon(character, weapon) {
  const hand = character.rig.bone('handR');
  weapon.position.set(0, -0.065, 0);
  weapon.rotation.set(Math.PI / 2, 0, 0);
  hand.add(weapon);
  return weapon;
}

// ==================================================================== ITEMS
const cartridge = (x, y, z, r, len, tip = 'copper', caseC = 'brass') => [
  lathY([[y, r * 1.08], [y + len * 0.06, r * 1.08], [y + len * 0.09, r * 0.9], [y + len * 0.12, r], [y + len * 0.66, r]], caseC, { x, z, seg: 8 }),
  lathY([[y + len * 0.66, r * 0.93], [y + len * 0.84, r * 0.82], [y + len * 0.97, r * 0.5], [y + len, r * 0.14]], tip, { x, z, seg: 8 }),
];

function ammoBox(label, swatch, w, h, d, rounds) {
  const p = [slab([0, h / 2, 0], w, h, d, { rect: sw(swatch), chamfer: 0.003 }), decal(w * 0.94, h * 0.82, label, { y: h / 2, z: d / 2 + 0.0008 }), decal(w * 0.94, d * 0.8, label, { y: h + 0.0008, rx: -Math.PI / 2 })];
  p.push(...rounds);
  return p;
}

const bottle = (label, liquid, x = 0, s = 1) => [
  lathY([[0, 0.027 * s], [0.006 * s, 0.032 * s], [0.092 * s, 0.032 * s], [0.108 * s, 0.026 * s], [0.118 * s, 0.014 * s], [0.134 * s, 0.013 * s]], liquid, { x }),
  wrapY(0.026 * s, 0.078 * s, 0.0328 * s, label, { x }),
  lathY([[0.132 * s, 0.0165 * s], [0.152 * s, 0.0165 * s], [0.156 * s, 0.012 * s]], 'white', { x, seg: 12 }),
  loop((u) => [x + Math.sin(u * 6.283) * 0.0145 * s, 0.127 * s, Math.cos(u * 6.283) * 0.0145 * s], 0.0022 * s, { rect: sw('steel') }),
];

const vial = (label, liquid, x = 0) => [
  lathY([[0, 0.012], [0.004, 0.016], [0.07, 0.016], [0.08, 0.01], [0.087, 0.01]], liquid, { x }),
  wrapY(0.016, 0.054, 0.0166, label, { x }),
  lathY([[0.086, 0.0125], [0.101, 0.0125], [0.104, 0.008]], 'silver', { x, seg: 10 }),
  lathY([[0.103, 0.0075], [0.108, 0.0075]], 'red', { x, seg: 8 }),
];

function key(swatch, o = {}) {
  const p = [], s = o.s ?? 1;
  p.push(lathZ([[-0.028 * s, 0.0055 * s], [0.075 * s, 0.0052 * s], [0.082 * s, 0.003 * s]], swatch, { seg: 10 }));
  const bow = (cx, cz, r, t) => loop((u) => [cx + Math.sin(u * 6.283) * r, 0, cz + Math.cos(u * 6.283) * r], t, { rect: sw(swatch), steps: 20, front: [0, 1, 0] });
  if (o.bow === 'trefoil') { p.push(bow(0, -0.058 * s, 0.016 * s, 0.0044 * s), bow(0.019 * s, -0.04 * s, 0.012 * s, 0.0038 * s), bow(-0.019 * s, -0.04 * s, 0.012 * s, 0.0038 * s)); p.push(ellipsoid([0, 0, -0.058 * s], 0.0055, 0.004, 0.0055, { rect: sw('red'), seg: 8, rings: 4 })); }
  else if (o.bow === 'square') p.push(loop((u) => { const a = u * 6.283, c = Math.cos(a), n = Math.sin(a); return [Math.sign(n) * Math.pow(Math.abs(n), 0.45) * 0.023 * s, 0, -0.051 * s + Math.sign(c) * Math.pow(Math.abs(c), 0.45) * 0.022 * s]; }, 0.0055 * s, { rect: sw(swatch), steps: 28, front: [0, 1, 0] }));
  else p.push(bow(0, -0.048 * s, 0.019 * s, 0.0045 * s));
  for (const [z, r] of [[-0.026, 0.0085], [-0.014, 0.0072]]) p.push(lathZ([[(z - 0.003) * s, r * s], [(z + 0.003) * s, r * s]], swatch, { seg: 10 }));
  const teeth = o.teeth ?? [[0.05, 0.022], [0.06, 0.013], [0.07, 0.025]];
  for (const [z, len] of teeth) p.push(slab([(len / 2 + 0.003) * s, 0, z * s], len * s, 0.0062 * s, 0.0074 * s, { rect: sw(swatch) }));
  return p;
}

function sealHalf(kind, side) {
  const p = [], r = 0.062, t = 0.014, n = 18;
  // half disc: lofted across x with chord height
  const st = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, x = side * (0.001 + k * (r - 0.002));
    const h = Math.sqrt(Math.max(0.00002, r * r - x * x));
    st.push({ c: [x, 0, 0], rx: t / 2, rz: h, rb: h });
  }
  p.push(loft(st, { seg: 16, n: 5, rect: sw('gold'), caps: 'flat', front: [0, 1, 0] }));
  // printed face, cropped to this half and following the rim
  const f = new Part(L(kind));
  for (let i = 0; i <= n; i++) {
    const x = st[i].c[0], h = st[i].rz * 0.94;
    f.add([x, -h, t / 2 + 0.0012], 0.5 + x / (2 * r), 0.5 - h / (2 * r), null);
    f.add([x, h, t / 2 + 0.0012], 0.5 + x / (2 * r), 0.5 + h / (2 * r), null);
  }
  for (let i = 0; i < n; i++) { const a = i * 2; if (side > 0) f.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else f.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  p.push(f);
  p.push(loft(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * Math.PI; return { c: [side * Math.sin(a) * r, Math.cos(a) * r, 0], rx: 0.0052, rz: 0.0085 }; }), { seg: 8, rect: sw('brass'), caps: 'flat' }));
  const teeth = side > 0 ? [0.034, -0.012] : [0.012, -0.034];
  for (const y of teeth) p.push(slab([-side * 0.006, y, 0], 0.014, 0.012, 0.0095, { rect: sw('brass') }));
  return p;
}

function syringeParts(liquid) {
  return [
    lathZ([[-0.046, 0.0105], [0.044, 0.0105], [0.05, 0.006], [0.056, 0.004]], liquid ?? 'glassBlue'),
    lathZ([[0.055, 0.0017], [0.106, 0.0009], [0.109, 0.0002]], 'silver', { seg: 6 }),
    lathZ([[-0.052, 0.0128], [-0.046, 0.0128]], 'white'),
    slab([0, 0, -0.049], 0.05, 0.007, 0.006, { rect: sw('white') }),
    lathZ([[-0.092, 0.004], [-0.05, 0.004]], 'steel', { seg: 8 }),
    lathZ([[-0.1, 0.0125], [-0.092, 0.0125]], 'white'),
    ...[0, 1, 2, 3, 4, 5].map((i) => slab([0, 0.0108, -0.03 + i * 0.012], i % 2 ? 0.006 : 0.01, 0.0008, 0.0012, { rect: sw('black') })),
  ];
}

const ITEMS = {
  ammo9: () => ammoBox('ammo9', 'olive', 0.092, 0.046, 0.052, [0, 1, 2].flatMap((i) => cartridge(0.058 + (i % 2) * 0.006, 0, 0.024 - i * 0.014, 0.0048, 0.028))),
  shells: () => ammoBox('shells', 'darkred', 0.1, 0.066, 0.056, [0, 1, 2].flatMap((i) => [lathY([[0.012, 0.0105], [0.058, 0.0105], [0.062, 0.0085]], 'shellRed', { x: 0.066 + (i % 2) * 0.008, z: 0.034 - i * 0.026, seg: 10 }), lathY([[0, 0.0116], [0.014, 0.0116]], 'brass', { x: 0.066 + (i % 2) * 0.008, z: 0.034 - i * 0.026, seg: 10 })])),
  ammo44: () => ammoBox('ammo44', 'blue', 0.09, 0.052, 0.055, [0, 1, 2].flatMap((i) => cartridge(0.06 + (i % 2) * 0.008, 0, 0.03 - i * 0.019, 0.0064, 0.039, 'lead'))),
  casings: () => { const p = [], R = rng(5); for (let i = 0; i < 11; i++) { const c = lathY([[0, 0.0058], [0.003, 0.0058], [0.005, 0.0046], [0.007, 0.0054], [0.03, 0.0054]], 'brass', { seg: 8 }); c.rotate(Math.PI / 2, R() * 6.28, 0); c.translate(R.range(-0.035, 0.035), 0.006 + (i > 7 ? 0.01 : 0), R.range(-0.03, 0.03)); p.push(c); } return p; },
  powderA: () => powderCan('powderA', 'rust', 'brass'),
  powderB: () => powderCan('powderB', 'gunmetal', 'steel'),
  powderC: () => powderCan('powderC', 'darkred', 'gold'),
  saline: () => bottle('saline', 'glassBlue'),
  saline2: () => [...bottle('saline', 'glassBlue', -0.036), ...bottle('saline', 'glassBlue', 0.036), loop((u) => [Math.sin(u * 6.283) * 0.071, 0.062, Math.cos(u * 6.283) * 0.036], 0.0045, { rect: sw('canvas'), flat: 0.4 })],
  coagulant: () => vial('coag', 'violet'),
  medkit: () => [slab([0, 0.035, 0], 0.15, 0.07, 0.1, { rect: sw('teal'), chamfer: 0.012 }), decal(0.058, 0.058, 'cross', { y: 0.0708, rx: -Math.PI / 2 }), decal(0.046, 0.046, 'cross', { y: 0.036, z: 0.0508 }), tube([[-0.035, 0.068, -0.02], [-0.03, 0.09, -0.02], [0.03, 0.09, -0.02], [0.035, 0.068, -0.02]], 0.0055, { rect: sw('polymer'), sub: 3 }), slab([-0.052, 0.036, 0.051], 0.014, 0.024, 0.005, { rect: sw('steel') }), slab([0.052, 0.036, 0.051], 0.014, 0.024, 0.005, { rect: sw('steel') }), loop((u) => { const a = u * 6.283; return [Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.3) * 0.0755, 0.047, Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.3) * 0.0505]; }, 0.0022, { rect: sw('silver'), steps: 40 })],
  spray: () => [lathY([[0, 0.027], [0.008, 0.031], [0.118, 0.031], [0.132, 0.022], [0.138, 0.012], [0.146, 0.012]], 'white'), wrapY(0.022, 0.108, 0.0318, 'spray'), lathY([[0.145, 0.016], [0.158, 0.016], [0.162, 0.01]], 'red', { seg: 12 }), tube([[0, 0.158, 0.004], [0, 0.16, 0.036]], [0.0055, 0.0034], { rect: sw('red') }), tube([[0, 0.146, -0.012], [0, 0.163, -0.026], [0, 0.152, -0.04]], 0.0034, { rect: sw('polymer'), sub: 3 })],
  tape: () => { const p = [slab([0, 0.008, 0], 0.102, 0.016, 0.064, { rect: sw('polymer') }), decal(0.088, 0.03, 'tape', { y: 0.0168, z: -0.012, rx: -Math.PI / 2 }), slab([0, 0.0172, 0.012], 0.054, 0.0012, 0.017, { rect: sw('amber') })]; for (const x of [-0.019, 0.019]) { p.push(lathY([[0.0165, 0.0072], [0.0186, 0.0072]], 'white', { x, z: 0.012, seg: 10 })); p.push(lathY([[0.018, 0.0028], [0.0194, 0.0028]], 'black', { x, z: 0.012, seg: 6 })); } for (const x of [-0.045, 0.045]) for (const z of [-0.027, 0.027]) p.push(lathY([[0.0158, 0.0025], [0.0172, 0.0025]], 'steel', { x, z, seg: 6 })); return p; },
  keyWatch: () => key('brass', { bow: 'trefoil', s: 1.05 }),
  keyBoiler: () => key('iron', { bow: 'square', s: 1.2, teeth: [[0.046, 0.03], [0.058, 0.03], [0.072, 0.016]] }),
  keyLocker: () => [...key('silver', { s: 0.68, teeth: [[0.052, 0.012], [0.066, 0.017]] }), tube([[-0.002, 0, -0.045], [-0.03, 0, -0.06], [-0.045, 0, -0.05]], 0.0012, { rect: sw('steel'), sub: 3 }), slab([-0.056, 0, -0.045], 0.026, 0.004, 0.018, { rect: sw('red'), chamfer: 0.0015 })],
  keycard: () => [slab([0, 0, 0], 0.092, 0.058, 0.0035, { rect: sw('blue'), chamfer: 0.0014 }), decal(0.088, 0.054, 'keycard', { z: 0.0022 }), decal(0.088, 0.014, 'doc', { z: -0.0022, ry: Math.PI }), loop((u) => [Math.sin(u * 6.283) * 0.006, 0.036 + Math.cos(u * 6.283) * 0.007, 0], 0.0014, { rect: sw('steel'), front: [0, 0, 1] })],
  sealSun: () => sealHalf('sun', -1),
  sealMoon: () => sealHalf('moon', 1),
  sealFull: () => [...sealHalf('sun', -1), ...sealHalf('moon', 1), ellipsoid([0, 0, 0.012], 0.009, 0.009, 0.006, { rect: sw('liquidRed'), seg: 10, rings: 5 })],
  fuse: () => [lathZ([[-0.036, 0.0165], [0.036, 0.0165]], 'amber'), ...[-1, 1].flatMap((s) => [lathZ([[s * 0.036 - 0.012, 0.0192], [s * 0.036 + 0.012, 0.0192]], 'brass'), lathZ([[s * 0.056 - 0.009, 0.006], [s * 0.056 + 0.009, 0.006]], 'brass', { seg: 8 })]), lathZ([[-0.024, 0.0025], [0.024, 0.0025]], 'copper', { y: 0.0162, seg: 6 })],
  syringe: () => syringeParts('glassBlue'),
  antigen: () => vial('antigen', 'liquidGreen'),
  serum: () => [...syringeParts('amber'), loft([{ c: [0, 0, -0.024], rx: 0.0108 }, { c: [0, 0, 0.022], rx: 0.0108 }], { seg: 16, caps: 'none', rect: LABEL.serum, front: [0, 1, 0] })],
  satchel: () => [slab([0, 0.05, 0], 0.15, 0.1, 0.062, { rect: sw('canvas'), chamfer: 0.016 }), slab([0, 0.083, 0.006], 0.156, 0.048, 0.064, { rect: sw('olive'), chamfer: 0.014 }), slab([-0.04, 0.06, 0.04], 0.016, 0.05, 0.006, { rect: sw('leather') }), slab([0.04, 0.06, 0.04], 0.016, 0.05, 0.006, { rect: sw('leather') }), slab([-0.04, 0.048, 0.045], 0.022, 0.014, 0.005, { rect: sw('brass') }), slab([0.04, 0.048, 0.045], 0.022, 0.014, 0.005, { rect: sw('brass') }), tube([[-0.074, 0.08, 0], [-0.06, 0.15, 0], [0, 0.172, 0], [0.06, 0.15, 0], [0.074, 0.08, 0]], 0.0075, { rect: sw('leather'), flat: 0.4, sub: 3 })],
  map: () => [slab([0, 0, 0], 0.15, 0.104, 0.006, { rect: sw('paper'), chamfer: 0.002 }), decal(0.146, 0.1, 'map', { z: 0.0036 })],
  document: () => [slab([0, 0, 0], 0.092, 0.122, 0.004, { rect: sw('paper'), chamfer: 0.0012 }), decal(0.088, 0.118, 'doc', { z: 0.0026 }), loop((u) => [-0.02 + Math.sin(u * 6.283) * 0.005, 0.056 + Math.cos(u * 6.283) * 0.012, 0.004], 0.0011, { rect: sw('steel'), front: [0, 0, 1] })],
  files: () => ITEMS.document(),
};

function powderCan(label, body, cap) {
  return [lathY([[0, 0.032], [0.005, 0.036], [0.082, 0.036], [0.087, 0.032]], body), wrapY(0.018, 0.068, 0.0368, label), lathY([[0.086, 0.014], [0.1, 0.014], [0.104, 0.01]], cap, { seg: 10 }), loop((u) => [Math.sin(u * 6.283) * 0.036, 0.006, Math.cos(u * 6.283) * 0.036], 0.0025, { rect: sw(cap) }), loop((u) => [Math.sin(u * 6.283) * 0.036, 0.081, Math.cos(u * 6.283) * 0.036], 0.0025, { rect: sw(cap) })];
}

const geoCache = new Map();

/** A centred model of an item (for pickups, the 3D examine view and icons). */
export function buildItem(id) {
  if (WEAPON_BUILDERS[id]) {
    const g = new THREE.Group(), w = buildWeapon(id);
    const box = new THREE.Box3().setFromObject(w), c = box.getCenter(new THREE.Vector3());
    w.position.sub(c); g.add(w);
    g.userData.size = box.getSize(new THREE.Vector3());
    g.userData.view = [0.12, -Math.PI / 2 + 0.25, 0];
    return g;
  }
  const make = ITEMS[id];
  if (!make) throw new Error(`No item model "${id}"`);
  if (!geoCache.has(id)) {
    const geo = assemble(make());
    geo.computeBoundingBox();
    const c = geo.boundingBox.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -c.y, -c.z);
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    geo.userData.shared = true;
    geoCache.set(id, geo);
  }
  const g = new THREE.Group();
  const m = new THREE.Mesh(geoCache.get(id), itemMaterial());
  m.castShadow = true;
  g.add(m);
  g.userData.size = geoCache.get(id).boundingBox.getSize(new THREE.Vector3());
  g.userData.view = /key[WBL]/.test(id) ? [1.25, 0, -0.55] : /seal|keycard|map|document|files/.test(id) ? [0.1, -0.35, 0] : /fuse|syringe|serum/.test(id) ? [0.35, -1.1, 0] : [0.42, -0.55, 0];
  return g;
}

export const ITEM_MODEL_IDS = [...Object.keys(WEAPON_BUILDERS), ...Object.keys(ITEMS)];
