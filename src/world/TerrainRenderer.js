import * as THREE from 'three';
/** Provisoire (agent terrain). */
export class TerrainRenderer {
  constructor(ctx) { this.ctx = ctx; }
  init() { const n = 400, g = new THREE.PlaneGeometry(40960, 40960, n, n).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, this.ctx.world.heightAt(p.getX(i), p.getZ(i))); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6b8a55, roughness: 1 })); m.receiveShadow = true; this.ctx.scene.add(m); }
}
