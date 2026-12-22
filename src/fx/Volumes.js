import { InstanceBuffer, boxGeometry } from './InstanceBuffer.js';
import { VOLUME_FRAG, VOLUME_VERT } from './shaders/volumes.js';

const MAX = 56;

/** Flammes, nappes de vapeur, cône transsonique et faisceaux : boîtes instanciées réécrites à chaque image. */
export class Volumes {
  constructor(kernel) {
    this.k = kernel; this.n = 0; this.data = new InstanceBuffer(MAX, 5);
    this.geometry = boxGeometry(); this.data.bind(this.geometry);
    this.material = kernel.material('fx-volumes', VOLUME_VERT, VOLUME_FRAG);
    this.mesh = kernel.mesh('volumes', this.geometry, this.material, 22);
  }

  begin() { this.n = 0; }

  /** Centre c, orientation q, demi-dimensions, intensité ; params : 8 nombres (voir le shader). */
  add(kind, c, q, hx, hy, hz, intensity, a0, a1, a2, a3, b0 = 0, b1 = 0, b2 = 0, b3 = 0) {
    if (this.n >= MAX) return;
    const a = this.data.array, o = this.n++ * 20;
    a[o] = c.x; a[o + 1] = c.y; a[o + 2] = c.z; a[o + 3] = kind;
    a[o + 4] = q.x; a[o + 5] = q.y; a[o + 6] = q.z; a[o + 7] = q.w;
    a[o + 8] = hx; a[o + 9] = hy; a[o + 10] = hz; a[o + 11] = intensity;
    a[o + 12] = a0; a[o + 13] = a1; a[o + 14] = a2; a[o + 15] = a3; a[o + 16] = b0; a[o + 17] = b1; a[o + 18] = b2; a[o + 19] = b3;
  }

  end() { this.mesh.visible = this.n > 0; this.geometry.instanceCount = this.n; if (this.n) this.data.touch(0, this.n); }
  setPass(on) { this.geometry.setDrawRange(on ? 36 : 0, 36); }
  reset() { this.n = 0; this.mesh.visible = false; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
