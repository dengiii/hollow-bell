// PlayStation-era surface behaviour, patched into Three.js materials:
//  * vertex snapping ("jitter") to a coarse sub-pixel grid
//  * affine (non perspective-correct) texture mapping
// Both are driven by shared uniforms so they can be toggled live from Options.
import * as THREE from 'three';

export const retroUniforms = {
  uSnap: { value: new THREE.Vector2(320, 240) },
  uJitter: { value: 0.65 },
  uAffine: { value: 0.55 },
};

export function ps1ify(material, { affine = true, jitter = true } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnap = retroUniforms.uSnap;
    shader.uniforms.uJitter = retroUniforms.uJitter;
    shader.uniforms.uAffine = retroUniforms.uAffine;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform vec2 uSnap; uniform float uJitter;
#ifdef USE_MAP
varying vec3 vAffine;
#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
${jitter ? `if (uJitter > 0.0 && gl_Position.w > 0.05) {
  vec2 grid = uSnap * 0.5;
  vec2 ndc = gl_Position.xy / gl_Position.w;
  vec2 snapped = floor(ndc * grid + 0.5) / grid;
  gl_Position.xy = mix(ndc, snapped, uJitter) * gl_Position.w;
}` : ''}
#ifdef USE_MAP
vAffine = vec3(vMapUv * gl_Position.w, gl_Position.w);
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uAffine;
#ifdef USE_MAP
varying vec3 vAffine;
#endif`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec2 affUv = vAffine.xy / max(vAffine.z, 0.0001);
  vec2 retroUv = mix(vMapUv, affUv, ${affine ? 'uAffine' : '0.0'});
  diffuseColor *= texture2D(map, retroUv);
#endif`);
  };
  material.customProgramCacheKey = () => `ps1-${affine}-${jitter}`;
  return material;
}

/** Standard material for animated / interactive objects. */
export function actorMaterial(opts = {}) {
  const m = new THREE.MeshLambertMaterial(opts);
  return ps1ify(m);
}
