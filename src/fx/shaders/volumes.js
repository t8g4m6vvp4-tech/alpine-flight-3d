import { FRAG, OUT, VERT } from './common.js';

/**
 * Volumes marchés dans une boîte orientée (repère avion : arrière = +Z).
 * i0 : centre, genre — i1 : quaternion — i2 : demi-dimensions, intensité — i3, i4 : paramètres
 * Genres : 0 flamme (rayon, longueur, PC, graine | base z) ; 1 vapeur d'aile (BA emplanture, BA saumon, cordes |
 * épaisseur, décalage z, défilement, zone centrale) ; 2 cône transsonique (r corps, r max, z0, z1 | graine, éclat) ;
 * 3 faisceau de phare (tangente, longueur).
 */
export const VOLUME_VERT = VERT + /* glsl */`
attribute vec4 i0, i1, i2, i3, i4;
varying vec3 vLocal; varying float vZ;
flat varying vec3 vRo; flat varying vec4 vHalf; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vFog; flat varying vec3 vSun; flat varying vec3 vAmb; flat varying float vKind; flat varying float vMu;
vec3 rot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  if (i2.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 l = position * i2.xyz, rel = i0.xyz - cameraPosition, p = rot(i1, l) + i0.xyz;
  gl_Position = fxClip(p); vZ = gl_Position.w;
  vLocal = l; vRo = rot(vec4(-i1.xyz, i1.w), -rel); vHalf = i2; vA = i3; vB = i4; vKind = i0.w;
  vFog = atmosFog(i0.xyz); vFog.a *= cloudVis(fxClip(i0.xyz), length(rel));
  vSun = uSunColor * terrainShadow(i0.xyz) / 3.14159; vAmb = fxAmbient(0.6);
  vMu = dot(normalize(rel), uSunDir);
}
`;

