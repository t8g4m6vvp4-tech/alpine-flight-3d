import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { makeSim, H, DEG } from './physics.helpers.mjs';
import { EventBus } from '../src/core/EventBus.js';
import { CameraRig } from '../src/camera/CameraRig.js';

/** Boucle de jeu minimale : vrai modèle de vol, interpolation du rendu, vraie caméra. */
export function makeRig(id, { fps = 60, shake = 0, zoom = 1, ...o } = {}) {
  const sim = makeSim(id, o), { ctx } = sim, S = { cameraShake: shake, cameraZoom: zoom }, get = ctx.settings.get;
  ctx.settings.get = (k) => (k in S ? S[k] : get(k)); const set = ctx.settings.set; ctx.settings.set = (k, v) => { if (k in S) S[k] = v; else set(k, v); };
  const bus = new EventBus(); ctx.bus = bus;
  ctx.camera = new PerspectiveCamera(50, 956 / 440, 1, 90000); ctx.size = { w: 956, h: 440 }; ctx.systems = { post: { speedBlur: 0 } };
  ctx.env.sunDir = new Vector3(0.4, 0.6, 0.3); ctx.paused = false;
  const a = ctx.aircraft; a.render = { position: new Vector3(), quaternion: new Quaternion() };
  a.visual = { group: { visible: true }, anchors: { cockpitEye: new Vector3(sim.spec.cockpitEye.x, sim.spec.cockpitEye.y, sim.spec.cockpitEye.z) }, inside: false, setCockpitView(v) { this.inside = v; } };
  const cam = new CameraRig(ctx), pp = new Vector3(), pq = new Quaternion(), rig = { sim, ctx, cam, a, bus, S, t: 0 };
  let acc = 0;
  const sync = () => { a.render.position.copy(a.state.position); a.render.quaternion.copy(a.state.quaternion); pp.copy(a.state.position); pq.copy(a.state.quaternion); acc = 0; };
  rig.spawn = () => { sync(); cam.reset(); cam.update(0); ctx.camera.updateMatrixWorld(); return rig; };
  /** Une image de durée dt (défaut 1/fps). */
  rig.frame = (dt = 1 / fps, fn) => {
    if (!ctx.paused) {
      acc += dt;
      while (acc >= H - 1e-9) { pp.copy(a.state.position); pq.copy(a.state.quaternion); fn?.(rig.t); ctx.time += H; rig.t += H; a.model.step(H, ctx.controls); acc -= H; }
      const k = Math.max(0, acc / H); a.render.position.lerpVectors(pp, a.state.position, k); a.render.quaternion.slerpQuaternions(pq, a.state.quaternion, k);
    }
    cam.update(dt); ctx.camera.updateMatrixWorld();
  };
  rig.run = (sec, fn, each) => { const n = Math.round(sec * fps); for (let i = 0; i < n; i++) { rig.frame(1 / fps, fn); if (each && each(i) === true) return; } };
  return rig;
}

const P = new Vector3();
/** Boîte englobante de l'avion à l'écran (coordonnées -1..1) ; behind si un point passe derrière la caméra. */
export function onScreen(rig) {
  const s = rig.sim.spec, r = rig.a.render, c = rig.ctx.camera, o = { x0: 9, x1: -9, y0: 9, y1: -9, behind: false };
  const pts = [[s.wingtip.x, s.wingtip.y, s.wingtip.z], [-s.wingtip.x, s.wingtip.y, s.wingtip.z], [0, 0, s.noseZ], [0, 0, s.tailZ], [0, s.finTopY, s.tailZ], [s.wheels[1].x, s.wheels[1].y, s.wheels[1].z], [s.wheels[2].x, s.wheels[2].y, s.wheels[2].z], [0, s.wheels[0].y, s.wheels[0].z]];
  for (const p of pts) {
    P.set(...p).applyQuaternion(r.quaternion).add(r.position).applyMatrix4(c.matrixWorldInverse); if (P.z > -c.near) o.behind = true;
    P.applyMatrix4(c.projectionMatrix); o.x0 = Math.min(o.x0, P.x); o.x1 = Math.max(o.x1, P.x); o.y0 = Math.min(o.y0, P.y); o.y1 = Math.max(o.y1, P.y);
  }
  return o;
}

/** Suivi des vitesses et accélérations angulaires de la caméra (degrés). */
export function angular(rig) {
  const q0 = new Quaternion().copy(rig.ctx.camera.quaternion), q = new Quaternion(), w = new Vector3(), w0 = new Vector3(); let n = 0;
  const m = { rate: 0, jerk: 0, roll: 0 };
  m.sample = (dt) => {
    const c = rig.ctx.camera.quaternion; q.copy(q0).invert().premultiply(c); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); q0.copy(c);
    const s = Math.hypot(q.x, q.y, q.z), k = s > 1e-9 ? 2 * Math.atan2(s, q.w) / s / dt / DEG : 0; w.set(q.x * k, q.y * k, q.z * k);
    m.rate = Math.max(m.rate, w.length()); if (n++) m.jerk = Math.max(m.jerk, w.distanceTo(w0) / dt); w0.copy(w); m.now = w.length();
  };
  return m;
}
export { DEG, H };
