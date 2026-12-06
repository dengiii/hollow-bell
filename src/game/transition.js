// The door walk: a short first-person shot of the door opening, hiding the room
// swap. Built from the same kit as the in-room doors, with the leaf on a hinge.
import * as THREE from 'three';
import * as P from '../art/props.js';
import { smooth, clamp } from '../core/util.js';

function buildRig(kind, w, h) {
  const frameMat = kind === 'metal' || kind === 'gate' ? 'darkmetal' : 'darkwood';
  const fk = new P.Kit();
  fk.add(frameMat, P.box(-w / 2 - 0.07, h / 2 + 0.04, 0, 0.14, h + 0.08, 0.2), P.box(w / 2 + 0.07, h / 2 + 0.04, 0, 0.14, h + 0.08, 0.2), P.box(0, h + 0.1, 0, w + 0.34, 0.15, 0.24), P.box(0, h + 0.2, 0.01, w + 0.44, 0.06, 0.28));
  const frame = fk.build();
  const leaves = [];
  const leaf = (lw, side) => {
    const k = new P.Kit(), mat = kind === 'metal' ? 'greenmetal' : kind === 'grand' ? 'darkwood' : 'wood';
    if (kind === 'gate') {
      for (let i = 0; i <= 5; i++) { const x = side * (0.04 + (i * (lw - 0.08)) / 5); k.add('iron', P.rod([x, 0.02, 0], [x, h - 0.08, 0], 0.021)); }
      for (const y of [0.16, 1.05, h - 0.3]) k.add('iron', P.box(side * lw / 2, y, 0, lw, 0.07, 0.06));
    } else {
      k.add(mat, P.box(side * lw / 2, h / 2, -0.015, lw - 0.012, h - 0.01, 0.07));
      if (kind === 'wood' || kind === 'grand') for (const [y, ph] of [[h * 0.2, h * 0.26], [h * 0.52, h * 0.28], [h * 0.82, h * 0.2]]) k.add('darkwood', P.box(side * lw / 2, y, 0.03, lw * 0.7, ph, 0.025, { b: 0.01 }));
      if (kind === 'metal') for (const y of [0.18, h * 0.5, h - 0.18]) k.add('darkmetal', P.box(side * lw / 2, y, 0.03, lw * 0.9, 0.09, 0.02));
      k.add('brass', P.ball(side * (lw - 0.11), 1.05, 0.08, 0.034));
    }
    return k.build();
  };
  const group = new THREE.Group();
  group.add(frame);
  const two = kind === 'double' || kind === 'grand' || kind === 'gate';
  const lw = two ? w / 2 : w;
  const mount = (hingeX, side, sign) => { const pivot = new THREE.Group(); pivot.position.x = hingeX; pivot.add(leaf(lw, side)); group.add(pivot); leaves.push({ pivot, sign }); };
  if (two) { mount(-w / 2, 1, -1); mount(w / 2, -1, 1); } else mount(-w / 2, 1, -1);
  return { group, leaves };
}

export class DoorWalk {
  constructor(game, door, onBlack) {
    this.game = game;
    this.door = door;
    this.onBlack = onBlack;
    this.t = 0;
    this.dur = 2.1;
    this.swapped = false;
    this.done = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(58, 4 / 3, 0.05, 40);
    const warm = !['metal', 'gate'].includes(door.kind);
    const rig = buildRig(door.kind, door.w, Math.min(door.h, 2.6));
    this.leaves = rig.leaves;
    this.scene.add(rig.group);
    // a short passage that the door sits at the end of
    const wallMat = P.mat('plaster'), floorMat = P.mat(door.kind === 'metal' ? 'concrete' : 'marbleFloor');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 7), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 3.4); this.scene.add(floor);
    for (const s of [-1, 1]) { const wall = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.4), wallMat); wall.rotation.y = -s * Math.PI / 2; wall.position.set(s * 1.6, 1.7, 3.4); this.scene.add(wall); }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), wallMat); back.position.set(0, 1.7, -0.1); this.scene.add(back);
    // light spilling from the next room
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(door.w * 0.96, door.h), new THREE.MeshBasicMaterial({ color: new THREE.Color(warm ? 2.4 : 1.4, warm ? 1.7 : 1.9, warm ? 0.9 : 2.2) }));
    this.glow.position.set(0, door.h / 2, -0.12); this.scene.add(this.glow);
    this.hemi = new THREE.HemisphereLight(0x302c3c, 0x080608, 1.2); this.scene.add(this.hemi);
    this.lamp = new THREE.PointLight(0xffb870, 10, 7, 1.6); this.lamp.position.set(0.5, 2.3, 2.4); this.scene.add(this.lamp);
    this.spill = new THREE.PointLight(warm ? 0xffc080 : 0xa8c4ff, 0, 6, 1.4); this.spill.position.set(0, 1.4, -0.7); this.scene.add(this.spill);
    this.swing = 0;
    game.sfx('door', { gain: 0.35 });
    this.update(0);
  }

  update(dt) {
    const g = this.game;
    this.t += dt;
    const t = this.t, d = this.dur;
    const open = smooth(clamp((t - 0.55) / 0.95));
    if (open > 0.02 && !this.opened) { this.opened = true; g.sfx(this.door.kind === 'gate' || this.door.kind === 'metal' ? 'gate' : 'door', { gain: 0.9 }); }
    for (const l of this.leaves) l.pivot.rotation.y = l.sign * open * 1.45;
    this.spill.intensity = open * 26;
    const walk = smooth(clamp((t - 0.15) / 1.5));
    const bob = Math.sin(t * 7.2) * 0.012 * (1 - open * 0.3);
    this.camera.position.set(Math.sin(t * 3.6) * 0.012, 1.55 + bob, 3.1 - walk * 3.1);
    this.camera.lookAt(0, 1.45 - walk * 0.08, -2);
    const fadeIn = clamp(t / 0.35), fadeOut = clamp((d - t) / 0.3);
    g.renderer.fx.uFade.value = Math.min(fadeIn, fadeOut);
    if (!this.swapped && t >= d - 0.03) { this.swapped = true; this.onBlack(); }
    if (t >= d) this.finish();
  }

  skip() { if (this.t < this.dur - 0.5) { this.t = this.dur - 0.5; this.opened = true; } }

  render(dt) { this.game.renderer.renderScene(this.scene, this.camera, dt); }

  finish() {
    if (this.done) return;
    this.done = true;
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
}
