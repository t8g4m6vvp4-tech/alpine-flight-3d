import{m as e,p as t}from"./index-B2eXqySr.js";import{$ as n,C as r,D as i,E as a,F as o,_ as s,a as c}from"./three-CW-1cMLF.js";import{n as l}from"./MissionSystem-CN-IjE69.js";var u=48,d=0,f=1,p=2,m=3,h=4,g=5,_=6,v=7,y=`
attribute vec4 iPos; attribute vec4 iAxis; attribute vec4 iState; // centre+rayon ; normale+forme ; état, instant, rang, arrivée
uniform float uClock;
varying vec4 vState; varying float vShape;
mat3 gateBasis(vec3 n){
  vec3 r = abs(n.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-n.z, 0.0, n.x));
  return mat3(r, cross(r, n), n);
}
float gateRadius(float a, float s){
  float c = abs(cos(a)), d = abs(sin(a));
  return s > 0.5 ? pow(pow(c, 5.0) + pow(d, 5.0), -0.2) : 1.0;
}`,b=`
vec3 gateColor(float st){
  if (st > 6.5) return vec3(1.0, 0.33, 0.06);
  if (st > 5.5) return vec3(0.10, 0.62, 1.0);
  if (st > 4.5) return vec3(1.0, 0.07, 0.04);
  if (st > 3.5) return vec3(0.16, 1.0, 0.42);
  if (st > 2.5) return vec3(1.0, 0.42, 0.04);
  return vec3(0.10, 0.62, 1.0);
}`,x=class{constructor(e){this.ctx=e,this.clock={value:0},this.n=0,this.gates=null,this.course=null,this.active=-1,this.hideAt=1/0,this.pos=new a(new Float32Array(192),4),this.axis=new a(new Float32Array(192),4),this.state=new a(new Float32Array(192),4),this.cPos=new a(new Float32Array(104),4),this.cDir=new a(new Float32Array(104),4);for(let e of[this.pos,this.axis,this.state,this.cPos,this.cDir])e.setUsage(s);this.group=new r,this.group.name=`missions`,this.body=this._mesh(C(),D(this.clock),0),this.glow=this._mesh(w(),O(this.clock),5),this.trail=this._mesh(T(),k(this.clock),6);for(let e of[this.body,this.glow]){let t=e.geometry;t.setAttribute(`iPos`,this.pos),t.setAttribute(`iAxis`,this.axis),t.setAttribute(`iState`,this.state)}this.trail.geometry.setAttribute(`iPos`,this.cPos),this.trail.geometry.setAttribute(`iDir`,this.cDir),e.scene.add(this.group)}_mesh(e,t,n){let r=new o(e,t);return e.instanceCount=0,r.frustumCulled=!1,r.renderOrder=n,r.matrixAutoUpdate=!1,r.castShadow=r.receiveShadow=!1,this.group.add(r),r}_put(e,t,n,r=0){this.pos.setXYZW(e,t.x,t.y,t.z,t.radius),this.axis.setXYZW(e,t.nx,t.ny,t.nz,t.shape||0),this.state.setXYZW(e,n,this.clock.value,e,r)}_commit(e){this.n=e,this.body.geometry.instanceCount=this.glow.geometry.instanceCount=e,this.hideAt=1/0,this.pos.needsUpdate=this.axis.needsUpdate=this.state.needsUpdate=!0}setCourse(e,t){this.gates=e,this.course=t,this.active=-1;let n=Math.min(u,e.length);for(let r=0;r<n;r++)this._put(r,e[r],f,r===e.length-1&&t?1:0);this._commit(n),this._trail(-1)}setLanding(e,t,n){this.gates=null,this.course=null;let r=Math.min(47,e.length),i=Math.hypot(1,n.slope);for(let t=0;t<r;t++)this._put(t,e[t],_);this._put(r,{x:t.x,y:t.y+.35,z:t.z,nx:-n.slope*n.sx/i,ny:1/i,nz:-n.slope*n.sz/i,radius:Math.min(11,n.width*.4),shape:0},v),this._commit(r+1),this._trail(-1)}setZone(e){this.gates=this.course=null,this._put(0,{x:e.x,y:e.y,z:e.z,nx:0,ny:1,nz:0,radius:.01,shape:0},d),this._commit(1),this._trail(-1)}_mark(e,t){e<0||e>=this.n||(this.state.setX(e,t),this.state.setY(e,this.clock.value),this.state.needsUpdate=!0)}setActive(e){this.active=e,this._mark(e,m),this._mark(e+1,p),this._trail(e)}pass(e){this._mark(e,h)}miss(e){this._mark(e,g)}finish(){this.hideAt=this.clock.value+1.6,this._trail(-1)}clear(){this.n=0,this.gates=this.course=null,this.hideAt=1/0,this.body.geometry.instanceCount=this.glow.geometry.instanceCount=this.trail.geometry.instanceCount=0}_trail(e){let t=this.gates,n=this.course,r=this.trail.geometry;if(e<0||!t||!n||e>=t.length){r.instanceCount=0;return}let i=e>0?t[e-1].s:0,a=t[e].s,o=e+1<t.length?t[e+1].s:a,s=0,c=(r,i,a,o)=>{for(let c=1;c<=a;c++){let u=r+(i-r)*c/(a+1),d=l(n.path,n.ds,u),f=l(n.path,n.ds,u+20),p=Math.hypot(f.x-d.x,f.y-d.y,f.z-d.z)||1;this.cPos.setXYZW(s,d.x,d.y,d.z,t[e].radius*.2),this.cDir.setXYZW(s,(f.x-d.x)/p,(f.y-d.y)/p,(f.z-d.z)/p,o+1e-4*s),s++}};c(i,a,15,1),o>a&&c(a,o,11,.45),r.instanceCount=s,this.cPos.needsUpdate=this.cDir.needsUpdate=!0}update(e){this.clock.value+=e,this.clock.value>this.hideAt&&this.clear(),this.group.visible=this.n>0}dispose(){this.ctx.scene.remove(this.group);for(let e of[this.body,this.glow,this.trail])e.geometry.dispose(),e.material.dispose()}};function S(e,t){let n=new i;return n.setAttribute(`position`,new c(new Float32Array(e),3)),n.setIndex(t),n}function C(e=80,t=6){let n=[],r=[];for(let r=0;r<=e;r++)for(let i=0;i<=t;i++)n.push(r/e*Math.PI*2,i/t*Math.PI*2,0);for(let n=0;n<e;n++)for(let e=0;e<t;e++){let i=n*(t+1)+e,a=i+t+1;r.push(i,a,i+1,a,a+1,i+1)}return S(n,r)}function w(){return S([-1,-1,0,1,-1,0,1,1,0,-1,1,0,-1,0,1,1,0,1,1,1,1,-1,1,1],[0,1,2,0,2,3,4,5,6,4,6,7])}function T(){return S([-1,0,.55,0,0,-.65,1,0,.55,1,0,1.05,0,0,-.1,-1,0,1.05],[0,1,4,0,4,5,1,2,3,1,3,4])}var E=(t,r,i,a={})=>new n({uniforms:{...e,uClock:t},vertexShader:r,fragmentShader:i,...a}),D=e=>E(e,`
precision highp float;
${y}
varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vUv2;
void main(){
  float st = iState.x, R = iPos.w, e = clamp((uClock - iState.y) / 0.75, 0.0, 1.0), dist = distance(cameraPosition, iPos.xyz);
  float gone = st > 3.5 && st < 5.5 ? e : 0.0;
  float thick = st > 6.5 ? 0.09 * R : clamp(R * 0.045, 0.7, 2.8);
  if (st > 2.5 && st < 3.5) thick *= 1.25;
  if (st > 5.5 && st < 6.5) thick *= 0.55;
  thick = min(max(thick, dist * 0.0011), R * 0.16) * (1.0 - gone) * step(0.5, st);
  R *= 1.0 + gone * (st < 4.5 ? 0.45 : 0.0);
  float a = position.x, b = position.y, f = gateRadius(a, iAxis.w);
  vec2 d = vec2(cos(a), sin(a));
  // normale du contour par différence finie : exacte pour le cercle comme pour le cadre
  float g = gateRadius(a + 0.01, iAxis.w); vec2 t = vec2(cos(a + 0.01), sin(a + 0.01)) * g - d * f, o = normalize(vec2(t.y, -t.x));
  float flat_ = st > 6.5 ? 0.25 : 1.7;               // profil plat, plus profond que large
  vec3 p = vec3(d * f * R + o * cos(b) * thick, sin(b) * thick * flat_);
  mat3 M = gateBasis(iAxis.xyz);
  vec4 w = vec4(iPos.xyz + M * p, 1.0);
  vWorld = w.xyz; vNormalW = M * normalize(vec3(o * cos(b), sin(b) / flat_)); vUv2 = vec2(a / 6.2831853, b); vState = iState; vShape = iAxis.w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,`
precision highp float;
${t}
${b}
uniform float uClock;
varying vec4 vState; varying float vShape; varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vUv2;
void main(){
  float st = vState.x; vec3 n = normalize(vNormalW), c = gateColor(st);
  bool next = st > 2.5 && st < 3.5;
  float seg = fract(vUv2.x * (vShape > 0.5 ? 24.0 : 20.0) + (next ? uClock * 0.55 : 0.0)), w = fwidth(seg) + 1e-4;
  float dash = smoothstep(0.5 - w, 0.5 + w, seg) * (1.0 - smoothstep(1.0 - w, 1.0, seg));
  float far_ = clamp(w * 2.2 - 0.3, 0.0, 1.0); dash = mix(dash, 0.5, far_);
  float amount = next ? mix(1.15, 2.8, dash) * (0.88 + 0.12 * sin(uClock * 5.0)) : st > 3.5 && st < 5.5 ? 2.6 : st > 6.5 ? 2.0 : st > 5.5 ? 1.0 : st > 1.5 ? mix(0.5, 1.1, dash) : mix(0.22, 0.6, dash);
  vec3 base = mix(vec3(0.75), vec3(0.06, 0.07, 0.09), dash);
  if (vState.w > 0.5 && st < 3.5) { base = mix(vec3(0.02), vec3(0.95), dash); c = mix(c, vec3(1.0, 0.85, 0.6), 0.55); }  // arrivée : damier clair
  vec3 lit = base / 3.14159 * (uSunColor * sunVisibility(vWorld) * max(dot(n, uSunDir), 0.0) + mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5));
  float lum = 0.55 + 0.45 * clamp(1.0 - uNight, 0.0, 1.0);
  gl_FragColor = vec4(applyAtmos(lit * 0.7 + c * amount * lum * 1.6, vWorld), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`),O=e=>E(e,`
precision highp float;
${y}
varying vec3 vWorld; varying vec3 vQ;
void main(){
  float st = iState.x, R = iPos.w, dist = distance(cameraPosition, iPos.xyz);
  bool beam = position.z > 0.5, next = st > 2.5 && st < 3.5, after = st > 1.5 && st < 2.5;
  vec3 w = iPos.xyz;
  if (beam) {
    float width = max(R * 0.05, dist * 0.0024), top = R * (iAxis.w > 0.5 ? 1.0 : 1.04);
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - iPos.xyz) + vec3(1e-5, 0.0, 0.0));
    w += side * position.x * width + vec3(0.0, top + position.y * (next ? R * 9.0 + 60.0 : R * 4.0 + 30.0), 0.0);
    if (!next && !after && st < 6.5) w = iPos.xyz;      // dégénéré : pas de faisceau
    vQ = vec3(position.x, position.y, 1.0);
  } else {
    float k = st > 3.5 && st < 4.5 ? 1.9 : 1.35;
    w += gateBasis(iAxis.xyz) * vec3(position.xy * k * R, 0.0);
    if (st < 1.5 || st > 4.5) w = iPos.xyz;
    vQ = vec3(position.xy * k, 0.0);
  }
  vWorld = w; vState = iState; vShape = iAxis.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,`
precision highp float;
${t}
${b}
uniform float uClock;
varying vec4 vState; varying float vShape; varying vec3 vWorld; varying vec3 vQ;
void main(){
  float st = vState.x, a; vec3 c = gateColor(st);
  bool next = st > 2.5 && st < 3.5;
  if (vQ.z > 0.5) {
    float x = 1.0 - abs(vQ.x), y = 1.0 - vQ.y;
    a = x * x * y * y * (next ? 0.9 : 0.35);
  } else {
    vec2 q = abs(vQ.xy);
    float r = vShape > 0.5 ? pow(pow(q.x, 5.0) + pow(q.y, 5.0), 0.2) : length(q), e = (uClock - vState.y) / 0.75;
    if (st > 3.5) {                                   // franchissement : onde verte
      float f = 1.0 + 0.7 * e; a = exp(-abs(r - f) * 14.0) * max(0.0, 1.0 - e) * 1.3 + 0.25 * max(0.0, 1.0 - e * 2.2) * step(r, f);
    } else {
      float rim = exp(-abs(r - 1.0) * 11.0), wave = fract(r - uClock * 0.45);
      a = rim * (next ? 0.5 : 0.18) + (next ? step(r, 1.0) * (0.03 + 0.10 * r * r * smoothstep(0.7, 1.0, wave)) : 0.0);
    }
    a *= smoothstep(1.9, 1.5, r);
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(c * a * 1.7 * (1.0 - atmosAmount(vWorld)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,{transparent:!0,depthWrite:!1,side:2,blending:2}),k=e=>E(e,`
precision highp float;
attribute vec4 iPos; attribute vec4 iDir;
uniform float uClock;
varying vec3 vWorld; varying float vA;
void main(){
  vec3 f = iDir.xyz, r = normalize(cross(f, cameraPosition - iPos.xyz) + vec3(1e-4, 0.0, 0.0));
  float dist = distance(cameraPosition, iPos.xyz), strength = floor(iDir.w * 100.0 + 0.05) / 100.0, k = (iDir.w - strength) * 10000.0;
  vec3 w = iPos.xyz + (r * position.x - f * position.z * 1.5) * max(iPos.w, dist * 0.008);
  float run = fract(uClock * 0.9 - k * 0.085);
  vA = strength * (0.35 + 0.65 * pow(run, 3.0)) * smoothstep(70.0, 220.0, dist) * (1.0 - smoothstep(1800.0, 3200.0, dist));
  vWorld = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,`
precision highp float;
${t}
varying vec3 vWorld; varying float vA;
void main(){
  if (vA < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0, 0.5, 0.1) * vA * 3.2 * (1.0 - atmosAmount(vWorld)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,{transparent:!0,depthWrite:!1,side:2,blending:2});export{x as GateField};