/** Implantation : aérodromes (relief plan exact), villes et villages. */
import { clamp, lerp, smooth, rng, blur, nearestOnPath } from './util.mjs';
import { RES as N, CELL, HALF, AIRPORTS, ALTIPORT, TOWNS, VILLAGES } from './layout.mjs';
import { at, px, pz, idx, local, toWorld } from './field.mjs';

/** Obstacle maximal au-dessus d'un plan d'approche (pente s) partant du bout de piste. dir=+1 : dans le sens du cap. */
export function approachObstacle(h, r, dir, slope, dist = 4500) {
  let m = -1e9; const y0 = r.y + r.slope * (r.length / 2) * dir;
  for (let d = 150; d <= dist; d += 60) for (const k of [-1, -0.5, 0, 0.5, 1]) {
    const [x, z] = toWorld(dir * (r.length / 2 + d), k * (r.width / 2 + 25 + d * 0.06), r.x, r.z, r.heading);
    if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 300) return Math.max(m, 60);
    m = Math.max(m, at(h, x, z) - (y0 + d * slope));
  }
  return m;
}
function fit(h, x, z, hdg, L, left, right, level) {
  let n = 0, su = 0, sy = 0, suu = 0, suy = 0; const S = [];
  for (let i = -4; i <= 4; i++) for (const v of [-left, -left * 0.45, 0, right * 0.45, right]) { const u = (i / 4) * (L / 2 + 120), [X, Z] = toWorld(u, v, x, z, hdg), y = at(h, X, Z); S.push([u, y]); n++; su += u; sy += y; suu += u * u; suy += u * y; }
  const b = level ? 0 : (n * suy - su * sy) / (n * suu - su * su), a = (sy - b * su) / n; let r = 0, m = 0;
  for (const [u, y] of S) { const e = Math.abs(y - a - b * u); r += e * e; m = Math.max(m, e); }
  return { y: a, slope: b, rms: Math.sqrt(r / n), max: m };
}

