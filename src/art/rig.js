// Skeleton, pose blending, two-bone inverse kinematics and the animator.
import * as THREE from 'three';
import { clamp, smooth } from '../core/util.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const _e = new THREE.Euler(), _q = new Q(), _q2 = new Q(), _m = new THREE.Matrix4();
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _pp = new V3(), _M = new V3(), _E = new V3(), _d1 = new V3(), _d2 = new V3();

function basis(dir, hint, out) {
  _a.copy(dir).normalize();
  _c.copy(hint).addScaledVector(_a, -hint.dot(_a));
  if (_c.lengthSq() < 1e-6) { _c.set(0, 1, 0).addScaledVector(_a, -_a.y); if (_c.lengthSq() < 1e-6) _c.set(1, 0, 0).addScaledVector(_a, -_a.x); }
  _c.normalize();
  _b.crossVectors(_c, _a);
  _m.makeBasis(_a, _b, _c);
  return out.setFromRotationMatrix(_m);
}

export class Rig {
  /** defs: [name, parent|null, [x,y,z] rest position in model space] (parents first) */
  constructor(defs, chains = {}) {
    this.defs = defs; this.chainDefs = chains;
    this.names = defs.map((d) => d[0]);
    this.index = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.parent = defs.map((d) => (d[1] ? this.index[d[1]] : -1));
    this.rest = defs.map((d) => new V3(...d[2]));
    this.offset = this.rest.map((p, i) => (this.parent[i] < 0 ? p.clone() : p.clone().sub(this.rest[this.parent[i]])));
    this.bones = this.names.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(this.offset[i]); return b; });
    this.bones.forEach((b, i) => { if (this.parent[i] >= 0) this.bones[this.parent[i]].add(b); });
    this.root = this.bones[0];
    this.mq = this.names.map(() => new Q());
    this.mp = this.names.map(() => new V3());
    this.chains = {};
    for (const [k, c] of Object.entries(chains)) {
      const u = this.index[c.upper], l = this.index[c.lower], e = this.index[c.end];
      const f = new V3(...c.hint);
      const r1 = this.offset[l].clone(), r2 = this.offset[e].clone();
      this.chains[k] = { u, l, e, l1: r1.length(), l2: r2.length(), inv1: basis(r1, f, new Q()).invert(), inv2: basis(r2, f, new Q()).invert() };
    }
  }

  bone(n) { return this.bones[this.index[n]]; }
  restOf(n) { return this.rest[this.index[n]]; }

  fk() {
    for (let i = 0; i < this.bones.length; i++) {
      const p = this.parent[i], b = this.bones[i];
      if (p < 0) { this.mq[i].copy(b.quaternion); this.mp[i].copy(b.position); }
      else { this.mq[i].multiplyQuaternions(this.mq[p], b.quaternion); this.mp[i].copy(b.position).applyQuaternion(this.mq[p]).add(this.mp[p]); }
    }
  }

  /** Analytic two-bone IK in model space. Call after fk(). */
  solve(name, target, pole, endQuat, weight = 1) {
    const c = this.chains[name];
    if (!c || weight <= 0.001) return;
    const A = this.mp[c.u];
    _d.copy(target).sub(A);
    const raw = _d.length() || 1e-4;
    const dist = clamp(raw, Math.abs(c.l1 - c.l2) + 0.002, c.l1 + c.l2 - 0.002);
    _d.multiplyScalar(1 / raw);
    _pp.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_pp.lengthSq() < 1e-6) _pp.set(0, 1, 0).addScaledVector(_d, -_d.y);
    _pp.normalize();
    const cosA = clamp((c.l1 * c.l1 + dist * dist - c.l2 * c.l2) / (2 * c.l1 * dist), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    _M.copy(A).addScaledVector(_d, c.l1 * cosA).addScaledVector(_pp, c.l1 * sinA);
    _E.copy(A).addScaledVector(_d, dist);
    _d1.copy(_M).sub(A); _d2.copy(_E).sub(_M);
    const Q1 = basis(_d1, pole, new Q()).multiply(c.inv1);
    const Q2 = basis(_d2, pole, new Q()).multiply(c.inv2);
    const parentQ = this.parent[c.u] >= 0 ? this.mq[this.parent[c.u]] : _q2.identity();
    const qu = parentQ.clone().invert().multiply(Q1);
    const ql = Q1.clone().invert().multiply(Q2);
    this.bones[c.u].quaternion.slerp(qu, weight);
    this.bones[c.l].quaternion.slerp(ql, weight);
    if (endQuat) this.bones[c.e].quaternion.slerp(_q.copy(Q2).invert().multiply(endQuat), weight);
  }

  /** Create a SkinnedMesh bound to this skeleton. */
  skin(geometry, material) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.add(this.root);
    mesh.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    mesh.bind(this.skeleton);
    mesh.frustumCulled = false;
    return mesh;
  }
}

/** A second body sharing a template's geometry and textures, with its own skeleton. */
export function instanceModel(template) {
  const rig = new Rig(template.rig.defs, template.rig.chainDefs);
  template.mesh.geometry.userData.shared = true;
  const mesh = rig.skin(template.mesh.geometry, template.mesh.material);
  mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  group.scale.copy(template.group.scale);
  return { ...template, rig, mesh, group };
}

