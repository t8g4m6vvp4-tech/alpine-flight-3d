/** Matériaux de la végétation : Lambert de three (lumières, ombres, atmosphère partagées), sommets lus en texture. */
import * as THREE from 'three';
import { H_UNIT } from './Placement.js';
import { TEX_W, THIN } from './Forest.js';
import { MODEL_W, N_SPECIES, QUADS } from './models.js';

export const ELEVATIONS = [0, 20, 42, 64, 86]; // degrés, colonnes de l'atlas d'imposteurs
export const AZIMUTHS = 3;
export const COLS = 16;

const f = (v) => (Number.isInteger(v) ? v + '.0' : String(v));
/** Lecture d'un sujet et de sa taille apparente. */
const TREE = /* glsl */`
precision highp float; precision highp int; precision highp usampler2D;
uniform highp usampler2D uTrees;
uniform highp vec4 uRange;      // début d'éclaircie, portée, fin du maillage détaillé, fin du simplifié
uniform highp vec4 uVegWind;    // direction xz, temps, force
uniform highp float uVegTime, uGold;
vec3 tPos; float tH, tW, tTint, tYaw, tRank, tDist, tLod; int tSp;
bool loadTree(int i, float birth, vec3 eye){
  uvec4 t = texelFetch(uTrees, ivec2(i % ${TEX_W}, i / ${TEX_W}), 0); if (t.w == 0xffffffffu) return false;
  tPos = uintBitsToFloat(t.xyz); tSp = int(t.w & 7u); tH = float((t.w >> 3) & 255u) * ${H_UNIT}; tTint = float((t.w >> 11) & 127u) / 127.0;
  float y = float((t.w >> 18) & 63u); tYaw = y * 0.0981748; tRank = float(t.w >> 24) / 256.0; tW = 0.86 + 0.3 * fract(y * 0.618);
  tDist = distance(tPos + vec3(0.0, tH * 0.5, 0.0), eye);
  tLod = tDist * (0.965 + 0.07 * fract(tRank * 61.0));                                 // relais d'un sujet à la fois : pas d'anneau visible
  float k = min(1.0, uRange.x / tDist); k = max(k * k, 0.0625); float s = clamp((k * ${f(THIN)} - tRank) / (0.15 * k), 0.0, 1.0), far = uRange.y * (0.8 + 0.2 * fract(tRank * 97.0));
  s *= clamp((uVegTime - birth) * 1.6, 0.0, 1.0) * (1.0 - smoothstep(far * 0.8, far, tDist)); if (tSp >= 5) s *= 1.0 - smoothstep(380.0, 700.0, tDist);
  if (s <= 0.0) return false;
  float g = 1.0 - sqrt(sqrt(k)); tW *= 1.0 + 1.5 * g; tH *= s * (1.0 + 0.45 * g); return true; // les survivants s'étoffent
}
vec3 tintOf(){
  vec3 c = mix(vec3(0.76, 0.87, 0.92), vec3(1.27, 1.14, 0.9), tTint); if (tSp == 6) c = vec3(0.75 + 0.5 * tTint);
  float gold = uGold * (tSp == 2 ? 1.0 : tSp == 3 ? 0.75 : tSp == 5 ? 0.5 : 0.0); return mix(c, c * vec3(1.9, 1.1, 0.5), gold);
}
`;
const FADE = /* glsl */`
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
const MODEL = /* glsl */`
uniform highp sampler2D uModel;
void loadVertex(int v, int base, int quads, int sp, out vec3 p, out vec3 n, out vec2 uv, out float ao, out float flex){
  int i = (base + sp * quads * 4 + v) * 2; vec4 a = texelFetch(uModel, ivec2(i % ${MODEL_W}, i / ${MODEL_W}), 0), b = texelFetch(uModel, ivec2((i + 1) % ${MODEL_W}, i / ${MODEL_W}), 0);
  p = a.xyz; flex = floor(a.w / 256.0); ao = (a.w - flex * 256.0) / 255.0; flex /= 255.0; uv = b.zw;
  n = vec3(b.x, 1.0 - abs(b.x) - abs(b.y), b.y); if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0); n = normalize(n);
}
`;
/** Quad face à la vue et image d'atlas. toCam : direction vers l'œil (ou le soleil). */
const BILLBOARD = /* glsl */`
uniform highp vec3 uBox[${N_SPECIES}];  // rayon, bas, haut (hauteur 1)
const float ELEV[5] = float[5](${ELEVATIONS.map((e) => ((e * Math.PI) / 180).toFixed(4)).join(',')});
vec3 bRight, bBack; vec2 bUV;
vec3 billboard(vec2 c, vec3 toCam, vec3 up, vec3 right){
  float h = length(toCam.xz), el = atan(toCam.y, max(h, 1e-4)) + (fract(tYaw * 3.7) - 0.5) * 0.3; int e = 0; float best = 9.0;
  for (int i = 0; i < 5; i++) { float d = abs(ELEV[i] - el); if (d < best) { best = d; e = i; } }
  vec3 B = uBox[tSp]; float ce = cos(ELEV[e]), se = sin(ELEV[e]), hh = 0.5 * (B.z - B.y) * ce + B.x * se * tW; bRight = right; bBack = vec3(right.z, 0.0, -right.x); if (dot(bBack, toCam) < 0.0) bBack = -bBack;
  int col = e * ${AZIMUTHS} + int(tYaw * 5.0) % ${AZIMUTHS}; bUV = (vec2(float(col), float(tSp)) + vec2(c.x * 0.485 + 0.5, c.y * 0.4925 + 0.5)) / vec2(${COLS}.0, ${N_SPECIES}.0);
  return tPos + vec3(0.0, 0.5 * (B.y + B.z) * tH, 0.0) + right * (c.x * B.x * tH * tW) + up * (c.y * hh * tH);
}
`;
const ATLAS_FRAG = /* glsl */`
uniform sampler2D uAtlas, uAtlasN;
`;

const VERT_COMMON = (body) => (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('void main() {', body.pars + '\nvoid main() {\n' + body.main)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vNor;')
    .replace('#include <begin_vertex>', 'vec3 transformed = vWorld;')
    .replace('#include <project_vertex>', `vec4 mvPosition = vec4(mat3(viewMatrix) * (transformed - cameraPosition), 1.0); gl_Position = projectionMatrix * mvPosition; vAtmosPos = vWPos = transformed; if (gone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
};
/** Lumière transmise par les aiguilles et feuilles, à contre-jour ; occlusion du houppier. */
const LEAF_LIGHT = /* glsl */`
{ vec3 V = normalize(cameraPosition - vWPos); float back = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 4.0), wrap = clamp(0.35 - 0.65 * dot(wNor, uSunDir), 0.0, 1.0);
  reflectedLight.directDiffuse *= mix(0.55, 1.0, leafAO);
  reflectedLight.directDiffuse += leafy * diffuseColor.rgb * vec3(1.15, 1.1, 0.65) * uSunColor * sunVisibility(vWPos) * (0.035 + 0.3 * back) * wrap * leafAO;
  reflectedLight.indirectDiffuse *= mix(0.42, 1.0, leafAO); }
`;

