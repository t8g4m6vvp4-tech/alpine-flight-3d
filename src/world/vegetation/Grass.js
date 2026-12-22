/**
 * Herbes et fleurs autour de la caméra : carreaux de 8 m, touffes placées par le vertex shader sur le relief exact.
 * Le CPU ne choisit que les carreaux visibles et leur fournit la route ou la piste voisine. Un appel de dessin.
 */
import * as THREE from 'three';
import { HEIGHT_GLSL } from '../terrain/heightGlsl.js';
import { grassTexture } from './textures.js';

const SIZE = 8, TUFTS = 170, REACH = 60, MAX = 320, R = Math.ceil(REACH / SIZE);

function geometry() {
  const g = new THREE.InstancedBufferGeometry(), n = TUFTS * 8, p = new Float32Array(n * 3), ix = new Uint16Array(TUFTS * 12);
  for (let i = 0; i < n; i++) p[i * 3] = i;
  for (let q = 0; q < TUFTS * 2; q++) ix.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const a = (name, k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, b); return b; };
  return { g, patch: a('aPatch', 4), road: a('aRoad', 4) };
}

export class Grass {
  constructor(ctx, wind) {
    this.ctx = ctx; const T = ctx.systems.terrain, { g, patch, road } = geometry(); this.geo = g; this.patch = patch; this.road = road; g.instanceCount = 0;
    this.tex = grassTexture(Math.min(4, ctx.quality.anisotropy)); this._q = { edge: 0, k: 0, t: 0 }; this.count = 0;
    // mémo des carreaux (requêtes de route, eau, piste) : tore de 32 × 32
    this.key = new Int32Array(2048).fill(0x7fffffff); this.info = new Float32Array(1024 * 6);
    const uniforms = { ...T.heightUniforms, uSplat: { value: T.maps.splat }, uSplat2: { value: T.maps.splat2 }, uGrass: { value: this.tex }, uVegWind: wind };
    const m = this.mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.name = 'herbe';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = 'precision highp float; precision highp int; precision highp sampler2D;\n' + sh.vertexShader.replace('void main() {', `attribute highp vec4 aPatch, aRoad; uniform highp sampler2D uSplat, uSplat2; uniform highp vec4 uVegWind; varying highp vec3 vAtmosPos, vNor, vCol; varying vec2 vG;\n${HEIGHT_GLSL}
        uint hh(uint a){ a ^= a >> 16u; a *= 0x7feb352du; a ^= a >> 15u; a *= 0x846ca68bu; a ^= a >> 16u; return a; }
        void main() {
          int id = int(position.x), k = id / 8; uint h = hh(uint(int(aPatch.x) + 40000) * 7919u + uint(int(aPatch.y) + 40000) * 104729u + uint(k) * 31u);
          vec2 xz = aPatch.xy + vec2(float(h & 1023u), float((h >> 10) & 1023u)) / 1023.0 * ${SIZE.toFixed(1)}; h = hh(h); vec4 r = vec4(float(h & 255u), float((h >> 8) & 255u), float((h >> 16) & 255u), float(h >> 24)) / 255.0;
          vec2 uv = (xz + uMapInfo.x) * uMapInfo.w; vec4 sp = textureLod(uSplat, uv + 0.5 / uMapInfo.z, 0.0), s2 = textureLod(uSplat2, uv, 0.0);
          float keep = 1.0 - max(max(sp.g * 1.6, sp.b * 2.3), max(s2.g, max(s2.b * 1.2, s2.r * 1.5))) - 1.3 * sp.r - 0.8 * sp.a, dist = distance(xz, cameraPosition.xz);
          vec2 e = aRoad.zw - aRoad.xy; float t = clamp(dot(xz - aRoad.xy, e) / max(dot(e, e), 1e-3), 0.0, 1.0); if (distance(xz, aRoad.xy + e * t) < aPatch.w) keep = 0.0;
          float s = smoothstep(0.0, 0.15, keep - r.x * 0.85) * (1.0 - smoothstep(0.6, 1.0, dist / ${REACH.toFixed(1)} + 0.25 * r.y)); bool gone = s <= 0.0; vec3 vWorld = vec3(0.0); vNor = vec3(0.0, 1.0, 0.0); vCol = vec3(0.0); vG = vec2(0.0);
          if (!gone) {
            float y = terrainHeight(xz), alt = smoothstep(1300.0, 2300.0, y), size = (0.55 + 0.6 * r.z) * aPatch.z * s; bool mown = aPatch.z < 0.6;
            float a = r.w * 6.283 + float((id >> 2) & 1) * 1.7; vec2 d = vec2(cos(a), sin(a)); float side = float(id & 1) * 2.0 - 1.0, top = float((id >> 1) & 1);
            float gust = sin(uVegWind.z * 2.1 + xz.x * 0.21 + xz.y * 0.17) + 0.5 * sin(uVegWind.z * 5.3 + xz.x * 1.3); xz += d * side * 0.4 * (0.6 + 0.4 * s) + top * uVegWind.xy * (0.014 * gust + 0.012);
            vWorld = vec3(xz.x, y - 0.05 + top * size * (0.72 - 0.2 * alt), xz.y); float kind = mown ? 0.0 : r.y < 0.62 ? 0.0 : r.y < 0.86 ? 1.0 : r.y < 0.95 ? 2.0 : 3.0; vG = vec2((kind + 0.5 + side * 0.48) * 0.25, 0.02 + top * 0.96);
            vec4 nm = textureLod(uNormalTex, uv + 0.5 / uMapInfo.z, 0.0); vec2 b = nm.xy * 2.0 - 1.0; vNor = vec3(b.x, 1.0, b.y); vCol = mix(vec3(0.72, 0.73, 0.56), vec3(0.95, 0.74, 0.55), alt) * (0.72 + 0.28 * top) * (0.75 + 0.35 * r.z);
          }`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vNor;').replace('#include <begin_vertex>', 'vec3 transformed = vWorld; vAtmosPos = vWorld;')
        .replace('#include <project_vertex>', 'vec4 mvPosition = vec4(mat3(viewMatrix) * (transformed - cameraPosition), 1.0); gl_Position = projectionMatrix * mvPosition; if (gone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying highp vec3 vNor, vCol; varying vec2 vG; uniform sampler2D uGrass;\nvoid main() {')
        .replace('#include <map_fragment>', 'vec4 g = texture2D(uGrass, vG); if (g.a < 0.4) discard; diffuseColor.rgb = g.rgb * vCol;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix) * normalize(vNor)); vec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'veg-herbe';
    const o = this.mesh = new THREE.Mesh(g, m); o.name = 'herbe'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.receiveShadow = true; o.renderOrder = 1; ctx.scene.add(o);
  }

  /** Décrit un carreau : hauteur d'herbe (0 = aucun), segment à éviter et demi-largeur. */
  #describe(o, x, z) {
    const w = this.ctx.world, I = this.info, cx = x + SIZE / 2, cz = z + SIZE / 2; let tall = 1, ax = 0, az = 0, bx = 0, bz = 0, half = 0;
    if (Math.abs(cx) > w.half - 40 || Math.abs(cz) > w.half - 40 || w.lakeAt(cx, cz) && w.waterHeightAt(cx, cz) > -1e9) tall = 0;
    else {
      const q = w.roads.query(cx, cz, this._q); if (q.edge < SIZE) { const j = q.k * 12, d = w.roads.data; ax = d[j]; az = d[j + 1]; bx = d[j + 2]; bz = d[j + 3]; half = d[j + 6] / 2 + 0.7; }
      if (w.rivers.query(cx, cz, this._q).edge < 3) tall = 0;
      for (const f of w.meta.flats) { const a = f.heading * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), dx = cx - f.x, dz = cz - f.z, u = dx * s - dz * c, v = dx * c + dz * s; if (Math.abs(u) < f.half + 8 && v > -f.left - 8 && v < f.right + 8) tall *= 0.42; }
      for (const r of w.runways) {
        const dx = cx - r.x, dz = cz - r.z, u = dx * r.s - dz * r.c, v = dx * r.c + dz * r.s, L = r.length / 2; if (Math.abs(u) > L + 700) continue;
        if (Math.abs(u) < L + SIZE && Math.abs(v) < r.width / 2 + SIZE) { ax = r.x - r.s * L; az = r.z + r.c * L; bx = r.x + r.s * L; bz = r.z - r.c * L; half = r.width / 2 + 0.6; }
        const ex = cx - r.ap.x, ez = cz - r.ap.z; if (Math.abs(ex * r.s - ez * r.c) <= r.ap.d / 2 + 5 && Math.abs(ex * r.c + ez * r.s) <= r.ap.w / 2 + 5) tall = 0;
      }
    }
    I[o] = tall; I[o + 1] = ax; I[o + 2] = az; I[o + 3] = bx; I[o + 4] = bz; I[o + 5] = half;
  }

