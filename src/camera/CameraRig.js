import * as THREE from 'three';
/** Provisoire (agent caméra). */
const o = new THREE.Vector3();
export class CameraRig { constructor(ctx) { this.ctx = ctx; this.mode = 'chase'; } setMode(m) { this.mode = m; } shake() {} update() { const a = this.ctx.aircraft, c = this.ctx.camera; if (!a) { c.position.set(0, 2500, 9000); c.lookAt(0, 800, 0); return; } o.set(0, 3.2, 15).applyQuaternion(a.render.quaternion); c.position.copy(a.render.position).add(o); c.quaternion.copy(a.render.quaternion); } }
