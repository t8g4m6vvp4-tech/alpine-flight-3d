/**
 * Tracés : rééchantillonnage, lissage au rayon de virage de l'avion, profil d'altitude au-dessus du relief réel
 * et pose des portes. Tout est déterministe, calculé une fois puis gardé en mémoire (quelques millisecondes).
 */
import { clamp, surfaceY } from './geo.js';

/** Rééchantillonne une polyligne [{x,z}] à pas constant. */
export function resample(pts, ds) {
  const out = [{ x: pts[0].x, z: pts[0].z }];
  let left = ds;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1]; const b = pts[i];
    let l = Math.hypot(b.x - a.x, b.z - a.z);
    while (l >= left) {
      const t = left / l;
      a = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      out.push(a); l -= left; left = ds;
    }
    left -= l;
  }
  return out;
}

/** Rayon de courbure horizontal au point i, mesuré sur ±k points. */
export function radiusAt(p, i, k = 2) {
  const a = p[clamp(i - k, 0, p.length - 1)], b = p[i], c = p[clamp(i + k, 0, p.length - 1)];
  const ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z, lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
  if (lu < 1e-6 || lv < 1e-6) return Infinity;
  const ang = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
  return ang < 1e-6 ? Infinity : (lu + lv) / 2 / ang;
}

/**
 * Lissage élastique : on ne relâche que les virages plus serrés que `rMin`, le reste du tracé garde sa forme.
 * Les extrémités restent fixes.
 */
export function smoothToRadius(src, ds, rMin, maxIter = 900) {
  let p = resample(src, ds);
  for (let it = 0; it < maxIter; it++) {
    const n = p.length, w = new Float32Array(n);
    let tight = 0;
    for (let i = 1; i < n - 1; i++) {
      const r = radiusAt(p, i, 2);
      if (r < rMin) { tight++; for (let j = Math.max(1, i - 4); j <= Math.min(n - 2, i + 4); j++) w[j] = Math.max(w[j], 1 - Math.abs(j - i) / 6); }
    }
    if (!tight && it > 4) break;
    const q = p.map((v) => ({ x: v.x, z: v.z }));
    for (let i = 1; i < n - 1; i++) {
      const k = it < 4 ? 0.5 : 0.5 * w[i];
      q[i].x += ((p[i - 1].x + p[i + 1].x) / 2 - p[i].x) * k;
      q[i].z += ((p[i - 1].z + p[i + 1].z) / 2 - p[i].z) * k;
    }
    p = it % 12 === 11 ? resample(q, ds) : q;
  }
  return resample(p, ds);
}

/** Vecteurs tangents horizontaux et abscisse curviligne. */
function annotate(p, ds) {
  for (let i = 0; i < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p[i].tx = (b.x - a.x) / l; p[i].tz = (b.z - a.z) / l; p[i].s = i * ds;
  }
  return p;
}

/**
 * Profil d'altitude : le plus bas possible en gardant un disque de rayon `radius` à `margin` m du sol sur toute sa
 * largeur (relief réel, eau comprise), crêtes arrondies au rayon `vRadius`, pentes bornées, puis creux adoucis sans
 * jamais descendre sous ce plancher. `caps` : plafonds locaux { s, y } (tabliers de pont).
 */
