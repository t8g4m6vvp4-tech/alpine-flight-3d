/**
 * Matériau du sol : MeshLambertMaterial (lumières, ombres et atmosphère partagées) dont la géométrie vient
 * des textures de hauteur et la couleur d'un mélange de couches par masques, pente, altitude et distance.
 */
import * as THREE from 'three';
import { HEIGHT_GLSL } from './heightGlsl.js';
import { DETAIL_AMP1, DETAIL_AMP2, DETAIL_CELL } from './detail.js';
import { LAYER, LAYER_MEAN } from './layers.js';
import { LEVELS } from './Quadtree.js';

const v3 = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(',')})`;

const VERTEX_PARS = /* glsl */`
attribute highp vec4 aNode;                   // origine xz, pas de grille, niveau
uniform highp float uRanges[${LEVELS}];
varying highp vec3 vAtmosPos;
varying highp vec3 vTerrainPos;
${HEIGHT_GLSL}
float morphAt(vec2 p, float range){ return clamp((distance(vec3(p.x, terrainHeightFast(p), p.y), cameraPosition) / range - 0.7) / 0.27, 0.0, 1.0); }
vec3 terrainVertex(){
  vec2 g = position.xz, p = aNode.xy + g * aNode.z; float r = uRanges[int(aNode.w + 0.5)];
  float t = morphAt(p, r); g -= fract(g * 0.5) * 2.0 * t;
  // un sommet entièrement replié suit aussi la transition du niveau supérieur : raccords étanches
  if (t >= 1.0) { p = aNode.xy + g * aNode.z; g -= fract(g * 0.25) * 4.0 * morphAt(p, r * 2.0); }
  p = aNode.xy + g * aNode.z;
  float d = distance(p, cameraPosition.xz), y = terrainHeightLod(p, d);
  return vec3(p.x, y, p.y);
}
`;

const FRAGMENT_PARS = /* glsl */`
precision highp sampler2DArray; precision highp usampler2D;
varying highp vec3 vTerrainPos;
uniform highp sampler2D uNormalTex, uOuterNormal, uSplat, uSplat2, uDetailNormal, uRoadSegs;
uniform highp usampler2D uRoadCells;
uniform highp sampler2DArray uLayerColor, uLayerNormal;
uniform highp vec4 uMapInfo, uOuterInfo;
uniform highp float uSnowLine, uTreeLine, uNearDist;
vec3 gN; float gFace, gAO, gWetK, gSnow, gDist; vec2 gDx, gDy, gDyV;   // résultats et contexte du fragment
float sat(float v){ return clamp(v, 0.0, 1.0); }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 layerCol(int l, vec2 uv, vec2 dx, vec2 dy){ vec3 c = textureGrad(uLayerColor, vec3(uv, float(l)), dx, dy).rgb; return c * c; }
/** Couleur d'une couche projetée d'en haut ; n reçoit la pente ajoutée. Distances croissantes : moins de lectures. */
vec3 layerTop(int l, vec3 mean, float s1, float s2, float bump, inout vec2 n, inout float ao){
  vec2 p = vTerrainPos.xz; vec3 c = mean; float a = 1.0 - smoothstep(0.55, 1.0, gDist / uNearDist), b = 1.0 - smoothstep(0.5, 1.0, gDist / (uNearDist * 9.0));
  if (b > 0.0) { vec2 q = vec2(p.x * 0.86 - p.y * 0.51, p.x * 0.51 + p.y * 0.86) * s2; mat2 R = mat2(0.86, 0.51, -0.51, 0.86); c = mix(c, layerCol(l, q, R * gDx * s2, R * gDy * s2), b * 0.75); }
  if (a > 0.0) {
    c = mix(c, layerCol(l, p * s1, gDx * s1, gDy * s1) * mix(vec3(1.0), c / mean, 0.6), a);
    vec4 t = textureGrad(uLayerNormal, vec3(p * s1, float(l)), gDx * s1, gDy * s1); n += (t.xy * 2.0 - 1.0) * bump * a; ao *= mix(1.0, t.a, a);
  }
  return c;
}
/** Bruit de valeur 1D (x) et sa dérivée (y) : lits rocheux selon l'altitude, sans texture. */
float hash11(float n){ n = fract(n * 0.1031); n *= n + 33.33; return fract(n * (n + n)); }
vec2 bed(float x){ float i = floor(x), t = x - i, a = hash11(i), b = hash11(i + 1.0), k = 0.18, u = clamp((t - 0.5) / (2.0 * k) + 0.5, 0.0, 1.0); return vec2(mix(a, b, u * u * (3.0 - 2.0 * u)), (b - a) * 6.0 * u * (1.0 - u) / (2.0 * k)); }
/** Strates : x = dureté du lit (-0,5..0,5), y = vire (+) ou surplomb (-). Chaque épaisseur s'efface sous le pixel. */
vec2 strata(float warp, float dip){
  float y = vTerrainPos.y + warp + dot(vTerrainPos.xz, vec2(0.11, -0.07)) * dip, f = max(abs(gDyV.x), abs(gDyV.y)) * 1.4;
  vec3 k = 1.0 - smoothstep(vec3(0.3), vec3(0.8), f / vec3(148.0, 37.0, 7.3)); vec2 a = bed(y / 148.0), b = vec2(0.5, 0.0), c = b;
  if (k.y > 0.0) b = bed(y / 37.0 + 7.0); if (k.z > 0.0) c = bed(y / 7.3 + 3.0);
  k *= vec3(1.0 - 0.6 * smoothstep(1500.0, 7000.0, gDist), 1.0 - 0.85 * smoothstep(700.0, 4000.0, gDist), 1.0); // au loin, des lits réguliers feraient des rayures
  return vec2((a.x - 0.5) * 0.45 * k.x + (b.x - 0.5) * 0.28 * k.y + (c.x - 0.5) * 0.3 * k.z, -(a.y * 0.3 * k.x + b.y * 0.22 * k.y + c.y * 0.28 * k.z));
}
void rockGrain(vec2 uv, vec2 dx, vec2 dy, float s, float w, inout vec2 n, inout vec3 c, inout float ao){
  vec3 q = vec3(uv * s + 0.37, ${LAYER.rock}.0); c *= mix(vec3(1.0), layerCol(${LAYER.rock}, q.xy, dx * s, dy * s) / ${v3(LAYER_MEAN[LAYER.rock])}, w * 0.7);
  vec4 t = textureGrad(uLayerNormal, q, dx * s, dy * s); vec2 m = t.xy * 2.0 - 1.0; n += (s < 0.05 ? m.yx : m) * w; ao *= mix(1.0, t.a, w);
}
/** Une projection : paroi (grande échelle, 1 lecture), dalles (moyenne, 1), grain (près, 2). h : relief de la texture. */
void rockSide(vec2 uv, vec2 dx, vec2 dy, float a, float b, out vec2 n, out float h, inout vec3 c, inout float ao){
  const float s0 = ${(1 / 610).toFixed(7)}, s1 = ${(1 / 118).toFixed(7)}, s2 = ${(1 / 13).toFixed(6)}, s3 = ${(1 / 47).toFixed(6)}; const mat2 R = mat2(0.974, 0.225, -0.225, 0.974);
  vec4 t = textureGrad(uLayerNormal, vec3(uv * s0 + 0.13, ${LAYER.cliff}.0), dx * s0, dy * s0); n = (t.xy * 2.0 - 1.0) * 1.9; h = t.z; ao *= mix(0.55, 1.0, t.a);
  if (b > 0.0) { t = textureGrad(uLayerNormal, vec3(R * uv * s1, ${LAYER.cliff}.0), R * dx * s1, R * dy * s1); n += (t.xy * 2.0 - 1.0) * 1.15 * b; h = mix(h, h * 0.45 + t.z * 0.55, b); ao *= mix(1.0, t.a, b * 0.8); }
  // grain : maille de 13 m au contact, de 47 m au-delà (fondu court) : la répétition reste sous le seuil visible
  if (a > 0.0) { float z = smoothstep(90.0, 150.0, gDist); c = vec3(1.0); if (z < 1.0) rockGrain(uv, dx, dy, s2, a * (1.0 - z), n, c, ao); if (z > 0.0) rockGrain(uv.yx, dx.yx, dy.yx, s3, a * z, n, c, ao); }
}
/** Roche : calcaire clair et lité ou granite sombre à fissures, coulures, lichen. st = strata(). */
vec3 rockColor(vec3 N, float lith, float vary, float gate, vec2 st, inout vec3 bent, inout float ao){
  vec3 p = vTerrainPos, w = pow(abs(N), vec3(4.0)); w.y *= 0.5; w /= w.x + w.y + w.z; w = max(w - 0.22, 0.0); w /= w.x + w.y + w.z;
  float a = 1.0 - smoothstep(0.55, 1.0, gDist / uNearDist), b = 1.0 - smoothstep(0.45, 1.0, gDist / (uNearDist * 9.0)), h = 0.0, q; vec3 g = vec3(0.0), c; vec2 n;
  if (w.x > 0.0) { c = vec3(1.0); rockSide(p.zy, vec2(gDx.y, gDyV.x), vec2(gDy.y, gDyV.y), a, b, n, q, c, ao); g += w.x * c; h += w.x * q; bent += w.x * vec3(0.0, n.y, n.x); }
  if (w.z > 0.0) { c = vec3(1.0); rockSide(p.xy, vec2(gDx.x, gDyV.x), vec2(gDy.x, gDyV.y), a, b, n, q, c, ao); g += w.z * c; h += w.z * q; bent += w.z * vec3(n.x, n.y, 0.0); }
  if (w.y > 0.0) { c = vec3(1.0); rockSide(p.xz, gDx, gDy, a, b, n, q, c, ao); g += w.y * c; h += w.y * q; bent += w.y * vec3(n.x, 0.0, n.y); }
  float side = 1.0 - w.y, bedK = mix(0.14, 1.0, lith) * side * gate; bent.y += st.y * 0.55 * bedK; ao *= 1.0 - 0.3 * bedK * sat(-st.y);
  float tone = sat(0.52 + 1.2 * (h - 0.42) + 0.95 * st.x * bedK + 0.35 * vary);
  vec3 lime = mix(vec3(0.19, 0.182, 0.17), vec3(0.42, 0.4, 0.365), tone), gran = mix(vec3(0.112, 0.109, 0.107), vec3(0.265, 0.25, 0.235), tone);
  c = mix(gran, lime, lith); c = mix(c, c * vec3(1.25, 0.95, 0.68), 0.55 * smoothstep(0.12, 0.5, vary + 0.6 * st.x)); // oxydes
  c *= 1.0 - 0.32 * side * smoothstep(0.1, 0.42, -vary) * smoothstep(0.55, 0.25, h);                                // coulures noires
  return c * g;
}
/** Parcellaire : bissection irrégulière de blocs, haies, sillons. */
vec3 fieldColor(vec3 grass, inout vec2 n){
  vec2 p = vTerrainPos.xz; p += 26.0 * vec2(sin(p.y * 0.0041 + sin(p.x * 0.0023)), sin(p.x * 0.0037 + 1.3)); p = vec2(p.x * 0.985 + p.y * 0.17, p.y * 0.985 - p.x * 0.17);
  vec2 B = vec2(430.0, 300.0), id = floor(p / B), lo = vec2(0.0), hi = B, q = p - id * B; float s = hash12(id);
  for (int i = 0; i < 4; i++) { float h = hash12(id * 7.13 + s * 91.7 + float(i) * 3.1), c = 0.34 + 0.32 * h; vec2 e = hi - lo; if (e.x > e.y * 0.8) { float m = lo.x + e.x * c; if (q.x < m) { hi.x = m; s = fract(s * 3.7 + 0.13); } else { lo.x = m; s = fract(s * 5.3 + 0.41); } } else { float m = lo.y + e.y * c; if (q.y < m) { hi.y = m; s = fract(s * 4.1 + 0.27); } else { lo.y = m; s = fract(s * 6.7 + 0.59); } } }
  float r = hash12(vec2(s * 517.0, id.x + id.y * 3.0)), e = min(min(q.x - lo.x, hi.x - q.x), min(q.y - lo.y, hi.y - q.y)), fp = max(length(gDx), length(gDy));
  vec3 c = r < 0.3 ? vec3(0.1, 0.145, 0.045) : r < 0.52 ? vec3(0.145, 0.18, 0.06) : r < 0.68 ? vec3(0.24, 0.205, 0.085) : r < 0.8 ? vec3(0.075, 0.11, 0.036) : r < 0.9 ? vec3(0.13, 0.105, 0.07) : vec3(0.18, 0.19, 0.065);
  c *= mix(vec3(1.0), vec3(dot(grass, vec3(0.3, 0.6, 0.1)) / 0.126), 0.75);
  float rows = r > 0.52 && r < 0.9 ? 1.0 : 0.35, k = (hi.x - lo.x > hi.y - lo.y ? q.y : q.x) * (r < 0.7 ? 1.8 : 3.4), fade = 1.0 - smoothstep(0.25, 1.4, fp * 3.0);
  c *= 1.0 + 0.2 * rows * sin(k) * fade; c *= 0.93 + 0.14 * hash12(id + s);
  float hedge = 1.0 - smoothstep(1.3, 2.6 + fp, e); return mix(c, vec3(0.045, 0.07, 0.024), hedge * (r > 0.45 ? 0.75 : 0.3) * sat(3.0 / (fp + 1.0)));
}
/** Routes vectorielles : nettes à toute distance, lissées par couverture. */
void roads(inout vec3 col, inout vec2 n, inout float ao, inout float snow){
  ivec2 c = ivec2(floor((vTerrainPos.xz + uMapInfo.x) * uMapInfo.w * 1024.0)); if (c.x < 0 || c.y < 0 || c.x > 1023 || c.y > 1023) return;
  uvec4 ids = texelFetch(uRoadCells, c, 0); if ((ids.x | ids.y | ids.z | ids.w) == 0u) return;
  float best = 1e6, side = 0.0, along = 0.0, wide = 7.0, kind = 0.0; vec2 p = vTerrainPos.xz;
  for (int i = 0; i < 4; i++) { int k = int(ids[i]); if (k == 0) continue; int j = k * 2; vec4 s = texelFetch(uRoadSegs, ivec2(j & 1023, j >> 10), 0), m = texelFetch(uRoadSegs, ivec2((j + 1) & 1023, j >> 10), 0);
    vec2 e = s.zw - s.xy, q = p - s.xy; float L = length(e), t = clamp(dot(q, e) / (L * L), 0.0, 1.0), d = length(q - e * t), x = d - m.x * 0.5;
    if (x < best) { best = x; side = d * sign(e.x * q.y - e.y * q.x); along = m.z + t * L; wide = m.x; kind = m.y; } }
  float fp = max(0.06, 0.7 * max(length(gDx), length(gDy))), cover = min(1.0, wide / fp);
  float a = sat(0.5 - best / fp) * cover, sh = sat(0.5 - (best - 1.6) / (fp + 0.8)) * cover; if (sh <= 0.0) return;
  col = mix(col, vec3(0.21, 0.185, 0.15), sh * 0.7);
  float grain = hash12(floor(p * 14.0)) * (1.0 - smoothstep(0.02, 0.12, fp)); vec3 asph = (kind < 0.5 ? vec3(0.125, 0.12, 0.115) : vec3(0.075, 0.076, 0.08)) * (0.9 + 0.25 * grain);
  asph *= 1.0 - 0.14 * (1.0 - smoothstep(0.0, 0.7, abs(abs(side) - wide * 0.21)));
  if (fp < 1.2) {
    float w = 0.075 + fp * 0.5, k = 0.15 / (2.0 * w) * 0.85, line = 0.0;
    if (kind > 1.5) { line = max(1.0 - smoothstep(w, w + fp, abs(abs(side) - 9.6)), (1.0 - smoothstep(w, w + fp, abs(abs(side) - 5.2))) * step(fract(along / 13.0), 0.25)); float mid = 1.0 - smoothstep(0.7, 0.7 + fp, abs(side)); asph = mix(asph, vec3(0.3, 0.3, 0.29), mid); }
    else if (kind > 0.5) line = max((1.0 - smoothstep(w, w + fp, abs(side))) * step(fract(along / 9.0), 0.36), 0.8 * (1.0 - smoothstep(w, w + fp, abs(abs(side) - wide * 0.5 + 0.35))));
    asph = mix(asph, vec3(0.62), line * min(1.0, k * 1.6));
  }
  col = mix(col, asph, a); n *= 1.0 - 0.9 * a; ao = mix(ao, 1.0, a); snow *= 1.0 - 0.85 * a;
}
vec3 terrainAlbedo(){
  vec3 wp = vTerrainPos; vec2 p = wp.xz; gDx = dFdx(p); gDy = dFdy(p); gDyV = vec2(dFdx(wp.y), dFdy(wp.y)); gDist = distance(wp, cameraPosition);
  vec2 e2 = uMapInfo.x - abs(p); float edge = smoothstep(80.0, 700.0, min(e2.x, e2.y)); vec4 nm = vec4(0.0), sp = vec4(0.0), s2 = vec4(0.0, 0.0, 0.0, 1.0);
  if (edge > 0.0) { float k = uMapInfo.w; vec2 uv = (p + uMapInfo.x) * k, h = vec2(0.5 / uMapInfo.z); vec2 dx = gDx * k, dy = gDy * k; nm = textureGrad(uNormalTex, uv + h, dx, dy); sp = textureGrad(uSplat, uv + h, dx, dy); s2 = textureGrad(uSplat2, uv, dx, dy); }
  vec4 d1 = texture2D(uDetailNormal, p * 0.25 / 256.0 + 0.5 / 256.0), d2 = textureGrad(uDetailNormal, (detailUV2(p) + 0.5) / 256.0, vec2(gDx.x * 0.8 - gDx.y * 0.6, gDx.x * 0.6 + gDx.y * 0.8) / 4428.8, vec2(gDy.x * 0.8 - gDy.y * 0.6, gDy.x * 0.6 + gDy.y * 0.8) / 4428.8);
  float big = texture2D(uDetailNormal, p.yx * 0.0000431 + 0.21).a;
  if (edge < 1.0) {
    vec4 o = textureGrad(uOuterNormal, (p + uOuterInfo.x) * uOuterInfo.w + 0.5 / uOuterInfo.z, gDx * uOuterInfo.w, gDy * uOuterInfo.w); vec2 q = o.xy * 2.0 - 1.0; float s = length(q), y = wp.y + (d2.b - 0.5) * 500.0 + (big - 0.5) * 300.0;
    vec4 so; so.g = smoothstep(uSnowLine - 100.0, uSnowLine + 350.0, y - q.y * 250.0) * (1.0 - smoothstep(0.72, 0.9, s)); so.b = max(smoothstep(0.6, 0.76, s), smoothstep(2100.0, 2600.0, y) * smoothstep(0.25, 0.55, s));
    so.r = (1.0 - smoothstep(uTreeLine - 150.0, uTreeLine + 100.0, y)) * (1.0 - so.b) * smoothstep(0.08, 0.22, s + (d2.b - 0.5) * 0.3); so.a = (1.0 - smoothstep(0.06, 0.16, s)) * (1.0 - smoothstep(700.0, 1000.0, y));
    nm = mix(vec4(o.xyz, ${(0.55).toFixed(2)}), nm, edge); sp = mix(so, sp, edge); s2 = mix(vec4(0.0, 0.0, 0.0, 1.0 - 0.35 * s), s2, edge);
  }
  // normale : relief + micro-relief analytique
  vec2 b = nm.xy * (255.0 / 127.5) - 128.0 / 127.5; float by = sqrt(max(0.04, 1.0 - dot(b, b))); vec2 sl = b / by;
  vec2 g1 = (d1.xy * 255.0 - 128.0) / 200.0, g2 = (d2.xy * 255.0 - 128.0) / 200.0 * ${(DETAIL_AMP2 / DETAIL_AMP1 * DETAIL_CELL / 17.3).toFixed(4)}; float gf = 1.0 - smoothstep(3500.0, 9000.0, gDist);
  // le micro-relief projeté d'en haut s'étire en cannelures sur les parois : il s'y efface au profit de la texture latérale
  float lay = smoothstep(0.35, 0.78, by); g1 *= 0.25 + 0.75 * lay; g2 *= 0.45 + 0.55 * lay; sl += nm.a * (g1 * gf + vec2(g2.x * 0.8 + g2.y * 0.6, -g2.x * 0.6 + g2.y * 0.8)); vec3 N = normalize(vec3(sl.x, 1.0, sl.y));
  float fine = (d1.b - 0.5) * (0.35 + 0.65 * lay), mid = (d2.b - 0.5) * (0.5 + 0.5 * lay), conv = nm.b - 0.5; gAO = mix(0.56, 1.0, s2.a) * (1.0 + 0.5 * nm.a * (fine * gf + mid)) * clamp(1.0 + 0.9 * conv, 0.6, 1.12);
  vec2 bump = vec2(0.0); vec3 bent = vec3(0.0); float ao = 1.0;
  vec4 crown = vec4(0.5, 0.5, 0.45, 1.0); float cf = sp.r > 0.02 ? 1.0 - smoothstep(4500.0, 12000.0, gDist) : 0.0; vec2 cq = p / 104.0;
  if (cf > 0.0) crown = mix(crown, textureGrad(uLayerNormal, vec3(cq, ${LAYER.canopy}.0), gDx / 104.0, gDy / 104.0), cf);
  float forest = sat((sp.r - 0.5 + 0.55 * fine + 0.3 * mid + 0.75 * (crown.z - 0.45)) * 5.0 + 0.5) * smoothstep(0.02, 0.12, sp.r), rock = sat((sp.b - 0.46 + 0.3 * fine + 0.25 * mid + (0.8 - N.y) * 0.6) * 5.5 + 0.5) * step(0.02, sp.b), high = smoothstep(uTreeLine, uTreeLine + 450.0, wp.y + 260.0 * mid + 90.0 * fine);
  // au-dessus des alpages, l'herbe cède aux pierriers ; langues d'éboulis au pied des parois
  float scree = sat((max(s2.g, high * (0.5 + 0.35 * smoothstep(0.93, 0.8, by)) * step(0.1, edge + 0.2)) - 0.45 + 0.45 * mid + 0.25 * fine) * 4.0 + 0.5) * step(0.02, s2.g + high);
  float lith = smoothstep(0.42, 0.56, big + 0.12 * mid); vec2 st = rock > 0.02 ? strata(210.0 * mid + 90.0 * (d2.a - 0.5) + 900.0 * (big - 0.5) + 9.0 * fine * gf, lith) : vec2(0.0);
  // neige : masque du monde, complété par la limite des neiges (versants nord et couloirs favorisés, parois raides à nu)
  float cap = smoothstep(uSnowLine - 60.0, uSnowLine + 440.0, wp.y - 430.0 * b.y - 800.0 * conv + 200.0 * mid + 80.0 * fine * gf);
  float hold = smoothstep(0.46 - 0.12 * cap, 0.68 - 0.1 * cap, N.y + 0.1 * fine * gf); // pas de strates ici : la lisière de neige se découperait en peigne
  float snow = max(sat((sp.g - 0.44 + 0.3 * fine + 0.2 * mid + 0.6 * (N.y - 0.76) - 0.5 * conv) * 5.0 + 0.5) * smoothstep(0.03, 0.15, sp.g), sat((cap * hold - 0.42 + 0.3 * fine * gf + 0.16 * mid) * 6.0 + 0.5) * step(0.01, cap * hold)); float crisp = 1.0 + 2.6 * (1.0 - smoothstep(500.0, 3000.0, gDist)); snow = sat((snow - 0.5) * crisp + 0.5); rock = sat((rock - 0.5) * (0.5 + 0.5 * crisp) + 0.5); // lisières franches de près
  float shore = smoothstep(0.44, 0.7, s2.b + 0.35 * fine * gf + 0.4 * mid - 0.75 * sat(0.92 - by)) * (1.0 - snow);
  forest *= 1.0 - rock; float open = 1.0 - snow;
  // herbe : verte en vallée, rase et dorée en alpage
  vec3 col = vec3(0.0); float left = open, w = open * (1.0 - rock) * (1.0 - max(forest, max(scree, shore)));
  float alt = smoothstep(1300.0, 2300.0, wp.y + 300.0 * mid);
  if (w > 0.02 || forest > 0.02) {
    vec3 g = layerTop(${LAYER.grass}, ${v3(LAYER_MEAN[LAYER.grass])}, 1.0 / 7.3, 1.0 / 71.0, 0.35 * open, bump, ao);
    g *= mix(mix(vec3(0.78, 0.88, 0.8), vec3(1.25, 1.06, 1.02), sat(big + mid * 1.3 + fine * 0.35)), vec3(1.5, 1.02, 1.2), alt * 0.85) * (1.0 + 0.7 * conv);
    // alpages : plaques sèches et landes à rhododendrons
    g = mix(g, vec3(0.052, 0.058, 0.026), 0.65 * smoothstep(0.06, 0.2, d1.a - 0.5 + 0.7 * (d2.a - 0.5)) * smoothstep(1450.0, 1750.0, wp.y) * (1.0 - high)); g = mix(g, vec3(0.19, 0.155, 0.08), 0.5 * alt * smoothstep(0.02, 0.2, 0.5 - d2.a));
    vec3 f = sp.a > 0.02 ? mix(g, fieldColor(g, bump), sat(sp.a * 1.6 - 0.3)) : g;
    if (forest > 0.02) {
      float can = smoothstep(110.0, 420.0, gDist); vec3 fl = mix(g * vec3(0.4, 0.42, 0.45), vec3(0.04, 0.032, 0.018), 0.5), cc = ${v3(LAYER_MEAN[LAYER.canopy])};
      if (can > 0.0) { if (cf > 0.0) { cc = mix(cc, layerCol(${LAYER.canopy}, cq, gDx / 104.0, gDy / 104.0) * 1.35, cf); bump += (crown.xy * 2.0 - 1.0) * 1.2 * cf * can * forest * open; } cc *= mix(vec3(0.75, 0.88, 0.95), vec3(1.5, 1.32, 0.9), sat(0.5 + 1.1 * mid + 0.5 * fine)); }
      f = mix(f, mix(fl, cc, can), forest);
    }
    float k = open * (1.0 - rock) * (1.0 - scree) * (1.0 - shore); col += f * k; left -= k;
  }
  if (rock * open > 0.02) { col += rock * open * rockColor(normalize(vec3(b.x, by, b.y)), lith, mid + 0.6 * (big - 0.5), 0.1 + 0.9 * smoothstep(0.42, 0.66, 0.7 * d2.a + 0.3 * d1.a), st, bent, ao) * clamp(1.0 + 0.9 * conv, 0.7, 1.3); }
  float sc = scree * open * (1.0 - rock); if (sc > 0.02) col += sc * layerTop(${LAYER.scree}, ${v3(LAYER_MEAN[LAYER.scree])}, 1.0 / 11.0, 1.0 / 83.0, 0.7 * sc, bump, ao) * mix(vec3(0.68, 0.67, 0.67), vec3(1.05, 1.02, 0.96), lith) * (0.95 + 0.4 * mid);
  float gr = shore * open * (1.0 - rock) * (1.0 - scree); if (gr > 0.02) col += gr * layerTop(${LAYER.scree}, ${v3(LAYER_MEAN[LAYER.scree])}, 1.0 / 5.0, 1.0 / 47.0, 0.4 * gr, bump, ao) * vec3(0.92, 0.9, 0.84);
  float town = s2.r * open; if (town > 0.02) { vec3 u = mix(vec3(0.15, 0.143, 0.128), vec3(0.09, 0.122, 0.048), smoothstep(-0.2, 0.06, fine + 0.6 * (d1.a - 0.5))); col = mix(col, u * (1.0 + 0.4 * fine), town * 0.6); }
  vec2 bs = vec2(0.0); if (gDist < 9000.0 && edge > 0.0) roads(col, bump, ao, snow);
  col = col * (1.0 - snow) / max(open, 0.02) * step(0.02, open) * 1.0; 
  if (snow > 0.01) { vec3 s = layerTop(${LAYER.snow}, ${v3(LAYER_MEAN[LAYER.snow])}, 1.0 / 17.0, 1.0 / 150.0, 0.24 * snow, bs, ao); s = mix(${v3(LAYER_MEAN[LAYER.snow])}, s, 0.25); bump = mix(bump, bs, snow); bent *= 1.0 - 0.8 * snow; col += s * snow * (0.96 + 0.08 * fine); }
  gN = normalize(vec3(N.x / N.y + bump.x, 1.0, N.z / N.y + bump.y)); gN = normalize(gN + 0.8 * bent * rock * open); gAO = max(gAO * ao, 0.4); gSnow = snow; gFace = dot(vec3(b.x, by, b.y), uSunDir); gWetK = uWetness * (1.0 - snow);
  return col * (1.0 - 0.34 * gWetK);
}
`;

export function createTerrainMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.name = 'terrain';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'precision highp sampler2D;\n' + sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERTEX_PARS)
      .replace('#include <begin_vertex>', 'vec3 transformed = terrainVertex(); vAtmosPos = vTerrainPos = transformed;')
      // soustraction exacte avant rotation : pas de tremblement loin de l'origine
      .replace('#include <project_vertex>', 'vec4 mvPosition = vec4(mat3(viewMatrix) * (transformed - cameraPosition), 1.0); gl_Position = projectionMatrix * mvPosition;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${FRAGMENT_PARS}\nvoid main() {`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb = terrainAlbedo();')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix) * gN); vec3 nonPerturbedNormal = normal;')
      .replace('#include <aomap_fragment>', /* glsl */`
        reflectedLight.indirectDiffuse *= sat(gAO); reflectedLight.directDiffuse *= mix(1.0, sat(gAO * 1.35), 0.5) * smoothstep(-0.04, 0.32, gFace); // paroi dos au soleil : le relief des textures n'y accroche pas de lumière
        { vec3 V = normalize(cameraPosition - vTerrainPos);
          if (gSnow > 0.05) { // neige : diffusion interne bleutée dans l'ombre, éclats de près
            float back = pow(sat(dot(-V, uSunDir)), 3.0); reflectedLight.indirectDiffuse += gSnow * diffuseColor.rgb * (uAmbSky * vec3(0.02, 0.045, 0.085) + uSunColor * 0.012 * back);
            if (gDist < 160.0) { vec2 q = vTerrainPos.xz * 22.0; float h = hash12(floor(q)), k = pow(sat(1.0 - abs(fract(h * 17.0 + dot(V, vec3(7.0, 3.0, 5.0))) - 0.5) * 9.0), 6.0) * step(0.93, h); reflectedLight.directDiffuse += k * 1.4 * gSnow * reflectedLight.directDiffuse * (1.0 - gDist / 160.0); }
          }
          if (gWetK > 0.02) { float F = (0.03 + 0.3 * pow(1.0 - sat(dot(V, gN)), 5.0)) * (1.0 - 0.8 * smoothstep(300.0, 2500.0, gDist)); vec3 R = reflect(-V, gN); R.y = abs(R.y); reflectedLight.indirectDiffuse += gWetK * F * skyColor(R) * sat(gAO); }
        }`)
      .replace('uniform highp sampler2D uNormalTex, uOuterNormal', `vec2 detailUV2(vec2 p){ return vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 17.3 + vec2(0.37, 0.61); }\nuniform highp sampler2D uNormalTex, uOuterNormal`);
  };
  m.customProgramCacheKey = () => 'terrain';
  return m;
}
