import * as THREE from 'three';
import { atmos, ATMOS_PARS } from '../../render/atmosphere.js';

const MAX = 1500;
const NEAR_CELL = 620, NEAR_R = 13, FAR_CELL = 1350, FAR_R = 15;   // rayons en cellules
const PER_FRAME = 90;
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const hash = (i, j, k) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * Nuages en imposteurs instanciés (mode économique). Les flocons sont semés dans le même champ de densité
 * que les volumétriques, par petites tranches à chaque image, puis triés du fond vers l'avant.
 */
export class SpriteClouds {
  constructor(ctx, field, volumeTexture) {
    this.ctx = ctx; this.field = field; this.enabled = false;
    this.pos = new Float32Array(MAX * 4); this.info = new Float32Array(MAX * 4);
    this.wPos = new Float32Array(MAX * 4); this.wInfo = new Float32Array(MAX * 4);
    this.dist = new Float32Array(MAX); this.order = new Uint16Array(MAX);
    this.n = 0; this.step = 0; this.grid = 0;
    this.originX = 0; this.originZ = 0; this.dx = 0; this.dz = 0;
    this.byDist = (a, b) => this.dist[b] - this.dist[a];

    const g = this.geometry = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 4).setUsage(THREE.DynamicDrawUsage);
    this.aInfo = new THREE.InstancedBufferAttribute(this.info, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPos', this.aPos); g.setAttribute('aInfo', this.aInfo);
    g.instanceCount = 0;
    this.uniforms = { ...atmos, uVolume: { value: volumeTexture }, uDrift: { value: new THREE.Vector2() }, uBolt: { value: new THREE.Vector4() } };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */`
      attribute vec4 aPos, aInfo;
      uniform vec2 uDrift;
      varying vec2 vQ; varying vec4 vInfo; varying highp vec3 vC; varying float vR, vNear;
      varying vec3 vX, vY;
      void main(){
        vec3 c = aPos.xyz + vec3(uDrift.x, 0.0, uDrift.y);
        vec3 v = c - cameraPosition; float dist = length(v);
        vec3 f = v / dist;
        vec3 x = normalize(cross(f, abs(f.y) > 0.98 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0))), y = cross(x, f);
        vQ = position.xy; vInfo = aInfo; vC = c; vR = aPos.w; vX = x; vY = y;
        vNear = smoothstep(0.35, 1.15, dist / aPos.w);
        vec3 p = c + (x * position.x + y * position.y * 0.72) * aPos.w;
        gl_Position = vNear <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
      fragmentShader: /* glsl */`
      precision highp float; precision highp sampler3D;
      ${ATMOS_PARS}
      uniform sampler3D uVolume; uniform vec4 uBolt;
      varying vec2 vQ; varying vec4 vInfo; varying highp vec3 vC; varying float vR, vNear;
      varying vec3 vX, vY;
      void main(){
        float r2 = dot(vQ, vQ);
        if (r2 > 1.0) discard;
        vec3 s = vec3(vQ.x, vQ.y * 0.8, vInfo.w * 7.3);
        float big = texture(uVolume, s * 0.21 + vInfo.w).r, fine = texture(uVolume, s * 0.55 + vInfo.w * 3.1).g;
        float body = (1.0 - sqrt(r2)) * 1.55 + (big - 0.62) * 0.75 - fine * 0.3;
        float a = smoothstep(0.0, 0.55, body) * vInfo.z * vNear;
        if (a < 0.004) discard;
        float nz = sqrt(1.0 - r2);
        vec3 n = normalize(vX * vQ.x + vY * vQ.y - cross(vX, vY) * -nz * 0.8 + (big - 0.5) * 0.7);
        vec3 d = normalize(vC - cameraPosition);
        float mu = dot(d, uCloudLightDir), lit = clamp(dot(n, uCloudLightDir) * 0.5 + 0.5, 0.0, 1.0);
        float edge = pow(max(mu, 0.0), 10.0) * (1.0 - a);
        float up = clamp(vInfo.y + vQ.y * 0.22, 0.0, 1.0);
        vec3 c = uCloudLightColor * (vInfo.x * (0.03 + 0.2 * lit * (0.72 + 0.28 * fine)) + edge * 0.35)
          + mix(uAmbGround * 0.24 + uAmbSky * 0.09, uAmbSky * 0.4, up);
        c += vec3(0.72, 0.8, 1.0) * uBolt.w * 2.5 * exp(-distance(vC, uBolt.xyz) / 1500.0);
        gl_FragColor = vec4(applyAtmos(c, vC), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const m = this.object = new THREE.Mesh(g, this.material);
    m.name = 'nuages-imposteurs'; m.frustumCulled = false; m.renderOrder = -900; m.visible = false;
  }

  setEnabled(on) { if (on && !this.enabled) { this.enabled = true; this.reset(); } this.enabled = on; this.object.visible = on; }

  /** Sème tout le voisinage immédiatement (début de partie). */
  reset() { if (this.enabled) { this.#begin(); while (!this.#sow(1e9)); this.#commit(); this.#begin(); } }

  update(flash) {
    const u = this.uniforms, f = this.field;
    // Le tableau est exprimé dans le repère du champ au moment du semis ; la dérive le translate.
    u.uDrift.value.set(this.#wrap(f.ox - this.dx), this.#wrap(f.oz - this.dz));
    if (flash.level > 0.003 && flash.t < 2.5) u.uBolt.value.set(flash.position.x, flash.position.y, flash.position.z, flash.level); else u.uBolt.value.w = 0;
    if (this.#sow(PER_FRAME)) { this.#commit(); u.uDrift.value.set(this.#wrap(f.ox - this.dx), this.#wrap(f.oz - this.dz)); this.#begin(); }
  }

  #wrap(d) { return d > 18432 ? d - 36864 : d < -18432 ? d + 36864 : d; }

  #begin() {
    const c = this.ctx.camera.position, f = this.field;
    this.n = 0; this.step = 0; this.grid = 0;
    this.originX = c.x; this.originZ = c.z; this.sowX = f.ox; this.sowZ = f.oz;
  }

  /** Traite `budget` cellules ; renvoie true quand le semis est complet. */
  #sow(budget) {
    while (budget-- > 0) {
      const R = this.grid ? FAR_R : NEAR_R, side = 2 * R + 1;
      if (this.step >= side * side) {
        if (this.grid) return true;
        this.grid = 1; this.step = 0; continue;
      }
      this.#cell((this.step % side) - R, Math.floor(this.step / side) - R);
      this.step++;
    }
    return false;
  }

  #cell(i, j) {
    const f = this.field, far = this.grid === 1, S = far ? FAR_CELL : NEAR_CELL;
    const ci = Math.floor((this.originX - this.sowX) / S) + i, cj = Math.floor((this.originZ - this.sowZ) / S) + j;
    const jx = hash(ci, cj, 1 + this.grid), jz = hash(ci, cj, 5 + this.grid);
    const x = (ci + jx) * S + this.sowX, z = (cj + jz) * S + this.sowZ;
    const ddx = x - this.originX, ddz = z - this.originZ, dist = Math.sqrt(ddx * ddx + ddz * ddz);
    const split = NEAR_CELL * (NEAR_R - 1);
    const lod = far ? sat((dist - split * 0.72) / (split * 0.25)) * sat((FAR_CELL * FAR_R - dist) / 4000) : 1 - sat((dist - split * 0.75) / (split * 0.25));
    if (lod <= 0) return;
    // Échantillonne le champ à l'instant du semis.
    const r = f.mapAt(x + f.ox - this.sowX, z + f.oz - this.sowZ, 0), c = sat((r - 1 + f.cover) / f.soft);
    const full = Math.min(1, f.type * 4 + f.tower);           // mêmes cumulus découpés que le champ de densité
    if (c < 0.06 + 0.1 * (1 - full)) return;
    const g = f.mapAt(x + f.ox - this.sowX, z + f.oz - this.sowZ, 1), thick = f.top - f.base;
    const depth = f.topFraction(c, r, g) * thick * 0.92;
    const size = S * (0.72 + 0.4 * c) * (0.85 + 0.3 * jx) * (0.8 + 0.2 * full);
    const levels = Math.min(far ? 3 : 4, 1 + Math.floor(depth / (size * 0.75)));
    const L = this.ctx.atmos.uCloudLightDir?.value ?? this.ctx.env.sunDir;
    for (let k = 0; k < levels && this.n < MAX; k++) {
      const h = levels > 1 ? k / (levels - 1) : 0.35, rr = size * (1 - 0.35 * h);
      const y = f.base + Math.min(rr * 0.5, depth * 0.5) + h * Math.max(0, depth - rr * 0.75);
      if (y < this.ctx.world.heightAt(x, z) - rr * 0.3) continue;
      const px = x + (hash(ci, cj, 11 + k) - 0.5) * S * 0.7 * h, pz = z + (hash(ci, cj, 23 + k) - 0.5) * S * 0.7 * h;
      // Ombre propre : couverture rencontrée vers le soleil.
      let shade = 0;
      for (let q = 1; q <= 2; q++) {
        const t = rr * q * 0.9, hy = (y + L.y * t - f.base) / thick;
        if (hy < 1) shade += f.coverAt(px + L.x * t + f.ox - this.sowX, pz + L.z * t + f.oz - this.sowZ) * (1 - hy);
      }
      const o = this.n * 4, W = this.wPos, I = this.wInfo;
      W[o] = px; W[o + 1] = y; W[o + 2] = pz; W[o + 3] = rr;
      I[o] = Math.exp(-shade * 1.5); I[o + 1] = (y - f.base) / thick * 0.7 + h * 0.3; I[o + 2] = lod * sat(c * 2.6) * 0.96; I[o + 3] = hash(ci, cj, 41 + k);
      this.n++;
    }
  }

  #commit() {
    const c = this.ctx.camera.position, { dist, order, wPos, wInfo, pos, info, n } = this;
    for (let i = 0; i < n; i++) { const o = i * 4, x = wPos[o] - c.x, y = wPos[o + 1] - c.y, z = wPos[o + 2] - c.z; dist[i] = x * x + y * y + z * z; order[i] = i; }
    order.subarray(0, n).sort(this.byDist);
    for (let i = 0; i < n; i++) {
      const a = i * 4, b = order[i] * 4;
      for (let k = 0; k < 4; k++) { pos[a + k] = wPos[b + k]; info[a + k] = wInfo[b + k]; }
    }
    this.dx = this.sowX; this.dz = this.sowZ;
    this.geometry.instanceCount = n;
    this.aPos.needsUpdate = this.aInfo.needsUpdate = true;
  }

  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
