/** Nappes de sol (pistes, voies, rues) : rubans posés sur le relief, marquage calculé par le matériau `sols`. */
export class Paint {
  constructor(ox, oy, oz) { this.o = [ox, oy, oz]; this.pos = []; this.g = []; this.k = []; this.nor = []; this.idx = []; }
  get empty() { return !this.idx.length; }
  #v(x, y, z, u, v, W, LL, K, n) { this.pos.push(x - this.o[0], y - this.o[1], z - this.o[2]); this.g.push(u, v, W, LL); this.k.push(K[0], K[1] || 0, K[2] || 0, K[3] || 0); this.nor.push(n[0], n[1], n[2]); return this.pos.length / 3 - 1; }
  /**
   * Ruban de demi-largeur W le long de pts [[x,z]...] ; height(x,z) donne le sol, `lift` la garde.
   * across : nombre de bandes en largeur (adhérence au relief).
   */
  strip(pts, W, K, height, lift = 0.03, across = 1, margin = 0.3) {
    let LL = 0; for (let i = 1; i < pts.length; i++) LL += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let u = -LL / 2, prev = null; const X = W + margin;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], p = pts[i]; if (i) u += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, row = [];
      const e = i === 0 ? -margin : i === pts.length - 1 ? margin : 0, cx = p[0] + dx * e, cz = p[1] + dz * e, sl = (height(cx + dx, cz + dz) - height(cx - dx, cz - dz)) / 2, n = [-sl * dx, 1, -sl * dz], q = Math.hypot(...n); n[0] /= q; n[1] /= q; n[2] /= q;
      for (let j = 0; j <= across; j++) { const v = -X + (2 * X * j) / across, x = cx - dz * v, z = cz + dx * v; row.push(this.#v(x, height(x, z) + lift, z, u + e, v, W, LL, K, n)); }
      if (prev) for (let j = 0; j < across; j++) this.idx.push(prev[j], prev[j + 1], row[j + 1], prev[j], row[j + 1], row[j]);
      prev = row;
    }
  }
  disc(x, z, r, K, height, lift = 0.05, n = 20) {
    const c = this.#v(x, height(x, z) + lift, z, 0, 0, r, 0, K, [0, 1, 0]), R = r + 0.4; let first, prev;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28318, X = Math.cos(a) * R, Z = Math.sin(a) * R, q = this.#v(x + X, height(x + X, z + Z) + lift, z + Z, X, Z, r, 0, K, [0, 1, 0]); if (i) this.idx.push(c, q, prev); else first = q; prev = q; }
    this.idx.push(c, first, prev);
  }
  finish() {
    let r = 0; const P = this.pos; for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i], P[i + 1], P[i + 2]));
    return { origin: this.o, center: [0, 0, 0], radius: r, triangles: this.idx.length / 3, position: new Float32Array(P), aG: new Float32Array(this.g), aK: new Float32Array(this.k), normal: new Float32Array(this.nor), index: P.length / 3 < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx) };
  }
}
