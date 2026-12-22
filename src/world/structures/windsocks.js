/** Manches à air : un seul maillage, gonflées, orientées et agitées dans le vertex shader selon le vent. */
import * as THREE from 'three';
import { ATMOS_PARS, atmos } from '../../render/atmosphere.js';

const _w = new THREE.Vector3(), _p = new THREE.Vector3();
export class Windsocks {
  constructor(socks) {
    this.socks = socks; const N = 12, M = 10, P = [], A = [], I = [];
    for (const [x, y, z, s] of socks) { const o = P.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { P.push(x, y, z); A.push(i / N, (j / M) * 6.28318, s); } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = o + i * (M + 1) + j; I.push(a, a + 1, a + M + 2, a, a + M + 2, a + M + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(A), 3)); g.setIndex(I);
    this.uniforms = { ...atmos, uWind: { value: new THREE.Vector3(1, 0, 0) } }; this.triangles = I.length / 3;
    this.material = new THREE.ShaderMaterial({
      name: 'manches', uniforms: this.uniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
      precision highp float; attribute vec3 aS; uniform vec3 uWind; uniform highp float uTime; varying float vT; varying highp vec3 vW; varying vec3 vN;
      void main(){
        float sp = length(uWind.xz), fill = clamp(sp / 7.5, 0.0, 1.0), t = aS.x, L = 3.4 * aS.z; vec2 h = sp > 0.1 ? uWind.xz / sp : vec2(1.0, 0.0);
        float ph = dot(position.xz, vec2(0.7, 1.3)), flap = (0.05 + 0.1 * (1.0 - fill)) * sin(uTime * (3.0 + sp * 0.7) - t * 5.0 + ph) * t, yaw = 0.25 * sin(uTime * 0.7 + ph) * (1.0 - 0.6 * fill) + flap;
        h = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * h; float droop = mix(1.45, 0.06, pow(fill, 0.7));                 // la pointe retombe quand le vent faiblit
        float a = droop * (0.35 + 0.65 * t), c = cos(a), s = sin(a); vec3 dir = vec3(h.x * c, -s, h.y * c), side = vec3(-h.y, 0.0, h.x), up = cross(side, dir);
        float r = mix(0.46, 0.2, t) * aS.z * mix(0.55, 1.0, max(fill, 1.0 - t)); vec3 n = side * cos(aS.y) + up * sin(aS.y);
        float a0 = droop * (0.35 + 0.325 * t); vec3 p = position + vec3(h.x * cos(a0), -sin(a0), h.y * cos(a0)) * t * L + n * r; p.y += flap * 0.5;
        vT = t; vW = p; vN = n; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * (p - cameraPosition), 1.0);
      }`,
      fragmentShader: /* glsl */`
      precision highp float; ${ATMOS_PARS} varying float vT; varying highp vec3 vW; varying vec3 vN;
      void main(){ vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), c = mod(floor(vT * 4.999), 2.0) < 0.5 ? vec3(0.8, 0.13, 0.025) : vec3(0.78);
        float d = dot(n, uSunDir); vec3 l = uSunColor * sunVisibility(vW) * (max(d, 0.0) + 0.35 * max(-d, 0.0)) + mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5);
        gl_FragColor = vec4(applyAtmos(c / 3.14159 * l + c * uNight * 0.25, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const o = this.object = new THREE.Mesh(g, this.material); o.name = 'manches'; o.frustumCulled = false; o.matrixAutoUpdate = false; this.uniforms.uWind.value.set(2, 0, 1);
  }
  /** Le vent local (rafales comprises) est pris à la manche la plus proche de la caméra. */
  update(ctx, dt) {
    const c = ctx.camera.position; let d = 1e12, b = null; for (const s of this.socks) { const q = (s[0] - c.x) ** 2 + (s[2] - c.z) ** 2; if (q < d) { d = q; b = s; } }
    this.object.visible = d < 3e6; if (!this.object.visible) return; _p.set(b[0], b[1], b[2]); ctx.env.windAt(_p, ctx.time, _w); this.uniforms.uWind.value.lerp(_w, 1 - Math.exp(-dt * 1.5));
  }
}
