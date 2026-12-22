/** Shaders de la chaîne d'image. Toutes les couleurs sont linéaires jusqu'à la dernière ligne de FINAL. */

export const DEPTH_GLSL = /* glsl */`
#ifndef DEPTH_GLSL_INCLUDED
#define DEPTH_GLSL_INCLUDED
uniform highp vec4 uDepthParams; // near, far, 1 si profondeur inversée
float depthToViewZ(float d){     // négatif devant la caméra
  float n = uDepthParams.x, f = uDepthParams.y;
  return uDepthParams.z > 0.5 ? -n * f / (n + d * (f - n)) : -n * f / (f - d * (f - n));
}
bool depthIsSky(float d){ return uDepthParams.z > 0.5 ? d <= 0.0 : d >= 1.0; }
#endif
`;

const HEAD = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
`;

/** Réduction 13 prises ; la 1re étape pondère par la luminance (anti-scintillement) et borne les pics. */
export const BLOOM_DOWN = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel, uUv; uniform float uFirst;
vec3 S(vec2 o){
  vec3 c = texture2D(tSrc, min((vUv * uUv) + o * uTexel, uUv - 0.5 * uTexel)).rgb;
  return uFirst > 0.5 ? min(max(c, 0.0), vec3(48.0)) : c;
}
float K(vec3 c){ return uFirst > 0.5 ? 1.0 / (1.0 + max(c.r, max(c.g, c.b))) : 1.0; }
void main(){
  vec3 a = S(vec2(-2,-2)), b = S(vec2(0,-2)), c = S(vec2(2,-2)), d = S(vec2(-2,0)), e = S(vec2(0,0)), f = S(vec2(2,0)),
       g = S(vec2(-2,2)), h = S(vec2(0,2)), i = S(vec2(2,2)), j = S(vec2(-1,-1)), k = S(vec2(1,-1)), l = S(vec2(-1,1)), m = S(vec2(1,1));
  vec3 q0 = (j + k + l + m) * 0.25, q1 = (a + b + d + e) * 0.25, q2 = (b + c + e + f) * 0.25, q3 = (d + e + g + h) * 0.25, q4 = (e + f + h + i) * 0.25;
  float w0 = 0.5 * K(q0), w1 = 0.125 * K(q1), w2 = 0.125 * K(q2), w3 = 0.125 * K(q3), w4 = 0.125 * K(q4);
  gl_FragColor = vec4((q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4) / (w0 + w1 + w2 + w3 + w4), 1.0);
}`;

