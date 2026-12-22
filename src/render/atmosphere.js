/**
 * Atmosphère partagée par TOUS les matériaux : uniforms (`atmos`), GLSL commun (`ATMOS_PARS`) et patch
 * automatique des matériaux intégrés de three (`patchMaterial`, `patchScene`).
 *
 * GLSL fourni par ATMOS_PARS (fragment ; vertex possible, `cameraPosition` requis) :
 *   vec3  applyAtmos(vec3 col, vec3 wp)   perspective aérienne + brouillard + brumes de vallée
 *   vec4  atmosFog(vec3 wp)               rgb = lumière ajoutée, a = transmittance (nuages, transparents)
 *   vec3  skyColor(vec3 dir)              ciel sans disque solaire, 1 lecture de texture (dir normalisé, monde)
 *   float terrainShadow(vec3 wp)          1 = au soleil, 0 = à l'ombre d'un relief, 1 lecture ; valable dans l'air
 *   float cloudShadow(vec3 wp)            1 = au soleil, 0 = sous un nuage dense, 1 lecture
 *   float sunVisibility(vec3 wp)          relief × nuages : à appliquer à toute lumière DIRECTE au sol
 *   float atmosAmount(vec3 wp)            opacité moyenne du brouillard 0..1
 *
 * Éclairage d'un shader maison (mêmes unités que three) :
 *   col = albedo / PI * (uSunColor * sunVisibility(wp) * max(dot(n, uSunDir), 0.)
 *                        + mix(uAmbGround, uAmbSky, n.y * .5 + .5));
 * uSunDir / uSunColor = astre dominant (soleil, puis lune la nuit). Direction vraie du soleil : uSkySunDir.
 * Nuages : uCloudLightDir / uCloudLightColor (lumière en altitude, non atténuée par la couverture, encore
 * chaude juste après le coucher).
 * Trois unités de texture sont consommées au plus : uSkyLUT, uTerrainShadow, uCloudMap (plus envMap/ombres côté three).
 */
import { AdditiveBlending, ClampToEdgeWrapping, Color, DataTexture, HalfFloatType, LinearFilter, Matrix4, RGBAFormat, ShaderChunk, Vector2, Vector3, Vector4 } from 'three';
import { DIP, LUT_H, LUT_W } from './scattering.js';
import { CLOUD_SHADOW_PARS } from '../weather/cloudShadow.glsl.js';

