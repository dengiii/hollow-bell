// Retro rendering pipeline.
//
//  1. When the camera cuts, the *static* room is rendered once, supersampled and
//     with soft shadows, into a background buffer (colour + depth). This is the
//     "pre-rendered background" of the era, and it is nearly free afterwards.
//  2. Every frame that background is copied into the low-resolution frame buffer
//     (writing its depth), with dynamic lighting reconstructed from depth so that
//     muzzle flashes, lightning and flickering lamps still affect the backdrop.
//  3. Characters, items and effects are drawn on top and depth-tested against it.
//  4. A final pass tone-maps, dithers to 15-bit colour, adds scanlines and grain.
import * as THREE from 'three';
import { retroUniforms } from './ps1.js';

const FX_LIGHTS = 6;

const QUAD_VS = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMPOSITE_FS = /* glsl */`
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform mat4 uInvViewProj;
uniform vec4 uFxPos[${FX_LIGHTS}];
uniform vec4 uFxCol[${FX_LIGHTS}];
uniform vec3 uFlash;
varying vec2 vUv;
void main(){
  vec3 col = texture2D(tColor, vUv).rgb;
  float d = texture2D(tDepth, vUv).r;
  vec4 wp = uInvViewProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec3 p = wp.xyz / wp.w;
  for (int i = 0; i < ${FX_LIGHTS}; i++) {
    float r = uFxPos[i].w;
    if (r <= 0.0) continue;
    float a = clamp(1.0 - distance(p, uFxPos[i].xyz) / r, 0.0, 1.0);
    a *= a;
    if (uFxCol[i].w < 0.5) col += (col * 5.0 + 0.012) * uFxCol[i].rgb * a;
    else col *= mix(vec3(1.0), uFxCol[i].rgb, min(a * 2.2, 1.0));
  }
  col += uFlash * (col * 3.0 + 0.015);
  gl_FragColor = vec4(col, 1.0);
  gl_FragDepth = d;
}`;

