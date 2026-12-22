/**
 * Découpage des champs relevé sur le GPU au chargement. Le hachage du shader de terrain (fieldColor,
 * terrain/material.js) dépend des arrondis de chaque GPU : on relit ses propres valeurs pour que les haies
 * tombent exactement sur les limites affichées. Par bloc, 32 valeurs : arbre binaire des coupes (1..15), genre (16..31).
 */
import * as THREE from 'three';
import { FullscreenQuad, BLIT_VERT } from '../../render/FullscreenQuad.js';

export const PX = 116, PY = 168;          // blocs couverts, centrés sur l'origine

const FRAG = /* glsl */`
precision highp float; precision highp int;
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); int k = c.x % 32; vec2 id = vec2(float(c.x / 32 - ${PX / 2}), float(c.y - ${PY / 2})), e = vec2(430.0, 300.0); float s = hash12(id), v = 0.0;
  if (k > 0) {
    int depth = k >= 16 ? 4 : k >= 8 ? 3 : k >= 4 ? 2 : k >= 2 ? 1 : 0;
    for (int i = 0; i < 4; i++) {
      float h = hash12(id * 7.13 + s * 91.7 + float(i) * 3.1), f = 0.34 + 0.32 * h; if (i == depth) { v = h; break; }
      bool right = ((k >> (depth - 1 - i)) & 1) == 1;
      if (e.x > e.y * 0.8) { if (!right) { e.x *= f; s = fract(s * 3.7 + 0.13); } else { e.x *= 1.0 - f; s = fract(s * 5.3 + 0.41); } }
      else { if (!right) { e.y *= f; s = fract(s * 4.1 + 0.27); } else { e.y *= 1.0 - f; s = fract(s * 6.7 + 0.59); } }
    }
    if (depth == 4) v = hash12(vec2(s * 517.0, id.x + id.y * 3.0));
  }
  vec3 p = fract(v * vec3(1.0, 255.0, 65025.0)); p -= p.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0); gl_FragColor = vec4(p, 1.0);
}`;

export function readParcels(renderer) {
  const W = PX * 32, rt = new THREE.WebGLRenderTarget(W, PY, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const m = new THREE.ShaderMaterial({ vertexShader: BLIT_VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }), q = new FullscreenQuad(), old = renderer.getRenderTarget();
  q.render(renderer, m, rt); const b = new Uint8Array(W * PY * 4), o = new Float32Array(W * PY); renderer.readRenderTargetPixels(rt, 0, 0, W, PY, b); renderer.setRenderTarget(old);
  for (let i = 0; i < o.length; i++) o[i] = b[i * 4] / 255 + b[i * 4 + 1] / 65025 + b[i * 4 + 2] / 16581375;
  rt.dispose(); m.dispose(); q.dispose(); return o;
}
