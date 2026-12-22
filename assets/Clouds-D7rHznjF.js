import{m as e,p as t}from"./index-B2eXqySr.js";import{$ as n,A as r,B as i,D as a,E as o,F as s,G as c,J as l,P as u,Q as d,S as f,X as p,Y as m,_ as h,a as g,ct as _,d as v,j as y,nt as b,o as x,ot as S,p as C,st as w,ut as T,w as E}from"./three-CW-1cMLF.js";import{a as D,i as O,o as k,r as A,t as j}from"./CloudField-CDZTYPaM.js";import{r as M,t as N}from"./noise-C_YqWykr.js";var P=e=>e.toFixed(4),F=`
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
  vec2 m = textureLod(uMap, (p.xz - uDrift) / ${P(D)}, 0.0).rg;
  float c = sat1((m.r - 1.0 + uLayer.z) * uLayer.w);
  if (c <= 0.0) return 0.0;
  float cu = mix(0.1, 1.0, sqrt(c)) * (0.55 + 0.45 * m.g);
  float st = 0.78 + 0.22 * m.g;
  float cb = 0.3 + 0.7 * smoothstep(0.5, 0.95, m.r) * (0.7 + 0.3 * m.g);
  float ht = mix(mix(cu, st, uShape.x), cb, uShape.y);
  float full = min(uShape.x * 4.0 + uShape.y, 1.0);
  return min(c * mix(1.6, 2.4, full), 1.0) * smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(ht * mix(0.45, 0.72, uShape.x), ht, h)) * mix(${P(k.gainCu)}, ${P(k.gain)}, full);
}
vec3 cloudSpace(vec3 p){ return vec3(p.x - uDrift.x, p.y + uShape.w, p.z - uDrift.y); }

/** Marge brute : négative ou nulle dans le vide certain. */
float cloudMargin(vec3 p, float k, float lod){ return textureLod(uVolume, cloudSpace(p) / ${P(j)}, lod).r + k - 1.0; }
/** Densité finale : la marge est creusée par le bruit fin avant d'être durcie. */
float cloudErode(vec3 p, float m, float lod){
  if (m > ${P(k.lump+k.wisp+k.soft)}) return 1.0;               // cœur plein : aucune lecture
  vec3 q = cloudSpace(p);
  return sat1((m - ${P(k.lump)} * textureLod(uVolume, q / ${P(O)}, max(lod - 1.6, 0.0)).g - ${P(k.wisp)} * textureLod(uVolume, q / ${P(A)}, lod).g) / ${P(k.soft)});
}
/** Densité sans effilochures, pour l'ombre propre : modelé des bourgeons. */
float cloudLumps(vec3 p, float m){ return sat1((m - ${P(k.wisp/2)} - ${P(k.lump)} * textureLod(uVolume, cloudSpace(p) / ${P(O)}, 0.5).g) / ${P(k.soft+.05)}); }
const float BASE_TEXEL = ${P(j/64)};
const float DETAIL_TEXEL = ${P(A/64)};
`,I=`
out vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }
`,L=`
uniform vec4 uDepthParams;   // proche, loin, profondeur inversée
uniform vec2 uUvScale;       // fraction utile des cibles (résolution dynamique)
float sceneDistance(sampler2D tex, vec2 uv, float rayLength){
  float d = texture(tex, uv * uUvScale).r, n = uDepthParams.x, f = uDepthParams.y;
  // profondeur inversée : formule directe, « 1 - d » perdrait toute la précision du lointain
  if (uDepthParams.z > 0.5) return d <= 0.0 ? 1e6 : n * f / (n + d * (f - n)) * rayLength;
  return d >= 1.0 ? 1e6 : n * f / (f - (f - n) * d) * rayLength;
}
`,R=`
uniform vec3 uRayC, uRayX, uRayY;
vec3 pixelRay(vec2 uv){ vec2 n = uv * 2.0 - 1.0; return uRayC + uRayX * n.x + uRayY * n.y; }
`,z=`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outMeta;
in vec2 vUv;
${t}
${F}
${L}
${R}
uniform sampler2D uDepth, uBlue;
uniform float uFrame, uMaxDist, uPixel, uSteps; // uSteps ≤ STEPS : allégement sans recompiler
uniform vec4 uBolt;        // éclair : position, intensité
uniform vec2 uGain;        // soleil, ambiance

float hg(float mu, float g){ float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); }

/** Épaisseur optique vers le soleil, pas croissants, densité sans détail. */
float sunDepth(vec3 p, float jitter){
  float tau = 0.0, len = 45.0, t = 0.0, h, last = 0.0;
  for (int i = 0; i < LIGHT_STEPS; i++) {
    vec3 q = p + uCloudLightDir * (t + len * (0.15 + 0.7 * jitter));
    float k = cloudCoverage(q, h);
    last = 0.0;
    if (k > 0.0) { float m = cloudMargin(q, k, float(i) * 0.8); last = m <= 0.0 ? 0.0 : i < 2 ? cloudLumps(q, m) : sat1((m - 0.12) / 0.45); }
    tau += last * len;
    t += len; len *= 2.1;
  }
  // Reste de la traversée jusqu'au sommet, estimé : les couches épaisses ont une base sombre.
  float rest = max(uLayer.y - p.y - t * uCloudLightDir.y, 0.0) / max(uCloudLightDir.y, 0.15);
  float mean = mix(tau / t, last, 0.3);
  return (tau + mean * min(rest, 400.0 + 3500.0 * uCloudLightDir.y) * mix(0.1, 0.3, max(uShape.x, uShape.y))) * uShape.z;
}

void main(){
  vec3 ray = pixelRay(vUv);
  float rl = length(ray);
  vec3 rd = ray / rl, ro = cameraPosition;
  float scene = sceneDistance(uDepth, vUv, rl);
  outColor = vec4(0.0);
  outMeta = vec4(min(scene, 60000.0) * 0.001, min(scene, 60000.0) * 0.001, 0.0, 1.0);

  // Intersection avec la couche.
  float iy = abs(rd.y) < 1e-4 ? 1e4 * (rd.y < 0.0 ? -1.0 : 1.0) : 1.0 / rd.y;
  float ta = (uLayer.x - ro.y) * iy, tb = (uLayer.y - ro.y) * iy;
  float t0 = max(min(ta, tb), 0.0), t1 = min(min(max(ta, tb), scene), uMaxDist);
  if (t1 <= t0) return;

  // Pas géométriques : fins près de la caméra, larges au loin.
  const float A = 700.0;
  float growth = log((t1 + A) / (t0 + A)) / (uSteps * 0.8);
  growth = max(growth, 45.0 / (t0 + A));
  vec2 px = gl_FragCoord.xy;
  float jitter = fract(texelFetch(uBlue, ivec2(px) & 63, 0).r + uFrame * 0.61803399);
  float t = t0 + growth * (t0 + A) * jitter;

  float mu = dot(rd, uCloudLightDir);
  // Phase double HG, trois ordres de diffusion approchés (atténuation et anisotropie réduites).
  vec3 ph = vec3(mix(hg(mu, 0.78), hg(mu, -0.22), 0.5), mix(hg(mu, 0.39), hg(mu, -0.11), 0.5), 1.0) * vec3(1.0, 0.62, 0.5);
  ph.x = min(ph.x, 2.6);
  vec3 sun = uCloudLightColor * uGain.x, sky = uAmbSky * uGain.y, gnd = (uAmbGround * 0.8 + uAmbSky * 0.32) * uGain.y;

  // La lumière maintes fois diffusée perd de sa saturation.
  vec3 sunSoft = mix(sun, vec3(dot(sun, vec3(0.3, 0.5, 0.2))), 0.45);

  float T = 1.0, wsum = 0.0, tsum = 0.0, front = t0, last = 0.0, step = 0.0;
  int inside = 0;                               // > 0 : pas fins, un nuage est proche
  bool hit = false;                             // la surface a été trouvée : pas courts, croissants en profondeur
  vec3 L = vec3(0.0);
  int steps = int(uSteps);
  for (int i = 0; i < STEPS; i++) {
    if (i >= steps || t >= t1 || T < 0.012) break;
    float ds = growth * (t + A);
    bool fine = inside > 0 && i < steps * 7 / 8;
    vec3 p = ro + rd * t;
    float h, k = cloudCoverage(p, h), d = 0.0;
    float foot = max(t * uPixel, step * 0.1), l1 = clamp(log2(foot / BASE_TEXEL), 0.0, 3.0), l2 = clamp(log2(foot / DETAIL_TEXEL) - 0.6, 0.0, 5.0);
    if (k > 0.0) d = cloudMargin(p, k, l1);
    if (d <= 0.0) { inside--; hit = false; last = fine ? ds * 0.5 : ds * 1.3; t += last; continue; }
    if (!fine && inside <= 0 && i < steps * 3 / 4) {   // première rencontre : revient en arrière puis affine
      inside = 3; t = max(t - ds * 0.85, front); last = 0.0; continue;
    }
    inside = 3;
    d = cloudErode(p, d, l2);
    if (d <= 0.01) { hit = false; last = fine ? ds * 0.3 : ds; t += last; front = max(front, t - last); continue; }
    if (!hit) {                                 // dichotomie : bourgeons nets malgré des pas longs
      float lo = max(t - last, front), hi = t;
      for (int j = 0; j < 3 && hi - lo > 12.0; j++) {
        float m = 0.5 * (lo + hi), hm; vec3 q = ro + rd * m; float km = cloudCoverage(q, hm), dm = km > 0.0 ? cloudMargin(q, km, l1) : 0.0;
        if (dm > 0.0) dm = cloudErode(q, dm, l2);
        if (dm > 0.01) { hi = m; d = dm; h = hm; } else lo = m;
      }
      t = hi; p = ro + rd * t; hit = true; step = max(22.0, foot);
    }
    ds = step; step = min(step * 1.6, growth * (t + A) * 0.6 + 60.0); last = ds;
    d *= 1.0 - smoothstep(0.72, 1.0, t / uMaxDist);
    front = t + ds * 0.5;
    if (d > 0.002) {
      float ext = d * uShape.z, seg = min(ds, t1 - t);
      float tau = sunDepth(p, fract(jitter * 7.0 + float(i) * 0.382));
      vec3 beer = vec3(exp(-tau), exp(-tau * 0.3), exp(-tau * 0.075));
      float powder = 1.0 - 0.8 * exp(-ext * 220.0 - tau * 2.0) * (0.5 - 0.5 * mu);
      float open = mix(mix(0.72, 0.4, max(uShape.x, uShape.y)), 1.0, smoothstep(0.0, 0.8, h)) * (1.0 - 0.3 * d * (1.0 - h));
      float ts = terrainShadow(p);
      vec3 e = beer * ph * vec3(ts, 0.4 + 0.6 * ts, 0.7 + 0.3 * ts) * powder;
      vec3 S = sun * e.x + mix(sun, sunSoft, 0.5) * e.y + sunSoft * e.z + mix(gnd, sky, smoothstep(0.0, 0.7, h)) * open;
      if (uBolt.w > 0.0) {
        float fd = distance(p, uBolt.xyz);
        S += vec3(0.72, 0.8, 1.0) * uBolt.w * (exp(-fd / 420.0) * 9.0 + exp(-fd / 1700.0) * 1.6);
      }
      float a = 1.0 - exp(-ext * seg);
      L += T * a * S; wsum += T * a; tsum += T * a * t;
      T *= 1.0 - a;
    }
    t += ds;
  }
  if (wsum < 1e-4) return;
  float alpha = T < 0.012 ? 1.0 : 1.0 - T;
  float tc = tsum / wsum;
  vec3 col = applyAtmos(L / wsum, ro + rd * tc) * alpha;
  outColor = vec4(col, alpha);
  outMeta.x = tc * 0.001;
}
`,ee=`
precision highp float; precision highp sampler2D;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outMeta;
in vec2 vUv;
uniform sampler2D uCurrent, uMeta, uHistory, uHistoryMeta;
uniform mat4 uPrevViewProj;
uniform float uBlend;
${R}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy), hi = textureSize(uCurrent, 0) - 1;
  vec4 c = texelFetch(uCurrent, ip, 0), meta = texelFetch(uMeta, ip, 0);
  outMeta = meta;
  vec4 m1 = c, m2 = c * c; float n = 1.0, near = c.a > 0.003 ? meta.x : 1e3;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue;
    ivec2 q = clamp(ip + ivec2(x, y), ivec2(0), hi);
    vec4 mq = texelFetch(uMeta, q, 0);
    if (abs(log2((mq.y + 0.01) / (meta.y + 0.01))) > 0.6) continue;   // autre plan de la scène
    vec4 s = texelFetch(uCurrent, q, 0);
    m1 += s; m2 += s * s; n += 1.0;
    if (s.a > 0.003) near = min(near, mq.x);
  }
  m1 /= n; m2 = sqrt(max(m2 / n - m1 * m1, 0.0));
  if (near > 900.0) near = meta.x;
  vec3 wp = cameraPosition + normalize(pixelRay(vUv)) * near * 1000.0;
  vec4 pc = uPrevViewProj * vec4(wp, 1.0);
  vec2 uv = pc.xy / pc.w * 0.5 + 0.5;
  float w = uBlend;
  if (pc.w <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) w = 0.0;
  if (w > 0.0) {
    float hs = texture(uHistoryMeta, uv).y;
    if (abs(log2((hs + 0.01) / (meta.y + 0.01))) > 0.6) w = 0.0;
  }
  // Sans historique valable : moyenne du voisinage, moins bruitée.
  if (w == 0.0) { outColor = mix(c, m1, 0.6); return; }
  vec4 h = clamp(texture(uHistory, uv), m1 - m2 * 1.5 - 0.004, m1 + m2 * 1.5 + 0.004);
  outColor = max(mix(c, h, w), 0.0);
}
`,te=`
precision highp float; precision highp sampler2D;
layout(location = 0) out vec4 outColor;
in vec2 vUv;
uniform sampler2D uCloud, uMeta, uDepth;
${L}
${R}
void main(){
  float scene = min(sceneDistance(uDepth, vUv, length(pixelRay(vUv))) * 0.001, 60.0);
  vec2 size = vec2(textureSize(uCloud, 0));
  vec2 q = vUv * size - 0.5; ivec2 b = ivec2(floor(q)); vec2 f = q - vec2(b);
  ivec2 hi = ivec2(size) - 1;
  float ref = log2(scene + 0.004);
  vec4 sum = vec4(0.0); float ws = 0.0, spread = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1), p = clamp(b + o, ivec2(0), hi);
    float e = abs(log2(texelFetch(uMeta, p, 0).y + 0.004) - ref);
    vec2 bw = mix(1.0 - f, f, vec2(o));
    float w = (bw.x * bw.y + 0.002) / (0.02 + e * e * 4.0);
    sum += texelFetch(uCloud, p, 0) * w; ws += w; spread = max(spread, e);
  }
  outColor = spread < 0.15 ? texture(uCloud, vUv) : sum / ws;
}
`,ne=`
uniform float uEnabled; uniform vec2 uUvScale;
varying vec2 vUv;
void main(){
  vUv = (position.xy * 0.5 + 0.5) * uUvScale;
  gl_Position = uEnabled > 0.5 ? vec4(position.xy, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`,B=`
precision highp float;
uniform sampler2D uCloud;
varying vec2 vUv;
void main(){
  gl_FragColor = texture2D(uCloud, vUv);
  if (gl_FragColor.a < 0.002) discard;
}
`,V=new w;function H(){let e=new x;return e.setAttribute(`position`,new g(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3)),e}var U=class{constructor(t,a,o){this.ctx=t,this.field=a,this.supported=!0,this.enabled=!1,this.frame=0,this.valid=!1,this.busy=!1,this.misses=0,this.scale=.33,this.lastBolt=0,this.keep=.9,this.size=new S,this.low=new S,this.lastPos=new w,this.prevViewProj=new u,this.viewProj=new u;let h=this.volume=new v(a.volume,64,64,64);h.format=l,h.type=b,h.wrapS=h.wrapT=h.wrapR=p,h.magFilter=r,h.minFilter=y,h.generateMipmaps=!0,h.unpackAlignment=1,h.needsUpdate=!0;let g=this.blue=new C(N(64),64,64,m,b);g.unpackAlignment=1,g.needsUpdate=!0;let x=this.ray={uRayC:{value:new w},uRayX:{value:new w},uRayY:{value:new w},uDepthParams:{value:new _},uUvScale:{value:new S(1,1)}},D=(e,t,r={})=>new n({glslVersion:f,vertexShader:I,fragmentShader:e,uniforms:t,defines:r,depthTest:!1,depthWrite:!1,blending:0,toneMapped:!1});this.march=D(z,{...e,...x,uMap:{value:o},uVolume:{value:h},uBlue:{value:g},uDepth:{value:null},uLayer:{value:new _},uShape:{value:new _},uDrift:{value:new S},uFrame:{value:0},uSteps:{value:40},uMaxDist:{value:42e3},uPixel:{value:.003},uBolt:{value:new _},uGain:{value:new S(.185,.37)}},{STEPS:40,LIGHT_STEPS:4}),this.temporal=D(ee,{...x,uCurrent:{value:null},uMeta:{value:null},uHistory:{value:null},uHistoryMeta:{value:null},uPrevViewProj:{value:this.prevViewProj},uBlend:{value:.88}}),this.resolve=D(te,{...x,uCloud:{value:null},uMeta:{value:null},uDepth:{value:null}}),this.passScene=new d,this.passMesh=new s(H(),this.march),this.passMesh.frustumCulled=!1,this.passScene.add(this.passMesh),this.passScene.matrixWorldAutoUpdate=!1;let O=e=>{let t=new T(4,4,{count:e,type:E,format:c,depthBuffer:!1,generateMipmaps:!1});for(let e of t.textures)e.minFilter=e.magFilter=r;return e>1&&(t.textures[1].minFilter=t.textures[1].magFilter=i),t};this.rtMarch=O(2),this.rtA=O(2),this.rtB=O(2),this.rtFull=O(1);let k=this.composite=new n({vertexShader:ne,fragmentShader:B,uniforms:{uCloud:{value:this.rtFull.texture},uEnabled:{value:0},uUvScale:x.uUvScale},transparent:!0,depthTest:!1,depthWrite:!1,toneMapped:!1,blending:5,blendSrc:201,blendDst:205,blendSrcAlpha:200,blendDstAlpha:201}),A=this.object=new s(H(),k);A.name=`nuages`,A.frustumCulled=!1,A.renderOrder=-900,A.visible=!1,A.onBeforeRender=(e,t,n)=>this.#t(e,n)}setQuality(e){let t=Math.max(16,e.cloudSteps||32);this.scale=e.cloudScale||.33;let n=this.march.defines,r=Math.round(t*1.25),i=t>=32?4:3;(n.STEPS!==r||n.LIGHT_STEPS!==i)&&(n.STEPS=r,n.LIGHT_STEPS=i,this.march.needsUpdate=!0),this.march.uniforms.uMaxDist.value=Math.min(45e3,(e.viewDistance||45e3)*.9),this.size.set(0,0)}setEnabled(e){this.enabled=e&&this.supported,this.object.visible=this.enabled,e||(this.valid=!1)}reset(){this.valid=!1}async compile(){let{renderer:e,camera:t}=this.ctx,n=e.getRenderTarget();for(let[n,r]of[[this.march,this.rtMarch],[this.temporal,this.rtA],[this.resolve,this.rtFull]]){this.passMesh.material=n,e.setRenderTarget(r);try{await e.compileAsync(this.passScene,t)}catch{}}e.setRenderTarget(n)}update(e){let t=this.march.uniforms,n=this.field;t.uLayer.value.set(n.base,n.top,n.cover,1/n.soft),t.uShape.value.set(n.type,n.tower,n.sigma,n.oy),t.uDrift.value.set(n.ox,n.oz),e&&e.level>.003&&e.t<2.5?t.uBolt.value.set(e.position.x,e.position.y,e.position.z,e.level):t.uBolt.value.w=0;let r=Math.abs(t.uBolt.value.w-this.lastBolt);this.lastBolt=t.uBolt.value.w,this.keep=.9*(1-.6*Math.min(1,r*8))}#e(e,t){if(this.size.x===e&&this.size.y===t)return;this.size.set(e,t);let n=Math.max(64,Math.round(e*this.scale)),r=Math.max(36,Math.round(t*this.scale));this.low.set(n,r),this.rtMarch.setSize(n,r),this.rtA.setSize(n,r),this.rtB.setSize(n,r),this.rtFull.setSize(e,t),this.valid=!1}#t(e,t){let n=this.composite.uniforms.uEnabled;if(n.value=0,!this.enabled||t!==this.ctx.camera||this.busy)return;let r=e.getRenderTarget(),i=r?.depthTexture;if(!i||r.samples>0){++this.misses>3&&(this.supported=!1);return}this.misses=0,this.#e(r.width,r.height);let a=t.matrixWorld.elements,o=t.projectionMatrix.elements,s=this.ray;V.set(-a[8],-a[9],-a[10]),s.uRayX.value.set(a[0],a[1],a[2]).divideScalar(o[0]),s.uRayY.value.set(a[4],a[5],a[6]).divideScalar(o[5]),s.uRayC.value.copy(V).addScaledVector(s.uRayX.value,o[8]).addScaledVector(s.uRayY.value,o[9]),s.uDepthParams.value.set(t.near,t.far,+!!e.capabilities.reversedDepthBuffer,0);let c=r.viewport;s.uUvScale.value.set(c.z/r.width,c.w/r.height),this.rtFull.viewport.copy(c),this.viewProj.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this.lastPos.distanceToSquared(t.position)>62500&&(this.valid=!1);let l=this.march.uniforms,u=this.temporal.uniforms,d=this.resolve.uniforms;l.uSteps.value=Math.max(12,Math.round(this.march.defines.STEPS*(this.ctx.quality.adapt?.clouds??1))),l.uDepth.value=i,d.uDepth.value=i,l.uFrame.value=this.frame=(this.frame+1)%1024,l.uPixel.value=2/o[5]/this.low.y,this.busy=!0;let f=e.autoClear,p=e.shadowMap.autoUpdate;e.autoClear=!1,e.shadowMap.autoUpdate=!1,this.#n(e,t,this.march,this.rtMarch),u.uCurrent.value=this.rtMarch.textures[0],u.uMeta.value=this.rtMarch.textures[1],u.uHistory.value=this.rtB.textures[0],u.uHistoryMeta.value=this.rtB.textures[1],u.uBlend.value=this.valid?this.keep:0,this.#n(e,t,this.temporal,this.rtA),d.uCloud.value=this.rtA.textures[0],d.uMeta.value=this.rtA.textures[1],this.#n(e,t,this.resolve,this.rtFull),e.setRenderTarget(r),e.autoClear=f,e.shadowMap.autoUpdate=p,this.busy=!1;let m=this.rtA;this.rtA=this.rtB,this.rtB=m,this.prevViewProj.copy(this.viewProj),this.lastPos.copy(t.position),this.valid=!0,n.value=1}#n(e,t,n,r){this.passMesh.material=n,e.setRenderTarget(r),e.render(this.passScene,t)}dispose(){for(let e of[this.rtMarch,this.rtA,this.rtB,this.rtFull,this.volume,this.blue,this.march,this.temporal,this.resolve,this.composite,this.object.geometry,this.passMesh.geometry])e.dispose()}},W=1500,G=620,K=13,q=1350,J=15,Y=90,X=e=>e<0?0:e>1?1:e,Z=(e,t,n)=>{let r=Math.imul(e,374761393)+Math.imul(t,668265263)+Math.imul(n,0x7fffffff);return(((r=Math.imul(r^r>>>13,0x4bf19f61))^r>>>16)>>>0)/4294967296},Q=class{constructor(r,i,c){this.ctx=r,this.field=i,this.enabled=!1,this.pos=new Float32Array(W*4),this.info=new Float32Array(W*4),this.wPos=new Float32Array(W*4),this.wInfo=new Float32Array(W*4),this.dist=new Float32Array(W),this.order=new Uint16Array(W),this.n=0,this.step=0,this.grid=0,this.originX=0,this.originZ=0,this.dx=0,this.dz=0,this.byDist=(e,t)=>this.dist[t]-this.dist[e];let l=this.geometry=new a;l.setAttribute(`position`,new g(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3)),l.setIndex([0,1,2,0,2,3]),this.aPos=new o(this.pos,4).setUsage(h),this.aInfo=new o(this.info,4).setUsage(h),l.setAttribute(`aPos`,this.aPos),l.setAttribute(`aInfo`,this.aInfo),l.instanceCount=0,this.uniforms={...e,uVolume:{value:c},uDrift:{value:new S},uBolt:{value:new _}},this.material=new n({uniforms:this.uniforms,transparent:!0,depthWrite:!1,blending:1,vertexShader:`
      attribute vec4 aPos, aInfo;
      uniform vec2 uDrift;
      varying vec2 vQ; varying vec4 vInfo; varying highp vec3 vC; varying float vR, vNear;
      varying vec3 vX, vY;
      void main(){
        vec3 c = aPos.xyz + vec3(uDrift.x, 0.0, uDrift.y);
        vec3 v = c - cameraPosition; float dist = length(v);
        vec3 f = v / dist;
        vec3 x = normalize(cross(f, abs(f.y) > 0.98 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0))), y = cross(x, f);
        vQ = position.xy; vInfo = aInfo; vC = c; vR = aPos.w; vX = x; vY = y;
        vNear = smoothstep(0.35, 1.15, dist / aPos.w);
        vec3 p = c + (x * position.x + y * position.y * 0.72) * aPos.w;
        gl_Position = vNear <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,fragmentShader:`
      precision highp float; precision highp sampler3D;
      ${t}
      uniform sampler3D uVolume; uniform vec4 uBolt;
      varying vec2 vQ; varying vec4 vInfo; varying highp vec3 vC; varying float vR, vNear;
      varying vec3 vX, vY;
      void main(){
        float r2 = dot(vQ, vQ);
        if (r2 > 1.0) discard;
        vec3 s = vec3(vQ.x, vQ.y * 0.8, vInfo.w * 7.3);
        float big = texture(uVolume, s * 0.21 + vInfo.w).r, fine = texture(uVolume, s * 0.55 + vInfo.w * 3.1).g;
        float body = (1.0 - sqrt(r2)) * 1.55 + (big - 0.62) * 0.75 - fine * 0.3;
        float a = smoothstep(0.0, 0.55, body) * vInfo.z * vNear;
        if (a < 0.004) discard;
        float nz = sqrt(1.0 - r2);
        vec3 n = normalize(vX * vQ.x + vY * vQ.y - cross(vX, vY) * -nz * 0.8 + (big - 0.5) * 0.7);
        vec3 d = normalize(vC - cameraPosition);
        float mu = dot(d, uCloudLightDir), lit = clamp(dot(n, uCloudLightDir) * 0.5 + 0.5, 0.0, 1.0);
        float edge = pow(max(mu, 0.0), 10.0) * (1.0 - a);
        float up = clamp(vInfo.y + vQ.y * 0.22, 0.0, 1.0);
        vec3 c = uCloudLightColor * (vInfo.x * (0.03 + 0.2 * lit * (0.72 + 0.28 * fine)) + edge * 0.35)
          + mix(uAmbGround * 0.24 + uAmbSky * 0.09, uAmbSky * 0.4, up);
        c += vec3(0.72, 0.8, 1.0) * uBolt.w * 2.5 * exp(-distance(vC, uBolt.xyz) / 1500.0);
        gl_FragColor = vec4(applyAtmos(c, vC), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});let u=this.object=new s(l,this.material);u.name=`nuages-imposteurs`,u.frustumCulled=!1,u.renderOrder=-900,u.visible=!1}setEnabled(e){e&&!this.enabled&&(this.enabled=!0,this.reset()),this.enabled=e,this.object.visible=e}reset(){if(this.enabled){for(this.#t();!this.#n(1e9););this.#i(),this.#t()}}update(e){let t=this.uniforms,n=this.field;t.uDrift.value.set(this.#e(n.ox-this.dx),this.#e(n.oz-this.dz)),e.level>.003&&e.t<2.5?t.uBolt.value.set(e.position.x,e.position.y,e.position.z,e.level):t.uBolt.value.w=0,this.#n(Y)&&(this.#i(),t.uDrift.value.set(this.#e(n.ox-this.dx),this.#e(n.oz-this.dz)),this.#t())}#e(e){return e>18432?e-36864:e<-18432?e+36864:e}#t(){let e=this.ctx.camera.position,t=this.field;this.n=0,this.step=0,this.grid=0,this.originX=e.x,this.originZ=e.z,this.sowX=t.ox,this.sowZ=t.oz}#n(e){for(;e-->0;){let e=this.grid?J:K,t=2*e+1;if(this.step>=t*t){if(this.grid)return!0;this.grid=1,this.step=0}else this.#r(this.step%t-e,Math.floor(this.step/t)-e),this.step++}return!1}#r(e,t){let n=this.field,r=this.grid===1,i=r?q:G,a=Math.floor((this.originX-this.sowX)/i)+e,o=Math.floor((this.originZ-this.sowZ)/i)+t,s=Z(a,o,1+this.grid),c=Z(a,o,5+this.grid),l=(a+s)*i+this.sowX,u=(o+c)*i+this.sowZ,d=l-this.originX,f=u-this.originZ,p=Math.sqrt(d*d+f*f),m=G*12,h=r?X((p-m*.72)/(m*.25))*X((q*J-p)/4e3):1-X((p-m*.75)/(m*.25));if(h<=0)return;let g=n.mapAt(l+n.ox-this.sowX,u+n.oz-this.sowZ,0),_=X((g-1+n.cover)/n.soft),v=Math.min(1,n.type*4+n.tower);if(_<.06+.1*(1-v))return;let y=n.mapAt(l+n.ox-this.sowX,u+n.oz-this.sowZ,1),b=n.top-n.base,x=n.topFraction(_,g,y)*b*.92,S=i*(.72+.4*_)*(.85+.3*s)*(.8+.2*v),C=Math.min(r?3:4,1+Math.floor(x/(S*.75))),w=this.ctx.atmos.uCloudLightDir?.value??this.ctx.env.sunDir;for(let e=0;e<C&&this.n<W;e++){let t=C>1?e/(C-1):.35,r=S*(1-.35*t),s=n.base+Math.min(r*.5,x*.5)+t*Math.max(0,x-r*.75);if(s<this.ctx.world.heightAt(l,u)-r*.3)continue;let c=l+(Z(a,o,11+e)-.5)*i*.7*t,d=u+(Z(a,o,23+e)-.5)*i*.7*t,f=0;for(let e=1;e<=2;e++){let t=r*e*.9,i=(s+w.y*t-n.base)/b;i<1&&(f+=n.coverAt(c+w.x*t+n.ox-this.sowX,d+w.z*t+n.oz-this.sowZ)*(1-i))}let p=this.n*4,m=this.wPos,g=this.wInfo;m[p]=c,m[p+1]=s,m[p+2]=d,m[p+3]=r,g[p]=Math.exp(-f*1.5),g[p+1]=(s-n.base)/b*.7+t*.3,g[p+2]=h*X(_*2.6)*.96,g[p+3]=Z(a,o,41+e),this.n++}}#i(){let e=this.ctx.camera.position,{dist:t,order:n,wPos:r,wInfo:i,pos:a,info:o,n:s}=this;for(let i=0;i<s;i++){let a=i*4,o=r[a]-e.x,s=r[a+1]-e.y,c=r[a+2]-e.z;t[i]=o*o+s*s+c*c,n[i]=i}n.subarray(0,s).sort(this.byDist);for(let e=0;e<s;e++){let t=e*4,s=n[e]*4;for(let e=0;e<4;e++)a[t+e]=r[s+e],o[t+e]=i[s+e]}this.dx=this.sowX,this.dz=this.sowZ,this.geometry.instanceCount=s,this.aPos.needsUpdate=this.aInfo.needsUpdate=!0}dispose(){this.geometry.dispose(),this.material.dispose()}},re=9800,ie=class{constructor(r,i){this.ctx=r,this.uniforms={...e,uMap:{value:i},uAmount:{value:.5},uDir:{value:new S(1,0)},uShift:{value:0}};let a=this.material=new n({uniforms:this.uniforms,transparent:!0,depthWrite:!1,blending:1,vertexShader:`
      varying highp vec3 vD;
      void main(){
        vec3 v = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
        vD = v * mat3(viewMatrix);
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position = vec4(position.xy, 0.0, 1.0);
        #else
          gl_Position = vec4(position.xy, 1.0, 1.0);
        #endif
      }`,fragmentShader:`
      precision highp float;
      ${t}
      uniform sampler2D uMap; uniform float uAmount, uShift; uniform vec2 uDir;
      varying highp vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        float far = (${re.toFixed(1)} - cameraPosition.y) / d.y;
        if (far < 0.0 || far > 90000.0) discard;
        highp vec3 vP = cameraPosition + d * far;
        vec2 q = vP.xz / ${D.toFixed(1)};
        vec2 s = vec2(dot(q, uDir) - uShift, dot(q, vec2(-uDir.y, uDir.x)));
        // bancs diffus, puis fibres très allongées dont la courbure suit un champ lent : aucune arête franche
        vec4 slow = texture2D(uMap, s * vec2(0.21, 0.34) + 0.11);
        float curl = slow.g - 0.5, bank = texture2D(uMap, s * vec2(0.23, 0.39) + 0.37 + curl * 0.07).r * 0.6 + slow.r * 0.4;
        float fray = texture2D(uMap, s * vec2(1.3, 2.9) + 0.29).r - 0.5;
        vec2 f = vec2(s.x * 0.2 + fray * 0.02, s.y + curl * 0.022 + 0.012 * sin(s.x * 9.0 + curl * 3.0) + fray * 0.007);
        float veil = texture2D(uMap, f * vec2(1.7, 1.9) + 0.53).g;
        float fib = texture2D(uMap, f * vec2(1.0, 5.3)).r * 0.42 + texture2D(uMap, f * vec2(1.4, 13.1) + 0.13).g * 0.33 + texture2D(uMap, f * vec2(2.1, 31.7) + 0.71).r * 0.25;
        float m = smoothstep(0.98 - uAmount * 0.75, 1.12, bank + 0.3 * veil);
        float a = m * (0.55 + 0.45 * smoothstep(0.15, 1.05, fib + 0.25 * (m - 0.5))) * (0.55 + 0.45 * veil);
        a *= smoothstep(0.03, 0.2, abs(d.y)) * 0.34;
        float mu = dot(d, uCloudLightDir);
        vec3 c = uCloudLightColor * (0.10 + 0.16 * pow(max(mu, 0.0), 8.0) + 0.05 * mu * mu) + uAmbSky * 0.30;
        gl_FragColor = vec4(applyAtmos(c, cameraPosition + d * min(far, 26000.0)), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),o=new x;o.setAttribute(`position`,new g(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));let c=this.object=new s(o,a);c.name=`cirrus`,c.frustumCulled=!1,c.renderOrder=-950}update(e){let{env:t}=this.ctx,n=this.uniforms;n.uAmount.value=t.cirrus??.4,n.uShift.value=(n.uShift.value+e*6e-4)%20,this.object.visible=n.uAmount.value>.02}align(e){let t=Math.hypot(e.x,e.z);t>.1&&this.uniforms.uDir.value.set(e.x/t,e.z/t)}dispose(){this.object.geometry.dispose(),this.material.dispose()}},$=420,ae=class{constructor(r,i){this.ctx=r,this.field=i,this.rng=M(31),this.n=0;let c=this.geometry=new a;c.setAttribute(`position`,new g(new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]),3)),c.setIndex([0,1,2,0,2,3]),this.a=new Float32Array($*4),this.b=new Float32Array($*4),this.aA=new o(this.a,4).setUsage(h),this.aB=new o(this.b,4).setUsage(h),c.setAttribute(`aA`,this.aA),c.setAttribute(`aB`,this.aB),c.instanceCount=0,this.uniforms={...e,uLevel:{value:0},uPx:{value:.002},uLayerY:{value:new S},uCloud:{value:null},uCloudMeta:{value:null},uScreen:{value:new w(1,1,0)},uUvScale:{value:new S(1,1)}},this.material=new n({uniforms:this.uniforms,transparent:!0,depthWrite:!1,side:2,blending:2,vertexShader:`
      attribute vec4 aA, aB; uniform float uPx;
      varying float vS, vB; varying highp vec3 vP;
      void main(){
        vec3 p = mix(aA.xyz, aB.xyz, position.y), d = normalize(aB.xyz - aA.xyz), v = p - cameraPosition;
        float w = max(aA.w * 3.2, length(v) * uPx * 3.0);
        p += normalize(cross(d, v)) * position.x * w + d * (position.y * 2.0 - 1.0) * w * 0.12;
        vS = position.x; vB = aB.w; vP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,fragmentShader:`
      precision highp float;
      ${t}
      uniform float uLevel; uniform vec2 uLayerY; uniform sampler2D uCloud, uCloudMeta; uniform vec3 uScreen; uniform vec2 uUvScale;
      varying float vS, vB; varying highp vec3 vP;
      void main(){
        float x = abs(vS), core = 1.0 - smoothstep(0.1, 0.34, x), halo = exp(-x * x * 7.0) * 0.16 * (1.0 - x);
        float inside = exp(-max(vP.y - uLayerY.x, 0.0) / 170.0);
        float vis = 1.0;
        if (uScreen.z > 0.5) {
          vec2 uv = gl_FragCoord.xy / uScreen.xy;
          float tc = texture2D(uCloudMeta, uv / uUvScale).x * 1000.0;
          if (tc < distance(vP, cameraPosition) - 250.0) vis = 1.0 - texture2D(uCloud, uv).a;
        }
        float a = (core * 14.0 + halo * 5.0) * vB * uLevel * inside * vis * (1.0 - atmosAmount(vP));
        gl_FragColor = vec4(mix(vec3(0.5, 0.62, 1.0), vec3(0.92, 0.95, 1.0), core) * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});let l=this.object=new s(c,this.material);l.name=`eclair`,l.frustumCulled=!1,l.renderOrder=-800,l.visible=!1,this.lastId=0}#e(e,t,n,r,i,a,o,s){if(this.n>=$)return;let c=this.n++*4,{a:l,b:u}=this;l[c]=e,l[c+1]=t,l[c+2]=n,l[c+3]=o,u[c]=r,u[c+1]=i,u[c+2]=a,u[c+3]=s}#t(e,t,n,r,i,a,o,s,c,l){let u=this.rng,d=0,f=0;for(let p=0;p<c;p++){let m=c-p,h=(r-e)/m,g=(i-t)/m,_=(a-n)/m,v=Math.hypot(h,g,_),y=p===c-1?0:v*.85;d=d*.35+(u()-.5)*y,f=f*.35+(u()-.5)*y;let b=e+h+d,x=t+g+(u()-.5)*y*.45,S=n+_+f;if(this.#e(e,t,n,b,x,S,o,s),l>0&&u()<.2&&p>1){let e=(c-p)*v*(.35+u()*.4),n=u()*6.283;this.#t(b,x,S,b+Math.cos(n)*e*.7,x+(i>t?1:-1)*e*.6,S+Math.sin(n)*e*.7,o*.55,s*.38,5+Math.floor(u()*9),l-1)}e=b,t=x,n=S}}#n(e){let t=this.rng,n=e.position;if(this.n=0,e.toGround)this.#t(n.x,n.y,n.z,n.x+(t()-.5)*900,e.ground,n.z+(t()-.5)*900,1.7,1,46,2);else{let e=t()*6.283,r=1500+t()*1800,i=this.field.base-40;this.#t(n.x-Math.cos(e)*r*.5,i+60,n.z-Math.sin(e)*r*.5,n.x+Math.cos(e)*r*.5,i-120,n.z+Math.sin(e)*r*.5,1.3,.8,46,2)}this.geometry.instanceCount=this.n,this.aA.needsUpdate=this.aB.needsUpdate=!0}update(e,t){e.id!==this.lastId&&(this.lastId=e.id,e.id&&this.#n(e));let n=e.t<1.6&&e.level>.01&&this.n>0,r=this.uniforms;if(this.object.visible=n,!n)return;let{camera:i,size:a}=this.ctx;r.uLevel.value=e.level,r.uPx.value=1/(i.projectionMatrix.elements[5]*a.h*a.dpr*.5),r.uLayerY.value.set(this.field.base,this.field.top),t?(r.uCloud.value=t.rtFull.texture,r.uCloudMeta.value=t.rtMarch.textures[1],r.uUvScale.value.copy(t.ray.uUvScale.value),r.uScreen.value.set(t.rtFull.width,t.rtFull.height,1)):r.uScreen.value.z=0}dispose(){this.geometry.dispose(),this.material.dispose()}},oe=class{constructor(e){this.ctx=e,this.mode=`none`}async init(){let{ctx:e}=this,t=this.weather=e.systems.weather;if(!t?.field.volume)throw Error(`météo indisponible`);this.volumetric=new U(e,t.field,t.mapTexture),this.sprites=new Q(e,t.field,this.volumetric.volume),this.cirrus=new ie(e,t.mapTexture),this.bolt=new ae(e,t.field),this.cirrus.align(e.env.wind),e.scene.add(this.volumetric.object,this.sprites.object,this.cirrus.object,this.bolt.object),e.bus.on(`quality`,()=>this.#e()),e.canvas.addEventListener(`webglcontextrestored`,()=>this.volumetric.reset()),this.#e(),this.mode===`volumetric`&&await this.volumetric.compile()}#e(){let e=this.ctx.quality;this.volumetric.supported=!0,this.volumetric.misses=0,this.volumetric.setQuality(e),this.#t(e.clouds===`volumetric`&&e.post?`volumetric`:`sprites`)}#t(e){e!==this.mode&&(this.mode=e,this.volumetric.setEnabled(e===`volumetric`),this.sprites.setEnabled(e===`sprites`))}reset(){this.volumetric.reset(),this.sprites.reset(),this.cirrus.align(this.ctx.env.wind)}update(e){this.mode===`volumetric`&&!this.volumetric.supported&&this.#t(`sprites`);let t=this.weather.flash,n=this.mode===`volumetric`;n?this.volumetric.update(t):this.sprites.update(t),this.cirrus.update(this.ctx.paused?0:e),this.bolt.update(t,n?this.volumetric:null)}dispose(){this.volumetric.dispose(),this.sprites.dispose(),this.cirrus.dispose(),this.bolt.dispose()}};export{oe as Clouds};