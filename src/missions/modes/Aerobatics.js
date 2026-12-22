import { FIGURES } from '../FigureDetector.js';
import { num } from '../format.js';

const ZONE = { trainer: 4200, aero: 4200, fighter: 7000 }, CHAIN = 12, STEP = 0.15, MAX_MULT = 2;

/**
 * Voltige notée. Points = base × qualité × multiplicateur d'enchaînement × (1, 0,6, 0,3 puis 0,15 si la figure est répétée).
 * Programme imposé : une figure demandée vaut son plein tarif + 100, et finir vite rapporte 2 points par seconde.
 * Une figure terminée sous le plancher ou hors de la zone ne compte pas.
 */
export class Aerobatics {
  constructor(run, setup) {
    this.run = run; this.center = setup.center; this.program = run.def.program || null; this.left = run.def.duration; this.floor = run.def.floor;
    this.seen = {}; this.mult = 1; this.best = 1; this.last = -99; this.t = 0; this.count = 0; this.total = 0; this.top = { name: '', points: 0 }; this.low = false; this.lowT = 0; this.away = false; this.next = 0; this.second = 0;
  }
  start() {
    const M = this.run.M;
    M.phase = 'running'; M.progress.total = 0;   // le HUD montre alors le score ; l'objectif donne le rang de la figure
    M.score = 0; M.time = this.left;
    this.run.field?.setZone(this.center);
    this.run.target(this.center.x, this.center.y, this.center.z, 'Zone de voltige');
    this._text();
  }
  _text() {
    const run = this.run;
    if (this.low) run.objective(`Remontez au-dessus de ${this.floor} m !`);
    else if (this.away) run.objective('Revenez dans la zone de voltige');
    else if (this.program) run.objective(`Figure ${this.next + 1} sur ${this.program.length} : ${FIGURES[this.program[this.next]].name}`);
    else run.objective(this.mult > 1 ? `Enchaînement ×${num(this.mult, 2)} : continuez !` : 'Enchaînez des figures variées');
  }
  step(h, s) {
    const run = this.run;
    this.t += h; this.left -= h; run.M.time = Math.max(0, this.left);
    const low = s.agl < this.floor, away = Math.hypot(s.position.x - this.center.x, s.position.z - this.center.z) > ZONE[run.spec.id];
    if (low !== this.low || away !== this.away) { this.low = low; this.away = away; if (low) run.toast('Sous le plancher : figures non comptées', 'warn', 2); this._text(); }
    if (this.mult > 1 && this.t - this.last > CHAIN) { this.mult = 1; this._text(); }
    const n = Math.ceil(this.left);
    if (n !== this.second && n <= 5 && n >= 0) { this.second = n; run.countdown(n); }
    if (this.left <= 0) this._end();
  }
  figure(f) {
    const run = this.run;
    if (this.low || this.away) { run.toast(`${f.name} non compté`, 'warn', 1.6); return; }
    const seen = this.seen[f.id] || 0; this.seen[f.id] = seen + 1;
    this.mult = this.t - this.last < CHAIN ? Math.min(MAX_MULT, this.mult + STEP) : 1; this.last = this.t; this.best = Math.max(this.best, this.mult);
    const asked = this.program && f.id === this.program[this.next];
    const rate = asked ? 1 : this.program ? 0.15 : [1, 0.6, 0.3][seen] ?? 0.15;
    const pts = Math.round(f.points * f.quality * this.mult * rate) + (asked ? 100 : 0);
    this.count++; this.total += f.quality; run.M.score += pts;
    if (pts > this.top.points) { this.top.points = pts; this.top.name = f.name; }
    run.toast(`${f.name} +${pts}`, 'success', 1.8);
    if (asked) {
      this.next++; run.M.progress.done = this.next; run.checkpoint(this.next - 1, this.program.length, true);
      if (this.next === this.program.length) { run.M.score += Math.round(Math.max(0, this.left) * 2); this._end(); return; }
    }
    this._text(); run.touch();
  }
  _end() {
    const run = this.run;
    if (this.program && !this.next) { run.fail('Aucune figure du programme réalisée'); return; }
    if (!this.count) { run.fail('Aucune figure reconnue'); return; }
    run.complete(run.M.score, [
      { label: 'Figures réussies', value: this.program ? `${this.next} sur ${this.program.length}` : String(this.count) },
      { label: 'Qualité moyenne', value: `${Math.round((100 * this.total) / this.count)} %` },
      { label: 'Meilleure figure', value: `${this.top.name} (${this.top.points})` },
      { label: 'Meilleur enchaînement', value: `×${num(this.best, 2)}` },
      ...(this.program ? [{ label: 'Temps restant', value: `${Math.max(0, Math.round(this.left))} s` }] : []),
    ]);
  }
}