export const VOLUME_FRAG = FRAG + /* glsl */`
uniform float uGlow;
varying vec3 vLocal; varying float vZ;
flat varying vec3 vRo; flat varying vec4 vHalf; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vFog; flat varying vec3 vSun; flat varying vec3 vAmb; flat varying float vKind; flat varying float vMu;

// rgb = lumière émise par mètre
vec3 flame(vec3 p){
  float r0 = vA.x, L = vA.y, ab = vA.z, z = p.z - vB.x, s = z / L, rho = length(p.xy) / r0;
  if (s < 0.0 || s > 1.0) return vec3(0.0);
  float ang = atan(p.y, p.x) / 6.2832;
  float n = texture2D(uNoise, vec2(ang * 2.0 + vA.w, z / (r0 * 14.0) - uFx * 7.0)).r - 0.5, n2 = texture2D(uNoise, vec2(ang + z * 0.13, z / (r0 * 5.0) - uFx * 11.0)).b - 0.5;
  float flick = n * (0.25 + 1.1 * s) + n2 * 0.35 * s;
  float R = 0.9 * (1.0 - 0.72 * pow(s, 1.25)) + flick * 0.45;                      // enveloppe extérieure
  float sheath = (1.0 - smoothstep(R * 0.35, R, rho)) * exp(-s * 1.5) * (1.0 - smoothstep(0.7, 1.0, s));
  // disques de Mach : cellules de choc régulières, amorties vers l'aval
  float cell = z / (r0 * 2.05) - 0.42, f = fract(cell) - 0.5, tri = abs(f) * 2.0;
  float rc = 0.62 * (1.0 - 0.45 * s) * (0.12 + 0.88 * tri);
  float cone = exp(-pow(rho / max(rc, 0.05), 2.0) * 1.3) * (0.18 + 0.82 * tri) * step(0.0, cell);
  float disc = exp(-pow(f / 0.075, 2.0) - pow(rho / 0.34, 2.0)) * step(-0.05, cell);
  float damp = exp(-s * 3.4) * (1.0 - smoothstep(0.4, 0.75, s));
  vec3 hot = mix(vec3(0.24, 0.26, 1.0), vec3(1.0, 0.36, 0.09), smoothstep(0.02, 0.5, s + flick * 0.12));
  vec3 c = hot * sheath * 1.5;
  c += mix(vec3(0.55, 0.42, 1.0), vec3(1.0, 0.5, 0.2), smoothstep(0.0, 0.45, s)) * cone * damp * 4.6 * ab;
  c += vec3(1.0, 0.78, 0.55) * disc * damp * 14.0 * ab;
  c += vec3(0.5, 0.55, 1.0) * exp(-pow(rho / 0.7, 4.0) - s * 26.0) * 5.0;           // bouche de tuyère
  return c * (1.0 + n2 * 0.5) / r0;
}

float wing(vec3 p){
  float ax = abs(p.x) / vHalf.x, le = mix(vA.x, vA.y, ax), ch = mix(vA.z, vA.w, ax), z = p.z + vB.y, c = (z - le) / ch, y = p.y + vHalf.y - 0.05;
  if (c < 0.0 || y < 0.0) return 0.0;
  vec2 q = vec2(p.x * 0.11, z * 0.045 - uFx * vB.z);
  float n = texture2D(uNoise, q).r, m = texture2D(uNoise, q * 2.7 + 0.31).g, th = vB.x * (0.18 + 0.75 * c) * (1.0 - 0.55 * ax) * (0.55 + 0.9 * n);
  float env = smoothstep(0.02, 0.3, c) * (1.0 - smoothstep(0.75, 1.35, c + 0.5 * (m - 0.5))) * smoothstep(vB.w * 0.5, vB.w * 1.4, ax) * (1.0 - smoothstep(0.8, 1.0, ax));
  float h = y / max(th, 0.02);
  float f = texture2D(uNoise, q * vec2(6.5, 4.0) + 0.7).b, d = env * exp(-h * h * 1.6) * (0.25 + 0.75 * m + 0.55 * (f - 0.5));
  return max(0.0, d - 0.1 - (1.0 - vHalf.w) * 0.5) * 2.3;
}

float shock(vec3 p){
  float s = (p.z + vHalf.z) / (2.0 * vHalf.z), r = length(p.xy * vec2(1.0, 1.12)), a = atan(p.y, p.x) / 6.2832;
  float n = texture2D(uNoise, vec2(a * 2.0 + vB.x, s * 0.35 - uFx * 0.9)).r - 0.5, m = texture2D(uNoise, vec2(a * 5.0, s * 0.8 - uFx * 2.1)).g - 0.5;
  float R = mix(vA.x, vA.y, pow(clamp(s, 0.0, 1.0), 0.62)) * (1.0 + 0.05 * n), w = mix(0.1, 0.3, s) * (1.0 + vB.y);
  float shell = exp(-pow((r - R) / w, 2.0)), fill = (1.0 - smoothstep(R * 0.55, R, r)) * 0.07;
  float end = 1.0 - smoothstep(0.72, 0.97, s + 0.16 * n + 0.08 * m);
  return (shell + fill) * smoothstep(0.02, 0.35, s) * end * max(0.0, 0.7 + 1.5 * n + 0.8 * m) * (0.35 + 0.65 * s);
}

void main(){
  if (uGlow <= 0.0) discard;
  vec3 rd = vLocal - vRo, inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-5);
  vec3 a = (-vHalf.xyz - vRo) * inv, b = (vHalf.xyz - vRo) * inv, lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.0), t1 = min(min(hi.x, min(hi.y, hi.z)), sceneZ() / vZ);
  if (t1 <= t0) discard;
  float len = length(rd), L = (t1 - t0) * len;
  if (vKind > 2.5) {                                // faisceau de phare : diffusion par l'air chargé
    float acc = 0.0;
    for (int i = 0; i < 8; i++) {
      vec3 p = vRo + rd * mix(t0, t1, (float(i) + ign()) / 8.0); float z = vHalf.z - p.z, q = length(p.xy) / (0.12 + z * vA.x);
      acc += exp(-q * q * 2.2) / (0.12 + z * vA.x) * exp(-z * vA.z) * smoothstep(0.0, 0.6, z) * (1.0 - smoothstep(0.6, 1.0, z / vA.y));
    }
    vec3 c = vec3(1.0, 0.9, 0.7) * uGlow * acc / 8.0 * L * vHalf.w * vFog.a;
    ${OUT('c', '1.0', '0.0')}
    return;
  }
  const int N = 18;
  float st = (t1 - t0) / float(N), t = t0 + st * ign(), ds = L / float(N);
  if (vKind < 0.5) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < N; i++, t += st) c += flame(vRo + rd * t);
    c *= ds * vHalf.w * uGlow * vFog.a;
    ${OUT('c', '1.0', '0.0')}
    return;
  }
  float d = 0.0;
  for (int i = 0; i < N; i++, t += st) { vec3 p = vRo + rd * t; d += vKind < 1.5 ? wing(p) : shock(p); }
  float al = 1.0 - exp(-max(d, 0.0) * ds * (vKind < 1.5 ? 1.0 : vHalf.w * 0.95));
  if (al < 0.003) discard;
  al *= 0.82;
  vec3 c = vec3(0.95) * (vSun * phase(vMu) + vAmb);
  c = c * vFog.a + vFog.rgb;
  ${OUT('c', 'al')}
}
`;
