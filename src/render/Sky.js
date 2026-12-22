import * as THREE from 'three';
/** Provisoire (agent graphismes). */
export class Sky { constructor(ctx) { this.ctx = ctx; ctx.scene.background = new THREE.Color(0x7fa9d8); } }
