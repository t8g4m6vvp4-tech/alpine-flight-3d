import { Vector3 } from 'three';
import { canSee, surfaceY } from './Clearance.js';
import { DEG, Spring, UP, aimAt, clamp, smooth } from './math.js';

const V = new Vector3(), H = new Vector3(), S = new Vector3(), C = new Vector3(), M = new Vector3(), W = new Vector3();

/**
 * Passage : caméra posée au-devant de la trajectoire, strictement immobile jusqu'au replacement suivant
 * (le son en déduit l'effet Doppler et le cône de Mach). `cut` devient vrai à chaque replacement.
 */
export class FlybyView {
  constructor(ctx) { this.ctx = ctx; this.at = new Vector3(); this.fov = new Spring(3, 3.5); this.side = 1; this.cut = false; this.blind = 0; this.t = 0; }

  snap() { this.place(); }

  place() {
    const { world, colliders } = this.ctx, a = this.ctx.aircraft; if (!a) return;
    const s = a.state, p = a.render.position, speed = s.velocity.length();
    this.side = -this.side; this.cut = true; this.t = 0; this.blind = 0; this.passed = false;
    if (speed > 3) V.copy(s.velocity); else V.set(0, 0, -1).applyQuaternion(a.render.quaternion).multiplyScalar(3);
    W.copy(s.angularVelocity).applyQuaternion(a.render.quaternion);
    const turn = speed > 15 ? clamp(W.y, -0.5, 0.5) * (1 - smooth(0.4, 0.8, s.stall)) : 0, size = Math.max(a.spec.wingSpan, a.spec.length);
    let best = -1e9;
    for (let i = 0; i < 12; i++) {
      const lead = (i % 3 === 0 ? 2.6 : i % 3 === 1 ? 1.7 : 3.4), side = this.side * (i & 1 ? -1 : 1);
      const dist = clamp(speed * lead, 2.2 * size, 900), T = dist / Math.max(speed, 3);
      // point atteint dans T secondes en virage constant
      const ang = turn * T, k = Math.abs(ang) > 1e-3 ? Math.sin(ang) / ang : 1, l = Math.abs(ang) > 1e-3 ? (1 - Math.cos(ang)) / ang : 0;
      M.set(p.x + (V.x * k + V.z * l) * T, p.y + clamp(V.y, -0.35 * speed, 0.35 * speed) * T, p.z + (V.z * k - V.x * l) * T);
      H.set(V.x * Math.cos(ang) + V.z * Math.sin(ang), 0, V.z * Math.cos(ang) - V.x * Math.sin(ang));
      if (H.lengthSq() < 1e-3) H.set(0, 0, -1); H.normalize(); S.set(-H.z, 0, H.x);
      const lat = clamp(speed * 0.17, 1.3 * size, 62) * (i > 5 ? 1.6 : 1);
      C.copy(M).addScaledVector(S, side * lat);
      const g = surfaceY(world, C.x, C.z), low = M.y - g < 90;
      // au ras du sol : à hauteur d'homme ; plus haut : dans l'air, un peu sous la trajectoire
      C.y = low ? g + 2.2 + (i > 7 ? 10 : 0) : Math.max(g + 3, M.y - lat * (0.25 + 0.2 * (i % 4)) * (i % 4 === 3 ? -1 : 1));
      let score = -i * 0.25;
      if (!canSee(world, C, p)) score -= 20;
      if (!canSee(world, C, M)) score -= 8;
      if (colliders?.size) { if (colliders.near(C, 5)) score -= 12; if (colliders.sweep(C, p, 0.3)) score -= 5; }
      if (score > best) { best = score; this.at.copy(C); }
      if (score > -0.6) break;
    }
    this.d0 = this.at.distanceTo(p); this.span = Math.max(1.4 * this.d0, 120, speed * 2.6); this.fov.set(this._zoomLn(a, this.d0));
  }

  /** Logarithme du champ : l'avion garde une taille lisible, avec un grossissement plafonné. */
  _zoomLn(a, d) {
    const size = Math.max(a.spec.wingSpan, a.spec.length), z = clamp(this.ctx.settings.get('cameraZoom') || 1, 0.45, 2.5);
    return Math.log(clamp(2 * Math.atan(size * 2.1 / Math.max(d, 1)) / DEG / z, 7, 56));
  }

  step(dt, a) {
    this.cut = false;
    if (dt <= 0) return;
    this.t += dt;
    const d = this.at.distanceTo(a.render.position), rate = M.subVectors(a.render.position, this.at).dot(a.state.velocity) / Math.max(d, 1);
    this.blind = canSee(this.ctx.world, this.at, a.render.position, 0.5) ? 0 : this.blind + dt;
    // parti, manqué, ou caché : nouveau point de vue
    if (this.t > 1.2 && ((rate > 0 && d > this.span) || d > 1.9 * this.d0 + 60 || this.blind > 0.7)) this.place();
    else this.fov.to(this._zoomLn(a, d), dt);
  }

  pose(out, dt, a) {
    out.p.copy(this.at); out.fov = Math.exp(this.fov.x);
    return aimAt(out, a.render.position, UP, 0, -0.03, this.ctx.camera.aspect);
  }
}
