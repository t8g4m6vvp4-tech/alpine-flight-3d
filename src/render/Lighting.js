import * as THREE from 'three';
/** Provisoire (agent graphismes). */
export class Lighting { constructor(ctx) { this.ctx = ctx; } init() { const s = new THREE.DirectionalLight(0xfff2e0, 3); s.position.set(4000, 6000, 3000); this.ctx.scene.add(s, new THREE.HemisphereLight(0x88aaff, 0x665544, 1)); } }
