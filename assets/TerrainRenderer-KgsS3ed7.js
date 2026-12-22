import{u as e}from"./index-B2eXqySr.js";import{$ as t,A as n,B as r,D as i,E as a,F as o,G as s,K as c,L as l,P as u,Q as d,V as f,X as p,_ as m,a as h,at as g,b as _,j as v,l as y,lt as b,nt as x,o as S,p as C,x as w}from"./three-CW-1cMLF.js";import{t as T}from"./releaseSource-BQVDVaIV.js";import{n as E,t as D}from"./heightGlsl-BU5vJPSx.js";var O=()=>new Promise(e=>setTimeout(e,0));function k(e,t,r,i){let a=new C(e,t,t,s,x);return a.magFilter=n,a.minFilter=v,a.generateMipmaps=!0,a.anisotropy=r,a.wrapS=a.wrapT=i?p:y,a.needsUpdate=!0,a}async function A(e,t,n,r,i){let a=new Uint8Array(t*t*4),o=1/(2*n);for(let s=0,c=0;s<t;s++){let l=s?-t:0,u=s<t-1?t:0,d=s>3?-3*t:0,f=s<t-4?3*t:0;for(let i=0;i<t;i++,c++){let s=i?-1:0,p=+(i<t-1),m=(e[c+s]-e[c+p])*o,h=(e[c+l]-e[c+u])*o,g=127.5/Math.sqrt(m*m+1+h*h),_=e[c]-(e[c+(i>3?-3:0)]+e[c+(i<t-4?3:0)]+e[c+d]+e[c+f])*.25,v=c*4;a[v]=m*g+128,a[v+1]=h*g+128,a[v+2]=Math.max(0,Math.min(255,128+60/n*_)),a[v+3]=r?r[c]:140}s%256==255&&(i(s/t),await O())}return a}function j(t){let n=new Uint8Array(262144),r=e/8;for(let e=0;e<256;e++)for(let i=0;i<256;i++){let a=(e*256+i)*4,o=(n,r)=>t[(e+r&255)*256+(i+n&255)],s=e=>Math.max(0,Math.min(255,e*200+128));n[a]=s((o(-1,0)-o(1,0))*r),n[a+1]=s((o(0,-1)-o(0,1))*r),n[a+2]=Math.max(0,Math.min(255,128+105*o(0,0))),n[a+3]=Math.max(0,Math.min(255,128+60*(o(37,91)+o(-53,17))))}return n}var M=(e,t)=>t?A(e.O,e.ON,e.ocell,null,()=>{}):A(e.H,e.N,e.cell,e.amp,()=>{});async function N(e,t,n=()=>{}){let r=e.N,i=await A(e.H,r,e.cell,e.amp,e=>n(e*.8)),a=await A(e.O,e.ON,e.ocell,null,e=>n(.8+e*.2));return{normal:k(i,r,t),outerNormal:k(a,e.ON,t),splat:k(e.splat,r,t),splat2:k(e.splat2,r/2,t),detailNormal:k(j(e.detail),256,t,!0)}}function P(e){let t=new C(e.ids,e.n,e.n,c,g);t.internalFormat=`RGBA16UI`,t.minFilter=t.magFilter=r,t.generateMipmaps=!1,t.needsUpdate=!0;let n=1024,i=e.count+1,a=Math.ceil(i*2/n),o=new Float32Array(n*a*4);for(let t=0;t<i;t++){let n=t*12,r=t*8;for(let t=0;t<4;t++)o[r+t]=e.data[n+t];o[r+4]=e.data[n+6],o[r+5]=e.data[n+9],o[r+6]=e.data[n+8]}let l=new C(o,n,a,s,_);return l.internalFormat=`RGBA32F`,l.minFilter=l.magFilter=r,l.generateMipmaps=!1,l.needsUpdate=!0,{cells:t,segs:l}}var F={grass:0,canopy:1,rock:2,scree:3,snow:4,dirt:5,cliff:6},I=7,L=[[.105,.15,.042],[.026,.047,.02],[.235,.222,.2],[.27,.26,.24],[.82,.86,.92],[.17,.13,.088],[.23,.22,.2]],R=`
precision highp float; precision highp int;
varying vec2 vUv; uniform int uLayer; uniform bool uNormalPass; uniform float uTexel;

uint hu(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v.x ^ v.z; }
float h1(ivec2 p, int per, int s){ p = ((p % per) + per) % per; return float(hu(uvec3(p, s))) / 4294967295.0; }
vec2 h2(ivec2 p, int per, int s){ return vec2(h1(p, per, s), h1(p, per, s + 57)); }
float vn(vec2 u, int per, int s){ vec2 q = u * float(per); ivec2 i = ivec2(floor(q)); vec2 t = q - floor(q); t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  return mix(mix(h1(i, per, s), h1(i + ivec2(1, 0), per, s), t.x), mix(h1(i + ivec2(0, 1), per, s), h1(i + ivec2(1), per, s), t.x), t.y); }
float fb(vec2 u, int per, int oct, int s){ float a = 0.5, r = 0.0, w = 0.0; for (int i = 0; i < oct; i++) { r += a * vn(u, per, s + i * 13); w += a; a *= 0.55; per *= 2; } return r / w; }
/** x : distance au germe, y : écart au 2e germe, z : identifiant. */
vec3 cells(vec2 u, int per, int s){ vec2 q = u * float(per); ivec2 b = ivec2(floor(q)); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = b + ivec2(x, y); float d = length(vec2(c) + 0.1 + 0.8 * h2(c, per, s) - q); if (d < d1) { d2 = d1; d1 = d; id = h1(c, per, s + 7); } else if (d < d2) d2 = d; }
  return vec3(d1, d2 - d1, id); }
/** Bloc de Voronoï à face inclinée : hauteur, distance au joint, identifiant. */
vec3 facet(vec2 u, int per, int s){ vec2 q = u * float(per); ivec2 b = ivec2(floor(q)); float d1 = 9.0, d2 = 9.0, id = 0.0; vec2 o = vec2(0.0); ivec2 bc = b;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = b + ivec2(x, y); vec2 e = q - (vec2(c) + 0.1 + 0.8 * h2(c, per, s)); float d = length(e * vec2(1.0, 0.8)); if (d < d1) { d2 = d1; d1 = d; o = e; bc = c; } else if (d < d2) d2 = d; }
  id = h1(bc, per, s + 7); vec2 g = h2(bc, per, s + 19) - 0.5; return vec3(clamp(0.5 + dot(g, o) * 1.1 + (id - 0.5) * 0.5, 0.0, 1.0), d2 - d1, id); }
/** Écailles anisotropes (période différente par axe) : hauteur à arêtes vives, distance au joint, identifiant. */
vec3 slab(vec2 u, ivec2 per, int s){ vec2 q = u * vec2(per); ivec2 b = ivec2(floor(q)); float d1 = 9.0, d2 = 9.0; vec2 o = vec2(0.0); ivec2 bc = b;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = b + ivec2(x, y), m = ((c % per) + per) % per; vec2 e = q - (vec2(c) + 0.08 + 0.84 * h2(m, 4096, s)); float d = abs(e.x) + abs(e.y) * 0.9 + 0.35 * length(e); if (d < d1) { d2 = d1; d1 = d; o = e; bc = m; } else if (d < d2) d2 = d; }
  float id = h1(bc, 4096, s + 7); vec2 g = h2(bc, 4096, s + 19) - 0.5; return vec3(clamp(0.5 + g.x * o.x * 1.5 + g.y * o.y * 0.8 + (id - 0.5) * 0.55, 0.0, 1.0), d2 - d1, id); }

vec4 layer(vec2 u){
  float h = 0.5; vec3 c = vec3(0.2);
  if (uLayer == 0) {          // pelouse : touffes, fleurs rares, herbe sèche
    float a = fb(u, 6, 4, 1), b = fb(u + 0.03 * vec2(fb(u, 9, 2, 9), 0.0), 48, 3, 5), g = vn(u * vec2(1.0, 1.0), 190, 3), t = cells(u, 26, 4).x;
    h = 0.35 * b + 0.35 * g + 0.4 * (1.0 - t);
    c = mix(vec3(0.062, 0.105, 0.024), vec3(0.15, 0.2, 0.058), clamp(h * 1.5 - 0.35, 0.0, 1.0)); c = mix(c, vec3(0.2, 0.175, 0.085), 0.55 * smoothstep(0.5, 0.75, a));
    vec3 f = cells(u, 60, 8); if (f.z > 0.985 && f.x < 0.13) c = vec3(0.42, 0.4, 0.2);
  } else if (uLayer == 1) {   // canopée vue du ciel : couronnes serrées
    vec3 k = cells(u, 15, 11), m = cells(u + 0.01, 31, 12); float r = clamp(1.0 - k.x * 1.25, 0.0, 1.0), q = clamp(1.0 - m.x * 1.3, 0.0, 1.0);
    h = max(sqrt(r) * (0.75 + 0.25 * k.z), 0.62 * sqrt(q)) + 0.12 * (vn(u, 150, 13) - 0.5);
    c = mix(vec3(0.008, 0.014, 0.008), mix(vec3(0.02, 0.036, 0.02), vec3(0.05, 0.07, 0.028), k.z * k.z), smoothstep(0.2, 0.95, h));
  } else if (uLayer == 2) {   // roche : blocs facettés, joints fins, lits discrets (v = vertical sur les faces)
    vec2 w = u + 0.05 * vec2(fb(u, 5, 4, 21) - 0.5, fb(u + 0.4, 5, 4, 22) - 0.5); vec3 A = facet(w, 6, 25), B = facet(w + 0.013, 15, 26), C = facet(w, 37, 27);
    float n = fb(w, 12, 5, 28), bed = (vn(vec2(0.13, w.y + 0.05 * A.z), 17, 23) - 0.5) * smoothstep(0.4, 0.65, fb(u, 4, 3, 17));
    float joint = (1.0 - smoothstep(0.0, 0.035, A.y)) * step(0.45, A.z) + 0.5 * (1.0 - smoothstep(0.0, 0.05, B.y)) * step(0.6, B.z);
    h = 0.14 + 0.36 * A.x + 0.2 * B.x + 0.09 * C.x + 0.45 * (n - 0.5) + 0.06 * vn(w, 170, 24) + 0.05 * bed - 0.12 * joint;
    c = mix(vec3(0.115, 0.11, 0.1), vec3(0.335, 0.32, 0.292), clamp(0.5 + 2.4 * (n - 0.5) + 0.8 * (vn(w, 170, 24) - 0.5) + 0.5 * (A.z - 0.5) + 0.35 * (B.z - 0.5) + 0.12 * bed, 0.0, 1.0));
    c = mix(c, vec3(0.25, 0.19, 0.13), 0.35 * smoothstep(0.55, 0.8, fb(u, 5, 4, 29))); c *= 1.0 - 0.3 * joint;
  } else if (uLayer == 3) {   // éboulis : blocs de toutes tailles
    vec3 a = cells(u, 11, 31), b = cells(u, 27, 32), d = cells(u, 62, 33); float A = step(0.45, a.z) * (1.0 - smoothstep(0.28, 0.42, a.x)), B = 1.0 - smoothstep(0.25, 0.5, b.x), D = 1.0 - smoothstep(0.2, 0.5, d.x);
    h = max(max(A * (0.7 + 0.3 * a.z), 0.66 * B * (0.6 + 0.4 * b.z)), 0.42 * D) + 0.08 * vn(u, 200, 34); float t = A > 0.3 ? a.z : B > 0.3 ? b.z : d.z;
    c = mix(vec3(0.085, 0.078, 0.068), mix(vec3(0.22, 0.21, 0.195), vec3(0.4, 0.385, 0.355), t), smoothstep(0.08, 0.5, h));
  } else if (uLayer == 4) {   // neige : vaguelettes de vent
    float s = fb(u + vec2(0.05 * fb(u, 5, 3, 41), 0.0), 5, 4, 42), r = vn(u * vec2(1.0) + 0.02 * vec2(fb(u, 7, 2, 44)), 34, 43); h = 0.6 * s + 0.25 * r + 0.15 * vn(u, 180, 45);
    c = mix(vec3(0.74, 0.8, 0.89), vec3(0.87, 0.895, 0.93), h);
  } else if (uLayer == 6) {   // paroi : piliers et dalles à arêtes vives, vires, fissures verticales (v = vertical)
    vec2 w = u + vec2(0.035, 0.02) * vec2(fb(u, 4, 4, 61) - 0.5, fb(u + 0.4, 4, 4, 62) - 0.5) * 2.0;
    vec3 A = slab(w, ivec2(5, 3), 63), B = slab(w + 0.31, ivec2(11, 8), 64), C = slab(w + 0.17, ivec2(26, 21), 65); float n = fb(w, 9, 5, 66);
    float g = fb(vec2(w.x, w.y * 0.25 + 0.1 * n), 8, 4, 67), rid = 1.0 - abs(g * 2.0 - 1.0), crack = smoothstep(0.93, 0.99, rid) * smoothstep(0.45, 0.6, fb(u, 5, 3, 68));
    float led = fract(w.y * 9.0 + 0.6 * A.z + 0.25 * n), ledge = smoothstep(0.0, 0.85, led) * (1.0 - smoothstep(0.85, 1.0, led));
    float joint = (1.0 - smoothstep(0.0, 0.07, A.y)) * step(0.35, A.z) + 0.6 * (1.0 - smoothstep(0.0, 0.08, B.y)) * step(0.5, B.z);
    h = 0.0 + 0.44 * A.x + 0.28 * B.x + 0.13 * C.x + 0.13 * ledge + 0.3 * (n - 0.5) + 0.1 * (rid - 0.5) - 0.08 * crack - 0.03 * joint;
    c = vec3(0.23, 0.22, 0.2) * (0.6 + 0.8 * clamp(h, 0.0, 1.0));
  } else {                    // terre et graviers
    float n = fb(u, 8, 5, 51); vec3 a = cells(u, 40, 52), b = cells(u, 90, 53); float A = step(0.55, a.z) * (1.0 - smoothstep(0.2, 0.4, a.x)), B = 1.0 - smoothstep(0.15, 0.45, b.x);
    h = 0.45 * n + 0.45 * max(A, 0.5 * B); c = mix(vec3(0.1, 0.073, 0.047), vec3(0.22, 0.175, 0.125), n); c = mix(c, vec3(0.3, 0.28, 0.25) * (0.6 + 0.6 * a.z), 0.8 * A + 0.25 * B);
  }
  return vec4(c, clamp(h, 0.0, 1.0));
}
void main(){
  if (!uNormalPass) { vec4 l = layer(vUv); gl_FragColor = vec4(sqrt(l.rgb), l.a); return; }
  float e = uTexel, x = layer(fract(vUv - vec2(e, 0.0))).a - layer(fract(vUv + vec2(e, 0.0))).a, y = layer(fract(vUv - vec2(0.0, e))).a - layer(fract(vUv + vec2(0.0, e))).a, h = layer(vUv).a;
  float k = uLayer == 4 ? 14.0 : uLayer == 0 ? 7.0 : uLayer == 2 ? 15.0 : uLayer == 6 ? 11.0 : 9.0; vec3 n = normalize(vec3(x * k, y * k, 1.0));
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, h, uLayer == 6 ? mix(0.4, 1.0, smoothstep(0.12, 0.5, h)) : mix(0.55, 1.0, smoothstep(0.1, 0.6, h)));
}`,z=class{constructor(e,r,i){this.renderer=e;let a=()=>new b(r,r,I,{depthBuffer:!1,type:x,format:s,generateMipmaps:!0,minFilter:v,magFilter:n,wrapS:p,wrapT:p,anisotropy:i});this.size=r,this.color=a(),this.normal=a(),this.mat=new t({uniforms:{uLayer:{value:0},uNormalPass:{value:!1},uTexel:{value:1/r}},depthTest:!1,depthWrite:!1,toneMapped:!1,vertexShader:`varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:R}),this.scene=new d;let c=new S;c.setAttribute(`position`,new h(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));let l=new o(c,this.mat);l.frustumCulled=!1,this.scene.add(l),this.cam=new f(-1,1,1,-1,0,1)}async paint(e=()=>{}){let t=this.renderer,n=this.run=(this.run||0)+1;for(let r=0;r<14;r++){let i=r>=I;this.mat.uniforms.uLayer.value=r%I,this.mat.uniforms.uNormalPass.value=i;let a=i?this.normal:this.color;a.texture.generateMipmaps=r%I===6;let o=t.getRenderTarget(),s=t.autoClear;if(t.autoClear=!1,t.setRenderTarget(a,r%I),t.render(this.scene,this.cam),t.setRenderTarget(o),t.autoClear=s,e((r+1)/14),await new Promise(e=>setTimeout(e,0)),n!==this.run)return}}dispose(){this.color.dispose(),this.normal.dispose(),this.mat.dispose()}},B=900,V=21,H=class{constructor(e){this.world=e,this.count=0,this.data=new Float32Array(B*4),this.ranges=new Float32Array(12),this.planes=new Float32Array(24),this._m=new u,this._f=new w,this.inner=this.#e(e.H,e.N,8,8),this.outer=this.#e(e.O,e.ON,1,10),this.root=-e.ohalf,this.maxDist=1e9,this.max=B,this.stack=new Int32Array(192),this.mapLo=Math.min(...this.inner[7].lo),this.mapHi=Math.max(...this.inner[7].hi)}#e(e,t,n,r){let i=t/n,a=new Float32Array(i*i),o=new Float32Array(i*i),s=[];for(let r=0;r<i;r++)for(let s=0;s<i;s++){let c=1e9,l=-1e9,u=Math.min(t-1,(r+1)*n+1),d=Math.min(t-1,(s+1)*n+1);for(let i=Math.max(0,r*n-1);i<=u;i++)for(let r=Math.max(0,s*n-1);r<=d;r++){let n=e[i*t+r];n<c&&(c=n),n>l&&(l=n)}a[r*i+s]=c-V,o[r*i+s]=l+V}for(s.push({n:i,lo:a,hi:o});i>1&&s.length<=r;){let e=i/2,t=new Float32Array(e*e),n=new Float32Array(e*e);for(let r=0;r<e;r++)for(let s=0;s<e;s++){let c=2*r*i+2*s;t[r*e+s]=Math.min(a[c],a[c+1],a[c+i],a[c+i+1]),n[r*e+s]=Math.max(o[c],o[c+1],o[c+i],o[c+i+1])}i=e,a=t,o=n,s.push({n:i,lo:a,hi:o})}return s}setDetail(e){for(let t=0;t<12;t++)this.ranges[t]=80*2**t*e;this.ranges[11]=1e9}select(e){this._m.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),this._f.setFromProjectionMatrix(this._m,e.coordinateSystem,e.reversedDepth);for(let e=0;e<6;e++){let t=this._f.planes[e];this.planes[e*4]=t.normal.x,this.planes[e*4+1]=t.normal.y,this.planes[e*4+2]=t.normal.z,this.planes[e*4+3]=t.constant}return this.#t(e.position.x,e.position.y,e.position.z),this.count}#t(e,t,n){let{inner:r,outer:i,ranges:a,planes:o,data:s,stack:c,max:l}=this,u=this.world.half|0,d=this.world.ohalf|0,f=this.maxDist*this.maxDist,p=0,m=0;for(c[p++]=11,c[p++]=this.root|0,c[p++]=this.root|0,c[p++]=0;p>0;){let h=c[--p],g=c[--p],_=c[--p],v=c[--p],y=80<<v,b=_+y,x=g+y,S=v>0?v:1,C=80<<S,w=_>=-u&&g>=-u&&b<=u&&x<=u,T=w?r[S-1]:i[S-1],E=w?u:d,D=((g+E)/C|0)*T.n+((_+E)/C|0),O=T.lo[D],k=T.hi[D];if(!w&&v>8&&_<u&&g<u&&b>-u&&x>-u&&(this.mapLo<O&&(O=this.mapLo),this.mapHi>k&&(k=this.mapHi)),h===0){h=1;let e=!1;for(let t=0;t<24;t+=4){let n=o[t],r=o[t+1],i=o[t+2],a=o[t+3];if(n*(n>0?b:_)+r*(r>0?k:O)+i*(i>0?x:g)+a<0){e=!0;break}n*(n>0?_:b)+r*(r>0?O:k)+i*(i>0?g:x)+a<0&&(h=0)}if(e)continue}let A=e<_?_-e:e>b?e-b:0,j=t<O?O-t:t>k?t-k:0,M=n<g?g-n:n>x?n-x:0,N=A*A+j*j+M*M;if(N>f)continue;if(v>0){let t=a[v-1];if(N<t*t){let t=y>>1,r=e>_+t?t:0,i=n>g+t?t:0;for(let e=3;e>=0;e--)c[p++]=v-1,c[p++]=_+(e&1?t-r:r),c[p++]=g+(e&2?t-i:i),c[p++]=h;continue}}if(m>=l)break;let P=m++*4;s[P]=_,s[P+1]=g,s[P+2]=y/32,s[P+3]=v}this.count=m}};function U(e){let t=new i,n=new Float32Array(3267),r=new Float32Array(3267),a=new Uint16Array(6144);for(let e=0,t=0;e<33;e++)for(let i=0;i<33;i++,t+=3)n[t]=i,n[t+2]=e,r[t+1]=1;let o=0;for(let e=0;e<32;e++)for(let t=0;t<32;t++){let n=e*33+t,r=n+1,i=n+33,s=i+1;(t^e)&1?a.set([n,i,s,n,s,r],o):a.set([n,i,r,r,i,s],o),o+=6}return t.setAttribute(`position`,new h(n,3)),t.setAttribute(`normal`,new h(r,3)),t.setIndex(new h(a,1)),t.setAttribute(`aNode`,e),t}var W=e=>`vec3(${e.map(e=>e.toFixed(4)).join(`,`)})`,G=`
attribute highp vec4 aNode;                   // origine xz, pas de grille, niveau
uniform highp float uRanges[12];
varying highp vec3 vAtmosPos;
varying highp vec3 vTerrainPos;
${D}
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
`,K=`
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
  vec3 q = vec3(uv * s + 0.37, ${F.rock}.0); c *= mix(vec3(1.0), layerCol(${F.rock}, q.xy, dx * s, dy * s) / ${W(L[F.rock])}, w * 0.7);
  vec4 t = textureGrad(uLayerNormal, q, dx * s, dy * s); vec2 m = t.xy * 2.0 - 1.0; n += (s < 0.05 ? m.yx : m) * w; ao *= mix(1.0, t.a, w);
}
/** Une projection : paroi (grande échelle, 1 lecture), dalles (moyenne, 1), grain (près, 2). h : relief de la texture. */
void rockSide(vec2 uv, vec2 dx, vec2 dy, float a, float b, out vec2 n, out float h, inout vec3 c, inout float ao){
  const float s0 = ${(1/610).toFixed(7)}, s1 = ${(1/118).toFixed(7)}, s2 = ${(1/13).toFixed(6)}, s3 = ${(1/47).toFixed(6)}; const mat2 R = mat2(0.974, 0.225, -0.225, 0.974);
  vec4 t = textureGrad(uLayerNormal, vec3(uv * s0 + 0.13, ${F.cliff}.0), dx * s0, dy * s0); n = (t.xy * 2.0 - 1.0) * 1.9; h = t.z; ao *= mix(0.55, 1.0, t.a);
  if (b > 0.0) { t = textureGrad(uLayerNormal, vec3(R * uv * s1, ${F.cliff}.0), R * dx * s1, R * dy * s1); n += (t.xy * 2.0 - 1.0) * 1.15 * b; h = mix(h, h * 0.45 + t.z * 0.55, b); ao *= mix(1.0, t.a, b * 0.8); }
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
    nm = mix(vec4(o.xyz, ${.55.toFixed(2)}), nm, edge); sp = mix(so, sp, edge); s2 = mix(vec4(0.0, 0.0, 0.0, 1.0 - 0.35 * s), s2, edge);
  }
  // normale : relief + micro-relief analytique
  vec2 b = nm.xy * (255.0 / 127.5) - 128.0 / 127.5; float by = sqrt(max(0.04, 1.0 - dot(b, b))); vec2 sl = b / by;
  vec2 g1 = (d1.xy * 255.0 - 128.0) / 200.0, g2 = (d2.xy * 255.0 - 128.0) / 200.0 * ${(14/e*4/17.3).toFixed(4)}; float gf = 1.0 - smoothstep(3500.0, 9000.0, gDist);
  // le micro-relief projeté d'en haut s'étire en cannelures sur les parois : il s'y efface au profit de la texture latérale
  float lay = smoothstep(0.35, 0.78, by); g1 *= 0.25 + 0.75 * lay; g2 *= 0.45 + 0.55 * lay; sl += nm.a * (g1 * gf + vec2(g2.x * 0.8 + g2.y * 0.6, -g2.x * 0.6 + g2.y * 0.8)); vec3 N = normalize(vec3(sl.x, 1.0, sl.y));
  float fine = (d1.b - 0.5) * (0.35 + 0.65 * lay), mid = (d2.b - 0.5) * (0.5 + 0.5 * lay), conv = nm.b - 0.5; gAO = mix(0.56, 1.0, s2.a) * (1.0 + 0.5 * nm.a * (fine * gf + mid)) * clamp(1.0 + 0.9 * conv, 0.6, 1.12);
  vec2 bump = vec2(0.0); vec3 bent = vec3(0.0); float ao = 1.0;
  vec4 crown = vec4(0.5, 0.5, 0.45, 1.0); float cf = sp.r > 0.02 ? 1.0 - smoothstep(4500.0, 12000.0, gDist) : 0.0; vec2 cq = p / 104.0;
  if (cf > 0.0) crown = mix(crown, textureGrad(uLayerNormal, vec3(cq, ${F.canopy}.0), gDx / 104.0, gDy / 104.0), cf);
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
    vec3 g = layerTop(${F.grass}, ${W(L[F.grass])}, 1.0 / 7.3, 1.0 / 71.0, 0.35 * open, bump, ao);
    g *= mix(mix(vec3(0.78, 0.88, 0.8), vec3(1.25, 1.06, 1.02), sat(big + mid * 1.3 + fine * 0.35)), vec3(1.5, 1.02, 1.2), alt * 0.85) * (1.0 + 0.7 * conv);
    // alpages : plaques sèches et landes à rhododendrons
    g = mix(g, vec3(0.052, 0.058, 0.026), 0.65 * smoothstep(0.06, 0.2, d1.a - 0.5 + 0.7 * (d2.a - 0.5)) * smoothstep(1450.0, 1750.0, wp.y) * (1.0 - high)); g = mix(g, vec3(0.19, 0.155, 0.08), 0.5 * alt * smoothstep(0.02, 0.2, 0.5 - d2.a));
    vec3 f = sp.a > 0.02 ? mix(g, fieldColor(g, bump), sat(sp.a * 1.6 - 0.3)) : g;
    if (forest > 0.02) {
      float can = smoothstep(110.0, 420.0, gDist); vec3 fl = mix(g * vec3(0.4, 0.42, 0.45), vec3(0.04, 0.032, 0.018), 0.5), cc = ${W(L[F.canopy])};
      if (can > 0.0) { if (cf > 0.0) { cc = mix(cc, layerCol(${F.canopy}, cq, gDx / 104.0, gDy / 104.0) * 1.35, cf); bump += (crown.xy * 2.0 - 1.0) * 1.2 * cf * can * forest * open; } cc *= mix(vec3(0.75, 0.88, 0.95), vec3(1.5, 1.32, 0.9), sat(0.5 + 1.1 * mid + 0.5 * fine)); }
      f = mix(f, mix(fl, cc, can), forest);
    }
    float k = open * (1.0 - rock) * (1.0 - scree) * (1.0 - shore); col += f * k; left -= k;
  }
  if (rock * open > 0.02) { col += rock * open * rockColor(normalize(vec3(b.x, by, b.y)), lith, mid + 0.6 * (big - 0.5), 0.1 + 0.9 * smoothstep(0.42, 0.66, 0.7 * d2.a + 0.3 * d1.a), st, bent, ao) * clamp(1.0 + 0.9 * conv, 0.7, 1.3); }
  float sc = scree * open * (1.0 - rock); if (sc > 0.02) col += sc * layerTop(${F.scree}, ${W(L[F.scree])}, 1.0 / 11.0, 1.0 / 83.0, 0.7 * sc, bump, ao) * mix(vec3(0.68, 0.67, 0.67), vec3(1.05, 1.02, 0.96), lith) * (0.95 + 0.4 * mid);
  float gr = shore * open * (1.0 - rock) * (1.0 - scree); if (gr > 0.02) col += gr * layerTop(${F.scree}, ${W(L[F.scree])}, 1.0 / 5.0, 1.0 / 47.0, 0.4 * gr, bump, ao) * vec3(0.92, 0.9, 0.84);
  float town = s2.r * open; if (town > 0.02) { vec3 u = mix(vec3(0.15, 0.143, 0.128), vec3(0.09, 0.122, 0.048), smoothstep(-0.2, 0.06, fine + 0.6 * (d1.a - 0.5))); col = mix(col, u * (1.0 + 0.4 * fine), town * 0.6); }
  vec2 bs = vec2(0.0); if (gDist < 9000.0 && edge > 0.0) roads(col, bump, ao, snow);
  col = col * (1.0 - snow) / max(open, 0.02) * step(0.02, open) * 1.0; 
  if (snow > 0.01) { vec3 s = layerTop(${F.snow}, ${W(L[F.snow])}, 1.0 / 17.0, 1.0 / 150.0, 0.24 * snow, bs, ao); s = mix(${W(L[F.snow])}, s, 0.25); bump = mix(bump, bs, snow); bent *= 1.0 - 0.8 * snow; col += s * snow * (0.96 + 0.08 * fine); }
  gN = normalize(vec3(N.x / N.y + bump.x, 1.0, N.z / N.y + bump.y)); gN = normalize(gN + 0.8 * bent * rock * open); gAO = max(gAO * ao, 0.4); gSnow = snow; gFace = dot(vec3(b.x, by, b.y), uSunDir); gWetK = uWetness * (1.0 - snow);
  return col * (1.0 - 0.34 * gWetK);
}
`;function q(e){let t=new l({color:0xffffff});return t.name=`terrain`,t.onBeforeCompile=t=>{Object.assign(t.uniforms,e),t.vertexShader=`precision highp sampler2D;
`+t.vertexShader.replace(`#include <common>`,`#include <common>
`+G).replace(`#include <begin_vertex>`,`vec3 transformed = terrainVertex(); vAtmosPos = vTerrainPos = transformed;`).replace(`#include <project_vertex>`,`vec4 mvPosition = vec4(mat3(viewMatrix) * (transformed - cameraPosition), 1.0); gl_Position = projectionMatrix * mvPosition;`),t.fragmentShader=t.fragmentShader.replace(`void main() {`,`${K}
void main() {`).replace(`#include <map_fragment>`,`diffuseColor.rgb = terrainAlbedo();`).replace(`#include <normal_fragment_begin>`,`vec3 normal = normalize(mat3(viewMatrix) * gN); vec3 nonPerturbedNormal = normal;`).replace(`#include <aomap_fragment>`,`
        reflectedLight.indirectDiffuse *= sat(gAO); reflectedLight.directDiffuse *= mix(1.0, sat(gAO * 1.35), 0.5) * smoothstep(-0.04, 0.32, gFace); // paroi dos au soleil : le relief des textures n'y accroche pas de lumière
        { vec3 V = normalize(cameraPosition - vTerrainPos);
          if (gSnow > 0.05) { // neige : diffusion interne bleutée dans l'ombre, éclats de près
            float back = pow(sat(dot(-V, uSunDir)), 3.0); reflectedLight.indirectDiffuse += gSnow * diffuseColor.rgb * (uAmbSky * vec3(0.02, 0.045, 0.085) + uSunColor * 0.012 * back);
            if (gDist < 160.0) { vec2 q = vTerrainPos.xz * 22.0; float h = hash12(floor(q)), k = pow(sat(1.0 - abs(fract(h * 17.0 + dot(V, vec3(7.0, 3.0, 5.0))) - 0.5) * 9.0), 6.0) * step(0.93, h); reflectedLight.directDiffuse += k * 1.4 * gSnow * reflectedLight.directDiffuse * (1.0 - gDist / 160.0); }
          }
          if (gWetK > 0.02) { float F = (0.03 + 0.3 * pow(1.0 - sat(dot(V, gN)), 5.0)) * (1.0 - 0.8 * smoothstep(300.0, 2500.0, gDist)); vec3 R = reflect(-V, gN); R.y = abs(R.y); reflectedLight.indirectDiffuse += gWetK * F * skyColor(R) * sat(gAO); }
        }`).replace(`uniform highp sampler2D uNormalTex, uOuterNormal`,`vec2 detailUV2(vec2 p){ return vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 17.3 + vec2(0.37, 0.61); }
uniform highp sampler2D uNormalTex, uOuterNormal`)},t.customProgramCacheKey=()=>`terrain`,t}var J=class{constructor(e){this.ctx=e}async init(e=()=>{}){let{ctx:t}=this,{world:n,renderer:r,scene:i,quality:s}=t,c=Math.min(s.anisotropy,r.capabilities.getMaxAnisotropy());this.maps=await N(n,c,t=>e(t*.7)),this._sources=[T(this.maps.normal,t.canvas,()=>M(n,!1)),T(this.maps.outerNormal,t.canvas,()=>M(n,!0))],this.layers=new z(r,s.textureSize>=2048?1024:512,c),await this.layers.paint(t=>e(.7+t*.25));let l=P(n.roads);this.heightUniforms=E(n,this.maps.normal),this.uniforms={...this.heightUniforms,uRanges:{value:new Float32Array(12)},uOuterNormal:{value:this.maps.outerNormal},uSplat:{value:this.maps.splat},uSplat2:{value:this.maps.splat2},uDetailNormal:{value:this.maps.detailNormal},uRoadCells:{value:l.cells},uRoadSegs:{value:l.segs},uLayerColor:{value:this.layers.color.texture},uLayerNormal:{value:this.layers.normal.texture},uSnowLine:{value:n.meta.snowLine},uTreeLine:{value:n.meta.treeLine},uNearDist:{value:500}},this.tree=new H(n);let u=this.attr=new a(this.tree.data,4);u.setUsage(m),this.geometry=U(u),this.geometry.instanceCount=0,this.material=q(this.uniforms);let d=this.mesh=new o(this.geometry,this.material);d.name=`terrain`,d.frustumCulled=!1,d.receiveShadow=!0,d.matrixAutoUpdate=!1,d.renderOrder=5,i.add(d),this.applyQuality(s),this._off=t.bus.on(`quality`,e=>this.applyQuality(e)),this._restored=()=>{this.painting=this.layers.paint()},t.canvas.addEventListener(`webglcontextrestored`,this._restored),this.update(0),e(1)}applyQuality(e){let t=3.9*e.terrainDetail**.75;this.tree.setDetail(Math.max(2.9,t)),this.uniforms.uRanges.value.set(this.tree.ranges),this.tree.maxDist=Math.max(6e4,e.viewDistance*1.4),this.uniforms.uNearDist.value=e.id===`eco`?260:330+170*e.terrainDetail}update(){this.geometry.instanceCount=this.tree.select(this.ctx.camera),this.attr.clearUpdateRanges(),this.attr.addUpdateRange(0,this.tree.count*4),this.attr.needsUpdate=!0}dispose(){this._off?.(),this._sources.forEach(e=>e()),this.ctx.canvas.removeEventListener(`webglcontextrestored`,this._restored),this.ctx.scene.remove(this.mesh),this.geometry.dispose(),this.material.dispose(),this.layers.dispose();for(let e in this.maps)this.maps[e].dispose();for(let e of[`uHeightTex`,`uOuterTex`,`uDetailTex`,`uRoadCells`,`uRoadSegs`])this.uniforms[e].value.dispose()}};export{J as TerrainRenderer};