export class Pose {
  constructor(rig) {
    this.rig = rig;
    this.q = rig.names.map(() => new Q());
    this.hips = new V3();
    this.ik = {};
    this.scales = {};
    this._pool = {};
  }
  reset() { for (const q of this.q) q.identity(); this.hips.set(0, 0, 0); this.ik = {}; this.scales = {}; return this; }
  r(name, x = 0, y = 0, z = 0) { const i = this.rig.index[name]; if (i !== undefined) this.q[i].setFromEuler(_e.set(x, y, z)); return this; }
  add(name, x = 0, y = 0, z = 0) { const i = this.rig.index[name]; if (i !== undefined) this.q[i].multiply(_q.setFromEuler(_e.set(x, y, z))); return this; }
  setIK(chain, t, p, e = null, w = 1) {
    const s = this._pool[chain] || (this._pool[chain] = { t: new V3(), p: new V3(), q: new Q() });
    s.t.set(t[0], t[1], t[2]); s.p.set(p[0], p[1], p[2]);
    if (e) { s.q.setFromEuler(_e.set(e[0], e[1], e[2])); s.e = s.q; } else s.e = null;
    s.w = w;
    this.ik[chain] = s;
    return this;
  }
  scale(name, x, y = x, z = x) { this.scales[name] = [x, y, z]; return this; }

  /** this = lerp(from, this, t) */
  blendFrom(from, t) {
    for (let i = 0; i < this.q.length; i++) { _q.copy(from.q[i]); this.q[i].copy(_q.slerp(this.q[i], t)); }
    this.hips.lerpVectors(from.hips, this.hips, t);
    const keys = new Set([...Object.keys(this.ik), ...Object.keys(from.ik)]);
    for (const k of keys) {
      const a = from.ik[k], b = this.ik[k];
      if (a && b) {
        b.t.lerpVectors(a.t, b.t, t); b.p.lerpVectors(a.p, b.p, t);
        if (a.e && b.e) { _q.copy(a.e).slerp(b.e, t); b.e.copy(_q); }
        b.w = a.w + (b.w - a.w) * t;
      } else if (b) b.w *= t;
      else this.ik[k] = { t: a.t, p: a.p, e: a.e, w: a.w * (1 - t) };
    }
    for (const k of new Set([...Object.keys(this.scales), ...Object.keys(from.scales)])) {
      const a = from.scales[k] || [1, 1, 1], b = this.scales[k] || [1, 1, 1];
      this.scales[k] = [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * t);
    }
    return this;
  }
}

export class Animator {
  constructor(rig, clips) {
    this.rig = rig;
    this.clips = clips;
    this.pose = new Pose(rig);
    this.old = new Pose(rig);
    this.cur = { name: Object.keys(clips)[0], t: 0, speed: 1, mem: {} };
    this.prev = null;
    this.fade = 1;
    this.fadeDur = 0.2;
    this.layers = [];
    this.scaled = new Set();
    this.params = {};
    if (clips.idle) this.cur.name = 'idle';
  }

  play(name, { fade = 0.18, restart = false, speed = 1 } = {}) {
    if (!this.clips[name]) throw new Error(`No clip "${name}"`);
    if (!restart && this.cur.name === name) { this.cur.speed = speed; return this; }
    this.prev = this.cur;
    this.cur = { name, t: 0, speed, mem: {} };
    this.fadeDur = fade;
    this.fade = fade > 0 ? 0 : 1;
    return this;
  }

  get name() { return this.cur.name; }
  get time() { return this.cur.t; }
  get done() { const c = this.clips[this.cur.name]; return !!c.dur && !c.loop && this.cur.t >= c.dur; }
  get progress() { const c = this.clips[this.cur.name]; return c.dur ? clamp(this.cur.t / c.dur) : 0; }
  seek(t) { this.cur.t = t; this.fade = 1; this.prev = null; }

  /** Additive, time-limited modifier (recoil, flinch...). fn(pose, k 0..1) */
  addLayer(dur, fn) { this.layers.push({ t: 0, dur, fn }); }

  update(dt, params = this.params) {
    this.cur.t += dt * this.cur.speed;
    const c = this.clips[this.cur.name];
    this.pose.reset();
    c.fn(this.pose, c.dur && !c.loop ? Math.min(this.cur.t, c.dur) : this.cur.t, params, this.cur);
    if (this.prev && this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeDur);
      this.prev.t += dt * this.prev.speed;
      const pc = this.clips[this.prev.name];
      this.old.reset();
      pc.fn(this.old, pc.dur && !pc.loop ? Math.min(this.prev.t, pc.dur) : this.prev.t, params, this.prev);
      this.pose.blendFrom(this.old, smooth(this.fade));
    }
    for (const l of this.layers) { l.t += dt; l.fn(this.pose, clamp(l.t / l.dur)); }
    this.layers = this.layers.filter((l) => l.t < l.dur);
    this.apply(this.pose);
  }

  apply(pose) {
    const rig = this.rig;
    for (let i = 0; i < rig.bones.length; i++) rig.bones[i].quaternion.copy(pose.q[i]);
    const hi = rig.index.hips;
    if (hi !== undefined) rig.bones[hi].position.copy(rig.offset[hi]).add(pose.hips);
    for (const n of this.scaled) if (!pose.scales[n]) rig.bone(n)?.scale.set(1, 1, 1);
    this.scaled.clear();
    for (const [n, s] of Object.entries(pose.scales)) { const b = rig.bone(n); if (b) { b.scale.set(s[0], s[1], s[2]); this.scaled.add(n); } }
    rig.fk();
    for (const [k, s] of Object.entries(pose.ik)) rig.solve(k, s.t, s.p, s.e, s.w);
  }
}
