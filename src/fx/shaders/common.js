import { ATMOS_PARS } from '../../render/atmosphere.js';
import { DEPTH_GLSL } from '../../render/postShaders.js';

/**
 * Socle GLSL des effets.
 *  uPass = 1 : composition après la scène et les nuages, profondeur lue dans uFxDepth (fondu doux).
 *  uPass = 0 : rendu direct dans la scène (mode économique), test de profondeur matériel.
 * Sortie prémultipliée : une même passe sait donc occulter (fumée) et éclairer (flammes).
 */
export const HEAD = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform highp float uFx, uPass, uPx;
uniform highp vec4 uCloudInfo;           // xy : fraction utile des cibles nuages, z : actif
uniform highp sampler2D uCloudColor, uCloudMeta, uNoise;
${ATMOS_PARS}
`;

export const VERT = HEAD + /* glsl */`
vec4 fxClip(vec3 p){ return projectionMatrix * vec4(mat3(viewMatrix) * (p - cameraPosition), 1.0); }
// Part visible devant les nuages volumétriques déjà composés.
float cloudVis(vec4 clip, float dist){
  if (uCloudInfo.z < 0.5 || clip.w <= 0.0) return 1.0;
  vec2 uv = clamp(clip.xy / clip.w * 0.5 + 0.5, 0.002, 0.998);
  float tc = textureLod(uCloudMeta, uv, 0.0).x * 1000.0;
  return 1.0 - textureLod(uCloudColor, uv * uCloudInfo.xy, 0.0).a * smoothstep(0.0, 160.0, dist - tc);
}
// Lumière diffuse reçue par un milieu (fumée, vapeur), sans l'albédo.
vec3 fxAmbient(float up){ return mix(uAmbGround, uAmbSky, up) / 3.14159 + uFlash * 0.6; }
`;

export const FRAG = HEAD + DEPTH_GLSL + /* glsl */`
uniform highp sampler2D uFxDepth;
float sceneZ(){
  if (uPass < 0.5) return 1e6;
  float d = texelFetch(uFxDepth, ivec2(gl_FragCoord.xy), 0).r;
  return depthIsSky(d) ? 1e6 : -depthToViewZ(d);
}
float ign(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
float phase(float mu){ return 0.6 + 1.5 * pow(max(mu, 0.0), 6.0); }
`;

/** Conversion finale puis prémultiplication : c = couleur non prémultipliée, a = poids, o = opacité. */
export const OUT = (c, a, o = a) => /* glsl */`
  gl_FragColor = vec4(${c}, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * (${a}), ${o});
`;
