// Offscreen item icons and the interactive 3D viewer (examine, pickups, gallery).
// Both go through the same retro pipeline as the game so everything looks of a piece.
import * as THREE from 'three';
import { buildItem } from '../art/items3d.js';
import { retroUniforms } from '../engine/ps1.js';
import { itemWidth } from '../game/data.js';
import { clamp, damp } from '../core/util.js';

function lights(scene, warm = 0xfff0dc) {
  scene.add(new THREE.HemisphereLight(0xcfd8e8, 0x3a3026, 1.5));
  const key = new THREE.DirectionalLight(warm, 2.3); key.position.set(2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8aa8ff, 1.0); rim.position.set(-3, 1.5, -3); scene.add(rim);
}

/** Renders each item once into a small transparent PNG data URL. */
export class ItemIcons {
  constructor(renderer) {
    this.renderer = renderer;
    this.cache = new Map();
    this.scene = null;
  }

  init() {
    if (this.scene) return;
    this.scene = new THREE.Scene();
    lights(this.scene);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 20);
    this.cam.position.set(0, 0, 8);
  }

  get(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    let url = '';
    try { url = this.render(id); } catch (e) { console.warn('icon failed', id, e); }
    this.cache.set(id, url);
    return url;
  }

  render(id) {
    this.init();
    const gl = this.renderer.gl;
    const cells = itemWidth(id), W = 128 * cells, H = 128;
    const model = buildItem(id);
    const v = model.userData.view || [0.4, -0.5, 0];
    const holder = new THREE.Group();
    holder.rotation.set(v[0], v[1], v[2], 'YXZ');
    holder.add(model);
    this.scene.add(holder);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    holder.position.sub(mid);
    // fit with 12% padding
    const aspect = W / H;
    let hw = size.x / 2 * 1.14, hh = size.y / 2 * 1.14;
    if (hw / hh < aspect) hw = hh * aspect; else hh = hw / aspect;
    Object.assign(this.cam, { left: -hw, right: hw, top: hh, bottom: -hh });
    this.cam.updateProjectionMatrix();

    const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
    const prev = { target: gl.getRenderTarget(), color: gl.getClearColor(new THREE.Color()), alpha: gl.getClearAlpha(), j: retroUniforms.uJitter.value, a: retroUniforms.uAffine.value };
    retroUniforms.uJitter.value = 0; retroUniforms.uAffine.value = 0;
    gl.setRenderTarget(rt);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, true, true);
    gl.render(this.scene, this.cam);
    const buf = new Uint8Array(W * H * 4);
    gl.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    gl.setRenderTarget(prev.target);
    gl.setClearColor(prev.color, prev.alpha);
    retroUniforms.uJitter.value = prev.j; retroUniforms.uAffine.value = prev.a;
    rt.dispose();
    this.scene.remove(holder);

    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H);
    const enc = (c) => { c = clamp(c, 0, 1); return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const s = ((H - 1 - y) * W + x) * 4, d = (y * W + x) * 4, a = buf[s + 3] / 255;
        if (a <= 0) continue;
        // premultiplied linear -> straight sRGB, with a gentle filmic shoulder
        for (let k = 0; k < 3; k++) { const c = buf[s + k] / 255 / a; img.data[d + k] = enc(c / (1 + c * 0.18)); }
        img.data[d + 3] = buf[s + 3];
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  }
}

/** A small stage with a turntable, rendered through the retro pipeline. */
export class Viewer {
  constructor(game, { fov = 32, floor = false, bg = 0x0b0a0c } = {}) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bg);
    lights(this.scene);
    this.camera = new THREE.PerspectiveCamera(fov, 4 / 3, 0.05, 80);
    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);
    if (floor) {
      const f = new THREE.Mesh(new THREE.CircleGeometry(3, 28), new THREE.MeshLambertMaterial({ color: 0x2a2b2e }));
      f.rotation.x = -Math.PI / 2; f.position.y = -0.002; this.scene.add(f);
      this.floor = f;
    }
    this.yaw = 0; this.pitch = 0; this.yawV = 0; this.zoom = 1; this.wantZoom = 1;
    this.auto = 0.5; this.idle = 0;
    this.dist = 1; this.target = new THREE.Vector3();
    this.drag = null;
    this.content = null;
  }

  /** Show an inventory item by id. */
  setItem(id) {
    this.clear();
    const model = buildItem(id);
    const v = model.userData.view || [0.4, -0.5, 0];
    const holder = new THREE.Group();
    holder.rotation.set(v[0], v[1], v[2], 'YXZ');
    holder.add(model);
    this.turntable.add(holder);
    this.content = holder;
    const s = model.userData.size, m = Math.max(s.x, s.y, s.z);
    this.frame(m, new THREE.Vector3(0, -m * 0.16, 0), 3.0);
    this.basePitch = 0;
    return this;
  }

  setModel(group, height, mid = height / 2, dist = 3.1) {
    this.clear();
    this.turntable.add(group);
    this.content = group;
    this.frame(height, new THREE.Vector3(0, mid, 0), dist);
    return this;
  }

  frame(size, target, mult = 2.6) {
    this.target.copy(target);
    this.dist = Math.max(0.12, size * mult);
    this.camera.near = this.dist * 0.05; this.camera.far = this.dist * 40;
    this.camera.updateProjectionMatrix();
  }

  clear() {
    if (this.content) this.content.removeFromParent();
    this.content = null;
    this.yaw = 0; this.pitch = 0; this.yawV = 0; this.wantZoom = this.zoom = 1;
  }

  /** Pointer drag + wheel on an element. */
  bind(el) {
    const down = (e) => { this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.idle = 0; el.setPointerCapture?.(e.pointerId); };
    const move = (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.yaw += (e.clientX - this.drag.x) * 0.012;
      this.pitch = clamp(this.pitch + (e.clientY - this.drag.y) * 0.01, -1.2, 1.2);
      this.drag.x = e.clientX; this.drag.y = e.clientY; this.yawV = 0; this.idle = 0;
    };
    const up = () => { this.drag = null; };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.wantZoom = clamp(this.wantZoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.55, 1.8); }, { passive: false });
    el.style.touchAction = 'none';
  }

  /** Stick / keys spin it too. */
  steer(input, dt) {
    const x = input.turn, y = input.move;
    if (x) { this.yaw += x * dt * 2.4; this.idle = 0; }
    if (y) { this.pitch = clamp(this.pitch - y * dt * 1.6, -1.2, 1.2); this.idle = 0; }
  }

  render(dt, input) {
    if (input) this.steer(input, dt);
    this.idle += dt;
    if (!this.drag && this.idle > 1.5 && this.auto) this.yaw += this.auto * dt;
    this.zoom = damp(this.zoom, this.wantZoom, 8, dt);
    this.turntable.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const d = this.dist * this.zoom;
    this.camera.position.set(this.target.x, this.target.y + d * 0.12, this.target.z + d);
    this.camera.lookAt(this.target);
    this.game.renderer.renderScene(this.scene, this.camera, dt);
  }

  dispose() { this.clear(); }
}
