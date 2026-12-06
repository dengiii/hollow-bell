// SCULPTING TOOLKIT
// Every character, creature, weapon and most props are built here from lofted
// cross-sections (smoothly interpolated rings with independent width, front depth,
// back depth and squareness), then sculpted with soft displacement brushes. Each
// ring carries skin weights and texture coordinates, so the same description gives
// geometry, a rig binding and a paintable UV layout.
import * as THREE from 'three';
import { clamp, lerp } from '../core/util.js';

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3();

export class Part {
  constructor(rect = [0, 0, 1, 1]) {
    this.pos = [];
    this.uv = []; // local 0..1 within rect
    this.w = [];
    this.idx = [];
    this.nrm = null;
    this.rect = rect;
    this.group = 0;
  }

  add(p, u, v, w) { this.pos.push([p[0], p[1], p[2]]); this.uv.push([u, v]); this.w.push(w); return this.pos.length - 1; }

  computeNormals() {
    const n = this.pos.map(() => [0, 0, 0]);
    const p = this.pos;
    for (let i = 0; i < this.idx.length; i += 3) {
      const a = this.idx[i], b = this.idx[i + 1], c = this.idx[i + 2];
      _v.set(p[b][0] - p[a][0], p[b][1] - p[a][1], p[b][2] - p[a][2]);
      _w.set(p[c][0] - p[a][0], p[c][1] - p[a][1], p[c][2] - p[a][2]);
      _n.crossVectors(_v, _w);
      for (const k of [a, b, c]) { n[k][0] += _n.x; n[k][1] += _n.y; n[k][2] += _n.z; }
    }
    // weld normals across seams (coincident positions)
    const map = new Map();
    const keys = p.map((q) => `${Math.round(q[0] * 4000)},${Math.round(q[1] * 4000)},${Math.round(q[2] * 4000)}`);
    keys.forEach((k, i) => { const s = map.get(k) || [0, 0, 0]; s[0] += n[i][0]; s[1] += n[i][1]; s[2] += n[i][2]; map.set(k, s); });
    this.nrm = keys.map((k) => { const s = map.get(k); const l = Math.hypot(s[0], s[1], s[2]) || 1; return [s[0] / l, s[1] / l, s[2] / l]; });
    return this;
  }

  /** Soft brushes. {at, r:number|[x,y,z], d:[x,y,z] move, n: inflate along normal, mirror} */
  sculpt(brushes) {
    this.computeNormals();
    const nrm = this.nrm;
    const list = [];
    for (const b of brushes) {
      list.push(b);
      if (b.mirror) list.push({ ...b, at: [-b.at[0], b.at[1], b.at[2]], d: b.d ? [-b.d[0], b.d[1], b.d[2]] : undefined });
    }
    this.pos.forEach((p, i) => {
      let dx = 0, dy = 0, dz = 0;
      for (const b of list) {
        const r = Array.isArray(b.r) ? b.r : [b.r, b.r, b.r];
        const q = ((p[0] - b.at[0]) / r[0]) ** 2 + ((p[1] - b.at[1]) / r[1]) ** 2 + ((p[2] - b.at[2]) / r[2]) ** 2;
        if (q >= 1) continue;
        const f = (1 - q) * (1 - q);
        if (b.d) { dx += b.d[0] * f; dy += b.d[1] * f; dz += b.d[2] * f; }
        if (b.n) { dx += nrm[i][0] * b.n * f; dy += nrm[i][1] * b.n * f; dz += nrm[i][2] * b.n * f; }
      }
      p[0] += dx; p[1] += dy; p[2] += dz;
    });
    this.nrm = null;
    return this;
  }

  /** Arbitrary displacement along normals: fn(p, n, i) -> distance. */
  inflate(fn) {
    this.computeNormals();
    this.pos.forEach((p, i) => { const d = fn(p, this.nrm[i], i); if (d) { p[0] += this.nrm[i][0] * d; p[1] += this.nrm[i][1] * d; p[2] += this.nrm[i][2] * d; } });
    this.nrm = null;
    return this;
  }

