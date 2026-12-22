import * as THREE from 'three';
import { atmos } from '../../render/atmosphere.js';
import { VOL_RES } from '../CloudField.js';
import { blueNoise } from '../noise.js';
import { FULLSCREEN_VERT, MARCH_FRAG, TEMPORAL_FRAG, RESOLVE_FRAG, COMPOSITE_VERT, COMPOSITE_FRAG } from './shaders.js';

const e = new THREE.Vector3();

function triangle() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
}

/**
 * Nuages volumétriques. Le calcul est déclenché au moment où three dessine le quad de composition,
 * premier objet transparent : la profondeur des opaques est alors disponible dans la cible de PostFX et
 * flammes, traînées, hélices ou pluie se superposent correctement aux nuages.
 * Exige une cible de rendu avec depthTexture et sans MSAA ; sinon `supported` devient false.
 */
export class VolumetricClouds {
  constructor(ctx, field, mapTexture) {
    this.ctx = ctx; this.field = field;
    this.supported = true; this.enabled = false;
    this.frame = 0; this.valid = false; this.busy = false; this.misses = 0; this.scale = 0.33; this.lastBolt = 0; this.keep = 0.9;
    this.size = new THREE.Vector2(); this.low = new THREE.Vector2();
    this.lastPos = new THREE.Vector3(); this.prevViewProj = new THREE.Matrix4(); this.viewProj = new THREE.Matrix4();

    const vol = this.volume = new THREE.Data3DTexture(field.volume, VOL_RES, VOL_RES, VOL_RES);
    vol.format = THREE.RGFormat; vol.type = THREE.UnsignedByteType;
    vol.wrapS = vol.wrapT = vol.wrapR = THREE.RepeatWrapping;
    vol.magFilter = THREE.LinearFilter; vol.minFilter = THREE.LinearMipmapLinearFilter;
    vol.generateMipmaps = true; vol.unpackAlignment = 1; vol.needsUpdate = true;
    const blue = this.blue = new THREE.DataTexture(blueNoise(64), 64, 64, THREE.RedFormat, THREE.UnsignedByteType);
    blue.unpackAlignment = 1; blue.needsUpdate = true;

    const ray = this.ray = { uRayC: { value: new THREE.Vector3() }, uRayX: { value: new THREE.Vector3() }, uRayY: { value: new THREE.Vector3() }, uDepthParams: { value: new THREE.Vector4() }, uUvScale: { value: new THREE.Vector2(1, 1) } };
    const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, defines,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    });
    this.march = pass(MARCH_FRAG, {
      ...atmos, ...ray, uMap: { value: mapTexture }, uVolume: { value: vol }, uBlue: { value: blue }, uDepth: { value: null },
      uLayer: { value: new THREE.Vector4() }, uShape: { value: new THREE.Vector4() }, uDrift: { value: new THREE.Vector2() },
      uFrame: { value: 0 }, uSteps: { value: 40 }, uMaxDist: { value: 42000 }, uPixel: { value: 0.003 }, uBolt: { value: new THREE.Vector4() }, uGain: { value: new THREE.Vector2(0.185, 0.37) },
    }, { STEPS: 40, LIGHT_STEPS: 4 });
    this.temporal = pass(TEMPORAL_FRAG, {
      ...ray, uCurrent: { value: null }, uMeta: { value: null }, uHistory: { value: null }, uHistoryMeta: { value: null },
      uPrevViewProj: { value: this.prevViewProj }, uBlend: { value: 0.88 },
    });
    this.resolve = pass(RESOLVE_FRAG, { ...ray, uCloud: { value: null }, uMeta: { value: null }, uDepth: { value: null } });

    this.passScene = new THREE.Scene();
    this.passMesh = new THREE.Mesh(triangle(), this.march);
    this.passMesh.frustumCulled = false;
    this.passScene.add(this.passMesh);
    this.passScene.matrixWorldAutoUpdate = false;

    const target = (count) => {
      const t = new THREE.WebGLRenderTarget(4, 4, { count, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false });
      for (const x of t.textures) { x.minFilter = x.magFilter = THREE.LinearFilter; }
      if (count > 1) t.textures[1].minFilter = t.textures[1].magFilter = THREE.NearestFilter;
      return t;
    };
    this.rtMarch = target(2); this.rtA = target(2); this.rtB = target(2); this.rtFull = target(1);

    const composite = this.composite = new THREE.ShaderMaterial({
      vertexShader: COMPOSITE_VERT, fragmentShader: COMPOSITE_FRAG,
      uniforms: { uCloud: { value: this.rtFull.texture }, uEnabled: { value: 0 }, uUvScale: ray.uUvScale },
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const quad = this.object = new THREE.Mesh(triangle(), composite);
    quad.name = 'nuages'; quad.frustumCulled = false; quad.renderOrder = -900; quad.visible = false;
    quad.onBeforeRender = (renderer, scene, camera) => this.#run(renderer, camera);
  }

  setQuality(q) {
    const s = Math.max(16, q.cloudSteps || 32);
    this.scale = q.cloudScale || 0.33;
    const d = this.march.defines, steps = Math.round(s * 1.25), light = s >= 32 ? 4 : 3;
    if (d.STEPS !== steps || d.LIGHT_STEPS !== light) { d.STEPS = steps; d.LIGHT_STEPS = light; this.march.needsUpdate = true; }
    this.march.uniforms.uMaxDist.value = Math.min(45000, (q.viewDistance || 45000) * 0.9);
    this.size.set(0, 0);
  }

  setEnabled(on) { this.enabled = on && this.supported; this.object.visible = this.enabled; if (!on) this.valid = false; }
  /** Historique à oublier : téléportation ou contexte graphique restauré. */
  reset() { this.valid = false; }

  /** Compile les trois passes hors vol. */
  async compile() {
    const { renderer, camera } = this.ctx, old = renderer.getRenderTarget();
    for (const [m, rt] of [[this.march, this.rtMarch], [this.temporal, this.rtA], [this.resolve, this.rtFull]]) {
      this.passMesh.material = m;
      renderer.setRenderTarget(rt);
      try { await renderer.compileAsync(this.passScene, camera); } catch { /* compilé à la première image */ }
    }
    renderer.setRenderTarget(old);
  }

  /** Met à jour les uniforms depuis le champ. flash : { position, level } ou null. */
  update(flash) {
    const u = this.march.uniforms, f = this.field;
    u.uLayer.value.set(f.base, f.top, f.cover, 1 / f.soft);
    u.uShape.value.set(f.type, f.tower, f.sigma, f.oy);
    u.uDrift.value.set(f.ox, f.oz);
    if (flash && flash.level > 0.003 && flash.t < 2.5) u.uBolt.value.set(flash.position.x, flash.position.y, flash.position.z, flash.level);
    else u.uBolt.value.w = 0;
    // Un éclair change la lumière d'une image à l'autre : l'historique est alors presque ignoré.
    const change = Math.abs(u.uBolt.value.w - this.lastBolt);
    this.lastBolt = u.uBolt.value.w;
    this.keep = 0.9 * (1 - 0.6 * Math.min(1, change * 8));
  }

  #resize(w, h) {
    if (this.size.x === w && this.size.y === h) return;
    this.size.set(w, h);
    const lw = Math.max(64, Math.round(w * this.scale)), lh = Math.max(36, Math.round(h * this.scale));
    this.low.set(lw, lh);
    this.rtMarch.setSize(lw, lh); this.rtA.setSize(lw, lh); this.rtB.setSize(lw, lh); this.rtFull.setSize(w, h);
    this.valid = false;
  }

  #run(renderer, camera) {
    const en = this.composite.uniforms.uEnabled;
    en.value = 0;
    if (!this.enabled || camera !== this.ctx.camera || this.busy) return;
    const out = renderer.getRenderTarget(), depth = out?.depthTexture;
    if (!depth || out.samples > 0) { if (++this.misses > 3) this.supported = false; return; }
    this.misses = 0;
    this.#resize(out.width, out.height);

    // Axes du pixel : rayon de composante avant égale à 1.
    const me = camera.matrixWorld.elements, pe = camera.projectionMatrix.elements, r = this.ray;
    e.set(-me[8], -me[9], -me[10]);
    r.uRayX.value.set(me[0], me[1], me[2]).divideScalar(pe[0]);
    r.uRayY.value.set(me[4], me[5], me[6]).divideScalar(pe[5]);
    r.uRayC.value.copy(e).addScaledVector(r.uRayX.value, pe[8]).addScaledVector(r.uRayY.value, pe[9]);
    r.uDepthParams.value.set(camera.near, camera.far, renderer.capabilities.reversedDepthBuffer ? 1 : 0, 0);
    // Résolution dynamique : la scène n'occupe que le coin utile de la cible.
    const vp = out.viewport;
    r.uUvScale.value.set(vp.z / out.width, vp.w / out.height);
    this.rtFull.viewport.copy(vp);
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.lastPos.distanceToSquared(camera.position) > 250 * 250) this.valid = false;

    const m = this.march.uniforms, t = this.temporal.uniforms, f = this.resolve.uniforms;
    m.uSteps.value = Math.max(12, Math.round(this.march.defines.STEPS * (this.ctx.quality.adapt?.clouds ?? 1)));
    m.uDepth.value = depth; f.uDepth.value = depth;
    m.uFrame.value = this.frame = (this.frame + 1) % 1024;
    m.uPixel.value = (2 / pe[5] / this.low.y);

    this.busy = true;
    const auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    this.#pass(renderer, camera, this.march, this.rtMarch);
    t.uCurrent.value = this.rtMarch.textures[0]; t.uMeta.value = this.rtMarch.textures[1];
    t.uHistory.value = this.rtB.textures[0]; t.uHistoryMeta.value = this.rtB.textures[1];
    t.uBlend.value = this.valid ? this.keep : 0;
    this.#pass(renderer, camera, this.temporal, this.rtA);
    f.uCloud.value = this.rtA.textures[0]; f.uMeta.value = this.rtA.textures[1];
    this.#pass(renderer, camera, this.resolve, this.rtFull);
    renderer.setRenderTarget(out);
    renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows;
    this.busy = false;

    const swap = this.rtA; this.rtA = this.rtB; this.rtB = swap;
    this.prevViewProj.copy(this.viewProj); this.lastPos.copy(camera.position);
    this.valid = true; en.value = 1;
  }

  #pass(renderer, camera, material, target) {
    this.passMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.passScene, camera);
  }

  dispose() {
    for (const x of [this.rtMarch, this.rtA, this.rtB, this.rtFull, this.volume, this.blue, this.march, this.temporal, this.resolve, this.composite, this.object.geometry, this.passMesh.geometry]) x.dispose();
  }
}
