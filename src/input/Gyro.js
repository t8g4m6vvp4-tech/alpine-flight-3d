/** Pilotage par inclinaison (deviceorientation). La partie géométrique est pure et testée sous node. */
import { OneEuro, clamp } from './curves.js';
const RAD = Math.PI / 180;

/**
 * Attitude de l'écran depuis beta/gamma (degrés) et l'angle d'orientation (0, 90, -90/270, 180).
 * roll > 0 : écran tourné en sens horaire. tilt : 0 = écran vertical, 90° = à plat face au ciel.
 */
export function screenAttitude(beta, gamma, angle, out) {
  const b = beta * RAD, g = gamma * RAD, a = angle * RAD;
  // Verticale du monde exprimée dans le repère de l'appareil, puis dans celui de l'écran.
  const dx = -Math.cos(b) * Math.sin(g), dy = Math.sin(b), dz = Math.cos(b) * Math.cos(g);
  const ux = Math.cos(a) * dx - Math.sin(a) * dy, uy = Math.sin(a) * dx + Math.cos(a) * dy;
  out.roll = Math.asin(clamp(-ux, -1, 1)) / RAD;
  out.tilt = Math.atan2(dz, uy) / RAD;
  return out;
}

const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Écart au neutre → axes −1..1. Relever le haut de l'écran (le ramener vers soi) = cabrer. */
export function tiltToAxes(att, neutral, sens, out) {
  out.roll = clamp((att.roll - neutral.roll) / (30 / sens), -1, 1);
  out.pitch = clamp(wrap(neutral.tilt - att.tilt) / (24 / sens), -1, 1);
  return out;
}

const screenAngle = () => (typeof window.orientation === 'number' ? window.orientation : screen.orientation?.angle ?? 0);

export class Gyro {
  constructor() {
    this.active = false;
    this.axes = { roll: 0, pitch: 0 };
    this._att = { roll: 0, tilt: 0 }; this._neutral = { roll: 0, tilt: 0 };
    this._fr = new OneEuro(); this._fp = new OneEuro();
    this._needNeutral = true; this._beta = null; this._gamma = null; this._waiters = [];
    this._on = (e) => {
      if (e.beta == null || e.gamma == null) return;
      this._beta = e.beta; this._gamma = e.gamma;
      if (this._waiters.length) { for (const f of this._waiters) f(true); this._waiters.length = 0; }
    };
  }
  get available() { return typeof DeviceOrientationEvent !== 'undefined'; }

  /** À appeler directement depuis un geste (exigence d'iOS). */
  async requestPermission() {
    if (!this.available) return 'unavailable';
    if (typeof DeviceOrientationEvent.requestPermission !== 'function') return 'granted';
    try { return await DeviceOrientationEvent.requestPermission(); } catch { return 'denied'; }
  }

  /** @returns {Promise<'granted'|'denied'|'unavailable'>} */
  async enable() {
    if (this.active) return 'granted';
    const r = await this.requestPermission();
    if (r !== 'granted') return r;
    this._beta = null;
    addEventListener('deviceorientation', this._on);
    // Un ordinateur accepte l'écoute mais n'envoie rien : attendre une vraie mesure.
    const ok = await new Promise((res) => { this._waiters.push(res); setTimeout(() => res(false), 1500); });
    this._waiters.length = 0;
    if (!ok) { removeEventListener('deviceorientation', this._on); return 'unavailable'; }
    this.active = true; this.recenter();
    return 'granted';
  }
  disable() {
    this.active = false; this.axes.roll = this.axes.pitch = 0;
    removeEventListener('deviceorientation', this._on);
  }
  /** La position actuelle devient le neutre à la prochaine mesure. */
  recenter() { this._needNeutral = true; }

  update(dt, sens) {
    if (!this.active || this._beta == null) return;
    const angle = screenAngle();
    if (angle !== this._angle) { this._angle = angle; this._needNeutral = true; }   // téléphone retourné
    screenAttitude(this._beta, this._gamma, angle, this._att);
    if (this._needNeutral) {
      this._neutral.roll = this._att.roll; this._neutral.tilt = this._att.tilt;
      this._fr.reset(); this._fp.reset(); this._needNeutral = false;
    }
    tiltToAxes(this._att, this._neutral, sens, this.axes);
    this.axes.roll = this._fr.filter(this.axes.roll, dt);
    this.axes.pitch = this._fp.filter(this.axes.pitch, dt);
  }
}
