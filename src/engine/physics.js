// 2D collision on the floor plane: a union of walkable rectangles minus boxes and
// circles, plus a grid A* used by enemies to navigate around furniture.

export class CollisionWorld {
  constructor() {
    this.areas = [];
    this.solids = [];
    this.grid = null;
  }

  area(r) { this.areas.push(r); this.grid = null; }

  box(x, z, w, d, rot = 0, opts = {}) {
    const s = { type: 'box', x, z, hw: w / 2, hd: d / 2, rot, c: Math.cos(rot), s: Math.sin(rot), sight: opts.sight ?? false, enabled: true, id: opts.id };
    this.solids.push(s); this.grid = null;
    return s;
  }

  circle(x, z, r, opts = {}) {
    const s = { type: 'circle', x, z, r, sight: opts.sight ?? false, enabled: true, id: opts.id };
    this.solids.push(s); this.grid = null;
    return s;
  }

  remove(id) { this.solids = this.solids.filter((s) => s.id !== id); this.grid = null; }

  /** Keep a circle inside the union of walkable areas. */
  _bound(x, z, r) {
    if (!this.areas.length) return [x, z];
    let best = null, bd = Infinity;
    for (const a of this.areas) {
      const x0 = a[0] + r, x1 = a[2] - r, z0 = a[1] + r, z1 = a[3] - r;
      const cx = x < x0 ? x0 : x > x1 ? x1 : x;
      const cz = z < z0 ? z0 : z > z1 ? z1 : z;
      const d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bd) { bd = d; best = [cx, cz]; if (d === 0) break; }
    }
    return best;
  }

  resolve(x, z, r) {
    let hit = false;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const s of this.solids) {
        if (!s.enabled) continue;
        if (s.type === 'circle') {
          const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), m = r + s.r;
          if (d < m) {
            const k = d > 1e-5 ? (m - d) / d : 0;
            x += dx * k || 0; z += dz * k || (d <= 1e-5 ? m : 0);
            moved = hit = true;
          }
        } else {
          const dx = x - s.x, dz = z - s.z;
          // world -> box local (box rotation matches THREE rotation.y)
          let lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
          const qx = Math.max(-s.hw, Math.min(s.hw, lx)), qz = Math.max(-s.hd, Math.min(s.hd, lz));
          const ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
          if (d2 >= r * r) continue;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2), k = (r - d) / d;
            lx += ex * k; lz += ez * k;
          } else {
            const px = s.hw - Math.abs(lx), pz = s.hd - Math.abs(lz);
            if (px < pz) lx = Math.sign(lx || 1) * (s.hw + r); else lz = Math.sign(lz || 1) * (s.hd + r);
          }
          x = s.x + lx * s.c + lz * s.s;
          z = s.z - lx * s.s + lz * s.c;
          moved = hit = true;
        }
      }
      const [bx, bz] = this._bound(x, z, r);
      if (Math.abs(bx - x) > 1e-6 || Math.abs(bz - z) > 1e-6) { x = bx; z = bz; moved = hit = true; }
      if (!moved) break;
    }
    return { x, z, hit };
  }

  blocked(x, z, r) {
    const [bx, bz] = this._bound(x, z, r);
    if (Math.abs(bx - x) > 1e-4 || Math.abs(bz - z) > 1e-4) return true;
    for (const s of this.solids) {
      if (!s.enabled) continue;
      if (s.type === 'circle') { if (Math.hypot(x - s.x, z - s.z) < r + s.r) return true; continue; }
      const dx = x - s.x, dz = z - s.z;
      const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
      const ex = lx - Math.max(-s.hw, Math.min(s.hw, lx)), ez = lz - Math.max(-s.hd, Math.min(s.hd, lz));
      if (ex * ex + ez * ez < r * r) return true;
    }
    return false;
  }

  /** Line of sight; only solids flagged `sight` (tall things) block it. */
  sightClear(ax, az, bx, bz) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 0.25);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      for (const s of this.solids) {
        if (!s.enabled || !s.sight) continue;
        if (s.type === 'circle') { if (Math.hypot(x - s.x, z - s.z) < s.r) return false; continue; }
        const dx = x - s.x, dz = z - s.z;
        if (Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd) return false;
      }
    }
    return true;
  }

  walkClear(ax, az, bx, bz, r = 0.28) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 0.2));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (this.blocked(ax + (bx - ax) * t, az + (bz - az) * t, r)) return false;
    }
    return true;
  }

  _buildGrid(cell = 0.35, r = 0.28) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const a of this.areas) { x0 = Math.min(x0, a[0]); z0 = Math.min(z0, a[1]); x1 = Math.max(x1, a[2]); z1 = Math.max(z1, a[3]); }
    const w = Math.ceil((x1 - x0) / cell) + 1, h = Math.ceil((z1 - z0) / cell) + 1;
    const free = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) free[j * w + i] = this.blocked(x0 + i * cell, z0 + j * cell, r) ? 0 : 1;
    this.grid = { x0, z0, w, h, cell, free };
  }

  path(ax, az, bx, bz) {
    if (this.walkClear(ax, az, bx, bz)) return [[bx, bz]];
    if (!this.grid) this._buildGrid();
    const { x0, z0, w, h, cell, free } = this.grid;
    const nearest = (x, z) => {
      const ci = Math.round((x - x0) / cell), cj = Math.round((z - z0) / cell);
      for (let rad = 0; rad < 6; rad++) {
        for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
          const i = ci + di, j = cj + dj;
          if (i >= 0 && j >= 0 && i < w && j < h && free[j * w + i]) return j * w + i;
        }
      }
      return -1;
    };
    const s = nearest(ax, az), g = nearest(bx, bz);
    if (s < 0 || g < 0) return [[bx, bz]];
    const cost = new Float32Array(w * h).fill(Infinity), from = new Int32Array(w * h).fill(-1);
    const heap = [];
    const push = (n, f) => {
      heap.push([f, n]);
      let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[i], heap[m]] = [heap[m], heap[i]]; i = m;
        }
      }
      return top;
    };
    const gi = g % w, gj = (g / w) | 0;
    cost[s] = 0; push(s, 0);
    let found = false, guard = 0;
    while (heap.length && guard++ < 6000) {
      const n = pop()[1];
      if (n === g) { found = true; break; }
      const i = n % w, j = (n / w) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
        const m = nj * w + ni;
        if (!free[m]) continue;
        if (di && dj && (!free[j * w + ni] || !free[nj * w + i])) continue;
        const c = cost[n] + (di && dj ? 1.414 : 1);
        if (c < cost[m]) { cost[m] = c; from[m] = n; push(m, c + Math.hypot(gi - ni, gj - nj)); }
      }
    }
    if (!found) return [[bx, bz]];
    const pts = [];
    for (let n = g; n !== -1 && n !== s; n = from[n]) pts.push([x0 + (n % w) * cell, z0 + ((n / w) | 0) * cell]);
    pts.reverse();
    // string-pull
    const out = [];
    let cx = ax, cz = az;
    for (let i = 0; i < pts.length;) {
      let k = i;
      for (let m = pts.length - 1; m > i; m--) if (this.walkClear(cx, cz, pts[m][0], pts[m][1], 0.26)) { k = m; break; }
      out.push(pts[k]); [cx, cz] = pts[k]; i = k + 1;
    }
    return out.length ? out : [[bx, bz]];
  }
}
