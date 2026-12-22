import * as THREE from 'three';
import { atmos } from './atmosphere.js';
import { FullscreenQuad, BLIT_VERT } from './FullscreenQuad.js';
import { BLOOM_DOWN, BLOOM_UP, FINAL, RAYS_BLUR, RAYS_MASK } from './postShaders.js';

/**
 * CHAÎNE D'IMAGE HDR. Cible demi-flottante unique, puis une seule passe finale plein écran (FXAA, bloom,
 * rayons, chaleur, flou de vitesse, étalonnage, ACES, sRGB, tramage). quality.post === false : rendu direct.
 *
 * API pour les autres modules (ctx.systems.post) — à n'utiliser que si `post.active` :
 *
 *  post.addPass({ name, order, render(renderer, inputRT, depthTexture, post) }) → fonction de retrait
 *     Appelée après la scène, AVANT rayons et bloom, par `order` croissant. `inputRT` est la couleur HDR
 *     linéaire de la scène SANS profondeur attachée : `depthTexture` peut donc être lue tout en composant
 *     dedans par mélange (typiquement CustomBlending One / SrcAlpha pour rgb = lumière, a = transmittance).
 *     Un nuage quart de résolution : rendre d'abord dans ses propres cibles, puis setRenderTarget(inputRT) et
 *     un triangle plein écran. Le renderer est rendu avec autoClear = false ; la cible courante est libre.
 *     Ne pas échantillonner `post.colorTarget.texture` pendant qu'on écrit dans inputRT (permis sinon).
 *
 *  post.colorTarget    cible de la scène (texture RGBA16F linéaire) ; post.depthTexture  DepthTexture 32F
 *  post.uvScale        Vector2 partagé : fraction utile de la cible (résolution dynamique). TOUTE lecture de
 *                      colorTarget/depthTexture en uv écran 0..1 se fait à `uv * uvScale`.
 *  post.renderSize     Vector2 : taille utile en pixels
 *  DEPTH_GLSL (export) `float depthToViewZ(float d)` et `bool depthIsSky(float d)`, compatibles profondeur
 *                      inversée ; demande l'uniform `uDepthParams` : post.depthParams (à partager).
 *  post.setRenderScale(s)   0.5..1, change le sous-viewport sans rien réallouer
 *  post.heatSources[]  { position:Vector3 (monde), strength 0..1, radius (m) } : tableau modifiable, 4 lus au plus
 *  post.speedBlur      0..1 flou radial de vitesse
 *  post.compileAsync(scene, camera)   compile les matériaux pour la cible HDR (à appeler au chargement)
 */
export { DEPTH_GLSL } from './postShaders.js';

const MIPS = 6, _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector2();
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

