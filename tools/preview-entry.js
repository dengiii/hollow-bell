// Developer harness: renders models with plain lighting so sculpts can be inspected.
import * as THREE from 'three';
import * as people from '../src/art/characters/people.js';
import * as monsters from '../src/art/characters/monsters.js';
import { humanClips, hollowClips, cadence } from '../src/art/anim/human.js';
import { quadClips, magistrateClips, colossusClips } from '../src/art/anim/monsters.js';
import { buildItem, buildWeapon, holdWeapon, ITEM_MODEL_IDS } from '../src/art/items3d.js';
import { Animator } from '../src/art/rig.js';
import { retroUniforms } from '../src/engine/ps1.js';

const canvas = document.querySelector('canvas');
const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
r.setSize(1200, 900, false);
r.toneMapping = THREE.ACESFilmicToneMapping;
retroUniforms.uJitter.value = 0; retroUniforms.uAffine.value = 0;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3a3d42);
scene.add(new THREE.HemisphereLight(0xcfd8e8, 0x3a3026, 1.35));
const key = new THREE.DirectionalLight(0xfff0dc, 2.1); key.position.set(2, 3, 4); scene.add(key);
const rim = new THREE.DirectionalLight(0x8aa8ff, 1.2); rim.position.set(-3, 2, -3); scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ color: 0x55565a }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.004; scene.add(floor);
const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.05, 100);
const cache = {};
const factories = {
  mara: () => people.buildMara(), dunne: () => people.buildDunne(), ashby: () => people.buildAshby(),
  clerk: () => people.buildHollow('clerk', 1), officer: () => people.buildHollow('officer', 2), civilian: () => people.buildHollow('civilian', 3),
  orderly: () => people.buildHollow('orderly', 4), worker: () => people.buildHollow('worker', 5),
  keener: () => monsters.buildKeener(1), magistrate: () => monsters.buildMagistrate(), beast: () => monsters.buildBeast(), colossus: () => monsters.buildColossus(),
};
window.registry = factories;
window.THREE = THREE;
window.scene = scene;
window.get = (n, id) => (cache[id || n] ||= factories[n]());
const anims = {};
function animate(m, id, it) {
  const clips = () => m.kind === 'magistrate' ? magistrateClips(m.rig) : m.kind === 'colossus' ? colossusClips(m.rig) : m.quad ? quadClips(m.rig, { heavy: m.kind === 'beast' }) : it.set === 'hollow' || (!it.set && m.zombie) ? hollowClips(m.rig) : humanClips(m.rig);
  const a = (anims[id] ||= new Animator(m.rig, clips()));
  a.layers = [];
  const params = { phase: 0, pitch: 0, ...(it.params || {}) };
  a.play(it.clip, { fade: 0, restart: true });
  a.seek(it.t || 0);
  a.update(0, params);
  if (it.weapon) { if (m.held) m.held.removeFromParent(); m.held = holdWeapon(m, buildWeapon(it.weapon)); }
}
window.shot = ({ items, pos, look, fov = 30, w = 1200, h = 900 }) => {
  for (const m of Object.values(cache)) scene.remove(m.group);
  floor.visible = true;
  const info = [];
  for (const it of items) {
    const t0 = performance.now();
    const id = it.id || it.name;
    const m = window.get(it.name, id);
    if (it.clip) animate(m, id, it);
    m.group.position.set(it.x || 0, it.y || 0, it.z || 0);
    m.group.rotation.y = it.yaw || 0;
    scene.add(m.group);
    if (it.pose) it.pose(m);
    info.push(`${it.name}:${m.triangles}t ${(performance.now() - t0) | 0}ms`);
  }
  r.setSize(w, h, false); cam.aspect = w / h; cam.fov = fov;
  cam.position.set(...pos); cam.lookAt(...look); cam.updateProjectionMatrix();
  r.render(scene, cam);
  return info.join(' | ');
};
const itemViews = [];
window.items = () => {
  for (const m of Object.values(cache)) scene.remove(m.group);
  for (const g of itemViews) scene.remove(g);
  itemViews.length = 0; floor.visible = false;
  const cols = 7;
  ITEM_MODEL_IDS.forEach((id, i) => {
    const it = buildItem(id);
    const s = it.userData.size, k = 0.78 / Math.max(s.x, s.y, s.z, 0.01);
    const wrap = new THREE.Group(); wrap.add(it);
    it.rotation.set(...it.userData.view); wrap.scale.setScalar(k);
    wrap.position.set((i % cols) - (cols - 1) / 2, 2.0 - Math.floor(i / cols), 0);
    scene.add(wrap); itemViews.push(wrap);
  });
  r.setSize(1200, 900, false); cam.aspect = 4 / 3; cam.fov = 30;
  cam.position.set(0, 0, 10.2); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  r.render(scene, cam);
  return ITEM_MODEL_IDS.join(',');
};
window.ready = true;
