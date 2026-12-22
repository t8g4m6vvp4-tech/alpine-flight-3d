import { Color, Vector3 } from 'three';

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
  uWetness: { value: 0 },
  uNight: { value: 0 },
};

export const ATMOS_PARS = /* glsl */`
#ifndef ATMOS_PARS_INCLUDED
#define ATMOS_PARS_INCLUDED
uniform float uTime;
uniform vec3 uSunDir, uSunColor, uAmbSky, uAmbGround, uFogColor, uSunScatter;
uniform float uFogDensity, uFogHeight, uFogBase, uWetness, uNight;
float atmosAmount(vec3 wp){
  vec3 d = wp - cameraPosition;
  float dist = length(d);
  float k = uFogHeight * d.y;
  float h = exp(-max(cameraPosition.y - uFogBase, -200.0) * uFogHeight);
  float integ = abs(k) > 1e-4 ? (1.0 - exp(-k)) / k : 1.0;
  return 1.0 - exp(-uFogDensity * dist * h * integ);
}
vec3 applyAtmos(vec3 col, vec3 wp){
  float f = atmosAmount(wp);
  float mu = max(dot(normalize(wp - cameraPosition), uSunDir), 0.0);
  vec3 fc = mix(uFogColor, uSunScatter, 0.6 * pow(mu, 6.0));
  return mix(col, fc, f);
}
#endif
`;

const PATCHED = Symbol('atmos');

/** Ajoute la perspective aérienne à un matériau intégré three. Idempotent. */
export function patchMaterial(mat) {
  if (!mat || mat[PATCHED] || mat.isShaderMaterial || mat.userData.noAtmos) return mat;
  mat[PATCHED] = true;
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
          #ifdef USE_INSTANCING
            awp = instanceMatrix * awp;
          #endif
          vAtmosPos = (modelMatrix * awp).xyz;
        }`);
    }
    if (!sh.fragmentShader.includes('vAtmosPos')) {
      sh.fragmentShader = 'varying highp vec3 vAtmosPos;\n' + ATMOS_PARS + sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n gl_FragColor.rgb = applyAtmos(gl_FragColor.rgb, vAtmosPos);');
    }
  };
  mat.customProgramCacheKey = () => prevKey + '|atmos1';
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
