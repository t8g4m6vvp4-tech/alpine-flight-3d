/**
 * Tous les feux du monde dans UN nuage de points additif : balisage, rampes, PAPI, lampadaires, obstacles.
 * Taille écran minimale (lisibles à plusieurs kilomètres), extinction dans la brume adoucie, directivité et
 * angle du PAPI évalués par sommet.
 */
import * as THREE from 'three';
import { ATMOS_PARS, atmos } from '../../render/atmosphere.js';
import { PULL_GLSL } from './materials.js';

/** Genres : p = paramètre (angle PAPI en rad, phase d'éclat 0..1). PAPI : color = [écart à l'unité intérieure (m), pas (m), 0]. */
export const K = { LAMP: 0, BEAM: 1, BICOLOR: 2, PAPI: 3, STROBE: 4, OBSTACLE: 5, OMNI: 6 };
export const COLORS = { white: [1, 0.93, 0.8], warm: [1, 0.58, 0.24], yellow: [1, 0.68, 0.16], red: [1, 0.04, 0.02], green: [0.05, 1, 0.3], blue: [0.1, 0.25, 1] };

export class LightList {
  constructor() { this.pos = []; this.col = []; this.p = []; this.dir = []; }
  get count() { return this.pos.length / 3; }
  /** dx,dz : direction horizontale VERS laquelle le feu éclaire (d'où il est visible). reach : portée de référence (m). */
  add(x, y, z, color, size, power, kind = K.OMNI, param = 0, dx = 0, dz = 0) { this.pos.push(x, y, z); this.col.push(...color); this.p.push(size, power, kind, param); this.dir.push(dx, dz); }
}

export class Lights {
  constructor(list) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(list.pos, 3)); g.setAttribute('aCol', f(list.col, 3)); g.setAttribute('aP', f(list.p, 4)); g.setAttribute('aDir', f(list.dir, 2));
    this.uniforms = { ...atmos, uPx: { value: 400 }, uMinPx: { value: 2 }, uOn: { value: 0 } };
    this.material = new THREE.ShaderMaterial({
      name: 'feux', uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
      precision highp float; ${ATMOS_PARS} ${PULL_GLSL}
      attribute vec3 aCol; attribute vec4 aP; attribute vec2 aDir; uniform float uPx, uMinPx, uOn; varying vec3 vC;
      void main(){
        highp vec3 d = position - cameraPosition; float dist = length(d), kind = aP.z, front = dot(-d.xz / max(length(d.xz), 0.1), aDir), I = aP.y; vec3 c = aCol;
        if (kind > 2.5 && kind < 3.5) { float px = aCol.y * uPx / dist, want = uMinPx * 1.7; d.xz += vec2(-aDir.y, aDir.x) * aCol.x * max(0.0, want / px - 1.0); } // unités PAPI jamais confondues à l'écran
        float day = 0.0;                                                     // éclat conservé en plein jour
        if (kind < 0.5) { day = 0.0; }
        else if (kind < 1.5) { I *= smoothstep(-0.05, 0.6, front); day = 0.12; }
        else if (kind < 2.5) { c = front > 0.0 ? aCol : vec3(1.0, 0.04, 0.02); I *= 0.25 + 0.75 * smoothstep(0.0, 0.5, abs(front)); day = 0.16; }
        else if (kind < 3.5) { float el = atan(-d.y, max(length(d.xz), 0.1)); c = mix(vec3(1.0, 0.03, 0.015), vec3(1.0, 0.95, 0.88), smoothstep(aP.w - 0.0008, aP.w + 0.0008, el)); I *= smoothstep(0.75, 0.94, front); day = 0.7; }
        else if (kind < 4.5) { float ph = fract(uTime * 1.0 + aP.w); I *= smoothstep(0.0, 0.4, front) * exp(-ph * 22.0) * 3.0; day = 0.25; }
        else if (kind < 5.5) { I *= 0.25 + 0.75 * smoothstep(0.1, 0.5, 0.5 + 0.5 * sin(uTime * 2.4 + aP.w * 6.283)); day = 0.15; }
        else day = 0.06;
        I *= mix(day, 1.0, uOn);
        float px = aP.x * uPx / dist, mn = uMinPx * (kind > 2.5 && kind < 3.5 ? 1.5 : 1.0);
        I *= px < mn ? pow(px / mn, kind < 0.5 ? 1.15 : 0.42) : 1.0;       // plus petit que le pixel : pâlit lentement
        float tau = atmosTau(position).w; I *= kind < 0.5 ? exp(-tau * 0.42) : exp(-tau * 0.03) / (1.0 + 0.05 * tau * sqrt(tau)); // le balisage perce la brume
        gl_PointSize = min(max(px, mn) * (1.0 + 1.5 * min(1.0, tau)), 72.0); vC = c * I;
        vec4 mv = vec4(mat3(viewMatrix) * d, 1.0); gl_Position = projectionMatrix * mv; pullDepth(mv.xyz, 0.004 + min(dist * 1.5e-6, 0.012));
        if (I < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
      fragmentShader: /* glsl */`
      precision highp float; varying vec3 vC;
      void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float a = exp(-r * 5.0) * (1.0 - r); float core = exp(-r * 26.0);
        gl_FragColor = vec4(vC * a * 2.2 + vC * core * 2.0 + vec3(dot(vC, vec3(0.33))) * core * 0.35, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const o = this.object = new THREE.Points(g, this.material); o.name = 'feux'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 20;
  }
  update(ctx) {
    const e = ctx.env, h = ctx.size.h * ctx.size.dpr; this.uniforms.uPx.value = ctx.camera.projectionMatrix.elements[5] * h * 0.5; this.uniforms.uMinPx.value = Math.max(2.2, h / 260);
    const murk = Math.min(1, Math.max(0, (atmos.uFogDensity.value - 0.00012) / 0.0008)) * 0.8 + 0.35 * (e.rain || 0); this.uniforms.uOn.value = Math.min(1, Math.max(e.night || 0, murk));
  }
}
