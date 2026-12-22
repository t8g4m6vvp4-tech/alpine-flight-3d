/** Lacs, réseau hydrographique par accumulation de flux, lits creusés, cascades. */
import { clamp, lerp, smooth, makeNoise, fbm, densify, resample, nearestOnPath } from './util.mjs';
import { Flow } from './fluvial.mjs';
import { RES as N, CELL, HALF, LAKES, TARNS, INFLOWS, RIVER_NAMES } from './layout.mjs';
import { at, idx, px, pz, sweepPath, pathAt } from './field.mjs';
const n1 = makeNoise(201), n2 = makeNoise(211);

/** Inonde depuis une graine : cellules sous le niveau. */
function flood(h, level, seed, id, out, limit = 1e6) {
  const st = [seed]; let c = 0; if (h[seed] >= level) return 0; out[seed] = id;
  while (st.length) { const i = st.pop(); c++; if (c > limit) return c; for (const j of [i - 1, i + 1, i - N, i + N]) if (j >= 0 && j < N * N && !out[j] && h[j] < level) { out[j] = id; st.push(j); } }
  return c;
}

export function placeLakes(h, slopeOk) {
  const id = new Uint8Array(N * N), lakes = [];
  const basin = (L) => {
    const A = L.axis.length > 1 ? densify(L.axis, 60) : L.axis, k = lakes.length + 1, W = Math.max(...L.axis.map((p) => p[2]));
    const path = A.length > 1 ? A : [A[0], [A[0][0] + 1, A[0][1], A[0][2]]];
    sweepPath(path, W * 1.5 + 420, (i, d, s, t, x, z) => {
      const w = pathAt(path, s, t, 2) + Math.min(130, W * 0.35) * 1.5 * fbm(n1, x / 900, z / 900, 3, 0.4), r = d / w, e = d - w;
      if (r < 1) h[i] = Math.min(h[i] < L.level ? h[i] : 1e9, L.level - 1.2 - (L.depth || 55) * Math.pow(1 - r * r, 0.8));
      else { const lo = L.level + 1.5 + e * 0.03; if (e < 260 && h[i] < lo) h[i] = lerp(lo, h[i], smooth(90, 260, e)); const hi = L.level + 1.2 + e * 0.1 + Math.max(0, e - 45) * 0.8 + Math.max(0, e - 45) ** 2 * 0.012; if (h[i] > hi) h[i] = hi; }
    });
    const c = flood(h, L.level, idx(path[path.length >> 1][0], path[path.length >> 1][1]), k, id);
    lakes.push({ id: L.id, name: L.name, level: L.level, cells: c });
  };
  LAKES.forEach(basin);
  for (const T of TARNS) {
    let best = null;
    for (let i = 0; i < 2600; i++) {
      const a = i * 2.39996, q = Math.sqrt(i / 2600) * 3600, x = T.x + Math.cos(a) * q, z = T.z + Math.sin(a) * q; if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 1500) continue;
      const y = at(h, x, z); if (y < T.min || y > T.max) continue;
      let lo = 1e9, hi = -1e9, s = 0; for (let k = 0; k < 16; k++) { const v = at(h, x + Math.cos(k * 0.3927) * T.r, z + Math.sin(k * 0.3927) * T.r); lo = Math.min(lo, v); hi = Math.max(hi, v); s += v; }
      const cost = (hi - lo) + 1.5 * Math.max(0, y - lo) + q * 0.006; if (!best || cost < best.cost) best = { cost, x, z, level: lo + (hi - lo) * 0.18 };
    }
    basin({ id: T.id, name: T.name, level: Math.round(best.level), depth: 22, axis: [[best.x, best.z, T.r]] });
  }
  return { id, lakes };
}