  warp(fn) { this.pos.forEach((p, i) => fn(p, i)); this.nrm = null; return this; }
  translate(x, y, z) { return this.warp((p) => { p[0] += x; p[1] += y; p[2] += z; }); }
  scale(x, y = x, z = x) { this.warp((p) => { p[0] *= x; p[1] *= y; p[2] *= z; }); if (x * y * z < 0) this.flip(); return this; }
  rotate(rx, ry, rz, pivot = [0, 0, 0]) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    return this.warp((p) => { _v.set(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]).applyQuaternion(q); p[0] = _v.x + pivot[0]; p[1] = _v.y + pivot[1]; p[2] = _v.z + pivot[2]; });
  }
  flip() { for (let i = 0; i < this.idx.length; i += 3) { const t = this.idx[i + 1]; this.idx[i + 1] = this.idx[i + 2]; this.idx[i + 2] = t; } this.nrm = null; return this; }
  weights(fn) { this.w = this.pos.map((p, i) => fn(p, this.w[i], i)); return this; }
  bind(bone) { return this.weights(() => ({ [bone]: 1 })); }

  /** Mirrored copy (X), swapping L/R bone suffixes. */
  mirrored() {
    const m = new Part(this.rect);
    m.group = this.group;
    m.pos = this.pos.map((p) => [-p[0], p[1], p[2]]);
    m.uv = this.uv.map((u) => [u[0], u[1]]);
    m.w = this.w.map((w) => {
      if (!w) return w;
      const o = {};
      for (const [k, v] of Object.entries(w)) o[/L$/.test(k) ? k.slice(0, -1) + 'R' : /R$/.test(k) ? k.slice(0, -1) + 'L' : k] = v;
      return o;
    });
    m.idx = this.idx.slice();
    return m.flip();
  }
}

/**
 * Loft a surface through stations.
 * station: {c:[x,y,z], rx, rz, rb?, n?, w?:{bone:weight}, v?}
 */
