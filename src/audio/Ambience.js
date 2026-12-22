import { Loop, Param, filterNode, clamp, sat, smooth } from './graph.js';

/** Vent de montagne, oiseaux, pluie, torrents et cascades autour de la CAMÉRA. */
export class Ambience {
  constructor(ac, bank, dest, shots) {
    this.shots = shots;
    this.bp = filterNode(ac, dest, 'bandpass', 420, 1.6); this.bpP = new Param(ac, this.bp.frequency, 420, 0.02, 100);
    this.wet = filterNode(ac, dest, 'lowpass', 9000, 0.5); this.wetP = new Param(ac, this.wet.frequency, 9000, 0.02, 100);
    this.wLp = filterNode(ac, dest, 'lowpass', 2000, 0.5); this.wLpP = new Param(ac, this.wLp.frequency, 2000, 0.02, 100);
    this.air = new Loop(ac, bank.get('pink'), this.bp); this.rain = new Loop(ac, bank.get('rain'), this.wet);
    this.canopy = new Loop(ac, bank.get('canopy'), dest); this.water = new Loop(ac, bank.get('water'), this.wLp);
    this.phase = 0; this.bird = 4; this.scan = 0; this.near = 1e9; this.best = 1e9; this.falls = false; this.bestFalls = false; this.agl = 1e4; this.aglT = 0;
  }
  /** Recherche du cours d'eau le plus proche, étalée : un élément par appel. */
  _scanWater(meta, p) {
    const R = meta?.rivers?.length || 0, W = meta?.waterfalls?.length || 0;
    if (!(R + W)) return;
    if (this.scan >= R + W) { this.near = this.best; this.falls = this.bestFalls; this.best = 1e9; this.scan = 0; }
    const i = this.scan++;
    if (i < W) {
      const w = meta.waterfalls[i], dy = clamp(p.y, w.bottom, w.top) - p.y, d = Math.max(0, Math.hypot(w.x - p.x, w.z - p.z, dy) - 10) * 0.35;   // porte 3× plus loin
      if (d < this.best) { this.best = d; this.bestFalls = true; }
    } else {
      const pts = meta.rivers[i - W].points;
      for (let k = 0; k < pts.length; k++) { const q = pts[k], d = Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z); if (d < this.best) { this.best = d; this.bestFalls = false; } }
    }
  }
  update(dt, f, env, cam, world) {
    this.phase += dt;
    if ((this.aglT -= dt) <= 0) { this.aglT = 0.25; this.agl = cam.y - world.heightAt(cam.x, cam.z); }
    this._scanWater(world.meta, cam);
    const t = this.phase, wind = env.wind ? Math.hypot(env.wind.x, env.wind.z) : 2, in_ = f.cockpit ? 0.18 : 1;
    // vent sur le relief : hauteur et force errantes
    const w = 0.5 + 0.3 * Math.sin(t * 0.23) + 0.2 * Math.sin(t * 0.61 + 1.3), calm = 1 - 0.75 * sat(f.speed / 60) * (f.attached ? 1 : 0);
    this.air.set((0.07 + 0.045 * Math.min(wind, 14)) * (0.45 + w) * in_ * calm, 0.93, 0.25);
    this.bpP.set(260 + 420 * w + 14 * wind, 0.3);
    // pluie : seulement sous les nuages
    const under = 1 - smooth(env.cloudBase ?? 3000, Math.max(env.cloudTop ?? 4000, (env.cloudBase ?? 3000) + 200), cam.y), rain = (env.rain || 0) * under;
    this.rain.set(rain * (f.cockpit ? 0.1 : 0.36), 1, 0.2); this.wetP.set(f.cockpit ? 1500 : 9000, 0.05);
    this.canopy.set(f.cockpit ? rain * (0.22 + 0.28 * sat(f.speed / 90)) : 0, 0.92 + 0.35 * sat(f.speed / 120), 0.12);
    // eau vive
    const g = this.near < 900 ? Math.pow(28 / Math.max(28, this.near), 1.1) * smooth(900, 500, this.near) : 0;
    this.water.set(g * 0.45 * in_, this.falls ? 0.78 : 1.08, 0.3); this.wLpP.set(clamp(9000 * 60 / Math.max(60, this.near), 350, 9000) * (f.cockpit ? 0.4 : 1), 0.2);
    // oiseaux : de jour, par beau temps, près du sol, moteur discret
    if ((this.bird -= dt) <= 0) {
      this.bird = 2.5 + Math.random() * 7;
      if (this.agl < 90 && !f.cockpit && (env.night || 0) < 0.4 && rain < 0.1 && cam.y < (world.meta?.treeLine ?? 2100) + 150 && f.loud < 0.5) {
        this.shots.play(Math.random() < 0.6 ? 'bird0' : 'bird1', 0.05 + Math.random() * 0.07, 0.85 + Math.random() * 0.35, { pan: Math.random() * 1.6 - 0.8, lp: 7000 });
      }
    }
  }
}
