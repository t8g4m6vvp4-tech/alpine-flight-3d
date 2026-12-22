import{l as e,m as t,p as n}from"./index-B2eXqySr.js";import{$ as r,A as i,C as a,D as o,E as s,F as c,G as l,O as u,X as d,_ as f,a as p,ct as m,i as h,j as g,k as _,l as v,nt as y,p as b,st as x,u as ee}from"./three-CW-1cMLF.js";import{r as te}from"./postShaders-Dz04M7Lh.js";var S=e=>e<0?0:e>1?1:e,C=(e,t,n)=>{let r=S((n-e)/(t-e));return r*r*(3-2*r)},ne={clear:.5,cloudy:.66,rain:.93,fog:.97,storm:.95},w={rho:0,a:0,sigma:0,T:0};function re(e,t,n=0,r=!1){let i=ne[e.weatherId]??.55,a=.22*Math.exp(-(((t-e.cloudBase)/500)**2))*(.4+.6*(e.cloudCover||0)),o=i*(1-.45*C(e.cloudTop,e.cloudTop+2500,t))+a+(r?.1:0);return S(o+(1-o)*S(n*1.5))}function ie(t){return C(251.5,239.5,e(t,w).T)}function T(t,n,r){let i=101325*(e(r,w).T/288.15)**5.2559,a=Math.abs(n)*t.mass*9.81/t.wingArea;return w.T*.286*.8*a/i}var ae=e=>Math.max(.8,(1-e)*22),oe=(e,t,n,r)=>C(.75,1.7,T(e,t,n)/ae(r)),se=(e,t,n,r)=>C(1.3,2.9,3*T(e,t,n)/ae(r)),ce=(e,t)=>C(.93,.975,e)*(1-C(1,1.06,e))*C(.32,.78,t),le=(e,t,n)=>t<=0?0:e*(6+10*t)*(1+.55*S(n/11e3));function ue(e,t,n,r,i=0){let a=!e.propeller,o=S(1-t/(e.wingSpan*(a?1.25:.72)*(1+.5*i))),s=C(a?45:22,a?170:70,n);return o*o*Math.min(1,s+(a?.8:.5)*r*r)}var E=(e,t)=>e<=0?0:Math.floor(e+t());function D(e=7){let t=e>>>0;return()=>{t=t+0x6d2b79f5|0;let e=Math.imul(t^t>>>15,1|t);return(((e=e+Math.imul(e^e>>>7,61|e)^e)^e>>>14)>>>0)/4294967296}}function O(e,t,n,r){let i=new Float32Array(e*e),a=D(r),o=1,s=1e9,c=-1e9;for(let r=0;r<n;r++,t*=2,o*=.52){let n=new Float32Array(t*t);for(let e=0;e<n.length;e++)n[e]=a();for(let r=0;r<e;r++)for(let a=0;a<e;a++){let s=a/e*t,c=r/e*t,l=Math.floor(s),u=Math.floor(c),d=s-l,f=c-u;d=d*d*(3-2*d),f=f*f*(3-2*f);let p=(l+1)%t,m=(u+1)%t;i[r*e+a]+=o*((n[u*t+l]*(1-d)+n[u*t+p]*d)*(1-f)+(n[m*t+l]*(1-d)+n[m*t+p]*d)*f)}}for(let e of i)e<s&&(s=e),e>c&&(c=e);for(let e=0;e<i.length;e++)i[e]=(i[e]-s)/(c-s);return i}var de=(e,t,n)=>{let r=new b(e,t,t,l,y);return r.wrapS=r.wrapT=n,r.magFilter=i,r.minFilter=g,r.generateMipmaps=!0,r.needsUpdate=!0,r};function et(){let e=O(128,4,5,1),t=O(128,8,4,2),n=O(128,16,3,3),r=O(128,5,5,4),i=new Uint8Array(65536);for(let a=0;a<16384;a++)i[a*4]=e[a]*255,i[a*4+1]=t[a]*255,i[a*4+2]=n[a]*255,i[a*4+3]=(1-Math.abs(r[a]*2-1))*255;return de(i,128,d)}function tt(){let e=new Uint8Array(262144),t=new Float32Array(16384);for(let n=0;n<4;n++){let r=O(128,4,5,20+n),i=O(128,9,3,40+n),a=D(60+n),o=[];for(let e=0;e<9;e++){let e=a()*6.283,t=Math.sqrt(a())*.46;o.push([Math.cos(e)*t,Math.sin(e)*t,.26+a()*.24])}for(let e=0;e<128;e++)for(let n=0;n<128;n++){let a=e*128+n,s=(r[a]-.5)*.24,c=(n+.5)/128*2-1+s,l=(e+.5)/128*2-1+(i[a]-.5)*.2,u=0;for(let[e,t,n]of o){let r=1-((c-e)**2+(l-t)**2)/(n*n);r>0&&(u+=r*r)}let d=(n+.5)/128*2-1,f=(e+.5)/128*2-1,p=Math.max(0,1-(d*d+f*f));t[a]=Math.min(1,u*.75)*(.55+.6*r[a])*Math.min(1,p*3.2)}let s=(n&1)*128,c=(n>>1)*128,l=(e,n)=>t[Math.max(0,Math.min(127,n))*128+Math.max(0,Math.min(127,e))];for(let n=0;n<128;n++)for(let r=0;r<128;r++){let a=n*128+r,o=((n+c)*256+r+s)*4;e[o]=Math.min(255,t[a]*255),e[o+1]=i[a]*255,e[o+2]=Math.max(0,Math.min(255,128-(l(r+3,n)-l(r-3,n))*200)),e[o+3]=Math.max(0,Math.min(255,128-(l(r,n+3)-l(r,n-3))*200))}}return de(e,256,v)}var k=new b(new Uint8Array(4),1,1);k.needsUpdate=!0;var nt=class{constructor(e){this.ctx=e,this.time=1,this.dt=0,this.amount=1,this.random=D(1234),this.drift=new x,this.noise=et(),this.uniforms={...t,uFx:{value:1},uPass:{value:0},uPx:{value:.002},uDrift:{value:this.drift},uCloudInfo:{value:new m(1,1,0,0)},uCloudColor:{value:k},uCloudMeta:{value:k},uNoise:{value:this.noise},uFxDepth:{value:k},uDepthParams:{value:new m(.6,9e4,0,0)},uGlow:{value:1}}}get env(){return this.ctx.env}get world(){return this.ctx.world}material(e,t,n,{uniforms:i,...a}={}){return new r({name:e,vertexShader:t,fragmentShader:n,uniforms:{...this.uniforms,...i},transparent:!0,depthWrite:!1,premultipliedAlpha:!0,blending:5,blendSrc:201,blendDst:205,...a})}mesh(e,t,n,r){let i=new c(t,n);return i.name=`fx:`+e,i.frustumCulled=!1,i.matrixAutoUpdate=!1,i.renderOrder=r,i.visible=!1,i}advance(e){let{ctx:t,uniforms:n}=this;this.dt=e,this.time+=e,n.uFx.value=this.time,this.drift.addScaledVector(t.env.wind,e)}view(){let{ctx:e,uniforms:t}=this,n=e.size;t.uPx.value=1/(e.camera.projectionMatrix.elements[5]*n.h*n.dpr*.5),t.uGlow.value=1/Math.max(.5,e.env.exposure??1)}reset(){this.time=1,this.drift.set(0,0,0),this.uniforms.uFx.value=1}dispose(){this.noise.dispose()}},rt=48,A=class{constructor(e,t){this.capacity=e,this.stride=t*4,this.array=new Float32Array(e*this.stride),this.buffer=new u(this.array,this.stride,1).setUsage(f),this.pool=Array.from({length:rt},()=>({start:0,count:0})),this.used=0,this.full=!1,this.buffer.onUploadCallback=()=>{this.used=0,this.full=!1,this.buffer.updateRanges.length=0}}bind(e){for(let t=0;t<this.stride/4;t++)e.setAttribute(`i`+t,new _(this.buffer,4,t*4))}touch(e,t=1){let n=this.buffer,r=e*this.stride,i=t*this.stride;if(n.version++,this.full)return;let a=this.used?this.pool[this.used-1]:null;if(a&&r>=a.start&&r<=a.start+a.count){a.count=Math.max(a.count,r+i-a.start);return}if(this.used===rt){this.full=!0,n.updateRanges.length=0;return}let o=this.pool[this.used++];o.start=r,o.count=i,n.updateRanges.push(o)}clear(){this.array.fill(0),this.full=!0,this.buffer.updateRanges.length=0,this.buffer.version++}};function j(e){let t=new o,n=e?-1:0;return t.setAttribute(`position`,new p(new Float32Array([-1,n,0,1,n,0,1,1,0,-1,1,0]),3)),t.setIndex([0,1,2,0,2,3]),t.instanceCount=0,t}function it(){let e=new o,t=new h(2,2,2),n=Array.from(t.index.array),r=[];for(let e=0;e<n.length;e+=3)r.push(n[e],n[e+2],n[e+1]);return e.setAttribute(`position`,t.attributes.position),e.setIndex(n.concat(r)),e.instanceCount=0,e.setDrawRange(0,36),e}var M=`
precision highp float; precision highp int; precision highp sampler2D;
uniform highp float uFx, uPass, uPx;
uniform highp vec4 uCloudInfo;           // xy : fraction utile des cibles nuages, z : actif
uniform highp sampler2D uCloudColor, uCloudMeta, uNoise;
${n}
`,N=M+`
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
`,P=M+te+`
uniform highp sampler2D uFxDepth;
float sceneZ(){
  if (uPass < 0.5) return 1e6;
  float d = texelFetch(uFxDepth, ivec2(gl_FragCoord.xy), 0).r;
  return depthIsSky(d) ? 1e6 : -depthToViewZ(d);
}
float ign(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
float phase(float mu){ return 0.6 + 1.5 * pow(max(mu, 0.0), 6.0); }
`,F=(e,t,n=t)=>`
  gl_FragColor = vec4(${e}, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * (${t}), ${n});
`,at=N+`
attribute vec4 i0, i1, i2, i3, i4, i5;
varying vec2 vQ; varying vec2 vUv; // constants par quad ; pas de « flat » (WebKit 286297 : perte de contexte avant iOS 18.5)
varying vec4 vC; varying vec4 vK; varying vec4 vFog; varying vec3 vL; varying vec3 vSun; varying vec3 vAmb; varying float vZ;
void main(){
  float age = uFx - i3.x, s = age / max(i3.y, 1e-3);
  if (age < 0.0 || s >= 1.0 || i4.a <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float kind = i0.w, k = max(i2.w, 0.02), ek = exp(-k * age);
  vec3 p = i0.xyz + i2.xyz * age + (i1.xyz - i2.xyz) * ((1.0 - ek) / k), v = i2.xyz + (i1.xyz - i2.xyz) * ek;
  float rest = step(p.y, i5.y);                      // retombé au sol
  if (rest > 0.5 && kind != 4.0) { p.y = i5.y; v = vec3(0.0); }
  float grow = kind == 1.0 ? sqrt(s) : 1.0 - (1.0 - s) * (1.0 - s);
  float size = mix(i3.z, i3.w, grow);
  vec3 rel = p - cameraPosition; float dist = length(rel);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), F = -rel / max(dist, 1e-3);
  float a = i4.a, minS = dist * uPx * 0.7, w = max(size, minS), h = w;
  a *= size * size / (w * w);
  float ang = i1.w * 6.2832 + i5.z * age * (1.0 - rest);
  if (kind == 4.0) { R = vec3(1.0, 0.0, 0.0); U = vec3(0.0, 0.0, -1.0); }
  else if (i5.w > 0.0) {
    // aligné sur la vitesse apparente
    float sp = length(v); vec3 d = sp > 0.1 ? v / sp : vec3(0.0, 1.0, 0.0), sd = cross(d, F); float sl = length(sd);
    if (sl > 0.05) { U = d; R = sd / sl; ang = 0.0; h = w + sp * i5.w * sl; a *= mix(1.0, w / h, 0.55); }
  }
  float ca = cos(ang), sa = sin(ang);
  vec3 X = R * ca + U * sa, Y = U * ca - R * sa;
  gl_Position = fxClip(p + X * position.x * w + Y * position.y * h);
  vZ = -(viewMatrix * vec4(p, 1.0)).z;
  vQ = position.xy;
  float tile = floor(fract(i1.w * 7.13) * 4.0);
  vUv = (vec2(mod(tile, 2.0), floor(tile * 0.5)) + position.xy * 0.48 + 0.5) * 0.5;
  float fin = kind == 0.0 || kind == 4.0 ? smoothstep(0.0, 0.08, s) : 1.0;
  float fout = kind == 3.0 ? 1.0 - smoothstep(0.9, 1.0, s) : kind == 5.0 ? 1.0 - s * s : 1.0 - smoothstep(0.35, 1.0, s);
  float near = kind == 3.0 ? 1.0 : smoothstep(0.25 + size * 0.15, 1.6 + size * 1.4, dist);
  vK = vec4(kind, s, i1.w, i5.x);
  vC = vec4(i4.rgb, a * fin * fout * near * cloudVis(gl_Position, dist));
  vFog = atmosFog(p);
  vSun = uSunColor * terrainShadow(p) / 3.14159;
  vAmb = fxAmbient(0.6);
  vL = vec3(dot(uSunDir, X), dot(uSunDir, Y), kind == 4.0 ? uSunDir.y : dot(uSunDir, F));
}
`,ot=P+`
uniform sampler2D uPuff; uniform float uGlow;
varying vec2 vQ; varying vec2 vUv; // constants par quad ; pas de « flat » (WebKit 286297 : perte de contexte avant iOS 18.5)
varying vec4 vC; varying vec4 vK; varying vec4 vFog; varying vec3 vL; varying vec3 vSun; varying vec3 vAmb; varying float vZ;
void main(){
  float kind = floor(vK.x + 0.5), s = vK.y, r2 = dot(vQ, vQ), a = vC.a, o = 1.0;
  if (a < 0.002) discard;
  vec3 c = vC.rgb;
  float dz = sceneZ() - vZ;
  if (kind == 3.0) {                                 // éclat anguleux
    float an = atan(vQ.y, vQ.x), e = 0.62 + 0.3 * sin(an * 2.0 + vK.z * 40.0) * sin(an * 3.0 + vK.z * 91.0);
    if (r2 > e * e || dz < -0.4) discard;
    c = c * (vSun * (0.35 + 0.65 * max(vL.z, 0.0)) + vAmb) + vK.w * vec3(3.0, 0.9, 0.2) * (1.0 - s) * (1.0 - s);
    a = 1.0;
  } else if (kind == 5.0) {
    if (dz < 0.0) discard;
    float g = max(0.0, 1.0 - r2); a *= g * g; o = 0.0;
    c = mix(vec3(1.0, 0.75, 0.4), vec3(1.0, 0.28, 0.05), s) * vK.w * uGlow;
  } else if (kind == 2.0) {                          // eau, neige, poussière fine
    vec4 t = texture2D(uPuff, vUv);
    float d = max(0.0, 1.0 - r2); d *= d * mix(0.4, 1.5, t.g) * (0.45 + 0.9 * t.r);
    a *= clamp(d, 0.0, 1.0) * smoothstep(-0.1, 0.5, dz);
    c *= vSun * (0.65 + 0.35 * vL.z + 0.7 * pow(max(-vL.z, 0.0), 4.0)) + vAmb;
  } else {
    vec4 t = texture2D(uPuff, vUv);
    float er = s * (kind == 4.0 ? 0.75 : 0.5), d = smoothstep(er * (0.35 + 0.65 * t.g), er * (0.35 + 0.65 * t.g) + 0.75, t.r) * (1.0 - smoothstep(0.55, 1.0, r2 + (t.g - 0.5) * 0.3));
    float soft = kind == 4.0 ? step(-1.2, dz) : smoothstep(0.0, 1.0, dz / (0.35 + 0.25 * vZ * uPx * 40.0 + 0.6));
    a *= d * soft;
    if (kind == 1.0) {                               // feu : cœur clair, bords rougis puis suie
      float heat = clamp(t.r * 1.25 * (1.0 - s * 0.85) - t.g * 0.25 * s, 0.0, 1.0);
      vec3 f = mix(vec3(0.55, 0.05, 0.008), vec3(1.0, 0.3, 0.045), smoothstep(0.1, 0.5, heat));
      f = mix(f, vec3(1.0, 0.7, 0.3), smoothstep(0.5, 0.95, heat));
      c = c * (vSun * 0.5 + vAmb) + f * vK.w * uGlow * heat; o = 0.55 + 0.4 * s;
    } else {
      vec3 n = vec3((t.ba - 0.5) * 2.4 + vQ * 0.55, 0.75);
      float lit = kind == 4.0 ? max(vL.z, 0.0) : clamp(dot(normalize(n), vL) * 0.5 + 0.5, 0.0, 1.0);
      c *= vSun * (0.18 + 0.95 * lit * lit + 0.6 * pow(max(-vL.z, 0.0), 5.0) * (1.0 - t.r)) + vAmb * (0.75 + 0.25 * t.r);
      c += vK.w * vec3(1.0, 0.32, 0.06) * uGlow * pow(1.0 - s, 9.0) * t.r;
    }
  }
  if (a < 0.002) discard;
  c = c * vFog.a + (o > 0.0 ? vFog.rgb : vec3(0.0));
  ${F(`c`,`a`,`a * o`)}
}
`,I=2600,L={smoke:0,fire:1,spray:2,chunk:3,foam:4,spark:5},st=class{constructor(){this.x=this.y=this.z=0,this.clear()}clear(){this.kind=0,this.vx=this.vy=this.vz=0,this.tx=this.ty=this.tz=0,this.drag=1,this.s0=.3,this.s1=2,this.life=1,this.age=0,this.r=this.g=this.b=.8,this.a=.5,this.glow=0,this.ground=-1e5,this.spin=0,this.stretch=0}},ct=class{constructor(e){this.k=e,this.p=new st,this.next=0,this.until=0,this.limit=I,this.high=0,this.data=new A(I,6),this.geometry=j(!0),this.data.bind(this.geometry),this.puff=tt(),this.material=e.material(`fx-particules`,at,ot,{uniforms:{uPuff:{value:this.puff}}}),this.mesh=e.mesh(`particules`,this.geometry,this.material,20)}setAmount(e){this.limit=Math.min(I,Math.round(2e3*e)),this.reset()}seed(e){let t=this.p;return t.clear(),t.kind=e,t}emit(){let{p:e,k:t}=this,n=this.data.array,r=this.next,i=r*24,a=t.time-e.age,o=t.random;n[i]=e.x,n[i+1]=e.y,n[i+2]=e.z,n[i+3]=e.kind,n[i+4]=e.vx,n[i+5]=e.vy,n[i+6]=e.vz,n[i+7]=o(),n[i+8]=e.tx,n[i+9]=e.ty,n[i+10]=e.tz,n[i+11]=e.drag,n[i+12]=a,n[i+13]=e.life,n[i+14]=e.s0,n[i+15]=e.s1,n[i+16]=e.r,n[i+17]=e.g,n[i+18]=e.b,n[i+19]=e.a,n[i+20]=e.glow,n[i+21]=e.ground,n[i+22]=e.spin,n[i+23]=e.stretch,this.data.touch(r),this.next=(r+1)%this.limit,r>=this.high&&(this.high=r+1),a+e.life>this.until&&(this.until=a+e.life)}update(){let e=this.k.time<this.until;this.mesh.visible=e,e||(this.next=0,this.high=0),this.geometry.instanceCount=this.high}reset(){this.data.clear(),this.next=this.high=0,this.until=0,this.mesh.visible=!1,this.geometry.instanceCount=0}dispose(){this.geometry.dispose(),this.material.dispose(),this.puff.dispose()}},lt=N+`
uniform vec3 uDrift;
attribute vec4 i0, i1, i2, i3, i4, i5, i6;
varying vec4 vC; varying vec4 vT; varying vec4 vFog; varying vec3 vL; varying vec3 vSun; varying vec3 vAmb; varying float vZ, vD;
void main(){
  float y = position.y, t = mix(i0.w, i1.w, y), age = uFx - t, s = age / max(i4.w, 1e-3);
  if ((uFx - i1.w) >= i4.w || (i2.w + i3.w) <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float u = mix(i5.x, i5.y, y), w = mix(i5.z, i5.w, 1.0 - exp(-3.2 * max(s, 0.0))), sd = i6.w * 40.0;
  vec3 p = mix(i0.xyz, i1.xyz, y), d = normalize(mix(i2.xyz, i3.xyz, y));
  bool flatW = i6.z > 1.5; if (!flatW) p += uDrift;     // l'écume reste à la surface de l'eau
  // instabilité de sillage : ondulation croissante, continue le long du ruban
  float wob = i6.y * w * min(s * 2.5, 1.0), q = u / max(i5.w, 0.3);
  p += wob * vec3(sin(q * 0.41 + sd), sin(q * 0.33 + sd * 1.7) * 0.7, sin(q * 0.37 + sd * 2.3));
  vec3 rel = p - cameraPosition; float dist = length(rel); vec3 F = rel / max(dist, 1e-3), side = cross(d, flatW ? vec3(0.0, -1.0, 0.0) : F); float sl = length(side);
  side /= max(sl, 1e-3);
  float wide = max(w, dist * uPx * 0.9);
  gl_Position = fxClip(p + side * position.x * wide);
  vZ = -(viewMatrix * vec4(p, 1.0)).z;
  float a = mix(i2.w, i3.w, y) * smoothstep(0.0, max(i6.x, 1e-3), age) * (1.0 - smoothstep(0.3, 1.0, s)) * (w / wide);
  a *= smoothstep(0.6, 6.0 + w, dist) * (flatW ? 1.0 : smoothstep(0.0, 0.12, sl)) * cloudVis(gl_Position, dist);
  vC = vec4(i4.rgb, a); vT = vec4(position.x, u / (i5.w * 3.0 + 0.4) + i6.w * 7.0, s, i6.z);
  vFog = atmosFog(p); vSun = uSunColor * terrainShadow(p) / 3.14159; vAmb = fxAmbient(0.55);
  vD = mix(0.9, mix(2.4, 1.0, smoothstep(0.0, 0.35, s)), min(i6.z, 1.0));      // dilution : plus large, donc plus transparent
  if (flatW) sl = 1.0;
  vL = vec3(dot(uSunDir, side), -dot(uSunDir, F), sl);
}
`,ut=P+`
varying vec4 vC; varying vec4 vT; varying vec4 vFog; varying vec3 vL; varying vec3 vSun; varying vec3 vAmb; varying float vZ, vD;
void main(){
  float x = vT.x, c2 = 1.0 - x * x;
  if (vC.a < 0.002 || c2 <= 0.0) discard;
  vec4 n = texture2D(uNoise, vec2(vT.y, x * 0.22 + vT.w * 3.1)), m = texture2D(uNoise, vec2(vT.y * 3.3, x * 0.55 + 0.37));
  float chord = sqrt(c2), tex = vT.w > 0.0 ? 1.0 : 0.25, puff = n.r * 0.65 + m.g * 0.35;
  float d = chord * mix(1.0, smoothstep(0.22 + 0.36 * vT.z, 0.86, puff + 0.4 * chord - 0.1) * 1.4, tex);
  if (vT.w > 1.5) {                                  // écume : bords bouillonnants, déchirée en vieillissant
    vec4 f = texture2D(uNoise, vec2(vT.y * 5.0, x * 0.9 + 0.2));
    d = smoothstep(0.52 + 0.3 * vT.z, 1.0, n.r * 0.4 + f.g * 0.45 + m.b * 0.4 + 0.12 * c2) * smoothstep(0.0, 0.7, c2) * 0.8;
  }
  float a = 1.0 - exp(-d * vC.a * vD);
  float dz = sceneZ() - vZ; a *= vT.w > 1.5 ? step(-1.5, dz) : smoothstep(0.0, 1.0, dz / 1.2 + 0.05);
  if (a < 0.002) discard;
  float nx = x + (m.r - 0.5) * 0.9 * tex, lit = clamp((nx * vL.x + sqrt(max(0.0, 1.0 - nx * nx)) * vL.y) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = vC.rgb * (vSun * (0.25 + 0.85 * lit + 0.9 * pow(max(-vL.y, 0.0), 5.0) * (1.0 - a)) + vAmb * (0.8 + 0.2 * puff));
  c = c * vFog.a + vFog.rgb;
  ${F(`c`,`a`)}
}
`,R=1500,dt=460,z={contrail:{step:24,life:75,w0:.35,w1:8,fade:.16,wobble:.35,texture:1,r:.93,g:.95,b:.98,ring:0},vortex:{step:4,life:.8,w0:.03,w1:.13,fade:0,wobble:.5,texture:0,r:.93,g:.95,b:.98,ring:1},smoke:{step:4.5,life:26,w0:.28,w1:5.4,fade:0,wobble:.4,texture:1,r:.9,g:.9,b:.9,ring:0},wake:{step:5,life:9,w0:.5,w1:2.4,fade:.05,wobble:.12,texture:2,r:.86,g:.9,b:.92,ring:1,still:!0}},en=class{constructor(e){this.k=e,this.data=new A(1960,7),this.heads=[0,0],this.base=[0,R],this.size=[R,dt],this.until=0,this.serial=0,this.geometry=j(!1),this.data.bind(this.geometry),this.geometry.instanceCount=1960,this.material=e.material(`fx-rubans`,lt,ut,{side:2,forceSinglePass:!0}),this.mesh=e.mesh(`rubans`,this.geometry,this.material,18)}slot(e){let t=this.base[e]+this.heads[e];return this.heads[e]=(this.heads[e]+1)%this.size[e],t}trail(e){return new tn(this,e)}update(){this.mesh.visible=this.k.time<this.until}reset(){this.data.clear(),this.heads[0]=this.heads[1]=0,this.until=0,this.serial++,this.mesh.visible=!1}dispose(){this.geometry.dispose(),this.material.dispose()}},tn=class{constructor(e,t){this.rb=e,this.st=t,this.slot=-1,this.serial=0,this.u=0,this.seed=e.k.random(),this.ax=this.ay=this.az=0,this.at=0,this.dx=0,this.dy=0,this.dz=1,this.r=t.r,this.g=t.g,this.b=t.b}setColor(e){this.r=e.r,this.g=e.g,this.b=e.b}push(e,t,n,r,i,a,o){let s=this.rb,c=s.k,l=c.drift,u=s.data.array;if(this.serial!==s.serial&&(this.slot=-1,this.serial=s.serial),!(this.slot<0&&o<=.01)){if(this.st.still||(e-=l.x,t-=l.y,n-=l.z),this.slot>=0){let l=e-this.ax,d=t-this.ay,f=n-this.az,p=Math.sqrt(l*l+d*d+f*f);if(p>600){this.slot=-1;return}let m=this.slot*28,h=o<=.01;if(u[m+4]=e,u[m+5]=t,u[m+6]=n,u[m+7]=c.time,u[m+12]=r,u[m+13]=i,u[m+14]=a,u[m+15]=h?0:o,u[m+21]=this.u+p,s.data.touch(this.slot),h){this.slot=-1;return}let g=r*this.dx+i*this.dy+a*this.dz;if(p<this.st.step&&(g>.9985||p<this.st.step*.2))return;this.u+=p}this.#e(e,t,n,r,i,a,o,u)}}#e(e,t,n,r,i,a,o,s){let c=this.rb,l=this.st,u=c.k,d=this.slot=c.slot(l.ring),f=d*28;this.ax=e,this.ay=t,this.az=n,this.dx=r,this.dy=i,this.dz=a,s[f]=s[f+4]=e,s[f+1]=s[f+5]=t,s[f+2]=s[f+6]=n,s[f+3]=s[f+7]=u.time,s[f+8]=s[f+12]=r,s[f+9]=s[f+13]=i,s[f+10]=s[f+14]=a,s[f+11]=s[f+15]=o,s[f+16]=this.r,s[f+17]=this.g,s[f+18]=this.b,s[f+19]=l.life,s[f+20]=s[f+21]=this.u,s[f+22]=l.w0,s[f+23]=l.w1,s[f+24]=l.fade,s[f+25]=l.wobble,s[f+26]=l.texture,s[f+27]=this.seed,c.data.touch(d),c.until=Math.max(c.until,u.time+l.life)}},nn=N+`
attribute vec4 i0, i1, i2, i3, i4;
varying vec3 vLocal; varying float vZ;
varying vec3 vRo; varying vec4 vHalf; varying vec4 vA; varying vec4 vB; varying vec4 vFog; varying vec3 vSun; varying vec3 vAmb; varying float vKind; varying float vMu;
vec3 rot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  if (i2.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 l = position * i2.xyz, rel = i0.xyz - cameraPosition, p = rot(i1, l) + i0.xyz;
  gl_Position = fxClip(p); vZ = gl_Position.w;
  vLocal = l; vRo = rot(vec4(-i1.xyz, i1.w), -rel); vHalf = i2; vA = i3; vB = i4; vKind = i0.w;
  vFog = atmosFog(i0.xyz); vFog.a *= cloudVis(fxClip(i0.xyz), length(rel));
  vSun = uSunColor * terrainShadow(i0.xyz) / 3.14159; vAmb = fxAmbient(0.6);
  vMu = dot(normalize(rel), uSunDir);
}
`,rn=P+`
uniform float uGlow;
varying vec3 vLocal; varying float vZ;
varying vec3 vRo; varying vec4 vHalf; varying vec4 vA; varying vec4 vB; varying vec4 vFog; varying vec3 vSun; varying vec3 vAmb; varying float vKind; varying float vMu;

// rgb = lumière émise par mètre
vec3 flame(vec3 p){
  float r0 = vA.x, L = vA.y, ab = vA.z, z = p.z - vB.x, s = z / L, rho = length(p.xy) / r0;
  if (s < 0.0 || s > 1.0) return vec3(0.0);
  float ang = atan(p.y, p.x) / 6.2832;
  float n = texture2D(uNoise, vec2(ang * 2.0 + vA.w, z / (r0 * 14.0) - uFx * 7.0)).r - 0.5, n2 = texture2D(uNoise, vec2(ang + z * 0.13, z / (r0 * 5.0) - uFx * 11.0)).b - 0.5;
  float flick = n * (0.25 + 1.1 * s) + n2 * 0.35 * s;
  float R = 0.9 * (1.0 - 0.72 * pow(s, 1.25)) + flick * 0.45;                      // enveloppe extérieure
  float sheath = (1.0 - smoothstep(R * 0.35, R, rho)) * exp(-s * 1.5) * (1.0 - smoothstep(0.7, 1.0, s));
  // disques de Mach : cellules de choc régulières, amorties vers l'aval
  float cell = z / (r0 * 2.05) - 0.42, f = fract(cell) - 0.5, tri = abs(f) * 2.0;
  float rc = 0.62 * (1.0 - 0.45 * s) * (0.12 + 0.88 * tri);
  float cone = exp(-pow(rho / max(rc, 0.05), 2.0) * 1.3) * (0.18 + 0.82 * tri) * step(0.0, cell);
  float disc = exp(-pow(f / 0.075, 2.0) - pow(rho / 0.34, 2.0)) * step(-0.05, cell);
  float damp = exp(-s * 3.4) * (1.0 - smoothstep(0.4, 0.75, s));
  vec3 hot = mix(vec3(0.24, 0.26, 1.0), vec3(1.0, 0.36, 0.09), smoothstep(0.02, 0.5, s + flick * 0.12));
  vec3 c = hot * sheath * 1.5;
  c += mix(vec3(0.55, 0.42, 1.0), vec3(1.0, 0.5, 0.2), smoothstep(0.0, 0.45, s)) * cone * damp * 4.6 * ab;
  c += vec3(1.0, 0.78, 0.55) * disc * damp * 14.0 * ab;
  c += vec3(0.5, 0.55, 1.0) * exp(-pow(rho / 0.7, 4.0) - s * 26.0) * 5.0;           // bouche de tuyère
  return c * (1.0 + n2 * 0.5) / r0;
}

float wing(vec3 p){
  float ax = abs(p.x) / vHalf.x, le = mix(vA.x, vA.y, ax), ch = mix(vA.z, vA.w, ax), z = p.z + vB.y, c = (z - le) / ch, y = p.y + vHalf.y - 0.05;
  if (c < 0.0 || y < 0.0) return 0.0;
  vec2 q = vec2(p.x * 0.11, z * 0.045 - uFx * vB.z);
  float n = texture2D(uNoise, q).r, m = texture2D(uNoise, q * 2.7 + 0.31).g, th = vB.x * (0.18 + 0.75 * c) * (1.0 - 0.55 * ax) * (0.55 + 0.9 * n);
  float env = smoothstep(0.02, 0.3, c) * (1.0 - smoothstep(0.75, 1.35, c + 0.5 * (m - 0.5))) * smoothstep(vB.w * 0.5, vB.w * 1.4, ax) * (1.0 - smoothstep(0.8, 1.0, ax));
  float h = y / max(th, 0.02);
  float f = texture2D(uNoise, q * vec2(6.5, 4.0) + 0.7).b, d = env * exp(-h * h * 1.6) * (0.25 + 0.75 * m + 0.55 * (f - 0.5));
  return max(0.0, d - 0.1 - (1.0 - vHalf.w) * 0.5) * 2.3;
}

float shock(vec3 p){
  float s = (p.z + vHalf.z) / (2.0 * vHalf.z), r = length(p.xy * vec2(1.0, 1.12)), a = atan(p.y, p.x) / 6.2832;
  float n = texture2D(uNoise, vec2(a * 2.0 + vB.x, s * 0.35 - uFx * 0.9)).r - 0.5, m = texture2D(uNoise, vec2(a * 5.0, s * 0.8 - uFx * 2.1)).g - 0.5;
  float R = mix(vA.x, vA.y, pow(clamp(s, 0.0, 1.0), 0.62)) * (1.0 + 0.05 * n), w = mix(0.1, 0.3, s) * (1.0 + vB.y);
  float shell = exp(-pow((r - R) / w, 2.0)), fill = (1.0 - smoothstep(R * 0.55, R, r)) * 0.07;
  float end = 1.0 - smoothstep(0.72, 0.97, s + 0.16 * n + 0.08 * m);
  return (shell + fill) * smoothstep(0.02, 0.35, s) * end * max(0.0, 0.7 + 1.5 * n + 0.8 * m) * (0.35 + 0.65 * s);
}

void main(){
  if (uGlow <= 0.0) discard;
  vec3 rd = vLocal - vRo, inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-5);
  vec3 a = (-vHalf.xyz - vRo) * inv, b = (vHalf.xyz - vRo) * inv, lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.0), t1 = min(min(hi.x, min(hi.y, hi.z)), sceneZ() / vZ);
  if (t1 <= t0) discard;
  float len = length(rd), L = (t1 - t0) * len;
  if (vKind > 2.5) {                                // faisceau de phare : diffusion par l'air chargé
    float acc = 0.0;
    for (int i = 0; i < 8; i++) {
      vec3 p = vRo + rd * mix(t0, t1, (float(i) + ign()) / 8.0); float z = vHalf.z - p.z, q = length(p.xy) / (0.12 + z * vA.x);
      acc += exp(-q * q * 2.2) / (0.12 + z * vA.x) * exp(-z * vA.z) * smoothstep(0.0, 0.6, z) * (1.0 - smoothstep(0.6, 1.0, z / vA.y));
    }
    vec3 c = vec3(1.0, 0.9, 0.7) * uGlow * acc / 8.0 * L * vHalf.w * vFog.a;
    ${F(`c`,`1.0`,`0.0`)}
    return;
  }
  const int N = 18;
  float st = (t1 - t0) / float(N), t = t0 + st * ign(), ds = L / float(N);
  if (vKind < 0.5) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < N; i++, t += st) c += flame(vRo + rd * t);
    c *= ds * vHalf.w * uGlow * vFog.a;
    ${F(`c`,`1.0`,`0.0`)}
    return;
  }
  float d = 0.0;
  for (int i = 0; i < N; i++, t += st) { vec3 p = vRo + rd * t; d += vKind < 1.5 ? wing(p) : shock(p); }
  float al = 1.0 - exp(-max(d, 0.0) * ds * (vKind < 1.5 ? 1.0 : vHalf.w * 0.95));
  if (al < 0.003) discard;
  al *= 0.82;
  vec3 c = vec3(0.95) * (vSun * phase(vMu) + vAmb);
  c = c * vFog.a + vFog.rgb;
  ${F(`c`,`al`)}
}
`,an=56,on=class{constructor(e){this.k=e,this.n=0,this.data=new A(an,5),this.geometry=it(),this.data.bind(this.geometry),this.material=e.material(`fx-volumes`,nn,rn),this.mesh=e.mesh(`volumes`,this.geometry,this.material,22)}begin(){this.n=0}add(e,t,n,r,i,a,o,s,c,l,u,d=0,f=0,p=0,m=0){if(this.n>=an)return;let h=this.data.array,g=this.n++*20;h[g]=t.x,h[g+1]=t.y,h[g+2]=t.z,h[g+3]=e,h[g+4]=n.x,h[g+5]=n.y,h[g+6]=n.z,h[g+7]=n.w,h[g+8]=r,h[g+9]=i,h[g+10]=a,h[g+11]=o,h[g+12]=s,h[g+13]=c,h[g+14]=l,h[g+15]=u,h[g+16]=d,h[g+17]=f,h[g+18]=p,h[g+19]=m}end(){this.mesh.visible=this.n>0,this.geometry.instanceCount=this.n,this.n&&this.data.touch(0,this.n)}setPass(e){this.geometry.setDrawRange(e?36:0,36)}reset(){this.n=0,this.mesh.visible=!1}dispose(){this.geometry.dispose(),this.material.dispose()}},sn=N+`
attribute vec4 i0, i1, i2, i3;
varying vec3 vRel; varying float vZ;
varying vec4 vPos; varying vec4 vDir; varying vec4 vCol; varying vec3 vGround; varying vec3 vBase;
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
`,cn=P+`
varying vec3 vRel; varying float vZ;
varying vec4 vPos; varying vec4 vDir; varying vec4 vCol; varying vec3 vGround; varying vec3 vBase;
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
`,B=16,ln=class{constructor(e){this.k=e,this.n=0,this.data=new A(B,4),this.geometry=it(),this.data.bind(this.geometry),this.material=e.material(`fx-lueurs`,sn,cn,{blendSrc:208,blendDst:201,blendSrcAlpha:200,blendDstAlpha:201,side:0}),this.mesh=e.mesh(`lueurs`,this.geometry,this.material,10),this.level=1}begin(){this.n=0;let e=this.k.uniforms.uSunColor.value,t=this.k.uniforms.uAmbSky.value;this.level=(t.r+t.g+t.b)*.13+(e.r+e.g+e.b)*.15+.004}visible(e){return e>this.level*.03}add(e,t,n,r,i,a,o,s,c,l,u,d,f,p){if(this.n>=B||!this.visible(Math.max(c,l,u)))return;let m=this.data.array,h=this.n++*16;m[h]=t,m[h+1]=n,m[h+2]=r,m[h+3]=e,m[h+4]=i,m[h+5]=a,m[h+6]=o,m[h+7]=s,m[h+8]=c,m[h+9]=l,m[h+10]=u,m[h+11]=d,m[h+12]=f.x,m[h+13]=f.y,m[h+14]=f.z,m[h+15]=p}end(){this.mesh.visible=this.n>0,this.geometry.instanceCount=this.n,this.n&&this.data.touch(0,this.n)}setPass(e){this.geometry.setDrawRange(e?36:0,36)}reset(){this.n=0,this.mesh.visible=!1}dispose(){this.geometry.dispose(),this.material.dispose()}},V=480,H=420,un=N+`
uniform float uHead;
attribute vec4 i0, i1, i2, i3;
varying vec3 vQ; varying float vSpot; varying vec3 vLight; varying vec4 vFog; varying vec2 vW;
void main(){
  float age = uFx - i3.x, y = position.y;
  if (i2.w <= 0.0 || age > ${H.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 d = i1.xyz - i0.xyz; float len = max(length(d), 1e-3); d /= len;
  vec3 s = normalize(cross(d, i2.xyz));
  vec3 p = mix(i0.xyz, i1.xyz, y) + s * position.x * i2.w + d * (y * 2.0 - 1.0) * (i3.y > 0.5 ? 0.0 : 0.04);
  vec3 v = cameraPosition - p; float dist = length(v);
  p += i2.xyz * 0.025;
  gl_Position = fxClip(p + v * min(0.012, 0.6 / dist));   // même pixel, devant le revêtement
  float room = mod(i3.w - uHead + ${V.toFixed(1)}, ${V.toFixed(1)});   // les plus anciens s'effacent avant d'être réécrits
  float a = mix(i0.w, i1.w, y) * (1.0 - smoothstep(${(H*.7).toFixed(1)}, ${H.toFixed(1)}, age)) * smoothstep(0.0, 40.0, room) * (1.0 - smoothstep(900.0, 1800.0, dist));
  vQ = vec3(position.x, y * 2.0 - 1.0, a); vSpot = i3.y; vW = p.xz;
  vLight = i3.z * (uSunColor * sunVisibility(p) * max(dot(i2.xyz, uSunDir), 0.0) / 3.14159 + fxAmbient(1.0));
  vFog = atmosFog(p);
}`,dn=M+`
varying vec3 vQ; varying float vSpot; varying vec3 vLight; varying vec4 vFog; varying vec2 vW;
void main(){
  vec4 n = texture2D(uNoise, vW * 0.35), m = texture2D(uNoise, vW * 0.09);
  float a = vSpot > 0.5
    ? 1.0 - smoothstep(0.25, 1.0, length(vQ.xy) + (n.r - 0.5) * 0.5 + (m.g - 0.5) * 0.5)
    : (1.0 - smoothstep(0.7, 1.0, abs(vQ.x))) * (0.72 + 0.28 * cos(vQ.x * 9.0)) * (0.6 + 0.6 * n.b);
  a *= vQ.z;
  if (a < 0.004) discard;
  vec3 c = vLight * vFog.a + vFog.rgb;
  ${F(`c`,`a`)}
}`,er=class{constructor(e){this.k=e,this.next=0,this.until=0,this.high=0,this.data=new A(V,4),this.geometry=j(!1),this.data.bind(this.geometry),this.uHead={value:0},this.material=e.material(`fx-traces`,un,dn,{uniforms:{uHead:this.uHead},side:2,forceSinglePass:!0,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),this.mesh=e.mesh(`traces`,this.geometry,this.material,-3)}add(e,t,n,r,i,a,o,s,c,l,u,d){let f=this.next,p=this.data.array,m=f*16;return this.next=(f+1)%V,this.uHead.value=this.next,p[m]=e,p[m+1]=t,p[m+2]=n,p[m+3]=c,p[m+4]=r,p[m+5]=i,p[m+6]=a,p[m+7]=l,p[m+8]=o.x,p[m+9]=o.y,p[m+10]=o.z,p[m+11]=s,p[m+12]=this.k.time,p[m+13]=+!!u,p[m+14]=d,p[m+15]=f,this.data.touch(f),this.until=this.k.time+H,f>=this.high&&(this.high=f+1),f}stretch(e,t,n,r,i){let a=this.data.array,o=e*16;a[o+4]=t,a[o+5]=n,a[o+6]=r,a[o+7]=i,this.data.touch(e)}update(){this.mesh.visible=this.k.time<this.until,this.geometry.instanceCount=this.high}reset(){this.data.clear(),this.next=this.high=0,this.until=0,this.mesh.visible=!1}dispose(){this.geometry.dispose(),this.material.dispose()}},tr=420,U=46,W=new x,nr=new x,G=e=>e-Math.floor(e),rr=N+`
uniform vec3 uOffset, uStreak; uniform vec4 uMix; uniform float uFloor;
attribute vec4 aSeed;
varying vec2 vQ; varying vec4 vC;
void main(){
  vec3 c = (fract(aSeed.xyz + uOffset) - 0.5) * ${U.toFixed(1)}; float dist = length(c);
  vec3 p = cameraPosition + c;
  float len = max(length(uStreak), 1e-4); vec3 dir = uStreak / len, side = cross(dir, c / max(dist, 1e-3)); side /= max(length(side), 1e-3);
  float insect = step(aSeed.w, uMix.z), w = mix(0.005, 0.009, fract(aSeed.w * 9.7)), W = max(w, dist * uPx * 0.55), l = max(len * (0.6 + 0.8 * fract(aSeed.w * 5.3)), W * 2.0);
  p += side * position.x * W + dir * position.y * l * 0.5;
  gl_Position = fxClip(p);
  vQ = position.xy;
  float a = (1.0 - smoothstep(${(U*.3).toFixed(1)}, ${(U*.5).toFixed(1)}, dist)) * smoothstep(1.5, 5.0, dist) * uMix.x * min(1.0, w / W * 1.6) * smoothstep(0.1, 1.2, p.y - uFloor);
  vec3 sun = uSunColor * sunVisibility(cameraPosition) / 3.14159; float mu = dot(c / max(dist, 1e-3), uSunDir);
  vec3 alb = mix(mix(vec3(0.62, 0.56, 0.42), vec3(0.95), uMix.y), vec3(0.05, 0.045, 0.04), insect);
  vC = vec4(alb * (sun * (0.45 + 1.8 * pow(max(mu, 0.0), 4.0)) + fxAmbient(0.6)), a);
}`,ir=P+`
varying vec2 vQ; varying vec4 vC;
void main(){
  float a = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * vC.a;
  if (a < 0.003) discard;
  ${F(`vC.rgb`,`a`)}
}`,ar=class{constructor(e){this.k=e,this.last=new x,this.speed=new x,this.fresh=!0,this.level=0,this.snow=0,this.acc=0;let t=D(77),n=new Float32Array(tr*4);for(let e=0;e<n.length;e++)n[e]=t();this.geometry=j(!0),this.geometry.setAttribute(`aSeed`,new s(n,4)),this.u={uOffset:{value:new x},uStreak:{value:new x(0,0,.1)},uMix:{value:new m},uFloor:{value:-1e4}},this.material=e.material(`fx-air`,rr,ir,{uniforms:this.u,side:2,forceSinglePass:!0}),this.mesh=e.mesh(`air`,this.geometry,this.material,30)}update(e){let{ctx:t,env:n,world:r}=this.k,i=t.camera.position,a=t.aircraft,o=this.u;W.copy(i).sub(this.last),this.last.copy(i),this.fresh||W.lengthSq()>14400?(this.fresh=!1,W.set(0,0,0),this.speed.copy(a?.state.velocity??W)):this.speed.lerp(nr.copy(W).divideScalar(e),Math.min(1,e*8));let s=o.uOffset.value;s.set(G(s.x+(n.wind.x*e-W.x)/U),G(s.y+(-.3*e-W.y)/U),G(s.z+(n.wind.z*e-W.z)/U));let c=0;if(a&&t.playing&&!a.state.crashed){let t=a.state.agl;if(c=C(22,70,this.speed.length())*(1-.6*C(40,260,t))*(1-.85*(n.night||0))*(1-S((n.rain||0)*3))*(1-S((n.snowfall||0)*3)),(this.acc-=e)<0&&c>0){this.acc=.4;let e=r.waterHeightAt(i.x,i.z),t=r.heightAt(i.x,i.z);o.uFloor.value=Math.max(e,t),this.snowTo=r.surfaceAt(i.x,i.z)===`snow`||i.y>(r.meta.snowLine??2300)?1:e>t?.7:0}}this.level+=(c-this.level)*Math.min(1,e*1.5),this.snow+=((this.snowTo||0)-this.snow)*Math.min(1,e),(this.mesh.visible=this.level>.02)&&(o.uStreak.value.copy(n.wind).sub(this.speed).multiplyScalar(1/55).clampLength(.03,4.5),o.uMix.value.set(.62*this.level,this.snow,.12*(1-this.snow)*(1-(n.night||0)),0),this.geometry.instanceCount=Math.round(tr*Math.min(1,this.k.amount)*(.4+.6*this.level)))}reset(){this.fresh=!0,this.level=0,this.acc=0,this.mesh.visible=!1}dispose(){this.geometry.dispose(),this.material.dispose()}},or={dirt:[.33,.24,.16],gravel:[.4,.37,.32],rock:[.42,.4,.37],grass:[.34,.3,.2],forest:[.25,.2,.13],asphalt:[.42,.41,.39],snow:[.93,.95,.98],water:[.9,.94,.97]},sr={grass:[.09,.14,.035],forest:[.07,.09,.03],dirt:[.16,.11,.07],gravel:[.25,.23,.2],rock:[.26,.25,.23],asphalt:[.05,.05,.05],snow:[.9,.93,.97]};function K(e,t,n,r,i,a,o,s,c,l,u){let d=e.particles,f=d.seed(L.smoke),p=or[t]||or.dirt,m=e.random,h=e.env.wind;f.x=n,f.y=r,f.z=i,f.vx=a,f.vy=o,f.vz=s,f.tx=h.x*.6,f.ty=t===`snow`?-.35:.12,f.tz=h.z*.6,f.drag=1.6+m(),f.s0=c*.25,f.s1=c*(.8+.5*m()),f.life=u*(.7+.6*m()),f.a=l,f.spin=(m()-.5)*.8,f.age=m()*e.dt,f.r=p[0],f.g=p[1],f.b=p[2],d.emit()}function q(e,t,n,r,i,a,o,s,c,l,u){let d=e.particles,f=e.random,p=sr[t]||sr.dirt;for(;l>0;l--){let e=d.seed(L.chunk),t=.7+.6*f();e.x=n,e.y=r+.03,e.z=i,e.vx=a+(f()-.5)*c,e.vy=o*(.4+f()),e.vz=s+(f()-.5)*c,e.drag=.7,e.ty=-9.81/.7,e.s0=e.s1=u*(.5+f()),e.life=1.2+f(),e.a=1,e.spin=(f()-.5)*20,e.ground=r+.01,e.r=p[0]*t,e.g=p[1]*t,e.b=p[2]*t,d.emit()}}function J(e,t,n,r,i,a,o,s,c,l,u=.03){let d=e.particles,f=d.seed(L.spray),p=e.random,m=e.env.wind;f.x=t,f.y=n,f.z=r,f.vx=i,f.vy=a,f.vz=o,f.drag=1.1+p()*.8,f.tx=m.x*.7,f.ty=-4.2,f.tz=m.z*.7,f.s0=s*.35,f.s1=s*(.8+.6*p()),f.life=l*(.7+.6*p()),f.a=c,f.stretch=u,f.age=p()*e.dt,f.ground=n-.2,f.r=.88,f.g=.92,f.b=.95,d.emit()}function cr(e,t,n,r,i,a,o,s,c,l){let u=e.particles,d=u.seed(L.foam),f=e.random;d.x=t,d.y=n+.12,d.z=r,d.vx=i,d.vz=a,d.drag=.9,d.s0=o,d.s1=s,d.life=l*(.8+.4*f()),d.a=c,d.spin=(f()-.5)*.15,d.age=f()*e.dt,d.r=.86,d.g=.9,d.b=.92,u.emit()}function Y(e,t,n,r,i,a,o,s,c,l,u,d,f,p=0,m=1){let h=e.particles,g=h.seed(L.smoke),_=e.random,v=e.env.wind;g.x=t,g.y=n,g.z=r,g.vx=i,g.vy=a,g.vz=o,g.tx=v.x,g.ty=s,g.tz=v.z,g.drag=m,g.s0=c,g.s1=l*(.8+.4*_()),g.life=u*(.75+.5*_()),g.a=f,g.glow=p,g.spin=(_()-.5)*.5,g.age=_()*e.dt,g.r=d,g.g=d*.98,g.b=d*.96,h.emit()}function lr(e,t,n,r,i,a,o,s,c,l,u,d,f=.9){let p=e.particles,m=p.seed(L.fire),h=e.random,g=e.env.wind;m.x=t,m.y=n,m.z=r,m.vx=i,m.vy=a,m.vz=o,m.tx=g.x*.7,m.ty=s,m.tz=g.z*.7,m.drag=1.8,m.s0=c,m.s1=l*(.8+.4*h()),m.life=u*(.7+.6*h()),m.a=f,m.glow=d,m.spin=(h()-.5)*1.6,m.age=h()*e.dt,m.r=m.g=m.b=.03,p.emit()}function ur(e,t,n,r,i,a,o,s,c){let l=e.random,u=Math.min(1,e.amount),d=e.particles,f=s>.3,p=e=>Math.round(e*u*(.35+.65*s));for(let u=p(34);u>0;u--){let u=l()*6.283,d=(4+16*l())*(.4+s);K(e,t,n+Math.cos(u)*c*.3*l(),r+.4,i+Math.sin(u)*c*.3*l(),Math.cos(u)*d+a*.25,1+5*l()*s,Math.sin(u)*d+o*.25,c*(.7+.6*s),.5,5.5)}q(e,t,n,r,i,a*.3,11*(.4+s),o*.3,22*(.4+s),p(46),.16);for(let e=p(22);e>0;e--){let e=d.seed(L.chunk),t=l()*6.283,c=6+20*l()*s,u=.12+.3*l()*l();e.x=n,e.y=r+.8,e.z=i,e.vx=Math.cos(t)*c+a*.4,e.vy=5+15*l()*(.3+s),e.vz=Math.sin(t)*c+o*.4,e.drag=.35,e.ty=-28,e.s0=e.s1=u,e.life=7+5*l(),e.a=1,e.spin=(l()-.5)*16,e.ground=r+u*.4,e.glow=+!!f,e.r=e.g=e.b=l()<.4?.6:.09,d.emit()}if(f){for(let t=p(34);t>0;t--){let t=l()*6.283,u=l(),d=(3+9*l())*(.5+.6*s);lr(e,n+Math.cos(t)*c*.2,r+.6+u,i+Math.sin(t)*c*.2,Math.cos(t)*d+a*.35,3+11*u*s,Math.sin(t)*d+o*.35,5,c*.16,c*(.42+.35*s),1.3,7)}for(let t=p(24);t>0;t--){let t=l()*6.283,u=5*l()+2;Y(e,n,r+1.5+3*l(),i,Math.cos(t)*u+a*.25,4+9*l(),Math.sin(t)*u+o*.25,3.4,c*.25,c*(.8+.5*s),8,.05,.75,5)}for(let e=p(40);e>0;e--){let e=d.seed(L.spark),t=l()*6.283,s=12+26*l();e.x=n,e.y=r+.6,e.z=i,e.vx=Math.cos(t)*s+a*.4,e.vy=4+20*l(),e.vz=Math.sin(t)*s+o*.4,e.drag=.9,e.ty=-10,e.s0=.05,e.s1=.02,e.life=.7+1.3*l(),e.a=1,e.glow=24,e.stretch=.022,e.ground=r,d.emit()}}}function dr(e,t,n,r,i,a,o,s){let c=e.random,l=Math.min(1,e.amount)*(.4+.6*o);for(let u=Math.round(95*l);u>0;u--){let l=c()*6.283,u=c(),d=3+10*u*(.4+o);J(e,t+Math.cos(l)*1.5,n,r+Math.sin(l)*1.5,Math.cos(l)*d+i*.3,(6+20*(1-u*.6)*c())*(.4+.8*o),Math.sin(l)*d+a*.3,s*(.2+.4*c()),.5,2.4,.07)}for(let i=Math.round(16*l);i>0;i--){let i=c()*6.283;Y(e,t+Math.cos(i)*3,n+1,r+Math.sin(i)*3,Math.cos(i)*4,3+5*c(),Math.sin(i)*4,.2,s*.3,s*1.1,5,.9,.13)}for(let o=Math.round(22*l);o>0;o--){let o=c()*6.283,l=2+7*c();cr(e,t,n,r,Math.cos(o)*l+i*.2,Math.sin(o)*l+a*.2,s*.12,s*(.4+.4*c()),.75,13)}}function ei(e,t,n,r,i,a,o,s){let c=e.random,l=S((45-a)/25)*o;if(l<=0)return 0;let u=Math.min(1,e.amount);for(let a=E(15*l*u*t,c);a>0;a--)lr(e,n+(c()-.5)*s*.4,r+.2,i+(c()-.5)*s*.4,0,1.5,0,4.5,s*.09,s*.17,1,8,.8);for(let a=E(9*l*u*t,c);a>0;a--)Y(e,n+(c()-.5)*s*.3,r+1.8,i+(c()-.5)*s*.3,0,3,0,4.2,s*.2,s*1.3,11,.055,.5,1.6,.5);return l}var X=new x,Z=new x,Q=new x,ti=new x,$=new x;new x(0,1,0);var ni=2600,ri={grass:1,dirt:1,gravel:1,rock:.6,forest:1,snow:1},ii=class{constructor(e,t,n){this.visual=e,this.spec=t,this.k=n;let r=e?.anchors??{},i=t.wingtip;this.jet=!t.propeller,this.nozzles=t.nozzles??[],this.tips=r.wingtips??[new x(-i.x,i.y,i.z),new x(i.x,i.y,i.z)],this.exhausts=r.exhausts??[],this.lamps=r.landingLights??[],this.lamp=new x;for(let e of this.lamps)this.lamp.addScaledVector(e,1/this.lamps.length);this.size=t.length*.75,this.contrails=this.nozzles.map(()=>n.ribbons.trail(z.contrail)),this.vortices=[0,1].map(()=>n.ribbons.trail(z.vortex)),this.wakes=[0,1].map(()=>n.ribbons.trail(z.wake)),this.smokeTrail=n.ribbons.trail(z.smoke),this.smoke=!1,this.smokeColor=new ee(.9,.9,.92),this.wheels=t.wheels.map(()=>({contact:!1,air:1,skid:0,slot:-1,serial:-1,x:0,y:0,z:0,n:new x(0,1,0),surface:`asphalt`,puff:0})),this.heat=[0,1].map(()=>({position:new x,strength:0,radius:1})),this.pos=new x,this.vel=new x,this.pending=null,this.reset()}reset(){this.dead=!1,this.crashAge=0,this.crashEnergy=0,this.crashOnWater=!1,this.ab=0,this.ignite=0,this.boom=0,this.vapor=0,this.vortex=0,this.surface=`grass`,this.ground=-1e5,this.overWater=!1,this.scan=0,this.landing=0,this.hum=.5,this.fresh=!0,this.pending=null,this.wasSupersonic=!1,this.wasOn=!0,this.normal??=new x,this.normal.set(0,1,0);for(let e of this.wheels)e.contact=!1,e.air=1,e.skid=0,e.slot=-1,e.puff=0;for(let e of this.heat)e.strength=0}setSmoke(e,t){this.smoke=!!e,t!=null&&this.smokeColor.set(t)}sonicBoom(){this.boom=1}crashed(e){this.pending=e}#e(e,t,n,r=ti){return r.copy(this.pos).addScaledVector(X,e).addScaledVector(Z,t).addScaledVector(Q,n)}update(e,t,n,r){let{k:i}=this;if(this.pos.copy(t),X.set(1,0,0).applyQuaternion(n),Z.set(0,1,0).applyQuaternion(n),Q.set(0,0,1).applyQuaternion(n),this.dist=i.ctx.camera.position.distanceTo(t),r.crashed){this.#d(e,r);return}this.dead&&this.reset(),this.vel.copy(r.velocity);let a=this.speed=this.vel.length();this.hum+=(re(i.env,t.y,r.inCloud||0,this.overWater&&(r.agl??1e4)<400)-this.hum)*(this.fresh?1:Math.min(1,e*1.5)),this.fresh=!1,this.nozzles.length?this.#t(e,n,r):this.#n(e,r),this.#r(e,r,a),this.#i(e,n,r,a),this.dist<ni&&(this.#a(e,r),this.#o(e,r,a),this.#c(e,r,a)),this.#u(e,n,r)}#t(e,t,n){let{k:r,nozzles:i}=this,a=n.afterburner||0;a>.05&&this.ab<.05&&(this.ignite=1),this.ab+=(a-this.ab)*Math.min(1,e*14),this.ignite*=Math.exp(-e*6);let o=this.ab,s=n.engineOn===!1?0:1,c=n.throttle||0;if(o>.02)for(let e=0;e<i.length;e++){let n=i[e],a=n.radius*.8,s=le(a,o,this.pos.y)*(1+.35*this.ignite),c=s*.5+.1;r.volumes.add(0,this.#e(n.x,n.y,n.z-.12+s*.5),t,a*1.45,a*1.45,c,(.35+.65*o)*(1+this.ignite),a,s,o,e*.37,-s*.5)}let l=this.heat[0];if(this.#e(0,i[0].y,i[0].z+2.6+1.6*o,l.position),l.radius=1.7+.7*o,l.strength=s*(.16+.3*c+.1*o),o>.02){let e=o*(.9+.2*r.random()),t=this.#e(0,i[0].y,i[0].z+1.6);r.lights.add(1,t.x,t.y,t.z,0,-1,0,1,1.1*e,.5*e,.24*e,17,this.normal,t.y-this.ground)}}#n(e,t){let{k:n,exhausts:r}=this,i=t.engineOn!==!1,a=t.throttle||0,o=this.heat[0],s=r[0];if(!s||(this.#e(0,s.y,s.z+.9,o.position),o.radius=.55,o.strength=i?.1+.12*a:0,this.dist>500))return;let c=i&&!this.wasOn;this.wasOn=i;let l=i?3+5*a:0,u=n.random;for(let t=c?12:E(l*n.amount*e,u);t>0;t--){let e=r[t%r.length],i=this.#e(e.x,e.y-.05,e.z),o=5+9*a;Y(n,i.x,i.y,i.z,this.vel.x+Q.x*o,this.vel.y+Q.y*o-.6,this.vel.z+Q.z*o,.4,.05,c?1.1:.5,c?1.6:.45,c?.5:.32,c?.3:.055,0,3)}}#r(e,t,n){let{k:r,spec:i}=this,a=n>1?$.copy(this.vel).multiplyScalar(1/n):$.copy(Q).negate(),o=a.x,s=a.y,c=a.z,l=this.jet&&n>60&&t.engineOn!==!1?ie(this.pos.y)*(.45+.55*(t.throttle||0)):0;for(let e=0;e<this.contrails.length;e++){let t=this.nozzles[e],n=this.#e(t.x*1.6,t.y,t.z+1.5);this.contrails[e].push(n.x,n.y,n.z,o,s,c,l)}let u=Math.abs(t.gForce??1),d=n>35&&!t.onGround?se(i,u,this.pos.y,this.hum)*(1-.6*(t.stall||0)):0;this.vortex+=(d-this.vortex)*Math.min(1,e*7);for(let e=0;e<2;e++){let t=this.tips[e],n=this.#e(t.x,t.y,t.z+.45);this.vortices[e].push(n.x,n.y,n.z,o,s,c,this.vortex*.7)}this.smokeTrail.setColor(this.smokeColor);let f=this.exhausts[0]??this.tips[0],p=this.#e(0,f.y-.12,f.z+.8);this.smokeTrail.push(p.x,p.y,p.z,o,s,c,this.smoke&&t.engineOn!==!1&&n>8?.85:0)}#i(e,t,n,r){let{k:i,spec:a}=this,o=Math.abs(n.gForce??1),s=a.geometry.wing,c=this.pos.y,l=r>45&&!n.onGround?oe(a,o,c,this.hum)*(.88+.12*Math.sin(i.time*31)):0;if(this.vapor+=(l-this.vapor)*Math.min(1,e*(l>this.vapor?9:5)),this.vapor>.02){let e=a.wingSpan*.5,o=Math.min(s.rootLE,s.tipLE),c=Math.max(s.rootLE+s.rootChord,s.tipLE+s.tipChord)+s.rootChord*.35,l=(c-o)/2,u=(o+c)/2,d=Math.min(.85,s.rootChord*.2)*((n.gForce??1)<0?-1:1),f=Math.abs(d)*.9,p=Math.max(s.rootY,s.tipY)+.04;i.volumes.add(1,this.#e(0,p+f,u),t,e,f,l,this.vapor,s.rootLE,s.tipLE,s.rootChord,s.tipChord,Math.abs(d),u,Math.min(6,r*.045),a.fuselage.width/a.wingSpan)}let u=n.mach||0;u>1&&!this.wasSupersonic&&this.jet&&(this.boom=1),this.wasSupersonic=u>(this.wasSupersonic?.985:1),this.boom=Math.max(0,this.boom-e*1.9);let d=this.boom*this.boom,f=this.jet?Math.min(1.5,ce(u,this.hum)+d*1.1):0;if(f>.02){let e=a.length,n=a.fuselage.width*.55,r=a.wingSpan*(.47+.2*(1-this.boom)*d),o=e*.24;i.volumes.add(2,this.#e(0,.1,a.noseZ+e*.56),t,r*1.35,r*1.25,o,f,n,r,0,0,i.time*.13%1,d)}}#a(e,t){if((this.scan-=e)>0||(t.agl??1e4)>60)return;this.scan=.06;let{world:n}=this.k,r=this.pos,i=n.heightAt(r.x,r.z),a=n.waterHeightAt(r.x,r.z);this.overWater=a>i,this.ground=Math.max(i,a),this.surface=this.overWater?`water`:n.surfaceAt(r.x,r.z),this.overWater?this.normal.set(0,1,0):n.normalAt(r.x,r.z,this.normal)}#o(e,t,n){let{k:r,spec:i}=this;if((t.gear??1)<.9||(t.agl??0)>12){for(let e of this.wheels)e.contact=!1,e.air=1,e.slot=-1;return}let a=r.env.wetness||0,o=r.random,s=this.vel.x,c=this.vel.z;for(let l=0;l<this.wheels.length;l++){let u=this.wheels[l],d=i.wheels[l],f=t.wheels?.[l];if(!(f?f.contact:t.onGround)){u.contact=!1,u.air+=e,u.slot=-1,u.skid=0;continue}let p=this.#e(d.x,d.y+(f?.compression||0)*d.travel,d.z),m=!u.contact&&u.air>.25;(!u.contact||(u.scan=(u.scan||0)-e)<0)&&(u.scan=.1,u.surface=r.world.surfaceAt(p.x,p.z),r.world.normalAt(p.x,p.z,u.n)),u.contact=!0,u.air=0,u.skid=f?f.skid:0;let h=u.surface===`asphalt`,g=d.radius/.3;m&&(u.puff=l&&n>14?.16:0,!h&&n>8&&q(r,u.surface,p.x,p.y,p.z,s*.35,3.2,c*.35,4,5,.05)),u.puff-=e;let _=Math.max(u.skid,+(u.puff>0));if(h){if(a<.4&&n>9&&_>.45){let t=(u.puff>0?260:70)*_*C(8,45,n)*r.amount;for(let n=E(t*e,o);n>0;n--){let t=o()*e;Y(r,p.x-s*t,p.y+.08,p.z-c*t,s*.28+(o()-.5)*2,.5+o()*1.2,c*.28+(o()-.5)*2,.35,.28*g,(1.3+1.3*o())*g,1.9,.62,.16,0,1.8)}}if(this.#s(u,p,l,_,n,d.radius*.36,.02,a),a>.3&&n>12)for(let t=E(26*a*C(10,45,n)*r.amount*e,o);t>0;t--)J(r,p.x,p.y+.05,p.z,s*.55+(o()-.5)*3,1.2+2.2*o(),c*.55+(o()-.5)*3,.75*g,.17,.8,.012)}else if(n>4){let t=C(4,32,n)*r.amount*(.5+.8*g),i=1-.85*a,f=u.surface===`snow`;for(let n=E((f?24:11*i)*t*(1+_)*e,o);n>0;n--)K(r,u.surface,p.x,p.y+.08,p.z,s*.3+(o()-.5)*2,.6+1.6*o(),c*.3+(o()-.5)*2,(f?1.4:1.9)*g,f?.34:.12,f?1.3:2.2);for(let n=E(9*t*e,o);n>0;n--)q(r,u.surface,p.x,p.y,p.z,s*.45,2.4,c*.45,2.5,1,f?.045:.035);this.#s(u,p,l,.55+.45*_,n,d.radius*.4,f?.6:.1,f?0:.45)}else u.slot=-1}}#s(e,t,n,r,i,a,o,s){let c=this.k.decals,l=r>.28&&i>3,u=S((r-.12)*1.5)*.85*(1-.7*s);if(!l){e.slot=-1;return}let d=t.x-e.x,f=t.y-e.y,p=t.z-e.z,m=d*d+f*f+p*p;e.slot>=0&&c.stretch(e.slot,t.x,t.y,t.z,u),(e.slot<0||m>25)&&(e.slot=c.add(t.x,t.y,t.z,t.x+this.vel.x*.001,t.y,t.z+this.vel.z*.001,e.n,a,u,u,!1,o),e.x=t.x,e.y=t.y,e.z=t.z)}#c(e,t,n){let{k:r,spec:i}=this,a=this.pos.y-this.ground,o=a>26||a<-3?0:ue(i,a,n,t.engineOn===!1?0:t.throttle||0,this.ab);if(this.#l(a,n,this.surface===`water`?C(.02,.3,o):0),o<.015)return;let s=r.random,c=r.amount,l=this.surface,u=i.wingSpan,d=this.vel.x,f=this.vel.z,p=this.jet?i.tailZ+3:.5,m=Q.x,h=Q.z,g=this.ground+.05,_=this.jet?1.6:1,v=(this.jet?14+24*this.ab:7)*(t.throttle||0)+.12*n;if(l===`water`){if(n<15)return;for(let t=E((this.jet?210:95)*C(0,.35,o)*c*e,s);t>0;t--){let t=s()<.5?-1:1,i=t*u*(.12+.3*s()),c=p+a*.6+n*s()*e,l=ti.set(this.pos.x+X.x*i+m*c,g,this.pos.z+X.z*i+h*c);J(r,l.x,l.y,l.z,d*.16+X.x*t*4*s(),(1.5+4.5*s())*_*(.4+o),f*.16+X.z*t*4*s(),(2+2.6*s())*_,.07+.16*o,1.6,.05)}return}let y=ri[l];if(!y)return;let b=r.env.wetness||0,x=l===`snow`,ee=x?1:(l===`grass`||l===`forest`?.35:1)*(1-.9*b);for(let t=E((this.jet?46:20)*(x?8:1)*o*y*ee*c*e,s);t>0;t--){let t=(s()-.5)*u*.7,i=p+s()*3+n*s()*e;K(r,l,this.pos.x+X.x*t+m*i,g,this.pos.z+X.z*t+h*i,m*v+X.x*t*.8,.8+2.4*s()*_,h*v+X.z*t*.8,(2+2.2*s())*_,(x?.17:.2)*(.35+o),x?2:2.8)}if(!x)for(let t=E(12*o*c*e,s);t>0;t--){let e=(s()-.5)*u*.5,t=p+s()*2;q(r,l,this.pos.x+X.x*e+m*t,g,this.pos.z+X.z*e+h*t,m*v*.8,2.2,h*v*.8,5,1,.03)}}#l(e,t,n){t<15&&(n=0);let r=1/Math.max(1,Math.hypot(this.vel.x,this.vel.z)),i=this.vel.x*r,a=this.vel.z*r,o=(this.jet?this.spec.tailZ:0)+e*.8,s=this.spec.wingSpan*.2+e*.25;for(let e=0;e<2;e++){let t=e?s:-s;this.wakes[e].push(this.pos.x-i*o-a*t,this.ground+.14,this.pos.z-a*o+i*t,i,0,a,n*.8)}}#u(e,t,n){if(!this.lamps.length)return;let{k:r,spec:i}=this,a=+((n.gear??1)>.9&&n.engineOn!==!1),o=r.env,s=S((o.fogDensity||0)/.0012+(o.rain||0)*.6+(o.snowfall||0)*.6+(n.inCloud||0));this.landing+=(a-this.landing)*Math.min(1,e*4);let c=Math.max(o.night||0,.25*s),l=this.landing*c;if(l<.02||this.dist>6e3)return;let u=this.jet?1.5:1,d=this.lamp,f=this.#e(d.x,d.y,d.z);if($.copy(Q).multiplyScalar(-1).addScaledVector(Z,-.075).normalize(),r.lights.add(0,f.x,f.y,f.z,$.x,$.y,$.z,.32,1.8*l*u,1.58*l*u,1.2*l*u,340,this.normal,Math.min(60,f.y-this.ground)),!(this.dist>900))for(let e of this.lamps)r.volumes.add(3,this.#e(e.x,e.y-.975,e.z-13),t,3.3200000000000003,4.295,13,l*(.004+.05*s),.12,26,.07,0)}#d(e,t){let{k:n,size:r}=this,i=this.pos;if(!this.dead){this.dead=!0,this.crashAge=0;let e=this.pending,t=e?.speed??this.speed??0;this.pending=null;let a=n.world.heightAt(i.x,i.z),o=n.world.waterHeightAt(i.x,i.z);this.crashOnWater=e?.reason===`water`||o>a+.5,this.ground=this.crashOnWater?o:a,this.crashEnergy=S(t/70),this.surface=this.crashOnWater?`water`:n.world.surfaceAt(i.x,i.z);let s=this.crashEnergy,c=ai(this.vel.x,60)*.7,l=ai(this.vel.z,60)*.7,u=i.y-this.ground>4;if(this.crashOnWater)dr(n,i.x,this.ground,i.z,c,l,s,r*1.2);else if(ur(n,this.surface,i.x,u?i.y:this.ground,i.z,c,l,s,r),!u){n.world.normalAt(i.x,i.z,this.normal);let e=r*(.5+.5*s);n.decals.add(i.x-e,this.ground+this.normal.x/this.normal.y*e,i.z,i.x+e,this.ground-this.normal.x/this.normal.y*e,i.z,this.normal,e,.8,.8,!0,.03)}this.#f();for(let e of this.wheels)e.contact=!1,e.slot=-1}this.crashAge+=e;for(let e of this.heat)e.strength=0;if(this.crashOnWater){if(this.crashAge<12)for(let t=E(2*n.amount*e,n.random);t>0;t--){let e=n.random()*6.283;cr(n,i.x+Math.cos(e)*2,this.ground,i.z+Math.sin(e)*2,Math.cos(e)*1.2,Math.sin(e)*1.2,.6,3,.3,6)}return}let a=this.crashEnergy;if(a<.3)return;let o=ei(n,e,i.x,i.y,i.z,this.crashAge,a,r);if(o<=0)return;let s=o*(1.1+5*Math.exp(-this.crashAge*1.6))*(.85+.15*Math.sin(n.time*17)+.1*Math.sin(n.time*29.3));n.lights.add(1,i.x,i.y+2.5,i.z,0,-1,0,1,3*s,1.15*s,.3*s,60,this.normal,i.y+2.5-this.ground);let c=this.heat[0];c.position.copy(i),c.position.y+=3,c.radius=5,c.strength=.6*o}#f(){let e=this.pos;for(let t of this.contrails)t.push(e.x,e.y,e.z,0,0,1,0);for(let t of this.vortices)t.push(e.x,e.y,e.z,0,0,1,0);for(let t of this.wakes)t.push(e.x,e.y,e.z,0,0,1,0);this.smokeTrail.push(e.x,e.y,e.z,0,0,1,0)}dispose(){this.#f();for(let e of this.heat)e.strength=0}},ai=(e,t)=>Math.max(-t,Math.min(t,e)),oi=4,si=class{constructor(e){this.ctx=e,this.units=[],this.local=null,this.localId=null,this.locals=new Map,this.pass=null,this.ready=!1,this.autoSmoke=!1}init(){let{ctx:e}=this,t=this.kernel=new nt(e);t.particles=this.particles=new ct(t),t.ribbons=this.ribbons=new en(t),t.volumes=this.volumes=new on(t),t.lights=this.lights=new ln(t),t.decals=this.decals=new er(t),this.motes=new ar(t),this.group=new a,this.group.name=`fx`,this.group.matrixAutoUpdate=!1,this.group.add(this.lights.mesh,this.ribbons.mesh,this.particles.mesh,this.volumes.mesh,this.motes.mesh),e.scene.add(this.group,this.decals.mesh),this.heat=Array.from({length:oi},()=>({position:new x,strength:0,radius:1,d:0})),this.#e(e.quality);let n=e.bus;this.off=[n.on(`quality`,e=>{this.#e(e),this.ready&&this.#n()}),n.on(`state`,e=>{e===`menu`&&(this.prepare(),this.reset())}),n.on(`crash`,e=>this.local?.crashed(e)),n.on(`sonicBoom`,()=>this.local?.sonicBoom()),n.on(`fx:smoke`,e=>{e==null?this.setSmoke(!this.local?.smoke):typeof e==`object`?this.setSmoke(e.on??!0,e.color):this.setSmoke(e)}),n.on(`spawn`,()=>{this.autoSmoke&&(this.autoSmoke=!1,this.setSmoke(!1))}),n.on(`mission:start`,()=>{this.#t()&&(this.setSmoke(!0),this.autoSmoke=!0)})]}prepare(){this.ready||(this.ready=!0,this.#n())}#e(e){let t=Math.max(.55,e.particles??1);t===this.kernel.amount&&this.particles.limit<2600||(this.kernel.amount=t,this.particles.setAmount(t))}#t(){let{mission:e,aircraft:t}=this.ctx;return!e||t?.id!==`aero`?!1:/aero|volt/i.test(`${e.type??``} ${e.kind??``} ${e.category??``} ${e.id??``}`)}#n(){let{ctx:e,kernel:t}=this,n=e.systems.post,r=!!n?.active,i=e.renderer;if(this.pass?.(),this.pass=null,t.uniforms.uPass.value=+!!r,this.volumes.setPass(r),this.lights.setPass(r),t.uniforms.uCloudInfo.value.z=0,!r){this.group.parent!==e.scene&&e.scene.add(this.group);return}e.scene.remove(this.group),t.uniforms.uDepthParams.value=n.depthParams.value;let a=i.getRenderTarget();i.setRenderTarget(n.colorTarget),i.compile(this.group,e.camera),i.setRenderTarget(a),this.pass=n.addPass({name:`effets`,order:50,render:(e,t,n,r)=>this.#r(e,t,n,r)})}#r(e,t,n){let r=!1;for(let e of this.group.children)if(e.visible){r=!0;break}if(!r)return;let i=this.kernel.uniforms,a=this.ctx.systems.clouds,o=a?.mode===`volumetric`?a.volumetric:null;i.uFxDepth.value=n;let s=i.uCloudInfo.value;s.z=0,o?.rtFull&&o.rtMarch?.textures?.[1]&&o.ray&&(i.uCloudColor.value=o.rtFull.texture,i.uCloudMeta.value=o.rtMarch.textures[1],s.x=o.ray.uUvScale.value.x,s.y=o.ray.uUvScale.value.y,s.z=1),e.setRenderTarget(t),e.render(this.group,this.ctx.camera)}attach(e,t,n){let r=new ii(e,t,this.kernel);return r.source=n,this.units.push(r),r}detach(e){let t=this.units.indexOf(e);t>=0&&(this.units.splice(t,1),e.dispose())}setSmoke(e,t){this.#i(),this.local?.setSmoke(e,t)}get smoke(){return!!this.local?.smoke}#i(){let e=this.ctx.aircraft,t=e?.id??null;if(t===this.localId&&(!e||this.local?.source===e)||(this.localId=t,this.local&&=(this.local.dispose(),this.units.splice(this.units.indexOf(this.local),1),null),!e))return;let n=this.locals.get(t);n||(n=new ii(e.visual,e.spec,this.kernel),this.locals.set(t,n)),n.source=e,n.smoke=!1,n.reset(),this.local=n,this.units.push(n)}update(e){let{ctx:t,kernel:n}=this;if(this.#i(),n.view(),!(t.paused||!t.playing||e<=0)){e*=t.timeScale??1,n.advance(e),this.volumes.begin(),this.lights.begin();for(let t=0;t<this.units.length;t++){let n=this.units[t],r=n.source;r?.state&&n.update(e,r.render.position,r.render.quaternion,r.state)}this.volumes.end(),this.lights.end(),this.particles.update(),this.ribbons.update(),this.decals.update(),this.motes.update(e),this.#a()}}#a(){let e=this.ctx.systems.post,t=this.ctx.camera.position,n=this.heat;if(e){if(e.heatSources[0]!==n[0])for(let t of n)e.heatSources.includes(t)||e.heatSources.push(t);for(let e of n)e.strength=0,e.d=1e12;for(let e=0;e<this.units.length;e++)for(let r=0;r<2;r++){let i=this.units[e].heat[r];if(i.strength<=0)continue;let a=i.position.distanceToSquared(t);if(a>16e4)continue;let o=0;for(let e=1;e<oi;e++)n[e].d>n[o].d&&(o=e);if(a<n[o].d){let e=n[o];e.d=a,e.position.copy(i.position),e.strength=i.strength,e.radius=i.radius}}}}reset(){let e=this.kernel;if(e){e.reset(),this.particles.reset(),this.ribbons.reset(),this.volumes.reset(),this.lights.reset(),this.decals.reset(),this.motes.reset();for(let e of this.units)e.reset();for(let e of this.heat)e.strength=0}}dispose(){this.off.forEach(e=>e()),this.pass?.();let e=this.ctx.systems.post;if(e)for(let t of this.heat){let n=e.heatSources.indexOf(t);n>=0&&e.heatSources.splice(n,1)}this.group.removeFromParent(),this.decals.mesh.removeFromParent();for(let e of[this.particles,this.ribbons,this.volumes,this.lights,this.decals,this.motes,this.kernel])e.dispose()}};export{si as FxSystem};