export function loft(stations, o = {}) {
  const seg = o.seg ?? 12, sub = o.sub ?? 1, rect = o.rect ?? [0, 0, 1, 1];
  const front = new THREE.Vector3(...(o.front || [0, 0, 1])).normalize();
  const st = [];
  let lastW = o.w || null, lastRz;
  const src = stations.map((s) => {
    lastW = s.w || lastW;
    const rz = s.rz ?? s.rx;
    return { c: s.c, rx: s.rx, rz, rb: s.rb ?? rz, n: s.n ?? o.n ?? 2, w: lastW, v: s.v };
  });
  const at = (i) => src[clamp(i, 0, src.length - 1)];
  for (let i = 0; i < src.length - 1; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      if (k === 0) { st.push({ ...b }); continue; }
      const f = (key) => Math.max(0.0004, cr(a[key], b[key], c[key], d[key], t));
      const w = {};
      for (const key of new Set([...Object.keys(b.w || {}), ...Object.keys(c.w || {})])) w[key] = lerp(b.w?.[key] || 0, c.w?.[key] || 0, t);
      st.push({
        c: [0, 1, 2].map((j) => cr(a.c[j], b.c[j], c.c[j], d.c[j], t)),
        rx: f('rx'), rz: f('rz'), rb: f('rb'), n: lerp(b.n, c.n, t),
        w: b.w || c.w ? w : null,
        v: b.v !== undefined && c.v !== undefined ? lerp(b.v, c.v, t) : undefined,
      });
    }
  }
  st.push({ ...at(src.length - 1) });
  // v by arc length when not given
  const lens = [0];
  for (let i = 1; i < st.length; i++) lens.push(lens[i - 1] + Math.hypot(st[i].c[0] - st[i - 1].c[0], st[i].c[1] - st[i - 1].c[1], st[i].c[2] - st[i - 1].c[2]));
  const total = lens[lens.length - 1] || 1;
  st.forEach((s, i) => { if (s.v === undefined) s.v = lens[i] / total; });

  const part = new Part(rect);
  const T = [], S = [], F = [];
  const prevT = new THREE.Vector3(0, 1, 0);
  for (let j = 0; j < st.length; j++) {
    const p = st[Math.max(0, j - 1)].c, q = st[Math.min(st.length - 1, j + 1)].c;
    const t = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    if (t.lengthSq() < 1e-10) t.copy(prevT); else t.normalize();
    if (o.axis) t.set(o.axis[0], o.axis[1], o.axis[2]).normalize(); // keep rings level
    prevT.copy(t);
    const f = front.clone().addScaledVector(t, -front.dot(t));
    if (f.lengthSq() < 1e-4) { f.set(0, 1, 0).addScaledVector(t, -t.y); if (f.lengthSq() < 1e-4) f.set(1, 0, 0); }
    f.normalize();
    T.push(t); F.push(f); S.push(new THREE.Vector3().crossVectors(t, f).normalize());
  }
  const ringPoint = (j, u, k = 1) => {
    const s = st[j], th = -Math.PI / 2 - u * Math.PI * 2;
    const c = Math.cos(th), sn = Math.sin(th), e = 2 / s.n;
    let x = Math.sign(c) * Math.pow(Math.abs(c), e) * s.rx;
    let z = Math.sign(sn) * Math.pow(Math.abs(sn), e) * (sn > 0 ? s.rz : s.rb);
    const m = (o.mod ? o.mod(u, j / (st.length - 1), s) : 1) * k;
    x *= m; z *= m;
    return [s.c[0] + S[j].x * x + F[j].x * z, s.c[1] + S[j].y * x + F[j].y * z, s.c[2] + S[j].z * x + F[j].z * z];
  };
  const rings = [];
  const addRing = (j, k = 1, shift = 0) => {
    const r = [];
    const g = o.gap ? o.gap(st[j].v, st[j]) : 0; // half-width of an opening down the front
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const p = ringPoint(j, o.gap ? (0.5 + g + (1 - 2 * g) * u) % 1 : u === 1 ? 0 : u, k);
      p[0] += T[j].x * shift; p[1] += T[j].y * shift; p[2] += T[j].z * shift;
      r.push(part.add(p, u, st[j].v, st[j].w));
    }
    return r;
  };
  const capH = (j) => (o.capH ?? 0.55) * Math.min(st[j].rx, st[j].rz);
  const capStart = o.capStart ?? o.caps ?? 'round', capEnd = o.capEnd ?? o.caps ?? 'round';
  const last = st.length - 1;
  if (capStart === 'round') rings.push(addRing(0, 0.62, -capH(0) * 0.7));
  for (let j = 0; j < st.length; j++) rings.push(addRing(j));
  if (capEnd === 'round') rings.push(addRing(last, 0.62, capH(last) * 0.7));
  // orientation
  let orient = 0;
  const bodyStart = capStart === 'round' ? 1 : 0;
  for (let j = 0; j < st.length - 1; j++) {
    for (let i = 0; i < seg; i += Math.max(1, (seg / 6) | 0)) {
      const a = part.pos[rings[bodyStart + j][i]], b = part.pos[rings[bodyStart + j][i + 1]], c = part.pos[rings[bodyStart + j + 1][i]];
      _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _w.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); _n.crossVectors(_v, _w);
      orient += _n.x * (a[0] - st[j].c[0]) + _n.y * (a[1] - st[j].c[1]) + _n.z * (a[2] - st[j].c[2]);
    }
  }
  const flip = orient < 0;
  const tri = (a, b, c) => (flip ? part.idx.push(a, c, b) : part.idx.push(a, b, c));
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = rings[j][i], b = rings[j][i + 1], c = rings[j + 1][i], d = rings[j + 1][i + 1];
    tri(a, b, c); tri(b, d, c);
  }
  const cap = (ring, j, dir, rounded) => {
    const h = rounded ? capH(j) : 0, s = st[j];
    const center = part.add([s.c[0] + T[j].x * h * dir, s.c[1] + T[j].y * h * dir, s.c[2] + T[j].z * h * dir], 0.5, s.v, s.w);
    // separate rim vertices for flat caps so edges stay crisp
    let rim = ring;
    if (!rounded) rim = ring.map((k) => part.add(part.pos[k], part.uv[k][0], part.uv[k][1], part.w[k]));
    for (let i = 0; i < seg; i++) {
      if (dir > 0) tri(rim[i], rim[i + 1], center); else tri(rim[i + 1], rim[i], center);
    }
  };
  if (capStart !== 'none') cap(rings[0], 0, -1, capStart === 'round');
  if (capEnd !== 'none') cap(rings[rings.length - 1], last, 1, capEnd === 'round');
  part.stations = st;
  return part;
}

// ------------------------------------------------------------------ primitives
/** Round or elliptical tube along a path with per-point radius. */
export function tube(points, radii, o = {}) {
  const r = (i) => (Array.isArray(radii) ? radii[Math.min(i, radii.length - 1)] : radii);
  return loft(points.map((c, i) => ({ c, rx: r(i), rz: r(i) * (o.flat ?? 1), n: o.n ?? 2 })), { seg: 8, ...o });
}

