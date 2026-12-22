/**
 * Rendu des portes, anneaux, cadres d'approche et chevrons de trajectoire : 3 appels de dessin en tout.
 *   1. corps (opaque, instancié) : tube plat dont la forme cercle ↔ cadre arrondi est calculée dans le vertex shader ;
 *   2. halos et faisceaux (additif, instancié) ;
 *   3. chevrons lumineux le long du tracé jusqu'à la porte suivante, puis vers celle d'après (additif, instancié).
 * L'état de chaque porte tient dans un attribut : seuls les changements d'état sont envoyés au GPU.
 */
import * as THREE from 'three';
import { atmos, ATMOS_PARS } from '../render/atmosphere.js';
import { pointAt } from './path.js';

const MAX = 48, CHEVRONS = 26;
/** États lus par les shaders. */
const OFF = 0, FUTURE = 1, AFTER = 2, NEXT = 3, PASSED = 4, MISSED = 5, GUIDE = 6, TARGET = 7;

const COMMON = /* glsl */`
attribute vec4 iPos; attribute vec4 iAxis; attribute vec4 iState; // centre+rayon ; normale+forme ; état, instant, rang, arrivée
uniform float uClock;
varying vec4 vState; varying float vShape;
mat3 gateBasis(vec3 n){
  vec3 r = abs(n.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-n.z, 0.0, n.x));
  return mat3(r, cross(r, n), n);
}
float gateRadius(float a, float s){
  float c = abs(cos(a)), d = abs(sin(a));
  return s > 0.5 ? pow(pow(c, 5.0) + pow(d, 5.0), -0.2) : 1.0;
}`;
const PALETTE = /* glsl */`
vec3 gateColor(float st){
  if (st > 6.5) return vec3(1.0, 0.33, 0.06);
  if (st > 5.5) return vec3(0.10, 0.62, 1.0);
  if (st > 4.5) return vec3(1.0, 0.07, 0.04);
  if (st > 3.5) return vec3(0.16, 1.0, 0.42);
  if (st > 2.5) return vec3(1.0, 0.42, 0.04);
  return vec3(0.10, 0.62, 1.0);
}`;

export class GateField {
  constructor(ctx) {
    this.ctx = ctx; this.clock = { value: 0 }; this.n = 0; this.gates = null; this.course = null; this.active = -1; this.hideAt = Infinity;
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.axis = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    this.cPos = new THREE.InstancedBufferAttribute(new Float32Array(CHEVRONS * 4), 4); this.cDir = new THREE.InstancedBufferAttribute(new Float32Array(CHEVRONS * 4), 4);
    for (const a of [this.pos, this.axis, this.state, this.cPos, this.cDir]) a.setUsage(THREE.DynamicDrawUsage);
    this.group = new THREE.Group(); this.group.name = 'missions';
    this.body = this._mesh(tubeGeometry(), bodyMaterial(this.clock), 0);
    this.glow = this._mesh(glowGeometry(), glowMaterial(this.clock), 5);
    this.trail = this._mesh(chevronGeometry(), chevronMaterial(this.clock), 6);
    for (const m of [this.body, this.glow]) { const g = m.geometry; g.setAttribute('iPos', this.pos); g.setAttribute('iAxis', this.axis); g.setAttribute('iState', this.state); }
    this.trail.geometry.setAttribute('iPos', this.cPos); this.trail.geometry.setAttribute('iDir', this.cDir);
    ctx.scene.add(this.group);                       // visible jusqu'à la première image : compilé au chargement
  }
  _mesh(geometry, material, order) {
    const m = new THREE.Mesh(geometry, material);
    geometry.instanceCount = 0; m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false;
    this.group.add(m);
    return m;
  }

