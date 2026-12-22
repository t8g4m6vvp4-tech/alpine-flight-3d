/** Navigation : fonctions pures (testées sous node), sans rendu ni DOM. Caps en degrés, distances en mètres. */
import { sunDirection } from '../render/astro.js';

const D = Math.PI / 180;
/** Déclinaison magnétique fixe de la carte : 3° Est. Cap magnétique = cap vrai − 3°. */
export const DECLINATION = 3;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap360 = (a) => ((a % 360) + 360) % 360;
export const wrap180 = (a) => wrap360(a + 180) - 180;
export const toMagnetic = (h) => wrap360(h - DECLINATION);
/** Cap vrai pour aller d'un point vers un écart (dx est, dz sud). */
export const bearing = (dx, dz) => wrap360(Math.atan2(dx, -dz) / D);

/** Assiette, inclinaison (positive à droite) et cap vrai, en degrés, depuis un quaternion avion. */
export function attitude(q, out) {
  const { x, y, z, w } = q;
  const fx = -2 * (x * z + w * y), fy = -2 * (y * z - w * x), fz = -(1 - 2 * (x * x + y * y));   // avant = -Z
  const ry = 2 * (x * y + w * z), uy = 1 - 2 * (x * x + z * z);                                  // hauteur des axes droite et haut
  out.pitch = Math.asin(clamp(fy, -1, 1)) / D;
  out.roll = Math.atan2(-ry, uy) / D;
  if (fx * fx + fz * fz > 1e-6) out.heading = bearing(fx, fz);
  return out;
}

/** Une extrémité de piste vue du pilote qui s'y pose. `reverse` : sens opposé au cap publié. */
export function runwayEnd(rw, reverse, out = {}) {
  const heading = wrap360(rw.heading + (reverse ? 180 : 0)), s = Math.sin(heading * D), c = -Math.cos(heading * D);
  const slope = (rw.slope || 0) * (reverse ? -1 : 1), half = rw.length / 2, inset = Math.min(250, rw.length * 0.16);
  const ids = String(rw.id).split('/');
  out.name = ids[reverse ? 1 : 0] || ids[0];
  out.heading = heading; out.dx = s; out.dz = c; out.reverse = !!reverse;
  out.x = rw.x - s * half; out.z = rw.z - c * half; out.y = rw.y - slope * half;     // seuil
  out.aim = inset; out.aimY = out.y + slope * inset;                                  // point d'impact visé
  return out;
}

/**
 * Terrain de montagne à sens unique : une extrémité bute sur le relief (10 à 25° de pente dans l'axe). On se pose vers
 * la montagne dans le sens préférentiel, on décolle vers la vallée.
 */
export const oneWay = (airport) => airport.type !== 'airport';

/** Sens d'atterrissage : en montée sur une piste très pentue, préférentiel si `single`, sinon le plus proche de l'avion. */
export function landingReverse(rw, x, z, previous = null, single = false) {
  if (Math.abs(rw.slope || 0) > 0.05) return rw.slope < 0;
  if (single) return false;
  const along = (x - rw.x) * Math.sin(rw.heading * D) - (z - rw.z) * Math.cos(rw.heading * D);
  if (previous !== null && Math.abs(along) < rw.length / 2 + 400) return previous;   // pas de bascule en passant la piste
  return along > 0;
}

/** Pente d'approche conseillée (degrés). */
export const glideAngle = (airport) => (airport.type === 'airport' ? 3 : airport.type === 'altiport' ? 5 : 4);

/**
 * Position par rapport à l'approche.
 * along : distance restante au seuil ; lateral : + = à droite de l'axe ; vertical : + = au-dessus du plan ;
 * loc / glide : écarts angulaires (degrés) ; dist : distance horizontale au seuil ; active : guidage exploitable.
 */
