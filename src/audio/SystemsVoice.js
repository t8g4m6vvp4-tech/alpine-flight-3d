import { Loop, Param, gainNode, clamp, sat } from './graph.js';

const HARD = { asphalt: 1, gravel: 0.6, rock: 0.7 };

/** Roulement, pneus, vérins, moteurs électriques, démarreur : tout ce qui vient de la cellule. */
export class SystemsVoice {
  constructor(ac, bank, dest, shots) {
    this.shots = shots;
    this.level = gainNode(ac, dest, 0); this.levelP = new Param(ac, this.level.gain, 0);
    const L = (n) => new Loop(ac, bank.get(n), this.level);
    this.hard = L('rollHard'); this.soft = L('rollSoft'); this.squeal = L('squeal');
    this.hyd = L('hydraulic'); this.flap = L('flapMotor'); this.starter = L('starter');
    this.reset(null);
  }
  reset(s) {
    this.gear = s ? s.gear : 1; this.flaps = s ? s.flaps : 0; this.brake = s ? s.airbrake : 0;
    this.gearHold = this.flapHold = this.brakeHold = 0; this.surface = 'asphalt'; this.surfT = 0;
    this.lit = s ? s.engineOn && !s.crashed : false;
  }
  update(dt, f, s, profile, world) {
    // --- roulement ---
    let contact = 0, skid = 0;
    if (s.onGround && !s.crashed) {
      const w = s.wheels;
      if (w.length) for (let i = 0; i < w.length; i++) { if (w[i].contact) { contact += 1 / w.length; if (w[i].skid > skid) skid = w[i].skid; } } else contact = 1;
      if ((this.surfT -= dt) <= 0) { this.surfT = 0.15; this.surface = world?.surfaceAt?.(s.position.x, s.position.z) || 'grass'; }
    }
    const v = f.speed, h = HARD[this.surface] || 0, roll = contact * Math.pow(sat(v / 45), 0.75) * (v > 0.4 ? 1 : 0), d = f.doppler;
    this.hard.set(roll * h * 0.75, clamp((0.45 + v / 60) * d, 0.4, 1.8), 0.05);
    this.soft.set(roll * (1 - h * 0.85) * 1.15, clamp((0.4 + v / 38) * d, 0.35, 1.7), 0.05);
    this.squeal.set(h * sat((skid - 0.12) * 1.4) * sat(v / 9) * 0.5, clamp((0.82 + 0.25 * skid) * d, 0.5, 1.7), 0.03);

    // --- organes mobiles : le mouvement réel pilote le son ---
    const moving = (now, old) => Math.abs(now - old) > 0.0004;
    const gearWas = this.gearHold > 0;
    if (moving(s.gear, this.gear)) this.gearHold = 0.07; else this.gearHold -= dt;
    if (gearWas && this.gearHold <= 0 && (s.gear > 0.98 || s.gear < 0.02)) this.shots.play('clunk', f.cockpit ? 0.75 : 0.45 * f.gain, s.gear > 0.5 ? 1 : 0.86);
    if (moving(s.flaps, this.flaps)) this.flapHold = 0.1; else this.flapHold -= dt;
    if (moving(s.airbrake, this.brake)) this.brakeHold = 0.1; else this.brakeHold -= dt;
    this.gear = s.gear; this.flaps = s.flaps; this.brake = s.airbrake;
    const jet = profile.kind === 'jet', in_ = f.cockpit ? 1 : 0.55;
    const g = this.gearHold > 0 ? 0.3 : 0, b = this.brakeHold > 0 ? 0.16 : 0, fl = this.flapHold > 0 && !jet ? 0.2 : 0;
    this.hyd.set(Math.max(g, b) * in_, (g ? 0.92 + 0.12 * s.gear : 1.22) * d, 0.04);
    this.flap.set(fl * in_, d, 0.035);

    // --- démarrage et arrêt moteur ---
    const on = s.engineOn && !s.crashed;
    if (f.lit && !this.lit) {
      this.shots.play(jet ? 'abLight' : 'cough', (jet ? 0.3 : 0.7) * (f.cockpit ? 1 : f.gain), jet ? 0.8 : profile.cyl === 6 ? 0.88 : 1.05);
    }
    this.lit = f.lit;
    this.starter.set(on && !f.lit && !jet ? 0.32 * in_ : 0, (0.9 + s.rpm) * d, 0.05);
    this.levelP.set(f.cockpit ? 1 : Math.min(1, f.gain * 1.1), f.cut ? 0.008 : 0.05);
  }
  mute(tau = 0.05) { this.levelP.set(0, tau); }
}
