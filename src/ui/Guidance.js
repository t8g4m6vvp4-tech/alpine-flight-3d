/** Cible de navigation courante : objectif de mission, aérodrome choisi sur la carte, ou aérodrome le plus proche. */
import { approach, attitude, bearing, glideAngle, landingReverse, nearestAirport, oneWay, runwayEnd } from './nav.js';

const AUTO_RANGE = 16000;

export class Guidance {
  constructor(ctx) {
    this.ctx = ctx;
    this.airport = null;              // aérodrome guidé
    this.selected = false;            // choisi par le joueur (sinon : le plus proche)
    this.end = null; this.reverse = null;
    this.ap = { active: false, along: 0, lateral: 0, vertical: 0, loc: 0, glide: 0, dist: 0, bearing: 0 };
    this.mission = false; this.name = ''; this.distance = 0; this.bearing = 0; this.visible = false;
    this.att = { pitch: 0, roll: 0, heading: 0 };
    this._end = {};
  }
  select(id) {
    this.airport = this.ctx.world.meta.airports.find((a) => a.id === id) || null;
    this.selected = !!this.airport; this.reverse = null;
    this.ctx.bus.emit('nav:target', id || null);
  }
  clear() { this.airport = null; this.selected = false; this.reverse = null; this.visible = false; this.mission = false; this.ap.active = false; }

  /** À ≤ 10 Hz pour le choix de la cible ; renvoie this. */
  update(p) {
    const { ctx } = this, t = ctx.mission?.target;
    this.mission = !!t && !this.selected;
    if (this.mission) {
      const dx = t.x - p.x, dz = t.z - p.z;
      this.name = t.label || 'Objectif'; this.distance = Math.hypot(dx, dz); this.bearing = bearing(dx, dz); this.visible = true;
    }
    if (!this.selected) this.airport = nearestAirport(ctx.world.meta.airports, p.x, p.z, this.airport);
    const a = this.airport;
    if (!a) { this.visible = this.mission; return this; }
    let rw = a.runways[0], rd = Infinity;
    for (const r of a.runways) { const d = (r.x - p.x) ** 2 + (r.z - p.z) ** 2; if (d < rd) { rd = d; rw = r; } }
    const rev = landingReverse(rw, p.x, p.z, this.end?.rw === rw ? this.reverse : null, oneWay(a));
    if (this.end?.rw !== rw || rev !== this.reverse) { this.reverse = rev; this.end = runwayEnd(rw, rev, this._end); this.end.rw = rw; this.slope = glideAngle(a); this.label = `${a.type === 'airport' ? a.icao : a.name} · piste ${this.end.name}`; }
    this.track(p);
    if (!this.mission) {
      this.name = this.label; this.distance = this.ap.dist; this.bearing = this.ap.bearing;
      this.visible = this.selected || (this.distance < AUTO_RANGE && !ctx.aircraft.state.onGround);
    }
    return this;
  }
  /** Écarts d'approche : à chaque image. */
  track(p) { if (this.end) approach(this.end, this.slope, p.x, p.y, p.z, this.att.heading, this.ap); }
  attitude(q) { return attitude(q, this.att); }
}
