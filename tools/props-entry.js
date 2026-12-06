import * as THREE from 'three';
import * as P from '../src/art/props.js';
const canvas = document.querySelector('canvas');
const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
r.setSize(1600, 1100, false); r.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x35383d);
scene.add(new THREE.HemisphereLight(0xcfd8e8, 0x3a3026, 1.7));
const key = new THREE.DirectionalLight(0xfff0dc, 2.4); key.position.set(3, 6, 5); scene.add(key);
const rim = new THREE.DirectionalLight(0x8aa8ff, 1.0); rim.position.set(-4, 3, -3); scene.add(rim);
const cam = new THREE.PerspectiveCamera(30, 16 / 11, 0.05, 200);
const sheets = [
  [['desk', () => { const d = P.desk(); const l = P.deskLamp(); l.position.set(-0.5, 0.79, -0.15); d.add(l); const t = P.typewriter(); t.position.set(0.05, 0.79, 0.08); d.add(t); const ph = P.telephone(); ph.position.set(0.55, 0.79, -0.05); d.add(ph); return d; }], ['chair', () => P.chair('wood')], ['office', () => P.chair('office')], ['bench', () => P.bench()], ['cab', () => P.cabinet(4, { open: 2 })], ['shelf', () => P.bookshelf()], ['lockers', () => P.lockers(3, { open: 1 })], ['crate', () => P.crate()], ['barrel', () => P.barrel()], ['itembox', () => P.itemBox()], ['recorder', () => P.recorder()], ['sofa', () => P.sofa()]],
  [['statue', () => P.statue()], ['column', () => P.column(3.6)], ['safe', () => P.safe()], ['balance', () => P.balance()], ['counter', () => P.counter(2.4)], ['cage', () => P.gunCage()], ['boiler', () => P.boiler()], ['fuse', () => { const f = P.fuseBox(true, true); f.position.y = 1.3; const g = new THREE.Group(); g.add(f); return g; }], ['gurney', () => P.gurney({ sheet: true })], ['autopsy', () => P.autopsyTable()], ['tray', () => P.instrumentTray()], ['sink', () => P.sinkUnit()]],
  [['ambulance', () => P.ambulance()], ['heli', () => P.helicopter()], ['bell', () => { const g = new THREE.Group(); g.add(P.bellFrame()); const b = P.bell(); b.position.y = 3.75; g.add(b); return g; }], ['council', () => P.councilBench()], ['highchair', () => P.highChair()], ['lever', () => P.lever()], ['lamp', () => P.streetLamp()], ['chand', () => { const g = new THREE.Group(); const c = P.chandelier(); c.position.y = 1; g.add(c); return g; }], ['door', () => P.door('wood', 1.15, 2.35, { label: 'RECORDS' })], ['grand', () => P.door('grand', 2.2, 3)], ['gate', () => P.door('gate', 2, 2.6)], ['window', () => P.windowUnit(1.3, 1.9, 3, { curtain: 'fabric' })]],
];
window.sheet = (n) => {
  while (scene.children.length > 3) scene.remove(scene.children[3]);
  const list = sheets[n];
  const cols = 4, cell = n === 2 ? 7 : n === 1 ? 4 : 2.8;
  list.forEach(([, f], i) => { const o = f(); const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); const k = Math.min(1, (cell * 0.8) / Math.max(s.x, s.y, s.z)); const w = new THREE.Group(); o.position.sub(c); w.add(o); w.scale.setScalar(k); w.rotation.y = -0.55; w.position.set((i % cols - 1.5) * cell, (1 - Math.floor(i / cols)) * cell, 0); scene.add(w); });
  cam.position.set(0, cell * 1.4, cell * 7.2); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); r.render(scene, cam);
  return 'ok';
};
window.ready = true;
