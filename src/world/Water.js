/**
 * Eau : lacs et rivières (un seul maillage), cascades et embruns. Trois appels de dessin au total.
 * Les versants se reflètent par une marche courte dans la carte de hauteurs (coût borné, aucun second rendu de scène).
 */
import * as THREE from 'three';
import { atmos } from '../render/atmosphere.js';
import { buildFalls, buildWaterGeometry, waveTexture } from './water/geometry.js';
import { FALL_FRAGMENT, FALL_VERTEX, SPRAY_FRAGMENT, SPRAY_VERTEX, WATER_FRAGMENT, WATER_VERTEX } from './water/shaders.js';

const STEPS = { eco: 6, balanced: 11, high: 17, ultra: 28 };

export class Water {
  constructor(ctx) { this.ctx = ctx; this.meshes = []; }

  async init(onProgress = () => {}) {
    const { ctx } = this, T = ctx.systems.terrain; if (!T) throw new Error('Water requiert le système terrain');
    this.waves = waveTexture(Math.min(8, ctx.quality.anisotropy)); onProgress(0.3); await new Promise((r) => setTimeout(r, 0));
    this.wind = { value: new THREE.Vector2(2, 1) }; this.steps = { value: 0 };
    const shared = { uWaves: { value: this.waves }, uWind: this.wind };
    const mat = (vertexShader, fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...atmos, ...shared, ...uniforms }, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, ...extra });
    const add = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; ctx.scene.add(o); this.meshes.push(o); return o; };
    this.surface = add(buildWaterGeometry(ctx.world.meta), mat(WATER_VERTEX, WATER_FRAGMENT, { ...T.heightUniforms, uSplat: { value: T.maps.splat }, uSteps: this.steps }, { depthWrite: true }), -1000); this.surface.name = 'eau';
    onProgress(0.6); await new Promise((r) => setTimeout(r, 0));
    const f = buildFalls(ctx.world);
    this.falls = add(f.sheet, mat(FALL_VERTEX, FALL_FRAGMENT, {}, { depthWrite: false }), -999); this.falls.name = 'cascades';
    this.spray = add(f.spray, mat(SPRAY_VERTEX, SPRAY_FRAGMENT, {}, { depthWrite: false }), -998); this.spray.name = 'embruns';
    this.applyQuality(ctx.quality); this._off = ctx.bus.on('quality', (q) => this.applyQuality(q)); onProgress(1);
  }
  applyQuality(q) { this.steps.value = STEPS[q.id] ?? 9; }

  update() { const w = this.ctx.env.wind; if (w) this.wind.value.set(w.x, w.z).clampLength(0.5, 12).multiplyScalar(0.55); }

  dispose() { this._off?.(); for (const m of this.meshes) { this.ctx.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } this.waves.dispose(); }
}