  // ---- mise en place ----
  _put(i, g, state, last = 0) {
    this.pos.setXYZW(i, g.x, g.y, g.z, g.radius);
    this.axis.setXYZW(i, g.nx, g.ny, g.nz, g.shape || 0);
    this.state.setXYZW(i, state, this.clock.value, i, last);
  }
  _commit(n) {
    this.n = n; this.body.geometry.instanceCount = this.glow.geometry.instanceCount = n; this.hideAt = Infinity;
    this.pos.needsUpdate = this.axis.needsUpdate = this.state.needsUpdate = true;
  }
  setCourse(gates, course) {
    this.gates = gates; this.course = course; this.active = -1;
    const n = Math.min(MAX, gates.length);
    for (let i = 0; i < n; i++) this._put(i, gates[i], FUTURE, i === gates.length - 1 && course ? 1 : 0);
    this._commit(n); this._trail(-1);
  }
  setLanding(guides, touch, frame) {
    this.gates = null; this.course = null;
    const n = Math.min(MAX - 1, guides.length), tilt = Math.hypot(1, frame.slope);
    for (let i = 0; i < n; i++) this._put(i, guides[i], GUIDE);
    this._put(n, { x: touch.x, y: touch.y + 0.35, z: touch.z, nx: (-frame.slope * frame.sx) / tilt, ny: 1 / tilt, nz: (-frame.slope * frame.sz) / tilt, radius: Math.min(11, frame.width * 0.4), shape: 0 }, TARGET);
    this._commit(n + 1); this._trail(-1);
  }
  setZone(c) { this.gates = this.course = null; this._put(0, { x: c.x, y: c.y, z: c.z, nx: 0, ny: 1, nz: 0, radius: 0.01, shape: 0 }, OFF); this._commit(1); this._trail(-1); }

  // ---- évolution ----
  _mark(i, st) { if (i < 0 || i >= this.n) return; this.state.setX(i, st); this.state.setY(i, this.clock.value); this.state.needsUpdate = true; }
  setActive(i) { this.active = i; this._mark(i, NEXT); this._mark(i + 1, AFTER); this._trail(i); }
  pass(i) { this._mark(i, PASSED); }
  miss(i) { this._mark(i, MISSED); }
  finish() { this.hideAt = this.clock.value + 1.6; this._trail(-1); }
  clear() { this.n = 0; this.gates = this.course = null; this.hideAt = Infinity; this.body.geometry.instanceCount = this.glow.geometry.instanceCount = this.trail.geometry.instanceCount = 0; }

  /** Chevrons répartis le long du tracé réel entre la porte précédente, la porte visée et la suivante. */
  _trail(i) {
    const g = this.gates, c = this.course, geo = this.trail.geometry;
    if (i < 0 || !g || !c || i >= g.length) { geo.instanceCount = 0; return; }
    const s0 = i > 0 ? g[i - 1].s : 0, s1 = g[i].s, s2 = i + 1 < g.length ? g[i + 1].s : s1;
    let k = 0;
    const span = (a, b, n, strength) => {
      for (let j = 1; j <= n; j++) {
        const s = a + ((b - a) * j) / (n + 1), p = pointAt(c.path, c.ds, s), q = pointAt(c.path, c.ds, s + 20), l = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) || 1;
        this.cPos.setXYZW(k, p.x, p.y, p.z, g[i].radius * 0.2); this.cDir.setXYZW(k, (q.x - p.x) / l, (q.y - p.y) / l, (q.z - p.z) / l, strength + 0.0001 * k); k++;
      }
    };
    span(s0, s1, 15, 1); if (s2 > s1) span(s1, s2, 11, 0.45);
    geo.instanceCount = k; this.cPos.needsUpdate = this.cDir.needsUpdate = true;
  }

  update(dt) {
    this.clock.value += dt;
    if (this.clock.value > this.hideAt) this.clear();
    this.group.visible = this.n > 0;
  }
  dispose() { this.ctx.scene.remove(this.group); for (const m of [this.body, this.glow, this.trail]) { m.geometry.dispose(); m.material.dispose(); } }
}

// ---- géométries ------------------------------------------------------------------------------------------------
function instanced(position, index) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3)); g.setIndex(index);
  return g;
}
/** position = (angle autour de l'anneau, angle autour du tube, 0). */
function tubeGeometry(U = 80, V = 6) {
  const p = [], ix = [];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) p.push((i / U) * Math.PI * 2, (j / V) * Math.PI * 2, 0);
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  return instanced(p, ix);
}
/** Deux quadrilatères : z = 0 halo dans le plan de la porte, z = 1 faisceau vertical face à la caméra. */
function glowGeometry() { return instanced([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1], [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); }
/** Chevron en V épais, pointe en avant (-Z local), tourné vers la caméra autour de son axe. */
function chevronGeometry() {
  const p = [-1, 0, 0.55, 0, 0, -0.65, 1, 0, 0.55, 1, 0, 1.05, 0, 0, -0.1, -1, 0, 1.05], ix = [0, 1, 4, 0, 4, 5, 1, 2, 3, 1, 3, 4];
  return instanced(p, ix);
}

// ---- matériaux -------------------------------------------------------------------------------------------------
const material = (clock, vertexShader, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms: { ...atmos, uClock: clock }, vertexShader, fragmentShader, ...extra });

