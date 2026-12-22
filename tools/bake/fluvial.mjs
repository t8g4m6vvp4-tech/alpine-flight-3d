/** Évolution du relief par la loi de puissance fluviale (schéma implicite de Braun & Willett) + versants limités par la pente critique. */
import { Heap, rng } from './util.mjs';
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1], DD = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2];

/** Inondation prioritaire (Barnes) : ordre aval→amont, récepteur de chaque cellule, surface comblée. */
export class Flow {
  constructor(N) {
    this.N = N; const n = N * N;
    this.order = new Int32Array(n); this.rec = new Int32Array(n); this.len = new Float32Array(n);
    this.fill = new Float32Array(n); this.area = new Float32Array(n); this.state = new Uint8Array(n); this.queue = new Int32Array(n);
    this.heap = new Heap(n >> 2);
  }
  /** outlet[i]!=0 : exutoire. jitter : perturbation stochastique qui casse l'anisotropie de la grille. */
  route(h, outlet, jitter = 0, rand = Math.random, eps = 1e-3) {
    const { N, order, rec, len, fill, state, queue, heap } = this, n = N * N;
    state.fill(0); heap.n = 0; let cnt = 0;
    for (let i = 0; i < n; i++) if (outlet[i]) { fill[i] = h[i]; rec[i] = i; len[i] = 1; state[i] = 1; heap.push(h[i], i); }
    let qh = 0, qt = 0;
    while (qh < qt || heap.n) {
      let c;
      if (qh < qt && !(heap.n && heap.k[0] <= fill[queue[qh]])) c = queue[qh++]; else c = heap.pop();
      if (qh === qt) qh = qt = 0;
      order[cnt++] = c; state[c] = 2;
      const x = c % N, y = (c / N) | 0, fc = fill[c];
      // récepteur : plus forte pente parmi les voisins déjà traités
      if (!outlet[c]) {
        let best = 0, br = -1, bl = 1;
        for (let k = 0; k < 8; k++) {
          const xx = x + DX[k], yy = y + DY[k]; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
          const j = yy * N + xx; if (state[j] !== 2 || fill[j] >= fc) continue;
          let s = (fc - fill[j]) / DD[k]; if (jitter) s *= 1 + jitter * (rand() - 0.5);
          if (s > best) { best = s; br = j; bl = DD[k]; }
        }
        if (br >= 0) { rec[c] = br; len[c] = bl; }
      }
      for (let k = 0; k < 8; k++) {
        const xx = x + DX[k], yy = y + DY[k]; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
        const j = yy * N + xx; if (state[j]) continue;
        state[j] = 1; rec[j] = c; len[j] = DD[k];
        if (h[j] <= fc) { fill[j] = fc + eps; queue[qt++] = j; } else { fill[j] = h[j]; heap.push(h[j], j); }
      }
    }
    this.count = cnt;
  }
  accumulate(cellArea, extra) {
    const { order, rec, area } = this;
    area.fill(cellArea); if (extra) for (const [i, a] of extra) area[i] += a;
    for (let q = this.count - 1; q >= 0; q--) { const i = order[q], r = rec[i]; if (r !== i) area[r] += area[i]; }
  }
}

/**
 * @param {object} o h, N, dx, uplift (m/pas), K (facteur d'érosion par cellule), Sc (pente critique par cellule), fixed (Uint8), iters, m
 */
export function fluvial({ h, N, dx, uplift, K, Sc, fixed, iters, seed, m = 0.45, a0 = 9e4, jitter = 0.7, extra }) {
  const f = new Flow(N), rand = rng(seed), ca = dx * dx;
  for (let it = 0; it < iters; it++) {
    f.route(h, fixed, jitter, rand); f.accumulate(ca, extra);
    const { order, rec, len, area, count } = f;
    for (let q = 0; q < count; q++) {
      const i = order[q]; if (fixed[i]) continue;
      const r = rec[i], L = len[i] * dx, a = area[i], F = (K[i] * Math.pow(a, m) * (a / (a + a0))) / L;
      let v = (h[i] + uplift[i] + F * h[r]) / (1 + F);
      const lim = h[r] + Sc[i] * L; if (v > lim) v = lim;
      h[i] = v;
    }
  }
  f.route(h, fixed, 0); f.accumulate(ca, extra);
  return f;
}
