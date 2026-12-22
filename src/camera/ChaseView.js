import { Quaternion, Vector3 } from 'three';
import { Clearance } from './Clearance.js';
import { DEG, Spring, aimAt, basisToQuat, clamp, mix, smooth } from './math.js';

const STEP = 1 / 120, FOV = 50, ELEV = 10.5 * DEG;
const F = new Vector3(), U = new Vector3(), R = new Vector3(), Ft = new Vector3(), At = new Vector3(), vd = new Vector3(), ax = new Vector3(), dv = new Vector3(), w = new Vector3();
const target = new Vector3(), off = new Vector3(), dq = new Quaternion();
const PULL = 1.05;        // poids du haut de l'avion face à la verticale du monde : ≈ 51 % du roulis en virage

/**
 * Poursuite. Le « bras » est un repère complet (quaternion) mû par des couples de rappel :
 *  - pointage : ressort critique vers la direction de vol, mélange du nez et de la trajectoire ;
 *  - roulis : deux couples en sinus, l'un vers le haut de l'avion, l'autre vers la verticale du monde. Le second
 *    s'annule de lui-même à la verticale et quand la caméra a suivi l'avion sur le dos (boucle) : aucune singularité.
 *    Aucun angle d'Euler. Position = avion + bras, donc l'appareil ne tremble jamais dans l'image.
 */
export class ChaseView {
  constructor(ctx) {
    this.ctx = ctx; this.q = new Quaternion(); this.W = new Vector3();
    this.pF = new Vector3(); this.pA = new Vector3(); this.vel = new Vector3();
    this.e = new Vector3(); this.ev = new Vector3();         // écart élastique (inertie de la caméra)
    this.fov = new Spring(FOV, 2.6); this.kick = new Spring(0, 5); this.side = new Spring(0, 2.2); this.zoom = new Spring(0, 9);
    this.inv = 0; this.safe = new Clearance(ctx);
  }

  /** Distance de base : l'avion tient dans la bande centrale libre, entre les pouces. */
  static distance(spec) { return 1.25 * spec.wingSpan + 0.5 * spec.length; }

  _targets(a) {
    const s = a.state, q = a.render.quaternion;
    Ft.set(0, 0, -1).applyQuaternion(q); At.set(0, 1, 0).applyQuaternion(q);
    w.copy(s.angularVelocity).applyQuaternion(q);
    const speed = s.velocity.length();
    vd.copy(s.velocity).divideScalar(Math.max(speed, 1e-3));
    // en décrochage ou en vrille, la trajectoire reste stable alors que le nez tournoie
    const k = mix(0.35, 0.8, smooth(0.35, 0.9, s.stall)) * smooth(8, 25, speed) * smooth(-0.1, 0.5, vd.dot(Ft));
    ax.crossVectors(w, Ft).multiplyScalar(0.15 * (1 - smooth(0.3, 0.8, s.stall)));    // anticipe le nez
    Ft.add(ax).multiplyScalar(1 - k).addScaledVector(vd, k);
    Ft.y *= s.onGround ? 0.45 : 0.9;
    if (Ft.lengthSq() < 1e-4) Ft.copy(this.pF);
    Ft.normalize();
  }

  /** Coupe franche derrière l'avion. */
  snap() {
    const a = this.ctx.aircraft; if (!a) return;
    this._targets(a);
    this.pF.copy(Ft); this.pA.copy(At); this.W.set(0, 0, 0); this.e.set(0, 0, 0); this.ev.set(0, 0, 0); this.vel.copy(a.state.velocity); this.inv = 0;
    // roulis d'équilibre approché : somme pondérée des deux verticales
    U.set(0, 1, 0).addScaledVector(At, PULL * (1 + At.y) / 2);
    R.crossVectors(Ft, U); if (R.lengthSq() < 1e-4) R.crossVectors(Ft, At); R.normalize(); U.crossVectors(R, Ft);
    basisToQuat(R, U, F.copy(Ft).negate(), this.q);
    this.fov.set(this._fovGoal(a)); this.kick.set(0); this.side.set(0); this.zoom.set(this._zoomGoal()); this.safe.reset();
  }

  _zoomGoal() { return Math.log(clamp(this.ctx.settings.get('cameraZoom') || 1, 0.45, 2.5)); }
  _fovGoal(a) {
    const s = a.state, sp = a.spec, v = clamp((s.airspeed - sp.vs) / (Math.max(sp.maxLevelSpeed, sp.vs + 1) - sp.vs), 0, 1.1);
    return FOV + 9.5 * v ** 1.25 + 2 * smooth(1.5, 7, s.airspeed / Math.max(s.agl, 12));
  }

