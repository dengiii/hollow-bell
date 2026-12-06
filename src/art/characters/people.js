// The cast: costume, face and accessory sculpting for every human (and formerly
// human) character. All designs are original to this project.
import { instanceModel } from '../rig.js';
import { buildHumanoid, paintFace, stitch, pocket, SW, swatch, ATLAS } from './humanoid.js';
import { loft, tube, slab, loop, ellipsoid, Part } from '../loft.js';
import { css, shade, blood, stain } from '../textures.js';
import { rng, lerp, clamp } from '../../core/util.js';

// ----------------------------------------------------------- shared garments
function collar(color, o = {}) {
  const w = { chest: 0.6, neck: 0.4 };
  const h = o.high ?? 0;
  const out = [];
  const band = loop((t) => { const a = t * 6.283; return [Math.sin(a) * 0.064, 1.478 + h + Math.cos(a) * -0.006, -0.012 + Math.cos(a) * 0.058]; }, 0.013, { rect: swatch(color), w, steps: 22, flat: 0.55, seg: 6, front: [0, 1, 0] });
  out.push(band);
  for (const s of [1, -1]) out.push(loft([{ c: [s * 0.012, 1.49 + h, 0.05], rx: 0.02, rz: 0.006 }, { c: [s * 0.045, 1.462 + h * 0.5, 0.077], rx: 0.025, rz: 0.0055 }, { c: [s * 0.07, 1.425, 0.099], rx: 0.004, rz: 0.003 }], { seg: 8, sub: 3, rect: swatch(color), w: { chest: 1 }, caps: 'flat', n: 3 }));
  return out;
}

function belt(P, color = SW.brown, buckle = SW.brass) {
  const rx = 0.139 * P.waist + 0.004, rzf = 0.092 + P.belly * 0.65 + 0.004, rzb = 0.092;
  const out = [loop((t) => { const a = t * 6.283, c = Math.cos(a), s = Math.sin(a); return [Math.sign(s) * Math.pow(Math.abs(s), 0.86) * rx, 1.017, -0.007 + Math.sign(c) * Math.pow(Math.abs(c), 0.86) * (c > 0 ? rzf : rzb)]; }, 0.021, { rect: swatch(color), w: { hips: 0.75, spine: 0.25 }, steps: 36, seg: 8, flat: 0.34, front: [0, 1, 0] })];
  out.push(slab([0, 1.017, rzf - 0.002], 0.052, 0.036, 0.016, { rect: swatch(buckle), w: { hips: 0.75, spine: 0.25 } }));
  return out;
}

function pouch(x, y, z, ry, o = {}) {
  const w = o.w ?? 0.056, h = o.h ?? 0.074, d = o.d ?? 0.034, col = o.color ?? SW.leather, bone = o.bone || { hips: 1 };
  const body = slab([0, 0, 0], w, h, d, { rect: swatch(col), w: bone, chamfer: 0.011 });
  body.sculpt([{ at: [0, -0.01, d / 2], r: [w * 0.55, h * 0.5, d * 0.6], d: [0, 0, 0.006] }]);
  const flap = slab([0, h * 0.36, 0.003], w * 1.07, h * 0.36, d * 1.12, { rect: swatch(o.flap ?? col), w: bone, chamfer: 0.008 });
  const stud = ellipsoid([0, h * 0.23, d * 0.6], 0.0058, 0.0058, 0.0035, { rect: swatch(SW.steel), w: bone, rings: 4, seg: 8 });
  return [body, flap, stud].map((p) => p.rotate(0, ry, 0).translate(x, y, z));
}

function badge(x, y, z, bone, s = 1) {
  const p = loft([[-0.03, 0.002], [-0.019, 0.017], [0.0, 0.024], [0.018, 0.025], [0.027, 0.016], [0.031, 0.021]].map(([dy, r]) => ({ c: [x, y + dy * s, z], rx: r * s, rz: 0.0052 * s })), { seg: 14, sub: 2, rect: swatch(SW.brass), w: bone, caps: 'flat', n: 2.6 });
  const boss = ellipsoid([x, y + 0.002, z + 0.0052 * s], 0.01 * s, 0.01 * s, 0.004, { rect: swatch(SW.steel), w: bone, rings: 4, seg: 10 });
  return [p, boss];
}

function shoulderRadio(x, y, z) {
  const w = { chest: 0.75, clavL: 0.25 };
  const body = slab([x, y, z], 0.044, 0.086, 0.03, { rect: swatch(SW.leather), w, chamfer: 0.009 });
  const grill = slab([x, y - 0.012, z + 0.016], 0.03, 0.034, 0.005, { rect: swatch(SW.dgray), w, chamfer: 0.002 });
  const knob = tube([[x - 0.012, y + 0.04, z], [x - 0.012, y + 0.06, z]], 0.0065, { rect: swatch(SW.steel), w, seg: 8, caps: 'flat' });
  const ant = tube([[x + 0.013, y + 0.04, z], [x + 0.016, y + 0.085, z - 0.004], [x + 0.021, y + 0.13, z - 0.014]], [0.0052, 0.0042, 0.0034], { rect: swatch(SW.leather), w, seg: 6 });
  const cord = tube([[x, y - 0.042, z], [x + 0.03, y - 0.11, z - 0.012], [x + 0.012, y - 0.19, z - 0.02], [x + 0.04, y - 0.3, z - 0.05]], 0.0034, { rect: swatch(SW.leather), w, seg: 5, sub: 4 });
  return [body, grill, knob, ant, cord];
}