export function approach(end, slopeDeg, x, y, z, heading, out) {
  const dx = end.x - x, dz = end.z - z;
  const along = dx * end.dx + dz * end.dz, lateral = dx * end.dz - dz * end.dx, toAim = along + end.aim;
  out.along = along; out.lateral = lateral; out.dist = Math.hypot(dx, dz);
  out.bearing = bearing(dx, dz);
  out.vertical = y - (end.aimY + Math.max(0, toAim) * Math.tan(slopeDeg * D));
  const far = Math.max(150, toAim);
  out.loc = Math.atan2(lateral, far + 300) / D;
  out.glide = Math.atan2(y - end.aimY, far) / D - slopeDeg;
  out.active = toAim > 60 && along < 15000 && Math.abs(out.loc) < 35 && Math.abs(wrap180(heading - end.heading)) < 75;
  return out;
}

export function nearestAirport(airports, x, z, current = null) {
  let best = null, bd = Infinity;
  for (const a of airports) {
    const d = Math.hypot(a.x - x, a.z - z) - (a === current ? 600 : 0);              // hystérésis
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

/** Lever et coucher du soleil (heures décimales) déduits du modèle solaire du jeu. */
export function sunTimes() {
  const v = { x: 0, y: 0, z: 0 }, y = (t) => sunDirection(t, v).y;
  const find = (a, b) => { const up = y(b) > 0; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if ((y(m) > 0) === up) b = m; else a = m; } return (a + b) / 2; };
  let rise = 6, set = 21;
  for (let t = 0; t < 24; t += 0.25) {
    if (y(t) <= 0 && y(t + 0.25) > 0) rise = find(t, t + 0.25);
    if (y(t) > 0 && y(t + 0.25) <= 0) set = find(t, t + 0.25);
  }
  return { rise, set };
}

/** Départs en vol : lieux choisis du monde. Renvoie [{ id, name, detail, x, z, heading, floor }]. */
export function airPlaces(meta) {
  const out = [];
  const add = (id, name, detail, x, z, tx, tz, y = 0) => out.push({ id, name, detail, x, z, heading: bearing(tx - x, tz - z), floor: y });
  const peak = meta.peaks[0];
  if (peak) add('sommet', peak.name, `Face au point culminant, ${Math.round(peak.y)} m`, peak.x - 3600, peak.z + 4200, peak.x, peak.z, peak.y - 900);
  const lake = [...meta.lakes].sort((a, b) => b.radius - a.radius)[0];
  if (lake) add('lac', lake.name, 'Au-dessus de l’eau, entre les montagnes', lake.x - 3000, lake.z - 2900, lake.x + 3000, lake.z + 2900);
  for (const c of meta.canyons) {
    const a = c.points[0], b = c.points[Math.min(c.points.length - 1, 12)];
    const h = bearing(b[0] - a[0], b[2] - a[2]) * D;
    add(`canyon-${c.id}`, c.name, 'Entrée amont, dans l’axe', a[0] - Math.sin(h) * 1200, a[2] + Math.cos(h) * 1200, a[0], a[2]);
  }
  const city = meta.towns.find((t) => t.type === 'city');
  if (city) add('ville', city.name, 'Au-dessus de la grande vallée', city.x - 4200, city.z + 700, city.x, city.z);
  return out;
}

/** Point de départ en vol : assez haut pour franchir le relief devant et autour. */
export function airStart(world, place) {
  const s = Math.sin(place.heading * D), c = -Math.cos(place.heading * D);
  let top = -Infinity;
  for (let d = -300; d <= 2400; d += 150) for (let l = -300; l <= 300; l += 150) {
    top = Math.max(top, world.heightAt(place.x + s * d - c * l, place.z + c * d + s * l));
  }
  return { type: 'air', x: place.x, z: place.z, y: Math.round(Math.max(top + 280, place.floor || 0)), heading: Math.round(place.heading) };
}

/** Longueur de piste confortable au décollage et à l'atterrissage (m). */
export const RUNWAY_NEED = { trainer: 450, aero: 400, fighter: 1150 };

/** Départ sur piste : vers la vallée sur les terrains à sens unique. */
export const runwayStart = (airport, index = 0) => ({
  type: 'runway', airportId: airport.id, runwayIndex: index, reverse: Math.abs(airport.runways[index].slope || 0) > 0.05 ? airport.runways[index].slope > 0 : oneWay(airport),
});
