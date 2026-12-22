/** Ponts remarquables et réseau routier : A* sensible à la pente, lacets, ouvrages. */
import { clamp, lerp, smooth, Heap, resample, nearestOnPath } from './util.mjs';
import { RES as N, CELL, HALF } from './layout.mjs';
import { at, idx, px, pz, sweepPath, toWorld } from './field.mjs';
import { rectDist } from './sites.mjs';

const DECK = 4;
/** Cherche le meilleur franchissement d'une dépression le long d'un axe (canyon, lac). */
function findCrossing(h, waterAt, P, u0, u1, minC, maxC, maxSpan, lakeId) {
  let best = null; const n = P.length;
  for (let i = Math.max(1, (u0 * n) | 0); i < Math.min(n - 1, u1 * n); i++) {
    const t = Math.atan2(P[i + 1][0] - P[i - 1][0], -(P[i + 1][1] - P[i - 1][1]));
    for (let k = -4; k <= 4; k++) {
      const a = t + Math.PI / 2 + k * 0.12, s = Math.sin(a), c = -Math.cos(a), bot = waterAt(P[i], i);
      const prof = (sg) => { const o = []; for (let d = 40; d < maxSpan * 0.62; d += 10) { const x = P[i][0] + sg * s * d, z = P[i][1] + sg * c * d; o.push([d, at(h, x, z), x, z]); } return o; };
      const A = prof(-1), B = prof(1);
      for (const p of A) { const y = p[1]; if (y < bot + minC + DECK || y > bot + maxC || lakeId[idx(p[2], p[3])]) continue;
        const q = B.find((e) => e[1] >= y - 3 && !lakeId[idx(e[2], e[3])]); if (!q) break; const span = p[0] + q[0]; if (span > maxSpan || Math.abs(q[1] - y) > span * 0.045) continue;
        // rien ne dépasse du tablier, et accès possibles derrière les culées
        let ok = true; for (let e = 0.12; e < 0.9; e += 0.06) if (at(h, lerp(p[2], q[2], e), lerp(p[3], q[3], e)) > lerp(y, q[1], e) - 6) ok = false; if (!ok) continue;
        const back = Math.abs(at(h, p[2] - s * 70, p[3] - c * 70) - y) + Math.abs(at(h, q[2] + s * 70, q[3] + c * 70) - q[1]);
        const cost = span * 0.5 + back * 3 - Math.min(130, y - bot) * 0.6 + Math.abs(k) * 5; if (!best || cost < best.cost) best = { cost, a: [p[2], y, p[3]], b: [q[2], q[1], q[3]], clearance: Math.min(y, q[1]) - DECK - bot, span, i };
      }
    }
  }
  return best;
}
export function placeBridges(h, canyons, lakes, lakeId, rivers, log) {
  const out = [], rivY = (x, z) => { let y = -1e9, bd = 200; for (const r of rivers) { const q = nearestOnPath(r.P, x, z); if (q.d < bd) { bd = q.d; y = lerp(r.y[q.i], r.y[q.i + 1], q.t); } } return y; };
  const add = (r, name, type, width) => { if (r) { out.push({ name, type, a: r.a, b: r.b, width, clearance: r.clearance }); log(`${name} : ${r.span | 0} m, tirant d'air ${r.clearance | 0} m`); } else log(`${name} : aucun franchissement`); };
  const cy = (c) => (p) => Math.max(p[2], rivY(p[0], p[1]));
  const [o, s, a] = canyons;
  add(findCrossing(h, cy(o), o.path, 0.2, 0.42, 70, 330, 420, lakeId), "Pont de l'Ourse", 'arch', 10);
  add(findCrossing(h, cy(o), o.path, 0.55, 0.85, 60, 330, 460, lakeId), 'Viaduc de Combe-Perdue', 'viaduct', 10);
  add(findCrossing(h, cy(s), s.path, 0.12, 0.4, 60, 330, 420, lakeId), 'Pont de la Sereine', 'suspension', 11);
  add(findCrossing(h, cy(s), s.path, 0.55, 0.88, 60, 330, 460, lakeId), 'Viaduc des Gorges', 'viaduct', 11);
  add(findCrossing(h, cy(a), a.path, 0.2, 0.75, 60, 330, 440, lakeId), "Pont de l'Aigle", 'arch', 9);
  for (const L of lakes) if (L.path && L.bridge) add(findCrossing(h, () => L.level, L.path, 0.2, 0.8, 32, 95, L.bridge, lakeId), L.bridgeName, 'suspension', 13);
  return out;
}