/** Contour (marching squares) d'un lac, lissé, le plus long anneau. */
export function lakePolygon(h, id, k, level) {
  const E = new Map(), key = (x, y, v) => (y * N + x) * 2 + v; let x0 = N, x1 = 0, y0 = N, y1 = 0;
  for (let i = 0; i < N * N; i++) if (id[i] === k) { const x = i % N, y = (i / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const pt = new Map(), ins = (i) => id[i] === k, frac = (a, b) => clamp((level - h[a]) / (h[b] - h[a] || 1e-6), 0.02, 0.98);
  const link = (a, b) => { if (!E.has(a)) E.set(a, []); if (!E.has(b)) E.set(b, []); E.get(a).push(b); E.get(b).push(a); };
  for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) {
    const i = y * N + x, a = ins(i), b = ins(i + 1), c = ins(i + N + 1), d = ins(i + N), e = [];
    if (a !== b) { const q = key(x, y, 0); e.push(q); pt.set(q, [x + (a ? frac(i, i + 1) : 1 - frac(i + 1, i)), y]); }
    if (b !== c) { const q = key(x + 1, y, 1); e.push(q); pt.set(q, [x + 1, y + (b ? frac(i + 1, i + N + 1) : 1 - frac(i + N + 1, i + 1))]); }
    if (d !== c) { const q = key(x, y + 1, 0); e.push(q); pt.set(q, [x + (d ? frac(i + N, i + N + 1) : 1 - frac(i + N + 1, i + N)), y + 1]); }
    if (a !== d) { const q = key(x, y, 1); e.push(q); pt.set(q, [x, y + (a ? frac(i, i + N) : 1 - frac(i + N, i))]); }
    if (e.length === 2) link(e[0], e[1]); else if (e.length === 4) { if (a) { link(e[0], e[1]); link(e[2], e[3]); } else { link(e[0], e[3]); link(e[1], e[2]); } }
  }
  let best = []; const seen = new Set();
  for (const s of E.keys()) { if (seen.has(s)) continue; const ring = []; let c = s, p = -1; while (!seen.has(c)) { seen.add(c); ring.push(pt.get(c)); const nx = E.get(c).find((q) => q !== p && !seen.has(q)); if (nx === undefined) break; p = c; c = nx; } if (ring.length > best.length) best = ring; }
  let P = best.map(([x, y]) => [-HALF + x * CELL, -HALF + y * CELL]);
  P = P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
  const o = [], n = P.length; for (let i = 0; i < n; i += 2) o.push([+P[i][0].toFixed(1), +P[i][1].toFixed(1)]);
  return o;
}

/** Trace les rivières ; block : relief artificiel (pistes) qui détourne l'eau. */
export function traceRivers(h, lakeId, lakes, floor, block, minKm2 = 3.2) {
  const s = new Float32Array(h), out = new Uint8Array(N * N), nn = N * N;
  for (let i = 0; i < nn; i++) {
    const x = i % N, y = (i / N) | 0; if (!x || !y || x === N - 1 || y === N - 1) out[i] = 1;
    if (lakeId[i]) s[i] = lakes[lakeId[i] - 1].level;
    else { const r = floor.ratio[i]; if (r < 1.1) s[i] += (3.4 * fbm(n2, px(i) / 620, pz(i) / 620, 3) + 2) * (1 - smooth(0.6, 1, r)) + 26 * smooth(0.72, 1.05, r) * smooth(0, 1, floor.ratio[i]) * 0.25; if (block[i]) s[i] += 45; }
  }
  const f = new Flow(N); f.route(s, out, 0); f.accumulate((CELL * CELL) / 1e6, INFLOWS.map(([x, z, a]) => [idx(x, z), a]));
  const { rec, area, order, count, fill } = f;
  for (let i = 0; i < nn; i++) if (!lakeId[i] && !block[i] && fill[i] > s[i] + 0.5) h[i] += fill[i] - s[i];
  // têtes de cours d'eau, les plus longues d'abord
  const hasUp = new Uint8Array(nn), L = new Float32Array(nn);
  for (let q = 0; q < count; q++) { const i = order[q]; if (rec[i] !== i) L[i] = L[rec[i]] + 1; if (area[i] > minKm2 && rec[i] !== i) hasUp[rec[i]] = 1; }
  const heads = []; for (let i = 0; i < nn; i++) if (area[i] > minKm2 && !hasUp[i]) heads.push(i); heads.sort((a, b) => L[b] - L[a]);
  const owner = new Int32Array(nn).fill(-1), segs = [];
  for (const hd of heads) {
    let c = hd, cur = []; const flush = (endKind, j) => { if (cur.length > 12) { const k = segs.length; segs.push({ cells: cur, end: endKind, join: j }); for (const q of cur) owner[q] = k; } cur = []; };
    for (;;) {
      if (lakeId[c]) { if (cur.length) { cur.push(c); flush('lake', lakeId[c]); } while (lakeId[c] && rec[c] !== c) c = rec[c]; if (owner[c] >= 0 || lakeId[c]) break; cur = [c]; if (rec[c] === c) break; c = rec[c]; continue; }
      if (owner[c] >= 0) { cur.push(c); flush('join', owner[c]); break; }
      cur.push(c); if (rec[c] === c) { flush('edge', -1); break; } c = rec[c];
    }
  }
  return { segs, area, flow: f };
}

/** Profils monotones, cascades, lits. */
export function buildRivers(h, tr, lakeId, lakes, log) {
  const { segs, area } = tr, rivers = [], falls = [];
  const names = RIVER_NAMES.others.slice(); let k = 0;
  for (const s of segs) {
    let P = s.cells.map((i) => [px(i), pz(i), area[i]]);
    // lissage du tracé en escalier
    for (let it = 0; it < 7; it++) P = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4, p[2]] : p));
    P = resample(P, 30); const n = P.length;
    let endY = -1e9;
    if (s.end === 'lake') endY = lakes[s.join - 1].level;
    if (s.end === 'join') { const r = rivers.find((q) => q.seg === s.join); if (r) { const q = nearestOnPath(r.P, P[n - 1][0], P[n - 1][1]); endY = lerp(r.y[q.i], r.y[q.i + 1], q.t); P[n - 1][0] = lerp(r.P[q.i][0], r.P[q.i + 1][0], q.t); P[n - 1][1] = lerp(r.P[q.i][1], r.P[q.i + 1][1], q.t); s.into = r; } }
    const y = P.map((p) => at(h, p[0], p[1]) - 1.2);
    const near = [idx(P[0][0], P[0][1])].flatMap((i) => [i, i - 1, i + 1, i - N, i + N, i - N - 1, i + N + 1, i - N + 1, i + N - 1, i - 2, i + 2, i - 2 * N, i + 2 * N]).find((i) => lakeId[i]);
    if (near !== undefined) y[0] = lakes[lakeId[near] - 1].level;
    for (let i = 1; i < n; i++) y[i] = Math.min(y[i], y[i - 1]);
    // adoucit les marches de l'enveloppe (moyenne avec l'enveloppe amont)
    const g = y.slice(); for (let it = 0; it < 6; it++) for (let i = 1; i < n - 1; i++) g[i] = Math.min(g[i], (g[i - 1] + 2 * g[i] + g[i + 1]) / 4);
    for (let i = 1; i < n; i++) y[i] = Math.max(Math.min(g[i], y[i - 1] - 0.004), endY); if (endY > -1e8) y[n - 1] = endY;
    const w = P.map((p) => clamp(3.1 * Math.pow(p[2], 0.46), 8, 64));
    // cascades : forte chute sur une courte distance
    for (let i = 3; i < n - 6; i++) {
      let b = 0, e = 0; for (let j = 3; j <= 8 && i + j < n - 1; j++) { const d = y[i] - y[i + j], sc = d - j * 30 * 0.28; if (d >= 45 && sc > b) { b = sc; e = j; } }
      if (!e) continue;
      while (e > 2 && y[i] - y[i + 1] < 6) { i++; e--; }
      const lo = y[i + e], top = y[i], dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], hd = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      if (top - lo < 40) continue;
      for (let j = i + 1; j <= i + e; j++) y[j] = lo; P[i].lip = true;
      falls.push({ x: P[i][0], z: P[i][1], top, bottom: lo, width: Math.max(9, w[i] * 1.1), heading: hd, river: rivers.length }); i += e + 12;
    }
    const lakeEnd = s.end === 'lake';
    let name; if (s.end === 'edge' && area[s.cells[s.cells.length - 1]] > 200) name = RIVER_NAMES.edge; else name = area[s.cells[s.cells.length - 1]] > 7 ? names[k++] : undefined;
    rivers.push({ id: `r${rivers.length}`, name: name || 'Torrent', seg: segs.indexOf(s), P, y, w, end: s.end, lakeEnd, area: area[s.cells[s.cells.length - 1]] });
  }
  log(`${rivers.length} rivières, ${falls.length} cascades`);
  return { rivers, falls };
}

