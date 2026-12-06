// Procedural texture painting. Every surface in the game is painted on canvas at
// start-up, so the whole project ships with zero image assets.
import * as THREE from 'three';
import { rng, fbm, clamp, hashStr } from '../core/util.js';

const cache = new Map();

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTexture(c, { repeat = [1, 1], srgb = true, nearest = false, wrap = true, mips = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = mips ? THREE.NearestMipmapLinearFilter : THREE.NearestFilter; }
  t.generateMipmaps = mips;
  t.anisotropy = 4;
  return t;
}

export const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
export const css = (hex, a = 1) => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;
export function shade(hex, k) {
  const [r, g, b] = rgb(hex);
  const f = (v) => clamp(Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)), 0, 255);
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

/** Fill a canvas pixel by pixel. fn(u, v) returns [r,g,b]. */
export function pixels(ctx, w, h, fn) {
  const img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x / w, y / h, x, y), i = (y * w + x) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3] ?? 255;
  }
  ctx.putImageData(img, 0, 0);
}

export function speckle(ctx, w, h, R, n, colors, size = 2, alpha = 0.2) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = css(R.pick(colors), alpha * (0.4 + R()));
    const s = 1 + R() * size;
    ctx.fillRect(R() * w, R() * h, s, s);
  }
}

export function stain(ctx, x, y, r, color, alpha, R) {
  for (let i = 0; i < 18; i++) {
    const a = R() * 6.283, d = R() * r * 0.8, rr = r * (0.15 + R() * 0.55);
    const g = ctx.createRadialGradient(x + Math.cos(a) * d, y + Math.sin(a) * d, 0, x + Math.cos(a) * d, y + Math.sin(a) * d, rr);
    g.addColorStop(0, css(color, alpha * (0.3 + R() * 0.5))); g.addColorStop(1, css(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  }
}

export function blood(ctx, x, y, r, R, alpha = 0.85) {
  const cols = [0x4a0505, 0x5e0b08, 0x330303, 0x701008];
  ctx.fillStyle = css(R.pick(cols), alpha);
  ctx.beginPath();
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * 6.283, k = r * (0.55 + R() * 0.65);
    const px = x + Math.cos(a) * k, py = y + Math.sin(a) * k * 0.85;
    if (i) ctx.quadraticCurveTo(x + Math.cos(a - 0.14) * k * (0.8 + R() * 0.6), y + Math.sin(a - 0.14) * k, px, py); else ctx.moveTo(px, py);
  }
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    const a = R() * 6.283, d = r * (0.8 + R() * 1.7);
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.02 + R() * r * 0.1, 0, 6.3); ctx.fillStyle = css(R.pick(cols), alpha * R()); ctx.fill();
  }
  for (let i = 0; i < 4; i++) { ctx.fillStyle = css(R.pick(cols), alpha * 0.75); const dx = x + (R() - 0.5) * r * 1.4; ctx.fillRect(dx, y, 1 + R() * r * 0.1, r * (0.6 + R() * 1.9)); }
}

function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

