import{m as e,p as t}from"./index-B2eXqySr.js";import{$ as n,A as r,D as i,F as a,O as o,X as s,et as c,j as l,k as u,o as d,ot as f,p,y as m}from"./three-CW-1cMLF.js";import{t as h}from"./heightGlsl-BU5vJPSx.js";function g(e){let t=[],n=[],r=[],i=[];for(let a of e.lakes){let e=a.polygon,o=e.length,s=e.reduce((t,n,r)=>{let i=e[(r+1)%o];return t+n[0]*i[1]-i[0]*n[1]},0)>0?1:-1,l=e.map((t,n)=>{let r=e[(n+o-1)%o],i=e[(n+1)%o],a=i[0]-r[0],c=i[1]-r[1],l=s*26/(Math.hypot(a,c)||1);return new f(t[0]+c*l,t[1]-a*l)}),u=t.length/3;for(let e of l)t.push(e.x,a.level,e.y),n.push(0,0,0),r.push(0,0);for(let e of c.triangulateShape(l,[]))i.push(u+e[0],u+e[1],u+e[2])}for(let a of e.rivers){let e=a.points,o=e.length,s=-1,c=a.points[0][0]*7.3%97;for(let a=0;a<o;a++){let l=e[Math.max(0,a-1)],u=e[Math.min(o-1,a+1)],d=e[a],f=u[0]-l[0],p=u[2]-l[2],m=Math.hypot(f,p)||1,h=d[3]/2+9,g=Math.max(0,(l[1]-u[1])/m),_=Math.min(9,.9+Math.sqrt(g)*13),v=t.length/3;for(let e of[-1,1])t.push(d[0]-e*p*h/m,d[1],d[2]+e*f*h/m),n.push(f/m*_,p/m*_,d[3]/2),r.push(e*h/(d[3]/2),c);a<o-1&&(c+=Math.hypot(e[a+1][0]-d[0],e[a+1][2]-d[2])),s>=0&&!(e[a-1][1]-d[1]>14&&e[a-1][1]-d[1]>.5*Math.hypot(d[0]-e[a-1][0],d[2]-e[a-1][2]))&&i.push(s,s+1,v,v,s+1,v+1),s=v}}let a=new d;return a.setAttribute(`position`,new m(t,3)),a.setAttribute(`aFlow`,new m(n,3)),a.setAttribute(`aBank`,new m(r,2)),a.setIndex(i),a}function _(e){let t=[],n=[],r=[],a=[],s=[];for(let i of e.meta.waterfalls){let o=i.heading*Math.PI/180,c=Math.sin(o),l=-Math.cos(o),u=i.top-i.bottom,d=t.length/3,f=[],p=-5,m=i.top+.15,h=0;for(;h<90&&e.heightAt(i.x+c*h,i.z+l*h)>i.bottom+2;)h+=2;h=Math.max(9,h+3);for(let t=0;t<=14;t++){let n=t/14;p=-5+(h+5)*n**.62;let r=n<.08?i.top+.15:i.top-u*((n-.08)/.92)**1.35,a=-1e9;for(let t of[-.4,0,.4])a=Math.max(a,e.heightAt(i.x+c*p-l*t*i.width,i.z+l*p+c*t*i.width));m=Math.min(m,Math.max(r,Math.min(a+.9,i.top+.4))),f.push([p,m])}let g=0;f.forEach(([e,a],o)=>{o&&(g+=Math.hypot(e-f[o-1][0],a-f[o-1][1]));let s=i.width*(.5+o/14*.22);for(let u=0;u<=4;u++){let d=u/4*2-1,f=(1-d*d)*1.6*Math.min(1,o/3);t.push(i.x+c*(e+f)-l*d*s,a,i.z+l*(e+f)+c*d*s),n.push(d,g),r.push(o/14,i.width,(i.x*.013+i.z*.007)%1)}});for(let e=0;e<14;e++)for(let t=0;t<4;t++){let n=d+e*5+t,r=n+4+1;a.push(n,r,n+1,n+1,r,r+1)}let _=Math.min(12,6+Math.round(u/16));for(let e=0;e<_;e++){let t=e/_;s.push(i.x+c*(h+2+10*t),i.bottom+1+e%3*.05*u,i.z+l*(h+2+10*t),5+i.width*.5+u*.09+6*t,t,u)}}let c=new d;c.setAttribute(`position`,new m(t,3)),c.setAttribute(`uv`,new m(n,2)),c.setAttribute(`aInfo`,new m(r,3)),c.setIndex(a);let l=new i;l.setAttribute(`position`,new m([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3)),l.setIndex([0,1,2,2,1,3]);let f=new o(new Float32Array(s),6);return l.setAttribute(`aPos`,new u(f,4,0)),l.setAttribute(`aSeed`,new u(f,2,4)),l.instanceCount=s.length/6,{sheet:c,spray:l}}function v(e){let t=new Uint8Array(262144),n=new Float32Array(65536),i=[],a=7,o=()=>(a=a*16807%0x7fffffff)/0x7fffffff;for(let e=0;e<46;e++){let e=2+Math.floor(20*o()*o()*1.4),t=(o()*2-1)*2.4,n=Math.round(e*Math.cos(t)),r=Math.round(e*Math.sin(t));i.push([n,r,o()*6.283,1/(1.2+Math.hypot(n,r))])}for(let e=0;e<256;e++)for(let t=0;t<256;t++){let r=0;for(let n of i){let i=Math.sin((n[0]*t+n[1]*e)/256*6.28318+n[2]);r+=n[3]*(1-Math.abs(i)*1.1+.3*i)}n[e*256+t]=r}for(let e=0;e<256;e++)for(let r=0;r<256;r++){let i=(e*256+r)*4,a=(t,i)=>n[(e+i&255)*256+(r+t&255)],o=e=>Math.max(0,Math.min(255,128+e*170));t[i]=o(a(-1,0)-a(1,0)),t[i+1]=o(a(0,-1)-a(0,1)),t[i+2]=Math.max(0,Math.min(255,128+a(0,0)*45)),t[i+3]=Math.max(0,Math.min(255,128+70*(a(71,13)-a(29,133))))}let c=new p(t,256,256);return c.wrapS=c.wrapT=s,c.magFilter=r,c.minFilter=l,c.generateMipmaps=!0,c.anisotropy=e,c.needsUpdate=!0,c}var y=`#ifdef TONE_MAPPING
  gl_FragColor.rgb /= max(gl_FragColor.a, 1e-3);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef TONE_MAPPING
  gl_FragColor.rgb *= gl_FragColor.a;
  #endif`,b=`
vec4 projectPulled(vec3 wp){ vec3 r = wp - cameraPosition; float d = length(r);
#ifdef USE_REVERSED_DEPTH_BUFFER
  float k = clamp((d - 1500.0) * 1.5e-7, 0.0, 0.002); // précision suffisante : seul l'écart de maillage lointain reste à couvrir
#else
  float k = clamp((d - 500.0) * 1.1e-6, 0.0, 0.012);
#endif
  return projectionMatrix * vec4(mat3(viewMatrix) * r * (1.0 - k), 1.0); }
`,x=`
precision highp float;
attribute vec3 aFlow; attribute vec2 aBank; varying vec3 vWp; varying vec3 vFlow; varying vec2 vBank;
${b}
void main(){ vWp = position; vFlow = aFlow; vBank = aBank; gl_Position = projectPulled(position); }`,S=`
precision highp float; precision highp int;
${t}
${h}
varying vec3 vWp; varying vec3 vFlow; varying vec2 vBank;
uniform sampler2D uWaves, uSplat; uniform int uSteps; uniform vec2 uWind;
vec3 wave(vec2 uv){ vec4 t = texture2D(uWaves, uv); return vec3((t.xy * 255.0 - 128.0) / 170.0, t.a); }
/** Couleur d'un versant vu dans le reflet, reconstituée depuis les masques. */
vec3 slopeColor(vec3 q, float shore){
  vec2 uv = (q.xz + uMapInfo.x) * uMapInfo.w; vec4 s = textureLod(uSplat, uv, 2.0), n = textureLod(uNormalTex, uv, 1.5); vec2 b = n.xy * 2.0 - 1.0; vec3 N = vec3(b.x, sqrt(max(0.05, 1.0 - dot(b, b))), b.y);
  vec3 a = mix(vec3(0.1, 0.13, 0.045), vec3(0.028, 0.05, 0.022), s.r); a = mix(a, vec3(0.25, 0.24, 0.22), s.b); a = mix(a, vec3(0.8, 0.85, 0.92), max(s.g, smoothstep(2500.0, 3100.0, q.y) * smoothstep(0.55, 0.8, N.y)));
  a = mix(a, vec3(0.17, 0.165, 0.12), shore * 0.7); // grève
  return applyAtmos(a / 3.14159 * (uSunColor * max(dot(N, uSunDir), 0.0) * terrainShadow(q) + mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5)), q);
}
/** Reflet des versants : marche courte dans la carte de hauteurs. Les crêtes frôlées comptent en partie : silhouette douce, sans damier. */
vec3 reflection(vec3 P, vec3 R, float soft){
  vec3 sky = skyColor(R); if (uSteps == 0 || R.y > 0.75) return sky;
  float t = 16.0, k = pow(9000.0 / 16.0, 1.0 / float(uSteps)), prev = 0.0, best = 1.0, tb = 0.0;
  for (int i = 0; i < uSteps; i++) {
    vec3 q = P + R * t; if (q.y > 4400.0 || !terrainInside(q.xz)) break;
    float c = (q.y - (t < 500.0 ? terrainHeightFast(q.xz) : texelFetch(uHeightTex, ivec2((q.xz + uMapInfo.x) * uMapInfo.y + 0.5), 0).r)) / t;
    if (c < best) { best = c; tb = t; }
    if (c < 0.0) { for (int j = 0; j < 4; j++) { float m = 0.5 * (prev + t); q = P + R * m; if (terrainHeightFast(q.xz) > q.y) t = m; else prev = m; } tb = t; break; }
    prev = t; t *= k;
  }
  float cover = (1.0 - smoothstep(0.0, soft, best)) * (1.0 - smoothstep(6500.0, 9000.0, tb)); if (cover < 0.01) return sky;
  vec3 q = P + R * tb; q.y = min(q.y, terrainHeightFast(q.xz)); return mix(sky, slopeColor(q, 1.0 - smoothstep(3.0, 14.0, q.y - P.y)), cover);
}
void main(){
  vec3 V = cameraPosition - vWp; float dist = length(V); V /= dist; bool river = vFlow.z > 0.0; vec2 p = vWp.xz;
  float ground = dist < 500.0 && terrainInside(p) ? gridCubic(uHeightTex, (p + uMapInfo.x) * uMapInfo.y) : terrainHeightFast(p), depth = vWp.y - ground, px = fwidth(depth);
  // trait de côte lissé au pixel
  float shoreA = smoothstep(-0.05 - px * 0.6, 0.4 + px * 0.6, depth), speed = length(vFlow.xy), foam = 0.0; vec2 n; float noise;
  if (river) {
    float e = abs(vBank.x), fw = fwidth(vBank.x); shoreA *= 1.0 - smoothstep(1.0, 1.0 + 2.6 / vFlow.z + fw, e);
    float T = uTime * 0.45, f0 = fract(T), f1 = fract(T + 0.5), w = abs(f0 * 2.0 - 1.0); vec2 dir = vFlow.xy / max(speed, 1e-3), q = vec2(vBank.x * vFlow.z, vBank.y * 0.45), s = vec2(0.0, speed * 0.45 / 0.45);
    vec3 a = wave((q - s * f0) / 21.0), b = wave((q - s * f1) / 21.0 + 0.37), m = mix(a, b, w), c = mix(wave((q - s * f0) / 7.3), wave((q - s * f1) / 7.3 + 0.61), w);
    vec2 l = m.xy * 0.75 + c.xy * 0.6; n = (vec2(-dir.y, dir.x) * l.x + dir * l.y) * (0.35 + 0.16 * speed); noise = mix(m.z, c.z, 0.45);
    float brook = 1.0 - smoothstep(5.0, 16.0, vFlow.z);   // torrent étroit : radiers dès les faibles pentes
    foam = smoothstep(3.0 - 2.0 * brook, 9.0, speed) * smoothstep(0.52, 0.82, noise + 0.01 * speed) + 0.5 * smoothstep(0.72, 1.0, e) * smoothstep(1.6, 4.0, speed) * smoothstep(0.45, 0.65, noise);
  } else {
    vec2 w = uWind * uTime; vec3 a = wave((p + w * 0.55) / 34.0), b = wave((vec2(p.y, -p.x) + w.yx * 0.4) / 13.0), c = wave((p * mat2(0.8, 0.6, -0.6, 0.8) - w * 1.2) / 163.0), gust = wave((p + w * 2.0) / 1900.0);
    float g = 0.35 + 0.9 * smoothstep(0.35, 0.7, gust.z); n = (a.xy * 0.34 + vec2(-b.y, b.x) * 0.24 + c.xy * 0.3) * g * (0.8 + 0.05 * length(uWind)); noise = mix(a.z, b.z, 0.5);
    float edge = 1.0 - smoothstep(0.0, 1.1, depth - 0.25 * sin(uTime * 0.8 + p.x * 0.07 + p.y * 0.05)); foam = 0.55 * edge * smoothstep(0.42, 0.62, noise);
  }
  float far = smoothstep(150.0, 5000.0, dist); n *= mix(1.0, 0.28, far); foam *= 1.0 - 0.6 * smoothstep(1500.0, 6000.0, dist);
  vec3 N = normalize(vec3(n.x, 1.0, n.y)); float nv = max(dot(N, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0) * mix(1.0, 0.72, far);
  // rides du reflet : amorties en incidence rasante, où elles descendent sous le pixel
  float ripple = 0.4 * smoothstep(0.0, 0.35, V.y) + 0.07; vec3 R = reflect(-V, normalize(vec3(n.x * ripple, 1.0, n.y * ripple))); R.y = max(abs(R.y), 0.015); R = normalize(R);
  float shade = sunVisibility(vWp), d = max(depth, 0.0) / max(0.25, 0.35 + 0.65 * V.y);
  vec3 lit = (uSunColor * max(uSunDir.y, 0.0) * shade + uAmbSky) / 3.14159;
  // eau de fonte : farine glaciaire turquoise, plus dense au large
  vec3 body = mix(vec3(0.05, 0.27, 0.27), vec3(0.008, 0.078, 0.115), smoothstep(1.0, 26.0, depth)); if (river) body = mix(vec3(0.085, 0.17, 0.15), vec3(0.05, 0.125, 0.125), smoothstep(0.5, 2.5, depth)) * (vFlow.z < 16.0 ? vec3(0.95, 0.86, 0.8) : vec3(1.0));
  float T = exp(-d * (river ? 0.75 : 0.42)), H = pow(max(dot(N, normalize(V + uSunDir)), 0.0), mix(700.0, 160.0, far));
  vec3 spec = uSunColor * shade * H * mix(5.0, 2.6, far) * (0.02 + 0.98 * pow(1.0 - max(dot(V, normalize(V + uSunDir)), 0.0), 5.0)) * 4.0;
  vec3 col = body * lit * (1.0 - T) * (1.0 - F) + reflection(vWp, R, 0.035 + 0.14 * ripple) * F + spec; float a = 1.0 - T * (1.0 - F);
  foam = clamp(foam, 0.0, 0.75); col = mix(col, vec3(0.86, 0.9, 0.92) * lit * 1.05, foam); a = mix(a, 1.0, foam);
  // les filets d'eau plus fins qu'un pixel se fondent
  if (river) shoreA *= mix(1.0, clamp(vFlow.z * 1.6 / (dist * 0.0012), 0.0, 1.0), step(1000.0, dist)) * (1.0 - smoothstep(14000.0, 26000.0, dist));
  a *= shoreA; if (a < 0.004) discard; vec4 fog = atmosFog(vWp); gl_FragColor = vec4(col * shoreA * fog.a + fog.rgb * a, a);
  ${y}
}`,C=`
precision highp float;
attribute vec3 aInfo; varying vec2 vUv; varying vec3 vInfo, vWp;
${b}
void main(){ vUv = uv; vInfo = aInfo; vWp = position; gl_Position = projectPulled(position); }`,w=`
precision highp float;
${t}
varying vec2 vUv; varying vec3 vInfo, vWp; uniform sampler2D uWaves;
void main(){
  float dist = distance(cameraPosition, vWp), y = vUv.y, x = vUv.x * vInfo.y * 0.5, t = uTime * 17.0;
  // la chute accélère : motifs étirés vers le bas
  float a = texture2D(uWaves, vec2(x / 9.0 + vInfo.z, (y - t) / 62.0)).a, b = texture2D(uWaves, vec2(x / 3.7 - vInfo.z, (y - t * 1.25) / 27.0)).a, c = texture2D(uWaves, vec2(x / 17.0, (y - t * 0.8) / 118.0 + vInfo.z)).b;
  float v = 0.4 * a + 0.3 * b + 0.3 * c, side = 1.0 - smoothstep(0.55 + 0.4 * (a - 0.4), 1.0, abs(vUv.x));
  float k = smoothstep(0.3, 0.62, v + 0.28 * (1.0 - vInfo.x)) * side * smoothstep(0.0, 0.05, vInfo.x) * (1.0 - 0.35 * smoothstep(0.75, 1.0, vInfo.x)); k = mix(k, 0.72 * side, smoothstep(1500.0, 6000.0, dist)); if (k < 0.01) discard;
  vec3 lit = (uSunColor * sunVisibility(vWp) * (0.35 + 0.5 * max(uSunDir.y, 0.0)) + mix(uAmbSky, vec3(dot(uAmbSky, vec3(0.3, 0.5, 0.2))), 0.55) * 0.6) / 3.14159, col = mix(vec3(0.5, 0.68, 0.72), vec3(0.93, 0.95, 0.97), smoothstep(0.35, 0.7, v)) * lit * 0.6;
  vec4 f = atmosFog(vWp); gl_FragColor = vec4((col * f.a + f.rgb) * k, k);
  ${y}
}`,T=`
precision highp float;
attribute vec4 aPos; attribute vec2 aSeed; varying vec2 vUv; varying vec3 vWp; varying float vA;
uniform float uTime; uniform vec2 uWind;
void main(){
  float life = fract(uTime * (0.16 + 0.07 * aSeed.x) + aSeed.x * 7.31), s = aPos.w * (0.55 + 1.1 * life); vec3 c = aPos.xyz; c.y += life * (3.0 + aSeed.y * 0.13); c.xz += uWind * life * 3.0; c.x += sin(aSeed.x * 40.0 + life * 2.0) * 3.0;
  float d = distance(c, cameraPosition); vA = sin(life * 3.14159) * 0.2 * (1.0 - smoothstep(3500.0, 7000.0, d)) * smoothstep(4.0, 30.0, d); vUv = position.xy;
  vec3 v = (viewMatrix * vec4(c, 1.0)).xyz; v.xy += position.xy * s; v *= 1.0 - min(0.02, s * 0.6 / max(d, 1.0)); vWp = c; gl_Position = vA <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v, 1.0);
}`,E=`
precision highp float;
${t.replace(/uniform highp float uTime;/,`uniform highp float uTime;`)}
varying vec2 vUv; varying vec3 vWp; varying float vA; uniform sampler2D uWaves;
void main(){
  float r = length(vUv), n = texture2D(uWaves, vUv * 0.16 + vWp.xz * 0.013 + uTime * 0.01).a, k = vA * smoothstep(1.0, 0.1, r + 0.5 * (n - 0.5)); if (k < 0.004) discard;
  vec3 V = normalize(vWp - cameraPosition), lit = (uSunColor * sunVisibility(vWp) * (0.35 + 1.6 * pow(max(dot(V, uSunDir), 0.0), 4.0)) + mix(uAmbSky, vec3(dot(uAmbSky, vec3(0.3, 0.5, 0.2))), 0.55) * 0.6) / 3.14159;
  vec4 f = atmosFog(vWp); gl_FragColor = vec4((lit * 0.5 * f.a + f.rgb) * k, k);
  ${y}
}`,D={eco:6,balanced:11,high:17,ultra:28},O=class{constructor(e){this.ctx=e,this.meshes=[]}async init(t=()=>{}){let{ctx:r}=this,i=r.systems.terrain;if(!i)throw Error(`Water requiert le système terrain`);this.waves=v(Math.min(8,r.quality.anisotropy)),t(.3),await new Promise(e=>setTimeout(e,0)),this.wind={value:new f(2,1)},this.steps={value:0};let o={uWaves:{value:this.waves},uWind:this.wind},s=(t,r,i,a)=>new n({vertexShader:t,fragmentShader:r,uniforms:{...e,...o,...i},transparent:!0,premultipliedAlpha:!0,blending:5,blendSrc:201,blendDst:205,side:2,...a}),c=(e,t,n)=>{let i=new a(e,t);return i.frustumCulled=!1,i.renderOrder=n,i.matrixAutoUpdate=!1,r.scene.add(i),this.meshes.push(i),i};this.surface=c(g(r.world.meta),s(x,S,{...i.heightUniforms,uSplat:{value:i.maps.splat},uSteps:this.steps},{depthWrite:!0}),-1e3),this.surface.name=`eau`,t(.6),await new Promise(e=>setTimeout(e,0));let l=_(r.world);this.falls=c(l.sheet,s(C,w,{},{depthWrite:!1}),-999),this.falls.name=`cascades`,this.spray=c(l.spray,s(T,E,{},{depthWrite:!1}),-998),this.spray.name=`embruns`,this.applyQuality(r.quality),this._off=r.bus.on(`quality`,e=>this.applyQuality(e)),t(1)}applyQuality(e){this.steps.value=D[e.id]??9}update(){let e=this.ctx.env.wind;e&&this.wind.value.set(e.x,e.z).clampLength(.5,12).multiplyScalar(.55)}dispose(){this._off?.();for(let e of this.meshes)this.ctx.scene.remove(e),e.geometry.dispose(),e.material.dispose();this.waves.dispose()}};export{O as Water};