/** Positions du soleil et de la lune : latitude 45,5° N, milieu d'été, heure légale française. */
const LAT = 45.5 * Math.PI / 180, SOLAR_NOON = 13.5;
const SUN_DECL = 19.5 * Math.PI / 180, MOON_DECL = 6 * Math.PI / 180, MOON_LAG = 172 * Math.PI / 180;

function toDir(H, decl, out) {
  const sl = Math.sin(LAT), cl = Math.cos(LAT), sd = Math.sin(decl), cd = Math.cos(decl), ch = Math.cos(H);
  // repère local : x est, y haut, z sud
  out.x = -cd * Math.sin(H);
  out.y = sl * sd + cl * cd * ch;
  out.z = -(cl * sd - sl * cd * ch);
  return out;
}
export const hourAngle = (time) => (time - SOLAR_NOON) * Math.PI / 12;
export const sunDirection = (time, out) => toDir(hourAngle(time), SUN_DECL, out);
export const moonDirection = (time, out) => toDir(hourAngle(time) + MOON_LAG, MOON_DECL, out);