/** Returns {map, bump} for a named surface recipe. */
export function surface(kind, color = 0x808080, opt = {}) {
  const key = `${kind}:${color}:${JSON.stringify(opt)}`;
  return cached(key, () => {
    const R = rng(hashStr(key));
    const size = opt.size || (kind === 'marble' || kind === 'carpet' ? 512 : 256);
    const c = makeCanvas(size, size), g = c.getContext('2d');
    const b = makeCanvas(size, size), bg = b.getContext('2d');
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, size, size);
    const [cr, cg, cb] = rgb(color);
    const tone = (k) => [clamp(cr * k, 0, 255), clamp(cg * k, 0, 255), clamp(cb * k, 0, 255)];
    const seed = R.int(1, 9999);
    switch (kind) {
      case 'marble': {
        const n = opt.plain ? 1 : opt.tiles || 4, alt = opt.alt ?? shade(color, -0.55);
        const [ar, ag, ab] = rgb(alt);
        pixels(g, size, size, (u, v) => {
          const tx = Math.floor(u * n), ty = Math.floor(v * n), dark = (tx + ty) % 2 === 1;
          const w = fbm(u * 8, v * 8, seed, 4, 8);
          const vein = Math.pow(1 - Math.abs(Math.sin((u * 3 + v * 2 + w * 2.4 + (tx * 7 + ty * 3) * 0.31) * Math.PI * 2)), 14);
          const m = 0.78 + fbm(u * 24, v * 24, seed + 5, 3, 24) * 0.42;
          const base = dark ? [ar, ag, ab] : [cr, cg, cb];
          const vk = dark ? 70 : -55;
          const fx = (u * n) % 1, fy = (v * n) % 1;
          const grout = !opt.plain && (fx < 0.012 || fy < 0.012) ? 0.42 : 1;
          return [clamp((base[0] * m + vein * vk) * grout, 0, 255), clamp((base[1] * m + vein * vk) * grout, 0, 255), clamp((base[2] * m + vein * vk * 0.9) * grout, 0, 255)];
        });
        if (!opt.plain) for (let i = 0; i <= n; i++) { bg.fillStyle = '#303030'; bg.fillRect((i * size) / n - 1, 0, 3, size); bg.fillRect(0, (i * size) / n - 1, size, 3); }
        for (let i = 0; i < 9; i++) stain(g, R() * size, R() * size, 20 + R() * 60, 0x14100a, opt.plain ? 0.12 : 0.22, R);
        break;
      }
      case 'planks': {
        const n = opt.planks || 6;
        pixels(g, size, size, (u, v) => {
          const p = Math.floor(u * n), off = ((p * 0.37 + seed * 0.001) % 1);
          const vv = (v + off) % 1;
          const grain = fbm(u * 64, vv * 4 + p * 9, seed, 4);
          const ring = Math.sin((u * n * 5 + fbm(u * 8, vv * 6 + p, seed + 3, 3) * 6) * 3.1) * 0.06;
          const tint = 0.78 + ((p * 53) % 7) * 0.055;
          const gap = ((u * n) % 1) < 0.025 || Math.abs(vv - 0.5) < 0.004 ? 0.38 : 1;
          return tone((0.62 + grain * 0.72 + ring) * tint * gap);
        });
        for (let i = 0; i <= n; i++) { bg.fillStyle = '#222'; bg.fillRect((i * size) / n - 1, 0, 3, size); }
        break;
      }
      case 'wood': {
        pixels(g, size, size, (u, v) => {
          const w = fbm(u * 6, v * 2, seed, 4, 6);
          const grain = Math.sin((u * 30 + w * 14) * 1.6) * 0.09 + fbm(u * 80, v * 5, seed + 2, 3, 80) * 0.5;
          return tone(0.7 + grain);
        });
        break;
      }
      case 'panel': {
        pixels(g, size, size, (u, v) => tone(0.72 + fbm(u * 60, v * 4, seed, 3, 60) * 0.5 + Math.sin((u * 20 + fbm(u * 5, v * 3, seed + 1, 3, 5) * 9) * 2) * 0.05));
        const bevel = (ctx, x, y, w, h, light, dark, t) => { ctx.fillStyle = light; ctx.fillRect(x, y, w, t); ctx.fillRect(x, y, t, h); ctx.fillStyle = dark; ctx.fillRect(x, y + h - t, w, t); ctx.fillRect(x + w - t, y, t, h); };
        const m = size * 0.11;
        bevel(g, m, m, size - 2 * m, size - 2 * m, 'rgba(0,0,0,0.55)', 'rgba(255,220,180,0.22)', 6);
        bevel(g, m * 1.7, m * 1.7, size - 3.4 * m, size - 3.4 * m, 'rgba(255,220,180,0.18)', 'rgba(0,0,0,0.5)', 5);
        bg.fillStyle = '#404040'; bg.fillRect(m, m, size - 2 * m, size - 2 * m); bg.fillStyle = '#a0a0a0'; bg.fillRect(m * 1.7, m * 1.7, size - 3.4 * m, size - 3.4 * m);
        break;
      }
      case 'plaster': {
        pixels(g, size, size, (u, v) => tone(0.84 + fbm(u * 5, v * 5, seed, 5, 5) * 0.3));
        speckle(g, size, size, R, 1400, [0x000000, 0xffffff], 1.5, 0.07);
        const grime = opt.grime ?? 1;
        for (let i = 0; i < 7 * grime; i++) stain(g, R() * size, R() * size, 14 + R() * 48, R.pick([0x2a1f10, 0x1a1a14, 0x3a2c14]), 0.22, R);
        for (let i = 0; i < 4 * grime; i++) { const x = R() * size; const gr = g.createLinearGradient(0, 0, 0, size * (0.3 + R() * 0.6)); gr.addColorStop(0, 'rgba(40,28,12,0.28)'); gr.addColorStop(1, 'rgba(40,28,12,0)'); g.fillStyle = gr; g.fillRect(x, 0, 2 + R() * 9, size); }
        if (opt.cracks !== 0) for (let i = 0; i < 3; i++) { let x = R() * size, y = R() * size; g.strokeStyle = 'rgba(20,14,8,0.5)'; bg.strokeStyle = '#333'; g.beginPath(); bg.beginPath(); g.moveTo(x, y); bg.moveTo(x, y); for (let j = 0; j < 12; j++) { x += (R() - 0.5) * 18; y += R() * 13; g.lineTo(x, y); bg.lineTo(x, y); } g.stroke(); bg.stroke(); }
        break;
      }
      case 'wallpaper': {
        pixels(g, size, size, (u, v) => tone(0.86 + fbm(u * 7, v * 7, seed, 4, 7) * 0.26 + (((u * 8) % 1) < 0.5 ? 0.04 : -0.04)));
        g.strokeStyle = css(shade(color, 0.28), 0.3); g.lineWidth = 2;
        for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
          const px = (x + (y % 2) * 0.5) * (size / 4), py = y * (size / 4);
          g.beginPath(); g.moveTo(px, py - 22); g.bezierCurveTo(px + 20, py - 8, px + 6, py + 6, px, py + 22); g.bezierCurveTo(px - 6, py + 6, px - 20, py - 8, px, py - 22); g.stroke();
          g.beginPath(); g.arc(px - 13, py + 13, 5, 0, 4.5); g.stroke(); g.beginPath(); g.arc(px + 13, py + 13, 5, 3.14, 7.7); g.stroke();
        }
        for (let i = 0; i < 6; i++) stain(g, R() * size, R() * size, 16 + R() * 44, 0x1c1408, 0.25, R);
        break;
      }
      case 'brick': {
        const rows = 10, cols = 4;
        pixels(g, size, size, (u, v) => {
          const row = Math.floor(v * rows), uu = u * cols + (row % 2) * 0.5, col = Math.floor(uu) % cols;
          const mortar = (v * rows) % 1 < 0.1 || uu % 1 < 0.035;
          const n = fbm(u * 22, v * 22, seed, 4, 22);
          if (mortar) { const k = 70 + n * 50; return [k, k * 0.95, k * 0.86]; }
          return tone(0.55 + n * 0.6 + (((row * 31 + col * 17) % 11) / 11) * 0.32);
        });
        for (let r = 0; r < rows; r++) { bg.fillStyle = '#222'; bg.fillRect(0, (r * size) / rows, size, size / rows * 0.1); for (let k = 0; k < cols; k++) bg.fillRect(((k - (r % 2) * 0.5) * size) / cols, (r * size) / rows, 4, size / rows); }
        for (let i = 0; i < 8; i++) stain(g, R() * size, R() * size, 20 + R() * 50, 0x0e0e0a, 0.3, R);
        break;
      }
      case 'stone': {
        const rows = 4;
        pixels(g, size, size, (u, v) => {
          const row = Math.floor(v * rows), uu = u * 2 + (row % 2) * 0.5;
          const gap = (v * rows) % 1 < 0.035 || uu % 1 < 0.018;
          const n = fbm(u * 12, v * 12, seed, 5, 12);
          return tone(gap ? 0.4 : 0.62 + n * 0.72);
        });
        for (let r = 0; r < rows; r++) { bg.fillStyle = '#222'; bg.fillRect(0, (r * size) / rows, size, 5); }
        for (let i = 0; i < 8; i++) stain(g, R() * size, R() * size, 20 + R() * 50, 0x10140c, 0.3, R);
        break;
      }
      case 'concrete': {
        pixels(g, size, size, (u, v) => tone(0.72 + fbm(u * 8, v * 8, seed, 5, 8) * 0.55));
        speckle(g, size, size, R, 2600, [0x000000, 0xffffff, 0x221a10], 2, 0.12);
        for (let i = 0; i < 12; i++) stain(g, R() * size, R() * size, 14 + R() * 56, R.pick([0x0c0c0a, 0x241808]), 0.3, R);
        break;
      }
      case 'metal': {
        const rust = opt.rust ?? 0.5;
        pixels(g, size, size, (u, v) => {
          const n = fbm(u * 5, v * 5, seed, 5, 5), streak = fbm(u * 90, v * 3, seed + 9, 2, 90) * 0.12;
          const r = clamp((fbm(u * 7, v * 7, seed + 4, 5, 7) - (0.72 - rust * 0.28)) * 7, 0, 1);
          const base = tone(0.76 + n * 0.4 + streak);
          const rc = [96 + n * 70, 46 + n * 36, 20 + n * 14];
          return [base[0] + (rc[0] - base[0]) * r, base[1] + (rc[1] - base[1]) * r, base[2] + (rc[2] - base[2]) * r];
        });
        speckle(g, size, size, R, 500, [0x000000, 0xcccccc], 1, 0.2);
        if (opt.rivets) { for (let i = 0; i < 8; i++) for (const y of [10, size / 2, size - 10]) { const x = (i + 0.5) * (size / 8); g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(x + 1, y + 2, 5, 0, 6.3); g.fill(); g.fillStyle = css(shade(color, 0.25)); g.beginPath(); g.arc(x, y, 4, 0, 6.3); g.fill(); bg.fillStyle = '#fff'; bg.beginPath(); bg.arc(x, y, 4, 0, 6.3); bg.fill(); } }
        break;
      }
      case 'carpet': {
        const trim = opt.trim ?? 0xa8874a;
        pixels(g, size, size, (u, v) => tone(0.78 + fbm(u * 120, v * 120, seed, 2, 120) * 0.45 + fbm(u * 6, v * 6, seed + 2, 4, 6) * 0.18 - 0.08));
        g.strokeStyle = css(trim, 0.42); g.lineWidth = 3;
        for (let y = 0; y <= 4; y++) for (let x = 0; x <= 4; x++) { const px = (x * size) / 4, py = (y * size) / 4; g.beginPath(); g.moveTo(px, py - 34); g.lineTo(px + 34, py); g.lineTo(px, py + 34); g.lineTo(px - 34, py); g.closePath(); g.stroke(); g.beginPath(); g.arc(px, py, 10, 0, 6.3); g.stroke(); g.beginPath(); g.arc(px + size / 8, py + size / 8, 5, 0, 6.3); g.stroke(); }
        for (let i = 0; i < 6; i++) stain(g, R() * size, R() * size, 20 + R() * 70, 0x080604, 0.35, R);
        break;
      }
      case 'tiles': {
        const n = opt.tiles || 8;
        pixels(g, size, size, (u, v) => {
          const gap = (u * n) % 1 < 0.045 || (v * n) % 1 < 0.045;
          const id = Math.floor(u * n) * 13 + Math.floor(v * n) * 7;
          const k = 0.86 + fbm(u * 18, v * 18, seed, 4, 18) * 0.24 + ((id % 9) / 9) * 0.1 - 0.05;
          return tone(gap ? k * 0.45 : k);
        });
        for (let i = 0; i <= n; i++) { bg.fillStyle = '#333'; bg.fillRect((i * size) / n - 1, 0, 3, size); bg.fillRect(0, (i * size) / n - 1, size, 3); }
        for (let i = 0; i < 9; i++) stain(g, R() * size, R() * size, 10 + R() * 40, R.pick([0x2a1c0c, 0x16200f, 0x30100a]), 0.28, R);
        break;
      }
      case 'asphalt': {
        pixels(g, size, size, (u, v) => tone(0.65 + fbm(u * 40, v * 40, seed, 4, 40) * 0.7));
        speckle(g, size, size, R, 3000, [0x000000, 0x777777], 2, 0.3);
        for (let i = 0; i < 7; i++) stain(g, R() * size, R() * size, 20 + R() * 60, 0x05070c, 0.5, R);
        break;
      }
      case 'fabric': {
        pixels(g, size, size, (u, v, x, y) => tone(0.84 + fbm(u * 9, v * 9, seed, 4, 9) * 0.26 + ((x + y) % 3 === 0 ? 0.05 : 0)));
        break;
      }
      case 'leather': {
        pixels(g, size, size, (u, v) => tone(0.74 + fbm(u * 30, v * 30, seed, 4, 30) * 0.45));
        break;
      }
      default:
        g.fillStyle = css(color); g.fillRect(0, 0, size, size);
        speckle(g, size, size, R, 600, [0x000000, 0xffffff], 2, 0.1);
    }
    const bumpSource = kind === 'plaster' || kind === 'marble' || kind === 'panel' || kind === 'brick' || kind === 'tiles' || kind === 'stone' || kind === 'planks' || (kind === 'metal' && opt.rivets) ? b : c;
    return { map: canvasTexture(c), bump: canvasTexture(bumpSource, { srgb: false }) };
  });
}

