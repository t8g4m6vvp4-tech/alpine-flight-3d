import { MAP_SIZE, BASE_TILE, DETAIL_TILE, VOL_RES } from '../CloudField.js';

const f = (x) => x.toFixed(4);

/** Champ de densité GPU : transcription exacte de CloudField.density(). */
export const CLOUD_DENSITY = /* glsl */`
uniform sampler2D uMap;
uniform highp sampler3D uVolume;
uniform vec4 uLayer;      // base, sommet, couverture, 1/douceur
uniform vec4 uShape;      // type, tour, sigma, évolution verticale
uniform vec2 uDrift;

float sat1(float x){ return clamp(x, 0.0, 1.0); }

/** Partie bon marché (carte 2D) : renvoie la couverture verticale k, 0 si le vide est certain. */
float cloudCoverage(vec3 p, out float h){
  h = (p.y - uLayer.x) / (uLayer.y - uLayer.x);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  vec2 m = textureLod(uMap, (p.xz - uDrift) / ${f(MAP_SIZE)}, 0.0).rg;
  float c = sat1((m.r - 1.0 + uLayer.z) * uLayer.w);
  if (c <= 0.0) return 0.0;
  float cu = mix(0.1, 1.0, sqrt(c)) * (0.55 + 0.45 * m.g);
  float st = 0.78 + 0.22 * m.g;
  float cb = 0.3 + 0.7 * smoothstep(0.5, 0.95, m.r) * (0.7 + 0.3 * m.g);
  float ht = mix(mix(cu, st, uShape.x), cb, uShape.y);
  return min(c * 2.4, 1.0) * smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(ht * mix(0.45, 0.72, uShape.x), ht, h)) * 1.16;
}
vec3 cloudSpace(vec3 p){ return vec3(p.x - uDrift.x, p.y + uShape.w, p.z - uDrift.y); }

/** Marge brute : négative ou nulle dans le vide certain. */
float cloudMargin(vec3 p, float k, float lod){ return textureLod(uVolume, cloudSpace(p) / ${f(BASE_TILE)}, lod).r + k - 1.0; }
/** Densité finale : la marge est creusée par le bruit fin avant d'être durcie. */
float cloudErode(vec3 p, float m, float lod){
  return sat1((m - 0.36 * textureLod(uVolume, cloudSpace(p) / ${f(DETAIL_TILE)}, lod).g) / 0.24);
}
const float BASE_TEXEL = ${f(BASE_TILE / VOL_RES)};
const float DETAIL_TEXEL = ${f(DETAIL_TILE / VOL_RES)};
`;
