import { FRAG, OUT, VERT } from './common.js';

/**
 * i0 : position initiale, genre — i1 : vitesse initiale, graine — i2 : vitesse limite (vent, chute), traînée
 * i3 : naissance, durée, taille initiale, taille finale — i4 : couleur, opacité
 * i5 : émission, altitude du sol, rotation (rad/s), étirement (s)
 * Genres : 0 volute, 1 feu, 2 gouttelettes, 3 éclat solide, 4 écume à plat, 5 étincelle.
 */
export const PARTICLE_VERT = VERT + /* glsl */`
attribute vec4 i0, i1, i2, i3, i4, i5;
varying vec2 vQ; varying vec2 vUv; // constants par quad : « flat » évite l'erreur d'interpolation sur le genre
flat varying vec4 vC; flat varying vec4 vK; flat varying vec4 vFog; flat varying vec3 vL; flat varying vec3 vSun; flat varying vec3 vAmb; flat varying float vZ;
void main(){
  float age = uFx - i3.x, s = age / max(i3.y, 1e-3);
  if (age < 0.0 || s >= 1.0 || i4.a <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float kind = i0.w, k = max(i2.w, 0.02), ek = exp(-k * age);
  vec3 p = i0.xyz + i2.xyz * age + (i1.xyz - i2.xyz) * ((1.0 - ek) / k), v = i2.xyz + (i1.xyz - i2.xyz) * ek;
  float rest = step(p.y, i5.y);                      // retombé au sol
  if (rest > 0.5 && kind != 4.0) { p.y = i5.y; v = vec3(0.0); }
  float grow = kind == 1.0 ? sqrt(s) : 1.0 - (1.0 - s) * (1.0 - s);
  float size = mix(i3.z, i3.w, grow);
  vec3 rel = p - cameraPosition; float dist = length(rel);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), F = -rel / max(dist, 1e-3);
  float a = i4.a, minS = dist * uPx * 0.7, w = max(size, minS), h = w;
  a *= size * size / (w * w);
  float ang = i1.w * 6.2832 + i5.z * age * (1.0 - rest);
  if (kind == 4.0) { R = vec3(1.0, 0.0, 0.0); U = vec3(0.0, 0.0, -1.0); }
  else if (i5.w > 0.0) {
    // aligné sur la vitesse apparente
    float sp = length(v); vec3 d = sp > 0.1 ? v / sp : vec3(0.0, 1.0, 0.0), sd = cross(d, F); float sl = length(sd);
    if (sl > 0.05) { U = d; R = sd / sl; ang = 0.0; h = w + sp * i5.w * sl; a *= mix(1.0, w / h, 0.55); }
  }
  float ca = cos(ang), sa = sin(ang);
  vec3 X = R * ca + U * sa, Y = U * ca - R * sa;
  gl_Position = fxClip(p + X * position.x * w + Y * position.y * h);
  vZ = -(viewMatrix * vec4(p, 1.0)).z;
  vQ = position.xy;
  float tile = floor(fract(i1.w * 7.13) * 4.0);
  vUv = (vec2(mod(tile, 2.0), floor(tile * 0.5)) + position.xy * 0.48 + 0.5) * 0.5;
  float fin = kind == 0.0 || kind == 4.0 ? smoothstep(0.0, 0.08, s) : 1.0;
  float fout = kind == 3.0 ? 1.0 - smoothstep(0.9, 1.0, s) : kind == 5.0 ? 1.0 - s * s : 1.0 - smoothstep(0.35, 1.0, s);
  float near = kind == 3.0 ? 1.0 : smoothstep(0.25 + size * 0.15, 1.6 + size * 1.4, dist);
  vK = vec4(kind, s, i1.w, i5.x);
  vC = vec4(i4.rgb, a * fin * fout * near * cloudVis(gl_Position, dist));
  vFog = atmosFog(p);
  vSun = uSunColor * terrainShadow(p) / 3.14159;
  vAmb = fxAmbient(0.6);
  vL = vec3(dot(uSunDir, X), dot(uSunDir, Y), kind == 4.0 ? uSunDir.y : dot(uSunDir, F));
}
`;

