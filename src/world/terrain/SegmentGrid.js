/**
 * Index spatial de segments (routes, rivières) : chaque cellule contient jusqu'à 4 segments.
 * Sert aux requêtes CPU et, pour les routes, de texture au shader du terrain.
 */
export class SegmentGrid {
  /** @param lines [{ points:[[x,y,z,w?]], width?, kind }], n : cellules par côté, margin : m autour du bord. */
  constructor(lines, size, n, margin) {
    this.n = n; this.half = size / 2; this.cell = size / n;
    this.ids = new Uint16Array(n * n * 4);
    let c = 0; for (const l of lines) c += l.points.length - 1;
    this.count = c;
    /** Par segment : ax, az, bx, bz, ay, by, wa, wb, longueur cumulée, genre, ligne, rang. */
    this.data = new Float32Array((c + 1) * 12);
    const d = new Float32Array(n * n * 4).fill(1e9);
    let k = 1;
    lines.forEach((l, li) => {
      let acc = 0;
      for (let i = 0; i + 1 < l.points.length; i++, k++) {
        const a = l.points[i], b = l.points[i + 1], wa = l.width ?? a[3], wb = l.width ?? b[3];
        this.data.set([a[0], a[2], b[0], b[2], a[1], b[1], wa, wb, acc, l.kind || 0, li, i], k * 12);
        acc += Math.hypot(b[0] - a[0], b[2] - a[2]);
        this.#insert(k, a[0], a[2], b[0], b[2], Math.max(wa, wb) / 2 + margin, d);
      }
    });
  }
  #insert(k, ax, az, bx, bz, r, dist) {
    const { n, cell, half, ids } = this, R = r + cell * 0.7072, ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-6;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - r + half) / cell)), x1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + r + half) / cell));
    const z0 = Math.max(0, Math.floor((Math.min(az, bz) - r + half) / cell)), z1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + r + half) / cell));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const cx = (x + 0.5) * cell - half, cz = (z + 0.5) * cell - half, t = Math.max(0, Math.min(1, ((cx - ax) * ex + (cz - az) * ez) / L2)), d = Math.hypot(ax + ex * t - cx, az + ez * t - cz);
      if (d > R) continue;
      // conserve les 4 plus proches du centre
      const o = (z * n + x) * 4; let w = 0; for (let i = 1; i < 4; i++) if (dist[o + i] > dist[o + w]) w = i;
      if (d < dist[o + w]) { dist[o + w] = d; ids[o + w] = k; }
    }
  }
  /** Segment le plus proche relativement à sa largeur ; remplit out = { edge, t, k } (edge : distance au bord, <0 dedans). */
  query(x, z, out) {
    const { n, cell, half, ids, data } = this; out.edge = 1e9; out.k = 0;
    const cx = Math.floor((x + half) / cell), cz = Math.floor((z + half) / cell); if (cx < 0 || cz < 0 || cx >= n || cz >= n) return out;
    const o = (cz * n + cx) * 4;
    for (let i = 0; i < 4; i++) {
      const k = ids[o + i]; if (!k) continue; const j = k * 12, ax = data[j], az = data[j + 1], ex = data[j + 2] - ax, ez = data[j + 3] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-6))), dx = ax + ex * t - x, dz = az + ez * t - z;
      const e = Math.sqrt(dx * dx + dz * dz) - (data[j + 6] + (data[j + 7] - data[j + 6]) * t) / 2;
      if (e < out.edge) { out.edge = e; out.k = k; out.t = t; }
    }
    return out;
  }
}
