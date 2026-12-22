/** Textures de détail du sol, peintes par le GPU au chargement dans deux tableaux de textures périodiques. */
import * as THREE from 'three';

export const LAYER = { grass: 0, canopy: 1, rock: 2, scree: 3, snow: 4, dirt: 5, cliff: 6 };
const COUNT = 7;
/** Teintes moyennes (linéaires) : utilisées seules au loin, où les textures sont fondues. */
export const LAYER_MEAN = [[0.105, 0.15, 0.042], [0.026, 0.047, 0.02], [0.235, 0.222, 0.2], [0.27, 0.26, 0.24], [0.82, 0.86, 0.92], [0.17, 0.13, 0.088], [0.23, 0.22, 0.2]];

const NOISE = /* glsl */`
uint hu(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v.x ^ v.z; }
float h1(ivec2 p, int per, int s){ p = ((p % per) + per) % per; return float(hu(uvec3(p, s))) / 4294967295.0; }
vec2 h2(ivec2 p, int per, int s){ return vec2(h1(p, per, s), h1(p, per, s + 57)); }
float vn(vec2 u, int per, int s){ vec2 q = u * float(per); ivec2 i = ivec2(floor(q)); vec2 t = q - floor(q); t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  return mix(mix(h1(i, per, s), h1(i + ivec2(1, 0), per, s), t.x), mix(h1(i + ivec2(0, 1), per, s), h1(i + ivec2(1), per, s), t.x), t.y); }
float fb(vec2 u, int per, int oct, int s){ float a = 0.5, r = 0.0, w = 0.0; for (int i = 0; i < oct; i++) { r += a * vn(u, per, s + i * 13); w += a; a *= 0.55; per *= 2; } return r / w; }
/** x : distance au germe, y : écart au 2e germe, z : identifiant. */
vec3 cells(vec2 u, int per, int s){ vec2 q = u * float(per); ivec2 b = ivec2(floor(q)); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = b + ivec2(x, y); float d = length(vec2(c) + 0.1 + 0.8 * h2(c, per, s) - q); if (d < d1) { d2 = d1; d1 = d; id = h1(c, per, s + 7); } else if (d < d2) d2 = d; }
  return vec3(d1, d2 - d1, id); }
/** Bloc de Voronoï à face inclinée : hauteur, distance au joint, identifiant. */
vec3 facet(vec2 u, int per, int s){ vec2 q = u * float(per); ivec2 b = ivec2(floor(q)); float d1 = 9.0, d2 = 9.0, id = 0.0; vec2 o = vec2(0.0); ivec2 bc = b;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = b + ivec2(x, y); vec2 e = q - (vec2(c) + 0.1 + 0.8 * h2(c, per, s)); float d = length(e * vec2(1.0, 0.8)); if (d < d1) { d2 = d1; d1 = d; o = e; bc = c; } else if (d < d2) d2 = d; }
  id = h1(bc, per, s + 7); vec2 g = h2(bc, per, s + 19) - 0.5; return vec3(clamp(0.5 + dot(g, o) * 1.1 + (id - 0.5) * 0.5, 0.0, 1.0), d2 - d1, id); }
/** Écailles anisotropes (période différente par axe) : hauteur à arêtes vives, distance au joint, identifiant. */
vec3 slab(vec2 u, ivec2 per, int s){ vec2 q = u * vec2(per); ivec2 b = ivec2(floor(q)); float d1 = 9.0, d2 = 9.0; vec2 o = vec2(0.0); ivec2 bc = b;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = b + ivec2(x, y), m = ((c % per) + per) % per; vec2 e = q - (vec2(c) + 0.08 + 0.84 * h2(m, 4096, s)); float d = abs(e.x) + abs(e.y) * 0.9 + 0.35 * length(e); if (d < d1) { d2 = d1; d1 = d; o = e; bc = m; } else if (d < d2) d2 = d; }
  float id = h1(bc, 4096, s + 7); vec2 g = h2(bc, 4096, s + 19) - 0.5; return vec3(clamp(0.5 + g.x * o.x * 1.5 + g.y * o.y * 0.8 + (id - 0.5) * 0.55, 0.0, 1.0), d2 - d1, id); }
`;
const FRAG = /* glsl */`
precision highp float; precision highp int;
varying vec2 vUv; uniform int uLayer; uniform bool uNormalPass; uniform float uTexel;
${NOISE}
vec4 layer(vec2 u){
  float h = 0.5; vec3 c = vec3(0.2);
  if (uLayer == 0) {          // pelouse : touffes, fleurs rares, herbe sèche
    float a = fb(u, 6, 4, 1), b = fb(u + 0.03 * vec2(fb(u, 9, 2, 9), 0.0), 48, 3, 5), g = vn(u * vec2(1.0, 1.0), 190, 3), t = cells(u, 26, 4).x;
    h = 0.35 * b + 0.35 * g + 0.4 * (1.0 - t);
    c = mix(vec3(0.062, 0.105, 0.024), vec3(0.15, 0.2, 0.058), clamp(h * 1.5 - 0.35, 0.0, 1.0)); c = mix(c, vec3(0.2, 0.175, 0.085), 0.55 * smoothstep(0.5, 0.75, a));
    vec3 f = cells(u, 60, 8); if (f.z > 0.985 && f.x < 0.13) c = vec3(0.42, 0.4, 0.2);
  } else if (uLayer == 1) {   // canopée vue du ciel : couronnes serrées
    vec3 k = cells(u, 15, 11), m = cells(u + 0.01, 31, 12); float r = clamp(1.0 - k.x * 1.25, 0.0, 1.0), q = clamp(1.0 - m.x * 1.3, 0.0, 1.0);
    h = max(sqrt(r) * (0.75 + 0.25 * k.z), 0.62 * sqrt(q)) + 0.12 * (vn(u, 150, 13) - 0.5);
    c = mix(vec3(0.008, 0.014, 0.008), mix(vec3(0.02, 0.036, 0.02), vec3(0.05, 0.07, 0.028), k.z * k.z), smoothstep(0.2, 0.95, h));
  } else if (uLayer == 2) {   // roche : blocs facettés, joints fins, lits discrets (v = vertical sur les faces)
    vec2 w = u + 0.05 * vec2(fb(u, 5, 4, 21) - 0.5, fb(u + 0.4, 5, 4, 22) - 0.5); vec3 A = facet(w, 6, 25), B = facet(w + 0.013, 15, 26), C = facet(w, 37, 27);
    float n = fb(w, 12, 5, 28), bed = (vn(vec2(0.13, w.y + 0.05 * A.z), 17, 23) - 0.5) * smoothstep(0.4, 0.65, fb(u, 4, 3, 17));
    float joint = (1.0 - smoothstep(0.0, 0.035, A.y)) * step(0.45, A.z) + 0.5 * (1.0 - smoothstep(0.0, 0.05, B.y)) * step(0.6, B.z);
    h = 0.14 + 0.36 * A.x + 0.2 * B.x + 0.09 * C.x + 0.45 * (n - 0.5) + 0.06 * vn(w, 170, 24) + 0.05 * bed - 0.12 * joint;
    c = mix(vec3(0.115, 0.11, 0.1), vec3(0.335, 0.32, 0.292), clamp(0.5 + 2.4 * (n - 0.5) + 0.8 * (vn(w, 170, 24) - 0.5) + 0.5 * (A.z - 0.5) + 0.35 * (B.z - 0.5) + 0.12 * bed, 0.0, 1.0));
    c = mix(c, vec3(0.25, 0.19, 0.13), 0.35 * smoothstep(0.55, 0.8, fb(u, 5, 4, 29))); c *= 1.0 - 0.3 * joint;
  } else if (uLayer == 3) {   // éboulis : blocs de toutes tailles
    vec3 a = cells(u, 11, 31), b = cells(u, 27, 32), d = cells(u, 62, 33); float A = step(0.45, a.z) * (1.0 - smoothstep(0.28, 0.42, a.x)), B = 1.0 - smoothstep(0.25, 0.5, b.x), D = 1.0 - smoothstep(0.2, 0.5, d.x);
    h = max(max(A * (0.7 + 0.3 * a.z), 0.66 * B * (0.6 + 0.4 * b.z)), 0.42 * D) + 0.08 * vn(u, 200, 34); float t = A > 0.3 ? a.z : B > 0.3 ? b.z : d.z;
    c = mix(vec3(0.085, 0.078, 0.068), mix(vec3(0.22, 0.21, 0.195), vec3(0.4, 0.385, 0.355), t), smoothstep(0.08, 0.5, h));
  } else if (uLayer == 4) {   // neige : vaguelettes de vent
    float s = fb(u + vec2(0.05 * fb(u, 5, 3, 41), 0.0), 5, 4, 42), r = vn(u * vec2(1.0) + 0.02 * vec2(fb(u, 7, 2, 44)), 34, 43); h = 0.6 * s + 0.25 * r + 0.15 * vn(u, 180, 45);
    c = mix(vec3(0.74, 0.8, 0.89), vec3(0.87, 0.895, 0.93), h);
  } else if (uLayer == 6) {   // paroi : piliers et dalles à arêtes vives, vires, fissures verticales (v = vertical)
    vec2 w = u + vec2(0.035, 0.02) * vec2(fb(u, 4, 4, 61) - 0.5, fb(u + 0.4, 4, 4, 62) - 0.5) * 2.0;
    vec3 A = slab(w, ivec2(5, 3), 63), B = slab(w + 0.31, ivec2(11, 8), 64), C = slab(w + 0.17, ivec2(26, 21), 65); float n = fb(w, 9, 5, 66);
    float g = fb(vec2(w.x, w.y * 0.25 + 0.1 * n), 8, 4, 67), rid = 1.0 - abs(g * 2.0 - 1.0), crack = smoothstep(0.93, 0.99, rid) * smoothstep(0.45, 0.6, fb(u, 5, 3, 68));
    float led = fract(w.y * 9.0 + 0.6 * A.z + 0.25 * n), ledge = smoothstep(0.0, 0.85, led) * (1.0 - smoothstep(0.85, 1.0, led));
    float joint = (1.0 - smoothstep(0.0, 0.07, A.y)) * step(0.35, A.z) + 0.6 * (1.0 - smoothstep(0.0, 0.08, B.y)) * step(0.5, B.z);
    h = 0.0 + 0.44 * A.x + 0.28 * B.x + 0.13 * C.x + 0.13 * ledge + 0.3 * (n - 0.5) + 0.1 * (rid - 0.5) - 0.08 * crack - 0.03 * joint;
    c = vec3(0.23, 0.22, 0.2) * (0.6 + 0.8 * clamp(h, 0.0, 1.0));
  } else {                    // terre et graviers
    float n = fb(u, 8, 5, 51); vec3 a = cells(u, 40, 52), b = cells(u, 90, 53); float A = step(0.55, a.z) * (1.0 - smoothstep(0.2, 0.4, a.x)), B = 1.0 - smoothstep(0.15, 0.45, b.x);
    h = 0.45 * n + 0.45 * max(A, 0.5 * B); c = mix(vec3(0.1, 0.073, 0.047), vec3(0.22, 0.175, 0.125), n); c = mix(c, vec3(0.3, 0.28, 0.25) * (0.6 + 0.6 * a.z), 0.8 * A + 0.25 * B);
  }
  return vec4(c, clamp(h, 0.0, 1.0));
}
void main(){
  if (!uNormalPass) { vec4 l = layer(vUv); gl_FragColor = vec4(sqrt(l.rgb), l.a); return; }
  float e = uTexel, x = layer(fract(vUv - vec2(e, 0.0))).a - layer(fract(vUv + vec2(e, 0.0))).a, y = layer(fract(vUv - vec2(0.0, e))).a - layer(fract(vUv + vec2(0.0, e))).a, h = layer(vUv).a;
  float k = uLayer == 4 ? 14.0 : uLayer == 0 ? 7.0 : uLayer == 2 ? 15.0 : uLayer == 6 ? 11.0 : 9.0; vec3 n = normalize(vec3(x * k, y * k, 1.0));
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, h, uLayer == 6 ? mix(0.4, 1.0, smoothstep(0.12, 0.5, h)) : mix(0.55, 1.0, smoothstep(0.1, 0.6, h)));
}`;

