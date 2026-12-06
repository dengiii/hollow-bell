// Helpers shared by room definitions.
import * as THREE from 'three';
import * as P from '../../art/props.js';
import { Rain } from '../../art/fx.js';
import { skylineTexture } from '../../art/textures.js';

export const flagged = (g, f) => () => !!g.state.flags[f];

export function rain(room, bounds, count, opts) {
  const r = new Rain(bounds, count, opts);
  room.dynamicRoot.add(r.mesh);
  room.update((dt) => r.update(dt));
  return r;
}

/** Random strikes: flashes the cached background and rolls thunder. */
export function lightning(room, g, { min = 7, max = 19, strength = 1 } = {}) {
  let next = 3 + Math.random() * 5, t = -1, thunder = -1;
  room.update((dt) => {
    next -= dt;
    if (next <= 0) { next = min + Math.random() * (max - min); t = 0; thunder = 0.25 + Math.random() * 0.9; }
    if (thunder > 0) { thunder -= dt; if (thunder <= 0) g.sfx('thunder', { gain: 0.5 + Math.random() * 0.4 }); }
    if (t >= 0) {
      t += dt;
      const k = t < 0.07 ? 1 : t < 0.13 ? 0.15 : t < 0.2 ? 0.8 : Math.max(0, 0.5 - (t - 0.2) * 1.8);
      room.flash[0] = k * 0.5 * strength; room.flash[1] = k * 0.62 * strength; room.flash[2] = k * 0.95 * strength;
      if (t > 0.5) { t = -1; room.flash[0] = room.flash[1] = room.flash[2] = 0; }
    }
  });
}

export function steam(room, g, x, y, z, dir, { every = 2.6, when = null } = {}) {
  let t = Math.random() * every, burst = 0, acc = 0;
  room.update((dt) => {
    if (when && !when()) return;
    t -= dt;
    if (t <= 0) { t = every * (0.6 + Math.random()); burst = 0.7; if (g.mode === 'play') g.sfxAt('steam', x, z, { gain: 0.35 }); }
    if (burst > 0) {
      burst -= dt; acc += dt;
      while (acc > 0.04) { acc -= 0.04; g.fx.smoke(new THREE.Vector3(x + dir[0] * 0.1, y, z + dir[2] * 0.1), 1, { rise: 0.55, size: 0.15, life: 0.8 }); }
    }
  });
}

/** Distant city behind an open exterior. */
export function skyline(room, z, y, w = 60, h = 15, ry = 0, x = 0) {
  const t = skylineTexture().clone();
  t.needsUpdate = true; t.repeat.set(w / 40, 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: new THREE.Color(0.75, 0.8, 0.95) }));
  m.position.set(x, y, z); m.rotation.y = ry;
  room.staticRoot.add(m);
}

export function deskSet(room, x, z, ry, { lamp = false, phone = false, typewriter = false, solid = true, chair = null, papersSeed = 0, w = 1.6 } = {}) {
  const d = P.desk({ w });
  const add = (o, lx, lz, r = 0) => { o.position.set(lx, 0.79, lz); o.rotation.y = r; d.add(o); };
  if (lamp) add(P.deskLamp(true), -w * 0.34, -0.2, 0.3);
  if (phone) add(P.telephone(), w * 0.32, -0.18, -0.4);
  if (typewriter) add(P.typewriter(), 0.02, 0.02);
  if (papersSeed) { const pp = P.papers(papersSeed, 0.26, 4); pp.position.set(0.2, 0.797, 0.05); d.add(pp); }
  room.put(d, x, 0, z, ry, solid ? { solid: [w + 0.06, 0.86] } : {});
  if (chair) {
    const c = P.chair(chair);
    const off = 0.78;
    room.put(c, x + Math.sin(ry) * off, 0, z + Math.cos(ry) * off, ry + Math.PI + 0.25, {});
    room.circle(x + Math.sin(ry) * off, z + Math.cos(ry) * off, 0.26);
  }
  return d;
}
