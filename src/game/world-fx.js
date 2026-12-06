// Small one-off world effects used by scripted beats.
import * as THREE from 'three';

/** A pane bursting inward; (x, y, z) is the centre of the opening. */
export function glassPane(game, x, y, z) {
  game.fx.glass(new THREE.Vector3(x, y, z - 0.1), new THREE.Vector3(0, 0, -1), 34);
  game.fx.sparks(new THREE.Vector3(x, y, z - 0.1), 6);
}