  /** Avance l'état ; dt = 0 en pause. */
  step(dt, a) {
    this._targets(a);
    dv.copy(a.state.velocity).sub(this.vel); this.vel.copy(a.state.velocity);
    if (dt <= 0) return;
    const n = Math.max(1, Math.round(dt / STEP)), h = dt / n, s = a.state;
    if (s.crashed || dv.lengthSq() > 900) dv.set(0, 0, 0);
    const spin = s.stall > 0.6 ? 0.5 : 1, D = ChaseView.distance(a.spec);

    F.set(0, 0, -1).applyQuaternion(this.q);
    // inertie : la caméra subit l'accélération de l'avion au bout d'un ressort (recul à la mise en gaz…)
    const along = dv.dot(F);
    this.ev.addScaledVector(F, -along * 1.1).addScaledVector(ax.copy(dv).addScaledVector(F, -along), -0.35);

    for (let i = 1; i <= n; i++) {
      const t = i / n;
      vd.copy(this.pF).lerp(Ft, t).normalize(); ax.copy(this.pA).lerp(At, t);
      this._sub(h, vd, ax, w, spin);
      const o = 4.2, den = 1 / (1 + 2 * o * h + o * o * h * h);
      this.ev.addScaledVector(this.e, -o * o * h).multiplyScalar(den); this.e.addScaledVector(this.ev, h);
    }
    this.pF.copy(Ft); this.pA.copy(At);
    const lim = 0.11 * D, len = this.e.length();
    if (len > lim) { this.e.multiplyScalar(lim / len); this.ev.multiplyScalar(0.9); }

    // sens du virage : inclinaison réelle, nulle à la verticale comme sur le dos
    R.set(1, 0, 0).applyQuaternion(a.render.quaternion);
    this.side.to(clamp(-R.y, -1, 1) * smooth(0, 0.5, At.y) * smooth(15, 40, s.airspeed), dt);
    this.fov.to(this._fovGoal(a), dt);
    this.kick.to(a.spec.hasAfterburner ? s.afterburner : 0, dt, s.afterburner > this.kick.x ? 6 : 2.5);
  }

  /** Un pas du bras : f direction voulue, up haut de l'avion, spinW vitesse angulaire de l'avion (monde). */
  _sub(h, f, up, spinW, stiff) {
    const W = this.W, q = this.q;
    F.set(0, 0, -1).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q);
    // pointage
    let wr = W.dot(F);
    W.addScaledVector(F, -wr);
    R.crossVectors(F, f);
    const sin = R.length(), cos = F.dot(f), ang = Math.atan2(sin, cos);
    if (sin > 1e-6) R.divideScalar(sin); else if (cos < 0) R.crossVectors(U, F); else R.set(0, 0, 0);
    const o = 6.5 * stiff * (1 + 0.35 * ang * ang);
    W.addScaledVector(R, o * o * ang * h).multiplyScalar(1 / (1 + 2 * o * h + o * o * h * h));
    const m = W.length(); if (m > 3.6) W.multiplyScalar(3.6 / m);
    // roulis
    R.crossVectors(U, up); const sa = R.dot(F), ca = U.dot(up);
    const sw = U.x * F.z - U.z * F.x, cw = U.y, p = spinW.dot(F);        // sw = (U × Y)·F
    const ka = PULL * (1 + ca) / 2 / (1 + (p / 1.7) ** 2);
    const calm = cw < -0.2 && Math.abs(F.y) < 0.6 && Math.abs(spinW.dot(R.crossVectors(F, U))) < 0.22;
    this.inv = calm ? this.inv + h : cw > 0 ? 0 : Math.max(0, this.inv - h * 2);
    const right = smooth(2.2, 4, this.inv);                              // vol dos durable : l'horizon se redresse
    const kw = mix(0.1, 1, smooth(-0.25, 0.35, cw)) + right * 1.6;
    const bias = right * (Math.abs(sw) < 0.25 ? (sw < 0 ? -0.25 : 0.25) : 0);
    const or = 3.3, torque = (ka * sa * (1 - 0.8 * right) + kw * (sw + bias)) / (1 + PULL);
    wr = clamp((wr + or * or * torque * h) / (1 + 2 * or * h), -2.6, 2.6);
    W.addScaledVector(F, wr);
    const a = W.length() * h;
    if (a > 1e-9) { R.copy(W).multiplyScalar(h / a); q.premultiply(dq.setFromAxisAngle(R, a)).normalize(); }
  }

  /** Écrit le plan final. look : regard libre. */
  pose(out, dt, a, look) {
    const { camera, size } = this.ctx, spec = a.spec, aspect = camera.aspect || size.w / size.h;
    out.fov = clamp(this.fov.x + 4.5 * this.kick.x, 30, 68);
    this.zoom.to(this._zoomGoal(), dt);
    const comp = Math.tan(FOV * DEG / 2) / Math.tan(out.fov * DEG / 2);
    const D = ChaseView.distance(spec) * Math.exp(-this.zoom.x) * mix(1, comp, 0.55) * Math.max(1, 1.95 / aspect);
    F.set(0, 0, -1).applyQuaternion(this.q); U.set(0, 1, 0).applyQuaternion(this.q); R.set(1, 0, 0).applyQuaternion(this.q);
    target.set(0, 0, (spec.noseZ + spec.tailZ) / 2).applyQuaternion(a.render.quaternion).add(a.render.position);
    const E = clamp(ELEV + look.pitch, -75 * DEG, 82 * DEG), c = Math.cos(E);
    off.set(0, 0, 0).addScaledVector(R, Math.sin(look.yaw) * c).addScaledVector(U, Math.sin(E)).addScaledVector(F, -Math.cos(look.yaw) * c);
    out.p.copy(target).addScaledVector(off, D);
    this.safe.obstacles(out.p, target, a.state.velocity, dt);
    this.safe.ground(out.p, target, a.state.velocity, dt);
    // chandelle au ras du sol : la caméra bloquée par le relief s'écarte au lieu de se coller à l'avion
    off.subVectors(out.p, target); const d = off.length(), min = 0.55 * D;
    if (d < min && this.safe.tuck < 0.01 && this.safe.lift.x > 0.5) { ax.copy(U).negate(); ax.y = 0; if (ax.lengthSq() > 1e-3) out.p.addScaledVector(ax.normalize(), min - d); }
    const L = look.weight;
    aimAt(out, target, U, -0.13 * this.side.x * (1 - L), mix(-0.15, -0.04, L), aspect);
    out.p.add(this.e);
    return out;
  }
}


