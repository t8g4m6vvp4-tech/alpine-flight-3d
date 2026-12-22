import{m as e,p as t}from"./index-B2eXqySr.js";import{$ as n,F as r,N as i,P as a,a as o,o as s,st as c,u as l}from"./three-CW-1cMLF.js";import{t as u}from"./astro-DIFSqQGh.js";var d=new c(0,Math.sin(45.5*Math.PI/180),-Math.cos(45.5*Math.PI/180)),f=new a,p=class{constructor(t){this.ctx=t,this.uniforms={...e,uInvProj:{value:new a},uCamWorld:{value:new a},uMoonDir:{value:t.env.moonDir},uStarRot:{value:new i},uDisc:{value:new l},uClear:{value:1},uGroundCol:{value:new l},uPix:{value:.001}};let c=new s;c.setAttribute(`position`,new o(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3)),this.mesh=new r(c,new n({name:`ciel`,uniforms:this.uniforms,depthWrite:!1,depthFunc:3,side:2,vertexShader:m,fragmentShader:h})),this.mesh.frustumCulled=!1,this.mesh.renderOrder=1e5,this.mesh.matrixAutoUpdate=!1,this.mesh.onBeforeRender=(e,t,n)=>{this.uniforms.uInvProj.value.copy(n.projectionMatrixInverse),this.uniforms.uCamWorld.value.copy(n.matrixWorld),this.mesh.material.uniformsNeedUpdate=!0},t.scene.background=null,t.scene.add(this.mesh)}update(){let{ctx:t,uniforms:n}=this,r=t.env,i=e.uSunColor.value,a=e.uAmbSky.value;n.uClear.value=(1-(r.overcast||0))**1.5;let o=t.systems.lighting?.sky.sunRgb,s=20*n.uClear.value;o&&n.uDisc.value.setRGB(Math.min(40,o[0]*s),Math.min(60,o[1]*s),Math.min(60,o[2]*s));let c=Math.max(0,e.uSunDir.value.y);n.uGroundCol.value.setRGB((a.r+i.r*c)*.03,(a.g+i.g*c)*.036,(a.b+i.b*c)*.026),n.uStarRot.value.setFromMatrix4(f.makeRotationAxis(d,u(r.timeOfDay))),n.uPix.value=2*Math.tan(t.camera.fov*Math.PI/360)/Math.max(200,t.size.h*t.size.dpr)}dispose(){this.ctx.scene.remove(this.mesh),this.mesh.geometry.dispose(),this.mesh.material.dispose()}},m=`
uniform mat4 uInvProj, uCamWorld;
varying vec3 vDir;
void main(){
  vec4 v = uInvProj * vec4(position.xy, 0.5, 1.0);
  vDir = mat3(uCamWorld) * (v.xyz / v.w);
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position = vec4(position.xy, 0.0, 1.0);
  #else
    gl_Position = vec4(position.xy, 1.0, 1.0);
  #endif
}`,h=`
precision highp float;
${t}
varying vec3 vDir;
uniform vec3 uMoonDir, uDisc, uGroundCol;
uniform mat3 uStarRot;
uniform float uClear, uPix;
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 starLayer(vec3 d, float scale, float density, float gain){
  vec3 p = d * scale, c = floor(p), r = h33(c);
  if (r.x > density) return vec3(0.0);
  vec3 q = c + 0.3 + 0.4 * h33(c + 17.0), s = normalize(q);
  float a = length(d - s) / max(uPix * 0.85, 0.00045), m = r.y * r.y; m *= m;
  float tw = 0.8 + 0.2 * sin(uTime * (2.0 + 5.0 * r.z) + r.y * 40.0);
  vec3 tint = mix(vec3(1.0, 0.78, 0.6), vec3(0.7, 0.83, 1.0), r.z);
  return tint * exp(-a * a) * (0.12 + 2.6 * m) * gain * tw;
}
vec3 nightSky(vec3 dw){
  vec3 d = uStarRot * dw;
  // Voie lactée : bande autour d'un grand cercle, trouée de nébuleuses sombres
  const vec3 G = vec3(0.4557, 0.3255, 0.8285);
  float b = dot(d, G), band = exp(-b * b * 22.0);
  vec3 col = vec3(0.0);
  if (band > 0.02) {
    float n = vnoise(d * 5.0) * 0.5 + vnoise(d * 12.0) * 0.3 + vnoise(d * 27.0) * 0.2;
    float dust = smoothstep(0.42, 0.68, vnoise(d * 7.0 + 9.0) * 0.6 + n * 0.4) * exp(-b * b * 120.0);
    float core = band * smoothstep(0.25, 0.8, n) * (1.0 - 0.8 * dust);
    col += core * mix(vec3(0.02, 0.026, 0.045), vec3(0.052, 0.04, 0.036), exp(-b * b * 60.0));
  }
  col += starLayer(d, 40.0, 0.085, 1.0) + starLayer(d, 100.0, 0.05 + 0.16 * band, 0.26);
  return col;
}
void main(){
  vec3 d = normalize(vDir), col = skyColor(d);
  float muS = dot(d, uSkySunDir), muM = dot(d, uMoonDir);
  float air = smoothstep(-0.02, 0.3, d.y);          // extinction près de l'horizon
  vec3 extra = vec3(0.0);
  if (uNight > 0.02 && d.y > -0.05) extra += nightSky(d) * (uNight * uClear * air * (1.0 - 0.75 * smoothstep(0.9, 1.0, muM)));
  // lune : disque agrandi, phase éclairée par la vraie direction du soleil, mers lunaires
  if (muM > 0.994) {
    const float RM = 0.0125;
    vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)), y = cross(uMoonDir, x);
    vec2 q = vec2(dot(d, x), dot(d, y)) / RM; float r2 = dot(q, q);
    vec3 n = x * q.x + y * q.y - uMoonDir * sqrt(max(1.0 - r2, 0.0));
    float edge = 1.0 - smoothstep(1.0 - 2.5 * uPix / RM, 1.0, sqrt(r2));
    float lit = smoothstep(-0.06, 0.3, dot(n, uSkySunDir));
    float maria = 0.62 + 0.38 * smoothstep(0.32, 0.62, vnoise(vec3(q * 1.9 + 4.0, 1.0)) * 0.7 + vnoise(vec3(q * 5.0, 7.0)) * 0.3);
    vec3 mc = mix(vec3(1.0, 0.62, 0.34), vec3(0.98, 0.96, 0.9), smoothstep(0.0, 0.3, uMoonDir.y));
    extra += mc * (edge * lit * maria * mix(0.28, 1.35, uNight) * uClear * smoothstep(-0.02, 0.06, d.y));
  }
  extra += vec3(0.32, 0.42, 0.62) * (uNight * uClear * smoothstep(0.0, 0.1, uMoonDir.y)) * (0.22 * exp((muM - 1.0) * 900.0) + 0.05 * exp((muM - 1.0) * 40.0));
  // soleil : assombrissement centre-bord, aplati par la réfraction sur l'horizon
  if (muS > 0.99) {
    vec3 e = d - uSkySunDir; e.y *= 1.0 + 0.22 * (1.0 - smoothstep(0.0, 0.08, uSkySunDir.y));
    float r = length(e) / 0.0082, px = uPix / 0.0082;
    if (r < 1.0 + px) { float m = sqrt(max(1.0 - r * r, 0.0)); extra += uDisc * (0.45 + 0.55 * m) * (1.0 - smoothstep(1.0 - px, 1.0 + px, r)); }
  }
  // nappes traversées jusqu'à l'infini : le ciel rejoint exactement la couleur du relief lointain
  float s = max(d.y, 0.004), dh = max(cameraPosition.y - uFogBase, -250.0), dm = max(cameraPosition.y - uMist.z, -250.0);
  float tau = uFogDensity * exp(-dh * uFogHeight) / (uFogHeight * s) + uMist.x * exp(-dm * uMist.y) / (uMist.y * s);
  float T = exp(-tau * (d.y > 0.0 ? 1.0 : 1.0 + -d.y * 200.0));
  col += extra * T;
  // au-delà de la carte, une plaine lointaine noyée dans la brume
  if (d.y < -0.002) {
    float dist = max(cameraPosition.y - uFogBase, 30.0) / -d.y;
    vec3 far = applyAtmos(uGroundCol, cameraPosition + d * min(dist, 80000.0));
    col = mix(col, far, smoothstep(0.0, 0.16, -d.y));
  } else if (uFogDensity > 1.2e-4) col = mix(atmosInscatter(d, 20000.0), col, T);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #if defined(TONE_MAPPING)
    gl_FragColor.rgb += (h13(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0; // tramage du dégradé en rendu direct
  #endif
}`;export{p as Sky};