export function halfTexture(w, h) {
  const t = new DataTexture(new Uint16Array(w * h * 4), w, h, RGBAFormat, HalfFloatType);
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
const noShadow = halfTexture(1, 1);
noShadow.image.data.set([0xf800, 0x3c00, 0xf800, 0x3c00]); // plafond d'ombre très bas, largeur 1

/** Uniforms partagés par référence entre TOUS les matériaux. */
export const atmos = {
  uTime: { value: 0 },
  uSunDir: { value: new Vector3(0.4, 0.6, 0.3).normalize() },
  uSunColor: { value: new Color(3, 2.8, 2.5) },
  uAmbSky: { value: new Color(0.35, 0.5, 0.8) },
  uAmbGround: { value: new Color(0.2, 0.18, 0.15) },
  uFogColor: { value: new Color(0.6, 0.72, 0.88) },
  uSunScatter: { value: new Color(1, 0.8, 0.55) },
  uFogDensity: { value: 0.000028 },
  uFogHeight: { value: 0.00035 },     // décroissance verticale (1/m)
  uFogBase: { value: 400 },           // altitude de référence
  uFogTint: { value: new Vector3(0.6, 0.95, 1.5) }, // extinction relative r,v,b : le lointain bleuit
  uMist: { value: new Vector3(0, 0.012, 450) },     // brume de vallée : densité, décroissance, altitude
  uWetness: { value: 0 },
  uNight: { value: 0 },
  uFlash: { value: new Color(0, 0, 0) },            // lueur d'éclair ajoutée au ciel et à la brume
  uSkyLUT: { value: halfTexture(LUT_W, LUT_H) },
  uSkySunDir: { value: new Vector3(0.4, 0.6, 0.3).normalize() },
  uSkySunAz: { value: new Vector2(0.8, 0.6) },
  uSkyMie: { value: new Color(0, 0, 0) },
  uCloudLightDir: { value: new Vector3(0.4, 0.6, 0.3).normalize() },
  uCloudLightColor: { value: new Color(3, 2.8, 2.5) },
  uTerrainShadow: { value: noShadow },
  uTerrainShadowInfo: { value: new Vector4(1 / 40960, 2000, 0, 0) }, // 1/taille, décalage, mélange, force
  // ombre des nuages : écrits par WeatherSystem (voir weather/cloudShadow.glsl.js), neutres par défaut
  uCloudMap: { value: noShadow },
  uCloudShadowA: { value: new Vector4(0, 0, 1, 0) },
  uCloudShadowB: { value: new Vector4(1, 1, 2000, 3000) },
  uPlaneShadow: { value: new Matrix4() },           // monde → plan de l'avion (ombre analytique du mode éco)
  uPlaneShadowSize: { value: new Vector4(1, 1, 0, 0) }, // demi-envergure, demi-longueur, force, flou/m
};

export const ATMOS_PARS = /* glsl */`
#ifndef ATMOS_PARS_INCLUDED
#define ATMOS_PARS_INCLUDED
uniform highp float uTime;
uniform highp vec3 uSunDir, uSunColor, uAmbSky, uAmbGround, uFogColor, uSunScatter, uFogTint, uMist, uFlash;
uniform highp float uFogDensity, uFogHeight, uFogBase, uWetness, uNight;
uniform highp sampler2D uSkyLUT, uTerrainShadow;
uniform highp vec3 uSkySunDir, uSkyMie, uCloudLightDir, uCloudLightColor;
uniform highp vec2 uSkySunAz;
uniform highp vec4 uTerrainShadowInfo;
float atmosMie(float mu){
  float k = 1.5776 - 1.52 * mu;            // Henyey-Greenstein, g = 0.76
  return 0.0336 / (k * sqrt(k));
}
vec4 atmosSkyLUT(vec3 d){
  float c = dot(d.xz, uSkySunAz) / max(length(d.xz), 1e-4);
  float u = sqrt(clamp(0.5 - 0.5 * c, 0.0, 1.0));
  float v = sqrt(clamp((d.y + ${DIP.toFixed(3)}) / ${(1 + DIP).toFixed(3)}, 0.0, 1.0));
  return textureLod(uSkyLUT, vec2(u * ${((LUT_W - 1) / LUT_W).toFixed(6)} + ${(0.5 / LUT_W).toFixed(6)}, v * ${((LUT_H - 1) / LUT_H).toFixed(6)} + ${(0.5 / LUT_H).toFixed(6)}), 0.0);
}
vec3 skyColor(vec3 d){
  vec4 s = atmosSkyLUT(d);
  return s.rgb + uSkyMie * (s.a * atmosMie(dot(d, uSkySunDir))) + uFlash;
}
float terrainShadow(vec3 wp){
  vec2 uv = wp.xz * uTerrainShadowInfo.x + 0.5;
  vec4 s = textureLod(uTerrainShadow, uv, 0.0);
  vec2 v = clamp((wp.y - uTerrainShadowInfo.y - s.xz) / s.yw * 0.5 + 0.5, 0.0, 1.0);
  v = v * v * (3.0 - 2.0 * v);
  return mix(1.0, mix(v.x, v.y, uTerrainShadowInfo.z), uTerrainShadowInfo.w);
}
${CLOUD_SHADOW_PARS}
float sunVisibility(vec3 wp){ return terrainShadow(wp) * cloudShadow(wp); }
float atmosLayer(vec3 d, float dist, float density, float falloff, float base){
  float k = falloff * d.y;
  float h = exp(-max(cameraPosition.y - base, -250.0) * falloff);
  // forme stable quand la caméra est très au-dessus de la couche
  float integ = abs(k) > 1e-3 ? (h - exp(-clamp((cameraPosition.y + d.y - base) * falloff, -250.0 * falloff, 60.0))) / k : h;
  return density * dist * max(integ, 0.0);
}
vec4 atmosTau(vec3 wp){
  vec3 d = wp - cameraPosition;
  float dist = length(d);
  float haze = atmosLayer(d, dist, uFogDensity, uFogHeight, uFogBase);
  float mist = atmosLayer(d, dist, uMist.x, uMist.y, uMist.z);
  return vec4(uFogTint * haze + mist, haze + mist);
}
float atmosAmount(vec3 wp){ return 1.0 - exp(-atmosTau(wp).w); }
vec3 atmosInscatter(vec3 d, float dist){
  vec4 s = atmosSkyLUT(vec3(d.x, max(d.y, 0.0) + 0.012, d.z));
  // La brume à l'ombre des reliefs perd son halo solaire : rayons entre les crêtes.
  float vis = terrainShadow(cameraPosition + d * min(dist * 0.55, 9000.0));
  vec3 c = s.rgb + uSkyMie * (s.a * atmosMie(dot(d, uSkySunDir)) * vis);
  return c * (1.0 - 0.3 * clamp(-d.y * 1.6, 0.0, 1.0)) + uFlash;
}
vec4 atmosFog(vec3 wp){
  vec3 d = wp - cameraPosition;
  float dist = max(length(d), 1e-3);
  float T = exp(-atmosTau(wp).w);
  return vec4(atmosInscatter(d / dist, dist) * (1.0 - T), T);
}
vec3 applyAtmos(vec3 col, vec3 wp){
  vec3 d = wp - cameraPosition;
  float dist = max(length(d), 1e-3);
  vec3 T = exp(-atmosTau(wp).rgb);
  return col * T + atmosInscatter(d / dist, dist) * (1.0 - T);
}
#endif
`;

/** Ombre analytique de l'avion (mode sans shadow map) : aile + fuselage + empennage projetés le long du soleil. */
const PLANE_SHADOW = /* glsl */`
uniform highp mat4 uPlaneShadow;
uniform highp vec4 uPlaneShadowSize;
float planeShadow(vec3 wp){
  if (uPlaneShadowSize.z <= 0.0) return 1.0;
  vec3 p = (uPlaneShadow * vec4(wp, 1.0)).xyz; // y = distance le long du rayon
  if (p.y > -0.3) return 1.0;
  float b = 0.12 - p.y * uPlaneShadowSize.w;
  vec2 S = uPlaneShadowSize.xy, q = abs(p.xz);
  float wing = max(q.x - S.x, abs(p.z + S.y * 0.08) - S.y * 0.17);
  float body = max(q.x - S.y * 0.085, q.y - S.y);
  float tail = max(q.x - S.x * 0.36, abs(p.z - S.y * 0.86) - S.y * 0.1);
  float a = S.y * 0.17 / (S.y * 0.17 + b);     // l'ombre pâlit quand la pénombre dépasse la corde
  return 1.0 - uPlaneShadowSize.z * a * (1.0 - smoothstep(-b, b, min(wing, min(body, tail))));
}
`;

// Ombre des reliefs sur la lumière directe, bord de shadow map estompé.
const LIGHTS_BEGIN = ShaderChunk.lights_fragment_begin
  .replace('getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
    #if UNROLLED_LOOP_INDEX == 0
    directLight.color *= sunVisibility(vAtmosPos);
    #ifndef USE_SHADOWMAP
    directLight.color *= planeShadow(vAtmosPos);
    #endif
    #endif`)
  .replace('getShadow( directionalShadowMap[ i ],', 'atmosShadowFade( vDirectionalShadowCoord[ i ].xyz ) + ( 1.0 - atmosShadowFade( vDirectionalShadowCoord[ i ].xyz ) ) * getShadow( directionalShadowMap[ i ],');
// La lumière diffuse ambiante vient de l'unique HemisphereLight ; la carte d'environnement ne sert qu'aux reflets.
const LIGHTS_MAPS = ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', '');
const LIGHT_HELPERS = /* glsl */`
float atmosShadowFade(vec3 c){
  vec2 e = abs(c.xy - 0.5) * 2.0;
  // hors de la tranche de profondeur : éclairé (en profondeur inversée, three ne teste pas le plan lointain)
  return c.z < 0.002 || c.z > 0.998 ? 1.0 : smoothstep(0.82, 0.98, max(e.x, e.y));
}
`;

const PATCHED = Symbol('atmos');

/** Ajoute perspective aérienne et ombre des reliefs à un matériau intégré three. Idempotent. */
export function patchMaterial(mat) {
  if (!mat || mat[PATCHED] || mat.isShaderMaterial || mat.userData.noAtmos) return mat;
  mat[PATCHED] = true;
  const additive = mat.blending === AdditiveBlending; // une lueur additive s'éteint dans la brume, sans l'ajouter
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    for (const k in atmos) sh.uniforms[k] = atmos[k];
    if (!sh.vertexShader.includes('vAtmosPos')) {
      sh.vertexShader = 'varying highp vec3 vAtmosPos;\n' + sh.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 awp = vec4(transformed, 1.0);
          #ifdef USE_BATCHING
            awp = batchingMatrix * awp;
          #endif
          #ifdef USE_INSTANCING
            awp = instanceMatrix * awp;
          #endif
          vAtmosPos = (modelMatrix * awp).xyz;
        }`);
    }
    if (!sh.fragmentShader.includes('vAtmosPos')) {
      sh.fragmentShader = 'varying highp vec3 vAtmosPos;\n' + ATMOS_PARS + PLANE_SHADOW + LIGHT_HELPERS + sh.fragmentShader
        .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN)
        .replace('#include <lights_fragment_maps>', LIGHTS_MAPS)
        .replace('#include <opaque_fragment>',
          '#include <opaque_fragment>\n' + (additive
            ? 'gl_FragColor.rgb *= 1.0 - atmosAmount(vAtmosPos);'
            : 'gl_FragColor.rgb = applyAtmos(gl_FragColor.rgb, vAtmosPos);'));
    }
  };
  mat.customProgramCacheKey = () => prevKey + '|atmos3' + (additive ? 'a' : '');
  mat.needsUpdate = true;
  return mat;
}

export function patchScene(root) {
  root.traverse((o) => {
    const m = o.material;
    if (!m) return;
    if (Array.isArray(m)) m.forEach(patchMaterial); else patchMaterial(m);
  });
}
