/**
 * Ombre des nuages au sol, un seul accès texture.
 * Uniforms partagés, créés par WeatherSystem AVANT toute compilation de matériau :
 *   atmos.uCloudMap     sampler2D   carte météo (R = couverture)
 *   atmos.uCloudShadowA vec4        dérive x, dérive z, 1/période, intensité (0 = désactivé)
 *   atmos.uCloudShadowB vec4        1 - couverture, 1/douceur, base (m), sommet (m)
 *
 * Intégration : inclure CLOUD_SHADOW_PARS après ATMOS_PARS (qui déclare uSunDir) puis multiplier
 * l'éclairage DIRECT du soleil par cloudShadow(positionMonde).
 */
export const CLOUD_SHADOW_PARS = /* glsl */`
#ifndef CLOUD_SHADOW_INCLUDED
#define CLOUD_SHADOW_INCLUDED
uniform sampler2D uCloudMap;
uniform highp vec4 uCloudShadowA, uCloudShadowB;
float cloudShadow(highp vec3 wp){
  highp float mid = mix(uCloudShadowB.z, uCloudShadowB.w, 0.25);
  highp float up = max(mid - wp.y, 0.0);
  highp vec2 q = wp.xz + uSunDir.xz * (up / max(uSunDir.y, 0.12));
  float r = texture2D(uCloudMap, (q - uCloudShadowA.xy) * uCloudShadowA.z).r;
  float c = clamp((r - uCloudShadowB.x) * uCloudShadowB.y, 0.0, 1.0);
  float below = 1.0 - smoothstep(uCloudShadowB.z, mix(uCloudShadowB.z, uCloudShadowB.w, 0.6), wp.y);
  return 1.0 - uCloudShadowA.w * below * smoothstep(0.08, 0.62, c);
}
#endif
`;
