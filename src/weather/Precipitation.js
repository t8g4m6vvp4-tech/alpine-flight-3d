import * as THREE from 'three';
import { atmos, ATMOS_PARS } from '../render/atmosphere.js';
import { makeRng } from './noise.js';

const RAIN_MAX = 6000, SNOW_MAX = 5000;
const BOX = 30;                              // côté du volume suivi (m)
const vel = new THREE.Vector3(), rel = new THREE.Vector3();
const fract = (x) => x - Math.floor(x);

/** Volume de particules replié autour de la caméra : tout le mouvement est calculé dans le shader. */
function particles(count, snow) {
  const r = makeRng(snow ? 12 : 11), seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = r();
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  const uniforms = {
    ...atmos, uOffset: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3(0, -0.2, 0) },
    uAmount: { value: 0 }, uPx: { value: 0.002 }, uNearCut: { value: 0.8 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, defines: snow ? { SNOW: 1 } : {}, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
    attribute vec4 aSeed;
    uniform vec3 uOffset, uStreak; uniform float uPx, uNearCut, uTime;
    varying vec2 vQ; varying float vA; varying highp vec3 vP;
    void main(){
      vec3 c = (fract(aSeed.xyz + uOffset) - 0.5) * ${BOX.toFixed(1)};
      #ifdef SNOW
        c += vec3(sin(uTime * 1.3 + aSeed.w * 40.0), sin(uTime * 0.9 + aSeed.w * 71.0) * 0.4, cos(uTime * 1.1 + aSeed.w * 23.0)) * 0.35;
      #endif
      float dist = length(c), len = max(length(uStreak), 1e-4);
      vec3 dir = uStreak / len;
      vec3 side = cross(dir, c / max(dist, 1e-3));
      side /= max(length(side), 1e-3);
      #ifdef SNOW
        float w = max(0.011 + 0.012 * aSeed.w, dist * uPx * 0.9), l = max(len, w * 2.0);
      #else
        float w = max(0.0028, dist * uPx * 0.62), l = len * (0.7 + 0.6 * aSeed.w);
      #endif
      vec3 p = c + side * position.x * w + dir * (position.y - 0.5) * l;
      vQ = vec2(position.x, position.y * 2.0 - 1.0);
      // Une goutte étirée ou élargie garde la même quantité de lumière.
      vA = (1.0 - smoothstep(${(BOX * 0.32).toFixed(1)}, ${(BOX / 2).toFixed(1)}, dist)) * smoothstep(uNearCut, uNearCut + 1.4, dist);
      vP = cameraPosition + p;
      gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.0);
    }`,
    fragmentShader: /* glsl */`
    precision highp float;
    ${ATMOS_PARS}
    uniform float uAmount;
    varying vec2 vQ; varying float vA; varying highp vec3 vP;
    void main(){
      #ifdef SNOW
        float a = (1.0 - smoothstep(0.2, 1.0, dot(vQ, vQ))) * 0.85;
        vec3 c = uAmbSky * 0.42 + uSunColor * 0.12;
      #else
        float a = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * 0.3;
        vec3 c = uAmbSky * 0.36 + uAmbGround * 0.1 + uSunColor * 0.05;
      #endif
      gl_FragColor = vec4(c + uFlash, a * vA * uAmount);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = snow ? 'neige' : 'pluie';
  mesh.frustumCulled = false; mesh.renderOrder = 900; mesh.visible = false;
  return { mesh, uniforms, geometry: g, count, offset: new THREE.Vector3() };
}

/** Gouttes et filets sur la verrière : léger voile, sans relire l'image. */
function windshield() {
  const uniforms = { ...atmos, uAmount: { value: 0 }, uAspect: { value: 2 }, uFlow: { value: 0 }, uSpeed: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
    precision highp float;
    ${ATMOS_PARS}
    uniform float uAmount, uAspect, uFlow, uSpeed;
    varying vec2 vUv;
    vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
    // xy : pente de la goutte, z : couverture
    vec3 drops(vec2 uv, float scale, float phase){
      vec2 g = uv * scale, id = floor(g); vec3 h = h3(id + phase);
      float life = fract(h.z * 7.0 + uTime * (0.08 + 0.12 * h.x)), r = (0.10 + 0.16 * h.y) * smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.6, 1.0, life));
      vec2 d = fract(g) - 0.25 - h.xy * 0.5;
      float on = step(1.0 - uAmount * 0.5, h.z);
      return vec3(d / max(r, 1e-3), on * (1.0 - smoothstep(r * 0.72, r + 1e-4, length(d))));
    }
    vec3 rivulets(vec2 uv){
      vec2 g = vec2(uv.x * 13.0, uv.y * 1.6); float col = floor(g.x); vec3 h = h3(vec2(col, 7.0));
      float y = g.y - uFlow * (0.5 + h.x) + h.y * 9.0, row = floor(y); vec3 k = h3(vec2(col, row));
      float fy = fract(y), x = fract(g.x) - 0.5 - (k.x - 0.5) * 0.5 - sin(uv.y * 24.0 + k.y * 6.0) * 0.06;
      float w = mix(0.012, 0.075, smoothstep(0.55, 0.9, fy)) * (1.0 - smoothstep(0.88, 0.95, fy)) + 1e-4;
      float on = step(1.0 - uAmount * 0.45, k.z) * smoothstep(0.1, 0.6, fy) * (1.0 - smoothstep(0.9, 0.945, fy));
      return vec3(x / max(w, 1e-3), 0.0, on * (1.0 - smoothstep(w * 0.5, w, abs(x))));
    }
    void main(){
      vec2 uv = vec2(vUv.x * uAspect, vUv.y);
      vec3 a = drops(uv, 15.0, 0.0), b = drops(uv + 3.7, 27.0, 19.0), c = rivulets(uv);
      b.z *= 1.0 - uSpeed * 0.7;
      vec3 q = c.z > a.z ? c : a; if (b.z > q.z) q = b;
      if (q.z < 0.01) discard;
      // Une goutte montre l'image renversée : ciel clair en bas, sol sombre en haut, liseré net.
      float s = clamp(0.5 - q.y * 0.55, 0.0, 1.0), rim = smoothstep(0.45, 1.0, length(q.xy));
      vec3 col = mix(uAmbGround * 0.2, uAmbSky * 0.5 + uFlash, s);
      gl_FragColor = vec4(col, q.z * (0.12 + 0.24 * rim) * min(uAmount * 2.0, 1.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'verriere'; mesh.frustumCulled = false; mesh.renderOrder = 990; mesh.visible = false;
  return { mesh, uniforms };
}

/** Pluie et neige GPU autour de la caméra, gouttes sur la verrière en vue cockpit. */
export class Precipitation {
  constructor(ctx) { this.ctx = ctx; this.last = new THREE.Vector3(); this.velocity = new THREE.Vector3(); this.fresh = true; this.glass = 0; }

  init() {
    this.rain = particles(RAIN_MAX, false);
    this.snow = particles(SNOW_MAX, true);
    this.shield = windshield();
    this.ctx.scene.add(this.rain.mesh, this.snow.mesh, this.shield.mesh);
  }

  reset() { this.fresh = true; this.glass = 0; }

  #layer(p, amount, fall, exposure, dt) {
    const on = p.mesh.visible = amount > 0.01;
    const { env, quality, camera, size, cam } = this.ctx;
    vel.copy(env.wind); vel.y = -fall;
    // Position relative repliée : chute des particules moins déplacement de la caméra.
    const o = p.offset;
    o.set(fract(o.x + (vel.x * dt - rel.x) / BOX), fract(o.y + (vel.y * dt - rel.y) / BOX), fract(o.z + (vel.z * dt - rel.z) / BOX));
    if (!on) return;
    const u = p.uniforms;
    u.uOffset.value.copy(o);
    u.uStreak.value.copy(vel).sub(this.velocity).multiplyScalar(exposure).clampLength(0.02, 5);
    u.uAmount.value = Math.min(1, 0.45 + amount * 0.55);
    u.uPx.value = 1 / (camera.projectionMatrix.elements[5] * size.h * size.dpr * 0.5);
    u.uNearCut.value = cam?.mode === 'cockpit' ? 2.6 : 0.6;
    p.geometry.instanceCount = Math.round(p.count * Math.min(1, quality.particles) * (0.35 + 0.65 * Math.min(1, amount)));
  }

  update(dt) {
    const { ctx } = this, { env, camera } = ctx;
    if (ctx.paused) return;
    rel.copy(camera.position).sub(this.last); this.last.copy(camera.position);
    if (this.fresh || rel.lengthSq() > 120 * 120 || dt <= 0) { rel.set(0, 0, 0); this.velocity.copy(ctx.aircraft?.state.velocity ?? rel); this.fresh = false; }
    else this.velocity.lerp(vel.copy(rel).divideScalar(dt), Math.min(1, dt * 8));
    this.#layer(this.rain, env.rain, 9, 1 / 55, dt);
    this.#layer(this.snow, env.snowfall, 1.6, 1 / 90, dt);

    const target = ctx.cam?.mode === 'cockpit' && ctx.playing ? Math.max(env.rain, 0.5 * env.inCloud * (env.weatherId === 'clear' ? 0 : 1)) : 0;
    this.glass += (target - this.glass) * Math.min(1, dt * (target > this.glass ? 0.6 : 0.35));
    if (ctx.cam?.mode !== 'cockpit') this.glass = 0;
    const s = this.shield;
    s.mesh.visible = this.glass > 0.02;
    if (s.mesh.visible) {
      const u = s.uniforms, v = ctx.aircraft?.state.airspeed ?? 0;
      u.uAmount.value = this.glass; u.uAspect.value = camera.aspect;
      u.uSpeed.value = Math.min(1, v / 90); u.uFlow.value = (u.uFlow.value + dt * (0.15 - Math.min(1.4, v / 70))) % 1000;
    }
  }

  dispose() { for (const p of [this.rain, this.snow, this.shield]) { p.mesh.geometry.dispose(); p.mesh.material.dispose(); } }
}