const bodyMaterial = (clock) => material(clock, /* glsl */`
precision highp float;
${COMMON}
varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vUv2;
void main(){
  float st = iState.x, R = iPos.w, e = clamp((uClock - iState.y) / 0.75, 0.0, 1.0), dist = distance(cameraPosition, iPos.xyz);
  float gone = st > 3.5 && st < 5.5 ? e : 0.0;
  float thick = st > 6.5 ? 0.09 * R : clamp(R * 0.045, 0.7, 2.8);
  if (st > 2.5 && st < 3.5) thick *= 1.25;
  if (st > 5.5 && st < 6.5) thick *= 0.55;
  thick = min(max(thick, dist * 0.0011), R * 0.16) * (1.0 - gone) * step(0.5, st);
  R *= 1.0 + gone * (st < 4.5 ? 0.45 : 0.0);
  float a = position.x, b = position.y, f = gateRadius(a, iAxis.w);
  vec2 d = vec2(cos(a), sin(a));
  // normale du contour par différence finie : exacte pour le cercle comme pour le cadre
  float g = gateRadius(a + 0.01, iAxis.w); vec2 t = vec2(cos(a + 0.01), sin(a + 0.01)) * g - d * f, o = normalize(vec2(t.y, -t.x));
  float flat_ = st > 6.5 ? 0.25 : 1.7;               // profil plat, plus profond que large
  vec3 p = vec3(d * f * R + o * cos(b) * thick, sin(b) * thick * flat_);
  mat3 M = gateBasis(iAxis.xyz);
  vec4 w = vec4(iPos.xyz + M * p, 1.0);
  vWorld = w.xyz; vNormalW = M * normalize(vec3(o * cos(b), sin(b) / flat_)); vUv2 = vec2(a / 6.2831853, b); vState = iState; vShape = iAxis.w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`, /* glsl */`
precision highp float;
${ATMOS_PARS}
${PALETTE}
uniform float uClock;
varying vec4 vState; varying float vShape; varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vUv2;
void main(){
  float st = vState.x; vec3 n = normalize(vNormalW), c = gateColor(st);
  bool next = st > 2.5 && st < 3.5;
  float seg = fract(vUv2.x * (vShape > 0.5 ? 24.0 : 20.0) + (next ? uClock * 0.55 : 0.0)), w = fwidth(seg) + 1e-4;
  float dash = smoothstep(0.5 - w, 0.5 + w, seg) * (1.0 - smoothstep(1.0 - w, 1.0, seg));
  float far_ = clamp(w * 2.2 - 0.3, 0.0, 1.0); dash = mix(dash, 0.5, far_);
  float amount = next ? mix(1.15, 2.8, dash) * (0.88 + 0.12 * sin(uClock * 5.0)) : st > 3.5 && st < 5.5 ? 2.6 : st > 6.5 ? 2.0 : st > 5.5 ? 1.0 : st > 1.5 ? mix(0.5, 1.1, dash) : mix(0.22, 0.6, dash);
  vec3 base = mix(vec3(0.75), vec3(0.06, 0.07, 0.09), dash);
  if (vState.w > 0.5 && st < 3.5) { base = mix(vec3(0.02), vec3(0.95), dash); c = mix(c, vec3(1.0, 0.85, 0.6), 0.55); }  // arrivée : damier clair
  vec3 lit = base / 3.14159 * (uSunColor * sunVisibility(vWorld) * max(dot(n, uSunDir), 0.0) + mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5));
  float lum = 0.55 + 0.45 * clamp(1.0 - uNight, 0.0, 1.0);
  gl_FragColor = vec4(applyAtmos(lit * 0.7 + c * amount * lum * 1.6, vWorld), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`);

