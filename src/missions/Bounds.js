/**
 * Limites de la région : au-delà, il n'y a plus ni piste ni village. On prévient aussitôt, le HUD garde un bandeau
 * (ctx.outside), et un avion parti beaucoup trop loin est ramené au bord, tourné vers le centre.
 */
import { bearing, toMagnetic } from '../ui/nav.js';

const FAR = 15000, PERIOD = 0.25;

export class Bounds {
  constructor(ctx) { this.ctx = ctx; this.reset(); }
  reset() { this.wait = 0; this.ctx.outside = false; }
  /** Distance hors de la carte (m), négative à l'intérieur. */
  static beyond(world, p) { return Math.max(Math.abs(p.x), Math.abs(p.z)) - world.size / 2; }

  update(dt, run) {
    if ((this.wait -= dt) > 0) return;
    this.wait = PERIOD;
    const { ctx } = this, a = ctx.aircraft, s = a?.state;
    if (!s || s.crashed) return;
    const p = s.position, d = Bounds.beyond(ctx.world, p), was = ctx.outside;
    ctx.outside = d > (was ? -200 : 0);
    if (ctx.outside && !was) ctx.bus.emit('toast', { text: `Tu quittes la région : demi-tour, cap ${String(Math.round(toMagnetic(bearing(-p.x, -p.z))) % 360).padStart(3, '0')}`, kind: 'warn', duration: 5 });
    if (d < FAR) return;
    if (run?.def) { run.fail('Tu as quitté la région'); return; }
    this._bringBack(a, p);
  }

  _bringBack(a, p) {
    const { ctx } = this, w = ctx.world, k = (w.size / 2 - 1500) / Math.max(Math.abs(p.x), Math.abs(p.z)), x = p.x * k, z = p.z * k;
    let top = w.heightAt(x, z);
    for (let i = 1; i <= 16; i++) top = Math.max(top, w.heightAt(x * (1 - i * 0.012), z * (1 - i * 0.012)));
    ctx.game?.start({ ...ctx.game.lastStart, aircraftId: a.id, missionId: null, time: ctx.env.timeOfDay, weather: ctx.env.weatherId, start: { type: 'air', x, z, y: Math.max(top + 500, Math.min(p.y, top + 2500)), heading: bearing(-x, -z), throttle: 0.7 } });
    ctx.bus.emit('toast', { text: 'Te revoilà au bord de la région', kind: 'info', duration: 3 });
  }
}
