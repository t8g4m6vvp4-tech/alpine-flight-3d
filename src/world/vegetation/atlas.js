/** Atlas d'imposteurs : chaque espèce vue sous 5 hauteurs et 3 azimuts, couleur et normales, suréchantillonné ×2. */
import * as THREE from 'three';
import { FullscreenQuad, BLIT_VERT } from '../../render/FullscreenQuad.js';
import { AZIMUTHS, COLS, ELEVATIONS, bakeMaterial } from './shaders.js';
import { N_SPECIES } from './models.js';

const CW = 96, CH = 192;

export class ImpostorAtlas {
  constructor(renderer, aniso) {
    this.renderer = renderer; const W = COLS * CW, H = N_SPECIES * CH, opt = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat };
    const make = () => new THREE.WebGLRenderTarget(W, H, { ...opt, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(4, aniso) });
    this.color = make(); this.normal = make();
  }
  bake(geometry, uniforms, bounds) {
    const r = this.renderer, W = COLS * CW * 2, H = N_SPECIES * CH * 2, big = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, minFilter: THREE.LinearFilter, generateMipmaps: false });
    const mat = bakeMaterial(uniforms), u = mat.uniforms, mesh = new THREE.Mesh(geometry, mat), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(); u.uReversed.value = !!r.capabilities.reversedDepthBuffer; mesh.frustumCulled = false; scene.add(mesh);
    const copy = new THREE.ShaderMaterial({ vertexShader: BLIT_VERT, fragmentShader: 'uniform sampler2D t; uniform vec2 s; void main(){ gl_FragColor = texture2D(t, gl_FragCoord.xy * s); }', uniforms: { t: { value: big.texture }, s: { value: new THREE.Vector2(2 / W, 2 / H) } }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }), quad = new FullscreenQuad();
    const old = r.getRenderTarget(), auto = r.autoClear, cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.autoClear = false; r.setClearColor(0, 0);
    for (const pass of [0, 1]) {
      u.uNormalPass.value = pass === 1; big.scissorTest = false; big.viewport.set(0, 0, W, H); r.setRenderTarget(big); r.clear();
      for (let s = 0; s < N_SPECIES; s++) { const b = bounds[s]; u.uSp.value = s; u.uB.value.set(b.R, b.y0, b.y1);
        for (let e = 0; e < ELEVATIONS.length; e++) for (let a = 0; a < AZIMUTHS; a++) { u.uEl.value = (ELEVATIONS[e] * Math.PI) / 180; u.uAz.value = (a * 2 * Math.PI) / AZIMUTHS; big.viewport.set((e * AZIMUTHS + a) * CW * 2, s * CH * 2, CW * 2, CH * 2); r.setRenderTarget(big); r.render(scene, cam); } }
      quad.render(r, copy, pass ? this.normal : this.color);
    }
    r.setRenderTarget(old); r.autoClear = auto; r.setClearColor(cc, ca); big.dispose(); mat.dispose(); copy.dispose();
  }
  dispose() { this.color.dispose(); this.normal.dispose(); }
}
