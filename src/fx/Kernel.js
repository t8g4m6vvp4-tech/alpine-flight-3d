import * as THREE from 'three';
import { atmos } from '../render/atmosphere.js';
import { makeRandom } from './fxMath.js';
import { noiseTexture } from './textures.js';

const dummy = new THREE.DataTexture(new Uint8Array(4), 1, 1); dummy.needsUpdate = true;

/** Ressources communes à tous les effets : horloge figeable, uniforms, dérive du vent, tirages. */
export class Kernel {
  constructor(ctx) {
    this.ctx = ctx; this.time = 1; this.dt = 0; this.amount = 1;
    this.random = makeRandom(1234);
    this.drift = new THREE.Vector3();              // ∫ vent dt : transporte les longs rubans sans les réécrire
    this.noise = noiseTexture();
    this.uniforms = {
      ...atmos, uFx: { value: 1 }, uPass: { value: 0 }, uPx: { value: 0.002 }, uDrift: { value: this.drift },
      uCloudInfo: { value: new THREE.Vector4(1, 1, 0, 0) }, uCloudColor: { value: dummy }, uCloudMeta: { value: dummy },
      uNoise: { value: this.noise }, uFxDepth: { value: dummy }, uDepthParams: { value: new THREE.Vector4(0.6, 90000, 0, 0) },
      uGlow: { value: 1 },                         // compense l'exposition de nuit des sources lumineuses
    };
  }

  get env() { return this.ctx.env; }
  get world() { return this.ctx.world; }

  material(name, vertexShader, fragmentShader, { uniforms, ...extra } = {}) {
    return new THREE.ShaderMaterial({
      name, vertexShader, fragmentShader, uniforms: { ...this.uniforms, ...uniforms }, transparent: true, depthWrite: false,
      premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      ...extra,
    });
  }

  mesh(name, geometry, material, order) {
    const m = new THREE.Mesh(geometry, material);
    m.name = 'fx:' + name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.visible = false;
    return m;
  }

  advance(dt) {
    const { ctx, uniforms: u } = this;
    this.dt = dt; this.time += dt; u.uFx.value = this.time;
    this.drift.addScaledVector(ctx.env.wind, dt);
  }

  /** À appeler juste avant le rendu, même en pause (la caméra peut bouger). */
  view() {
    const { ctx, uniforms: u } = this, s = ctx.size;
    u.uPx.value = 1 / (ctx.camera.projectionMatrix.elements[5] * s.h * s.dpr * 0.5);
    u.uGlow.value = 1 / Math.max(0.5, ctx.env.exposure ?? 1);
  }

  reset() { this.time = 1; this.drift.set(0, 0, 0); this.uniforms.uFx.value = 1; }
  dispose() { this.noise.dispose(); }
}
