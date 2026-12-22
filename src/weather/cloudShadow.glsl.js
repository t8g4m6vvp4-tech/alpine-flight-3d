/**
 * Ombre des nuages au sol, un seul accès texture.
 * Uniforms partagés, déclarés dans `atmos` et mis à jour par WeatherSystem :
 *   atmos.uCloudMap     sampler2D   carte météo (R = couverture)
 *   atmos.uCloudShadowA vec4        dérive x, dérive z, 1/période, intensité (0 = désactivé)
 *   atmos.uCloudShadowB vec4        1 - couverture, 1/douceur, base (m), sommet (m)
 *
 * Déjà inclus par ATMOS_PARS : multiplier l'éclairage DIRECT par sunVisibility(positionMonde) (relief et
 * nuages) ou cloudShadow(positionMonde).
 */
export const CLOUD_SHADOW_PARS = /* glsl */`
#ifndef CLOUD_SHADOW_INCLUDED
#define CLOUD_SHADOW_INCLUDED
uniform highp sampler2D uCloudMap;
uniform highp vec4 uCloudShadowA, uCloudShadowB;
float cloudShadow(highp vec3 wp){
  highp float mid = mix(uCloudShadowB.z, uCloudShadowB.w, 0.25);
  highp float up = max(mid - wp.y, 0.0);
  highp vec2 q = wp.xz + uSunDir.xz * (up / max(uSunDir.y, 0.12));
  float r = textureLod(uCloudMap, (q - uCloudShadowA.xy) * uCloudShadowA.z, 0.0).r;
  float c = clamp((r - uCloudShadowB.x) * uCloudShadowB.y, 0.0, 1.0);
  float below = 1.0 - smoothstep(uCloudShadowB.z, mix(uCloudShadowB.z, uCloudShadowB.w, 0.6), wp.y);
  return 1.0 - uCloudShadowA.w * below * smoothstep(0.08, 0.62, c);
}
#endif
`;
