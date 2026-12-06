// Anything with a body: position on the floor, facing, a skeleton animator, a blob
// shadow, procedural gait phase and scripted walking used by cutscenes.
import * as THREE from 'three';
import { Animator } from '../art/rig.js';
import { blobShadow } from '../art/fx.js';
import { cadence } from '../art/anim/human.js';
import { yawTo, turnToward, dist2d } from '../core/util.js';

export class Actor {
  constructor(model, clips, { radius = 0.3, shadow = 0.36 } = {}) {
    this.model = model;
    this.anim = new Animator(model.rig, clips);
    this.group = new THREE.Group();
    this.group.add(model.group);
    this.shadow = blobShadow(shadow);
    this.shadow.position.y = 0.014;
    this.group.add(this.shadow);
    model.mesh.receiveShadow = true;
    for (const b of model.rig.bones) b.scale.set(1, 1, 1);
    this.x = 0; this.z = 0; this.yaw = 0; this.yOffset = 0;
    this.radius = radius;
    this.phase = 0;
    this.params = { phase: 0, pitch: 0 };
    this.mover = null;
    this.room = null;
    this._v = new THREE.Vector3();
  }

  enter(room) { this.room = room; room.dynamicRoot.add(this.group); this.sync(); }
  leave() { this.group.removeFromParent(); this.room = null; }

  place(x, z, yaw = this.yaw) { this.x = x; this.z = z; this.yaw = yaw; this.sync(); }

  get y() { return (this.room ? this.room.heightAt(this.x, this.z) : 0) + this.yOffset; }

  sync() { this.group.position.set(this.x, this.y, this.z); this.group.rotation.y = this.yaw; }

  play(name, opts) { this.anim.play(name, opts); }

  animate(dt) { this.sync(); this.anim.update(dt, this.params); }

  /** Advance the gait cycle; `freq` in cycles per second. Returns true on a footfall. */
  stride(freq, dt) {
    const before = Math.floor(this.phase * 2);
    this.phase += freq * dt;
    this.params.phase = this.phase - Math.floor(this.phase);
    return Math.floor(this.phase * 2) !== before;
  }

  /** Try to move on the floor plane, sliding along collision. */
  slide(dx, dz, r = this.radius) {
    const res = this.room.collision.resolve(this.x + dx, this.z + dz, r);
    const moved = Math.hypot(res.x - this.x, res.z - this.z);
    this.x = res.x; this.z = res.z;
    return { hit: res.hit, moved };
  }

  face(x, z, rate = Infinity, dt = 0) {
    const want = yawTo(this.x, this.z, x, z);
    this.yaw = rate === Infinity ? want : turnToward(this.yaw, want, rate * dt);
    return want;
  }

  distTo(o) { return dist2d(this.x, this.z, o.x, o.z); }

  /** Scripted walk used by the director. */
  walkTo(x, z, speed = 1.15, clip = 'walk', gait = 'walk') {
    return new Promise((resolve) => { this.mover = { x, z, speed, clip, gait, resolve }; this.play(clip); });
  }

  finishWalk(teleport = false) {
    const m = this.mover;
    if (!m) return;
    this.mover = null;
    if (teleport) { this.x = m.x; this.z = m.z; this.sync(); }
    this.play('idle');
    m.resolve();
  }

  updateMover(dt) {
    const m = this.mover;
    if (!m) return;
    const d = dist2d(this.x, this.z, m.x, m.z), step = m.speed * dt;
    this.face(m.x, m.z, 7, dt);
    if (d <= step) { this.x = m.x; this.z = m.z; this.finishWalk(); return; }
    this.x += ((m.x - this.x) / d) * step; this.z += ((m.z - this.z) / d) * step;
    if (this.stride(cadence(m.gait, m.speed), dt)) this.onStep?.();
  }

  /** World position of a bone (after the last animate). */
  bonePos(name, out = new THREE.Vector3()) {
    const b = this.model.rig.bone(name);
    if (!b) return out.set(this.x, this.y + 1, this.z);
    this.group.updateMatrixWorld(true);
    return out.setFromMatrixPosition(b.matrixWorld);
  }
}
