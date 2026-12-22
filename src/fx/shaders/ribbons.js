import { FRAG, OUT, VERT } from './common.js';

/**
 * Un segment par instance. Positions exprimées dans la masse d'air (dérive du vent retranchée).
 * i0/i1 : extrémités A/B + instants — i2/i3 : tangentes A/B + intensités — i4 : couleur + durée
 * i5 : abscisse A, abscisse B, largeur initiale, largeur finale — i6 : apparition (s), ondulation, texture, graine
 */
export const RIBBON_VERT = VERT + /* glsl */`
uniform vec3 uDrift;
attribute vec4 i0, i1, i2, i3, i4, i5, i6;
varying vec4 vC; varying vec4 vT; varying vec4 vFog; varying vec3 vL; varying vec3 vSun; varying vec3 vAmb; varying float vZ, vD;
void main(){
  float y = position.y, t = mix(i0.w, i1.w, y), age = uFx - t, s = age / max(i4.w, 1e-3);
  if ((uFx - i1.w) >= i4.w || (i2.w + i3.w) <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float u = mix(i5.x, i5.y, y), w = mix(i5.z, i5.w, 1.0 - exp(-3.2 * max(s, 0.0))), sd = i6.w * 40.0;
  vec3 p = mix(i0.xyz, i1.xyz, y), d = normalize(mix(i2.xyz, i3.xyz, y));
  bool flatW = i6.z > 1.5; if (!flatW) p += uDrift;     // l'écume reste à la surface de l'eau
  // instabilité de sillage : ondulation croissante, continue le long du ruban
  float wob = i6.y * w * min(s * 2.5, 1.0), q = u / max(i5.w, 0.3);
  p += wob * vec3(sin(q * 0.41 + sd), sin(q * 0.33 + sd * 1.7) * 0.7, sin(q * 0.37 + sd * 2.3));
  vec3 rel = p - cameraPosition; float dist = length(rel); vec3 F = rel / max(dist, 1e-3), side = cross(d, flatW ? vec3(0.0, -1.0, 0.0) : F); float sl = length(side);
  side /= max(sl, 1e-3);
  float wide = max(w, dist * uPx * 0.9);
  gl_Position = fxClip(p + side * position.x * wide);
  vZ = -(viewMatrix * vec4(p, 1.0)).z;
  float a = mix(i2.w, i3.w, y) * smoothstep(0.0, max(i6.x, 1e-3), age) * (1.0 - smoothstep(0.3, 1.0, s)) * (w / wide);
  a *= smoothstep(0.6, 6.0 + w, dist) * (flatW ? 1.0 : smoothstep(0.0, 0.12, sl)) * cloudVis(gl_Position, dist);
  vC = vec4(i4.rgb, a); vT = vec4(position.x, u / (i5.w * 3.0 + 0.4) + i6.w * 7.0, s, i6.z);
  vFog = atmosFog(p); vSun = uSunColor * terrainShadow(p) / 3.14159; vAmb = fxAmbient(0.55);
  vD = mix(0.9, mix(2.4, 1.0, smoothstep(0.0, 0.35, s)), min(i6.z, 1.0));      // dilution : plus large, donc plus transparent
  if (flatW) sl = 1.0;
  vL = vec3(dot(uSunDir, side), -dot(uSunDir, F), sl);
}
`;

export const RIBBON_FRAG = FRAG + /* glsl */`
varying vec4 vC; varying vec4 vT; varying vec4 vFog; varying vec3 vL; varying vec3 vSun; varying vec3 vAmb; varying float vZ, vD;
void main(){
  float x = vT.x, c2 = 1.0 - x * x;
  if (vC.a < 0.002 || c2 <= 0.0) discard;
  vec4 n = texture2D(uNoise, vec2(vT.y, x * 0.22 + vT.w * 3.1)), m = texture2D(uNoise, vec2(vT.y * 3.3, x * 0.55 + 0.37));
  float chord = sqrt(c2), tex = vT.w > 0.0 ? 1.0 : 0.25, puff = n.r * 0.65 + m.g * 0.35;
  float d = chord * mix(1.0, smoothstep(0.22 + 0.36 * vT.z, 0.86, puff + 0.4 * chord - 0.1) * 1.4, tex);
  if (vT.w > 1.5) {                                  // écume : bords bouillonnants, déchirée en vieillissant
    vec4 f = texture2D(uNoise, vec2(vT.y * 5.0, x * 0.9 + 0.2));
    d = smoothstep(0.52 + 0.3 * vT.z, 1.0, n.r * 0.4 + f.g * 0.45 + m.b * 0.4 + 0.12 * c2) * smoothstep(0.0, 0.7, c2) * 0.8;
  }
  float a = 1.0 - exp(-d * vC.a * vD);
  float dz = sceneZ() - vZ; a *= vT.w > 1.5 ? step(-1.5, dz) : smoothstep(0.0, 1.0, dz / 1.2 + 0.05);
  if (a < 0.002) discard;
  float nx = x + (m.r - 0.5) * 0.9 * tex, lit = clamp((nx * vL.x + sqrt(max(0.0, 1.0 - nx * nx)) * vL.y) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = vC.rgb * (vSun * (0.25 + 0.85 * lit + 0.9 * pow(max(-vL.y, 0.0), 5.0) * (1.0 - a)) + vAmb * (0.8 + 0.2 * puff));
  c = c * vFog.a + vFog.rgb;
  ${OUT('c', 'a')}
}
`;