export function placeAirports(h, lakeId, canyons, log) {
  const r = rng(77), out = [], used = [];
  for (const A of AIRPORTS) {
    let best = null;
    for (let i = 0; i < 3500; i++) {
      const a = r() * 6.2832, q = Math.sqrt(r()) * A.r, x = A.x + Math.cos(a) * q, z = A.z + Math.sin(a) * q, hdg = lerp(A.hdg[0], A.hdg[1], r());
      const y = at(h, x, z); if (y < A.elev[0] || y > A.elev[1]) continue;
      const f = fit(h, x, z, hdg, A.length, A.left, A.right, A.level); if (Math.abs(f.slope) > (A.grade || 0.025) || f.rms > 90) continue;
      let bad = false; for (let u = -1; u <= 1 && !bad; u += 0.25) for (const v of [-A.left - 90, 0, A.right + 90]) { const [X, Z] = toWorld(u * (A.length / 2 + 200), v, x, z, hdg); if (lakeId[idx(X, Z)]) bad = true; }
      if (bad || canyons.some((c) => nearestOnPath(c.path, x, z).d < A.length / 2 + 380)) continue;
      const R = { x, z, y: f.y, slope: f.slope, heading: hdg, length: A.length, width: A.width };
      const o1 = approachObstacle(h, R, 1, 0.05), o2 = approachObstacle(h, R, -1, 0.05);
      const cost = f.rms * 7 + f.max * 4 + Math.max(0, Math.min(o1, o2)) * 9 + Math.max(0, Math.max(o1, o2)) * 0.6 + q * 0.004;
      if (!best || cost < best.cost) best = { cost, R, o1, o2, f };
    }
    if (!best) throw new Error('aucun site pour ' + A.id);
    const { R } = best; if (A.level) R.slope = 0; R.y = Math.round(R.y * 10) / 10;
    // sens préférentiel : approche la plus dégagée derrière le seuil
    if (best.o2 > best.o1) { R.heading += 180; R.slope = -R.slope; }
    R.heading = ((R.heading % 360) + 360) % 360; out.push({ A, R }); used.push([R.x, R.z]);
    log(`${A.id} (${R.x | 0},${R.z | 0}) y=${R.y} cap ${R.heading | 0} pente ${(R.slope * 100).toFixed(1)}% terrassement ${best.f.max.toFixed(0)} m, obstacles 5% ${best.o1.toFixed(0)}/${best.o2.toFixed(0)}`);
  }
  // altiport : replat incliné dominant le vide
  { const A = ALTIPORT; let best = null;
    for (let i = 0; i < 400000; i++) {
      const x = (r() - 0.5) * 33000, z = (r() - 0.5) * 33000, y = at(h, x, z); if (y < A.elev[0] || y > A.elev[1]) continue;
      const hdg = r() * 360, [lx, lz] = toWorld(-A.length / 2 - 420, 0, x, z, hdg), [hx, hz] = toWorld(A.length / 2, 0, x, z, hdg), yl = at(h, lx, lz), yh = at(h, hx, hz);
      if (out.some((q) => Math.hypot(q.R.x - x, q.R.z - z) < 4500)) continue;
      if (yh - y < 8 || yh - y > 60 || y - yl < 170) continue;
      const f = fit(h, x, z, hdg, A.length - 160, 70, 110, false); if (f.y < A.elev[0] || f.slope < 0.06 || f.slope > 0.21) continue;
      const R = { x, z, y: f.y, slope: clamp(f.slope, 0.1, 0.17), heading: hdg, length: A.length, width: A.width };
      const o = approachObstacle(h, R, -1, -0.04, 4000), side = Math.max(approachObstacle(h, { ...R, heading: hdg + 35 }, -1, 0.02, 2500), approachObstacle(h, { ...R, heading: hdg - 35 }, -1, 0.02, 2500));
      const cost = f.rms * 5 + f.max * 4 + Math.max(0, o + 30) * 4 + Math.max(0, side) * 0.3 - Math.min(400, y - yl) * 0.12 + 100 * Math.abs(f.slope - 0.13) + Math.hypot(x - 3000, z + 4500) * 0.003;
      if (!best || cost < best.cost) best = { cost, R, o, drop: y - yl, f };
    }
    best.R.y = Math.round(best.R.y * 10) / 10; out.push({ A, R: best.R });
    log(`altiport (${best.R.x | 0},${best.R.z | 0}) y=${best.R.y} cap ${best.R.heading | 0} pente ${(best.R.slope * 100).toFixed(1)}% vide ${best.drop | 0} m, terrassement ${best.f.max | 0} m, approche ${best.o | 0}`);
  }
  return out;
}
/** Rectangle plan (repère piste) de chaque aérodrome : { x,z,heading,half,left,right,y,slope }. */
export const flatRect = ({ A, R }) => ({ id: A.id, x: R.x, z: R.z, heading: R.heading, half: R.length / 2 + (A.type === 'altiport' ? 100 : 130), left: A.left, right: A.right, y: R.y, slope: R.slope });
export const rectDist = (f, x, z) => { const [u, v] = local(x, z, f.x, f.z, f.heading); return [Math.hypot(Math.max(0, Math.abs(u) - f.half), Math.max(0, -v - f.left, v - f.right)), u, v]; };

export function flatten(h, flats, exactOnly = false) {
  for (const f of flats) {
    const alti = f.id === 'aiguilles', B = alti ? 210 : 330, R = Math.hypot(f.half, Math.max(f.left, f.right)) + B;
    for (let y = Math.max(0, ((f.z - R + HALF) / CELL) | 0); y <= Math.min(N - 1, (f.z + R + HALF) / CELL); y++) for (let x = Math.max(0, ((f.x - R + HALF) / CELL) | 0); x <= Math.min(N - 1, (f.x + R + HALF) / CELL); x++) {
      const X = -HALF + x * CELL, Z = -HALF + y * CELL, [d, u] = rectDist(f, X, Z), i = y * N + x; if (d >= B || (exactOnly && d > 0)) continue;
      const p = f.y + f.slope * clamp(u, -f.half - (alti ? 0 : 200), f.half + (alti ? 60 : 200)), b = alti ? lerp(B, 85, smooth(-f.half + 60, -f.half - 20, u)) * (0.8 + 0.4 * Math.abs(Math.sin(X * 0.021 + Z * 0.013))) : B;
      h[i] = d <= 0 ? f.y + f.slope * u : lerp(p, h[i], smooth(0, b, d));
    }
  }
}