/** Creuse les lits ; renvoie la distance au bord d'eau (m) et le niveau par texel. */
export function carveRivers(h, rivers, lakeId) {
  const dist = new Float32Array(N * N).fill(1e9);
  for (const r of [...rivers].reverse()) {
    sweepPath(r.P, 130, (i, d, s, t) => {
      const lip = r.P[s].lip, y = lip ? (t < 0.3 ? r.y[s] : r.y[s + 1]) : lerp(r.y[s], r.y[s + 1], t), w = pathAt([[r.w[s]], [r.w[s + 1]]], 0, t, 0) / 2;
      const e = d - w; dist[i] = Math.min(dist[i], e); if (lakeId[i]) return;
      const fall = r.P[s].lip || r.P[Math.max(0, s - 1)].lip || r.P[Math.max(0, s - 2)].lip; const steep = r.P[s].lip || r.P[Math.max(0, s - 1)].lip || r.P[Math.max(0, s - 2)].lip ? 3 : 6, bed = y - 1.5 - w * 0.05;
      if (e < 11) { h[i] = Math.min(Math.max(h[i], bed - 1), bed); if (h[i] > bed) h[i] = bed; } else {
        const lo = y + 0.9 * smooth(11, 30, e) - 0.4, hi = y + 0.6 + (e - 11) * (e < 34 ? 0.16 : 0) + (fall && r.y[s + 1] < r.y[Math.max(0, s - 2)] - 20 && !(lip && t < 0.3) ? Math.min(e, 78) * 0.22 + Math.max(0, e - 78) * 2.2 : Math.max(0, e - 34) * steep + (e > 34 ? 3.7 : 0));
        if (h[i] > hi) h[i] = hi; else if (h[i] < lo && e < 75) h[i] = lerp(lo, h[i], smooth(32, 75, e));
      }
    });
  }
  // une levée voisine ne doit jamais combler un autre lit
  for (const r of rivers) sweepPath(r.P, 44, (i, d, s, t) => {
    if (lakeId[i] || r.P[s].lip) return; const w = lerp(r.w[s], r.w[s + 1], t) / 2, bed = lerp(r.y[s], r.y[s + 1], t) - 1.5 - w * 0.05; if (d - w < 11 && h[i] > bed) h[i] = bed;
  });
  return dist;
}