/** Painted sign / label plate with text lines. */
export function signTexture(lines, { w = 256, h = 96, bg = 0x1c1a14, fg = 0xd8c690, border = 0x8a7440, font = 'Georgia, serif', size = 30, grime = true } = {}) {
  const key = `sign:${lines.join('|')}:${w}:${h}:${bg}:${fg}`;
  return cached(key, () => {
    const c = makeCanvas(w, h), g = c.getContext('2d'), R = rng(hashStr(key));
    g.fillStyle = css(bg); g.fillRect(0, 0, w, h);
    g.strokeStyle = css(border); g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = css(fg); g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      let s = size; g.font = `bold ${s}px ${font}`;
      while (g.measureText(l).width > w - 26 && s > 8) { s -= 1; g.font = `bold ${s}px ${font}`; }
      g.fillText(l, w / 2, (h * (i + 1)) / (lines.length + 1));
    });
    if (grime) { speckle(g, w, h, R, 260, [0x000000, 0x3a2a10], 3, 0.3); for (let i = 0; i < 4; i++) stain(g, R() * w, R() * h, 8 + R() * 24, 0x100a04, 0.35, R); }
    return canvasTexture(c, { wrap: false });
  });
}

export function clockTexture(hour, minute) {
  return cached(`clock:${hour}:${minute}`, () => {
    const s = 512, c = makeCanvas(s, s), g = c.getContext('2d'), R = rng(17);
    const m = s / 2;
    g.fillStyle = '#2c2112'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#d9cfae'; g.beginPath(); g.arc(m, m, m - 8, 0, 6.3); g.fill();
    g.strokeStyle = '#5c4520'; g.lineWidth = 16; g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(m, m, m - 74, 0, 6.3); g.stroke();
    const nums = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    g.fillStyle = '#241a0c'; g.font = 'bold 38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    nums.forEach((n, i) => { const a = (i / 12) * 6.283; g.fillText(n, m + Math.sin(a) * (m - 46), m - Math.cos(a) * (m - 46)); });
    for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.283; g.lineWidth = i % 5 ? 2 : 5; g.beginPath(); g.moveTo(m + Math.sin(a) * (m - 20), m - Math.cos(a) * (m - 20)); g.lineTo(m + Math.sin(a) * (m - 28), m - Math.cos(a) * (m - 28)); g.stroke(); }
    const hand = (a, len, wd) => { g.save(); g.translate(m, m); g.rotate(a); g.fillStyle = '#16100a'; g.beginPath(); g.moveTo(-wd, 22); g.lineTo(-wd * 0.6, -len * 0.72); g.lineTo(-wd * 1.7, -len * 0.8); g.lineTo(0, -len); g.lineTo(wd * 1.7, -len * 0.8); g.lineTo(wd * 0.6, -len * 0.72); g.lineTo(wd, 22); g.fill(); g.restore(); };
    hand(((hour % 12) + minute / 60) * (Math.PI / 6), 118, 9);
    hand((minute / 60) * 6.283, 178, 6);
    g.beginPath(); g.arc(m, m, 13, 0, 6.3); g.fillStyle = '#7a6030'; g.fill();
    for (let i = 0; i < 14; i++) stain(g, R() * s, R() * s, 20 + R() * 70, 0x30200c, 0.25, R);
    g.strokeStyle = 'rgba(30,20,8,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(m + 20, m - 30); g.lineTo(m + 92, m - 70); g.lineTo(m + 130, m - 140); g.moveTo(m + 92, m - 70); g.lineTo(m + 190, m - 52); g.stroke();
    return canvasTexture(c, { wrap: false });
  });
}