const POST_FS = /* glsl */`
uniform sampler2D tFrame;
uniform vec2 uRes;
uniform float uTime, uDither, uScan, uScanPeriod, uGrain, uFade, uVignette, uPain, uExposure, uSat, uPoison, uWarp;
uniform vec3 uTint;
varying vec2 vUv;
float bayer(vec2 p){
  const float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  int x = int(mod(p.x, 4.0)); int y = int(mod(p.y, 4.0));
  return (m[y * 4 + x] + 0.5) / 16.0;
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 srgb(vec3 c){ return mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec2 uv = vUv;
  if (uWarp > 0.0) uv.x += sin(uv.y * 38.0 + uTime * 9.0) * 0.006 * uWarp;
  vec2 px = floor(uv * uRes);
  vec3 c = texture2D(tFrame, (px + 0.5) / uRes).rgb;
  c = srgb(aces(c * uExposure));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat) * uTint;
  c = mix(c, c * vec3(0.75, 1.15, 0.7), uPoison * (0.5 + 0.5 * sin(uTime * 3.0)));
  c += (hash(px + fract(uTime * 7.31) * 113.0) - 0.5) * uGrain;
  vec2 q = vUv - 0.5;
  c *= mix(1.0, smoothstep(0.86, 0.28, length(q * vec2(1.0, 1.12))), uVignette);
  c = mix(c, vec3(0.42, 0.0, 0.0), uPain * smoothstep(0.18, 0.72, length(q)));
  if (uDither > 0.5) c = floor(c * 31.0 + bayer(px)) / 31.0;
  if (uScan > 0.0 && mod(floor(gl_FragCoord.y), uScanPeriod) < 1.0) c *= 1.0 - uScan;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

export class RetroRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(1);
    this.gl.autoClear = false;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.shadowMap.autoUpdate = false;
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);

    this.fxPos = Array.from({ length: FX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0));
    this.fxCol = Array.from({ length: FX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0));
    this.composite = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: COMPOSITE_FS,
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, uInvViewProj: { value: new THREE.Matrix4() },
        uFxPos: { value: this.fxPos }, uFxCol: { value: this.fxCol }, uFlash: { value: new THREE.Vector3() },
      },
      depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth,
    });
    this.post = new THREE.ShaderMaterial({
      vertexShader: QUAD_VS, fragmentShader: POST_FS,
      uniforms: {
        tFrame: { value: null }, uRes: { value: new THREE.Vector2(640, 480) }, uTime: { value: 0 },
        uDither: { value: 1 }, uScan: { value: 0.14 }, uScanPeriod: { value: 2 }, uGrain: { value: 0.035 },
        uFade: { value: 1 }, uVignette: { value: 0.75 }, uPain: { value: 0 }, uExposure: { value: 1.15 },
        uSat: { value: 0.92 }, uPoison: { value: 0 }, uWarp: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
      },
      depthTest: false, depthWrite: false,
    });
    this.settings = { resolution: 'crisp', dither: true, scanlines: true, jitter: true, affine: true, grain: true, brightness: 1 };
    this.bgDirty = true;
    this.time = 0;
    this.applySettings(this.settings);
  }

  applySettings(s) {
    Object.assign(this.settings, s);
    const authentic = this.settings.resolution === 'authentic';
    const w = authentic ? 320 : 640, h = authentic ? 240 : 480;
    const outScale = authentic ? 3 : 2;
    if (w !== this.w) {
      this.w = w; this.h = h;
      this.gl.setSize(w * outScale, h * outScale, false);
      this.frame?.dispose(); this.bg?.dispose();
      this.frame = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true,
      });
      const depth = new THREE.DepthTexture(w * 2, h * 2, THREE.UnsignedIntType);
      depth.minFilter = depth.magFilter = THREE.NearestFilter;
      this.bg = new THREE.WebGLRenderTarget(w * 2, h * 2, {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: depth,
      });
      this.bgDirty = true;
    }
    const u = this.post.uniforms;
    u.uRes.value.set(w, h);
    u.uDither.value = this.settings.dither ? 1 : 0;
    u.uScan.value = this.settings.scanlines ? 0.13 : 0;
    u.uScanPeriod.value = outScale;
    u.uGrain.value = this.settings.grain ? 0.035 : 0;
    u.uExposure.value = 1.15 * this.settings.brightness;
    retroUniforms.uSnap.value.set(w * (authentic ? 1 : 0.62), h * (authentic ? 1 : 0.62));
    retroUniforms.uJitter.value = this.settings.jitter ? (authentic ? 0.9 : 0.55) : 0;
    retroUniforms.uAffine.value = this.settings.affine ? 0.5 : 0;
  }

  invalidate() { this.bgDirty = true; }

  setFxLights(list) {
    for (let i = 0; i < FX_LIGHTS; i++) {
      const f = list[i];
      if (f) {
        this.fxPos[i].set(f.pos[0], f.pos[1], f.pos[2], f.radius);
        this.fxCol[i].set(f.color[0], f.color[1], f.color[2], f.modulate ? 1 : 0);
      } else this.fxPos[i].w = 0;
    }
  }

  _quad(material, target) {
    this.quad.material = material;
    this.gl.setRenderTarget(target);
    this.gl.render(this.quadScene, this.quadCam);
  }

  /** world: { scene, staticRoot, dynamicRoot, camera, background, flash:[r,g,b], fxLights } */
  render(world, dt) {
    this.time += dt;
    const { scene, staticRoot, dynamicRoot, camera } = world;
    camera.updateMatrixWorld();
    if (this.bgDirty) {
      staticRoot.visible = true; dynamicRoot.visible = false;
      scene.background = world.background;
      this.gl.shadowMap.needsUpdate = true;
      this.gl.setRenderTarget(this.bg);
      this.gl.clear(true, true, true);
      this.gl.render(scene, camera);
      this.bgDirty = false;
      this.bgRenders = (this.bgRenders || 0) + 1;
    }
    const cu = this.composite.uniforms;
    cu.tColor.value = this.bg.texture;
    cu.tDepth.value = this.bg.depthTexture;
    cu.uInvViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    this.setFxLights(world.fxLights || []);
    const fl = world.flash || [0, 0, 0];
    cu.uFlash.value.set(fl[0], fl[1], fl[2]);
    this._quad(this.composite, this.frame);

    staticRoot.visible = false; dynamicRoot.visible = true;
    scene.background = null;
    this.gl.setRenderTarget(this.frame);
    this.gl.render(scene, camera);
    staticRoot.visible = true;
    this._present();
  }

  /** Renders a free-standing scene (item examination, model gallery, door transitions). */
  renderScene(scene, camera, dt) {
    this.time += dt;
    this.gl.shadowMap.needsUpdate = true;
    this.gl.setRenderTarget(this.frame);
    this.gl.setClearColor(0x000000, 1);
    this.gl.clear(true, true, true);
    this.gl.render(scene, camera);
    this._present();
  }

  _present() {
    this.post.uniforms.tFrame.value = this.frame.texture;
    this.post.uniforms.uTime.value = this.time;
    this._quad(this.post, null);
  }

  get fx() { return this.post.uniforms; }
}
