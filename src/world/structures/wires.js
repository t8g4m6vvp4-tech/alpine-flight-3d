/**
 * Câbles (téléphériques, lignes électriques, ponts suspendus, clôtures) : rubans face caméra, jamais plus fins
 * qu'un pixel ; en dessous, c'est l'opacité qui baisse. Un seul maillage.
 */
import * as THREE from 'three';
import { ATMOS_PARS, atmos } from '../../render/atmosphere.js';

export class WireList {
  constructor() { this.a = []; this.count = 0; }
  /** Segment droit. shade : albédo gris linéaire ; reach : distance d'effacement (m). */
  add(ax, ay, az, bx, by, bz, r, shade = 0.08, reach = 6000) { this.a.push(ax, ay, az, bx, by, bz, r, shade, reach); this.count++; }
  /** Chaînette parabolique entre deux points, flèche `sag` ; cb(x0,y0,z0,x1,y1,z1) reçoit chaque segment. */
  span(ax, ay, az, bx, by, bz, sag, n, r, shade, reach, cb) {
    let x = ax, y = ay, z = az;
    for (let i = 1; i <= n; i++) { const t = i / n, X = ax + (bx - ax) * t, Z = az + (bz - az) * t, Y = ay + (by - ay) * t - 4 * sag * t * (1 - t); this.add(x, y, z, X, Y, Z, r, shade, reach); cb?.(x, y, z, X, Y, Z); x = X; y = Y; z = Z; }
  }
}

export class Wires {
  constructor(list) {
    const n = list.count, P = new Float32Array(n * 12), Q = new Float32Array(n * 12), A = new Float32Array(n * 16), I = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const o = i * 9, L = list.a;
      for (let k = 0; k < 4; k++) { const e = k >> 1, p = (i * 4 + k) * 3, s = e ? 3 : 0, t = e ? 0 : 3; for (let j = 0; j < 3; j++) { P[p + j] = L[o + s + j]; Q[p + j] = L[o + t + j]; } const q = (i * 4 + k) * 4; A[q] = (k & 1 ? 1 : -1) * (e ? -1 : 1); A[q + 1] = L[o + 6]; A[q + 2] = L[o + 7]; A[q + 3] = L[o + 8]; }
      I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aOther', new THREE.BufferAttribute(Q, 3)); g.setAttribute('aW', new THREE.BufferAttribute(A, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
    this.uniforms = { ...atmos, uPx: { value: 400 } };
    this.material = new THREE.ShaderMaterial({
      name: 'cables', uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
      precision highp float; attribute vec3 aOther; attribute vec4 aW; uniform float uPx; varying float vA; varying highp vec3 vW; varying vec2 vS; varying vec3 vN;
      void main(){
        highp vec3 d = position - cameraPosition, o = aOther - cameraPosition; vec3 e = normalize(o - d), s = cross(e, normalize(d)); float l = length(s); s = l > 1e-4 ? s / l : vec3(0.0, 1.0, 0.0);
        float dist = length(d), px = dist / uPx, r = max(aW.y, 0.62 * px); vA = min(1.0, aW.y / (0.62 * px)) * (1.0 - smoothstep(aW.w * 0.7, aW.w, dist)); vA = pow(vA, 0.8);
        d += s * aW.x * r; vW = d + cameraPosition; vS = vec2(aW.x * sign(dot(e, vec3(0.577))), aW.z); vN = s * aW.x;
        gl_Position = vA < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
      }`,
      fragmentShader: /* glsl */`
      precision highp float; ${ATMOS_PARS} varying float vA; varying highp vec3 vW; varying vec2 vS; varying vec3 vN;
      void main(){
        vec3 V = normalize(cameraPosition - vW), n = normalize(vN + V * sqrt(max(0.05, 1.0 - dot(vN, vN))));
        vec3 c = vS.y / 3.14159 * (uSunColor * sunVisibility(vW) * max(dot(n, uSunDir), 0.0) + mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5));
        gl_FragColor = vec4(applyAtmos(c, vW), vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const o = this.object = new THREE.Mesh(g, this.material); o.name = 'cables'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 12; this.triangles = n * 2;
  }
  update(ctx) { this.uniforms.uPx.value = ctx.camera.projectionMatrix.elements[5] * ctx.size.h * ctx.size.dpr * 0.5; }
}