/** Alpha-masked decal (blood pool / splatter / grime). */
export function decalTexture(kind, seed = 1) {
  return cached(`decal:${kind}:${seed}`, () => {
    const s = 256, c = makeCanvas(s, s), g = c.getContext('2d'), R = rng(seed * 97 + 3);
    if (kind === 'pool') blood(g, s / 2, s / 2, 62, R, 0.95);
    else if (kind === 'splat') for (let i = 0; i < 5; i++) blood(g, s * (0.25 + R() * 0.5), s * (0.2 + R() * 0.4), 10 + R() * 24, R, 0.9);
    else if (kind === 'drag') for (let i = 0; i < 26; i++) { blood(g, s / 2 + (R() - 0.5) * 36, 18 + i * 8.5, 7 + R() * 10, R, 0.55); }
    else if (kind === 'hand') { for (const [ox, oy] of [[96, 130], [170, 100]]) { g.fillStyle = 'rgba(80,8,6,.85)'; g.beginPath(); g.ellipse(ox, oy, 20, 24, 0, 0, 6.3); g.fill(); for (let f = 0; f < 5; f++) { const a = -2.5 + f * 0.48; g.save(); g.translate(ox, oy); g.rotate(a + 1.57); g.fillRect(-4, -56 + (f === 0 ? 16 : 0), 8, 36); g.restore(); } g.fillRect(ox - 10, oy, 5, 60 + R() * 40); g.fillRect(ox + 6, oy, 4, 40 + R() * 40); } }
    else if (kind === 'grime') for (let i = 0; i < 9; i++) stain(g, 50 + R() * 156, 50 + R() * 156, 20 + R() * 42, 0x0c0904, 0.45, R);
    else if (kind === 'scorch') { const gr = g.createRadialGradient(128, 128, 8, 128, 128, 120); gr.addColorStop(0, 'rgba(0,0,0,.9)'); gr.addColorStop(0.6, 'rgba(10,8,4,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); speckle(g, s, s, R, 300, [0x000000], 5, 0.4); }
    else if (kind === 'shadow') { const gr = g.createRadialGradient(128, 128, 4, 128, 128, 126); gr.addColorStop(0, 'rgba(0,0,0,.82)'); gr.addColorStop(0.55, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
    else if (kind === 'glow') { const gr = g.createRadialGradient(128, 128, 0, 128, 128, 126); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
    return canvasTexture(c, { wrap: false });
  });
}

export function paperTexture(seed = 1, title = '') {
  return cached(`paper:${seed}:${title}`, () => {
    const c = makeCanvas(128, 160), g = c.getContext('2d'), R = rng(seed + 11);
    g.fillStyle = '#cfc6a8'; g.fillRect(0, 0, 128, 160);
    g.fillStyle = '#3a3428';
    if (title) { g.font = 'bold 12px serif'; g.fillText(title.slice(0, 18), 10, 18); }
    for (let y = 30; y < 146; y += 8) { let x = 10; while (x < 112) { const w = 4 + R() * 16; g.fillRect(x, y, Math.min(w, 116 - x), 2); x += w + 3; } if (R() < 0.1) y += 6; }
    for (let i = 0; i < 4; i++) stain(g, R() * 128, R() * 160, 12 + R() * 28, 0x5a4010, 0.3, R);
    return canvasTexture(c, { wrap: false });
  });
}

/** Rain-streaked night window seen from inside. */
export function windowTexture(seed = 1, lit = false) {
  return cached(`window:${seed}:${lit}`, () => {
    const c = makeCanvas(128, 256), g = c.getContext('2d'), R = rng(seed + 31);
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, lit ? '#2a3a58' : '#16223a'); gr.addColorStop(0.65, lit ? '#34425a' : '#101a2c'); gr.addColorStop(1, '#2c1a14');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#080a10';
    let x = 0; while (x < 128) { const w = 14 + R() * 26, h = 30 + R() * 70; g.fillStyle = '#070910'; g.fillRect(x, 256 - h, w, h); for (let i = 0; i < 8; i++) if (R() < 0.3) { g.fillStyle = R() < 0.8 ? '#a8864a' : '#9ab'; g.fillRect(x + 3 + R() * (w - 8), 256 - h + 5 + R() * (h - 10), 3, 4); } x += w + 1; }
    g.strokeStyle = 'rgba(180,200,240,.22)';
    for (let i = 0; i < 130; i++) { const rx = R() * 128, ry = R() * 256, l = 4 + R() * 22; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 2, ry + l); g.stroke(); }
    return canvasTexture(c, { wrap: false });
  });
}

export function skylineTexture() {
  return cached('skyline', () => {
    const w = 1024, h = 256, c = makeCanvas(w, h), g = c.getContext('2d'), R = rng(404);
    g.clearRect(0, 0, w, h);
    for (let layer = 0; layer < 2; layer++) {
      let x = -10;
      while (x < w) {
        const bw = 24 + R() * 70, bh = 40 + R() * (layer ? 110 : 180);
        g.fillStyle = layer ? '#080b12' : '#121826'; g.fillRect(x, h - bh, bw, bh);
        if (R() < 0.3) g.fillRect(x + bw * 0.4, h - bh - 18, 4, 18);
        for (let yy = h - bh + 6; yy < h - 8; yy += 9) for (let xx = x + 4; xx < x + bw - 5; xx += 8) if (R() < 0.09) { g.fillStyle = R() < 0.75 ? '#d9a550' : '#a8c4e8'; g.fillRect(xx, yy, 3, 4); }
        x += bw + R() * 8;
      }
    }
    for (let i = 0; i < 4; i++) { const fx = R() * w; const gr = g.createRadialGradient(fx, h - 20, 2, fx, h - 20, 70); gr.addColorStop(0, 'rgba(255,130,40,.75)'); gr.addColorStop(1, 'rgba(255,80,10,0)'); g.fillStyle = gr; g.fillRect(fx - 70, h - 90, 140, 90); }
    return canvasTexture(c, { wrap: true });
  });
}
