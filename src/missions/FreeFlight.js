/**
 * Vol libre : aucune contrainte, seulement de discrètes félicitations (figures, ponts franchis par-dessous, beaux
 * atterrissages). Désactivables par le réglage `flightTips` (absent ou vrai = actif).
 */
import { num } from './format.js';
import { runwayFrame, toRunway } from './geo.js';

const rel = { along: 0, cross: 0 };
/** Toast de figure pendant une activité qui ne la note pas. */
export function toastFigures(run, f) { if (run.tips) run.toast(f.count > 1 ? `${f.name} ×${f.count}` : f.name, 'success', 1.8); }

/** Détecte le passage sous un tablier : segment parcouru contre le rectangle vertical entre tablier et sol. */
export class BridgeWatch {
  constructor(meta, onPass) {
    this.onPass = onPass; this.time = 0;
    this.list = meta.bridges.filter((b) => b.clearance >= 25).map((b) => ({ name: b.name, ax: b.a[0], ay: b.a[1], az: b.a[2], ex: b.b[0] - b.a[0], ey: b.b[1] - b.a[1], ez: b.b[2] - b.a[2], clearance: b.clearance, last: -99 }));
  }
  step(h, a, b) {
    this.time += h;
    const dx = b.x - a.x, dz = b.z - a.z;
    for (let i = 0; i < this.list.length; i++) {
      const o = this.list[i], den = dx * o.ez - dz * o.ex;
      if (den === 0) continue;
      const t = ((o.ax - a.x) * o.ez - (o.az - a.z) * o.ex) / den, u = ((o.ax - a.x) * dz - (o.az - a.z) * dx) / den;
      if (t < 0 || t >= 1 || u < 0 || u > 1) continue;
      const under = o.ay + o.ey * u - (a.y + (b.y - a.y) * t);
      if (under > 0 && under < o.clearance + 20 && this.time - o.last > 20) { o.last = this.time; this.onPass(o.name); }
    }
  }
}

export class FreeFlight {
  constructor(run) {
    this.run = run; this.wait = 0; this.vs = 0; this.airTime = 0; this.where = '';
    this.runways = run.ctx.world.meta.airports.flatMap((p) => p.runways.map((r) => ({ name: p.name, f: runwayFrame(r) })));
  }
  start() {}
  step(h, s) {
    this.airTime = s.onGround ? this.airTime : this.airTime + h;
    if (this.wait <= 0) return;
    this.wait = s.onGround ? this.wait - h : 2.5;                    // il faut rester posé
    if (s.crashed || (!s.onGround && s.agl > 20)) { this.wait = 0; return; }
    if (this.wait > 0 || !this.run.tips) return;
    const q = this.vs < 1 ? 'Atterrissage en douceur' : this.vs < 2.2 ? 'Bel atterrissage' : 'Posé !';
    this.run.toast(`${q} · ${this.where} · ${num(this.vs, 1)} m/s`, 'success', 2.6);
  }
  touchdown(e, s) {
    if (this.wait > 0) { this.vs = Math.max(this.vs, Math.abs(e.verticalSpeed)); return; }
    if (this.airTime < 8) return;
    this.airTime = 0; this.vs = Math.abs(e.verticalSpeed); this.wait = 2.5; this.where = 'en pleine nature';
    for (const r of this.runways) { toRunway(r.f, s.position.x, s.position.z, rel); if (rel.along > -5 && rel.along < r.f.length + 5 && Math.abs(rel.cross) < r.f.width / 2 + 4) this.where = r.name; }
  }
  figure(f) { toastFigures(this.run, f); }
  bridge(name) { if (this.run.tips) this.run.toast(`Sous le pont : ${name}`, 'success', 2.4); }
}
