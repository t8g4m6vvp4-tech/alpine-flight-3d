import { LandingJudge } from '../LandingJudge.js';
import { toRunway } from '../geo.js';
import { km } from '../format.js';

const rel = { along: 0, cross: 0 }, FAILURE = 3;    // secondes de vol avant la panne

/** Atterrissage de précision ; avec `engineOut`, le moteur s'arrête peu après le départ et ne redémarre pas. */
export class Landing {
  constructor(run, setup) {
    this.run = run; this.a = setup.landing; this.judge = new LandingJudge(this.a.frame, this.a.aim, run.spec);
    this.out = !!run.def.engineOut; this.failed = false; this.t = 0; this.stage = ''; this.offT = 0;
  }
  start() {
    const { run, a } = this;
    run.M.phase = 'running'; run.M.progress.total = 3;
    run.field?.setLanding(a.guides, a.touch, a.frame);
    run.target(a.touch.x, a.touch.y, a.touch.z, a.airport.name);
    this._stage('approche', this.out ? 'Tout va bien… profitez de la vue' : 'Alignez-vous sur la piste et suivez les cadres', 0);
  }
  _stage(id, text, done) { if (this.stage === id) return; this.stage = id; this.run.M.progress.done = done; this.run.objective(text); }
  step(h, s) {
    const { run, a, judge } = this, M = run.M;
    this.t += h; M.time = this.t;
    if (this.out && this.t > FAILURE) {
      run.ctx.controls.engineOn = false; run.ctx.controls.afterburner = false;
      if (!this.failed) { this.failed = true; run.toast('Panne moteur !', 'warn', 3); this._stage('panne', `Planez vers ${a.airport.name} : ${Math.round(run.spec.bestGlideSpeed * 3.6)} km/h`, 0); }
    }
    judge.step(h, s);
    toRunway(a.frame, s.position.x, s.position.z, rel);
    if (!judge.touched && !s.onGround) {
      if (this.stage === 'roulage') this._stage('remise', 'Remise de gaz : refaites une approche', 0);
      const d = Math.hypot(s.position.x - a.touch.x, s.position.z - a.touch.z);
      if (d < 900 && s.agl < 150) this._stage('finale', s.gear < 0.9 ? 'Sortez le train !' : 'Coupez les gaz, arrondissez au ras de la piste', 1);
    } else if (judge.touched) {
      if (!judge.onRunway && !run.over) { run.fail('Posé en dehors de la piste'); return; }
      this._stage('roulage', 'Freinez jusqu’à l’arrêt en restant dans l’axe', 2);
      if (Math.abs(rel.cross) > a.frame.width / 2 + 12 || rel.along > a.frame.length + 25) { run.fail('Sortie de piste'); return; }
    }
    if (judge.stopped) { M.progress.done = 3; run.complete(judge.score(s.damaged), [...judge.details(), ...(s.damaged ? [{ label: 'Avion endommagé', value: '−150' }] : [])]); return; }
    // immobilisé ailleurs que sur la piste
    this.offT = s.onGround && !judge.touched && Math.hypot(s.velocity.x, s.velocity.z) < 1.5 ? this.offT + h : 0;
    if (this.offT > 2) run.fail('Posé en dehors de la piste');
    else if (this.t > 600) run.fail('Temps écoulé');
    else if (Math.hypot(rel.along, rel.cross) > 26000) run.fail(`Trop loin du terrain (${km(Math.hypot(rel.along, rel.cross))})`);
  }
  touchdown(e, s) { this.judge.touchdown(e, s); if (this.judge.touched && this.judge.onRunway) this.run.M.score = this.judge.score(s.damaged); }
}
