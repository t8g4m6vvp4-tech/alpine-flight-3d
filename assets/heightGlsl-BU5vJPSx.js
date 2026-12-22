import{d as e,f as t,u as n}from"./index-B2eXqySr.js";import{B as r,X as i,Y as a,b as o,ct as s,l as c,p as l}from"./three-CW-1cMLF.js";var u=e=>{let t=String(e);return/[.e]/.test(t)?t:t+`.0`},d=`
uniform highp sampler2D uHeightTex, uOuterTex, uDetailTex;
uniform highp sampler2D uNormalTex;           // rg normale xz, b relief local, a amplitude du micro-relief
uniform highp vec4 uMapInfo;                  // demi-taille, 1/cellule, N, 1/taille
uniform highp vec4 uOuterInfo;
const float OUTER_AMP = ${u(t)};
bool terrainInside(vec2 p){ vec2 u = (p + uMapInfo.x) * uMapInfo.y; return u.x >= 2.0 && u.y >= 2.0 && u.x < uMapInfo.z - 3.0 && u.y < uMapInfo.z - 3.0; }
vec4 catmull(float t){ return vec4(t * (-0.5 + t * (1.0 - 0.5 * t)), 1.0 + t * t * (-2.5 + 1.5 * t), t * (0.5 + t * (2.0 - 1.5 * t)), t * t * (-0.5 + 0.5 * t)); }
float gridCubic(highp sampler2D s, vec2 u){
  ivec2 i = ivec2(floor(u)); vec2 t = u - vec2(i); vec4 a = catmull(t.x), b = catmull(t.y); float h = 0.0;
  for (int y = 0; y < 4; y++) {
    vec4 r = vec4(texelFetch(s, i + ivec2(-1, y - 1), 0).r, texelFetch(s, i + ivec2(0, y - 1), 0).r, texelFetch(s, i + ivec2(1, y - 1), 0).r, texelFetch(s, i + ivec2(2, y - 1), 0).r);
    h += b[y] * dot(a, r);
  }
  return h;
}
float gridLinear(highp sampler2D s, vec2 u){
  ivec2 i = ivec2(floor(u)); vec2 t = u - vec2(i);
  return mix(mix(texelFetch(s, i, 0).r, texelFetch(s, i + ivec2(1, 0), 0).r, t.x), mix(texelFetch(s, i + ivec2(0, 1), 0).r, texelFetch(s, i + ivec2(1, 1), 0).r, t.x), t.y);
}
vec2 outerUV(vec2 p){ return clamp((p + uOuterInfo.x) * uOuterInfo.y, 1.0, uOuterInfo.z - 3.0); }
float detailTap(vec2 u){
  ivec2 i = ivec2(floor(u)), m = ivec2(255); vec2 t = u - vec2(i);
  return mix(mix(texelFetch(uDetailTex, i & m, 0).r, texelFetch(uDetailTex, (i + ivec2(1, 0)) & m, 0).r, t.x),
             mix(texelFetch(uDetailTex, (i + ivec2(0, 1)) & m, 0).r, texelFetch(uDetailTex, (i + ivec2(1, 1)) & m, 0).r, t.x), t.y);
}
vec2 detailUV1(vec2 p){ return p * ${u(.25)}; }
vec2 detailUV2(vec2 p){ return vec2(p.x * ${u(e[0])} - p.y * ${u(e[1])} + 0.37, p.x * ${u(e[1])} + p.y * ${u(e[0])} + 0.61); }
float terrainAmp(vec2 p){ return terrainInside(p) ? textureLod(uNormalTex, (p + uMapInfo.x) * uMapInfo.w + 0.5 / uMapInfo.z, 0.0).a : OUTER_AMP; }
float terrainHeightFast(vec2 p){ return terrainInside(p) ? gridLinear(uHeightTex, (p + uMapInfo.x) * uMapInfo.y) : gridLinear(uOuterTex, outerUV(p)); }
/** d : distance à la caméra ; le micro-relief et la bicubique s'effacent au loin. */
float terrainHeightLod(vec2 p, float d){
  float h, lin = smoothstep(2500.0, 3500.0, d);
  if (terrainInside(p)) {
    vec2 u = (p + uMapInfo.x) * uMapInfo.y;
    h = lin >= 1.0 ? 0.0 : gridCubic(uHeightTex, u);
    if (lin > 0.0) h = mix(h, gridLinear(uHeightTex, u), lin);
  } else h = gridCubic(uOuterTex, outerUV(p));
  float f1 = 1.0 - smoothstep(900.0, 1700.0, d), f2 = 1.0 - smoothstep(3500.0, 8000.0, d);
  if (f2 > 0.0) {
    float a = terrainAmp(p);
    if (a > 0.002) { h += a * f2 * ${u(14)} * detailTap(detailUV2(p)); if (f1 > 0.0) h += a * f1 * ${u(n)} * detailTap(detailUV1(p)); }
  }
  return h;
}
float terrainHeight(vec2 p){ return terrainHeightLod(p, 0.0); }
`;function f(e,t,n=c){let i=new l(e,t,t,a,o);return i.internalFormat=`R32F`,i.minFilter=i.magFilter=r,i.wrapS=i.wrapT=n,i.generateMipmaps=!1,i.needsUpdate=!0,i}function p(e,t){return{uHeightTex:{value:f(e.H,e.N)},uOuterTex:{value:f(e.O,e.ON)},uDetailTex:{value:f(e.detail,256,i)},uNormalTex:{value:t},uMapInfo:{value:new s(e.half,1/e.cell,e.N,1/e.size)},uOuterInfo:{value:new s(e.ohalf,1/e.ocell,e.ON,1/e.outerSize)}}}export{p as n,d as t};