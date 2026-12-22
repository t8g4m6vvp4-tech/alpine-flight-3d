/** Petites fonctions géométriques communes aux missions. Aucune dépendance au rendu. */
export const DEG = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Écart angulaire ramené dans [-180, 180[. */
export const wrapDeg = (d) => { d = (d + 180) % 360; return (d < 0 ? d + 360 : d) - 180; };
export const headingOf = (dx, dz) => (Math.atan2(dx, -dz) / DEG + 360) % 360;

/** Altitude de la surface (sol ou eau). */
export function surfaceY(world, x, z) { const h = world.heightAt(x, z), w = world.waterHeightAt(x, z); return w > h ? w : h; }

/** Repère d'une piste : seuil, axe unitaire (sx, sz), pente et longueur dans le sens choisi. */
export function runwayFrame(rw, reverse = false) {
  const heading = (rw.heading + (reverse ? 180 : 0)) % 360, sx = Math.sin(heading * DEG), sz = -Math.cos(heading * DEG);
  const slope = (rw.slope || 0) * (reverse ? -1 : 1), half = rw.length / 2;
  return { heading, sx, sz, slope, length: rw.length, width: rw.width, surface: rw.surface, x: rw.x - sx * half, y: rw.y - slope * half, z: rw.z - sz * half };
}
/** Position exprimée dans le repère de piste : along depuis le seuil, cross positif à droite. */
export function toRunway(f, x, z, out) {
  const dx = x - f.x, dz = z - f.z;
  out.along = dx * f.sx + dz * f.sz; out.cross = -dx * f.sz + dz * f.sx;
  return out;
}
/** Point du monde depuis le repère de piste ; y = altitude de la piste prolongée. */
export function fromRunway(f, along, cross = 0) {
  return { x: f.x + f.sx * along - f.sz * cross, y: f.y + f.slope * clamp(along, 0, f.length), z: f.z + f.sz * along + f.sx * cross };
}
export function findRunway(meta, airportId) {
  const a = meta.airports.find((p) => p.id === airportId);
  if (!a) throw new Error(`Aérodrome inconnu : ${airportId}`);
  return { airport: a, runway: a.runways[0] };
}
