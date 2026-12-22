import { ATMOS_PARS } from '../../render/atmosphere.js';
import { CLOUD_DENSITY } from './cloudDensity.glsl.js';

export const FULLSCREEN_VERT = /* glsl */`
out vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }
`;

/** Distance le long du rayon (m) lue dans la profondeur de la scène ; le ciel vaut 1e6. */
const DEPTH_PARS = /* glsl */`
uniform vec4 uDepthParams;   // proche, loin, profondeur inversée
uniform vec2 uUvScale;       // fraction utile des cibles (résolution dynamique)
float sceneDistance(sampler2D tex, vec2 uv, float rayLength){
  float d = texture(tex, uv * uUvScale).r, n = uDepthParams.x, f = uDepthParams.y;
  // profondeur inversée : formule directe, « 1 - d » perdrait toute la précision du lointain
  if (uDepthParams.z > 0.5) return d <= 0.0 ? 1e6 : n * f / (n + d * (f - n)) * rayLength;
  return d >= 1.0 ? 1e6 : n * f / (f - (f - n) * d) * rayLength;
}
`;

/** Rayon monde du pixel ; uRay = coins interpolés (z avant normalisé à 1). */
const RAY_PARS = /* glsl */`
uniform vec3 uRayC, uRayX, uRayY;
vec3 pixelRay(vec2 uv){ vec2 n = uv * 2.0 - 1.0; return uRayC + uRayX * n.x + uRayY * n.y; }
`;

/**
 * Lancer de rayons basse résolution.
 * Sortie 0 : radiance prémultipliée, opacité. Sortie 1 : distance moyenne du nuage, distance de la scène (km).
 */
export const MARCH_FRAG = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outMeta;
in vec2 vUv;
${ATMOS_PARS}
${CLOUD_DENSITY}
${DEPTH_PARS}
${RAY_PARS}
uniform sampler2D uDepth, uBlue;
uniform float uFrame, uMaxDist, uPixel, uSteps; // uSteps ≤ STEPS : allégement sans recompiler
uniform vec4 uBolt;        // éclair : position, intensité
uniform vec2 uGain;        // soleil, ambiance

float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); }

/** Épaisseur optique vers le soleil, pas croissants, densité sans détail. */
float sunDepth(vec3 p, float jitter){
  float tau = 0.0, len = 45.0, t = 0.0, h, last = 0.0;
  for (int i = 0; i < LIGHT_STEPS; i++) {
    vec3 q = p + uCloudLightDir * (t + len * (0.15 + 0.7 * jitter));
    float k = cloudCoverage(q, h);
    last = 0.0;
    if (k > 0.0) { float m = cloudMargin(q, k, float(i) * 0.8); last = m <= 0.0 ? 0.0 : i < 2 ? cloudLumps(q, m) : sat1((m - 0.12) / 0.45); }
    tau += last * len;
    t += len; len *= 2.1;
  }
  // Reste de la traversée jusqu'au sommet, estimé : les couches épaisses ont une base sombre.
  float rest = max(uLayer.y - p.y - t * uCloudLightDir.y, 0.0) / max(uCloudLightDir.y, 0.15);
  float mean = mix(tau / t, last, 0.3);
  return (tau + mean * min(rest, 400.0 + 3500.0 * uCloudLightDir.y) * mix(0.1, 0.3, max(uShape.x, uShape.y))) * uShape.z;
}

