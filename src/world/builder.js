// Room authoring API. A room is declared as architecture, a fixed light rig, a set
// of camera setups with floor zones, collision, and gameplay hooks. Everything
// static is added under `staticRoot` (captured into the cached background);
// anything that moves or can disappear lives under `dynamicRoot`.
import * as THREE from 'three';
import * as P from '../art/props.js';
import { CollisionWorld } from '../engine/physics.js';
import { decalMesh, glint } from '../art/fx.js';
import { buildItem } from '../art/items3d.js';
import { hollowInstance } from '../art/characters/people.js';
import { hollowClips } from '../art/anim/human.js';
import { Animator } from '../art/rig.js';
import { clamp, rng } from '../core/util.js';

export const LAMPS = 4;

export class Room {
  constructor(def, game) {
    this.def = def; this.id = def.id; this.name = def.name; this.game = game;
    this.scene = new THREE.Scene();
    this.staticRoot = new THREE.Group();
    this.dynamicRoot = new THREE.Group();
    this.scene.add(this.staticRoot, this.dynamicRoot);
    this.collision = new CollisionWorld();
    this.cameras = []; this.entries = {}; this.doors = []; this.interacts = []; this.triggers = [];
    this.enemyDefs = []; this.updaters = []; this.flickers = []; this.groups = {}; this.ramps = []; this.dyn = {};
    this.background = new THREE.Color(0x000000);
    this.flash = [0, 0, 0];
    this.fxLights = [];
    this.safe = !!def.safe;
    this.ambience = def.ambience;
    this.music = def.music ?? null;
    this.surfaceName = 'stone';
    this.surfaces = [];

    // The light rig is identical in every room so shader programs are shared.
    this.hemiL = new THREE.HemisphereLight(0x6a7488, 0x1c1710, 1.0);
    this.sunL = new THREE.DirectionalLight(0xffffff, 0);
    this.sunL.castShadow = true;
    this.sunL.shadow.mapSize.set(1536, 1536);
    this.sunL.shadow.bias = -0.0006; this.sunL.shadow.normalBias = 0.035; this.sunL.shadow.radius = 3;
    this.lamps = Array.from({ length: LAMPS }, () => new THREE.PointLight(0xffffff, 0, 8, 1.5));
    this.flashL = new THREE.PointLight(0xffa850, 0, 9, 1.6);
    this.scene.add(this.hemiL, this.sunL, this.sunL.target, ...this.lamps, this.flashL);
    this.nLamp = 0;

    def.build(this, game);
    this._staticShadows();
  }

  _staticShadows() { this.staticRoot.updateMatrixWorld(true); }

  // ------------------------------------------------------------------ lights
  hemi(sky, ground, intensity) { this.hemiL.color.set(sky); this.hemiL.groundColor.set(ground); this.hemiL.intensity = intensity; }

  sun(color, intensity, pos, target = [0, 0, 0], size = 10) {
    const s = this.sunL;
    s.color.set(color); s.intensity = intensity; s.position.set(...pos); s.target.position.set(...target);
    const c = s.shadow.camera;
    c.left = c.bottom = -size; c.right = c.top = size; c.near = 0.5; c.far = 60; c.updateProjectionMatrix();
  }

  lamp(x, y, z, color, intensity, distance = 8) {
    if (this.nLamp >= LAMPS) throw new Error(`${this.id}: too many lamps`);
    const l = this.lamps[this.nLamp++];
    l.position.set(x, y, z); l.color.set(color); l.intensity = intensity; l.distance = distance;
    return l;
  }

  /** Animated light applied to the cached background and, optionally, a real lamp. */
  flicker({ pos, radius = 4, color = [0.5, 0.35, 0.15], speed = 11, amp = 0.8, base = 0.15, modulate = false, lamp = null, when = null }) {
    this.flickers.push({ pos, radius, color, speed, amp, base, modulate, lamp, lampI: lamp?.intensity, seed: this.flickers.length * 7.3, when });
  }

  // ------------------------------------------------------------ architecture
  area(x0, z0, x1, z1) { this.collision.area([x0, z0, x1, z1]); }
  solid(x, z, w, d, rot = 0, opts = {}) { return this.collision.box(x, z, w, d, rot, opts); }
  circle(x, z, r, opts = {}) { return this.collision.circle(x, z, r, opts); }

