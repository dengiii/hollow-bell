// Real-time effects drawn over the cached background: blood, muzzle fire, ejected
// brass, weather, item glints, blob shadows and boss telegraphs.
import * as THREE from 'three';
import { decalTexture } from './textures.js';
import { clamp, TAU } from '../core/util.js';

let shadowMat = null;
export function blobShadow(rx = 0.34, rz = rx) {
  shadowMat ||= new THREE.MeshBasicMaterial({ map: decalTexture('shadow'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shadowMat);
  m.rotation.x = -Math.PI / 2; m.scale.set(rx, rz, 1); m.renderOrder = 1;
  return m;
}

export function decalMesh(kind, size, { seed = 1, opacity = 1, color = 0xffffff, additive = false } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: decalTexture(kind, seed), transparent: true, opacity, color, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  m.rotation.x = -Math.PI / 2; m.scale.setScalar(size); m.renderOrder = 2;
  return m;
}

/** Twinkle that marks something worth picking up. */
export function glint() {
  const m = new THREE.SpriteMaterial({ map: decalTexture('glow'), color: 0xcfe6ff, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending });
  const s = new THREE.Sprite(m);
  const phase = Math.random() * 10;
  s.userData.update = (t) => {
    const k = Math.pow(Math.max(0, Math.sin((t + phase) * 2.3)), 14);
    s.scale.setScalar(0.03 + k * 0.2); m.opacity = k * 0.9;
    m.rotation = t * 0.7;
  };
  s.scale.setScalar(0.03);
  return s;
}

export class Rain {
  constructor(bounds, count = 700, { y = 8, wind = -0.9, color = 0x8ea6c8 } = {}) {
    this.b = bounds; this.y = y; this.wind = wind;
    this.n = count;
    this.pos = new Float32Array(count * 6);
    this.v = new Float32Array(count);
    for (let i = 0; i < count; i++) { this._spawn(i, Math.random() * y); this.v[i] = 8 + Math.random() * 4; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.24, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.splashes = [];
    const sg = new THREE.RingGeometry(0.7, 1, 8);
    sg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
      m.userData.t = Math.random();
      this.splashes.push(m); this.mesh.add(m);
    }
  }
  _spawn(i, y) {
    const [x0, z0, x1, z1] = this.b;
    const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0), p = this.pos, o = i * 6;
    p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = x - this.wind * 0.035; p[o + 4] = y + 0.34; p[o + 5] = z;
  }
  update(dt) {
    const p = this.pos;
    for (let i = 0; i < this.n; i++) {
      const o = i * 6, dy = this.v[i] * dt, dx = this.wind * dt;
      p[o + 1] -= dy; p[o + 4] -= dy; p[o] += dx; p[o + 3] += dx;
      if (p[o + 1] < 0) this._spawn(i, this.y * (0.7 + Math.random() * 0.3));
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    const [x0, z0, x1, z1] = this.b;
    for (const s of this.splashes) {
      s.userData.t += dt * 3.2;
      if (s.userData.t > 1) { s.userData.t = Math.random() * 0.2; s.position.set(x0 + Math.random() * (x1 - x0), 0.015, z0 + Math.random() * (z1 - z0)); }
      s.scale.setScalar(0.015 + s.userData.t * 0.07); s.material.opacity = (1 - s.userData.t) * 0.34;
    }
  }
}

const _v = new THREE.Vector3();

/** Pooled gameplay effects. One instance is re-parented into whichever room is live. */
export class Effects {
  constructor() {
    this.group = new THREE.Group();
    this.live = [];
    this.pools = [];
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.dropGeo = box;
    this.mats = {
      blood: new THREE.MeshBasicMaterial({ color: 0x3e0402 }), blood2: new THREE.MeshBasicMaterial({ color: 0x230201 }),
      ichor: new THREE.MeshBasicMaterial({ color: 0x1c2606 }), spark: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.9, 0.6) }),
      brass: new THREE.MeshLambertMaterial({ color: 0xc09040 }), hull: new THREE.MeshLambertMaterial({ color: 0x8c1a10 }),
      debris: new THREE.MeshLambertMaterial({ color: 0x59544a }), glass: new THREE.MeshBasicMaterial({ color: 0x9ab6c8, transparent: true, opacity: 0.65 }),
      smoke: new THREE.SpriteMaterial({ map: decalTexture('glow'), color: 0x777270, transparent: true, opacity: 0.35, depthWrite: false }),
    };
    this.flashMat = new THREE.SpriteMaterial({ map: decalTexture('glow'), color: new THREE.Color(3.2, 2.2, 0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sg = new THREE.ConeGeometry(0.5, 1, 6, 1, true);
    sg.translate(0, 0.5, 0); sg.rotateX(Math.PI / 2);
    this.tongueGeo = sg;
    this.tongueMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.7, 0.35), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.light = { pos: [0, 0, 0], radius: 0, color: [0, 0, 0], t: 0 };
    this.shake = 0;
  }

  clear() {
    for (const p of this.live) this.group.remove(p.o);
    for (const p of this.pools) { this.group.remove(p.o); p.o.material.dispose(); }
    this.live = []; this.pools = []; this.light.t = 0;
  }

  _add(o, life, step) { this.group.add(o); this.live.push({ o, life, t: 0, step }); return o; }

  _particle(pos, vel, size, mat, life, { gravity = 9, floor = 0.012, stick = true, spin = 0 } = {}) {
    const m = new THREE.Mesh(this.dropGeo, mat);
    m.position.copy(pos); m.scale.set(size[0], size[1], size[2]);
    const v = vel.clone();
    this._add(m, life, (dt) => {
      if (m.position.y <= floor && stick) { m.position.y = floor; if (!m.userData.landed) { m.userData.landed = true; if (mat === this.mats.blood || mat === this.mats.blood2 || mat === this.mats.ichor) m.scale.set(size[0] * 2.2, 0.004, size[2] * 2.2); else m.rotation.x = Math.PI / 2; } return; }
      v.y -= gravity * dt;
      m.position.addScaledVector(v, dt);
      if (spin) { m.rotation.x += spin * dt; m.rotation.z += spin * 0.7 * dt; }
    });
    return m;
  }

  /** dir: horizontal direction of the impact. */
  blood(pos, dir, n = 14, kind = 'blood') {
    const mat = kind === 'ichor' ? this.mats.ichor : this.mats.blood;
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(dir.x * (0.4 + Math.random() * 2) + (Math.random() - 0.5) * 1.8, Math.random() * 2.2 - 0.2, dir.z * (0.4 + Math.random() * 2) + (Math.random() - 0.5) * 1.8);
      const s = 0.012 + Math.random() * 0.026;
      this._particle(pos, v, [s, s, s], kind === 'ichor' ? mat : Math.random() < 0.5 ? mat : this.mats.blood2, 2.4 + Math.random() * 2);
    }
  }

  burstHead(pos, dir) {
    this.blood(pos, dir, 46);
    for (let i = 0; i < 9; i++) this._particle(pos, new THREE.Vector3((Math.random() - 0.5) * 3.4, Math.random() * 3.2, (Math.random() - 0.5) * 3.4), [0.045, 0.035, 0.04], this.mats.blood2, 8, { spin: 9 });
  }

  /** Slowly spreading stain beneath a body. */
  pool(x, z, size = 1.5, { y = 0, seed = 1 + Math.floor(Math.random() * 6), grow = 7, ichor = false } = {}) {
    const m = decalMesh('pool', 0.05, { seed, color: ichor ? 0x5a7028 : 0xffffff });
    m.position.set(x, y + 0.011 + this.pools.length * 0.0004, z); m.rotation.z = Math.random() * TAU;
    this.group.add(m);
    this.pools.push({ o: m, t: 0, grow, size });
    if (this.pools.length > 26) { const p = this.pools.shift(); this.group.remove(p.o); p.o.material.dispose(); }
  }

  muzzle(pos, dir, kind) {
    const big = kind === 'shotgun' ? 1.65 : kind === 'magnum' ? 1.4 : 1;
    const s = new THREE.Sprite(this.flashMat);
    s.position.copy(pos).addScaledVector(dir, 0.05); s.scale.setScalar(0.34 * big);
    this._add(s, 0.06, () => {});
    for (let i = 0; i < (kind === 'shotgun' ? 5 : 3); i++) {
      const c = new THREE.Mesh(this.tongueGeo, this.tongueMat);
      c.position.copy(pos);
      _v.copy(dir).add(new THREE.Vector3((Math.random() - 0.5) * (i ? 0.8 : 0), (Math.random() - 0.5) * (i ? 0.8 : 0), (Math.random() - 0.5) * (i ? 0.8 : 0))).normalize();
      c.lookAt(_v.add(c.position));
      c.scale.set(0.06 * big, 0.06 * big, (i ? 0.12 : 0.28) * big);
      this._add(c, 0.055, () => {});
    }
    this.light = { pos: [pos.x + dir.x * 0.3, pos.y, pos.z + dir.z * 0.3], radius: 7 * big, color: [1.0 * big, 0.62 * big, 0.25 * big], t: 0.09 };
    this.smoke(pos.clone().addScaledVector(dir, 0.15), 3);
  }

  smoke(pos, n = 3, { rise = 0.4, size = 0.16, life = 0.9 } = {}) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(this.mats.smoke);
      s.position.copy(pos);
      const v = new THREE.Vector3((Math.random() - 0.5) * 0.35, rise * (0.4 + Math.random()), (Math.random() - 0.5) * 0.35);
      const s0 = size * (0.5 + Math.random());
      this._add(s, life * (0.6 + Math.random() * 0.8), (dt, k) => { s.position.addScaledVector(v, dt); s.scale.setScalar(s0 * (0.5 + k * 2.2) * (1 - k * k)); });
    }
  }

  casing(pos, yaw, shell = false) {
    const v = new THREE.Vector3(-Math.cos(yaw) * 1.5 + (Math.random() - 0.5) * 0.4, 1.7, Math.sin(yaw) * 1.5 + (Math.random() - 0.5) * 0.4);
    this._particle(pos, v, shell ? [0.026, 0.026, 0.065] : [0.012, 0.012, 0.028], shell ? this.mats.hull : this.mats.brass, 9, { spin: 14 });
  }

  sparks(pos, n = 10) {
    for (let i = 0; i < n; i++) this._particle(pos, new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3), [0.012, 0.012, 0.03], this.mats.spark, 0.25 + Math.random() * 0.3, { stick: false, spin: 20 });
  }

  debris(x, z, n = 16, y = 0.1) {
    for (let i = 0; i < n; i++) { const s = 0.04 + Math.random() * 0.1; this._particle(new THREE.Vector3(x + (Math.random() - 0.5) * 0.7, y, z + (Math.random() - 0.5) * 0.7), new THREE.Vector3((Math.random() - 0.5) * 4, 1 + Math.random() * 3.4, (Math.random() - 0.5) * 4), [s, s * 0.7, s], this.mats.debris, 5 + Math.random() * 3, { spin: 7 }); }
  }

  glass(pos, dir, n = 30) {
    for (let i = 0; i < n; i++) this._particle(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.9, 0)), new THREE.Vector3(dir.x * Math.random() * 3 + (Math.random() - 0.5), Math.random() * 1.5, dir.z * Math.random() * 3 + (Math.random() - 0.5)), [0.05 * Math.random() + 0.01, 0.006, 0.07 * Math.random() + 0.01], this.mats.glass, 14, { spin: 8 });
  }

  /** Expanding shockwave on the floor. */
  ring(x, z, radius, dur = 0.5, color = 0xd8c8a0) {
    const g = new THREE.RingGeometry(0.82, 1, 40); g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, 0.05, z);
    this._add(m, dur, (dt, k) => { m.scale.setScalar(0.2 + k * radius); mat.opacity = (1 - k) * 0.8; });
  }

  /** Warning disc that fills until the blow lands. */
  marker(x, z, radius, dur) {
    const g = new THREE.Group();
    const outer = new THREE.RingGeometry(0.9, 1, 32); outer.rotateX(-Math.PI / 2);
    const inner = new THREE.CircleGeometry(1, 32); inner.rotateX(-Math.PI / 2);
    const mo = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.12, 0.05), transparent: true, opacity: 0.8, depthWrite: false });
    const mi = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.05, 0.02), transparent: true, opacity: 0.28, depthWrite: false });
    const a = new THREE.Mesh(outer, mo), b = new THREE.Mesh(inner, mi);
    g.add(a, b); g.position.set(x, 0.035, z); g.scale.setScalar(radius);
    this._add(g, dur, (dt, k) => { b.scale.setScalar(Math.max(0.01, k)); mo.opacity = 0.45 + 0.4 * Math.sin(k * k * 46); });
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.t += dt;
      if (p.t >= p.life) { this.group.remove(p.o); this.live.splice(i, 1); continue; }
      p.step(dt, p.t / p.life);
    }
    for (const p of this.pools) { if (p.t < p.grow) { p.t += dt; p.o.scale.setScalar(0.12 + p.size * Math.sqrt(clamp(p.t / p.grow))); } }
    if (this.light.t > 0) this.light.t -= dt;
  }
}
