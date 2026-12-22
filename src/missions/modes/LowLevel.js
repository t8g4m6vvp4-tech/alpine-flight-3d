import { crossGate, HIT } from '../gates.js';
import { clamp } from '../geo.js';
import { num, km } from '../format.js';

const cross = { t: 0, off: 0 }, TOLERANCE = 8, COUNT = 3;

/**
 * Vol rasant : les points (1000 au mieux) récompensent chaque mètre avancé le long de la vallée, pondéré par la hauteur
 * (pleins points sous `full` m, plus rien au-delà de `limit`). Tourner en rond ne rapporte rien.
 */
export class LowLevel {
  constructor(run, setup) {
    const d = run.def;
    this.run = run; this.c = setup.course; this.gates = this.c.gates; this.p = this.c.path; this.full = d.full; this.limit = d.limit; this.corridor = d.corridor;
    this.k = 0; this.i = 0; this.t = -COUNT; this.count = COUNT + 1; this.score = 0; this.high = 0; this.warned = false; this.sum = 0; this.len = 0; this.min = Infinity;
  }
  start() {
    const M = this.run.M;
    M.phase = 'countdown'; M.progress.total = 0;        // le HUD montre alors le score plutôt que les repères
    this.run.field?.setCourse(this.gates, this.c); this._aim();
    this.run.objective(`Suivez la vallée sous ${this.limit} m du sol`);
  }
  _aim() { const g = this.gates[this.i]; this.run.field?.setActive(this.i); this.run.target(g.x, g.y, g.z, this.i === this.gates.length - 1 ? 'Arrivée' : `Repère ${this.i + 1}`); }
  step(h, s, a, b) {
    const run = this.run, M = run.M, p = this.p, ds = this.c.ds;
    this.t += h;
    const n = Math.max(0, Math.ceil(-this.t));
    if (n !== this.count) { this.count = n; run.countdown(n); if (!n) M.phase = 'running'; }
    M.time = Math.max(0, this.t);
    const k0 = this.k;
    while (this.k < p.length - 1 && (b.x - p[this.k + 1].x) * p[this.k + 1].tx + (b.z - p[this.k + 1].z) * p[this.k + 1].tz >= 0) this.k++;
    const q = p[this.k], side = Math.abs((b.x - q.x) * -q.tz + (b.z - q.z) * q.tx), agl = s.agl;
    if (this.t < 0) return;
    const inside = side < this.corridor && agl < this.limit;
    if (this.k > k0) {
      const d = (this.k - k0) * ds;
      this.sum += agl * d; this.len += d;
      if (inside) this.score += ((1000 * d) / this.c.length) * (1 - 0.85 * clamp((agl - this.full) / (this.limit - this.full), 0, 1));
      M.score = Math.round(Math.min(1000, this.score)); run.touch();
    }
    this.min = Math.min(this.min, agl);
    // dépassement : avertissement, puis échec
    if (inside) { this.high = Math.max(0, this.high - 2 * h); if (this.warned && !this.high) { this.warned = false; run.objective(`Suivez la vallée sous ${this.limit} m du sol`); } }
    else {
      this.high += h;
      if (!this.warned && this.high > 0.6) { this.warned = true; run.objective(side >= this.corridor ? 'Revenez au-dessus de la vallée !' : `Trop haut : redescendez sous ${this.limit} m !`); run.toast(side >= this.corridor ? 'Hors du couloir' : 'Trop haut', 'warn', 1.5); }
      if (this.high > TOLERANCE) { run.fail(side >= this.corridor ? 'Vous avez quitté la vallée' : 'Repéré : trop haut trop longtemps'); return; }
    }
    // un repère contourné ne bloque pas la suite : il est dépassé dès que l'avion a progressé au-delà
    const g = this.gates[this.i], r = crossGate(g, a, b, cross), end = this.i === this.gates.length - 1;
    if (r !== HIT && !(end ? this.k >= p.length - 1 : this.k * ds > g.s + 80)) return;
    if (r === HIT) run.field?.pass(this.i); else run.field?.miss(this.i);
    run.checkpoint(this.i, this.gates.length, r === HIT);
    this.i++; M.progress.done = this.i;
    if (this.i < this.gates.length) { this._aim(); return; }
    run.complete(Math.round(Math.min(1000, this.score)), [
      { label: 'Hauteur moyenne', value: `${Math.round(this.sum / Math.max(1, this.len))} m` },
      { label: 'Passage le plus bas', value: `${num(this.min, this.min < 10 ? 1 : 0)} m` },
      { label: 'Durée', value: `${Math.round(this.t)} s` },
      { label: 'Distance', value: km(this.c.length) },
    ]);
  }
}
