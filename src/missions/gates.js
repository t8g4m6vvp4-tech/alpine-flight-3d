/**
 * Franchissement d'une porte par le segment parcouru entre deux positions physiques : aucun « tunnel » même à 600 m/s,
 * résultat indépendant du nombre d'images par seconde.
 */
import { clamp } from './geo.js';

export const HIT = 1, MISS = -1, NONE = 0;
const hit = { t: 0, off: 0 };

/** out.t : fraction du segment, out.off : distance au centre rapportée au rayon (forme comprise). */
export function crossGate(g, a, b, out = hit) {
  const da = (a.x - g.x) * g.nx + (a.y - g.y) * g.ny + (a.z - g.z) * g.nz;
  const db = (b.x - g.x) * g.nx + (b.y - g.y) * g.ny + (b.z - g.z) * g.nz;
  if (!(da < 0 && db >= 0)) return NONE;
  const t = da / (da - db), x = a.x + (b.x - a.x) * t - g.x, y = a.y + (b.y - a.y) * t - g.y, z = a.z + (b.z - a.z) * t - g.z;
  out.t = t;
  // axes du cadre : droite horizontale, haut dans le plan de la porte (mêmes axes que le rendu)
  const l = Math.hypot(g.nx, g.nz) || 1, rx = -g.nz / l, rz = g.nx / l;
  const u = Math.abs(x * rx + z * rz) / g.radius, v = Math.abs(x * -g.ny * rz + y * (g.nx * rz - g.nz * rx) + z * g.ny * rx) / g.radius;
  out.off = g.shape ? Math.pow(u ** 5 + v ** 5, 0.2) : Math.hypot(u, v);
  return out.off <= 1 ? HIT : MISS;
}

/**
 * Écarte latéralement les portes placées sous un pont si une pile occupe le centre (les piles ne sont connues qu'une
 * fois les ouvrages construits). Sans obstacle, rien ne bouge.
 */
export function clearBridgeGates(gates, colliders) {
  if (!colliders?.sweep) return;
  const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
  for (const g of gates) {
    if (!g.bridge) continue;
    const l = Math.hypot(g.nx, g.nz) || 1, rx = -g.nz / l, rz = g.nx / l, d = 40, r = clamp(g.radius * 0.6, 8, 16);
    for (const o of [0, 14, -14, 26, -26, 38, -38]) {
      const x = g.x + rx * o, z = g.z + rz * o;
      a.x = x - g.nx * d; a.y = g.y - g.ny * d; a.z = z - g.nz * d; b.x = x + g.nx * d; b.y = g.y + g.ny * d; b.z = z + g.nz * d;
      if (colliders.sweep(a, b, r)) continue;
      g.x = x; g.z = z;
      break;
    }
  }
}