export const PARTICLE_FRAG = FRAG + /* glsl */`
uniform sampler2D uPuff; uniform float uGlow;
varying vec2 vQ; varying vec2 vUv; // constants par quad : « flat » évite l'erreur d'interpolation sur le genre
flat varying vec4 vC; flat varying vec4 vK; flat varying vec4 vFog; flat varying vec3 vL; flat varying vec3 vSun; flat varying vec3 vAmb; flat varying float vZ;
void main(){
  float kind = vK.x, s = vK.y, r2 = dot(vQ, vQ), a = vC.a, o = 1.0;
  if (a < 0.002) discard;
  vec3 c = vC.rgb;
  float dz = sceneZ() - vZ;
  if (kind == 3.0) {                                 // éclat anguleux
    float an = atan(vQ.y, vQ.x), e = 0.62 + 0.3 * sin(an * 2.0 + vK.z * 40.0) * sin(an * 3.0 + vK.z * 91.0);
    if (r2 > e * e || dz < -0.4) discard;
    c = c * (vSun * (0.35 + 0.65 * max(vL.z, 0.0)) + vAmb) + vK.w * vec3(3.0, 0.9, 0.2) * (1.0 - s) * (1.0 - s);
    a = 1.0;
  } else if (kind == 5.0) {
    if (dz < 0.0) discard;
    float g = max(0.0, 1.0 - r2); a *= g * g; o = 0.0;
    c = mix(vec3(1.0, 0.75, 0.4), vec3(1.0, 0.28, 0.05), s) * vK.w * uGlow;
  } else if (kind == 2.0) {                          // eau, neige, poussière fine
    vec4 t = texture2D(uPuff, vUv);
    float d = max(0.0, 1.0 - r2); d *= d * mix(0.4, 1.5, t.g) * (0.45 + 0.9 * t.r);
    a *= clamp(d, 0.0, 1.0) * smoothstep(-0.1, 0.5, dz);
    c *= vSun * (0.65 + 0.35 * vL.z + 0.7 * pow(max(-vL.z, 0.0), 4.0)) + vAmb;
  } else {
    vec4 t = texture2D(uPuff, vUv);
    float er = s * (kind == 4.0 ? 0.75 : 0.5), d = smoothstep(er * (0.35 + 0.65 * t.g), er * (0.35 + 0.65 * t.g) + 0.75, t.r) * (1.0 - smoothstep(0.55, 1.0, r2 + (t.g - 0.5) * 0.3));
    float soft = kind == 4.0 ? step(-1.2, dz) : smoothstep(0.0, 1.0, dz / (0.35 + 0.25 * vZ * uPx * 40.0 + 0.6));
    a *= d * soft;
    if (kind == 1.0) {                               // feu : cœur clair, bords rougis puis suie
      float heat = clamp(t.r * 1.25 * (1.0 - s * 0.85) - t.g * 0.25 * s, 0.0, 1.0);
      vec3 f = mix(vec3(0.55, 0.05, 0.008), vec3(1.0, 0.3, 0.045), smoothstep(0.1, 0.5, heat));
      f = mix(f, vec3(1.0, 0.7, 0.3), smoothstep(0.5, 0.95, heat));
      c = c * (vSun * 0.5 + vAmb) + f * vK.w * uGlow * heat; o = 0.55 + 0.4 * s;
    } else {
      vec3 n = vec3((t.ba - 0.5) * 2.4 + vQ * 0.55, 0.75);
      float lit = kind == 4.0 ? max(vL.z, 0.0) : clamp(dot(normalize(n), vL) * 0.5 + 0.5, 0.0, 1.0);
      c *= vSun * (0.18 + 0.95 * lit * lit + 0.6 * pow(max(-vL.z, 0.0), 5.0) * (1.0 - t.r)) + vAmb * (0.75 + 0.25 * t.r);
      c += vK.w * vec3(1.0, 0.32, 0.06) * uGlow * pow(1.0 - s, 9.0) * t.r;
    }
  }
  if (a < 0.002) discard;
  c = c * vFog.a + (o > 0.0 ? vFog.rgb : vec3(0.0));
  ${OUT('c', 'a', 'a * o')}
}
`;