void main(){
  vec3 ray = pixelRay(vUv);
  float rl = length(ray);
  vec3 rd = ray / rl, ro = cameraPosition;
  float scene = sceneDistance(uDepth, vUv, rl);
  outColor = vec4(0.0);
  outMeta = vec4(min(scene, 60000.0) * 0.001, min(scene, 60000.0) * 0.001, 0.0, 1.0);

  // Intersection avec la couche.
  float iy = abs(rd.y) < 1e-4 ? 1e4 * (rd.y < 0.0 ? -1.0 : 1.0) : 1.0 / rd.y;
  float ta = (uLayer.x - ro.y) * iy, tb = (uLayer.y - ro.y) * iy;
  float t0 = max(min(ta, tb), 0.0), t1 = min(min(max(ta, tb), scene), uMaxDist);
  if (t1 <= t0) return;

  // Pas géométriques : fins près de la caméra, larges au loin.
  const float A = 700.0;
  float growth = log((t1 + A) / (t0 + A)) / (uSteps * 0.8);
  growth = max(growth, 45.0 / (t0 + A));
  vec2 px = gl_FragCoord.xy;
  float jitter = fract(texelFetch(uBlue, ivec2(px) & 63, 0).r + uFrame * 0.61803399);
  float t = t0 + growth * (t0 + A) * jitter;

  float mu = dot(rd, uCloudLightDir);
  // Phase double HG, trois ordres de diffusion approchés (atténuation et anisotropie réduites).
  vec3 ph = vec3(mix(hg(mu, 0.78), hg(mu, -0.22), 0.5), mix(hg(mu, 0.39), hg(mu, -0.11), 0.5), 1.0) * vec3(1.0, 0.62, 0.5);
  ph.x = min(ph.x, 2.6);
  vec3 sun = uCloudLightColor * uGain.x, sky = uAmbSky * uGain.y, gnd = (uAmbGround * 0.8 + uAmbSky * 0.32) * uGain.y;

  // La lumière maintes fois diffusée perd de sa saturation.
  vec3 sunSoft = mix(sun, vec3(dot(sun, vec3(0.3, 0.5, 0.2))), 0.45);

  float T = 1.0, wsum = 0.0, tsum = 0.0, front = t0, last = 0.0, step = 0.0;
  int inside = 0;                               // > 0 : pas fins, un nuage est proche
  bool hit = false;                             // la surface a été trouvée : pas courts, croissants en profondeur
  vec3 L = vec3(0.0);
  int steps = int(uSteps);
  for (int i = 0; i < STEPS; i++) {
    if (i >= steps || t >= t1 || T < 0.012) break;
    float ds = growth * (t + A);
    bool fine = inside > 0 && i < steps * 7 / 8;
    vec3 p = ro + rd * t;
    float h, k = cloudCoverage(p, h), d = 0.0;
    float foot = max(t * uPixel, step * 0.1), l1 = clamp(log2(foot / BASE_TEXEL), 0.0, 3.0), l2 = clamp(log2(foot / DETAIL_TEXEL) - 0.6, 0.0, 5.0);
    if (k > 0.0) d = cloudMargin(p, k, l1);
    if (d <= 0.0) { inside--; hit = false; last = fine ? ds * 0.5 : ds * 1.3; t += last; continue; }
    if (!fine && inside <= 0 && i < steps * 3 / 4) {   // première rencontre : revient en arrière puis affine
      inside = 3; t = max(t - ds * 0.85, front); last = 0.0; continue;
    }
    inside = 3;
    d = cloudErode(p, d, l2);
    if (d <= 0.01) { hit = false; last = fine ? ds * 0.3 : ds; t += last; front = max(front, t - last); continue; }
    if (!hit) {                                 // dichotomie : bourgeons nets malgré des pas longs
      float lo = max(t - last, front), hi = t;
      for (int j = 0; j < 3 && hi - lo > 12.0; j++) {
        float m = 0.5 * (lo + hi), hm; vec3 q = ro + rd * m; float km = cloudCoverage(q, hm), dm = km > 0.0 ? cloudMargin(q, km, l1) : 0.0;
        if (dm > 0.0) dm = cloudErode(q, dm, l2);
        if (dm > 0.01) { hi = m; d = dm; h = hm; } else lo = m;
      }
      t = hi; p = ro + rd * t; hit = true; step = max(22.0, foot);
    }
    ds = step; step = min(step * 1.6, growth * (t + A) * 0.6 + 60.0); last = ds;
    d *= 1.0 - smoothstep(0.72, 1.0, t / uMaxDist);
    front = t + ds * 0.5;
    if (d > 0.002) {
      float ext = d * uShape.z, seg = min(ds, t1 - t);
      float tau = sunDepth(p, fract(jitter * 7.0 + float(i) * 0.382));
      vec3 beer = vec3(exp(-tau), exp(-tau * 0.3), exp(-tau * 0.075));
      float powder = 1.0 - 0.8 * exp(-ext * 220.0 - tau * 2.0) * (0.5 - 0.5 * mu);
      float open = mix(mix(0.72, 0.4, max(uShape.x, uShape.y)), 1.0, smoothstep(0.0, 0.8, h)) * (1.0 - 0.3 * d * (1.0 - h));
      float ts = terrainShadow(p);
      vec3 e = beer * ph * vec3(ts, 0.4 + 0.6 * ts, 0.7 + 0.3 * ts) * powder;
      vec3 S = sun * e.x + mix(sun, sunSoft, 0.5) * e.y + sunSoft * e.z + mix(gnd, sky, smoothstep(0.0, 0.7, h)) * open;
      if (uBolt.w > 0.0) {
        float fd = distance(p, uBolt.xyz);
        S += vec3(0.72, 0.8, 1.0) * uBolt.w * (exp(-fd / 420.0) * 9.0 + exp(-fd / 1700.0) * 1.6);
      }
      float a = 1.0 - exp(-ext * seg);
      L += T * a * S; wsum += T * a; tsum += T * a * t;
      T *= 1.0 - a;
    }
    t += ds;
  }
  if (wsum < 1e-4) return;
  float alpha = T < 0.012 ? 1.0 : 1.0 - T;
  float tc = tsum / wsum;
  vec3 col = applyAtmos(L / wsum, ro + rd * tc) * alpha;
  outColor = vec4(col, alpha);
  outMeta.x = tc * 0.001;
}
`;

/** Accumulation temporelle : reprojection à la distance du nuage, bornage par la variance du voisinage. */
export const TEMPORAL_FRAG = /* glsl */`
precision highp float; precision highp sampler2D;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outMeta;
in vec2 vUv;
uniform sampler2D uCurrent, uMeta, uHistory, uHistoryMeta;
uniform mat4 uPrevViewProj;
uniform float uBlend;
${RAY_PARS}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy), hi = textureSize(uCurrent, 0) - 1;
  vec4 c = texelFetch(uCurrent, ip, 0), meta = texelFetch(uMeta, ip, 0);
  outMeta = meta;
  vec4 m1 = c, m2 = c * c; float n = 1.0, near = c.a > 0.003 ? meta.x : 1e3;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue;
    ivec2 q = clamp(ip + ivec2(x, y), ivec2(0), hi);
    vec4 mq = texelFetch(uMeta, q, 0);
    if (abs(log2((mq.y + 0.01) / (meta.y + 0.01))) > 0.6) continue;   // autre plan de la scène
    vec4 s = texelFetch(uCurrent, q, 0);
    m1 += s; m2 += s * s; n += 1.0;
    if (s.a > 0.003) near = min(near, mq.x);
  }
  m1 /= n; m2 = sqrt(max(m2 / n - m1 * m1, 0.0));
  if (near > 900.0) near = meta.x;
  vec3 wp = cameraPosition + normalize(pixelRay(vUv)) * near * 1000.0;
  vec4 pc = uPrevViewProj * vec4(wp, 1.0);
  vec2 uv = pc.xy / pc.w * 0.5 + 0.5;
  float w = uBlend;
  if (pc.w <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) w = 0.0;
  if (w > 0.0) {
    float hs = texture(uHistoryMeta, uv).y;
    if (abs(log2((hs + 0.01) / (meta.y + 0.01))) > 0.6) w = 0.0;
  }
  // Sans historique valable : moyenne du voisinage, moins bruitée.
  if (w == 0.0) { outColor = mix(c, m1, 0.6); return; }
  vec4 h = clamp(texture(uHistory, uv), m1 - m2 * 1.5 - 0.004, m1 + m2 * 1.5 + 0.004);
  outColor = max(mix(c, h, w), 0.0);
}
`;

/** Agrandissement pleine résolution guidé par la profondeur : pas de halo autour des crêtes et de l'avion. */
export const RESOLVE_FRAG = /* glsl */`
precision highp float; precision highp sampler2D;
layout(location = 0) out vec4 outColor;
in vec2 vUv;
uniform sampler2D uCloud, uMeta, uDepth;
${DEPTH_PARS}
${RAY_PARS}
void main(){
  float scene = min(sceneDistance(uDepth, vUv, length(pixelRay(vUv))) * 0.001, 60.0);
  vec2 size = vec2(textureSize(uCloud, 0));
  vec2 q = vUv * size - 0.5; ivec2 b = ivec2(floor(q)); vec2 f = q - vec2(b);
  ivec2 hi = ivec2(size) - 1;
  float ref = log2(scene + 0.004);
  vec4 sum = vec4(0.0); float ws = 0.0, spread = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1), p = clamp(b + o, ivec2(0), hi);
    float e = abs(log2(texelFetch(uMeta, p, 0).y + 0.004) - ref);
    vec2 bw = mix(1.0 - f, f, vec2(o));
    float w = (bw.x * bw.y + 0.002) / (0.02 + e * e * 4.0);
    sum += texelFetch(uCloud, p, 0) * w; ws += w; spread = max(spread, e);
  }
  outColor = spread < 0.15 ? texture(uCloud, vUv) : sum / ws;
}
`;

export const COMPOSITE_VERT = /* glsl */`
uniform float uEnabled; uniform vec2 uUvScale;
varying vec2 vUv;
void main(){
  vUv = (position.xy * 0.5 + 0.5) * uUvScale;
  gl_Position = uEnabled > 0.5 ? vec4(position.xy, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`;
export const COMPOSITE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uCloud;
varying vec2 vUv;
void main(){
  gl_FragColor = texture2D(uCloud, vUv);
  if (gl_FragColor.a < 0.002) discard;
}
`;