export function placeTowns(h, ctx, log) {
  const { lakeId, riverDist, flats, runways, canyons, rivers } = ctx, r = rng(313), towns = [];
  const rel = (x, z, R) => { let lo = 1e9, hi = -1e9; for (let k = 0; k < 12; k++) for (const q of [0.5, 1]) { const v = at(h, x + Math.cos(k * 0.5236) * R * q, z + Math.sin(k * 0.5236) * R * q); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
  const wet = (x, z, R) => { let c = 0; for (let k = 0; k < 12; k++) for (const q of [0, 0.55, 1]) { const i = idx(x + Math.cos(k * 0.5236) * R * q, z + Math.sin(k * 0.5236) * R * q); if (lakeId[i]) c++; } return c / 36; };
  const clear = (x, z, R) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 900 - R) return false;
    if (flats.some((f) => rectDist(f, x, z)[0] < R + (f.half > 1000 ? 750 : 90))) return false;
    // pas dans l'axe immédiat des pistes
    if (runways.some((q) => { const [u, v] = local(x, z, q.x, q.z, q.heading); return Math.abs(u) < q.length / 2 + 1500 && Math.abs(v) < R + 160; })) return false;
    if (canyons.some((c) => nearestOnPath(c.path, x, z).d < R * 0.8 + 190)) return false;
    return !towns.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius + R + (R > 300 ? 500 : 1300));
  };
  for (const T of TOWNS) {
    let best = null; for (let i = 0; i < 1500; i++) {
      const a = r() * 6.2832, q = Math.sqrt(r()) * T.r, x = T.x + Math.cos(a) * q, z = T.z + Math.sin(a) * q; if (!clear(x, z, T.radius)) continue;
      const w = wet(x, z, T.radius), c = rel(x, z, T.radius) + (w > 0.3 ? 300 * w : 0) + q * 0.02; if (!best || c < best.c) best = { c, x, z };
    }
    if (!best) throw new Error('pas de site pour ' + T.id);
    towns.push({ id: T.id, name: T.name, type: T.type, x: best.x, z: best.z, radius: T.radius, population: T.population });
  }
  // station près de l'altiport, puis villages par score de replat, d'eau et de dispersion
  const alti = runways[runways.length - 1]; const names = VILLAGES.slice();
  const pick = (R, test, type, name) => {
    let best = null; for (let i = 0; i < 9000; i++) {
      const x = (r() - 0.5) * (SZ - 2600), z = (r() - 0.5) * (SZ - 2600), y = at(h, x, z), e = test(x, z, y); if (e === null || e === undefined) continue; if (!clear(x, z, R)) continue;
      if (wet(x, z, R) > 0.12) continue; const near = Math.min(...towns.map((t) => Math.hypot(t.x - x, t.z - z)));
      const c = rel(x, z, R) + e - Math.min(5000, near) * 0.004; if (!best || c < best.c) best = { c, x, z };
    }
    if (!best) return; towns.push({ id: `v${towns.length}`, name: name || names.shift(), type, x: best.x, z: best.z, radius: R, population: type === 'village' ? 300 + ((r() * 1900) | 0) : 30 + ((r() * 190) | 0) });
  };
  const SZ = HALF * 2;
  pick(230, (x, z, y) => { const d = Math.hypot(x - alti.x, z - alti.z); return d < 3200 && d > 350 && y > 1300 && y < 2150 ? d * 0.012 : null; }, 'village', 'Les Aiguilles-1900');
  const rd = (x, z) => riverDist[idx(x, z)];
  for (let i = 0; i < 9; i++) pick(210, (x, z, y) => (y > 420 && y < 1150 && rd(x, z) > 40 ? (rd(x, z) < 130 ? 0 : 12) : null), 'village');
  for (let i = 0; i < 10; i++) pick(120, (x, z, y) => (y > 950 && y < 1850 ? 0 : null), 'hamlet');
  log(`${towns.length} localités`); return towns;
}
/** Adoucit le sol sous les localités. */
export function terraceTowns(h, towns, lakeId, riverDist, flats) {
  const s = blur(h, N, 4, 2);
  for (const t of towns) { const R = t.radius * 1.35; for (let y = ((t.z - R + HALF) / CELL) | 0; y <= (t.z + R + HALF) / CELL; y++) for (let x = ((t.x - R + HALF) / CELL) | 0; x <= (t.x + R + HALF) / CELL; x++) {
    if (x < 0 || y < 0 || x >= N || y >= N) continue; const i = y * N + x, d = Math.hypot(-HALF + x * CELL - t.x, -HALF + y * CELL - t.z) / t.radius; if (d > 1.35 || lakeId[i] || riverDist[i] < 40 || flats.some((f) => rectDist(f, px(i), pz(i))[0] < 1)) continue;
    h[i] = lerp(h[i], s[i], 0.8 * (1 - smooth(0.85, 1.35, d)));
  } }
}
