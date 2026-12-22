import{m as e,p as t}from"./index-B2eXqySr.js";import{$ as n,D as r,E as i,F as a,a as o,o as s,st as c}from"./three-CW-1cMLF.js";import{r as l}from"./noise-C_YqWykr.js";var u=6e3,d=5e3,f=30,p=new c,m=new c,h=e=>e-Math.floor(e);function g(s,u){let d=l(u?12:11),p=new Float32Array(s*4);for(let e=0;e<p.length;e++)p[e]=d();let m=new r;m.setAttribute(`position`,new o(new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]),3)),m.setIndex([0,1,2,0,2,3]),m.setAttribute(`aSeed`,new i(p,4));let h={...e,uOffset:{value:new c},uStreak:{value:new c(0,-.2,0)},uAmount:{value:0},uPx:{value:.002},uNearCut:{value:.8}},g=new n({uniforms:h,transparent:!0,depthWrite:!1,defines:u?{SNOW:1}:{},side:2,vertexShader:`
    attribute vec4 aSeed;
    uniform vec3 uOffset, uStreak; uniform float uPx, uNearCut, uTime;
    varying vec2 vQ; varying float vA; varying highp vec3 vP;
    void main(){
      vec3 c = (fract(aSeed.xyz + uOffset) - 0.5) * ${f.toFixed(1)};
      #ifdef SNOW
        c += vec3(sin(uTime * 1.3 + aSeed.w * 40.0), sin(uTime * 0.9 + aSeed.w * 71.0) * 0.4, cos(uTime * 1.1 + aSeed.w * 23.0)) * 0.35;
      #endif
      float dist = length(c), len = max(length(uStreak), 1e-4);
      vec3 dir = uStreak / len;
      vec3 side = cross(dir, c / max(dist, 1e-3));
      side /= max(length(side), 1e-3);
      #ifdef SNOW
        float w = max(0.011 + 0.012 * aSeed.w, dist * uPx * 0.9), l = max(len, w * 2.0);
      #else
        float w = max(0.0028, dist * uPx * 0.62), l = len * (0.7 + 0.6 * aSeed.w);
      #endif
      vec3 p = c + side * position.x * w + dir * (position.y - 0.5) * l;
      vQ = vec2(position.x, position.y * 2.0 - 1.0);
      // Une goutte étirée ou élargie garde la même quantité de lumière.
      vA = (1.0 - smoothstep(${(f*.32).toFixed(1)}, ${(f/2).toFixed(1)}, dist)) * smoothstep(uNearCut, uNearCut + 1.4, dist);
      vP = cameraPosition + p;
      gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.0);
    }`,fragmentShader:`
    precision highp float;
    ${t}
    uniform float uAmount;
    varying vec2 vQ; varying float vA; varying highp vec3 vP;
    void main(){
      #ifdef SNOW
        float a = (1.0 - smoothstep(0.2, 1.0, dot(vQ, vQ))) * 0.85;
        vec3 c = uAmbSky * 0.42 + uSunColor * 0.12;
      #else
        float a = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * 0.3;
        vec3 c = uAmbSky * 0.36 + uAmbGround * 0.1 + uSunColor * 0.05;
      #endif
      gl_FragColor = vec4(c + uFlash, a * vA * uAmount);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}),_=new a(m,g);return _.name=u?`neige`:`pluie`,_.frustumCulled=!1,_.renderOrder=900,_.visible=!1,{mesh:_,uniforms:h,geometry:m,count:s,offset:new c}}function _(){let r={...e,uAmount:{value:0},uAspect:{value:2},uFlow:{value:0},uSpeed:{value:0}},i=new n({uniforms:r,transparent:!0,depthTest:!1,depthWrite:!1,vertexShader:`varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:`
    precision highp float;
    ${t}
    uniform float uAmount, uAspect, uFlow, uSpeed;
    varying vec2 vUv;
    vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
    // xy : pente de la goutte, z : couverture
    vec3 drops(vec2 uv, float scale, float phase){
      vec2 g = uv * scale, id = floor(g); vec3 h = h3(id + phase);
      float life = fract(h.z * 7.0 + uTime * (0.08 + 0.12 * h.x)), r = (0.10 + 0.16 * h.y) * smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.6, 1.0, life));
      vec2 d = fract(g) - 0.25 - h.xy * 0.5;
      float on = step(1.0 - uAmount * 0.5, h.z);
      return vec3(d / max(r, 1e-3), on * (1.0 - smoothstep(r * 0.72, r + 1e-4, length(d))));
    }
    vec3 rivulets(vec2 uv){
      vec2 g = vec2(uv.x * 13.0, uv.y * 1.6); float col = floor(g.x); vec3 h = h3(vec2(col, 7.0));
      float y = g.y - uFlow * (0.5 + h.x) + h.y * 9.0, row = floor(y); vec3 k = h3(vec2(col, row));
      float fy = fract(y), x = fract(g.x) - 0.5 - (k.x - 0.5) * 0.5 - sin(uv.y * 24.0 + k.y * 6.0) * 0.06;
      float w = mix(0.012, 0.075, smoothstep(0.55, 0.9, fy)) * (1.0 - smoothstep(0.88, 0.95, fy)) + 1e-4;
      float on = step(1.0 - uAmount * 0.45, k.z) * smoothstep(0.1, 0.6, fy) * (1.0 - smoothstep(0.9, 0.945, fy));
      return vec3(x / max(w, 1e-3), 0.0, on * (1.0 - smoothstep(w * 0.5, w, abs(x))));
    }
    void main(){
      vec2 uv = vec2(vUv.x * uAspect, vUv.y);
      vec3 a = drops(uv, 15.0, 0.0), b = drops(uv + 3.7, 27.0, 19.0), c = rivulets(uv);
      b.z *= 1.0 - uSpeed * 0.7;
      vec3 q = c.z > a.z ? c : a; if (b.z > q.z) q = b;
      if (q.z < 0.01) discard;
      // Une goutte montre l'image renversée : ciel clair en bas, sol sombre en haut, liseré net.
      float s = clamp(0.5 - q.y * 0.55, 0.0, 1.0), rim = smoothstep(0.45, 1.0, length(q.xy));
      vec3 col = mix(uAmbGround * 0.2, uAmbSky * 0.5 + uFlash, s);
      gl_FragColor = vec4(col, q.z * (0.12 + 0.24 * rim) * min(uAmount * 2.0, 1.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}),c=new s;c.setAttribute(`position`,new o(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));let l=new a(c,i);return l.name=`verriere`,l.frustumCulled=!1,l.renderOrder=990,l.visible=!1,{mesh:l,uniforms:r}}var v=class{constructor(e){this.ctx=e,this.last=new c,this.velocity=new c,this.fresh=!0,this.glass=0}init(){this.rain=g(u,!1),this.snow=g(d,!0),this.shield=_(),this.ctx.scene.add(this.rain.mesh,this.snow.mesh,this.shield.mesh)}reset(){this.fresh=!0,this.glass=0}#e(e,t,n,r,i){let a=e.mesh.visible=t>.01,{env:o,quality:s,camera:c,size:l,cam:u}=this.ctx;p.copy(o.wind),p.y=-n;let d=e.offset;if(d.set(h(d.x+(p.x*i-m.x)/f),h(d.y+(p.y*i-m.y)/f),h(d.z+(p.z*i-m.z)/f)),!a)return;let g=e.uniforms;g.uOffset.value.copy(d),g.uStreak.value.copy(p).sub(this.velocity).multiplyScalar(r).clampLength(.02,5),g.uAmount.value=Math.min(1,.45+t*.55),g.uPx.value=1/(c.projectionMatrix.elements[5]*l.h*l.dpr*.5),g.uNearCut.value=u?.mode===`cockpit`?2.6:.6,e.geometry.instanceCount=Math.round(e.count*Math.min(1,s.particles)*(.35+.65*Math.min(1,t)))}update(e){let{ctx:t}=this,{env:n,camera:r}=t;if(t.paused)return;m.copy(r.position).sub(this.last),this.last.copy(r.position),this.fresh||m.lengthSq()>14400||e<=0?(m.set(0,0,0),this.velocity.copy(t.aircraft?.state.velocity??m),this.fresh=!1):this.velocity.lerp(p.copy(m).divideScalar(e),Math.min(1,e*8)),this.#e(this.rain,n.rain,9,1/55,e),this.#e(this.snow,n.snowfall,1.6,1/90,e);let i=t.cam?.mode===`cockpit`&&t.playing?Math.max(n.rain,.5*n.inCloud*(n.weatherId===`clear`?0:1)):0;this.glass+=(i-this.glass)*Math.min(1,e*(i>this.glass?.6:.35)),t.cam?.mode!==`cockpit`&&(this.glass=0);let a=this.shield;if(a.mesh.visible=this.glass>.02,a.mesh.visible){let n=a.uniforms,i=t.aircraft?.state.airspeed??0;n.uAmount.value=this.glass,n.uAspect.value=r.aspect,n.uSpeed.value=Math.min(1,i/90),n.uFlow.value=(n.uFlow.value+e*(.15-Math.min(1.4,i/70)))%1e3}}dispose(){for(let e of[this.rain,this.snow,this.shield])e.mesh.geometry.dispose(),e.mesh.material.dispose()}};export{v as Precipitation};