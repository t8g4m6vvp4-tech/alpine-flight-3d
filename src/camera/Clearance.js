import { Vector3 } from 'three';
import { Spring, clamp, ease } from './math.js';

const _a = new Vector3(), _b = new Vector3(), _d = new Vector3();

/** Altitude de la surface visible la plus haute (sol, lac, rivière). */
export function surfaceY(world, x, z) { return Math.max(world.heightAt(x, z), world.waterHeightAt(x, z)); }

/** La vue de `from` vers `to` est-elle libre de relief ? */
export function canSee(world, from, to, margin = 1.5, steps = 16) {
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (from.y + (to.y - from.y) * t < world.heightAt(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t) + margin * (1 - t)) return false;
  }
  return true;
}

/**
 * Garde la caméra au-dessus du relief et de l'eau, et hors des obstacles bâtis, sans à-coup :
 *  - sol : élévation anticipée (position prévue une demi-seconde plus tard), avec plancher absolu continu ;
 *  - obstacles : si la caméra va traverser un tablier ou un mur, elle se replie d'avance dans le sillage de
 *    l'avion, qui, lui, vient de passer sans toucher.
 */
export class Clearance {
  constructor(ctx, { soft = 3, hard = 1.4 } = {}) { this.ctx = ctx; this.soft = soft; this.hard = hard; this.lift = new Spring(0, 7); this.reset(); }
  reset() { this.lift.set(0); this.tuck = 0; this.fresh = true; }

  /** Hausse nécessaire en `p` pour voir `target` avec la garde demandée. */
  _need(p, target, clr) {
    const w = this.ctx.world; let need = -1e9;
    for (let i = 0; i < 3; i++) {
      const t = i === 0 ? 1 : i === 1 ? 0.72 : 0.45;
      const y = target.y + (p.y - target.y) * t, g = surfaceY(w, target.x + (p.x - target.x) * t, target.z + (p.z - target.z) * t);
      // au plus près de l'avion, la ligne de visée peut raser le sol (roulage)
      need = Math.max(need, (g + clr * (i ? 0.15 : 1) - y) / t);
    }
    return need;
  }

  /** Corrige `p` sur place. target : point visé (avion), vel : vitesse de la caméra. */
  ground(p, target, vel, dt) {
    const need = this._need(p, target, this.soft);
    _a.copy(p).addScaledVector(vel, 0.5); _b.copy(target).addScaledVector(vel, 0.5);
    const goal = Math.max(0, need, Math.min(this._need(_a, _b, this.soft), need + 25));
    if (this.fresh) { this.lift.set(goal); this.fresh = false; } else if (dt > 0) this.lift.to(goal, dt, goal > this.lift.x ? 7 : 1.8);
    const floor = need - (this.soft - this.hard);
    if (this.lift.x < floor) { this.lift.x = floor; if (this.lift.v < 0) this.lift.v = 0; }
    p.y += Math.max(0, this.lift.x);
  }

  /** Obstacles bâtis. radius : rayon libre voulu autour de la caméra. */
  obstacles(p, target, vel, dt, radius = 1.1) {
    const col = this.ctx.colliders;
    if (!col || !col.size) { this.tuck = 0; return; }
    const speed = vel.length();
    _d.subVectors(p, target);
    let danger = 0;
    _a.copy(p).addScaledVector(vel, 0.55);
    if (speed > 4 && col.near(p, speed * 0.55 + 4)) {
      _b.copy(p).addScaledVector(vel, -2 / speed);
      const h = col.sweep(_b, _a, radius); if (h) danger = 1;
    }
    this.tuck += (danger - this.tuck) * ease(dt, danger ? 0.13 : 0.5);
    if (this.tuck > 1e-3) {
      // composante transversale à la trajectoire fortement réduite, recul raccourci
      if (speed > 4) { _b.copy(vel).divideScalar(speed); const along = _d.dot(_b); _a.copy(_d).addScaledVector(_b, -along); _d.copy(_b).multiplyScalar(along * (1 - 0.3 * this.tuck)).addScaledVector(_a, 1 - 0.8 * this.tuck); }
      p.copy(target).add(_d);
    }
    // dernier recours : caméra dans un volume, ou mur entre elle et un avion lent
    if (!col.near(target, _d.length() + radius)) return;
    const hit = col.sweep(target, p, radius);
    if (!hit || hit.t < 0.02) return;
    const c = hit.collider, inside = p.x > c.minX - radius && p.x < c.maxX + radius && p.y > c.minY - radius && p.y < c.maxY + radius && p.z > c.minZ - radius && p.z < c.maxZ + radius;
    if (inside || speed < 12) p.copy(target).addScaledVector(_d, clamp(hit.t * 0.98, 0.18, 1));
  }
}
