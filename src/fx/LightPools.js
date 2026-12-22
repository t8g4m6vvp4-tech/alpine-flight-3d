import * as THREE from 'three';
import { InstanceBuffer, boxGeometry } from './InstanceBuffer.js';
import { LIGHT_FRAG, LIGHT_VERT } from './shaders/lights.js';

const MAX = 16;

/** Phares, lueur de postcombustion et brasier : lumières locales sans coût sur les autres matériaux. */
export class LightPools {
  constructor(kernel) {
    this.k = kernel; this.n = 0; this.data = new InstanceBuffer(MAX, 4);
    this.geometry = boxGeometry(); this.data.bind(this.geometry);
    this.material = kernel.material('fx-lueurs', LIGHT_VERT, LIGHT_FRAG, { blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.FrontSide });
    this.mesh = kernel.mesh('lueurs', this.geometry, this.material, 10);
    this.level = 1;
  }

  begin() {
    this.n = 0;
    const s = this.k.uniforms.uSunColor.value, a = this.k.uniforms.uAmbSky.value;
    this.level = (a.r + a.g + a.b) * 0.13 + (s.r + s.g + s.b) * 0.15 + 0.004; // éclairement ambiant approché
  }

  /** Vrai si une source d'intensité i ressort sur l'éclairage ambiant : évite tout tracé en plein jour. */
  visible(i) { return i > this.level * 0.03; }

  add(kind, x, y, z, dx, dy, dz, tan, r, g, b, range, ground, h) {
    if (this.n >= MAX || !this.visible(Math.max(r, g, b))) return;
    const a = this.data.array, o = this.n++ * 16;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = kind; a[o + 4] = dx; a[o + 5] = dy; a[o + 6] = dz; a[o + 7] = tan;
    a[o + 8] = r; a[o + 9] = g; a[o + 10] = b; a[o + 11] = range; a[o + 12] = ground.x; a[o + 13] = ground.y; a[o + 14] = ground.z; a[o + 15] = h;
  }

  end() { this.mesh.visible = this.n > 0; this.geometry.instanceCount = this.n; if (this.n) this.data.touch(0, this.n); }
  setPass(on) { this.geometry.setDrawRange(on ? 36 : 0, 36); }
  reset() { this.n = 0; this.mesh.visible = false; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