function tie(color) {
  const rows = [[1.462, 0.012, 0.075, { chest: 0.8, neck: 0.2 }], [1.442, 0.018, 0.09, { chest: 1 }], [1.42, 0.011, 0.1, { chest: 1 }], [1.34, 0.019, 0.122, { chest: 1 }], [1.25, 0.024, 0.113, { chest: 1 }], [1.17, 0.027, 0.103, { chest: 0.5, spine: 0.5 }], [1.12, 0.004, 0.099, { spine: 1 }]];
  return [loft(rows.reverse().map(([y, rx, z, w]) => ({ c: [0.004, y, z], rx, rz: 0.0055, w })), { seg: 10, sub: 3, rect: swatch(color), caps: 'flat', n: 3.4 })];
}

function wristwatch() {
  const x = -(0.176 * 0.9 + 0.05), y = 0.915;
  return [loop((t) => [x + Math.cos(t * 6.283) * 0.029, y, -0.008 + Math.sin(t * 6.283) * 0.027], 0.0065, { rect: swatch(SW.leather), w: { foreR: 1 }, flat: 0.55, steps: 20, seg: 6 }), ellipsoid([x - 0.029, y, -0.008], 0.007, 0.015, 0.015, { rect: swatch(SW.steel), w: { foreR: 1 }, rings: 5, seg: 12 })];
}

