/**
 * Données pures du monde (node et navigateur) : relief, eau, surfaces, masques.
 * Les fichiers sont produits par tools/bake-world.mjs. Aucune requête n'alloue.
 */
import { detailTile, detailAt, DETAIL_N, OUTER_AMP } from './terrain/detail.js';
import { SegmentGrid } from './terrain/SegmentGrid.js';

const DEG = Math.PI / 180;
const pause = () => new Promise((r) => setTimeout(r, 0));

async function readBytes(name, fetchFn) {
  if (fetchFn) { const r = await fetchFn(name); return new Uint8Array(r?.arrayBuffer ? await r.arrayBuffer() : r); }
  if (typeof document === 'undefined') {
    const { readFile } = await import(/* @vite-ignore */ 'node:fs/promises');
    const dir = import.meta.url.replace(/src\/world\/[^/]*$/, 'public/world/'); // hors navigateur seulement
    return new Uint8Array(await readFile(new URL(dir + name)));
  }
  const r = await fetch(new URL(`world/${name}`, document.baseURI));
  if (!r.ok) throw new Error(`Données du monde introuvables : ${name} (${r.status})`);
  return new Uint8Array(await r.arrayBuffer());
}
/** Décompresse si le serveur n'a pas déjà retiré l'enveloppe gzip. */
async function gunzip(b) {
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
function decodeHeights(b, N, step) {
  const n = N * N, h = new Float32Array(n), row = new Int32Array(N);
  for (let y = 0, i = 0; y < N; y++) {
    let left = 0, diag = 0;
    for (let x = 0; x < N; x++, i++) {
      const z = b[i] | (b[n + i] << 8), d = (z >>> 1) ^ -(z & 1), up = row[x];
      const v = ((x && y ? left + up - diag : x ? left : up) + d) & 0xffff;
      diag = up; left = v; row[x] = v; h[i] = v * step;
    }
  }
  return h;
}

export class WorldData {
  static async load(fetchFn, onProgress = () => {}) {
    const meta = JSON.parse(new TextDecoder().decode(await readBytes('world.json', fetchFn))), F = meta.files;
    onProgress(0.1);
    const [hb, ob, mb] = await Promise.all([F.height, F.outer, F.masks].map(async (f) => gunzip(await readBytes(f, fetchFn))));
    onProgress(0.5); await pause();
    const w = new WorldData(meta);
    w.H = decodeHeights(hb, meta.res, F.heightStep); onProgress(0.65); await pause();
    w.O = decodeHeights(ob, F.outerRes, F.outerStep); onProgress(0.72); await pause();
    w._decodeMasks(mb); onProgress(0.85); await pause();
    w._finish(); onProgress(1);
    return w;
  }

  constructor(meta) {
    this.meta = meta; this.size = meta.size; this.seaLevel = meta.seaLevel || 0;
    this.N = meta.res; this.cell = meta.size / meta.res; this.half = meta.size / 2;
    this.ON = meta.files.outerRes; this.outerSize = meta.files.outerSize; this.ocell = this.outerSize / this.ON; this.ohalf = this.outerSize / 2;
    this.detail = detailTile();
    /** Revêtements ajoutés par les ouvrages, injectés après coup : (x, z) → bool. */ this.paved = null;
    this._q = { edge: 0, k: 0, t: 0 }; this._n = { x: 0, y: 0, z: 0 };
  }

  _decodeMasks(b) {
    const N = this.N, M = N / 2; let o = 0;
    const plane = (n, levels, write) => { const k = 255 / (levels - 1); for (let y = 0; y < n; y++) for (let x = 0, p = 0; x < n; x++, o++) { p = (p + b[o]) & 255; write(y * n + x, (p * k + 0.5) | 0); } };
    /** RGBA : forêt, neige, roche, cultures. */ this.splat = new Uint8Array(N * N * 4);
    /** RGBA 1024² : urbain, éboulis, grève, occlusion ambiante. */ this.splat2 = new Uint8Array(M * M * 4);
    /** Amplitude du micro-relief. */ this.amp = new Uint8Array(N * N);
    [16, 12, 12, 8].forEach((l, c) => plane(N, l, (i, v) => { this.splat[i * 4 + c] = v; }));
    plane(N, 12, (i, v) => { this.amp[i] = v; });
    plane(M, 32, (i, v) => { this.splat2[i * 4 + 3] = v; });
    [16, 12, 16].forEach((l, c) => plane(M, l, (i, v) => { this.splat2[i * 4 + c] = v; }));
  }

  _finish() {
    const { N, cell, half, H, amp, meta } = this;
    // plans de piste rigoureux (la quantification des fichiers est effacée)
    for (const f of meta.flats) {
      const a = f.heading * DEG, s = Math.sin(a), c = Math.cos(a), R = Math.hypot(f.half, Math.max(f.left, f.right));
      for (let z = Math.max(0, Math.floor((f.z - R + half) / cell)); z <= Math.min(N - 1, (f.z + R + half) / cell); z++) for (let x = Math.max(0, Math.floor((f.x - R + half) / cell)); x <= Math.min(N - 1, (f.x + R + half) / cell); x++) {
        const dx = x * cell - half - f.x, dz = z * cell - half - f.z, u = dx * s - dz * c, v = dx * c + dz * s;
        if (Math.abs(u) <= f.half + 0.01 && v >= -f.left - 0.01 && v <= f.right + 0.01) { H[z * N + x] = f.y + f.slope * u; amp[z * N + x] = 0; }
      }
    }
    // micro-relief continu avec le monde étendu
    const oa = OUTER_AMP * 255;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const e = Math.min(x, y, N - 1 - x, N - 1 - y); if (e < 30) { const t = e <= 4 ? 0 : (e - 4) / 26, i = y * N + x; amp[i] = (oa + (amp[i] - oa) * t) | 0; } else if (x < N - 31) x = Math.max(x, y < 30 || y > N - 31 ? x : N - 32); }
    // eau : lacs rasterisés (dilatés d'un texel), rivières indexées
    this.lakeId = new Uint8Array(N * N);
    meta.lakes.forEach((l, i) => this._fillLake(l.polygon, i + 1));
    this.rivers = new SegmentGrid(meta.rivers, this.size, 512, 6);
    this.roads = new SegmentGrid(meta.roads.map((r) => ({ points: r.points, width: r.width, kind: r.type === 'motorway' ? 2 : r.type === 'road' ? 1 : 0 })), this.size, 1024, 5);
    this.runways = meta.airports.flatMap((a) => a.runways.map((r) => ({ ...r, s: Math.sin(r.heading * DEG), c: Math.cos(r.heading * DEG), ap: a.apron })));
  }
  _fillLake(P, id) {
    const { N, cell, half, lakeId } = this, n = P.length; let z0 = 1e9, z1 = -1e9; for (const p of P) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    for (let y = Math.max(1, Math.floor((z0 + half) / cell)); y <= Math.min(N - 2, Math.ceil((z1 + half) / cell)); y++) {
      const Z = y * cell - half, X = [];
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; if ((a[1] <= Z) !== (b[1] <= Z)) X.push(a[0] + ((Z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
      X.sort((a, b) => a - b);
      for (let k = 0; k + 1 < X.length; k += 2) for (let x = Math.max(1, Math.floor((X[k] + half) / cell)); x <= Math.min(N - 2, Math.ceil((X[k + 1] + half) / cell)); x++) for (let d = -1; d <= 1; d++) lakeId[(y + d) * N + x] = id;
    }
  }

  /** Relief de base (sans micro-relief), interpolation Catmull-Rom. */
  baseHeightAt(x, z) {
    let g = this.H, N = this.N, u = (x + this.half) / this.cell, v = (z + this.half) / this.cell;
    if (!(u >= 2 && v >= 2 && u < N - 3 && v < N - 3)) {
      g = this.O; N = this.ON; u = (x + this.ohalf) / this.ocell; v = (z + this.ohalf) / this.ocell;
      u = u < 1 ? 1 : u > N - 3 ? N - 3 : u; v = v < 1 ? 1 : v > N - 3 ? N - 3 : v;
      if (u !== u || v !== v) return 0;
    }
    const xi = Math.floor(u), yi = Math.floor(v), t = u - xi, s = v - yi;
    const a0 = t * (-0.5 + t * (1 - 0.5 * t)), a1 = 1 + t * t * (-2.5 + 1.5 * t), a2 = t * (0.5 + t * (2 - 1.5 * t)), a3 = t * t * (-0.5 + 0.5 * t);
    const b0 = s * (-0.5 + s * (1 - 0.5 * s)), b1 = 1 + s * s * (-2.5 + 1.5 * s), b2 = s * (0.5 + s * (2 - 1.5 * s)), b3 = s * s * (-0.5 + 0.5 * s);
    const i = yi * N + xi, p = i - N, q = i + N, r = q + N;
    return b0 * (a0 * g[p - 1] + a1 * g[p] + a2 * g[p + 1] + a3 * g[p + 2]) + b1 * (a0 * g[i - 1] + a1 * g[i] + a2 * g[i + 1] + a3 * g[i + 2])
      + b2 * (a0 * g[q - 1] + a1 * g[q] + a2 * g[q + 1] + a3 * g[q + 2]) + b3 * (a0 * g[r - 1] + a1 * g[r] + a2 * g[r + 1] + a3 * g[r + 2]);
  }
  _byte(g, stride, ch, N, u, v) {
    u = u < 0 ? 0 : u > N - 1.001 ? N - 1.001 : u; v = v < 0 ? 0 : v > N - 1.001 ? N - 1.001 : v;
    const x = u | 0, y = v | 0, fx = u - x, fy = v - y, i = (y * N + x) * stride + ch, j = i + N * stride;
    return ((g[i] * (1 - fx) + g[i + stride] * fx) * (1 - fy) + (g[j] * (1 - fx) + g[j + stride] * fx) * fy) / 255;
  }
  /** Altitude du sol (eau exclue), identique au maillage proche. */
  heightAt(x, z) {
    const u = (x + this.half) / this.cell, v = (z + this.half) / this.cell, N = this.N;
    const a = u >= 2 && v >= 2 && u < N - 3 && v < N - 3 ? this._byte(this.amp, 1, 0, N, u, v) : OUTER_AMP, h = this.baseHeightAt(x, z);
    return a > 0.002 ? h + a * detailAt(this.detail, x, z) : h;
  }
  normalAt(x, z, out) {
    const e = 1.5, gx = (this.heightAt(x - e, z) - this.heightAt(x + e, z)) / (2 * e), gz = (this.heightAt(x, z - e) - this.heightAt(x, z + e)) / (2 * e), l = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
    out.x = gx * l; out.y = l; out.z = gz * l; return out;
  }
  /** 0 = plat, 1 = vertical (angle / 90°). */
  slopeAt(x, z) { return Math.acos(Math.min(1, this.normalAt(x, z, this._n).y)) / (Math.PI / 2); }

  /** Identifiant (index+1) du lac couvrant le point, 0 sinon. */
  lakeAt(x, z) {
    const u = Math.round((x + this.half) / this.cell), v = Math.round((z + this.half) / this.cell), N = this.N;
    return u < 0 || v < 0 || u >= N || v >= N ? 0 : this.lakeId[v * N + u];
  }
  waterHeightAt(x, z) {
    const l = this.lakeAt(x, z); let w = -Infinity;
    if (l) w = this.meta.lakes[l - 1].level;
    else {
      const q = this.rivers.query(x, z, this._q); if (!(q.edge < 3)) return -Infinity;
      const d = this.rivers.data, j = q.k * 12, ya = d[j + 4], yb = d[j + 5]; if (ya - yb > 25) return -Infinity;
      w = ya + (yb - ya) * q.t;
    }
    return this.heightAt(x, z) < w ? w : -Infinity;
  }
  /** Distance signée au bord de la route la plus proche (m, négative dessus ; 1e9 au-delà de ~5 m). */
  roadEdgeAt(x, z) { return this.roads.query(x, z, this._q).edge; }

  surfaceAt(x, z) {
    for (let i = 0; i < this.runways.length; i++) {
      const r = this.runways[i], dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > 4e6) continue;
      const u = dx * r.s - dz * r.c, v = dx * r.c + dz * r.s;
      if (Math.abs(u) <= r.length / 2 && Math.abs(v) <= r.width / 2) return r.surface;
      const ex = x - r.ap.x, ez = z - r.ap.z; if (Math.abs(ex * r.s - ez * r.c) <= r.ap.d / 2 && Math.abs(ex * r.c + ez * r.s) <= r.ap.w / 2) return 'asphalt';
    }
    if (this.paved?.(x, z)) return 'asphalt';
    if (this.waterHeightAt(x, z) > -Infinity) return 'water';
    if (this.roadEdgeAt(x, z) < 0) return 'asphalt';
    const N = this.N, u = (x + this.half) / this.cell, v = (z + this.half) / this.cell, m = this.splat;
    if (!(u >= 0 && v >= 0 && u < N - 1 && v < N - 1)) { const h = this.heightAt(x, z); return h > this.meta.snowLine + 100 ? 'snow' : this.slopeAt(x, z) > 0.45 ? 'rock' : 'grass'; }
    if (this._byte(m, 4, 0, N, u, v) > 0.45) return 'forest';
    const rock = this._byte(m, 4, 2, N, u, v), snow = this._byte(m, 4, 1, N, u, v);
    if (snow > 0.5 && snow > rock * 0.7) return 'snow'; if (rock > 0.5) return 'rock';
    const M = N / 2, u2 = u / 2 - 0.25, v2 = v / 2 - 0.25;
    if (this._byte(this.splat2, 4, 1, M, u2, v2) > 0.5 || this._byte(this.splat2, 4, 2, M, u2, v2) > 0.55) return 'gravel';
    return this._byte(m, 4, 3, N, u, v) > 0.75 ? 'dirt' : 'grass';
  }
  maskAt(x, z, out) {
    const N = this.N, u = (x + this.half) / this.cell, v = (z + this.half) / this.cell, m = this.splat;
    if (!(u >= 0 && v >= 0 && u < N - 1 && v < N - 1)) {
      const h = this.heightAt(x, z), s = this.slopeAt(x, z);
      out.snow = Math.max(0, Math.min(1, (h - this.meta.snowLine) / 300)); out.rock = Math.max(0, Math.min(1, (s - 0.42) * 6)); out.urban = 0; out.road = 0; out.field = 0; out.scree = 0; out.shore = 0;
      out.forest = h < this.meta.treeLine ? Math.max(0, 1 - out.rock) * Math.min(1, s * 6) : 0;
    } else {
      out.forest = this._byte(m, 4, 0, N, u, v); out.snow = this._byte(m, 4, 1, N, u, v); out.rock = this._byte(m, 4, 2, N, u, v); out.field = this._byte(m, 4, 3, N, u, v);
      const M = N / 2, u2 = u / 2 - 0.25, v2 = v / 2 - 0.25;
      out.urban = this._byte(this.splat2, 4, 0, M, u2, v2); out.scree = this._byte(this.splat2, 4, 1, M, u2, v2); out.shore = this._byte(this.splat2, 4, 2, M, u2, v2);
      out.road = Math.max(0, Math.min(1, 0.5 - this.roadEdgeAt(x, z)));
    }
    out.grass = Math.max(0, 1 - out.forest - out.snow - out.rock - out.scree);
    return out;
  }
}
export { DETAIL_N };