export const BLOOM_UP = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uGain;
vec3 S(vec2 o){ return texture2D(tSrc, vUv + o * uTexel).rgb; }
void main(){
  vec3 c = S(vec2(0)) * 4.0 + (S(vec2(-1,0)) + S(vec2(1,0)) + S(vec2(0,-1)) + S(vec2(0,1))) * 2.0 + S(vec2(-1,-1)) + S(vec2(1,-1)) + S(vec2(-1,1)) + S(vec2(1,1));
  gl_FragColor = vec4(c * (uGain / 16.0), 1.0);
}`;

/** Ciel dégagé autour du soleil, assombri par les nuages déjà composés. */
export const RAYS_MASK = HEAD + DEPTH_GLSL + /* glsl */`
uniform sampler2D tSrc, tDepth; uniform vec2 uUv; uniform vec3 uSun;
void main(){
  vec2 p = (vUv - uSun.xy) * vec2(uSun.z, 1.0);
  float r = length(p), g = exp(-r * r * 5.0) + 0.15 * exp(-r * 2.0);
  float sky = depthIsSky(texture2D(tDepth, vUv * uUv).r) ? 1.0 : 0.0;
  vec3 c = texture2D(tSrc, vUv * uUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(vec3(sky * g * l / (0.55 + l)), 1.0);
}`;

export const RAYS_BLUR = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform vec3 uSun; uniform float uStep;
void main(){
  vec2 d = (uSun.xy - vUv) * uStep, p = vUv; float s = 0.0, w = 1.0, t = 0.0;
  for (int i = 0; i < 9; i++) { s += texture2D(tSrc, p).r * w; t += w; w *= 0.93; p += d; }
  gl_FragColor = vec4(vec3(s / t), 1.0);
}`;

export const FINAL = HEAD + /* glsl */`
uniform sampler2D tScene, tBloom, tRays;
uniform vec2 uUv, uTexel; uniform float uAspect, uTime, uNight, uExposure, uBloom, uSpeed, uFxaa; uniform vec3 uRays;
uniform vec4 uHeat[4]; uniform int uHeatN;
vec3 P(vec2 uv){ return texture2D(tScene, clamp(uv, 0.5 * uTexel, uUv - 0.5 * uTexel)).rgb; }
float Lm(vec3 c){ float l = dot(c, vec3(0.299, 0.587, 0.114)) * uExposure; return sqrt(l / (0.6 + l)); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1,0), vec2(127.1, 311.7)), dot(i + vec2(0,1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
// FXAA en luminance perceptuelle approchée
vec3 scene(vec2 uv){
  vec3 m = P(uv);
  if (uFxaa < 0.5) return m;
  vec3 nw = P(uv + vec2(-0.5, -0.5) * uTexel), ne = P(uv + vec2(0.5, -0.5) * uTexel), sw = P(uv + vec2(-0.5, 0.5) * uTexel), se = P(uv + vec2(0.5, 0.5) * uTexel);
  float M = Lm(m), a = Lm(nw), b = Lm(ne), c = Lm(sw), d = Lm(se);
  float lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d)));
  if (hi - lo < max(0.018, hi * 0.07)) return m;
  vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
  float red = max((a + b + c + d) * 0.03125, 0.0078125), r = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * r, vec2(-8.0), vec2(8.0)) * uTexel;
  vec3 A = 0.5 * (P(uv + dir * (1.0 / 3.0 - 0.5)) + P(uv + dir * (2.0 / 3.0 - 0.5)));
  vec3 B = A * 0.5 + 0.25 * (P(uv - dir * 0.5) + P(uv + dir * 0.5));
  float l = Lm(B);
  return l < lo || l > hi ? A : B;
}
vec3 aces(vec3 c){
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
}
void main(){
  vec2 uv = vUv, off = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    if (i >= uHeatN) break;
    vec4 h = uHeat[i]; vec2 d = (uv - h.xy) * vec2(uAspect, 1.0); float g = exp(-dot(d, d) / max(h.z * h.z, 1e-6)) * h.w;
    if (g > 0.01) { vec2 q = d / max(h.z, 1e-3) * 3.0; q.y -= uTime * 5.0;
      off += (vec2(n2(q * 1.7), n2(q * 1.7 + 31.0)) + 0.5 * vec2(n2(q * 4.1), n2(q * 4.1 + 11.0)) - 0.75) * g * min(h.z * 0.16, 0.012); }
  }
  uv += off;
  vec2 c = vUv - 0.5; float r2 = dot(c * vec2(uAspect, 1.0) / uAspect, c * vec2(uAspect, 1.0) / uAspect) * 4.0;
  vec3 col = scene(uv * uUv);
  float sp = uSpeed * smoothstep(0.35, 1.25, r2);
  if (sp > 0.01) {
    vec2 s = -c * 0.05 * sp;
    col = (col + P((uv + s * 0.25) * uUv) + P((uv + s * 0.5) * uUv) + P((uv + s * 0.75) * uUv) + P((uv + s) * uUv)) * 0.2;
  }
  if (uBloom > 0.0) col = mix(col, texture2D(tBloom, uv).rgb * 0.28, uBloom);
  col += texture2D(tRays, uv).r * uRays;
  col *= uExposure * (1.0 - 0.24 * smoothstep(0.25, 1.5, r2));
  // étalonnage : ombres légèrement froides, hautes lumières chaudes, saturation retenue
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722)), t = l / (l + 0.35);
  col *= mix(vec3(0.965, 1.0, 1.05), vec3(1.025, 1.0, 0.965), t);
  col = max(mix(vec3(l), col, mix(1.09, 0.78, uNight * (1.0 - t))), 0.0);
  col = aces(col / 0.6);
  col = mix(col * 12.92, 1.055 * pow(max(col, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(col + (n - 0.5) / 255.0, 1.0);
}`;
