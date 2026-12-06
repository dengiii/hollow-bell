// Fixed-perspective camera system. Every room declares a list of static cameras,
// each owning one or more floor zones. The view cuts when the player leaves the
// active camera's zone (with a small hysteresis margin so cuts never flutter).
import * as THREE from 'three';

const inRect = (r, x, z, m = 0) => x >= r[0] - m && x <= r[2] + m && z >= r[1] - m && z <= r[3] + m;

export class FixedCameraSystem {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(45, 4 / 3, 0.15, 140);
    this.defs = [];
    this.current = null;
    this.overrideDef = null;
    this.shake = 0;
    this.onCut = () => {};
  }

  setRoom(defs, x, z) {
    this.defs = defs;
    this.current = null;
    this.overrideDef = null;
    this.update(x, z, 0);
  }

  pick(x, z) {
    for (const d of this.defs) if (d.zones.some((r) => inRect(r, x, z))) return d;
    let best = this.defs[0], bd = Infinity;
    for (const d of this.defs) {
      for (const r of d.zones) {
        const dx = Math.max(r[0] - x, 0, x - r[2]), dz = Math.max(r[1] - z, 0, z - r[3]);
        const q = dx * dx + dz * dz;
        if (q < bd) { bd = q; best = d; }
      }
    }
    return best;
  }

  update(x, z, dt) {
    if (this.overrideDef) { this._apply(this.overrideDef, dt); return; }
    let next = this.current;
    if (!next || !next.zones.some((r) => inRect(r, x, z, 0.22))) next = this.pick(x, z);
    if (next !== this.current) {
      this.current = next;
      this._apply(next, dt);
      this.onCut(next);
    } else this._apply(next, dt);
  }

  /** Scripted shot used by cutscenes. */
  override(def) {
    this.overrideDef = def;
    this._apply(def, 0);
    this.onCut(def);
  }

  clearOverride() {
    if (!this.overrideDef) return;
    this.overrideDef = null;
    if (this.current) { this._apply(this.current, 0); this.onCut(this.current); }
  }

  _apply(d, dt) {
    if (!d) return;
    const c = this.camera;
    c.position.set(d.pos[0], d.pos[1], d.pos[2]);
    if (d.fov && c.fov !== d.fov) { c.fov = d.fov; c.updateProjectionMatrix(); }
    c.up.set(0, 1, 0);
    c.lookAt(d.look[0], d.look[1], d.look[2]);
    if (d.roll) c.rotateZ(d.roll);
    if (this.shake > 0.001) {
      c.rotateZ((Math.random() - 0.5) * this.shake * 0.05);
      c.rotateX((Math.random() - 0.5) * this.shake * 0.04);
      c.rotateY((Math.random() - 0.5) * this.shake * 0.04);
      this.shake *= Math.exp(-dt * 5);
    }
    c.updateMatrixWorld();
  }

  get active() { return this.overrideDef || this.current; }
}