export class PostFX {
  constructor(ctx) {
    this.ctx = ctx;
    this.passes = []; this.heatSources = []; this.speedBlur = 0;
    this.uvScale = new THREE.Vector2(1, 1); this.renderSize = new THREE.Vector2(1, 1);
    this.depthParams = { value: new THREE.Vector4(0.6, 90000, 0, 0) };
    this.scale = 1; this.width = 0; this.height = 0;
    this.quad = new FullscreenQuad();
    const r = ctx.renderer;
    this.supported = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    const mat = (name, fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({
      name, vertexShader: BLIT_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...extra,
    });
    const v2 = () => ({ value: new THREE.Vector2(1, 1) });
    this.mDown = mat('bloom-', BLOOM_DOWN, { tSrc: { value: null }, uTexel: v2(), uUv: v2(), uFirst: { value: 0 } });
    this.mUp = mat('bloom+', BLOOM_UP, { tSrc: { value: null }, uTexel: v2(), uGain: { value: 1 } }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.mMask = mat('rayons-masque', RAYS_MASK, { tSrc: { value: null }, tDepth: { value: null }, uUv: { value: this.uvScale }, uSun: { value: new THREE.Vector3() }, uDepthParams: this.depthParams });
    this.mBlur = mat('rayons-flou', RAYS_BLUR, { tSrc: { value: null }, uSun: this.mMask.uniforms.uSun, uStep: { value: 1 } });
    this.uFinal = {
      tScene: { value: null }, tBloom: { value: null }, tRays: { value: null },
      uUv: { value: this.uvScale }, uTexel: v2(), uAspect: { value: 2 }, uTime: atmos.uTime, uNight: atmos.uNight,
      uExposure: { value: 1 }, uBloom: { value: 0 }, uRays: { value: new THREE.Color(0, 0, 0) }, uSpeed: { value: 0 }, uFxaa: { value: 1 },
      uHeat: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uHeatN: { value: 0 },
    };
    this.mFinal = mat('image finale', FINAL, this.uFinal);
  }

  init() { this._configure(); this._off = this.ctx.bus.on('quality', () => { this._configure(); }); this._restored = () => { this._fbo = null; }; this.ctx.canvas.addEventListener('webglcontextrestored', this._restored); }

  /** Vrai si la chaîne HDR est en service (sinon rendu direct). */
  get active() { return this.supported && !!this.ctx.quality.post; }

  _configure() {
    const s = this.ctx.size;
    if (this.active) this.resize(s.w, s.h, s.dpr); else this._free();
  }

  resize(w, h, dpr) {
    if (!this.active) return;
    const W = Math.max(2, Math.floor(w * dpr)), H = Math.max(2, Math.floor(h * dpr));
    if (this.colorTarget && W === this.width && H === this.height) return;
    this._free();
    this.width = W; this.height = H;
    const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    // flou et rayons : sans alpha ni signe, deux à quatre fois moins de mémoire et de bande passante que RGBA16F
    const compact = this.ctx.renderer.extensions.has('EXT_color_buffer_float');
    const glow = compact ? { ...opt, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : opt, beam = compact ? { ...opt, format: THREE.RedFormat } : opt;
    const depth = this.depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType);
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.colorTarget = new THREE.WebGLRenderTarget(W, H, { ...opt, depthTexture: depth, depthBuffer: true, stencilBuffer: false, samples: 0 });
    // même texture couleur, sans profondeur : cible de composition des passes ajoutées
    this.compositeTarget = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
    this.mips = [];
    for (let i = 0, a = W, b = H; i < MIPS; i++) {
      a = Math.max(2, a >> 1); b = Math.max(2, b >> 1);
      this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...glow, depthBuffer: false }));
    }
    const qw = Math.max(2, W >> 2), qh = Math.max(2, H >> 2);
    this.rays = [0, 1].map(() => new THREE.WebGLRenderTarget(qw, qh, { ...beam, depthBuffer: false }));
    this._applyScale();
  }

  setRenderScale(s) {
    s = Math.min(1, Math.max(0.5, s));
    if (Math.abs(s - this.scale) < 1e-3) return;
    this.scale = s; this._applyScale();
  }

  _applyScale() {
    if (!this.colorTarget) return;
    const w = Math.max(2, Math.round(this.width * this.scale)), h = Math.max(2, Math.round(this.height * this.scale));
    this.renderSize.set(w, h); this.uvScale.set(w / this.width, h / this.height);
    for (const t of [this.colorTarget, this.compositeTarget]) { t.viewport.set(0, 0, w, h); t.scissor.set(0, 0, w, h); t.scissorTest = this.scale < 1; }
  }

  _free() {
    if (!this.colorTarget) return;
    if (this._fbo) { this.ctx.renderer.getContext().deleteFramebuffer(this._fbo); this._fbo = null; }
    this.colorTarget.dispose(); this.depthTexture.dispose(); this.compositeTarget.dispose();
    this.mips.forEach((m) => m.dispose()); this.rays.forEach((m) => m.dispose());
    this.colorTarget = this.depthTexture = this.compositeTarget = null; this.mips = this.rays = null;
  }

  addPass(pass) {
    this.passes.push(pass); this.passes.sort((a, b) => (a.order || 0) - (b.order || 0));
    return () => this.removePass(pass);
  }
  removePass(pass) { const i = this.passes.indexOf(pass); if (i >= 0) this.passes.splice(i, 1); }

  /** Compile pour la cible réellement utilisée : évite la recompilation de tous les matériaux à la 1re image. */
  async compileAsync(scene, camera) {
    const r = this.ctx.renderer;
    if (!this.active || !this.colorTarget) return r.compileAsync(scene, camera);
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.colorTarget);
    const p = r.compileAsync(scene, camera);
    for (const m of [this.mDown, this.mUp, this.mMask, this.mBlur]) this.quad.compile(r, m);
    r.setRenderTarget(null);
    this.quad.compile(r, this.mFinal);
    r.setRenderTarget(prev);
    return p;
  }

  /** Framebuffer partageant la texture couleur de la scène, reconstruit après perte de contexte. */
  _bindComposite() {
    if (this._fbo) return;
    const r = this.ctx.renderer, gl = r.getContext(), tex = r.properties.get(this.colorTarget.texture).__webglTexture;
    const fbo = this._fbo = gl.createFramebuffer();
    r.state.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    r.setRenderTargetFramebuffer(this.compositeTarget, fbo);
  }

  render() {
    const { ctx } = this, { renderer: r, scene, camera } = ctx;
    if (!this.active || !this.colorTarget) { r.setRenderTarget(null); r.render(scene, camera); return; }
    const gl = r.getContext();
    if (gl.isContextLost()) return;
    const q = ctx.quality, auto = r.autoClear;
    this.depthParams.value.set(camera.near, camera.far, r.capabilities.reversedDepthBuffer ? 1 : 0, 0);

    r.setRenderTarget(this.colorTarget);
    r.render(scene, camera);
    const rays = q.godrays ? this._sunOnScreen(camera) : 0;
    r.autoClear = false;
    if (this.passes.length) {
      this._bindComposite();
      for (const p of this.passes) p.render(r, this.compositeTarget, this.depthTexture, this);
    }
    if (rays > 0) this._rays(rays); else this.uFinal.uRays.value.setRGB(0, 0, 0);
    // La profondeur n'est plus lue : inutile de l'écrire en mémoire sur les GPU à tuiles.
    r.setRenderTarget(this.colorTarget);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, DEPTH_ATTACHMENT);
    if (q.bloom) this._bloom();
    this._final(q, camera);
    r.autoClear = auto;
  }

  _bloom() {
    const { mips, mDown: d, mUp: u, ctx: { renderer: r } } = this;
    let src = this.colorTarget;
    for (let i = 0; i < MIPS; i++) {
      d.uniforms.tSrc.value = src.texture; d.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      d.uniforms.uFirst.value = i === 0 ? 1 : 0;
      if (i === 0) d.uniforms.uUv.value.copy(this.uvScale); else d.uniforms.uUv.value.set(1, 1);
      this.quad.render(r, d, mips[i]); src = mips[i];
    }
    for (let i = MIPS - 1; i > 0; i--) {
      u.uniforms.tSrc.value = mips[i].texture; u.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
      u.uniforms.uGain.value = 0.85;
      this.quad.render(r, u, mips[i - 1]);
    }
  }

  /** Force des rayons selon la présence du soleil près du cadre ; 0 = passe sautée. */
  _sunOnScreen(camera) {
    const env = this.ctx.env, S = this.ctx.systems.lighting?.sky.sunRgb;
    if (!S || env.sunDir.y < -0.03) return 0;
    _v.copy(env.sunDir).multiplyScalar(1000).add(camera.position);
    _w.copy(env.sunDir).transformDirection(camera.matrixWorldInverse);
    if (_w.z > -0.05) return 0;
    _v.project(camera);
    const m = Math.max(Math.abs(_v.x), Math.abs(_v.y)), k = clamp01((1.5 - m) / 0.45) * (1 - (env.overcast || 0)) ** 2;
    if (k < 0.01) return 0;
    this.mMask.uniforms.uSun.value.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, camera.aspect);
    return k;
  }

  _rays(k) {
    const { rays, mMask, mBlur, ctx: { renderer: r, env, systems } } = this, S = systems.lighting.sky.sunRgb;
    mMask.uniforms.tSrc.value = this.colorTarget.texture; mMask.uniforms.tDepth.value = this.depthTexture;
    this.quad.render(r, mMask, rays[0]);
    mBlur.uniforms.tSrc.value = rays[0].texture; mBlur.uniforms.uStep.value = 0.11; this.quad.render(r, mBlur, rays[1]);
    mBlur.uniforms.tSrc.value = rays[1].texture; mBlur.uniforms.uStep.value = 0.022; this.quad.render(r, mBlur, rays[0]);
    this.uFinal.tRays.value = rays[0].texture;
    // plus marqués quand le soleil rase et que l'air est chargé
    const low = 1 - clamp01(env.sunDir.y / 0.6), haze = Math.min(2, env.fogDensity / 2.8e-5), g = 0.075 * k * (0.35 + 0.65 * low) * (0.7 + 0.3 * haze);
    this.uFinal.uRays.value.setRGB(S[0] * g, S[1] * g, S[2] * g);
  }

  _heat(q, camera) {
    let n = 0;
    if (q.heatHaze) for (let i = 0; i < this.heatSources.length && n < 4; i++) {
      const h = this.heatSources[i];
      if (!(h.strength > 0.01)) continue;
      _w.copy(h.position).applyMatrix4(camera.matrixWorldInverse);
      if (_w.z > -0.5) continue;
      const size = h.radius / (-_w.z * Math.tan(camera.fov * Math.PI / 360)) * 0.5;
      _v.copy(h.position).project(camera);
      this.uFinal.uHeat.value[n++].set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, size, h.strength);
    }
    this.uFinal.uHeatN.value = n;
  }

  _final(q, camera) {
    const { uFinal: u, ctx } = this;
    u.tScene.value = this.colorTarget.texture; u.tBloom.value = this.mips[0].texture;
    if (!u.tRays.value) u.tRays.value = this.rays[0].texture;
    u.uTexel.value.set(1 / this.width, 1 / this.height);
    u.uAspect.value = camera.aspect;
    u.uExposure.value = ctx.env.exposure ?? 1;
    u.uBloom.value = q.bloom ? 0.062 + 0.03 * atmos.uNight.value : 0;
    u.uSpeed.value = clamp01(this.speedBlur);
    u.uFxaa.value = q.antialias === 'fxaa' ? 1 : 0;
    this._heat(q, camera);
    this.quad.render(ctx.renderer, this.mFinal, null);
  }

  dispose() {
    this._off?.(); this.ctx.canvas.removeEventListener('webglcontextrestored', this._restored);
    this._free(); [this.mDown, this.mUp, this.mMask, this.mBlur, this.mFinal].forEach((m) => m.dispose()); this.quad.dispose();
  }
}
const DEPTH_ATTACHMENT = [0x8D00];
