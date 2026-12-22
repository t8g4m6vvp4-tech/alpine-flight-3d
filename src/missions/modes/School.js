import { LandingJudge } from '../LandingJudge.js';
import { crossGate, HIT, MISS } from '../gates.js';
import { DEG, clamp, toRunway, fromRunway } from '../geo.js';
import { num } from '../format.js';

const rel = { along: 0, cross: 0 }, cross = { t: 0, off: 0 };

/**
 * Leçons guidées. Une étape : { text, done(t) → bool, enter?(), gate? }. L'élève ne peut pas « rater » une étape, seule
 * la note en souffre. Tronc commun aux deux leçons : la mise en vol.
 */
class Lesson {
  constructor(run, setup) {
    this.run = run; this.c = setup.circuit; this.f = this.c.frame; this.k = -1; this.t = 0; this.stepT = 0;
    this.axis = 0; this.stalls = 0; this.gatesHit = 0; this.steps = []; this.s = null;
  }
  takeoffSteps() {
    const { spec } = this.run, vr = Math.round(spec.vr * 3.6);
    return [
      { text: 'Poussez la manette des gaz à fond', done: () => this.run.ctx.controls.throttle > 0.85 },
      { text: `Gardez l’axe au palonnier jusqu’à ${vr} km/h`, done: () => this.s.ias > spec.vr * 0.97 || this.air() },
      { text: 'Tirez doucement sur le manche pour décoller', done: () => this.air() && this.s.agl > 6 },
      { text: 'Montez dans l’axe, manche presque au neutre', done: () => this.s.agl > 90 },
    ];
  }
  air() { return !this.s.onGround; }
  start() {
    const M = this.run.M;
    M.phase = 'running'; M.progress.total = this.steps.length; M.score = 0;
    this.s = this.run.state;
    this.run.field?.setCourse(this.gates, null, true);
    this._next();
  }
  _next() {
    this.k++; this.stepT = 0;
    const st = this.steps[this.k], run = this.run;
    run.M.progress.done = this.k;
    if (!st) { this.finish(); return; }
    if (this.k) run.checkpoint(this.k - 1, this.steps.length, true);
    if (st.gate) { run.field?.setActive(this.gates.indexOf(st.gate)); run.target(st.gate.x, st.gate.y, st.gate.z, st.label); } else if (st.point) run.target(st.point.x, st.point.y, st.point.z, st.label);
    else run.target(null);
    st.enter?.(); run.objective(st.text);
  }
  step(h, s, a, b) {
    this.s = s; this.t += h; this.stepT += h; this.run.M.time = this.t;
    if (s.onGround && this.k < 3) { toRunway(this.f, s.position.x, s.position.z, rel); this.axis = Math.max(this.axis, Math.abs(rel.cross)); if (Math.abs(rel.cross) > this.f.width / 2 + 12) { this.run.fail('Sortie de piste : gardez l’axe au palonnier'); return; } }
    const st = this.steps[this.k];
    if (st.gate) {
      const r = crossGate(st.gate, a, b, cross), i = this.gates.indexOf(st.gate);
      if (r === HIT) { this.gatesHit++; this.run.field?.pass(i); this._next(); } else if (r === MISS && Math.hypot(b.x - st.gate.x, b.z - st.gate.z) < 700) { this.run.field?.miss(i); this.run.toast('Anneau manqué, continuez vers le suivant', 'info', 2); this._next(); }
    } else if (st.done(this.stepT)) this._next();
    if (!this.run.over && this.t > 900) this.run.fail('Temps écoulé');
  }
  stall(on) { if (on) { this.stalls++; this.run.toast('Décrochage : poussez sur le manche !', 'warn', 2.2); } }
}

