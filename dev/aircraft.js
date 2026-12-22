// Atelier : planche contact d'un avion. ?id=trainer&views=front,rear,…&cols=2&gear=1&rpm=0&defl=0&ab=0&flaps=0
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SPECS } from '../src/physics/aircraftSpecs.js';
import { QUALITY } from '../src/core/Quality.js';
import { createAircraftVisual } from '../src/aircraft/AircraftFactory.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
const VIEWS = {
  front: [[-0.75, 0.32, -1], 1.05], front2: [[0.8, 0.12, -1], 1.05], rear: [[0.75, 0.35, 1], 1.05], side: [[-1, 0.02, 0], 1.05], sideR: [[1, 0.02, 0], 1.05], top: [[0, 1, 0.001], 1.25],
  below: [[-0.6, -0.8, -0.6], 1.1], nose: [[0, 0.04, -1], 1], tail: [[0, 0.06, 1], 1],
};
async function main() {
  const id = q.get('id') || 'trainer', spec = SPECS[id];
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55;
  scene.background = new THREE.Color(q.get('bg') || '#8fa3b5');
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.1); sun.position.set(-9, 14, -8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, far: 50 }); sun.shadow.normalBias = 0.02; scene.add(sun);
  const ctx = { renderer, scene, quality: QUALITY[q.get('quality') || 'high'], env: { night: num('night', 0) } };
  const t0 = performance.now(), v = await createAircraftVisual(id, ctx), build = performance.now() - t0;
  scene.add(v.group);
  const d = num('defl', 0), g = num('gear', 1), comp = num('comp', 0.35);
  const state = {
    position: new THREE.Vector3(0, 1840, 0), angularVelocity: new THREE.Vector3(), rpm: num('rpm', 0), throttle: num('thr', 0), afterburner: num('ab', 0), engineOn: true, flaps: num('flaps', 0), gear: g, airbrake: num('brk', 0),
    elevator: d, aileron: d, rudder: d, gForce: 1.4, ias: 62, mach: 0.2, heading: 47, pitchDeg: 6, rollDeg: 14, verticalSpeed: 2.3, wheels: spec.wheels.map(() => ({ compression: comp, spin: 3 })), beta: 0.03,
  };
  const views = (q.get('views') || 'front,rear,side,below').split(','), cols = num('cols', 2), rows = Math.ceil(views.length / cols);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 200), cc = v.group, R = spec.length;
  if (g > 0.5 && !q.has('nofloor')) { const f = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.9 })); f.rotation.x = -Math.PI / 2; f.position.y = spec.wheels[1].y + comp * spec.wheels[1].travel; f.receiveShadow = true; scene.add(f); window.__floor = f; }
  for (let i = 0; i < 60; i++) v.update(1 / 60, state, { yaw: d });
  renderer.setScissorTest(true); renderer.info.autoReset = false;
  const W = innerWidth / cols, H = innerHeight / rows, info = [];
  views.forEach((name, i) => {
    const x = (i % cols) * W, y = innerHeight - H - Math.floor(i / cols) * H;
    renderer.setViewport(x, y, W, H); renderer.setScissor(x, y, W, H);
    cam.aspect = W / H; cam.up.set(0, 1, 0);
    const cock = name.startsWith('cockpit');
    v.setCockpitView(cock);
    if (cock) {
      for (let k = 0; k < 8; k++) v.update(1 / 30, state, {});
      const [, yaw = 0, pit = 0] = name.split(':').map(Number);
      cam.fov = 62; cam.position.copy(v.anchors.cockpitEye); cam.rotation.set((pit * Math.PI) / 180, (yaw * Math.PI) / 180, 0, 'YXZ');
    } else if (name.startsWith('@')) {            // @x:y:z:tx:ty:tz:fov
      const p = name.slice(1).split(':').map(Number); cam.fov = p[6] || 28; cam.position.set(p[0], p[1], p[2]); cam.lookAt(p[3], p[4], p[5]);
    } else {
      const [dir, k] = VIEWS[name]; cam.fov = 28; const dist = (R * k * 1.75) / Math.min(cam.aspect, 1.9) * 1.25;
      const c = new THREE.Vector3(0, 0.1, (spec.noseZ + spec.tailZ) / 2); cam.position.fromArray(dir).normalize().multiplyScalar(dist).add(c); cam.lookAt(c);
    }
    cam.updateProjectionMatrix(); if (window.__floor) window.__floor.visible = cam.position.y > window.__floor.position.y;
    renderer.info.reset(); renderer.render(scene, cam); info.push([name, renderer.info.render.calls, renderer.info.render.triangles]);
  });
  const parts = {}; v.group.traverse((o) => { if (o.isMesh) parts[o.name] = (o.geometry.index?.count || 0) / 3; });
  document.title = JSON.stringify({ build: Math.round(build), tris: v.triangles, parts, info });
  let meshes = 0; cc.traverseVisible((o) => { if (o.isMesh || o.isPoints) meshes++; });
  console.warn('INFO', document.title, 'objets visibles', meshes);
  window.__ready = true;
}
main().catch((e) => { window.__error = String(e.stack || e); });
