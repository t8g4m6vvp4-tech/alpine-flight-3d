import * as THREE from 'three';

const MAX_RANGES = 48;

/**
 * Tampon d'instances entrelacé (vec4) de capacité fixe. Seuls les emplacements réécrits sont renvoyés au GPU ;
 * les plages sont des objets préalloués, aucune allocation en vol.
 */
export class InstanceBuffer {
  constructor(capacity, vec4s) {
    this.capacity = capacity; this.stride = vec4s * 4;
    this.array = new Float32Array(capacity * this.stride);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.array, this.stride, 1).setUsage(THREE.DynamicDrawUsage);
    this.pool = Array.from({ length: MAX_RANGES }, () => ({ start: 0, count: 0 }));
    this.used = 0; this.full = false;
    this.buffer.onUploadCallback = () => { this.used = 0; this.full = false; this.buffer.updateRanges.length = 0; };
  }

  /** Attributs `i0`..`iN` sur la géométrie. */
  bind(geometry) {
    for (let i = 0; i < this.stride / 4; i++) geometry.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4));
  }

  /** Marque `n` emplacements à partir de `slot` comme modifiés. */
  touch(slot, n = 1) {
    const b = this.buffer, start = slot * this.stride, count = n * this.stride;
    b.version++;
    if (this.full) return;
    const last = this.used ? this.pool[this.used - 1] : null;
    if (last && start >= last.start && start <= last.start + last.count) { last.count = Math.max(last.count, start + count - last.start); return; }
    if (this.used === MAX_RANGES) { this.full = true; b.updateRanges.length = 0; return; }
    const r = this.pool[this.used++]; r.start = start; r.count = count; b.updateRanges.push(r);
  }

  clear() { this.array.fill(0); this.full = true; this.buffer.updateRanges.length = 0; this.buffer.version++; }
}

/** Quad instancié : x ∈ [-1,1], y ∈ [0,1] (ou [-1,1] si centré). */
export function quadGeometry(centered) {
  const g = new THREE.InstancedBufferGeometry(), y = centered ? -1 : 0;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, y, 0, 1, y, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
  return g;
}

/** Cube ±1 instancié : indices 0..35 faces avant, 36..71 faces arrière (caméra dans le volume). */
export function boxGeometry() {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(2, 2, 2), idx = Array.from(b.index.array), back = [];
  for (let i = 0; i < idx.length; i += 3) back.push(idx[i], idx[i + 2], idx[i + 1]);
  g.setAttribute('position', b.attributes.position); g.setIndex(idx.concat(back)); g.instanceCount = 0; g.setDrawRange(0, 36);
  return g;
}
