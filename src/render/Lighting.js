import * as THREE from 'three';
import { atmos } from './atmosphere.js';
import { moonDirection, sunDirection } from './astro.js';
import { SkyModel, smooth } from './SkyModel.js';
import { TerrainShadow } from './TerrainShadow.js';
import { EnvMap } from './EnvMap.js';

const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _l = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _p = new THREE.Matrix4(), _s = [0, 0, 0];
const UP = new THREE.Vector3(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/**
 * Éclairage global : astres, ciel, brouillard, ombres, environnement. Écrit ctx.env et atmos.
 *
 * Entrées météo lues dans ctx.env (toutes facultatives) : cloudCover, cloudBase, cloudTop, rain, wetness,
 * lightning, weatherFog (densité de base, 1/m ; temps clair ≈ 2,8e-5, brouillard ≈ 2e-3) et
 * weatherFogTop (épaisseur caractéristique de la nappe en m, sinon déduite de la densité).
 * Sorties supplémentaires : env.exposure (exposition finale), env.overcast (0..1 vu de la caméra).
 */
export class Lighting {
  constructor(ctx) {
    this.ctx = ctx;
    this.sky = new SkyModel();
    this.key = { sun: 9, alt: 9, o: 9, dim: 9, night: 9, f: 9 };
    this.envKey = { y: 9, l: 0, r: 0 };
    this.mistBase = null; this._radius = 0; this._frame = 0; this._time = null;
    const light = this.sun = new THREE.DirectionalLight(0xffffff, 3);
    light.name = 'soleil';
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x808080, 1);
    ctx.scene.add(light, light.target, this.hemi);
    ctx.env.exposure = 1; ctx.env.overcast = 0;
  }

  async init(onProgress = () => {}) {
    const { ctx } = this;
    const pause = (p) => { onProgress(p); return new Promise((r) => setTimeout(r, 0)); };
    await this.sky.init((p) => pause((p || 0) * 0.5));
    this.relief = new TerrainShadow(ctx.world, ctx.quality.id === 'eco' ? 256 : 512);
    await this.relief.init((p) => pause(0.5 + p * 0.45));
    atmos.uTerrainShadow.value = this.relief.tex;
    atmos.uTerrainShadowInfo.value.set(1 / ctx.world.size, TerrainShadow.YOFF, 0, 1);
    this.envMap = new EnvMap(ctx.renderer, ctx.scene);
    this.applyQuality(ctx.quality);
    this.update(0);
    this.envMap.setSize(ctx.quality.envMapSize);
    this._off = [
      ctx.bus.on('quality', (q) => { this.applyQuality(q); this.envMap.setSize(q.envMapSize); }),
    ];
    // Les cibles GPU perdent leur contenu avec le contexte ; les tables CPU, elles, sont intactes.
    this._restored = () => { atmos.uSkyLUT.value.needsUpdate = true; this.relief.tex.needsUpdate = true; this.envMap.renderAll(); this.sun.shadow.needsUpdate = true; };
    ctx.canvas.addEventListener('webglcontextrestored', this._restored);
    onProgress(1);
  }

  applyQuality(q) {
    const l = this.sun, s = l.shadow;
    this.ctx.renderer.shadowMap.enabled = true; // constant : évite de recompiler tous les matériaux
    l.castShadow = !!q.shadows;
    if (!q.shadows) this._freeShadow();
    else if (s.mapSize.x !== q.shadowMapSize || !s.map) { this._freeShadow(); s.mapSize.set(q.shadowMapSize, q.shadowMapSize); s.map = this._shadowTarget(q.shadowMapSize); }
    s.radius = 1.25; s.bias = 0; s.normalBias = 0;
    this._radius = 0;
  }

  _freeShadow() { const s = this.sun.shadow; s.map?.depthTexture?.dispose(); s.map?.dispose(); s.map = null; }
  /** Cible d'ombre : celle de three porte une couleur RGBA8 inutile (16,8 Mo en 2048²) ; un canal suffit. */
  _shadowTarget(n) {
    const t = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const d = t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.name = 'soleil.shadowMap'; d.format = THREE.DepthFormat;
    const rev = this.ctx.renderer.capabilities.reversedDepthBuffer, c = this.sun.shadow.camera;
    d.compareFunction = rev ? THREE.GreaterEqualCompare : THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    c._reversedDepth = rev; c.updateProjectionMatrix(); return t;       // three ne le fait qu'en créant lui-même la carte
  }

  reset() { this._time = null; this.mistBase = null; }

  update(dt) {
    const { ctx, sky } = this, { env, camera } = ctx;
    if (!sky.table) return;
    this._frame++;
    if (ctx.playing && !ctx.paused && env.dayLength > 0 && ctx.settings.get('dayCycle')) {
      env.timeOfDay = (env.timeOfDay + dt * 24 / env.dayLength) % 24;
    }
    sunDirection(env.timeOfDay, env.sunDir); moonDirection(env.timeOfDay, env.moonDir);
    const jump = this._time === null || Math.abs(env.timeOfDay - this._time) > 0.05; this._time = env.timeOfDay;
    const sy = env.sunDir.y, elev = Math.asin(sy) * 57.2958, camY = camera.position.y, altKm = Math.max(0.1, camY / 1000);
    const night = env.night = 1 - smooth(-9.5, -3.5, elev);
    const moonUp = smooth(-0.02, 0.18, env.moonDir.y);
    sky.setSun(sy);

    // --- météo vue de la caméra : au-dessus de la couche, le soleil revient ---
    const above = smooth(env.cloudBase, Math.max(env.cloudTop, env.cloudBase + 200), camY);
    const cover = env.cloudCover || 0, storm = env.rain || 0;
    const fogD = env.weatherFog ?? 2.8e-5;
    const thick = smooth(1.2e-4, 1.2e-3, fogD);
    const falloff = env.weatherFogTop ? 1 / env.weatherFogTop : lerp(0.00035, 0.0034, thick);
    const base = this._valley(dt, jump);
    const fogTau = fogD / falloff * Math.exp(-Math.max(camY - base, 0) * falloff);
    const fogO = thick * (1 - Math.exp(-fogTau * 0.45));
    const cloudO = smooth(0.5, 0.97, cover) * (1 - above);
    const o = env.overcast = 1 - (1 - cloudO) * (1 - fogO * 0.92);
    const dim = lerp(1, lerp(0.36, 0.62, thick), cloudO) * (1 - 0.42 * storm * (1 - above)) * lerp(1, 0.94, fogO);

    // --- astre dominant ---
    const S = sky.sunLight(sy, Math.max(altKm, 2.2), sky.sunRgb);
    const direct = (1 - 0.94 * cloudO) * (1 - 0.88 * fogO) * (1 - 0.12 * Math.min(1, cover / 0.5) * (1 - above));
    const useMoon = elev < -2.2 && lum(S) < 0.004;
    const L = useMoon ? env.moonDir : env.sunDir, I = atmos.uSunColor.value;
    if (useMoon) { const k = 1.35 * moonUp * smooth(2.5, 8, -elev) * direct; I.setRGB(0.52 * k, 0.7 * k, k); }
    else I.setRGB(S[0] * direct, S[1] * direct, S[2] * direct);
    atmos.uSunDir.value.copy(L);
    env.sunIntensity = Math.max(I.r, I.g, I.b);
    if (env.sunIntensity > 1e-5) env.sunColor.copy(I).multiplyScalar(1 / env.sunIntensity);
    this.sun.color.copy(env.sunColor); this.sun.intensity = env.sunIntensity;
    // lumière des nuages, en altitude
    const C = atmos.uCloudLightColor.value;
    if (elev > -4.5) { sky.sunLight(sy, 6.5, _s); C.setRGB(_s[0], _s[1], _s[2]); atmos.uCloudLightDir.value.copy(env.sunDir); }
    else { const k = 0.5 * moonUp * smooth(4.5, 9, -elev); C.setRGB(0.52 * k, 0.7 * k, k); atmos.uCloudLightDir.value.copy(env.moonDir); }

    this._sky(env, altKm, o, dim, 1 - smooth(-8.5, -0.5, elev), moonUp, sy, jump);
    this._ambient(env, storm, elev, night);
    this._fog(env, fogD, falloff, thick, o, base, night);

    atmos.uWetness.value = env.wetness || 0; atmos.uNight.value = night;
    this.relief.update(dt, L, 1.2, ctx.slots);
    atmos.uTerrainShadowInfo.value.z = this.relief.mix;
    this._shadow(L);
    this._environment(env, L, jump);
    env.exposure = 1.04 + 0.27 * (1 - smooth(-3, 12, elev)) + 0.35 * night - 0.06 * smooth(3000, 7000, camY) + 0.22 * o;
    ctx.renderer.toneMappingExposure = env.exposure;
  }

  /** Niveau lissé du fond de vallée proche, base des nappes. */
  _valley(dt, jump) {
    const p = this.ctx.camera.position;
    if (this._frame % 30 === 1 || this.mistBase === null) this._target = this.relief.valleyLevel(p.x, p.z);
    if (this.mistBase === null || jump) this.mistBase = this._target;
    this.mistBase += (this._target - this.mistBase) * Math.min(1, dt * 0.25);
    return this.mistBase;
  }

  _sky(env, altKm, o, dim, night, moonUp, sy, jump) {
    const { sky, key: k } = this, su = atmos;
    su.uSkySunDir.value.copy(env.sunDir);
    const h = Math.hypot(env.sunDir.x, env.sunDir.z) || 1; su.uSkySunAz.value.set(env.sunDir.x / h, env.sunDir.z / h);
    const changed = Math.abs(k.sun - sy) > 2.5e-4 || Math.abs(k.alt - altKm) > 0.04 || Math.abs(k.o - o) > 0.004 || Math.abs(k.dim - dim) > 0.004 || Math.abs(k.night - night) > 0.004;
    if (!jump && (!changed || (this.ctx.slots && !this.ctx.slots.claim('ciel')))) return;
    k.sun = sy; k.alt = altKm; k.o = o; k.dim = dim; k.night = night;
    const tex = su.uSkyLUT.value;
    sky.compose({ altKm, overcast: o, dim, night, moon: moonUp, sinElev: sy }, tex.image.data);
    tex.needsUpdate = true;
    su.uSkyMie.value.setRGB(sky.mieTint[0], sky.mieTint[1], sky.mieTint[2]);
  }

  _ambient(env, storm, elev, night) {
    const A = this.sky.ambSky, I = atmos.uSunColor.value, y = Math.max(0, atmos.uSunDir.value.y);
    // la nuit, l'œil (l'exposition) est ouvert : l'éclair ne doit être qu'une lueur bleutée
    const f = (env.lightning || 0) * (0.35 + 0.65 * storm) * lerp(1, 0.16, night);
    atmos.uFlash.value.setRGB(0.42 * f, 0.5 * f, 0.72 * f);
    // versants opposés éclairés : un peu de lumière chaude revient dans les ombres
    const b = 0.105 * (0.25 + 0.75 * y), m = 0.24 * lum(A), a = 1.2 + 1.3 * smooth(9, 0, elev) * (1 - 0.35 * night) + 3.6 * smooth(1, -3.5, elev) * (1 - night);
    const sky = env.ambientSky.setRGB(A[0] * a + m + I.r * b + 1.5 * f, A[1] * a + m + I.g * b + 1.8 * f, A[2] * a * 0.86 + m + I.b * b + 2.4 * f);
    env.ambientGround.setRGB(0.17 * (sky.r + I.r * y) , 0.165 * (sky.g + I.g * y), 0.125 * (sky.b + I.b * y));
    atmos.uAmbSky.value.copy(sky); atmos.uAmbGround.value.copy(env.ambientGround);
    this.hemi.color.copy(sky); this.hemi.groundColor.copy(env.ambientGround); this.hemi.intensity = 1;
  }

  _fog(env, fogD, falloff, thick, o, base, night) {
    const H = this.sky.horizon, W = this.sky.sunward, F = atmos.uFlash.value;
    // l'air est plus chargé au petit matin, plus limpide après midi
    const t = env.timeOfDay, dawn = smooth(3.5, 6, t) * (1 - smooth(7.5, 10.5, t)), dusk = smooth(18.5, 20.8, t) * (1 - smooth(21.5, 23.5, t));
    env.fogDensity = fogD * (1 + 0.55 * dawn + 0.3 * dusk);
    env.fogHeightFalloff = falloff;
    env.fogColor.setRGB(H[0] + F.r, H[1] + F.g, H[2] + F.b); env.sunScatter.setRGB(W[0], W[1], W[2]);
    atmos.uFogColor.value.copy(env.fogColor); atmos.uSunScatter.value.copy(env.sunScatter);
    atmos.uFogDensity.value = env.fogDensity; atmos.uFogHeight.value = falloff;
    atmos.uFogBase.value = base;
    const g = Math.min(1, Math.max(thick * 1.5, o * 0.9, env.rain || 0));
    atmos.uFogTint.value.set(lerp(0.58, 1, g), lerp(0.95, 1, g), lerp(1.55, 1, g));
    const wet = Math.min(1, (env.wetness || 0) * 0.8);
    atmos.uMist.value.set(1.9e-4 * Math.max(dawn, 0.3 * dusk, 0.25 * night, 0.55 * wet) * (1 - thick), 0.011, base);
  }

  /** Shadow map orthographique centrée sur l'avion, étendue selon la hauteur, calée au texel. */
  _shadow(L) {
    const { ctx, sun } = this, a = ctx.aircraft, cam = ctx.camera, q = ctx.quality;
    if (a && !q.shadows) this._analytic(a, L); else atmos.uPlaneShadowSize.value.z = 0;
    const show = a ? null : ctx.cam?.stage?.visual, s = sun.shadow, focus = _c.copy(a ? a.render.position : show ? show.group.position : cam.position); // show : avion exposé au menu
    const agl = a ? Math.max(0, a.state.agl || 0) : 200, span = a?.spec.wingSpan || 12;
    // Près du sol : carte serrée et nette. En altitude : portée maximale. Très haut : l'avion seul.
    const want = show ? 55 : !a ? q.shadowDistance : agl > 900 ? span * 1.6 : Math.min(q.shadowDistance, Math.max(q.shadowDistance * 0.12, 65) + agl * 2.2);
    if (!this._radius || want > this._radius * 1.18 || want < this._radius * 0.8) this._radius = want;
    const R = this._radius;
    if (a && R > span * 3) { // décale la zone vers ce que voit la caméra, en gardant l'avion dedans
      cam.getWorldDirection(_u); _u.y = 0;
      if (_u.lengthSq() > 1e-4) focus.addScaledVector(_u.normalize(), Math.max(0, R - span * 2.5) * 0.6);
    }
    _l.copy(L); if (_l.y < 0.03) { _l.y = 0.03; _l.normalize(); }
    // repère lumière stable, même au zénith
    _r.crossVectors(Math.abs(_l.y) > 0.999 ? _u.set(0, 0, 1) : UP, _l).normalize(); _u.crossVectors(_l, _r);
    const texel = 2 * R / s.mapSize.x, x = Math.round(focus.dot(_r) / texel) * texel, y = Math.round(focus.dot(_u) / texel) * texel;
    const depth = R > span * 3 ? 1500 : 60, z = focus.dot(_l);
    sun.target.position.set(0, 0, 0).addScaledVector(_r, x).addScaledVector(_u, y).addScaledVector(_l, z);
    sun.position.copy(sun.target.position).addScaledVector(_l, depth);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    const c = s.camera;
    if (c.right !== R || c.far !== depth * 2) {
      c.left = c.bottom = -R; c.right = c.top = R; c.near = 0; c.far = depth * 2; c.updateProjectionMatrix();
    }
    s.normalBias = texel * 1.1; s.bias = -(texel * 0.6 + 0.02) / (depth * 2);
    s.intensity = 1;
  }

  /** Ombre analytique du mode éco (aucune shadow map). */
  _analytic(a, L) {
    const span = a.spec.wingSpan || 11, len = a.spec.length || span * 0.85;
    // plan de l'avion ; le rayon solaire sert d'axe Y
    _q.copy(a.render.quaternion);
    _r.set(1, 0, 0).applyQuaternion(_q); _u.set(0, 0, 1).applyQuaternion(_q); _l.copy(L);
    const facing = Math.abs(_c.crossVectors(_u, _r).dot(_l));
    _m.makeBasis(_r, _l, _u); _p.makeTranslation(-a.render.position.x, -a.render.position.y, -a.render.position.z);
    atmos.uPlaneShadow.value.copy(_m).invert().multiply(_p);
    atmos.uPlaneShadowSize.value.set(span / 2, len / 2, smooth(0.08, 0.3, facing) * smooth(0.02, 0.12, L.y), 0.0055);
  }

  /** Le ciel n'est redessiné dans la carte de reflets que s'il a sensiblement changé, un niveau par image. */
  _environment(env, L, jump) {
    const k = this.envKey, I = atmos.uSunColor.value, A = this.sky.ambSky, l = lum(A) + 0.3 * env.sunIntensity;
    // sol vu dans les reflets, lumineux au soleil
    const y = Math.max(0, L.y), g = this.envMap.uniforms.uGround.value;
    g.setRGB((A[0] + I.r * y) * 0.042, (A[1] + I.g * y) * 0.05, (A[2] + I.b * y) * 0.03);
    if (jump && this.envMap.rt) { this.envMap.renderAll(); }
    else if (Math.abs(k.y - L.y) > 0.012 || Math.abs(l - k.l) > 0.04 * k.l + 1e-3) this.envMap.request();
    else { this._envStep(); return; }
    k.y = L.y; k.l = l; this._envStep();
  }
  _envStep() { const e = this.envMap; if (e.pending && (!this.ctx.slots || this.ctx.slots.claim('reflets'))) e.step(); }

  dispose() {
    this._off?.forEach((f) => f());
    this.ctx.canvas.removeEventListener('webglcontextrestored', this._restored);
    this._freeShadow(); this.envMap?.rt?.dispose(); this.relief?.tex.dispose();
  }
}
