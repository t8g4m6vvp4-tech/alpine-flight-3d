const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Moteur à pistons + hélice : théorie du disque (Froude) à puissance donnée. */
export class PropEngine {
  constructor(spec) {
    this.e = spec.engine; this.y = spec.propeller.y; this.z = spec.propeller.z;
    this.r = spec.propeller.diameter / 2; this.area = Math.PI * this.r * this.r;
    this.vRef = spec.maxLevelSpeed;
    this.reset(0, true);
  }
  reset(throttle, on) {
    this.throttle = on ? throttle : 0; this.level = on ? 1 : 0; this.vi = on ? 5 : 0; this.afterburner = 0;
    this.rpm = on ? 0.3 + 0.6 * throttle : 0; this.thrust = 0; this.slip = 0; this.torque = 0; this.omega = 0;
  }
  step(h, cmd, on, burner, v, rho, sigma, mach, health) {
    const e = this.e, V = v > 0 ? v : 0;
    this.throttle += clamp((on ? cmd : 0) - this.throttle, -h / e.spool, h / e.spool);
    this.level += clamp((on ? 1 : 0) - this.level, -h / 0.8, h / 1.2);
    // régime : pas variable (régulé) ou calage fixe (dépend de la vitesse)
    const vr = V / this.vRef, thr = this.throttle;
    const running = e.constantSpeed ? 0.3 + 0.7 * smooth(0, 0.55, thr) + 0.05 * vr * thr
      : 0.27 + 0.6 * Math.sqrt(thr) + 0.14 * vr * (0.4 + thr);
    const windmill = V > 18 ? Math.min(0.55, 0.42 * vr) : 0;
    const target = Math.max(running * this.level, windmill);
    this.rpm += (target - this.rpm) * Math.min(1, h * (target > this.rpm ? 3.2 : 2.2));
    const alt = clamp(1.132 * sigma - 0.132, 0, 1.05);
    const power = e.power * alt * this.level * health * (e.idle + (1 - e.idle) * thr);
    const eta = e.staticEfficiency + (e.efficiency - e.staticEfficiency) * smooth(0, 55, V);
    const k = 2 * rho * this.area, pe = power * eta;
    let vi = this.vi > 0.2 ? this.vi : 0.2;
    for (let i = 0; i < 2; i++) {
      const s = V + vi, f = k * vi * s * s - pe, d = k * (s * s + 2 * vi * s);
      vi -= f / (d + 1e-6);
      if (vi < 0.01) vi = 0.01;
    }
    this.vi = vi;
    const drag = 0.5 * rho * V * V * this.area * e.discDrag * (1 - thr * this.level) * (1.25 - 0.4 * this.level);
    this.thrust = k * vi * (V + vi) - drag;
    this.slip = 2 * vi * 0.9;
    this.omega = this.rpm * e.rpmMax * 0.10472;
    this.torque = power / Math.max(this.omega, 60);
  }
}

/** Réacteurs : inertie de turbine, postcombustion progressive, poussée selon mach et altitude. */
export class JetEngine {
  constructor(spec) { this.e = spec.engine; this.y = 0; this.z = 6; this.r = 0; this.slip = 0; this.torque = 0; this.omega = 0; this.reset(0, true); }
  reset(throttle, on) {
    this.throttle = on ? throttle : 0; this.level = on ? 1 : 0; this.afterburner = 0; this.thrust = 0;
    this.rpm = on ? 0.35 + 0.65 * throttle : 0;
  }
  step(h, cmd, on, burner, v, rho, sigma, mach, health) {
    const e = this.e;
    this.level += clamp((on ? 1 : 0) - this.level, -h / 2.5, h / 3.5);
    const n = this.throttle, up = e.spoolUp * (0.3 + 0.7 * n);
    this.throttle = n + clamp((on ? cmd : 0) - n, -e.spoolDown * h, up * h);
    const want = burner && on && cmd > 0.9 && this.throttle > 0.92 ? 1 : 0;
    this.afterburner += clamp(want - this.afterburner, -h / 0.35, h / 0.9);
    this.rpm += (Math.max(this.level * (0.35 + 0.65 * this.throttle + 0.03 * this.afterburner), Math.min(0.25, mach * 0.3)) - this.rpm) * Math.min(1, h * 4);
    const m = Math.min(mach, 2.2), lapse = Math.pow(sigma, 0.72);
    const dry = e.dryThrust * Math.pow(sigma, 0.82) * (1 - 0.18 * m + 0.2 * m * m) * (m > 1.4 ? 1 - (m - 1.4) * 0.5 : 1);
    const wet = e.abThrust * lapse * (1 + 0.06 * m + 0.26 * m * m) * (m > 1.5 ? Math.max(0.3, 1 - (m - 1.5) * 0.95) : 1);
    const t = e.idle + (1 - e.idle) * this.throttle;
    const base = dry * t;
    this.thrust = (base + (wet - base) * this.afterburner) * this.level * health;
  }
}
export const createEngine = (spec) => (spec.engine.type === 'jet' ? new JetEngine(spec) : new PropEngine(spec));