export function altitudeProfile(world, p, ds, { radius, margin, maxSlope, minAgl = 0, target = null, relax = 160, vRadius = 700 }) {
  annotate(p, ds);
  const n = p.length, f = new Float64Array(n), side = radius + 12;
  for (let i = 0; i < n; i++) {
    let m = -Infinity;
    for (let o = -side; o <= side; o += side / 5) {
      const h = surfaceY(world, p[i].x - p[i].tz * o, p[i].z + p[i].tx * o);
      m = Math.max(m, h + margin + Math.sqrt(Math.max(0, radius * radius - o * o)));
    }
    f[i] = Math.max(m, surfaceY(world, p[i].x, p[i].z) + minAgl, target ? target(i * ds, p[i]) : -Infinity);
    p[i].floor = m;
  }
  // crêtes arrondies au rayon vertical de l'avion (dilatation par une parabole), puis pentes bornées dans les deux sens
  const y = new Float64Array(n), reach = Math.max(1, Math.ceil((maxSlope * vRadius) / ds));
  for (let i = 0; i < n; i++) {
    let m = f[i];
    for (let k = Math.max(0, i - reach); k <= Math.min(n - 1, i + reach); k++) { const d = Math.max(0, Math.abs(k - i) - 1) * ds; m = Math.max(m, f[k] - (d * d) / (2 * vRadius)); }
    y[i] = m;
  }
  const low = Float64Array.from(y), step = maxSlope * ds;
  for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - step);
  for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - step);
  for (let it = 0; it < relax; it++) for (let i = 1; i < n - 1; i++) y[i] = Math.max(low[i], y[i] + ((y[i - 1] + y[i + 1]) / 2 - y[i]) * 0.9);
  for (let i = 0; i < n; i++) p[i].y = y[i];
  return p;
}

/** Vrai si la ligne droite a→b reste à plus de `clear` m du sol. */
export function lineOfSight(world, a, b, clear = 5) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(2, Math.ceil(d / 25));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (a.y + (b.y - a.y) * t < surfaceY(world, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) + clear) return false;
  }
  return true;
}

/** Interpole le tracé à l'abscisse s. */
export function pointAt(p, ds, s) {
  const u = clamp(s / ds, 0, p.length - 1.001), i = u | 0, t = u - i, a = p[i], b = p[i + 1];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, s };
}

/** Porte au point s, face à la tangente locale (pente comprise). */
export function gateAt(p, ds, s, radius, extra) {
  const c = pointAt(p, ds, s), a = pointAt(p, ds, Math.max(0, s - ds)), b = pointAt(p, ds, s + ds);
  const nx = b.x - a.x, ny = b.y - a.y, nz = b.z - a.z, l = Math.hypot(nx, ny, nz) || 1;
  return { x: c.x, y: c.y, z: c.z, nx: nx / l, ny: ny / l, nz: nz / l, radius, s, shape: 0, ...extra };
}

/**
 * Pose les portes à `spacing` m environ. Une porte est rapprochée tant que la suivante est masquée par le relief ou
 * que le tracé a tourné de plus de `maxTurn` rad. `fixed` : abscisses imposées (sous les ponts).
 */
export function placeGates(world, p, ds, { spacing, radius, shape = 0, maxTurn = 0.9, fixed = [], first = 0, clear = 5 }) {
  const end = (p.length - 1) * ds, gates = [gateAt(p, ds, first, radius, { shape })], marks = [...fixed].sort((a, b) => a.s - b.s);
  while (gates[gates.length - 1].s < end - spacing * 0.4) {
    const g = gates[gates.length - 1];
    let s = Math.min(g.s + spacing, end);
    const mark = marks.find((m) => m.s > g.s + 1 && m.s < s + spacing * 0.45);
    if (mark) s = mark.s; else if (end - s < spacing * 0.45) s = end;
    for (let k = 0; k < 14 && s > g.s + spacing * 0.3; k++) {
      const c = gateAt(p, ds, s, radius);
      if (lineOfSight(world, g, c, clear) && g.nx * c.nx + g.nz * c.nz > Math.cos(maxTurn)) break;
      s -= spacing * 0.06;
    }
    if (mark && s < mark.s && mark.s - s < spacing * 0.4) s = mark.s - g.s < spacing * 0.8 ? (g.s + mark.s) / 2 : mark.s - spacing * 0.4;
    if (mark && Math.abs(s - mark.s) < 1) gates.push(gateAt(p, ds, mark.s, mark.radius || radius, { shape, bridge: mark.name }));
    else gates.push(gateAt(p, ds, s, radius, { shape }));
  }
  return gates;
}