export class GroundLayers {
  constructor(renderer, size, aniso) {
    this.renderer = renderer;
    const make = () => {
      const rt = new THREE.WebGLArrayRenderTarget(size, size, COUNT, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso });
      return rt;
    };
    this.size = size; this.color = make(); this.normal = make();
    this.mat = new THREE.ShaderMaterial({ uniforms: { uLayer: { value: 0 }, uNormalPass: { value: false }, uTexel: { value: 1 / size } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG });
    this.scene = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.scene.add(m); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); // profondeur inversée : une Camera nue ne sait pas se reprojeter
  }
  async paint(onProgress = () => {}) {
    const r = this.renderer, run = this.run = (this.run || 0) + 1;
    for (let i = 0; i < COUNT * 2; i++) {
      const n = i >= COUNT; this.mat.uniforms.uLayer.value = i % COUNT; this.mat.uniforms.uNormalPass.value = n;
      const rt = n ? this.normal : this.color; rt.texture.generateMipmaps = i % COUNT === COUNT - 1; // une seule réduction par tableau
      // état du moteur rendu à chaque étape : des images peuvent être dessinées entre deux (contexte restauré)
      const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false;
      r.setRenderTarget(rt, i % COUNT); r.render(this.scene, this.cam); r.setRenderTarget(old); r.autoClear = auto;
      onProgress((i + 1) / (COUNT * 2)); await new Promise((q) => setTimeout(q, 0));
      if (run !== this.run) return; // une reprise plus récente a pris le relais
    }
  }
  dispose() { this.color.dispose(); this.normal.dispose(); this.mat.dispose(); }
}