function lambert(name, uniforms, vertex, map, normal) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.name = name;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms); vertex(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `varying highp vec3 vTint, vWPos; varying highp vec4 vLeaf; varying highp vec3 vNor;\n${FADE}${ATLAS_FRAG}uniform sampler2D uLeaf;\nvoid main() {\nvec3 wNor; float leafAO, leafy = 1.0;`)
      .replace('#include <map_fragment>', map).replace('#include <normal_fragment_begin>', `${normal}\nvec3 normal = normalize(mat3(viewMatrix) * wNor); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <aomap_fragment>', LEAF_LIGHT);
  };
  m.customProgramCacheKey = () => 'veg-' + name;
  return m;
}

/** Maillages en cartes : level 0 détaillé, 1 simplifié. */
export function meshMaterial(level, uniforms) {
  const base = level ? N_SPECIES * QUADS[0] * 4 : 0, q = QUADS[level];
  const vertex = VERT_COMMON({ pars: `attribute float aTree; varying highp vec3 vAtmosPos, vWPos, vTint, vNor; varying highp vec4 vLeaf;\n${TREE}${MODEL}`, main: /* glsl */`
    bool gone = !loadTree(int(aTree), -10.0, cameraPosition); vec3 vWorld = vec3(0.0); vNor = vec3(0.0, 1.0, 0.0);
    if (!gone) {
      vec3 p, n; vec2 uv; float ao, flex; loadVertex(int(position.x), ${base}, ${q}, tSp, p, n, uv, ao, flex);
      float c = cos(tYaw), s = sin(tYaw); mat2 R = mat2(c, s, -s, c); p.xz = R * p.xz * tW; n.xz = R * n.xz; p *= tH;
      // vent : balancement du tronc, frémissement des branches
      float ph = tPos.x * 0.05 + tPos.z * 0.043, sway = sin(uVegWind.z * 1.3 + ph) * 0.6 + sin(uVegWind.z * 2.9 + ph * 2.3) * 0.25 + 0.5; p.xz += uVegWind.xy * sway * flex * flex * tH * 0.011;
      p.y += sin(uVegWind.z * 4.7 + ph * 7.0 + p.x * 1.7 + p.z * 1.3) * flex * uVegWind.w * 0.02;
      vWorld = tPos + p; vNor = n; vTint = tintOf();
      vec2 b = vec2(uRange.z, uRange.w); float a0 = smoothstep(b.x * 0.94, b.x * 1.05, tLod), a1 = smoothstep(b.y * 0.94, b.y * 1.05, tLod);
      if (tSp >= 5) a0 = 1.0;
      vLeaf = vec4(uv, ao, ${level ? '(a1 > 0.0 ? 2.0 + a1 : a0)' : 'a0'}); ${level ? 'if (a0 <= 0.0 || a1 >= 1.0) gone = true;' : 'if (a0 >= 1.0) gone = true;'}
    }` });
  return lambert('arbre' + level, uniforms, vertex, /* glsl */`
    { float n = ign(gl_FragCoord.xy); ${level ? 'if (vLeaf.w > 1.5 ? n < vLeaf.w - 2.0 : n >= vLeaf.w) discard;' : 'if (n < vLeaf.w || n > smoothstep(1.5, 5.0, length(vViewPosition))) discard; // feuillage collé à l’objectif'}
     
      vec4 t = texture2D(uLeaf, vLeaf.xy); if (t.a < 0.42) discard; bool wood = vLeaf.y > 0.5 && vLeaf.x > 0.5; leafy = wood ? 0.0 : 1.0; diffuseColor.rgb = t.rgb * (wood && vLeaf.x < 0.75 ? vec3(1.0) : vTint); leafAO = vLeaf.z; }`, 'wNor = normalize(vNor);');
}
/** Imposteurs : un paquet de sujets par instance. */
export function impostorMaterial(uniforms) {
  const vertex = VERT_COMMON({ pars: `attribute vec2 aChunk; varying highp vec3 vAtmosPos, vWPos, vTint, vNor; varying highp vec4 vLeaf;\n${TREE}${BILLBOARD}`, main: /* glsl */`
    int id = int(position.x); bool gone = !loadTree(int(aChunk.x) + id / 4, aChunk.y, cameraPosition); vec3 vWorld = vec3(0.0); vNor = vec3(0.0, 1.0, 0.0);
    if (!gone) {
      float a1 = smoothstep(uRange.w * 0.94, uRange.w * 1.05, tLod); if (a1 <= 0.0) gone = true;
      vec3 T = cameraPosition - (tPos + vec3(0.0, 0.5 * tH, 0.0)); vec3 right = normalize(vec3(T.z, 0.0, -T.x) + vec3(1e-4, 0.0, 0.0)), up = normalize(cross(T, right)); if (up.y < 0.0) up = -up;
      if (T.y < 0.0) up = vec3(0.0, 1.0, 0.0);
      vec2 c = vec2(float(id & 1), float((id >> 1) & 1)) * 2.0 - 1.0; vWorld = billboard(c, T, up, right); vNor = bRight; vTint = tintOf(); vLeaf = vec4(bUV, tSp == 6 ? 0.0 : 1.0, a1);
    }` });
  return lambert('imposteur', uniforms, (sh) => { vertex(sh); }, /* glsl */`
    if (ign(gl_FragCoord.xy) >= vLeaf.w) discard; vec4 t = texture2D(uAtlas, vLeaf.xy); if (t.a < 0.36) discard; vec4 u = texture2D(uAtlasN, vLeaf.xy);
    diffuseColor.rgb = t.rgb / t.a; diffuseColor.rgb *= diffuseColor.rgb * vTint; leafAO = u.a / t.a; leafy = vLeaf.z;`, /* glsl */`
    { vec3 n = u_n; vec3 r = normalize(vNor), b = vec3(-r.z, 0.0, r.x); wNor = normalize(r * n.x + vec3(0.0, n.y, 0.0) + b * n.z); }`.replace('u_n', '(texture2D(uAtlasN, vLeaf.xy).rgb / max(texture2D(uAtlas, vLeaf.xy).a, 0.05)) * 2.0 - 1.0'));
}
/** Ombres portées : silhouette de l'atlas face au soleil, un quad par arbre. */
export function shadowMaterial(uniforms) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uniforms }, vertexShader: /* glsl */`
    attribute float aTree; varying vec2 vUv; uniform vec3 uEye, uSunDir; uniform float uCast;\n${TREE}${BILLBOARD}
    void main(){
      if (!loadTree(int(aTree), -10.0, uEye)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } tH *= 1.0 - smoothstep(uCast * 0.8, uCast, tDist);
      vec3 T = uSunDir, right = normalize(vec3(T.z, 0.0, -T.x) + vec3(1e-4, 0.0, 0.0)), up = normalize(cross(T, right)); if (up.y < 0.0) up = -up;
      int id = int(position.x); vec2 c = vec2(float(id & 1), float(id >> 1)) * 2.0 - 1.0; vec3 w = billboard(c, T, up, right) - T * uBox[tSp].x * tH * tW * 0.6; vUv = bUV; // derrière le houppier : seul le revers s’ombre
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`, fragmentShader: 'uniform sampler2D uAtlas; varying vec2 vUv; void main(){ if (texture2D(uAtlas, vUv).a < 0.4) discard; gl_FragColor = vec4(1.0); }' });
}
/** Peinture de l'atlas : couleur (racine) ou normale + occlusion, prémultipliées par la couverture. */
export function bakeMaterial(uniforms) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uModel: uniforms.uModel, uLeaf: uniforms.uLeaf, uSp: { value: 0 }, uAz: { value: 0 }, uEl: { value: 0 }, uB: { value: new THREE.Vector3() }, uNormalPass: { value: false }, uReversed: { value: false } }, vertexShader: /* glsl */`
    precision highp float; precision highp int; uniform int uSp; uniform float uAz, uEl; uniform vec3 uB; uniform bool uReversed; varying vec2 vUv; varying vec3 vN; varying float vAO;\n${MODEL}
    void main(){
      vec3 p, n; float fl; loadVertex(int(position.x), uSp >= 5 ? ${N_SPECIES * QUADS[0] * 4} : 0, uSp >= 5 ? ${QUADS[1]} : ${QUADS[0]}, uSp, p, n, vUv, vAO, fl);
      if (uSp >= 5 && int(position.x) >= ${QUADS[1] * 4}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float c = cos(uAz), s = sin(uAz), ce = cos(uEl), se = sin(uEl); mat2 R = mat2(c, s, -s, c); p.xz = R * p.xz; n.xz = R * n.xz; vN = n; p.y -= 0.5 * (uB.y + uB.z);
      float hh = 0.5 * (uB.z - uB.y) * ce + uB.x * se; gl_Position = vec4(p.x / uB.x * 0.97, (p.y * ce - p.z * se) / hh * 0.985, uReversed ? 0.5 + (p.y * se + p.z * ce) * 0.3 : -(p.y * se + p.z * ce) * 0.6, 1.0);
    }`, fragmentShader: /* glsl */`
    uniform sampler2D uLeaf; uniform bool uNormalPass; varying vec2 vUv; varying vec3 vN; varying float vAO;
    void main(){ vec4 t = texture2D(uLeaf, vUv, -0.5); if (t.a < 0.42) discard; gl_FragColor = uNormalPass ? vec4(normalize(vN) * 0.5 + 0.5, vAO) : vec4(sqrt(t.rgb), 1.0); }` });
}
