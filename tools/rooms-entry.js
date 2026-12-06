import * as THREE from 'three';
import { RetroRenderer } from '../src/engine/renderer.js';
import { FixedCameraSystem } from '../src/engine/cameras.js';
import { Room } from '../src/world/builder.js';
import { ROOMS } from '../src/world/rooms/index.js';
import { Effects } from '../src/art/fx.js';
import { buildMara, buildHollow, buildDunne, buildAshby } from '../src/art/characters/people.js';
import { buildKeener } from '../src/art/characters/monsters.js';
import { humanClips, hollowClips } from '../src/art/anim/human.js';
import { quadClips } from '../src/art/anim/monsters.js';
import { Animator } from '../src/art/rig.js';

const canvas = document.querySelector('canvas');
const renderer = new RetroRenderer(canvas);
const cams = new FixedCameraSystem();

function mockGame(flags) {
  const fx = new Effects();
  return { state: { flags, taken: {}, puzzles: { gauges: [0, 0, 0], drawers: {} } }, mode: 'play', story: { dunneHere: () => !flags.dunneTurned }, fx, sfx() {}, sfxAt() {}, script() {} };
}
function actor(model, clips, clip, x, y, z, yaw, params = {}) {
  const a = new Animator(model.rig, clips); a.play(clip, { fade: 0 }); a.seek(0.7); a.update(0, { phase: 0.2, pitch: 0, variant: 0, seed: 3, ...params });
  model.group.position.set(x, y, z); model.group.rotation.y = yaw; return model.group;
}
function populate(room, g) {
  for (const d of room.enemyDefs) {
    if (d.when && !d.when()) continue;
    if (d.hidden && !g.state.flags.windowBroke) continue;
    let m, c, clip = 'idle';
    if (d.type === 'hollow') { m = d.kind === 'dunne' ? buildDunne(true) : buildHollow(d.kind, d.seed); c = hollowClips(m.rig); clip = d.mode === 'feed' ? 'feed' : d.mode === 'dormant' ? 'corpse' : d.mode === 'bang' ? 'bang' : 'idle'; }
    else if (d.type === 'dunne') { m = buildDunne(false); c = humanClips(m.rig); clip = 'sit'; }
    else if (d.type === 'ashby') { m = buildAshby(); c = humanClips(m.rig); }
    else { m = buildKeener(d.seed); c = quadClips(m.rig, {}); }
    room.dynamicRoot.add(actor(m, c, clip, d.x, room.heightAt(d.x, d.z) + (d.type === 'ashby' ? 0.44 : 0), d.z, d.yaw));
  }
}
const mara = buildMara();
const maraClips = humanClips(mara.rig);

window.shots = (id, flags = {}) => {
  const g = mockGame(flags);
  const room = new Room(ROOMS[id], g);
  populate(room, g);
  const out = [];
  room.cameras.forEach((c) => {
    // a free spot near the middle of the first zone
    const z = c.zones[0]; let px = (z[0] + z[2]) / 2, pz = (z[1] + z[3]) / 2, best = 1e9, bx = px, bz = pz;
    for (let x = z[0]; x <= z[2]; x += 0.25) for (let zz = z[1]; zz <= z[3]; zz += 0.25) if (!room.collision.blocked(x, zz, 0.3)) { const d = Math.hypot(x - px, zz - pz); if (d < best) { best = d; bx = x; bz = zz; } }
    const m = actor(mara, maraClips, 'idle', bx, room.heightAt(bx, bz), bz, Math.atan2(c.pos[0] - bx, c.pos[2] - bz) + 0.7);
    room.dynamicRoot.add(m);
    cams.setRoom([c], bx, bz); room.applyCut(c); renderer.invalidate();
    for (let i = 0; i < 3; i++) room.tick(0.4, 1.3 + i * 0.4);
    renderer.render({ scene: room.scene, staticRoot: room.staticRoot, dynamicRoot: room.dynamicRoot, camera: cams.camera, background: room.background, flash: [0, 0, 0], fxLights: room.fxLights }, 0.016);
    out.push(canvas.toDataURL('image/jpeg', 0.9));
    room.dynamicRoot.remove(m);
  });
  room.dispose();
  return out;
};

