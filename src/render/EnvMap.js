import * as THREE from 'three';
import { ATMOS_PARS, atmos } from './atmosphere.js';

const FACES = [ // base (droite, haut, avant) de chaque face d'une cube map WebGL
  [[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]],
  [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]],
].map((f) => new THREE.Matrix3().set(f[0][0], f[1][0], f[2][0], f[0][1], f[1][1], f[2][1], f[0][2], f[1][2], f[2][2]));

/**
 * Environnement préfiltré au format PMREM de three (cube + mips de rugosité), mais produit directement
 * depuis le ciel analytique : aucune scène à rendre en cube, un niveau de rugosité par image au plus.
 */
export class EnvMap {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.lod = -1; this.dirty = true; this.rt = null;
    this.uniforms = {
      ...atmos, uFace: { value: new THREE.Matrix3() }, uRough: { value: 0 }, uTexel: { value: 0 },
      uGround: { value: new THREE.Color() },
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0.5, 1.0); }',
      fragmentShader: /* glsl */`
      precision highp float;
      ${ATMOS_PARS}
      varying vec2 vP; uniform mat3 uFace; uniform float uRough, uTexel; uniform vec3 uGround;
      vec3 env(vec3 d){
        vec3 up = skyColor(vec3(d.x, max(d.y, 0.0) + 0.01, d.z));
        if (d.y > 0.02) return up;
        // sol : reliefs adoucis par la brume près de l'horizon
        vec3 gd = mix(uGround, up, exp(d.y * 7.0) * 0.7);
        return mix(gd, up, smoothstep(-0.05, 0.02, d.y));
      }
      void main(){
        vec3 N = normalize(uFace * vec3(vP, 1.0));
        if (uRough < 0.01) { gl_FragColor = vec4(env(N), 1.0); return; }
        vec3 T = normalize(abs(N.y) < 0.9 ? cross(vec3(0,1,0), N) : cross(vec3(1,0,0), N)), B = cross(N, T);
        float a = uRough * uRough, a2 = a * a, ws = 0.0; vec3 s = vec3(0.0);
        for (int i = 0; i < 40; i++) {
          float x = (float(i) + 0.5) / 40.0, ph = float(i) * 2.39996323;
          float ct = sqrt((1.0 - x) / (1.0 + (a2 - 1.0) * x)), st = sqrt(max(1.0 - ct * ct, 0.0));
          vec3 H = T * (cos(ph) * st) + B * (sin(ph) * st) + N * ct, L = 2.0 * ct * H - N;
          float w = max(dot(N, L), 0.0); s += env(L) * w; ws += w;
        }
        gl_FragColor = vec4(s / ws, 1.0);
      }`,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.holder = new THREE.Scene(); this.holder.add(this.mesh); this.holder.matrixWorldAutoUpdate = false;
  }

  setSize(size) {
    size = Math.max(32, Math.min(256, size));
    if (this.rt?.width === size) return;
    const old = this.rt;
    const rt = new THREE.WebGLCubeRenderTarget(size, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: false, depthBuffer: false, colorSpace: THREE.LinearSRGBColorSpace,
    });
    for (let s = size; s >= 8; s >>= 1) rt.texture.mipmaps.push({ width: s, height: s });
    rt.texture.isPMREMTexture = true; rt.texture.name = 'ciel';
    this.rt = rt; this.renderAll();
    this.scene.environment = rt.texture;
    old?.dispose();
  }

  _level(lod) {
    const { renderer: r, rt, uniforms: u } = this, max = rt.texture.mipmaps.length - 1, s = rt.width >> lod;
    const prev = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = false;
    u.uRough.value = 1 - Math.sqrt(1 - lod / max); u.uTexel.value = 1 / s;
    rt.viewport.set(0, 0, s, s);
    for (let f = 0; f < 6; f++) {
      u.uFace.value.copy(FACES[f]);
      this.mat.uniformsNeedUpdate = true;
      r.setRenderTarget(rt, f, lod);
      r.render(this.holder, this.cam);
    }
    r.autoClear = auto; r.setRenderTarget(prev);
  }

  renderAll() { if (!this.rt) return; for (let l = 0; l < this.rt.texture.mipmaps.length; l++) this._level(l); this.lod = -1; this.dirty = false; }
  request() { this.dirty = true; }
  /** Reste-t-il un niveau à redessiner ? */
  get pending() { return !!this.rt && (this.dirty || this.lod >= 0); }
  /** Au plus un niveau (6 petites faces) par image. */
  step() {
    if (!this.rt) return;
    if (this.lod < 0) { if (!this.dirty) return; this.lod = 0; this.dirty = false; }
    this._level(this.lod);
    if (++this.lod >= this.rt.texture.mipmaps.length) this.lod = -1;
  }
}
