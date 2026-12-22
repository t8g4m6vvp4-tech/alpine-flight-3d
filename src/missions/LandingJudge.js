/**
 * Notation d'un atterrissage sur 1000 : précision du toucher 300, axe 200, douceur 250, vitesse 100, arrêt 150,
 * moins 60 par rebond et 150 si l'avion est endommagé. Logique pure, alimentée par les événements `touchdown`.
 */
import { clamp, toRunway, wrapDeg } from './geo.js';

const fr = (v, n = 0) => v.toFixed(n).replace('.', ',');

export class LandingJudge {
  constructor(frame, aim, spec) {
    this.f = frame; this.aim = aim; this.spec = spec; this.p = { along: 0, cross: 0 };
    this.reset();
  }
  reset() {
    this.touched = false; this.onRunway = false; this.along = 0; this.cross = 0; this.yaw = 0; this.vs = 0; this.speed = 0;
    this.bounces = 0; this.air = 0; this.still = 0; this.stopped = false; this.stopAlong = 0; this.stopCross = 0;
  }
  _inside(along, cross, tol) { return along > -tol && along < this.f.length + tol && Math.abs(cross) < this.f.width / 2 + tol; }

  touchdown(e, state) {
    const v = Math.abs(e.verticalSpeed);
    if (this.touched && this.air < 0.5) { if (this.air > 0.15) this.vs = Math.max(this.vs, v); return; }   // autre roue du même toucher
    if (this.touched) this.bounces++;
    toRunway(this.f, state.position.x, state.position.z, this.p);
    this.along = this.p.along; this.cross = this.p.cross; this.yaw = wrapDeg(state.heading - this.f.heading);
    this.vs = this.touched ? Math.max(this.vs, v) : v; this.speed = e.speed; this.air = 0;
    this.onRunway = this._inside(this.along, this.cross, 4);
    this.touched = true;
  }

  step(h, state) {
    if (!this.touched) return;
    this.air = state.onGround ? 0 : this.air + h;
    if (this.air > 6 || (!state.onGround && state.agl > 25)) { const b = this.bounces; this.reset(); this.bounces = b; return; }   // remise de gaz
    const v = Math.hypot(state.velocity.x, state.velocity.z);
    this.still = state.onGround && v < 1.2 ? this.still + h : 0;
    if (this.still > 0.7 && !this.stopped) {
      toRunway(this.f, state.position.x, state.position.z, this.p);
      this.stopped = true; this.stopAlong = this.p.along; this.stopCross = this.p.cross;
    }
  }

  get stopInside() { return this._inside(this.stopAlong, this.stopCross, 3); }

  score(damaged = false) {
    const { f, spec } = this, k = (x, full, zero) => 1 - clamp((x - full) / (zero - full), 0, 1);
    const gap = Math.abs(this.along - this.aim), reach = clamp(f.length * 0.3, 110, 380);
    const s = 300 * k(gap, 10, reach)
      + 140 * k(Math.abs(this.cross), 1.5, f.width / 2) + 60 * k(Math.abs(this.yaw), 2, 14)
      + 250 * k(this.vs, 0.9, spec.id === 'fighter' ? 5 : 4)
      + 100 * k(this.speed, spec.vapp * 1.02, spec.vapp * 1.4)
      + (this.stopInside ? 90 + 60 * k(this.stopAlong - this.along, f.length * 0.3, f.length * 0.75) : 0)
      - 60 * this.bounces - (damaged ? 150 : 0);
    return Math.max(0, Math.round(s));
  }

  details() {
    const d = this.along - this.aim;
    return [
      { label: 'Point de toucher', value: Math.abs(d) < 5 ? 'sur la cible' : `${Math.round(Math.abs(d))} m ${d > 0 ? 'trop long' : 'trop court'}` },
      { label: 'Écart d’axe', value: `${fr(Math.abs(this.cross), 1)} m` },
      { label: 'Vitesse verticale', value: `${fr(this.vs, 1)} m/s` },
      { label: 'Vitesse au toucher', value: `${Math.round(this.speed * 3.6)} km/h` },
      { label: 'Roulage', value: `${Math.round(Math.abs(this.stopAlong - this.along))} m` },
      ...(this.bounces ? [{ label: 'Rebonds', value: String(this.bounces) }] : []),
    ];
  }
}