/** Ellipsoid made from rings (used sparingly, always sculpted afterwards). */
export function ellipsoid(c, rx, ry, rz, o = {}) {
  const rings = o.rings ?? 7, st = [];
  for (let i = 0; i <= rings; i++) {
    const a = -Math.PI / 2 + (i / rings) * Math.PI, k = Math.max(0.04, Math.cos(a));
    st.push({ c: [c[0], c[1] + Math.sin(a) * ry, c[2]], rx: rx * k, rz: rz * k, v: i / rings });
  }
  return loft(st, { seg: 12, caps: 'flat', ...o });
}

/** Chamfered slab with rounded-rect cross section, extruded along `axis`. */
export function slab(c, w, h, d, o = {}) {
  const ch = o.chamfer ?? Math.min(w, h, d) * 0.18;
  const st = [
    { c: [c[0], c[1] - h / 2, c[2]], rx: w / 2 - ch, rz: d / 2 - ch },
    { c: [c[0], c[1] - h / 2 + ch, c[2]], rx: w / 2, rz: d / 2 },
    { c: [c[0], c[1] + h / 2 - ch, c[2]], rx: w / 2, rz: d / 2 },
    { c: [c[0], c[1] + h / 2, c[2]], rx: w / 2 - ch, rz: d / 2 - ch },
  ];
  return loft(st, { seg: o.seg ?? 16, n: o.n ?? 6, caps: 'flat', ...o });
}

/** Closed loop tube (frames, straps, belts, rims). */
export function loop(pathFn, radius, o = {}) {
  const n = o.steps ?? 24, pts = [];
  for (let i = 0; i <= n; i++) pts.push(pathFn((i % n) / n));
  // rx is the thickness away from the loop, rz the height along `front`
  return loft(pts.map((c) => ({ c, rx: radius * (o.flat ?? 1), rz: radius })), { seg: o.seg ?? 6, caps: 'none', front: o.front || [0, 1, 0], ...o });
}

/** A curved, tapering blade / claw / horn from a spine of points. */
export function spike(points, r0, o = {}) {
  const n = points.length;
  return loft(points.map((c, i) => { const k = 1 - (i / (n - 1)) * 0.96; return { c, rx: r0 * k, rz: r0 * k * (o.flat ?? 1) }; }), { seg: o.seg ?? 6, sub: o.sub ?? 2, capStart: 'flat', capEnd: 'flat', ...o });
}

// ------------------------------------------------------------------- assembly
/** Merge parts into one BufferGeometry. boneIndex: {name: index} for skinning. */
export function assemble(parts, boneIndex = null) {
  const pos = [], nrm = [], uv = [], si = [], sw = [], idx = [], groups = [];
  const ordered = [...parts].filter(Boolean).sort((a, b) => a.group - b.group);
  let base = 0, g = null;
  for (const p of ordered) {
    p.computeNormals();
    const [rx, ry, rw, rh] = p.rect;
    if (!g || g.mat !== p.group) { g = { start: idx.length, count: 0, mat: p.group }; groups.push(g); }
    for (let i = 0; i < p.pos.length; i++) {
      pos.push(...p.pos[i]); nrm.push(...p.nrm[i]);
      const u = clamp(p.uv[i][0], 0.004, 0.996), v = clamp(p.uv[i][1], 0.004, 0.996);
      uv.push(rx + u * rw, 1 - (ry + (1 - v) * rh));
      if (boneIndex) {
        const ent = Object.entries(p.w[i] || {}).filter((e) => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);
        const sum = ent.reduce((s, e) => s + e[1], 0) || 1;
        for (let k = 0; k < 4; k++) {
          if (ent[k]) {
            const bi = boneIndex[ent[k][0]];
            if (bi === undefined) throw new Error(`Unknown bone "${ent[k][0]}"`);
            si.push(bi); sw.push(ent[k][1] / sum);
          } else { si.push(0); sw.push(ent.length ? 0 : k === 0 ? 1 : 0); }
        }
      }
    }
    for (const i of p.idx) idx.push(i + base);
    g.count += p.idx.length;
    base += p.pos.length;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (boneIndex) {
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  }
  geo.setIndex(idx);
  if (groups.length > 1) for (const gr of groups) geo.addGroup(gr.start, gr.count, gr.mat);
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------- atlas paint
/** Paint inside an atlas rect. fn(ctx, w, h) draws in local pixel space. */
export function paintRect(ctx, rect, fn) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const x = Math.round(rect[0] * W), y = Math.round(rect[1] * H), w = Math.round(rect[2] * W), h = Math.round(rect[3] * H);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x, y);
  fn(ctx, w, h);
  ctx.restore();
}