const glowMaterial = (clock) => material(clock, /* glsl */`
precision highp float;
${COMMON}
varying vec3 vWorld; varying vec3 vQ;
void main(){
  float st = iState.x, R = iPos.w, dist = distance(cameraPosition, iPos.xyz);
  bool beam = position.z > 0.5, next = st > 2.5 && st < 3.5, after = st > 1.5 && st < 2.5;
  vec3 w = iPos.xyz;
  if (beam) {
    float width = max(R * 0.05, dist * 0.0024), top = R * (iAxis.w > 0.5 ? 1.0 : 1.04);
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - iPos.xyz) + vec3(1e-5, 0.0, 0.0));
    w += side * position.x * width + vec3(0.0, top + position.y * (next ? R * 9.0 + 60.0 : R * 4.0 + 30.0), 0.0);
    if (!next && !after && st < 6.5) w = iPos.xyz;      // dégénéré : pas de faisceau
    vQ = vec3(position.x, position.y, 1.0);
  } else {
    float k = st > 3.5 && st < 4.5 ? 1.9 : 1.35;
    w += gateBasis(iAxis.xyz) * vec3(position.xy * k * R, 0.0);
    if (st < 1.5 || st > 4.5) w = iPos.xyz;
    vQ = vec3(position.xy * k, 0.0);
  }
  vWorld = w; vState = iState; vShape = iAxis.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, /* glsl */`
precision highp float;
${ATMOS_PARS}
${PALETTE}
uniform float uClock;
varying vec4 vState; varying float vShape; varying vec3 vWorld; varying vec3 vQ;
void main(){
  float st = vState.x, a; vec3 c = gateColor(st);
  bool next = st > 2.5 && st < 3.5;
  if (vQ.z > 0.5) {
    float x = 1.0 - abs(vQ.x), y = 1.0 - vQ.y;
    a = x * x * y * y * (next ? 0.9 : 0.35);
  } else {
    vec2 q = abs(vQ.xy);
    float r = vShape > 0.5 ? pow(pow(q.x, 5.0) + pow(q.y, 5.0), 0.2) : length(q), e = (uClock - vState.y) / 0.75;
    if (st > 3.5) {                                   // franchissement : onde verte
      float f = 1.0 + 0.7 * e; a = exp(-abs(r - f) * 14.0) * max(0.0, 1.0 - e) * 1.3 + 0.25 * max(0.0, 1.0 - e * 2.2) * step(r, f);
    } else {
      float rim = exp(-abs(r - 1.0) * 11.0), wave = fract(r - uClock * 0.45);
      a = rim * (next ? 0.5 : 0.18) + (next ? step(r, 1.0) * (0.03 + 0.10 * r * r * smoothstep(0.7, 1.0, wave)) : 0.0);
    }
    a *= smoothstep(1.9, 1.5, r);
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(c * a * 1.7 * (1.0 - atmosAmount(vWorld)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });

const chevronMaterial = (clock) => material(clock, /* glsl */`
precision highp float;
attribute vec4 iPos; attribute vec4 iDir;
uniform float uClock;
varying vec3 vWorld; varying float vA;
void main(){
  vec3 f = iDir.xyz, r = normalize(cross(f, cameraPosition - iPos.xyz) + vec3(1e-4, 0.0, 0.0));
  float dist = distance(cameraPosition, iPos.xyz), strength = floor(iDir.w * 100.0 + 0.05) / 100.0, k = (iDir.w - strength) * 10000.0;
  vec3 w = iPos.xyz + (r * position.x - f * position.z * 1.5) * max(iPos.w, dist * 0.008);
  float run = fract(uClock * 0.9 - k * 0.085);
  vA = strength * (0.35 + 0.65 * pow(run, 3.0)) * smoothstep(70.0, 220.0, dist) * (1.0 - smoothstep(1800.0, 3200.0, dist));
  vWorld = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, /* glsl */`
precision highp float;
${ATMOS_PARS}
varying vec3 vWorld; varying float vA;
void main(){
  if (vA < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0, 0.5, 0.1) * vA * 3.2 * (1.0 - atmosAmount(vWorld)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
