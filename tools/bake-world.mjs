/**
 * Cuisson déterministe du monde → public/world/.
 * Usage : node tools/bake-world.mjs [--cache fichier] [--preview dossier]
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import v8 from 'node:v8';
import { buildRelief } from './bake/relief.mjs';
import { placeLakes, lakePolygon, traceRivers, buildRivers, carveRivers } from './bake/hydro.mjs';
import { placeAirports, placeTowns, terraceTowns, flatten, flatRect, rectDist } from './bake/sites.mjs';
import { placeBridges, buildRoads, gradeRoads } from './bake/roads.mjs';
import { ambientOcclusion, buildMasks, SNOW_LINE, TREE_LINE } from './bake/masks.mjs';
import { encodeHeights, encodeMasks, encodeJPEG } from './bake/encode.mjs';
import { writePNG, hillshade } from './bake/preview.mjs';
import { drawMinimap } from './bake/minimap.mjs';
import { writeReadme } from './bake/readme.mjs';
import { densify, lerp, smooth, bicubic } from './bake/util.mjs';
import { at, px, pz, toWorld, idx } from './bake/field.mjs';
import { SIZE, RES as N, CELL, OUT_RES, OUT_SIZE, LAKES, PEAKS } from './bake/layout.mjs';

const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; };
const OUT = join(fileURLToPath(new URL('.', import.meta.url)), '../public/world'); mkdirSync(OUT, { recursive: true });
const t0 = Date.now(), log = (m) => process.stdout.write(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)} s] ${m}\n`);
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r4 = (v) => Math.round(v * 1e4) / 1e4;

const cache = opt('cache');
const R = cache && existsSync(cache) ? v8.deserialize(readFileSync(cache)) : buildRelief(log);
if (cache && !existsSync(cache)) writeFileSync(cache, v8.serialize(R));
const { h, outer, scree, floor, canyonMask, canyons } = R;

const { id: lakeId, lakes } = placeLakes(h); log('lacs : ' + lakes.map((l) => `${l.name} ${l.level} m ${(l.cells * 4e-4).toFixed(2)} km²`).join(', '));
lakes.forEach((l) => { const d = LAKES.find((q) => q.id === l.id); if (d) { l.path = densify(d.axis, 60).map(([x, z]) => [x, z, l.level]); l.bridge = d.bridge; l.bridgeName = d.bridgeName; } });
const sites = placeAirports(h, lakeId, canyons, log), flats = sites.map(flatRect); flatten(h, flats);
const block = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) for (const f of flats) if (Math.abs(px(i) - f.x) < f.half + 300 && Math.abs(pz(i) - f.z) < f.half + 300 && rectDist(f, px(i), pz(i))[0] < 70) block[i] = 1;
const tr = traceRivers(h, lakeId, lakes, floor, block), { rivers, falls } = buildRivers(h, tr, lakeId, lakes, log);
const riverDist = carveRivers(h, rivers, lakeId);
const airports = sites.map(({ A, R: r }) => { const ap = A.apron, [ax, az] = toWorld(ap.along || 0, ap.off, r.x, r.z, r.heading), a = Math.round(r.heading / 10) % 36 || 36, b = (a + 18) % 36 || 36, p2 = (v) => String(v).padStart(2, '0');
  return { id: A.id, name: A.name, icao: A.icao, type: A.type, x: r1(r.x), z: r1(r.z), elevation: r1(r.y), along: ap.along, runways: [{ id: `${p2(a)}/${p2(b)}`, x: r2(r.x), y: r.y, z: r2(r.z), heading: r2(r.heading), length: r.length, width: r.width, surface: A.surface, slope: r4(r.slope) }], apron: { x: r1(ax), z: r1(az), heading: r2(r.heading), w: ap.w, d: ap.d } }; });
// les valeurs publiées (arrondies) font foi : on replanit à l'identique
flats.forEach((f, i) => { const r = airports[i].runways[0]; Object.assign(f, { x: r.x, z: r.z, heading: r.heading, y: r.y, slope: r.slope }); }); flatten(h, flats, true);
const runways = airports.map((a) => a.runways[0]);
const towns = placeTowns(h, { lakeId, riverDist, flats, runways, canyons, rivers }, log); terraceTowns(h, towns, lakeId, riverDist, flats);
const bridges = placeBridges(h, canyons, lakes, lakeId, rivers, log);
const { roads, minor } = buildRoads(h, { lakeId, riverDist, canyonMask, flats, towns, bridges, airports, runways, rivers, falls, viaducts: 0 }, log);
const roadDist = gradeRoads(h, roads, { riverDist, flats, lakeId, canyonMask }); log('routes terrassées');
// raccord final avec le monde étendu : aucune marche au bord de la carte
for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0, e = Math.min(x, y, N - 1 - x, N - 1 - y) * CELL; if (e < 260) h[i] = lerp(bicubic(outer, OUT_RES, (px(i) + OUT_SIZE / 2) / (OUT_SIZE / OUT_RES), (pz(i) + OUT_SIZE / 2) / (OUT_SIZE / OUT_RES)), h[i], smooth(60, 260, e)); }
const allBridges = [...bridges, ...minor].map((b, i) => {
  // tirant d'air mesuré sur le relief final
  const L = Math.hypot(b.b[0] - b.a[0], b.b[2] - b.a[2]); let low = 1e9;
  for (let e = 0.1; e <= 0.9; e += 10 / L) { const x = b.a[0] + (b.b[0] - b.a[0]) * e, z = b.a[2] + (b.b[2] - b.a[2]) * e, k = idx(x, z); let g = at(h, x, z); if (lakeId[k]) g = Math.max(g, lakes[lakeId[k] - 1].level); else if (riverDist[k] < 12) g += 1.8; low = Math.min(low, g - (b.a[1] + (b.b[1] - b.a[1]) * e)); }
  return { id: `b${i}`, name: b.name, type: b.type, a: b.a.map(r1), b: b.b.map(r1), width: b.width, clearance: r1(-low - (b.type === 'road' ? 1.2 : 4)) };
});
log('ponts > 25 m : ' + allBridges.filter((b) => b.clearance >= 25).map((b) => `${b.name} ${b.clearance}`).join(', '));
const ao = ambientOcclusion(h), masks = buildMasks(h, { lakeId, riverDist, roadDist, scree, canyonMask, flats, towns, runways, floor, area: tr.area }); log('masques');

const peaks = []; { const c = []; for (let y = 60; y < N - 60; y++) for (let x = 60; x < N - 60; x++) { const i = y * N + x, v = h[i]; if (v < 1700) continue; let top = true; for (let b = -12; b <= 12 && top; b += 1) for (let a = -12; a <= 12; a += 1) if (h[i + b * N + a] > v) { top = false; break; } if (top) c.push(i); } c.sort((a, b) => h[b] - h[a]); for (const i of c) { if (peaks.length >= PEAKS.length) break; if (peaks.every((p) => Math.hypot(p.x - px(i), p.z - pz(i)) > 2600)) peaks.push({ name: PEAKS[peaks.length], x: px(i), y: r1(h[i]), z: pz(i) }); } }
let mn = 1e9, mx = 0; for (const v of h) { if (v < mn) mn = v; if (v > mx) mx = v; }
const meta = {
  size: SIZE, res: N, minHeight: r1(mn), maxHeight: r1(mx), snowLine: SNOW_LINE, treeLine: TREE_LINE, seaLevel: 0,
  files: { height: 'height.bin.gz', heightStep: 0.1, outer: 'outer.bin.gz', outerRes: OUT_RES, outerSize: OUT_SIZE, outerStep: 0.25, masks: 'masks.bin.gz', minimap: 'minimap.jpg' },
  flats: flats.map((f) => ({ x: f.x, z: f.z, heading: f.heading, half: f.half, left: f.left, right: f.right, y: f.y, slope: f.slope })),
  airports: airports.map(({ along, ...a }) => a),
  lakes: lakes.map((l, i) => { const polygon = lakePolygon(h, lakeId, i + 1, l.level); let a = 0, cx = 0, cz = 0; polygon.forEach((p, k) => { const q = polygon[(k + 1) % polygon.length], c = p[0] * q[1] - q[0] * p[1]; a += c; cx += (p[0] + q[0]) * c; cz += (p[1] + q[1]) * c; }); cx /= 3 * a; cz /= 3 * a; return { id: l.id, name: l.name, level: l.level, x: r1(cx), z: r1(cz), radius: Math.round(Math.max(...polygon.map((p) => Math.hypot(p[0] - cx, p[1] - cz)))), polygon }; }),
  rivers: rivers.map((r) => ({ id: r.id, name: r.name, points: r.P.map((p, i) => [r1(p[0]), r2(r.y[i]), r1(p[1]), r1(r.w[i])]) })),
  waterfalls: falls.map((f) => ({ x: r1(f.x), z: r1(f.z), top: r1(f.top), bottom: r1(f.bottom), width: r1(f.width), heading: r1(f.heading), river: `r${f.river}` })),
  towns: towns.map((t) => ({ ...t, x: r1(t.x), z: r1(t.z) })),
  roads: roads.map((r, i) => ({ id: `w${i}`, type: r.type, width: r.width, points: r.P.map((p) => [r1(p[0]), r1(at(h, p[0], p[2])), r1(p[2])]) })),
  bridges: allBridges, canyons: canyons.map((c) => ({ id: c.id, name: c.name, width: c.width, points: c.path.filter((_, i) => i % 2 === 0).map((p) => [r1(p[0]), r1(p[2]), r1(p[1])]) })), peaks,
};
const files = {
  'height.bin.gz': encodeHeights(h, N, 0.1), 'outer.bin.gz': encodeHeights(outer, OUT_RES, 0.25),
  'masks.bin.gz': encodeMasks([{ data: masks.forest, N, levels: 16 }, { data: masks.snow, N, levels: 12 }, { data: masks.rock, N, levels: 12 }, { data: masks.field, N, levels: 8 }, { data: masks.amp, N, levels: 12 }, { data: ao, N: N / 2, levels: 32 }, { data: masks.urban, N, levels: 16, stride: 2 }, { data: masks.scree, N, levels: 12, stride: 2 }, { data: masks.shore, N, levels: 16, stride: 2 }]),
  'world.json': Buffer.from(JSON.stringify(meta)), 'minimap.jpg': encodeJPEG(drawMinimap({ h, masks, lakeId, riverDist, ao, meta }), 1024, 1024, 88),
};
let total = 0; for (const k in files) { writeFileSync(join(OUT, k), files[k]); total += files[k].length; log(`${k} ${(files[k].length / 1048576).toFixed(2)} Mo`); }
writeFileSync(join(OUT, 'README.md'), writeReadme(meta)); log(`total ${(total / 1048576).toFixed(2)} Mo`);
const pv = opt('preview');
if (pv) { mkdirSync(pv, { recursive: true }); writePNG(join(pv, 'relief.png'), hillshade(h, N, CELL, 2048, (i, c) => { const f = masks.forest[i] / 255, r = masks.rock[i] / 255, s = masks.snow[i] / 255; let k = [125, 150, 85]; const m = (q, t) => { k = k.map((v, j) => v + (q[j] - v) * t); }; m([190, 180, 95], masks.field[i] / 255); m([150, 145, 138], Math.max(r, masks.scree[i] / 255)); m([45, 75, 40], f); m([250, 252, 255], s); m([200, 90, 80], masks.urban[i] / 255); if (roadDist[i] < 8) k = [30, 30, 30]; if (lakeId[i] || riverDist[i] < 5) k = [40, 110, 170]; return k; }), 2048, 2048); }
log('terminé');