// ------------------------------------------------------------------ MARA VOSS
export function buildMara() {
  const jacket = 0x17454e, tape = 0xc9d63c;
  return buildHumanoid({
    build: { female: true, waist: 0.99, chest: 0.99 },
    skin: 0xb07a5c, accent: tape, custom: jacket,
    face: { jaw: 0.35, chin: 0.75, brow: 0.5, lip: 1.3, hollow: 0.45, nose: 0.86 },
    facePaint: { female: true, iris: 0x56643a, lip: 0x8c4440, brow: 0x140c0a },
    hair: { style: 'bob', color: 0x1d1316 },
    gloves: 0x17161a,
    top: {
      color: jacket, puff: 1.065,
      paint(c, w, h, Y) {
        const R = rng(9);
        // charcoal yoke and side panels
        c.fillStyle = 'rgba(14,16,20,.88)'; c.fillRect(0, 0, w, Y(1.385));
        c.fillRect(w * 0.205, Y(1.37), w * 0.09, h); c.fillRect(w * 0.705, Y(1.37), w * 0.09, h);
        const band = (y, th) => { c.fillStyle = css(tape); c.fillRect(0, Y(y) - th / 2, w, th); c.fillStyle = '#c9ced2'; c.fillRect(0, Y(y) - th * 0.14, w, th * 0.28); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, Y(y) + th / 2, w, 1.5); };
        band(1.225, h * 0.052); band(1.035, h * 0.034);
        // zip
        c.fillStyle = '#0c0e10'; c.fillRect(w * 0.5 - 3, 0, 6, h); c.fillStyle = '#b7bcc0'; for (let y = 0; y < h; y += 4) c.fillRect(w * 0.5 - 1.5, y, 3, 2);
        c.fillStyle = '#d0d4d8'; c.fillRect(w * 0.5 - 3, Y(1.43), 6, 13);
        pocket(c, w * 0.355, Y(1.355), w * 0.105, h * 0.13); pocket(c, w * 0.33, Y(1.14), w * 0.13, h * 0.14, false); pocket(c, w * 0.54, Y(1.14), w * 0.13, h * 0.14, false);
        // service patch: a pulse trace on a red field
        c.fillStyle = '#e8e4da'; c.fillRect(w * 0.548, Y(1.362), w * 0.1, h * 0.074); c.fillStyle = '#9c2420'; c.fillRect(w * 0.553, Y(1.362) + 3, w * 0.09, h * 0.074 - 6);
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); const py = Y(1.362) + h * 0.037; c.moveTo(w * 0.558, py); c.lineTo(w * 0.578, py); c.lineTo(w * 0.588, py - 7); c.lineTo(w * 0.6, py + 7); c.lineTo(w * 0.61, py); c.lineTo(w * 0.638, py); c.stroke();
        // back lettering (u wraps at the back seam)
        c.fillStyle = css(tape); c.font = `bold ${h * 0.062}px Arial, sans-serif`; c.textAlign = 'left'; c.fillText('MEDIC', 3, Y(1.31)); c.textAlign = 'right'; c.fillText('PARA', w - 3, Y(1.31));
        stitch(c, w * 0.13, Y(1.39), w * 0.17, h); stitch(c, w * 0.87, Y(1.39), w * 0.83, h);
        for (let i = 0; i < 7; i++) stain(c, R() * w, Y(R.range(0.95, 1.2)), 7 + R() * 17, 0x120d08, 0.34, R);
        c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, h - 7, w, 7);
      },
    },
    sleeves: {
      color: jacket, baggy: 1.17, cuff: 0.037,
      paint(c, w, h) {
        c.fillStyle = 'rgba(14,16,20,.88)'; c.fillRect(0, 0, w, h * 0.22);
        for (const v of [0.18, 0.25]) { c.fillStyle = css(tape); c.fillRect(0, h * (1 - v), w, h * 0.028); c.fillStyle = '#c9ced2'; c.fillRect(0, h * (1 - v) + h * 0.01, w, h * 0.008); }
        c.fillStyle = '#e8e4da'; c.beginPath(); c.arc(w * 0.75, h * 0.27, w * 0.12, 0, 6.3); c.fill(); c.fillStyle = '#1a3a6a'; c.beginPath(); c.arc(w * 0.75, h * 0.27, w * 0.092, 0, 6.3); c.fill(); c.fillStyle = '#e8e4da'; c.font = `bold ${w * 0.085}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EMS', w * 0.75, h * 0.27);
        c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, h * 0.91, w, h * 0.09);
      },
    },
    pants: {
      color: 0x30323a, baggy: 1.06, blouse: 1.13,
      paint(c, w, h, Y) {
        for (const u of [0.23, 0.77]) pocket(c, w * (u - 0.11), Y(0.73), w * 0.22, h * 0.17);
        stitch(c, w * 0.5, 0, w * 0.5, h); stitch(c, w * 0.01, 0, w * 0.01, h);
        c.fillStyle = 'rgba(0,0,0,.24)'; c.beginPath(); c.ellipse(w * 0.5, Y(0.5), w * 0.14, h * 0.045, 0, 0, 6.3); c.fill();
        c.fillStyle = css(tape, 0.85); c.fillRect(0, Y(0.27), w, h * 0.018);
        const R = rng(14); for (let i = 0; i < 9; i++) stain(c, R() * w, Y(R.range(0.09, 0.4)), 6 + R() * 16, 0x241a10, 0.5, R);
      },
    },
    shoes: { color: 0x17151a },
    extras: ({ P }) => {
      const out = [...collar(SW.charcoal, { high: 0.006 }), ...belt(P, SW.leather, SW.steel)];
      out.push(...pouch(-0.085, 0.99, 0.095, -0.45), ...pouch(-0.038, 0.995, -0.108, Math.PI + 0.15, { w: 0.066 }), ...pouch(0.045, 0.995, -0.108, Math.PI - 0.2));
      // thigh rig with trauma shears
      const wT = { thighR: 1 };
      out.push(...pouch(-(0.092 * P.hip + 0.087), 0.74, 0.012, -Math.PI / 2, { w: 0.082, h: 0.13, d: 0.04, bone: wT }));
      for (const y of [0.775, 0.69]) out.push(loop((t) => [-0.094 + Math.cos(t * 6.283) * (0.079 + (y - 0.7) * 0.09), y, 0.001 + Math.sin(t * 6.283) * (0.081 + (y - 0.7) * 0.09)], 0.011, { rect: swatch(SW.leather), w: wT, steps: 24, flat: 0.3, front: [0, 1, 0] }));
      out.push(tube([[-0.092, 0.99, 0.02], [-0.168, 0.9, 0.012], [-0.186, 0.8, 0.012]], 0.008, { rect: swatch(SW.leather), w: { thighR: 0.6, hips: 0.4 }, flat: 0.4 }));
      // cross-body strap and trauma satchel (separate bone so it swings)
      const strapW = (y) => (y > 1.38 ? { chest: 0.7, clavR: 0.3 } : y > 1.18 ? { chest: 1 } : y > 1.08 ? { spine: 1 } : { hips: 0.6, satchel: 0.4 });
      const front = [[-0.126, 1.468, -0.012], [-0.105, 1.436, 0.074], [-0.055, 1.37, 0.126], [0.008, 1.29, 0.127], [0.068, 1.19, 0.117], [0.125, 1.1, 0.088], [0.172, 1.035, 0.04]];
      const back = [[-0.126, 1.468, -0.012], [-0.1, 1.435, -0.103], [-0.045, 1.35, -0.13], [0.025, 1.25, -0.121], [0.09, 1.15, -0.11], [0.148, 1.06, -0.088], [0.178, 1.03, -0.048]];
      for (const path of [front, back]) { const s = loft(path.map((c) => ({ c, rx: 0.019, rz: 0.0052, w: strapW(c[1]) })), { seg: 8, sub: 3, rect: swatch(SW.charcoal), caps: 'flat', n: 4 }); out.push(s); }
      const bag = slab([0.196, 0.945, -0.018], 0.072, 0.17, 0.188, { rect: swatch(SW.red), w: { satchel: 1 }, chamfer: 0.026, seg: 20, n: 5 });
      bag.sculpt([{ at: [0.235, 0.92, -0.018], r: [0.05, 0.1, 0.11], d: [0.012, 0, 0] }]);
      const lid = slab([0.2, 1.012, -0.018], 0.084, 0.05, 0.198, { rect: swatch(SW.red), w: { satchel: 1 }, chamfer: 0.016, seg: 20 });
      out.push(bag, lid, slab([0.246, 0.944, -0.018], 0.008, 0.062, 0.02, { rect: swatch(SW.white), w: { satchel: 1 }, chamfer: 0.002 }), slab([0.246, 0.944, -0.018], 0.008, 0.02, 0.062, { rect: swatch(SW.white), w: { satchel: 1 }, chamfer: 0.002 }));
      for (const z of [-0.07, 0.034]) out.push(tube([[0.236, 1.035, z], [0.247, 0.975, z]], 0.0065, { rect: swatch(SW.leather), w: { satchel: 1 }, flat: 0.5 }));
      out.push(...shoulderRadio(0.092, 1.372, 0.12), ...wristwatch());
      // small earrings
      out.push(ellipsoid([0.0775, 1.553 + 0.07, -0.003], 0.0036, 0.0036, 0.0036, { rect: swatch(SW.brass), w: { head: 1 }, rings: 4, seg: 8 }), ellipsoid([-0.0775, 1.553 + 0.07, -0.003], 0.0036, 0.0036, 0.0036, { rect: swatch(SW.brass), w: { head: 1 }, rings: 4, seg: 8 }));
      return out;
    },
  });
}

// ------------------------------------------------------------- SGT. ABEL DUNNE
function uniformPaint(opts = {}) {
  return (c, w, h, Y) => {
    const R = rng(opts.seed ?? 77);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(w * 0.49, 0, w * 0.02, h);
    c.fillStyle = '#c7b068'; for (let y = 1.42; y > 1.03; y -= 0.075) { c.beginPath(); c.arc(w * 0.5, Y(y), 3.2, 0, 6.3); c.fill(); }
    pocket(c, w * 0.35, Y(1.355), w * 0.11, h * 0.14); pocket(c, w * 0.54, Y(1.355), w * 0.11, h * 0.14);
    if (opts.name) { c.fillStyle = '#c9ccd0'; c.fillRect(w * 0.352, Y(1.385), w * 0.105, h * 0.032); c.fillStyle = '#111'; c.font = `bold ${h * 0.026}px Arial`; c.textAlign = 'center'; c.fillText(opts.name, w * 0.405, Y(1.385) + h * 0.026); }
    stitch(c, w * 0.25, 0, w * 0.25, h); stitch(c, w * 0.75, 0, w * 0.75, h); stitch(c, 0, Y(1.39), w, Y(1.39));
    for (let i = 0; i < (opts.blood ?? 0); i++) blood(c, w * R.range(0.34, 0.66), Y(R.range(1.0, 1.4)), 5 + R() * 17, R, 0.88);
    if (opts.wound) { blood(c, w * 0.585, Y(1.1), 30, R, 0.95); blood(c, w * 0.6, Y(1.06), 22, R, 0.95); c.fillStyle = '#160202'; for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(w * (0.57 + i * 0.022), Y(1.11) + i * 5, 3, 9, 0.5, 0, 6.3); c.fill(); } }
  };
}
const chevrons = (c, w, h) => { c.strokeStyle = '#cdb45e'; c.lineWidth = 4; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(w * 0.62, h * (0.28 + i * 0.045)); c.lineTo(w * 0.75, h * (0.33 + i * 0.045)); c.lineTo(w * 0.88, h * (0.28 + i * 0.045)); c.stroke(); } };

export function buildDunne(zombified = false) {
  return buildHumanoid({
    build: { shoulder: 1.09, chest: 1.12, waist: 1.17, hip: 1.05, arm: 1.15, leg: 1.1, belly: 0.03 },
    skin: zombified ? 0x8b8f7a : 0xb5836a,
    face: { jaw: 1.55, chin: 1.2, brow: 1.4, hollow: 0.2, nose: 1.18, lip: 0.55, width: 1.05 },
    facePaint: { age: 0.95, stubble: 0x8c8884, iris: 0x5a6a78, brow: 0x8c8a86, zombie: zombified, wounds: 3 },
    zombie: zombified, openMouth: zombified,
    hair: { style: 'buzz', color: 0x9c9a94 }, mustache: true,
    top: { color: 0x253454, puff: 1.02, paint: uniformPaint({ name: 'DUNNE', blood: zombified ? 9 : 3, wound: true }) },
    sleeves: { color: 0x253454, baggy: 1.07, paint: (c, w, h) => { chevrons(c, w, h); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, h * 0.89, w, 4); } },
    pants: { color: 0x1c2234, paint: (c, w, h) => { c.fillStyle = '#7c6c3c'; c.fillRect(w * 0.235, 0, 4, h); c.fillRect(w * 0.755, 0, 4, h); const R = rng(3); blood(c, w * 0.6, h * 0.12, 18, R, 0.9); } },
    shoes: { color: 0x121014, type: 'shoe' },
    extras: ({ P }) => {
      const out = [...collar(SW.navy), ...tie(SW.leather), ...belt(P, SW.leather, SW.brass), ...badge(-0.083, 1.318, 0.136, { chest: 1 }, 1.15)];
      out.push(...pouch(-0.12, 0.99, 0.1, -0.6), ...pouch(0.12, 0.99, 0.1, 0.6), ...pouch(-0.166, 0.985, -0.03, -1.7, { h: 0.1 }), ...pouch(0.04, 0.99, -0.108, Math.PI));
      out.push(loop((t) => [0.158 + Math.cos(t * 6.283) * 0.004, 0.945 + Math.sin(t * 6.283) * 0.028, 0.05 + Math.cos(t * 6.283) * 0.028], 0.0048, { rect: swatch(SW.steel), w: { hips: 1 }, steps: 14, front: [1, 0, 0] }));
      for (const s of [1, -1]) out.push(slab([s * 0.14, 1.458, -0.012], 0.092, 0.012, 0.042, { rect: swatch(SW.navy), w: { chest: 0.6, [s > 0 ? 'clavL' : 'clavR']: 0.4 } }).rotate(0, 0, -s * 0.2, [s * 0.14, 1.458, -0.012]), ellipsoid([s * 0.11, 1.468, -0.012], 0.006, 0.004, 0.006, { rect: swatch(SW.brass), w: { chest: 1 }, rings: 4, seg: 8 }));
      out.push(...shoulderRadio(0.11, 1.372, 0.12));
      return out;
    },
  });
}

// ------------------------------------------------------------------ DR. ASHBY
function labCoat(P) {
  const rows = [
    [0.5, 0.215, 0.142, 0.158], [0.65, 0.196, 0.126, 0.148], [0.82, 0.18, 0.118, 0.142], [0.95, 0.17, 0.114, 0.128], [1.03, 0.15, 0.106, 0.108],
    [1.12, 0.147, 0.11, 0.106], [1.23, 0.172, 0.125, 0.117], [1.32, 0.186, 0.132, 0.123], [1.39, 0.192, 0.119, 0.12], [1.44, 0.181, 0.092, 0.102], [1.474, 0.114, 0.073, 0.08], [1.5, 0.073, 0.062, 0.066],
  ];
  const coat = loft(rows.map(([y, rx, rz, rb]) => ({ c: [0, y, -0.009], rx: rx * (y > 1.2 ? P.chest : 1), rz, rb, w: y > 1.43 ? { chest: 0.9, neck: 0.1 } : y > 1.19 ? { chest: 1 } : y > 1.1 ? { spine: 0.6, chest: 0.4 } : y > 1.0 ? { spine: 0.5, hips: 0.5 } : { hips: 1 }, v: clamp((y - 0.5) / 1.0) })), { seg: 32, sub: 3, n: 2.35, axis: [0, 1, 0], rect: swatch(SW.white), caps: 'none', gap: (v) => { const y = 0.5 + v; return y > 1.36 ? 0.018 + (y - 1.36) * 0.55 : y > 1.05 ? 0.012 : 0.012 + (1.05 - y) * 0.13; } });
  coat.weights((p, w) => {
    if (p[1] > 0.99) return w;
    const k = clamp((0.99 - p[1]) / 0.4) * 0.88, side = clamp(0.5 + p[0] / 0.16);
    return { hips: 1 - k, thighL: k * side, thighR: k * (1 - side) };
  });
  coat.inflate((p) => (p[1] < 0.95 ? Math.sin(Math.atan2(p[0], p[2]) * 13) * 0.0075 * clamp((0.95 - p[1]) * 3) : Math.sin(p[1] * 105 + p[0] * 44) * 0.0021));
  const out = [coat];
  for (const s of [1, -1]) {
    out.push(loft([{ c: [s * 0.016, 1.17, 0.103], rx: 0.003, rz: 0.003 }, { c: [s * 0.042, 1.29, 0.126], rx: 0.021, rz: 0.0052 }, { c: [s * 0.07, 1.385, 0.114], rx: 0.03, rz: 0.0052 }, { c: [s * 0.052, 1.46, 0.07], rx: 0.019, rz: 0.005 }, { c: [s * 0.048, 1.494, 0.02], rx: 0.015, rz: 0.005 }], { seg: 8, sub: 3, rect: swatch(SW.white), w: { chest: 1 }, caps: 'flat', n: 3 }));
    out.push(...pouch(s * 0.128, 0.9, 0.105, s * 0.45, { color: SW.white, w: 0.082, h: 0.095, d: 0.011, bone: { hips: 0.55, [s > 0 ? 'thighL' : 'thighR']: 0.45 } }));
  }
  out.push(tube([[0.1, 1.32, 0.134], [0.101, 1.38, 0.121]], 0.0052, { rect: swatch(SW.steel), w: { chest: 1 }, caps: 'flat' }), tube([[0.116, 1.325, 0.13], [0.117, 1.375, 0.119]], 0.0052, { rect: swatch(SW.red), w: { chest: 1 }, caps: 'flat' }), slab([-0.1, 1.31, 0.134], 0.058, 0.042, 0.006, { rect: swatch(SW.glass), w: { chest: 1 }, chamfer: 0.002 }));
  return out;
}

export function buildAshby() {
  return buildHumanoid({
    build: { shoulder: 0.99, chest: 0.93, waist: 0.88, hip: 0.95, arm: 0.88, leg: 0.9 },
    skin: 0xb8988a,
    face: { jaw: 0.65, chin: 1.35, brow: 1.2, hollow: 1.9, nose: 1.22, lip: 0.35, width: 0.95 },
    facePaint: { age: 0.8, iris: 0x7c8c9c, brow: 0x9c9890, eyeOpen: 0.85 },
    hair: { style: 'slick', color: 0xc4c0b6 }, glasses: true,
    top: { color: 0x24232b, paint: (c, w, h, Y) => { for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect((i / 40) * w, Y(1.5), 2, h * 0.06); } } },
    sleeves: { color: 0xd4d0c0, baggy: 1.19, cuff: 0.038, paint: (c, w, h) => { stitch(c, 0, h * 0.86, w, h * 0.86); const R = rng(41); stain(c, w * 0.4, h * 0.9, 20, 0x5a4a22, 0.4, R); } },
    pants: { color: 0x33323a, paint: (c, w, h) => stitch(c, w * 0.5, 0, w * 0.5, h) },
    shoes: { color: 0x1a1210, type: 'shoe' },
    gloves: 0x2a3a30,
    extras: ({ P }) => [...labCoat(P), loop((t) => [Math.sin(t * 6.283) * 0.054, 1.5, -0.012 + Math.cos(t * 6.283) * 0.052], 0.016, { rect: swatch(SW.charcoal), w: { neck: 0.7, chest: 0.3 }, steps: 22, flat: 0.3, front: [0, 1, 0] })],
  });
}

// --------------------------------------------------------------------- HOLLOWS
function wounds(P, seed, side, type = 'flank') {
  const out = [], R = rng(seed);
  const gore = (c, rx, ry, rz, w) => { const patch = ellipsoid(c, rx, ry, rz, { rect: swatch(SW.gore), w, rings: 8, seg: 14 }); patch.inflate((p) => Math.sin(p[1] * 310) * Math.cos(p[0] * 270) * 0.0048); return patch; };
  if (type === 'flank') {
    // flayed flank with exposed ribs
    out.push(gore([side * 0.126 * P.chest, 1.2, 0.058], 0.037, 0.082, 0.043, { spine: 0.5, chest: 0.5 }));
    for (let i = 0; i < 4; i++) {
      const y = 1.255 - i * 0.034;
      out.push(tube([[side * 0.163 * P.chest, y + 0.012, 0.022], [side * 0.147 * P.chest, y, 0.079], [side * 0.103, y - 0.012, 0.105], [side * 0.064, y - 0.016, 0.105]], [0.005, 0.0058, 0.005, 0.0028], { rect: swatch(SW.bone), w: y > 1.17 ? { chest: 1 } : { spine: 0.6, chest: 0.4 }, seg: 6, sub: 3 }));
    }
  } else if (type === 'shoulder') {
    // a torn bite out of the neck and shoulder
    out.push(gore([side * 0.087, 1.458, 0.022], 0.052, 0.027, 0.05, { chest: 0.8, neck: 0.2 }));
    out.push(gore([side * 0.05, 1.5, 0.026], 0.019, 0.032, 0.022, { neck: 0.8, chest: 0.2 }));
    out.push(tube([[side * 0.035, 1.455, 0.07], [side * 0.09, 1.472, 0.056], [side * 0.14, 1.47, 0.02]], [0.0052, 0.0068, 0.004], { rect: swatch(SW.bone), w: { chest: 1 }, seg: 6, sub: 3 }));
    for (let i = 0; i < 3; i++) out.push(tube([[side * (0.07 + i * 0.018), 1.45, 0.07], [side * (0.074 + i * 0.022), 1.39 - R() * 0.03, 0.128 - i * 0.008]], [0.0055, 0.0016], { rect: swatch(SW.gore), w: { chest: 1 }, seg: 5 }));
  } else if (type === 'belly') {
    // an open gash across the abdomen
    out.push(gore([side * 0.03, 1.09, 0.1 * P.waist], 0.062, 0.036, 0.024, { spine: 0.8, hips: 0.2 }));
    for (let i = 0; i < 3; i++) {
      const x = side * (0.004 + i * 0.026), d = 0.05 + R() * 0.075;
      out.push(tube([[x - 0.022, 1.085, 0.113 * P.waist], [x, 1.085 - d, 0.134 * P.waist], [x + 0.022, 1.09 - d * 0.55, 0.129 * P.waist], [x + 0.028, 1.082, 0.108 * P.waist]], 0.0085 - i * 0.001, { rect: swatch(SW.gore), w: { spine: 0.5, hips: 0.5 }, seg: 7, sub: 4 }));
    }
  }
  // torn cloth flaps
  for (let i = 0; i < 3; i++) {
    const a = R.range(-2.4, 2.4), x = Math.sin(a) * 0.14 * P.waist, z = Math.cos(a) * 0.1;
    out.push(loft([{ c: [x, 0.985, z], rx: 0.016 + R() * 0.012, rz: 0.0026 }, { c: [x * 1.06 + R.range(-0.012, 0.012), 0.94, z * 1.1], rx: 0.011, rz: 0.0024 }, { c: [x * 1.08 + R.range(-0.02, 0.02), 0.9 - R() * 0.04, z * 1.12], rx: 0.0016, rz: 0.0016 }], { seg: 6, sub: 2, rect: swatch(SW.custom), w: { hips: 1 }, caps: 'flat' }));
  }
  return out;
}

const gorePaint = (seed, base) => (c, w, h, Y) => {
  base?.(c, w, h, Y);
  const R = rng(seed);
  for (let i = 0; i < 8; i++) blood(c, w * R.range(0.2, 0.85), h * R.range(0.1, 0.85), 4 + R() * 17, R, 0.82);
  blood(c, w * 0.5, h * 0.1, 22, R, 0.9);
  for (let i = 0; i < 12; i++) stain(c, R() * w, R() * h, 10 + R() * 30, R.pick([0x1c1408, 0x0e1208]), 0.5, R);
  for (let i = 0; i < 7; i++) { const x = R() * w, y = h * R.range(0.15, 0.95); c.fillStyle = '#1c0a08'; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 8; k++) c.lineTo(x + R.range(-19, 19), y + R.range(-12, 19)); c.closePath(); c.fill(); c.strokeStyle = 'rgba(210,200,180,.25)'; c.lineWidth = 1; c.stroke(); }
};

export const HOLLOW_KINDS = ['clerk', 'officer', 'civilian', 'orderly', 'worker'];

export function buildHollow(kind = 'clerk', seed = 1) {
  const R = rng(seed * 131 + 7);
  const skin = R.pick([0x8e927c, 0x96907e, 0x83897a, 0x9a9484]);
  const base = {
    skin, zombie: true, openMouth: true,
    face: { jaw: R.range(0.6, 1.3), chin: R.range(0.7, 1.3), brow: R.range(0.8, 1.5), hollow: R.range(1.2, 2.4), nose: R.range(0.8, 1.2), width: R.range(0.95, 1.04), sculpt: [{ at: [R.sign() * 0.045, R.range(0.05, 0.15), 0.08], r: 0.024, d: [0, R.range(-0.004, 0.004), R.range(-0.006, 0.004)] }] },
    facePaint: { zombie: true, seed: seed + 3, iris: 0x9a9a82, wounds: R.int(1, 3), eyeOpen: R.range(0.85, 1.2) },
  };
  const side = R.sign();
  let spec;
  if (kind === 'clerk') {
    const tieCol = R.pick([SW.red, SW.brown, SW.navy]);
    spec = {
      build: { shoulder: 0.97, chest: 0.97, waist: 0.98, arm: 0.92, leg: 0.95, belly: 0.012 }, custom: 0x7c7664,
      hair: { style: 'short', color: 0x3a281a },
      top: { color: 0xb6b09c, paint: gorePaint(seed, (c, w, h, Y) => { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(w * 0.49, 0, 5, h); c.fillStyle = '#58523e'; for (let y = 1.4; y > 1.03; y -= 0.08) { c.beginPath(); c.arc(w * 0.515, Y(y), 2.6, 0, 6.3); c.fill(); } pocket(c, w * 0.55, Y(1.35), w * 0.1, h * 0.12, false); }) },
      sleeves: { color: 0xb6b09c, paint: gorePaint(seed + 9) }, pants: { color: 0x4b3d2d, paint: gorePaint(seed + 4) }, shoes: { color: 0x2c1c12, type: 'shoe' },
      glasses: R() < 0.5,
      extras: ({ P }) => [...collar(SW.white), ...tie(tieCol), ...belt(P), ...wounds(P, seed, side, 'flank')],
    };
  } else if (kind === 'officer') {
    spec = {
      build: { shoulder: 1.05, chest: 1.06, waist: 1.0, arm: 1.06, leg: 1.04 }, custom: 0x25324e,
      hair: { style: 'buzz', color: 0x241a12 },
      top: { color: 0x283650, paint: gorePaint(seed, uniformPaint({ seed, blood: 3 })) }, sleeves: { color: 0x283650, paint: gorePaint(seed + 2) },
      pants: { color: 0x1e2536, paint: gorePaint(seed + 5) }, shoes: { color: 0x141216 },
      extras: ({ P }) => [...collar(SW.navy), ...belt(P, SW.leather), ...badge(-0.083, 1.318, 0.132, { chest: 1 }), ...pouch(-0.12, 0.99, 0.095, -0.6), ...pouch(0.13, 0.985, 0.08, 0.8), ...wounds(P, seed, side, 'shoulder')],
    };
  } else if (kind === 'civilian') {
    const hoodie = R.pick([0x525a38, 0x6a3a32, 0x4a4a52]);
    spec = {
      build: { shoulder: 0.98, chest: 1.04, waist: 1.04, arm: 1.0, leg: 0.98, belly: 0.01 }, custom: hoodie,
      hair: { style: 'patchy', color: 0x1c1410 },
      top: { color: hoodie, puff: 1.1, hem: 0.93, paint: gorePaint(seed, (c, w, h, Y) => { stitch(c, w * 0.5, 0, w * 0.5, h * 0.3); c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.moveTo(w * 0.36, Y(1.02)); c.lineTo(w * 0.4, Y(1.15)); c.lineTo(w * 0.6, Y(1.15)); c.lineTo(w * 0.64, Y(1.02)); c.fill(); c.fillStyle = 'rgba(220,210,180,.5)'; c.font = `bold ${h * 0.07}px Impact, sans-serif`; c.textAlign = 'center'; c.fillText('CALDER', w * 0.5, Y(1.27)); }) },
      sleeves: { color: hoodie, baggy: 1.2, cuff: 0.037, paint: gorePaint(seed + 7) },
      pants: { color: 0x34445c, paint: gorePaint(seed + 1, (c, w, h) => { stitch(c, w * 0.25, 0, w * 0.25, h); stitch(c, w * 0.75, 0, w * 0.75, h); }) }, shoes: { color: 0x8a8478, type: 'shoe' },
      extras: ({ P }) => {
        const hood = loft([[1.4, 0.07, 0.03, -0.13], [1.445, 0.105, 0.05, -0.122], [1.495, 0.095, 0.045, -0.102], [1.52, 0.055, 0.025, -0.072]].map(([y, rx, rz, z]) => ({ c: [0, y, z], rx, rz })), { seg: 16, sub: 3, rect: swatch(SW.custom), w: { chest: 0.85, neck: 0.15 } });
        hood.sculpt([{ at: [0, 1.5, -0.1], r: [0.06, 0.05, 0.06], d: [0, -0.024, 0] }]);
        const strings = [1, -1].map((s) => tube([[s * 0.022, 1.455, 0.075], [s * 0.03, 1.38, 0.13], [s * 0.028, 1.29, 0.138]], 0.0033, { rect: swatch(SW.white), w: { chest: 1 }, seg: 5 }));
        return [hood, ...strings, ...wounds(P, seed, side, 'belly')];
      },
    };
  } else if (kind === 'orderly') {
    spec = {
      build: { female: true, waist: 1.02 }, custom: 0x6f948c,
      hair: { style: 'bun', color: 0x6a4a2a },
      top: { color: 0x759a92, paint: gorePaint(seed, (c, w, h, Y) => { c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.moveTo(w * 0.43, 0); c.lineTo(w * 0.5, Y(1.33)); c.lineTo(w * 0.57, 0); c.fill(); pocket(c, w * 0.36, Y(1.15), w * 0.11, h * 0.12, false); pocket(c, w * 0.53, Y(1.15), w * 0.11, h * 0.12, false); }) },
      sleeves: { cloth: false, paint: (c, w, h) => { c.fillStyle = '#6d928a'; c.fillRect(0, 0, w, h * 0.4); stitch(c, 0, h * 0.39, w, h * 0.39); blood(c, w * 0.5, h * 0.3, 16, rng(seed), 0.85); } },
      pants: { color: 0x6a8c86, baggy: 1.08, paint: gorePaint(seed + 3) }, shoes: { color: 0xb8b4a4, type: 'shoe' },
      facePaint: { ...base.facePaint, female: true },
      extras: ({ P }) => [loop((t) => [Math.sin(t * 6.283) * 0.06, 1.48 - Math.max(0, Math.cos(t * 6.283)) * 0.045, -0.012 + Math.cos(t * 6.283) * 0.062 + Math.max(0, Math.cos(t * 6.283)) * 0.022], 0.0075, { rect: swatch(SW.custom), w: { chest: 0.8, neck: 0.2 }, steps: 24, flat: 0.5, front: [0, 1, 0] }), tube([[-0.05, 1.47, 0.05], [-0.062, 1.35, 0.122], [-0.02, 1.24, 0.126]], 0.0026, { rect: swatch(SW.steel), w: { chest: 1 }, seg: 5 }), ...wounds(P, seed, side, 'shoulder')],
    };
  } else {
    spec = {
      build: { shoulder: 1.08, chest: 1.12, waist: 1.14, arm: 1.16, leg: 1.08, belly: 0.025 }, custom: 0x8a5a28, scale: 1.03,
      hair: { style: 'patchy', color: 0x4a4038 },
      top: { color: 0x8c5c2a, puff: 1.06, paint: gorePaint(seed, (c, w, h, Y) => { c.fillStyle = '#1c1610'; c.fillRect(w * 0.49, 0, 5, h); pocket(c, w * 0.35, Y(1.36), w * 0.12, h * 0.15); c.fillStyle = '#d4c8a0'; c.fillRect(w * 0.54, Y(1.35), w * 0.11, h * 0.05); c.fillStyle = '#222'; c.font = `bold ${h * 0.036}px Arial`; c.textAlign = 'center'; c.fillText('FACILITIES', w * 0.595, Y(1.35) + h * 0.038); }) },
      sleeves: { color: 0x8c5c2a, baggy: 1.08, paint: gorePaint(seed + 6) }, pants: { color: 0x7c5226, baggy: 1.1, paint: gorePaint(seed + 8) }, shoes: { color: 0x4a3018 }, gloves: 0x6a5030,
      extras: ({ P }) => [...collar(SW.brown), ...belt(P, SW.brown, SW.steel), ...pouch(-0.15, 0.97, 0.06, -1.0, { color: SW.brown, h: 0.11 }), tube([[0.15, 0.99, 0.07], [0.178, 0.87, 0.075], [0.18, 0.78, 0.07]], [0.007, 0.009, 0.006], { rect: swatch(SW.steel), w: { hips: 0.5, thighL: 0.5 } }), ...wounds(P, seed, side, 'flank')],
    };
  }
  const merged = { ...base, ...spec, face: { ...base.face, ...(spec.face || {}) }, facePaint: { ...base.facePaint, ...(spec.facePaint || {}) } };
  const model = buildHumanoid(merged);
  model.kind = kind;
  return model;
}

// Building a body paints a fresh texture atlas, so each look is built once and
// then instanced. Two variants per kind keep video memory modest on phones.
const templates = new Map();
export function cachedModel(key, build) {
  if (!templates.has(key)) templates.set(key, build());
  return instanceModel(templates.get(key));
}
export function hollowInstance(kind, seed) {
  if (kind === 'dunne') return cachedModel('dunneZ', () => buildDunne(true));
  const v = Math.abs(seed | 0) % 2;
  return cachedModel(`${kind}:${v}`, () => buildHollow(kind, 3 + v * 8 + HOLLOW_KINDS.indexOf(kind)));
}
