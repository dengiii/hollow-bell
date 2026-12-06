// Small math / helper utilities shared across the game.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smoother = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export function turnToward(a, b, maxStep) {
  const d = angleDiff(a, b);
  return a + clamp(d, -maxStep, maxStep);
}
export const yawTo = (fromX, fromZ, toX, toZ) => Math.atan2(toX - fromX, toZ - fromZ);
export const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

/** Deterministic PRNG (mulberry32). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Value noise in 2D with smooth interpolation, range [0,1]. */
function ihash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y, seed = 0, wrapX = 0, wrapY = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const w = (v, m) => (m ? ((v % m) + m) % m : v);
  const a = ihash(w(xi, wrapX), w(yi, wrapY), seed);
  const b = ihash(w(xi + 1, wrapX), w(yi, wrapY), seed);
  const c = ihash(w(xi, wrapX), w(yi + 1, wrapY), seed);
  const d = ihash(w(xi + 1, wrapX), w(yi + 1, wrapY), seed);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, y, seed = 0, oct = 4, wrap = 0) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    v += amp * noise2(x * f, y * f, seed + i * 17, wrap * f, wrap * f);
    amp *= 0.5; f *= 2;
  }
  return v / (1 - Math.pow(0.5, oct));
}

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** Safe localStorage wrappers (storage can be blocked in some embeds). */
export const store = {
  mem: {},
  get(k) {
    try { const v = window.localStorage.getItem(k); if (v !== null) return JSON.parse(v); } catch (e) { /* ignore */ }
    return this.mem[k] ?? null;
  },
  set(k, v) {
    this.mem[k] = v;
    try { window.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  },
  del(k) {
    delete this.mem[k];
    try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ }
  },
};

export function fmtTime(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