const ray = new THREE.Raycaster();
window.audit = (id, flags = {}, occl = true) => {
  const g = mockGame(flags);
  const room = new Room(ROOMS[id], g);
  room.staticRoot.updateMatrixWorld(true);
  let x0 = 99, z0 = 99, x1 = -99, z1 = -99;
  for (const a of room.collision.areas) { x0 = Math.min(x0, a[0]); z0 = Math.min(z0, a[1]); x1 = Math.max(x1, a[2]); z1 = Math.max(z1, a[3]); }
  const meshes = []; room.staticRoot.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.material.transparent) meshes.push(o); });
  const res = room.cameras.map((c) => ({ cam: c.name, n: 0, off: [], occ: [] }));
  const v = new THREE.Vector3(), step = 0.35;
  for (let x = x0 + 0.29; x < x1; x += step) for (let z = z0 + 0.29; z < z1; z += step) {
    if (room.collision.blocked(x, z, 0.28)) continue;
    const c = cams.pick.call({ defs: room.cameras }, x, z), r = res[room.cameras.indexOf(c)];
    cams.setRoom([c], x, z); room.applyCut(c);
    r.n++;
    const y = room.heightAt(x, z);
    let bad = false;
    for (const h of [0.75, 1.55]) { v.set(x, y + h, z).project(cams.camera); if (v.z > 1 || Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.98) bad = true; }
    if (bad) { r.off.push([+x.toFixed(1), +z.toFixed(1)]); continue; }
    if (occl) {
      let hidden = 0;
      for (const h of [0.9, 1.5]) {
        v.set(x, y + h, z); const d = v.clone().sub(cams.camera.position), len = d.length(); ray.set(cams.camera.position, d.normalize()); ray.far = len - 0.2; ray.near = 0.1;
        const hit = ray.intersectObjects(meshes.filter((m) => { let p = m; while (p) { if (!p.visible) return false; p = p.parent; } return true; }), false);
        if (hit.length) hidden++;
      }
      if (hidden === 2) r.occ.push([+x.toFixed(1), +z.toFixed(1)]);
    }
  }
  room.dispose();
  return res.map((r) => ({ cam: r.cam, n: r.n, off: r.off.length, offAt: r.off.slice(0, 6), occ: r.occ.length, occAt: r.occ.slice(0, 5) }));
};
window.optimize = (id, ci, flags = {}, n = 900, zonesOverride = null) => {
  const g = mockGame(flags);
  const room = new Room(ROOMS[id], g);
  room.staticRoot.updateMatrixWorld(true);
  const base = room.cameras[ci];
  const pts = [];
  const zones = zonesOverride || base.zones;
  for (const z of zones) for (let x = z[0] + 0.1; x < z[2]; x += 0.4) for (let zz = z[1] + 0.1; zz < z[3]; zz += 0.4) if (!room.collision.blocked(x, zz, 0.28)) pts.push([x, room.heightAt(x, zz), zz]);
  const v = new THREE.Vector3();
  let areaX0 = 99, areaZ0 = 99, areaX1 = -99, areaZ1 = -99;
  for (const a of room.collision.areas) { areaX0 = Math.min(areaX0, a[0]); areaZ0 = Math.min(areaZ0, a[1]); areaX1 = Math.max(areaX1, a[2]); areaZ1 = Math.max(areaZ1, a[3]); }
  const meshes = []; room.staticRoot.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.material.transparent) meshes.push(o); });
  const off = (c) => {
    cams.setRoom([c], 0, 0); let bad = 0, far = 0;
    for (const [x, y, z] of pts) { let b = false; for (const h of [0.75, 1.55]) { v.set(x, y + h, z).project(cams.camera); if (v.z > 1 || Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.97) b = true; } if (b) bad++; far += Math.hypot(x - c.pos[0], y + 1 - c.pos[1], z - c.pos[2]); }
    return bad * 100 / pts.length + far / pts.length * 0.5;
  };
  const R = (a) => (Math.random() - 0.5) * 2 * a;
  const cand = [{ c: base, s: off(base) }];
  for (let i = 0; i < n; i++) {
    const k = i < n / 2 ? 1 : 0.45, seed = i < n / 2 ? base : cand.reduce((m, q) => (q.s < m.s ? q : m)).c;
    const c = { ...base, pos: [Math.max(areaX0 - 0.1, Math.min(areaX1 + 0.1, seed.pos[0] + R(2.4 * k))), Math.max(2.6, Math.min(6.2, seed.pos[1] + R(0.7 * k))), Math.max(areaZ0 - 0.1, Math.min(base.hide.includes('s') ? 13 : areaZ1 + 0.1, seed.pos[2] + R(2.4 * k)))], look: [seed.look[0] + R(1.8 * k), Math.max(0, Math.min(1.2, seed.look[1] + R(0.4 * k))), seed.look[2] + R(1.8 * k)], fov: Math.max(48, Math.min(64, seed.fov + R(6 * k))) };
    cand.push({ c, s: off(c) });
  }
  cand.sort((a, b) => a.s - b.s);
  const sub = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 45)) === 0);
  const occ = (c) => {
    cams.setRoom([c], 0, 0); room.applyCut(c); let bad = 0;
    const vis = meshes.filter((m) => { let p = m; while (p) { if (!p.visible) return false; p = p.parent; } return true; });
    for (const [x, y, z] of sub) { let hidden = 0; for (const h of [0.9, 1.5]) { v.set(x, y + h, z); const d = v.clone().sub(cams.camera.position), len = d.length(); ray.set(cams.camera.position, d.normalize()); ray.far = len - 0.2; ray.near = 0.1; if (ray.intersectObjects(vis, false).length) hidden++; } if (hidden === 2) bad++; }
    // foreground clutter: rays through the central frame that hit something very close
    let near = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 1; j++) { ray.setFromCamera(new THREE.Vector2(i * 0.3, j * 0.35), cams.camera); ray.far = 2.2; ray.near = 0.1; if (ray.intersectObjects(vis, false).length) near++; }
    return bad * 100 / sub.length + near * 1.2;
  };
  const top = []; for (const q of cand) { if (top.every((t) => Math.hypot(t.c.pos[0] - q.c.pos[0], t.c.pos[2] - q.c.pos[2]) + Math.hypot(t.c.look[0] - q.c.look[0], t.c.look[2] - q.c.look[2]) > 0.55)) top.push(q); if (top.length >= 14) break; }
  top.unshift(cand.find((q) => q.c === base));
  for (const q of top) q.t = q.s + occ(q.c) * 1.2;
  top.sort((a, b) => a.t - b.t);
  const b = top[0].c, r = (a) => a.map((x) => +x.toFixed(2));
  room.dispose();
  return { score: +top[0].t.toFixed(2), base: +top.find((q) => q.c === base).t.toFixed(2), pts: pts.length, pos: r(b.pos), look: r(b.look), fov: Math.round(b.fov) };
};
window.sheet = async (urls, cols = 3, w = 520) => {
  const imgs = await Promise.all(urls.map((u) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = u; })));
  const h = w * 0.75, c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(imgs.length / cols) * h;
  const x = c.getContext('2d'); imgs.forEach((im, i) => { x.drawImage(im, (i % cols) * w, Math.floor(i / cols) * h, w, h); x.fillStyle = '#ff0'; x.font = '16px sans-serif'; x.fillText(String(i), (i % cols) * w + 6, Math.floor(i / cols) * h + 18); });
  return c.toDataURL('image/jpeg', 0.9);
};
window.ready = true;
