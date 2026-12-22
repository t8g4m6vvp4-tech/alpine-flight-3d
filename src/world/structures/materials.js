/**
 * Matériaux des structures. (Leurs fragments nomment la position monde vPw : patchMaterial ajoute lui-même la sienne
 * et n'injecte l'atmosphère que si le shader ne la déclare pas déjà.)
 *  bâti   : MeshLambert fusionné, texture en tableau, vitrages réfléchissants, fenêtres éclairées la nuit.
 *  sol    : pistes, voies, rues ; tout le marquage est calculé et filtré analytiquement dans le fragment.
 * Le sol ne scintille pas : pas d'écriture de profondeur (les nappes se recouvrent dans l'ordre d'index) et
 * profondeur avancée vers la caméra d'une fraction croissante de la distance, sans déplacer l'image.
 */
import * as THREE from 'three';
import { atmos } from '../../render/atmosphere.js';
import { L } from './layers.js';

export const PULL_GLSL = /* glsl */`
/** Profondeur d'un point rapproché de la fraction k ; position écran et interpolation inchangées. */
void pullDepth(vec3 mv, float k){ vec4 q = projectionMatrix * vec4(mv * (1.0 - k), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }
`;

export function createBuildMaterial(tex) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff }); m.name = 'structures';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTexArr = { value: tex }; sh.uniforms.uNight = atmos.uNight;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aCol; attribute vec4 aMat; varying vec3 vTint; varying vec2 vTuv; varying vec3 vMat; varying highp vec3 vNw, vPw;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vTint = 2.0 * aCol.rgb * aCol.rgb; vTuv = uv; vMat = aMat.xyz * vec3(1.0, 1.0, 1.0 / 255.0); vNw = normal; vPw = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', /* glsl */`
      precision highp sampler2DArray;
      uniform sampler2DArray uTexArr; varying vec3 vTint; varying vec2 vTuv; varying vec3 vMat; varying highp vec3 vNw, vPw;
      float sHash(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float gGlass;
      void main() {`)
      .replace('#include <map_fragment>', /* glsl */`
      { vec4 t = texture(uTexArr, vec3(vTuv, floor(vMat.x + 0.5))); gGlass = t.a; vec3 a = t.rgb * t.rgb;
        diffuseColor.rgb = mix(a * vTint, a * 0.6, gGlass); diffuseColor.rgb *= 1.0 - 0.22 * uWetness * (1.0 - gGlass); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
      { float on = uNight * uNight; totalEmissiveRadiance += diffuseColor.rgb * vMat.z * on * 1.6;
        if (gGlass > 0.02 && on > 0.01) {
          vec2 q = vTuv * 4.0, fw = fwidth(q); float far = smoothstep(0.35, 1.1, max(fw.x, fw.y)), h = sHash(vec3(floor(q) + 0.5, floor(vMat.y + 0.5))), h2 = fract(h * 57.3), lit = mix(step(h, 0.36), 0.36, far);
          vec3 c = mix(vec3(1.0, 0.52, 0.2), vec3(1.0, 0.8, 0.52), h2); totalEmissiveRadiance += c * gGlass * lit * on * mix(0.5 + 0.7 * h2, 0.5, far); } }`)
      .replace('#include <aomap_fragment>', /* glsl */`
      if (gGlass > 0.02) { vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw), R = reflect(-V, N); float F = 0.08 + 0.75 * pow(1.0 - clamp(abs(dot(V, N)), 0.0, 1.0), 4.0);
        vec3 sky = R.y > 0.0 ? skyColor(R) : mix(skyColor(vec3(R.x, 0.02, R.z)), uAmbGround, 0.8); float sp = pow(max(dot(R, uSunDir), 0.0), 320.0);
        reflectedLight.indirectDiffuse += gGlass * F * (sky + uSunColor * sp * 4.0 * sunVisibility(vPw)); }`);
  };
  m.customProgramCacheKey = () => 'structures'; return m;
}

/** Genres de sol (aK.x). Valeurs constantes par face : arrondies au besoin plutôt que « flat » (WebKit 286297 : perte de contexte avant iOS 18.5). */
export const G = { RUNWAY: 0, GRASS: 1, TAXI: 2, APRON: 3, STREET: 4, STOP: 5, LINE: 6, PAVE: 7 };

const GROUND_FRAGMENT = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uTexArr; varying highp vec4 vG; varying highp vec4 vK; varying highp vec3 vPw;
float gGloss;
float band(float x, float h, float f){ return clamp((min(x + 0.5 * f, h) - max(x - 0.5 * f, -h)) / f, 0.0, 1.0); }          // |x| < h, filtre boîte exact
float edge(float d, float f){ return clamp(0.5 - d / f, 0.0, 1.0); }
float dashI(float x, float P, float D){ return floor(x / P) * D + min(mod(x, P), D); }
float dash(float x, float P, float D, float f){ return clamp((dashI(x + 0.5 * f, P, D) - dashI(x - 0.5 * f, P, D)) / f, 0.0, 1.0); }  // plein sur D, période P
float tex1(vec2 p, vec2 s){ return texture(uTexArr, vec3(p * s, ${L.ASPHALT}.0)).g; }
float glyph(float d, vec2 q, vec2 gx, vec2 gy){ if (abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5) return 0.0; vec2 c = vec2(mod(d, 4.0), 3.0 - floor(d / 4.0)); return textureGrad(uTexArr, vec3((c + q) * 0.25, ${L.DIGITS}.0), gx, gy).g; }
/** Numéro de piste centré : p = (vers la droite, vers l'avant) depuis son pied, hauteur h. */
float number(float n, vec2 p, float h, vec2 fx, vec2 fy){
  float w = h * 0.62; vec2 s = vec2(1.0 / w, 1.0 / h) * 0.25, q = vec2(p.x / w, p.y / h);
  return max(glyph(floor(n / 10.0), q + vec2(1.0, 0.0), fx * s, fy * s), glyph(mod(n, 10.0), q, fx * s, fy * s));
}
vec4 ground(){
  float u = vG.x, v = vG.y, W = vG.z, LL = vG.w, kind = vK.x; vec2 p = vPw.xz; vec2 f = max(vec2(fwidth(u), fwidth(v)), 1e-3); float fp = max(f.x, f.y);
  float fine = tex1(vG.xy, vec2(0.43)), mid = tex1(p, vec2(0.031)), big = tex1(p.yx, vec2(0.0037)); float n = (fine / 0.73 - 1.0) * (1.0 - smoothstep(0.05, 0.4, fp)), k = mid / 0.73;
  float side = edge(abs(v) - W, f.y); gGloss = 1.0; vec3 white = vec3(0.7, 0.7, 0.67) * (0.86 + 0.2 * k + 0.25 * n);
  if (kind < 0.5) { // piste revêtue
    float e = LL * 0.5 - abs(u), sg = u < 0.0 ? 1.0 : -1.0, r = v * sg, av = abs(v), aim = vK.w, rnd = LL > 1500.0 ? 1.0 : 0.0;
    vec3 c = vec3(0.078, 0.079, 0.083) * (0.72 + 0.34 * k + 0.4 * n) * (0.86 + 0.22 * big / 0.73);
    c *= 1.0 - 0.16 * band(mod(v + 3.75, 7.5) - 3.75, 0.05, f.y) - 0.14 * band(mod(u + 30.0, 60.0) - 30.0, 0.06, f.x);           // joints
    float pt = step(0.86, fract(sin(floor(u / 38.0) * 12.99 + floor(v / 7.5) * 78.2) * 43758.5)); c *= 1.0 - 0.13 * pt * (1.0 - smoothstep(1.0, 7.0, fp));
    float st = tex1(vec2(u, v), vec2(0.0031, 0.23)) / 0.73, gm = smoothstep(0.35, 0.95, e / aim) * (1.0 - smoothstep(1.4, 2.9, e / aim)); // gomme
    float tr = exp(-pow((av - W * 0.17) / (W * 0.1), 2.0)); float rub = clamp((st - 0.62) * 1.5, 0.0, 1.0) * tr * gm * 0.85 + 0.25 * tr * gm; float cen = exp(-pow(v / (W * 0.3), 2.0)); c *= 1.0 - 0.1 * cen;
    float m = 0.0, X = W - 1.5;
    m = max(m, band(av - W + 0.75, 0.45, f.y));                                                                                    // bords
    m = max(m, band(e - 0.9, 0.6, f.x) * step(av, W));                                                                                // barre de seuil
    float th = band(e - 21.0, 15.0 * min(1.0, LL / 900.0 + 0.25), f.x);
    if (e < 40.0) m = max(m, th * dash(v + X, 2.0 * X / (floor(X / 1.8) - 0.5), X / (floor(X / 1.8) - 0.5), f.y) * step(av, X) * smoothstep(0.6, 0.9, av)); // touches de piano
    float ny = e - 43.0; if (ny > -3.0 && ny < 17.0) { vec2 gx = vec2(dFdx(v), dFdx(u)) * sg, gy = vec2(dFdy(v), dFdy(u)) * sg; m = max(m, number(floor((u < 0.0 ? vK.y : vK.z) + 0.5), vec2(r, ny), min(14.0, W * 0.85), gx, gy)); }
    m = max(m, band(av, LL > 1500.0 ? 0.45 : 0.25, f.y) * dash(e - 66.0, 50.0, 30.0, f.x) * step(66.0, e));                              // axe
    float aw = min(5.0, W * 0.24); m = max(m, band(e - aim, LL > 1500.0 ? 25.0 : 12.0, f.x) * band(av - W * 0.42, aw * 0.5, f.y));       // plots de visée
    if (rnd > 0.5) for (int i = 1; i <= 5; i++) { float D = float(i) * 150.0; if (abs(D - aim) < 80.0) continue; float nb = i <= 1 ? 3.0 : i <= 3 ? 2.0 : 1.0, q = av - 6.0; m = max(m, band(e - D, 11.25, f.x) * dash(q, 3.0, 1.8, f.y) * step(0.0, q) * step(q, nb * 3.0)); }
    c = mix(c, white, clamp(m, 0.0, 1.0) * (0.95 - 0.25 * smoothstep(0.9, 1.3, k))); c = mix(c, vec3(0.018), rub);
    return vec4(c, side * edge(-e, f.x));
  }
  if (kind < 1.5) { // piste en herbe tondue
    float e = LL * 0.5 - abs(u), av = abs(v), st = dash(v + 40.0, 9.0, 4.5, f.y), wob = (mid / 0.73 - 1.0) * 3.0; gGloss = 0.0;
    vec3 c = mix(vec3(0.112, 0.168, 0.045), vec3(0.165, 0.215, 0.068), st) * (0.7 + 0.35 * k + 0.5 * n);
    float wear = exp(-pow(v / 5.0, 2.0)) * smoothstep(20.0, 60.0, e) * (1.0 - smoothstep(110.0, 260.0, e)); c = mix(c, vec3(0.2, 0.165, 0.09) * (0.7 + 0.4 * k), wear * 0.5 * clamp(k * 1.6 - 0.9, 0.0, 1.0));
    float m = band(e - 4.0, 0.5, f.x) * step(av, W - 3.0) * dash(v + 60.0, 6.0, 4.0, f.y), ny = e - 12.0, sg = u < 0.0 ? 1.0 : -1.0;
    if (ny > -3.0 && ny < 13.0) { vec2 gx = vec2(dFdx(v), dFdx(u)) * sg, gy = vec2(dFdy(v), dFdy(u)) * sg; m = max(m, number(floor((u < 0.0 ? vK.y : vK.z) + 0.5), vec2(v * sg, ny), 10.0, gx, gy)); }
    c = mix(c, white * 0.95, m * 0.85); return vec4(c, clamp(0.5 - (av - W + 0.8 + 0.3 * wob) / max(1.6, f.y), 0.0, 1.0) * clamp(0.5 + (e - 0.8) / max(1.6, f.x), 0.0, 1.0) * 0.92);
  }
  if (kind < 2.5) { // voie de circulation : axe jaune, bords doubles
    vec3 c = vec3(0.088, 0.089, 0.092) * (0.72 + 0.34 * k + 0.4 * n) * (0.86 + 0.2 * big / 0.73); c *= 1.0 - 0.12 * band(mod(u + 15.0, 30.0) - 15.0, 0.06, f.x);
    vec3 y = vec3(0.68, 0.42, 0.035); float m = vK.y > 0.5 ? max(band(v, 0.13, f.y), max(band(abs(v) - W + 0.5, 0.075, f.y), band(abs(v) - W + 0.8, 0.075, f.y))) : 0.0;
    return vec4(mix(c, y, m * 0.9), side);
  }
  if (kind < 3.5) { // aire de trafic : dalles de béton ou enrobé
    vec2 q = vec2(u, v), S = mod(q + 3.75, 7.5) - 3.75; float j = max(band(S.x, 0.05, f.x), band(S.y, 0.05, f.y)), id = fract(sin(dot(floor((q + 3.75) / 7.5), vec2(12.99, 78.2))) * 43758.5);
    vec3 c = mix(vec3(0.098, 0.098, 0.1), vec3(0.2, 0.197, 0.186) * (0.86 + 0.24 * id), vK.y) * (0.74 + 0.32 * k + 0.35 * n); c *= 1.0 - 0.35 * j; c *= 1.0 - 0.3 * smoothstep(0.84, 0.95, mid) * smoothstep(0.7, 0.8, big);
    return vec4(c, side * edge(abs(u) - LL * 0.5, f.x));
  }
  if (kind < 4.5) { // rue de village
    vec3 c = mix(vec3(0.1, 0.099, 0.098), vec3(0.19, 0.175, 0.155), vK.y) * (0.72 + 0.34 * k + 0.4 * n); float kb = band(abs(v) - W + 0.7, 0.7, f.y); c = mix(c, vec3(0.24, 0.23, 0.215) * (0.8 + 0.25 * k), kb * vK.z);
    return vec4(c, clamp(0.5 - (abs(v) - W) / max(0.5, f.y), 0.0, 1.0) * clamp((LL * 0.5 - abs(u)) / 3.0, 0.0, 1.0));
  }
  if (kind < 5.5) { // zone d'arrêt : chevrons jaunes
    vec3 c = vec3(0.07, 0.07, 0.073) * (0.72 + 0.34 * k + 0.4 * n); float q = u * vK.y - abs(v); c = mix(c, vec3(0.6, 0.38, 0.04), dash(q + 300.0, 15.0, 0.9, fp) * step(abs(v), W - 1.5) * 0.85); return vec4(c, side * edge(abs(u) - LL * 0.5, f.x));
  }
  if (kind < 6.5) { gGloss = 0.5; return vec4(vK.yzw * (0.8 + 0.2 * k), side * edge(abs(u) - LL * 0.5, f.x) * 0.92); }
  vec3 c = vec3(0.2, 0.19, 0.175) * (0.7 + 0.4 * k + 0.4 * n); float r = length(vG.xy) - W; // place pavée ronde
  return vec4(c, edge(r, fp));
}
`;

export function createGroundMaterial(tex) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false }); m.name = 'sols';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTexArr = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute highp vec4 aG; attribute highp vec4 aK; varying highp vec4 vG; varying highp vec4 vK; varying highp vec3 vPw; ${PULL_GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vG = aG; vK = aK; vPw = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      .replace('#include <logdepthbuf_vertex>', '{ float d = length(mvPosition.xyz); pullDepth(mvPosition.xyz, 0.0004 + 0.006 * smoothstep(40.0, 2500.0, d) + min(d * 6e-7, 0.012)); }\n#include <logdepthbuf_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${GROUND_FRAGMENT}\nvoid main() {`)
      .replace('#include <map_fragment>', 'diffuseColor = ground(); if (diffuseColor.a < 0.004) discard; diffuseColor.rgb *= 1.0 - 0.38 * uWetness;')
      .replace('#include <aomap_fragment>', /* glsl */`
      { vec3 V = normalize(cameraPosition - vPw), R = reflect(-V, vec3(0.0, 1.0, 0.0)); float nv = clamp(V.y, 0.0, 1.0), F = pow(1.0 - nv, 5.0) * gGloss * (1.0 - smoothstep(4000.0, 8000.0, length(cameraPosition - vPw)));
        reflectedLight.indirectDiffuse += (0.045 * F + uWetness * gGloss * (0.03 + 0.42 * F)) * skyColor(vec3(R.x, abs(R.y) + 0.02, R.z)); }`);
  };
  m.customProgramCacheKey = () => 'sols'; return m;
}