  group(name) {
    if (!name) return this.staticRoot;
    if (!this.groups[name]) { this.groups[name] = new THREE.Group(); this.groups[name].name = name; this.staticRoot.add(this.groups[name]); }
    return this.groups[name];
  }

  _plane(points, uvs, matName, group, { receive = true } = {}) {
    // points: 4 corners counter-clockwise seen from the visible side
    const g = new THREE.BufferGeometry();
    const [a, b, c, d] = points, pos = [...a, ...b, ...c, ...a, ...c, ...d], uv = [...uvs[0], ...uvs[1], ...uvs[2], ...uvs[0], ...uvs[2], ...uvs[3]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, typeof matName === 'string' ? P.mat(matName) : matName);
    m.receiveShadow = receive;
    this.group(group).add(m);
    return m;
  }

  floor(x0, z0, x1, z1, matName, { y = 0, surface = null, group = null } = {}) {
    const k = P.texScale(matName);
    this._plane([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [[x0 * k, -z1 * k], [x1 * k, -z1 * k], [x1 * k, -z0 * k], [x0 * k, -z0 * k]], matName, group);
    if (surface) this.surfaces.push({ r: [x0, z0, x1, z1], surface });
  }

  /** One-sided wall from a to b; walls listed clockwise (seen from above) face inward. */
  wall(group, ax, az, bx, bz, h, matName, { wains = null, wh = 1.05, trim = 'darkwood', y0 = 0, cornice = true } = {}) {
    const len = Math.hypot(bx - ax, bz - az), k = P.texScale(matName);
    const quad = (lo, hi, m, off) => {
      const nx = -(bz - az) / len, nz = (bx - ax) / len, s = P.texScale(m);
      this._plane([[ax + nx * off, lo, az + nz * off], [bx + nx * off, lo, bz + nz * off], [bx + nx * off, hi, bz + nz * off], [ax + nx * off, hi, az + nz * off]], [[0, lo * s], [len * s, lo * s], [len * s, hi * s], [0, hi * s]], m, group);
    };
    quad(y0, y0 + h, matName, 0);
    if (wains) quad(y0, y0 + wh, wains, 0.012);
    if (trim) {
      const kit = new P.Kit(), ang = Math.atan2(-(bz - az), bx - ax), nx = -(bz - az) / len, nz = (bx - ax) / len;
      const strip = (y, hh, d) => kit.add(trim, P.box((ax + bx) / 2 + nx * d * 0.5, y, (az + bz) / 2 + nz * d * 0.5, len, hh, d, { ry: ang, b: Math.min(0.016, d * 0.4) }));
      strip(y0 + 0.07, 0.14, 0.045);
      if (wains) strip(y0 + wh + 0.02, 0.065, 0.06);
      if (cornice) { strip(y0 + h - 0.07, 0.14, 0.1); strip(y0 + h - 0.18, 0.05, 0.06); }
      const t = kit.build({ cast: false });
      this.group(group).add(t);
    }
    void k;
  }

  /** Rectangular room with named walls n, e, s, w. */
  shell(x0, z0, x1, z1, h, { wall, wains = null, floor, surface = 'stone', trim = 'darkwood', skip = [], wh, cornice } = {}) {
    if (floor) this.floor(x0, z0, x1, z1, floor, { surface });
    this.surfaceName = surface;
    const o = { wains, trim, ...(wh ? { wh } : {}), ...(cornice === false ? { cornice } : {}) };
    if (!skip.includes('n')) this.wall('n', x0, z0, x1, z0, h, wall, o);
    if (!skip.includes('e')) this.wall('e', x1, z0, x1, z1, h, wall, o);
    if (!skip.includes('s')) this.wall('s', x1, z1, x0, z1, h, wall, o);
    if (!skip.includes('w')) this.wall('w', x0, z1, x0, z0, h, wall, o);
  }

  surfaceAt(x, z) {
    for (let i = this.surfaces.length - 1; i >= 0; i--) { const { r, surface } = this.surfaces[i]; if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return surface; }
    return this.surfaceName;
  }

  ramp(x0, z0, x1, z1, h0, h1, axis = 'z') { this.ramps.push({ r: [x0, z0, x1, z1], h0, h1, axis }); }

  heightAt(x, z) {
    let y = 0;
    for (const { r, h0, h1, axis } of this.ramps) {
      if (x < r[0] || x > r[2] || z < r[1] || z > r[3]) continue;
      const t = axis === 'z' ? (z - r[1]) / (r[3] - r[1]) : (x - r[0]) / (r[2] - r[0]);
      y = Math.max(y, h0 + (h1 - h0) * clamp(t));
    }
    return y;
  }

  /** Place a prop. opts: solid:[w,d] | circle:r, sight, group, dynamic, y */
  put(obj, x, y, z, ry = 0, opts = {}) {
    obj.position.set(x, y, z);
    obj.rotation.y = ry;
    if (opts.dynamic) this.dynamicRoot.add(obj); else this.group(opts.group).add(obj);
    if (opts.solid) this.solid(x + (opts.offset?.[0] || 0), z + (opts.offset?.[1] || 0), opts.solid[0], opts.solid[1], ry, { sight: opts.sight, id: opts.id });
    if (opts.circle) this.circle(x, z, opts.circle, { sight: opts.sight, id: opts.id });
    return obj;
  }

  decal(kind, x, z, size, { rot = null, seed = 1, opacity = 1, y = 0.006 } = {}) {
    const m = decalMesh(kind, size, { seed, opacity });
    m.position.set(x, y + (seed % 7) * 0.0004, z); m.rotation.z = rot ?? seed * 1.7;
    this.staticRoot.add(m);
    return m;
  }

  wallDecal(kind, x, y, z, ry, size, { seed = 1, opacity = 1, group = null } = {}) {
    const m = decalMesh(kind, size, { seed, opacity });
    m.rotation.set(0, ry, 0);
    m.position.set(x + Math.sin(ry) * 0.02, y, z + Math.cos(ry) * 0.02);
    this.group(group).add(m);
    return m;
  }

  /** Scatter of grime so floors never read as clean tiling. */
  grime(n, x0, z0, x1, z1, seed = 5) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) this.decal('grime', R.range(x0, x1), R.range(z0, z1), R.range(0.6, 2.0), { seed: R.int(1, 6), opacity: R.range(0.14, 0.38), y: 0.004 });
  }

  // ------------------------------------------------------------------ camera
  cam(pos, look, zones, { fov = 50, hide = [], roll = 0, name = null } = {}) {
    const z = Array.isArray(zones[0]) ? zones : [zones];
    const c = { pos, look, zones: z, fov, hide, roll, name: name || `${this.id}.${this.cameras.length}` };
    this.cameras.push(c);
    return c;
  }

  applyCut(def) {
    for (const [name, g] of Object.entries(this.groups)) g.visible = !def?.hide?.includes(name);
  }

  entry(name, x, z, yaw) { this.entries[name] = { x, z, yaw }; }

  // ---------------------------------------------------------------- gameplay
  /** ry points from the door into the room. */
  door({ key, x, z, ry, kind = 'wood', w, h, to, entry, lock = null, label = null, group = null, y = 0, reader = null, model = true, radius = 0.85, hinge, text = null }) {
    const dims = { wood: [1.15, 2.35], double: [1.9, 2.5], grand: [2.4, 3.2], metal: [1.15, 2.3], gate: [2.3, 2.8], shutter: [1.6, 2.4] }[kind];
    const d = { key, x, z, ry, kind, w: w ?? dims[0], h: h ?? dims[1], to, entry, lock, label, y, radius, text };
    if (model) {
      const obj = P.door(kind, d.w, d.h, { label, reader, hinge });
      d.obj = this.put(obj, x + Math.sin(ry) * 0.09, y, z + Math.cos(ry) * 0.09, ry, { group });
    }
    d.px = x + Math.sin(ry) * 0.55; d.pz = z + Math.cos(ry) * 0.55;
    this.doors.push(d);
    return d;
  }

  interact({ key, x, z, y = 1, r = 0.9, run, when = null, label = null }) {
    const it = { key, x, z, y, r, run, when, label };
    this.interacts.push(it);
    return it;
  }

  trigger({ key, rect, once = true, run, when = null }) { this.triggers.push({ key, rect, once, run, when, inside: false }); }

  taken(key) { return !!this.game.state.taken[`${this.id}:${key}`]; }

  /** A pickup lying in the world. */
  item({ key, id, qty = 1, x, y = 0.02, z, ry = 0, when = null, r = 0.85, scale = 1.7, tilt = null, onTake = null }) {
    if (this.taken(key)) return null;
    const model = buildItem(id);
    const holder = new THREE.Group();
    model.scale.setScalar(scale);
    const size = model.userData.size;
    const flat = tilt ?? (/^(pistol|shotgun|magnum|knife)$/.test(id) ? [0, 0, Math.PI / 2] : /key[WBL]|map|keycard|seal/.test(id) ? [-Math.PI / 2, 0, 0] : [0, 0, 0]);
    model.rotation.set(flat[0], flat[1], flat[2]);
    const flatH = /^(pistol|shotgun|magnum|knife)$/.test(id) ? size.x : /key[WBL]|map|keycard|seal/.test(id) ? size.z : size.y;
    model.position.y = (flatH * scale) / 2;
    const spark = glint(); spark.position.y = flatH * scale + 0.09;
    holder.add(model, spark);
    holder.position.set(x, y, z); holder.rotation.y = ry;
    this.dynamicRoot.add(holder);
    const it = { key, id, qty, x, y, z, holder, r, when, onTake, type: 'item', spark };
    it.interact = this.interact({ key: `item:${key}`, x, z, y, r, when: () => !it.gone && (!when || when()), run: (g) => g.pickup(this, it) });
    this.updaters.push((dt, t) => { spark.userData.update(t); holder.visible = !it.gone && (!when || when()); });
    return it;
  }

  /** A readable document. */
  file({ key, doc, x, y = 0.02, z, ry = 0, model = 'document', scale = 1.7, r = 0.85, when = null, flat = true }) {
    if (this.taken(key)) return null;
    const m = buildItem(model);
    m.scale.setScalar(scale);
    const holder = new THREE.Group();
    if (flat) { m.rotation.x = -Math.PI / 2; m.position.y = 0.006; } else m.position.y = (m.userData.size.y * scale) / 2;
    const spark = glint(); spark.position.y = 0.1;
    holder.add(m, spark); holder.position.set(x, y, z); holder.rotation.y = ry;
    this.dynamicRoot.add(holder);
    const it = { key, doc, holder };
    this.interact({ key: `file:${key}`, x, z, y, r, when: () => !it.gone && (!when || when()), run: (g) => g.takeFile(this, it) });
    this.updaters.push((dt, t) => { spark.userData.update(t + 3); holder.visible = !it.gone && (!when || when()); });
    return it;
  }

  /** A body that is only scenery: posed once and baked into the background. */
  corpse(kind, seed, x, z, yaw, { clip = 'corpse', y = 0, pool = 1.4, group = null } = {}) {
    const model = hollowInstance(kind, seed);
    const anim = new Animator(model.rig, hollowClips(model.rig));
    anim.play(clip, { fade: 0 });
    anim.seek(12);
    anim.update(0, { phase: 0, variant: seed % 3, seed, hitSide: 1 });
    model.group.position.set(x, y, z); model.group.rotation.y = yaw;
    model.mesh.castShadow = true; model.mesh.receiveShadow = true;
    this.group(group).add(model.group);
    if (pool) this.decal('pool', x + Math.sin(yaw) * 0.35, z + Math.cos(yaw) * 0.35, pool, { seed: 1 + (seed % 5), y: y + 0.008 });
    return model;
  }

  enemy(def) { this.enemyDefs.push(def); }

  update(fn) { this.updaters.push(fn); }

  tick(dt, t) {
    for (const u of this.updaters) u(dt, t);
    this.fxLights.length = 0;
    for (const f of this.flickers) {
      let k = f.base;
      if (!f.when || f.when()) {
        const s = t * f.speed + f.seed;
        k += f.amp * Math.max(0, Math.sin(s) * Math.sin(s * 2.31 + 1) * Math.sin(s * 0.47) + 0.18 * Math.sin(s * 5.1));
      } else k = 0;
      this.fxLights.push({ pos: f.pos, radius: f.radius, color: [f.color[0] * k, f.color[1] * k, f.color[2] * k], modulate: f.modulate });
      if (f.lamp) f.lamp.intensity = f.lampI * (0.65 + k);
    }
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o.isSkinnedMesh) o.skeleton.dispose();
      if (o.isMesh || o.isLine || o.isPoints) { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }
    });
    this.sunL.shadow.dispose();
  }
}