  update(planes) {
    const c = this.ctx.camera.position, w = this.ctx.world, P = this.patch.array, D = this.road.array, X = Math.floor(c.x / SIZE), Z = Math.floor(c.z / SIZE), y = w.heightAt(c.x, c.z); let n = 0;
    if (this.ctx.quality.grass && c.y - y < REACH) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const gx = X + i, gz = Z + j, x = gx * SIZE, z = gz * SIZE, mx = x + SIZE / 2, mz = z + SIZE / 2, dx = mx - c.x, dz = mz - c.z; if (dx * dx + dz * dz > (REACH + 5) ** 2 || n >= MAX) continue;
      const my = y; let seen = true; for (let p = 0; p < 12 && seen; p += 4) if (p !== 8 && planes[p] * mx + planes[p + 1] * my + planes[p + 2] * mz + planes[p + 3] < -7 - Math.abs(planes[p + 1]) * 40) seen = false; if (!seen) continue;
      const s = ((gz & 31) * 32 + (gx & 31)), o = s * 6; if (this.key[s * 2] !== gx || this.key[s * 2 + 1] !== gz) { this.#describe(o, x, z); this.key[s * 2] = gx; this.key[s * 2 + 1] = gz; }
      const I = this.info; if (I[o] === 0) continue; const k = n++ * 4; P[k] = x; P[k + 1] = z; P[k + 2] = I[o]; P[k + 3] = I[o + 5]; D[k] = I[o + 1]; D[k + 1] = I[o + 2]; D[k + 2] = I[o + 3]; D[k + 3] = I[o + 4];
    }
    this.geo.instanceCount = this.count = n; if (n) { this.patch.needsUpdate = true; this.road.needsUpdate = true; }
  }
  dispose() { this.ctx.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
