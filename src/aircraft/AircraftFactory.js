import * as THREE from 'three';
/** Provisoire (agent modélisation). */
export async function createAircraftVisual(id, ctx) {
  const group = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2 });
  group.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 7), m), new THREE.Mesh(new THREE.BoxGeometry(10, 0.15, 1.4), m));
  return { group, anchors: { nozzles: [new THREE.Vector3(0, 0, 4)], wingtips: [new THREE.Vector3(-5, 0, 0), new THREE.Vector3(5, 0, 0)], cockpitEye: new THREE.Vector3(0, 0.9, -0.3), gear: [] }, update() {}, setCockpitView() {}, dispose() {} };
}