/** Leçon 1 : décoller, monter, virer vers un anneau, stabiliser. */
export class TakeoffLesson extends Lesson {
  constructor(run, setup) {
    super(run, setup);
    const f = this.f, p = fromRunway(f, f.length + 1700, -520), q = fromRunway(f, f.length + 2700, -1500), mk = (o, dir) => ({ x: o.x, y: f.y + 230, z: o.z, nx: 0, ny: 0, nz: 0, radius: 60, shape: 0, ...dir });
    const left = (deg) => { const c = Math.cos(deg * DEG), k = Math.sin(deg * DEG); return { nx: f.sx * c + f.sz * k, nz: f.sz * c - f.sx * k }; };
    this.gates = [mk(p, left(25)), mk(q, left(45))];
    let still = 0;
    this.steps = [...this.takeoffSteps(),
      { text: 'Inclinez doucement à gauche vers l’anneau', gate: this.gates[0], label: 'Anneau 1' },
      { text: 'Continuez vers le second anneau, à la même hauteur', gate: this.gates[1], label: 'Anneau 2' },
      { text: 'Remettez les ailes à plat et relâchez le manche', enter: () => { still = 0; }, done: (t) => { const s = this.s; still = Math.abs(s.rollDeg) < 6 && Math.abs(s.verticalSpeed) < 3.5 ? still + 1 / 120 : 0; return still > 3 || t > 25; } }];
  }
  finish() {
    const axis = 250 * (1 - clamp((this.axis - 1.5) / 14, 0, 1)), rings = 150 * this.gatesHit, stall = 200 * Math.max(0, 1 - this.stalls / 2), pace = 250 * (1 - clamp((this.t - 125) / 160, 0, 1));
    this.run.complete(Math.round(axis + rings + stall + pace), [
      { label: 'Écart d’axe au décollage', value: `${num(this.axis, 1)} m` },
      { label: 'Anneaux', value: `${this.gatesHit} sur 2` },
      { label: 'Décrochages', value: String(this.stalls) },
      { label: 'Durée', value: `${Math.round(this.t)} s` },
    ]);
  }
}

/** Leçon 2 : tour de piste complet, noté pour un tiers sur les anneaux et pour deux tiers sur l'atterrissage. */
export class CircuitLesson extends Lesson {
  constructor(run, setup) {
    super(run, setup);
    this.gates = this.c.gates; this.judge = new LandingJudge(this.f, this.c.aim, run.spec);
    const g = this.gates, c = run.ctx.controls, t = fromRunway(this.f, this.c.aim), touch = { ...t, y: this.f.y };
    this.steps = [...this.takeoffSteps(),
      { text: 'Montez droit devant jusqu’au premier anneau', gate: g[0], label: 'Montée' },
      { text: 'Virez à gauche : vent traversier', gate: g[1], label: 'Vent traversier' },
      { text: 'Encore à gauche : longez la piste en sens inverse, à hauteur constante', gate: g[2], label: 'Vent arrière' },
      { text: 'Réduisez les gaz de moitié', done: (d) => c.throttle < 0.62 || d > 12 },
      { text: 'Poursuivez la vent arrière jusqu’à l’anneau', gate: g[3], label: 'Fin de vent arrière' },
      { text: 'Virez à gauche en étape de base et sortez les volets', gate: g[4], label: 'Étape de base' },
      { text: 'Dernier virage : alignez-vous sur la piste', gate: g[5], label: 'Finale' },
      { text: 'Visez la cible, puis coupez les gaz et arrondissez au ras du sol', point: touch, label: 'Piste', enter: () => run.field?.setLanding([], touch, this.f), done: () => this.judge.touched },
      { text: 'Freinez jusqu’à l’arrêt complet', point: touch, label: 'Piste', done: () => this.judge.stopped }];
  }
  step(h, s, a, b) {
    this.judge.step(h, s);
    if (this.judge.touched && !this.judge.onRunway) { this.run.fail('Posé en dehors de la piste'); return; }
    super.step(h, s, a, b);
  }
  touchdown(e, s) { if (this.k > 6) this.judge.touchdown(e, s); }
  finish() {
    const n = this.gates.length, land = this.judge.score(this.s.damaged);
    this.run.complete(Math.round((330 * this.gatesHit) / n + 0.67 * land), [
      { label: 'Anneaux du circuit', value: `${this.gatesHit} sur ${n}` },
      { label: 'Note d’atterrissage', value: `${land} sur 1000` },
      ...this.judge.details(),
    ]);
  }
}