const G = 2, M = N / G, D = CELL * G; // graphe à 40 m
const NB = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if ((x || y) && !(Math.abs(x) === 2 && Math.abs(y) !== 1) && !(Math.abs(y) === 2 && Math.abs(x) !== 1)) NB.push([x, y, Math.hypot(x, y) * D]);

export function buildRoads(h, ctx, log) {
  const { lakeId, riverDist, canyonMask, flats, towns, bridges, airports, runways, rivers, falls } = ctx, H = new Float32Array(M * M), W = new Float32Array(M * M), used = new Uint8Array(M * M);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = y * G * N + x * G, k = y * M + x; H[k] = h[i]; let w = 0;
    for (const o of [0, 1, -1, N, -N]) { const j = clamp(i + o, 0, N * N - 1); if (lakeId[j]) w = 1e9; else if (riverDist[j] < 14) w = Math.max(w, 260); }
    if (canyonMask[i] > 0.05) w += 1e9; if (x < 3 || y < 3 || x > M - 4 || y > M - 4) w += 40; W[k] = w; }
  for (const f of flats) { const R = f.half + 60; for (let y = -R; y <= R; y += D * 0.7) for (let x = -R; x <= R; x += D * 0.7) if (rectDist(f, f.x + x, f.z + y)[0] < 25) W[cell(f.x + x, f.z + y)] = 1e9; }
  // bande de dégagement au ras des seuils
  for (const r of runways) for (const s of [-1, 1]) for (let u = 0; u < 260; u += 25) for (let v = -60; v <= 60; v += 20) { const [x, z] = toWorld(s * (r.length / 2 + u), v, r.x, r.z, r.heading); W[cell(x, z)] = 1e9; }
  const g = new Float64Array(M * M), par = new Int32Array(M * M), heap = new Heap(1 << 20);
  function cell(x, z) { return clamp(Math.round((z + HALF) / D), 0, M - 1) * M + clamp(Math.round((x + HALF) / D), 0, M - 1); }
  const free = (c) => { if (W[c] < 1e8) return c; for (let r = 1; r < 14; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const k = c + y * M + x; if (k >= 0 && k < M * M && W[k] < 1e8) return k; } return c; };
  /** maxG : pente maximale ; goals : fonction(cell) ou cellule. */
  const path = (from, to, maxG, toNet) => {
    g.fill(Infinity); heap.n = 0; const s = free(from), e = toNet ? -1 : free(to), ex = e % M, ey = (e / M) | 0; g[s] = 0; par[s] = -1; heap.push(0, s); let it = 0;
    while (heap.n) {
      const c = heap.pop(), cx = c % M, cy = (c / M) | 0, est = toNet ? 0 : Math.hypot(cx - ex, cy - ey) * D * 0.35; if (heap.topKey > g[c] + est + 1e-3) continue;
      if (c === e || (toNet && used[c] && c !== s)) { const P = []; for (let q = c; q >= 0; q = par[q]) P.push(q); return P.reverse(); }
      if (++it > 900000) return null;
      for (const [dx, dy, L] of NB) {
        const x = cx + dx, y = cy + dy; if (x < 1 || y < 1 || x >= M - 1 || y >= M - 1) continue; const j = y * M + x; if (W[j] > 1e8) continue;
        const hm = Math.abs(dx) + Math.abs(dy) > 2 ? H[c + (dx > 1 ? 1 : dx < -1 ? -1 : 0) + (dy > 1 ? M : dy < -1 ? -M : 0)] : (H[c] + H[j]) / 2;
        const sl = Math.max(Math.abs(H[j] - H[c]) / L, Math.abs(hm - H[c]) / (L * 0.6) * 0.75); if (sl > maxG * 2.6) continue;
        const over = Math.max(0, sl - maxG), side = Math.abs(H[Math.min(M * M - 1, j + 1)] - H[j - 1]) + Math.abs(H[Math.min(M * M - 1, j + M)] - H[Math.max(0, j - M)]);
        const w = used[c] && used[j] ? 0.36 * L : L * (1 + 9 * sl + 160 * over + 1500 * over * over + 0.006 * side) + (used[j] ? 0 : W[j]);
        const ng = g[c] + w; if (ng < g[j] - 1e-6) { g[j] = ng; par[j] = c; heap.push(ng + (toNet ? 0 : Math.hypot(x - ex, y - ey) * D * 0.35), j); }
      }
    }
    return null;
  };
  const roads = [];
  const lay = (cells, type, width, startPt, endPt) => {
    if (!cells) { log('  tracé impossible'); return false; }
    // ne garde que les tronçons neufs (avec un point de raccord de chaque côté)
    let run = []; const runs = [];
    for (let i = 0; i < cells.length; i++) { const isNew = !used[cells[i]]; if (isNew) { if (!run.length && i) run.push(cells[i - 1]); run.push(cells[i]); } else if (run.length) { run.push(cells[i]); runs.push(run); run = []; } }
    if (run.length) runs.push(run);
    for (const r of runs) {
      if (r.length < 3 && runs.length > 1) continue; let P = r.map((c) => [-HALF + (c % M) * D, -HALF + ((c / M) | 0) * D]);
      if (startPt && r[0] === cells[0]) P[0] = startPt; if (endPt && r[r.length - 1] === cells[cells.length - 1]) P[P.length - 1] = endPt;
      if (P.length < 2) continue;
      for (let k = 0; k < 3; k++) P = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4] : p));
      roads.push({ type, width, P: resample(P, 24) });
    }
    for (const c of cells) used[c] = 1; return true;
  };
  const xz = (t) => cell(t.x, t.z), T = (id) => towns.find((t) => t.id === id);
  const city = T('valmont-ville');
  // autoroute : bord ouest → Rochefort → Valmont
  const west = cell(-HALF + 60, 8300); lay(path(west, xz(T('rochefort')), 0.045), 'motorway', 21); lay(path(xz(T('rochefort')), xz(city), 0.045), 'motorway', 21);
  lay(path(xz(city), xz(T('saint-orsin-ville')), 0.06), 'road', 9);
  lay(path(xz(T('saint-orsin-ville')), cell(13450, -HALF + 200), 0.075), 'road', 8.5);
  lay(path(xz(city), xz(T('treveil-ville')), 0.075), 'road', 8.5); lay(path(xz(T('treveil-ville')), cell(12420, HALF - 200), 0.075), 'road', 8.5);
  // accès aux aérodromes (bord du terre-plein côté parking)
  const access = (a) => { const f = flats.find((q) => q.id === a.id), rr = a.runways[0]; const [x, z] = toWorld(a.along || 0, f.right + 55, rr.x, rr.z, rr.heading); return [x, z, toWorld(a.along || 0, f.right - 25, rr.x, rr.z, rr.heading)]; };
  const links = [];
  for (const a of airports) { const [x, z, q] = access(a); links.push({ c: cell(x, z), p: q, m: a.type === 'altiport', w: a.type === 'airport' ? 12 : 7.5, d: Math.hypot(x - city.x, z - city.z), name: a.name }); }
  for (const b of bridges) for (const e of ['a', 'b']) { const o = e === 'a' ? b.b : b.a, p = b[e], L = Math.hypot(p[0] - o[0], p[2] - o[2]), ux = (p[0] - o[0]) / L, uz = (p[2] - o[2]) / L;
    // sortie de culée dégagée du masque de canyon
    for (let d = 0; d < 300; d += 15) for (const v of [-18, 0, 18]) { const c = cell(p[0] + ux * d - uz * v, p[2] + uz * d + ux * v); if (W[c] > 1e8) W[c] = 25; }
    links.push({ c: cell(p[0] + ux * 45, p[2] + uz * 45), p: [p[0], p[2]], m: true, w: Math.max(7, b.width - 2.5), d: Math.hypot(p[0] - city.x, p[2] - city.z), name: b.name + ' ' + e, bridge: b }); }
  for (const t of towns) if (!used[xz(t)]) links.push({ c: xz(t), m: t.type === 'hamlet' || H[xz(t)] > 1100, w: t.type === 'hamlet' ? 6 : 7.5, d: Math.hypot(t.x - city.x, t.z - city.z), name: t.name });
  links.sort((a, b) => a.d - b.d);
  for (const l of links) { let p = path(l.c, 0, l.m ? 0.1 : 0.075, true) || path(l.c, 0, 0.14, true) || path(l.c, 0, 0.22, true) || path(l.c, 0, 0.4, true) || path(l.c, 0, 0.8, true); if (!lay(p, l.m ? 'mountain' : 'road', l.w, l.p)) log(`  ${l.name} non relié`); }
  log(`${roads.length} tronçons, ${(roads.reduce((s, r) => s + (r.P.length - 1) * 24, 0) / 1000) | 0} km`);
  // ponts sur les cours d'eau et grands viaducs de combe
  const out = [];
  for (const r of roads) {
    let P = r.P.map((p) => [p[0], at(h, p[0], p[1]), p[1]]); const n = P.length;
    // profil lissé
    let y = P.map((p) => p[1]); for (let k = 0; k < 10; k++) y = y.map((v, i) => (i && i < n - 1 ? (y[i - 1] + 2 * v + y[i + 1]) / 4 : v));
    P.forEach((p, i) => { p[1] = y[i]; });
    const cuts = []; const inCut = (i) => cuts.some((c) => i >= c.i && i <= c.j);
    // viaducs : corde franchissant une combe
    if (r.type !== 'motorway') for (let i = 2; i < n - 12; i++) { if (inCut(i)) continue; let best = null;
      for (let j = i + 9; j < Math.min(n - 2, i + 70); j++) {
        const L = Math.hypot(P[j][0] - P[i][0], P[j][2] - P[i][2]); if (L < 170 || L > 560) continue; if (Math.abs(P[j][1] - P[i][1]) > L * 0.055) continue;
        const det = (j - i) * 24; let deep = 0, ok = true, low = 0;
        for (let e = 0.05; e < 0.96; e += 0.05) { const x = lerp(P[i][0], P[j][0], e), z = lerp(P[i][2], P[j][2], e), g0 = lerp(P[i][1], P[j][1], e) - DECK - at(h, x, z); if (e > 0.12 && e < 0.88 && g0 < 3) ok = false; if (g0 > 27) low++; deep = Math.max(deep, g0); if (canyonMask[idx(x, z)] > 0.05 || flats.some((f) => rectDist(f, x, z)[0] < 60)) ok = false; }
        const mx = (P[i][0] + P[j][0]) / 2, mz = (P[i][2] + P[j][2]) / 2; if ([...bridges, ...out].some((b) => b.type !== 'road' && Math.hypot((b.a[0] + b.b[0]) / 2 - mx, (b.a[2] + b.b[2]) / 2 - mz) < 700)) ok = false;
        if (!ok || deep < 30 || low < 5) continue; const gain = det - L + deep * 2 - L * 0.25; if (gain > 20 && (!best || gain > best.gain)) best = { i, j, gain, deep, L };
      }
      if (best && !cuts.some((c) => c.i <= best.j && c.j >= best.i) && ctx.viaducts < 9) { cuts.push(best); ctx.viaducts++; out.push({ name: '', type: best.L > 330 ? 'viaduct' : best.deep > 55 ? 'arch' : 'viaduct', a: P[best.i], b: P[best.j], width: r.width + 2, clearance: best.deep }); i = best.j + 30; }
    }
    // franchissements de rivières
    for (let i = 1; i < n; i++) { if (inCut(i) || inCut(i - 1)) continue;
      for (const q of rivers) { const s = segHit(P[i - 1], P[i], q); if (!s) continue;
        const half = s.w / 2 + 16, wy = s.y; let a = i - 1, b = i; while (a > 0 && Math.hypot(P[a][0] - s.x, P[a][2] - s.z) < half) a--; while (b < n - 1 && Math.hypot(P[b][0] - s.x, P[b][2] - s.z) < half) b++;
        if (cuts.some((c) => c.i <= b && c.j >= a)) break; const need = wy + 5.5; for (let k = Math.max(0, a - 6); k <= Math.min(n - 1, b + 6); k++) { const e = k < a ? (k - a + 7) / 7 : k > b ? (b + 7 - k) / 7 : 1; P[k][1] = lerp(P[k][1], Math.max(P[k][1], need), e); }
        cuts.push({ i: a, j: b }); out.push({ name: `Pont de ${q.name}`, type: 'road', a: P[a], b: P[b], width: r.width + 2, clearance: (P[a][1] + P[b][1]) / 2 - 1.5 - wy }); break; }
    }
    cuts.sort((a, b) => a.i - b.i); r.parts = []; let s = 0; for (const c of cuts) { if (c.i > s) r.parts.push(P.slice(s, c.i + 1)); s = c.j; } if (s < n - 1) r.parts.push(P.slice(s));
  }
  const VN = ['Viaduc des Houchères', 'Viaduc du Nant Noir', 'Pont du Diable', 'Viaduc de la Combe aux Loups', 'Viaduc de Sainte-Aubierge', 'Pont des Moines', 'Viaduc du Bessey', 'Viaduc des Mélèzes', 'Pont de la Meijère']; let k = 0;
  for (const b of out) if (!b.name) { b.name = VN[k++]; log(`${b.name} : ${Math.hypot(b.a[0] - b.b[0], b.a[2] - b.b[2]) | 0} m, tirant d'air ${b.clearance | 0} m`); }
  return { roads: roads.flatMap((r) => r.parts.map((p) => ({ type: r.type, width: r.width, P: p }))).filter((r) => r.P.length > 1), minor: out };
}
function segHit(p, q, r) {
  for (let i = 0; i + 1 < r.P.length; i++) { const a = r.P[i], b = r.P[i + 1]; if (Math.abs(a[0] - p[0]) > 90 || Math.abs(a[1] - p[2]) > 90) continue;
    const d1x = q[0] - p[0], d1z = q[2] - p[2], d2x = b[0] - a[0], d2z = b[1] - a[1], D0 = d1x * d2z - d1z * d2x; if (Math.abs(D0) < 1e-9) continue;
    const t = ((a[0] - p[0]) * d2z - (a[1] - p[2]) * d2x) / D0, u = ((a[0] - p[0]) * d1z - (a[1] - p[2]) * d1x) / D0; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { x: p[0] + d1x * t, z: p[2] + d1z * t, w: r.w[i], y: r.y[i] }; }
  return null;
}
/** Terrasse légèrement le relief sous les routes. */
export function gradeRoads(h, roads, { riverDist, flats, lakeId, canyonMask }) {
  const dist = new Float32Array(N * N).fill(1e9);
  for (const r of roads) { const P = r.P.map((p) => [p[0], p[2], p[1]]), hw = r.width / 2;
    sweepPath(P, hw + 48, (i, d, s, t, x, z) => { const e = d - hw; dist[i] = Math.min(dist[i], e); if (lakeId[i] || riverDist[i] < 14 || flats.some((f) => rectDist(f, x, z)[0] <= 0)) return;
      const y = lerp(P[s][2], P[s + 1][2], t); h[i] = lerp(h[i], y, clamp((1 - smooth(13, 46, e)) * (canyonMask[i] > 0.3 ? 0.2 : 1))); }); }
  return dist;
}
