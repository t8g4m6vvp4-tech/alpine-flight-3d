import { FRAG, VERT } from './common.js';

/**
 * Éclairage local différé : multiplie l'image par (1 + gain), donc respecte la teinte des surfaces sans relire
 * leur albédo. Gain = éclairement de la lampe / éclairement ambiant : invisible de jour, franc la nuit.
 * i0 : position, genre (0 phare, 1 lueur) — i1 : direction, tangente — i2 : couleur, portée — i3 : normale du sol, hauteur
 */
export const LIGHT_VERT = VERT + /* glsl */`
attribute vec4 i0, i1, i2, i3;
varying vec3 vRel; varying float vZ;
flat varying vec4 vPos; flat varying vec4 vDir; flat varying vec4 vCol; flat varying vec3 vGround; flat varying vec3 vBase;
void main(){
  vec3 d = i1.xyz, X = normalize(cross(abs(d.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), d)), Y = cross(d, X), p; // repère direct : sens des faces conservé
  float R = i2.w; bool spot = i0.w < 0.5;
  if (uPass > 0.5) {
    p = spot ? i0.xyz + d * (position.z * 0.5 + 0.5) * R + (X * position.x + Y * position.y) * R * i1.w * 1.25 : i0.xyz + position * R;
  } else {                                           // sans profondeur lisible : tache posée sur le plan du sol
    if (position.y < 0.0 || i3.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 g = i0.xyz - i3.xyz * i3.w, f = normalize(d - i3.xyz * dot(d, i3.xyz) + (spot ? vec3(0.0) : cross(i3.xyz, vec3(0.0, 0.0, 1.0)))), r = cross(i3.xyz, f);
    float len = spot ? min(R, 160.0) : R;
    p = g + (spot ? f * (position.z * 0.5 + 0.5) * len + r * position.x * len * i1.w * 1.3 : f * position.z * R + r * position.x * R);
  }
  vRel = p - cameraPosition; vZ = fxClip(p).w;
  gl_Position = fxClip(cameraPosition + vRel * (uPass > 0.5 ? 1.0 : 0.96)); // même pixel, devant le relief simplifié
  vPos = i0; vDir = i1; vCol = i2; vGround = i3.xyz;
  vBase = (uAmbSky + uAmbGround) * 0.4 + uSunColor * 0.45 + uFlash + 0.004;
}
`;

export const LIGHT_FRAG = FRAG + /* glsl */`
varying vec3 vRel; varying float vZ;
flat varying vec4 vPos; flat varying vec4 vDir; flat varying vec4 vCol; flat varying vec3 vGround; flat varying vec3 vBase;
void main(){
  float z = uPass > 0.5 ? sceneZ() : vZ;
  if (z > 2e4) discard;
  vec3 rel = vRel * (z / vZ), wp = cameraPosition + rel, l = wp - vPos.xyz; float d2 = dot(l, l), d = sqrt(d2);
  vec3 n = uPass > 0.5 ? cross(dFdx(rel), dFdy(rel)) : vGround;
  if (d > vCol.w) discard;
  n = normalize(n + vec3(1e-9)); if (dot(n, rel) > 0.0) n = -n;
  vec3 ld = l / max(d, 1e-3);
  float nd = max(dot(n, -ld), 0.0), g = pow(1.0 - d / vCol.w, 1.5), k;
  if (vPos.w < 0.5) {
    float c = dot(ld, vDir.xyz), tg = sqrt(max(0.0, 1.0 - c * c)) / max(c, 1e-3) / vDir.w;
    if (c <= 0.0 || tg > 1.25) discard;
    k = (exp(-tg * tg * 3.2) + 0.12 * (1.0 - smoothstep(0.8, 1.2, tg))) * (0.25 + 0.75 * nd) * g * 9000.0 / (d2 + 700.0);
  } else k = (0.35 + 0.65 * nd) * g * 4.0 / (0.6 + d2 * 0.12);
  vec3 gain = vCol.rgb * k / vBase; gain *= min(1.0, 30.0 / max(gain.r, max(gain.g, gain.b))) * (1.0 - atmosAmount(wp)); // borne sans virer de teinte
  if (uPass < 0.5) gain = min(pow(1.0 + gain, vec3(0.4545)) - 1.0, vec3(1.0));
  gl_FragColor = vec4(gain, 0.0);
}
`;
