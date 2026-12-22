import * as THREE from 'three';
import { quadGeometry } from './InstanceBuffer.js';
import { FRAG, OUT, VERT } from './shaders/common.js';
import { clamp01, makeRandom, smooth } from './fxMath.js';

const MAX = 420, BOX = 46;
const _d = new THREE.Vector3(), _v = new THREE.Vector3();
const fract = (x) => x - Math.floor(x);

const MOTE_VERT = VERT + /* glsl */`
uniform vec3 uOffset, uStreak; uniform vec4 uMix; uniform float uFloor;
attribute vec4 aSeed;
varying vec2 vQ; varying vec4 vC;
void main(){
  vec3 c = (fract(aSeed.xyz + uOffset) - 0.5) * ${BOX.toFixed(1)}; float dist = length(c);
  vec3 p = cameraPosition + c;
  float len = max(length(uStreak), 1e-4); vec3 dir = uStreak / len, side = cross(dir, c / max(dist, 1e-3)); side /= max(length(side), 1e-3);
  float insect = step(aSeed.w, uMix.z), w = mix(0.005, 0.009, fract(aSeed.w * 9.7)), W = max(w, dist * uPx * 0.55), l = max(len * (0.6 + 0.8 * fract(aSeed.w * 5.3)), W * 2.0);
  p += side * position.x * W + dir * position.y * l * 0.5;
  gl_Position = fxClip(p);
  vQ = position.xy;
  float a = (1.0 - smoothstep(${(BOX * 0.3).toFixed(1)}, ${(BOX * 0.5).toFixed(1)}, dist)) * smoothstep(1.5, 5.0, dist) * uMix.x * min(1.0, w / W * 1.6) * smoothstep(0.1, 1.2, p.y - uFloor);
  vec3 sun = uSunColor * sunVisibility(cameraPosition) / 3.14159; float mu = dot(c / max(dist, 1e-3), uSunDir);
  vec3 alb = mix(mix(vec3(0.62, 0.56, 0.42), vec3(0.95), uMix.y), vec3(0.05, 0.045, 0.04), insect);
  vC = vec4(alb * (sun * (0.45 + 1.8 * pow(max(mu, 0.0), 4.0)) + fxAmbient(0.6)), a);
}`;

const MOTE_FRAG = FRAG + /* glsl */`
varying vec2 vQ; varying vec4 vC;
void main(){
  float a = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * vC.a;
  if (a < 0.003) discard;
  ${OUT('vC.rgb', 'a')}
}`;

/**
 * Sensation de vitesse près du sol : poussières, insectes ou flocons épars qui filent autour de la caméra.
 * Mouvement entièrement dans le shader, volume replié autour de la caméra.
 */
export class AirMotes {
  constructor(kernel) {
    this.k = kernel; this.last = new THREE.Vector3(); this.speed = new THREE.Vector3(); this.fresh = true; this.level = 0; this.snow = 0; this.acc = 0;
    const rnd = makeRandom(77), seed = new Float32Array(MAX * 4); for (let i = 0; i < seed.length; i++) seed[i] = rnd();
    this.geometry = quadGeometry(true); this.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    this.u = { uOffset: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3(0, 0, 0.1) }, uMix: { value: new THREE.Vector4() }, uFloor: { value: -1e4 } };
    this.material = kernel.material('fx-air', MOTE_VERT, MOTE_FRAG, { uniforms: this.u, side: 2, forceSinglePass: true });
    this.mesh = kernel.mesh('air', this.geometry, this.material, 30);
  }

  update(dt) {
    const { ctx, env, world } = this.k, cam = ctx.camera.position, a = ctx.aircraft, u = this.u;
    _d.copy(cam).sub(this.last); this.last.copy(cam);
    if (this.fresh || _d.lengthSq() > 14400) { this.fresh = false; _d.set(0, 0, 0); this.speed.copy(a?.state.velocity ?? _d); }
    else this.speed.lerp(_v.copy(_d).divideScalar(dt), Math.min(1, dt * 8));
    const o = u.uOffset.value;
    o.set(fract(o.x + (env.wind.x * dt - _d.x) / BOX), fract(o.y + (-0.3 * dt - _d.y) / BOX), fract(o.z + (env.wind.z * dt - _d.z) / BOX));
    let want = 0;
    if (a && ctx.playing && !a.state.crashed) {
      const agl = a.state.agl, v = this.speed.length();
      want = smooth(22, 70, v) * (1 - 0.6 * smooth(40, 260, agl)) * (1 - 0.85 * (env.night || 0)) * (1 - clamp01((env.rain || 0) * 3)) * (1 - clamp01((env.snowfall || 0) * 3));
      if ((this.acc -= dt) < 0 && want > 0) {
        this.acc = 0.4;
        const water = world.waterHeightAt(cam.x, cam.z), g = world.heightAt(cam.x, cam.z); u.uFloor.value = Math.max(water, g);
        this.snowTo = world.surfaceAt(cam.x, cam.z) === 'snow' || cam.y > (world.meta.snowLine ?? 2300) ? 1 : water > g ? 0.7 : 0;
      }
    }
    this.level += (want - this.level) * Math.min(1, dt * 1.5);
    this.snow += ((this.snowTo || 0) - this.snow) * Math.min(1, dt);
    const on = this.mesh.visible = this.level > 0.02;
    if (!on) return;
    u.uStreak.value.copy(env.wind).sub(this.speed).multiplyScalar(1 / 55).clampLength(0.03, 4.5);
    u.uMix.value.set(0.62 * this.level, this.snow, 0.12 * (1 - this.snow) * (1 - (env.night || 0)), 0);
    this.geometry.instanceCount = Math.round(MAX * Math.min(1, this.k.amount) * (0.4 + 0.6 * this.level));
  }

  reset() { this.fresh = true; this.level = 0; this.acc = 0; this.mesh.visible = false; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
