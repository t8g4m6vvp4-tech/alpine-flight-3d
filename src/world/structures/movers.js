/**
 * Mobiles animés entièrement sur GPU : voitures sur les routes, cabines et sièges sur les câbles.
 * Les trajectoires, rééchantillonnées à pas constant, sont dans une texture flottante ; chaque instance ne
 * porte que son trajet, sa phase et sa vitesse.
 */
import * as THREE from 'three';
import { atmos, ATMOS_PARS } from '../../render/atmosphere.js';
import { PULL_GLSL } from './materials.js';

const W = 1024;
export class PathSet {
  constructor(step) { this.step = step; this.data = []; this.paths = []; }
  /** pts : [[x,y,z]...] ; renvoie { start, len } ou null. */
  add(pts) {
    const { step } = this, start = this.data.length / 4; let acc = 0, next = 0, n = 0;
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); while (next <= acc + l && l > 0) { const t = (next - acc) / l; this.data.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 0); next += step; n++; } acc += l; }
    if (n < 4) { this.data.length = start * 4; return null; }
    const p = { start, len: (n - 1) * step }; this.paths.push(p); return p;
  }
  texture() { const h = Math.max(1, Math.ceil(this.data.length / 4 / W)), d = new Float32Array(W * h * 4); d.set(this.data); const t = new THREE.DataTexture(d, W, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }
}

/** aPath : début, longueur, phase (m), vitesse signée ; aLane : décalage latéral, vertical, échelle ; aTint. */
const PATH_GLSL = /* glsl */`
uniform highp sampler2D uPath; uniform highp float uStep, uClock; attribute highp vec4 aPath; attribute highp vec4 aLane;
vec3 pathAt(highp float s){ int i = int(floor(s)), k = int(aPath.x) + i; ivec2 a = ivec2(k & ${W - 1}, k >> 10), b = ivec2((k + 1) & ${W - 1}, (k + 1) >> 10); return mix(texelFetch(uPath, a, 0).xyz, texelFetch(uPath, b, 0).xyz, fract(s)); }
float gFade; mat3 gRot;
vec3 mover(){
  highp float s = mod(aPath.z + aPath.w * uClock, aPath.y), q = clamp(s / uStep, 0.0, aPath.y / uStep - 1.001); vec3 p = pathAt(q), n = pathAt(min(q + 0.35, aPath.y / uStep - 0.001)), m = pathAt(max(q - 0.35, 0.0));
  gFade = smoothstep(0.0, 25.0, min(s, aPath.y - s)); vec3 f = normalize(n - m) * sign(aPath.w), r = normalize(cross(f, vec3(0.0, 1.0, 0.0)));
  gRot = mat3(r, cross(r, f), -f); return p + r * aLane.x + vec3(0.0, aLane.y, 0.0);
}`;

export class Movers {
  /** geo : { position, normal, aCol (rgb + lueur), index } en repère avant -Z ; upright : reste d'aplomb. */
  constructor(name, geo, set, list, { upright = false, reach = 3500 } = {}) {
    this.uniforms = { uPath: { value: set.texture() }, uStep: { value: set.step }, uClock: { value: 0 }, uReach: { value: reach } };
    const g = new THREE.InstancedBufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['aCol', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(geo[k]), n)); g.setIndex(geo.index);
    const A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4), C = new Float32Array(list.length * 3);
    list.forEach((m, i) => { A.set([m.path.start, m.path.len, m.phase, m.speed], i * 4); B.set([m.lane || 0, m.dy || 0, m.scale || 1, 0], i * 4); C.set(m.tint || [1, 1, 1], i * 3); });
    this.attrs = [new THREE.InstancedBufferAttribute(A, 4), new THREE.InstancedBufferAttribute(B, 4)]; g.setAttribute('aPath', this.attrs[0]); g.setAttribute('aLane', this.attrs[1]); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = list.length; this.total = list.length;
    const u = this.uniforms, m = this.material = new THREE.MeshLambertMaterial({ color: 0xffffff }); m.name = name;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u); sh.uniforms.uNight = atmos.uNight;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n precision highp sampler2D; attribute vec4 aCol; attribute vec3 aTint; varying vec4 vCol; uniform float uReach; ${PATH_GLSL}`)
        .replace('#include <beginnormal_vertex>', `vec3 mvP = mover(); ${upright ? 'gRot[0] = normalize(vec3(gRot[0].x, 0.0, gRot[0].z)); gRot[1] = vec3(0.0, 1.0, 0.0); gRot[2] = cross(gRot[0], gRot[1]);' : ''} vec3 objectNormal = gRot * normal;`)
        .replace('#include <begin_vertex>', `float far = 1.0 - smoothstep(uReach * 0.8, uReach, distance(mvP, cameraPosition)); vec3 transformed = mvP + gRot * position * aLane.z * gFade * far; vCol = vec4(aCol.a > 0.5 ? aCol.rgb : aCol.rgb * aTint, aCol.a);`)
        .replace('#include <project_vertex>', '#include <project_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec4 vCol;\nvoid main() {').replace('#include <map_fragment>', 'diffuseColor.rgb = vCol.rgb;').replace('#include <emissivemap_fragment>', 'if (vCol.a > 0.5) totalEmissiveRadiance += vCol.rgb * 2.5 * uNight;');
    };
    m.customProgramCacheKey = () => 'mobiles' + (upright ? 'u' : '');
    const o = this.object = new THREE.Mesh(g, m); o.name = name; o.frustumCulled = false; o.matrixAutoUpdate = false; this.triangles = (geo.index.length / 3) * list.length;
  }
  setDensity(k) { this.object.geometry.instanceCount = Math.round(this.total * k); }
  update(dt) { this.uniforms.uClock.value += dt; }
  /** Phares et feux arrière : deux points par voiture, mêmes trajectoires. */
  headlights() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3)); g.setAttribute('aPath', this.attrs[0]); g.setAttribute('aLane', this.attrs[1]); g.instanceCount = this.total;
    const u = this.lightUniforms = { ...atmos, ...this.uniforms, uPx: { value: 400 }, uMinPx: { value: 2 } };
    const m = new THREE.ShaderMaterial({
      name: 'phares', uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `precision highp float; precision highp sampler2D; ${ATMOS_PARS} ${PULL_GLSL} ${PATH_GLSL} uniform float uPx, uMinPx; varying vec3 vC;
      void main(){ vec3 p = mover() + gRot[1] * 0.7; vec3 d = p - cameraPosition; float dist = length(d), front = dot(normalize(d), gRot[2]); p += gRot[2] * (front > 0.0 ? -2.0 : 2.0); d = p - cameraPosition;
        float px = 1.6 * uPx / dist, I = uNight * gFade * exp(-atmosTau(p).w * 0.5) * (front > 0.0 ? 0.35 + 1.3 * smoothstep(0.5, 1.0, front) : 0.3); I *= px < uMinPx ? pow(px / uMinPx, 0.6) : 1.0;
        vC = (front > 0.0 ? vec3(1.0, 0.9, 0.7) : vec3(1.0, 0.05, 0.02)) * I; gl_PointSize = min(max(px, uMinPx), 48.0); vec4 mv = vec4(mat3(viewMatrix) * d, 1.0); gl_Position = projectionMatrix * mv; pullDepth(mv.xyz, 0.004 + min(dist * 1.5e-6, 0.012)); if (I < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `precision highp float; varying vec3 vC; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4(vC * exp(-r * 5.0) * (1.0 - r) * 2.5, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const o = this.lights = new THREE.Points(g, m); o.name = 'phares'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 20; return o;
  }
}
