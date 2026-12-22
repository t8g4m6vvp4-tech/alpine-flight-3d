import { crossGate, clearBridgeGates, HIT, MISS, NONE } from '../gates.js';
import { clock, kmh, km } from '../format.js';
import { toastFigures } from '../FreeFlight.js';

const PENALTY = 5, COUNT = 3;                       // s par porte manquée, compte à rebours
const cross = { t: 0, off: 0 };

/** Course contre la montre : portes dans l'ordre, +5 s par porte manquée, échec au-delà d'un quart de portes manquées. */
export class Race {
  constructor(run, setup) {
    this.run = run; this.c = setup.course; this.gates = this.c.gates;
    this.i = 0; this.t = -COUNT; this.missed = 0; this.vMax = 0; this.count = COUNT + 1; this.precise = 0;
    this.maxMissed = Math.max(2, Math.floor(this.gates.length / 4));
    this.limit = run.def.medals.bronze * 1.8;
  }
  start() {
    clearBridgeGates(this.gates, this.run.ctx.colliders);
    const M = this.run.M;
    M.phase = 'countdown'; M.progress.total = this.gates.length;
    this.run.field?.setCourse(this.gates, this.c);
    this._aim();
    this.run.objective('Préparez-vous : première porte droit devant');
  }
  _aim() {
    const g = this.gates[this.i], last = this.i === this.gates.length - 1, noun = this.gates[0].shape ? 'Porte' : 'Anneau';
    this.run.field?.setActive(this.i);
    this.run.target(g.x, g.y, g.z, last ? 'Arrivée' : g.bridge || `${noun} ${this.i + 1}`);
  }
  step(h, s, a, b) {
    const run = this.run, M = run.M;
    this.t += h; this.vMax = Math.max(this.vMax, s.airspeed);
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n !== this.count) { this.count = n; run.countdown(n); }
    } else if (this.count) { this.count = 0; M.phase = 'running'; run.countdown(0); run.objective(this._text()); }
    M.time = Math.max(0, this.t) + this.missed * PENALTY;
    const g = this.gates[this.i];
    let r = crossGate(g, a, b, cross);
    if (r === MISS && Math.hypot(b.x - g.x, b.y - g.y, b.z - g.z) > g.radius * 14) r = NONE;   // passage lointain : la porte reste à prendre
    // la porte suivante franchie proprement vaut porte précédente manquée
    if (r === NONE && this.i + 1 < this.gates.length && crossGate(this.gates[this.i + 1], a, b, cross) === HIT) { this._pass(false, cross); if (run.over) return; r = HIT; crossGate(this.gates[this.i], a, b, cross); }
    if (r !== NONE) this._pass(r === HIT, cross, h);
    if (!run.over && M.time > this.limit) run.fail('Temps écoulé');
  }
  _text() {
    const n = this.gates.length - this.i;
    return n > 1 ? (this.gates[0].shape ? `Franchissez les portes : encore ${n}` : `Traversez les anneaux : encore ${n}`) : 'Dernière ligne droite !';
  }
  _pass(ok, c, h = 0) {
    const run = this.run, i = this.i++;
    if (ok) { this.precise += 1 - c.off; run.field?.pass(i); }
    else {
      this.missed++; run.field?.miss(i);
      run.toast(`Porte manquée : +${PENALTY} s`, 'warn', 1.8);
      if (this.missed > this.maxMissed) { run.fail('Trop de portes manquées'); return; }
    }
    run.M.progress.done = this.i;
    run.checkpoint(i, this.gates.length, ok);
    if (this.i < this.gates.length) { this._aim(); run.objective(this._text()); return; }
    const raw = Math.max(0, this.t - h * (1 - c.t));             // instant exact du franchissement, sous le pas physique
    run.complete(raw + this.missed * PENALTY, [
      { label: 'Temps de vol', value: clock(raw) },
      { label: 'Portes manquées', value: this.missed ? `${this.missed} (+${this.missed * PENALTY} s)` : 'aucune' },
      { label: 'Précision', value: `${Math.round((100 * this.precise) / this.gates.length)} %` },
      { label: 'Vitesse moyenne', value: kmh(this.c.length / Math.max(1, raw)) },
      { label: 'Vitesse maximale', value: kmh(this.vMax) },
      { label: 'Longueur', value: km(this.c.length) },
    ]);
  }
  figure(f) { toastFigures(this.run, f); }
}
