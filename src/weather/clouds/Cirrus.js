import * as THREE from 'three';
import { atmos, ATMOS_PARS } from '../../render/atmosphere.js';
import { MAP_SIZE } from '../CloudField.js';

const ALT = 9800;

/** Voile de cirrus : plan à haute altitude tracé par un triangle plein écran, filaments étirés dans le sens du vent. */
export class Cirrus {
  constructor(ctx, mapTexture) {
    this.ctx = ctx;
    this.uniforms = {
      ...atmos, uMap: { value: mapTexture }, uAmount: { value: 0.5 }, uDir: { value: new THREE.Vector2(1, 0) }, uShift: { value: 0 },
    };
    const m = this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, 
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */`
      varying highp vec3 vD;
      void main(){
        vec3 v = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
        vD = v * mat3(viewMatrix);
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position = vec4(position.xy, 0.0, 1.0);
        #else
          gl_Position = vec4(position.xy, 1.0, 1.0);
        #endif
      }`,
      fragmentShader: /* glsl */`
      precision highp float;
      ${ATMOS_PARS}
      uniform sampler2D uMap; uniform float uAmount, uShift; uniform vec2 uDir;
      varying highp vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        float far = (${ALT.toFixed(1)} - cameraPosition.y) / d.y;
        if (far < 0.0 || far > 90000.0) discard;
        highp vec3 vP = cameraPosition + d * far;
        vec2 q = vP.xz / ${MAP_SIZE.toFixed(1)};
        vec2 s = vec2(dot(q, uDir) - uShift, dot(q, vec2(-uDir.y, uDir.x)));
        // bancs diffus, puis fibres très allongées dont la courbure suit un champ lent : aucune arête franche
        vec4 slow = texture2D(uMap, s * vec2(0.21, 0.34) + 0.11);
        float curl = slow.g - 0.5, bank = texture2D(uMap, s * vec2(0.23, 0.39) + 0.37 + curl * 0.07).r * 0.6 + slow.r * 0.4;
        float fray = texture2D(uMap, s * vec2(1.3, 2.9) + 0.29).r - 0.5;
        vec2 f = vec2(s.x * 0.2 + fray * 0.02, s.y + curl * 0.022 + 0.012 * sin(s.x * 9.0 + curl * 3.0) + fray * 0.007);
        float veil = texture2D(uMap, f * vec2(1.7, 1.9) + 0.53).g;
        float fib = texture2D(uMap, f * vec2(1.0, 5.3)).r * 0.42 + texture2D(uMap, f * vec2(1.4, 13.1) + 0.13).g * 0.33 + texture2D(uMap, f * vec2(2.1, 31.7) + 0.71).r * 0.25;
        float m = smoothstep(0.98 - uAmount * 0.75, 1.12, bank + 0.3 * veil);
        float a = m * (0.55 + 0.45 * smoothstep(0.15, 1.05, fib + 0.25 * (m - 0.5))) * (0.55 + 0.45 * veil);
        a *= smoothstep(0.03, 0.2, abs(d.y)) * 0.34;
        float mu = dot(d, uCloudLightDir);
        vec3 c = uCloudLightColor * (0.10 + 0.16 * pow(max(mu, 0.0), 8.0) + 0.05 * mu * mu) + uAmbSky * 0.30;
        gl_FragColor = vec4(applyAtmos(c, cameraPosition + d * min(far, 26000.0)), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mesh = this.object = new THREE.Mesh(g, m);
    mesh.name = 'cirrus'; mesh.frustumCulled = false; mesh.renderOrder = -950;
  }

  update(dt) {
    const { env } = this.ctx, u = this.uniforms;
    u.uAmount.value = env.cirrus ?? 0.4;
    u.uShift.value = (u.uShift.value + dt * 0.0006) % 20;
    this.object.visible = u.uAmount.value > 0.02;
  }

  /** Oriente les filaments dans le lit du vent (au changement de temps seulement). */
  align(wind) { const l = Math.hypot(wind.x, wind.z); if (l > 0.1) this.uniforms.uDir.value.set(wind.x / l, wind.z / l); }
  dispose() { this.object.geometry.dispose(); this.material.dispose(); }
}
