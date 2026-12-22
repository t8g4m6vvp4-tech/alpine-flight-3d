/** Géométries d'eau, construites une fois : lacs triangulés, rubans de rivière, nappes de cascade. */
import * as THREE from 'three';

/** Un seul maillage : aFlow = vitesse xz (m/s) + demi-largeur (0 pour un lac), aBank = position transversale normalisée, abscisse curviligne. */
export function buildWaterGeometry(meta) {
  const pos = [], flow = [], bank = [], idx = [];
  for (const l of meta.lakes) {
    const P = l.polygon, n = P.length, area = P.reduce((s, p, i) => { const q = P[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1;
    // débord sous la rive : le trait de côte exact vient de la profondeur
    const O = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], k = (sg * 26) / (Math.hypot(dx, dz) || 1); return new THREE.Vector2(p[0] + dz * k, p[1] - dx * k); });
    const base = pos.length / 3; for (const p of O) { pos.push(p.x, l.level, p.y); flow.push(0, 0, 0); bank.push(0, 0); }
    for (const f of THREE.ShapeUtils.triangulateShape(O, [])) idx.push(base + f[0], base + f[1], base + f[2]);
  }
  for (const r of meta.rivers) {
    const P = r.points, n = P.length; let prev = -1, along = (r.points[0][0] * 7.3) % 97;
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], p = P[i], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, hw = p[3] / 2 + 9;
      const slope = Math.max(0, (a[1] - b[1]) / L), v = Math.min(9, 0.9 + Math.sqrt(slope) * 13), base = pos.length / 3;
      for (const s of [-1, 1]) { pos.push(p[0] - (s * dz * hw) / L, p[1], p[2] + (s * dx * hw) / L); flow.push((dx / L) * v, (dz / L) * v, p[3] / 2); bank.push((s * hw) / (p[3] / 2), along); }
      if (i < n - 1) along += Math.hypot(P[i + 1][0] - p[0], P[i + 1][2] - p[2]);
      if (prev >= 0 && !(P[i - 1][1] - p[1] > 14 && P[i - 1][1] - p[1] > 0.5 * Math.hypot(p[0] - P[i - 1][0], p[2] - P[i - 1][2]))) idx.push(prev, prev + 1, base, base, prev + 1, base + 1);
      prev = base;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3)); g.setAttribute('aBank', new THREE.Float32BufferAttribute(bank, 2)); g.setIndex(idx); return g;
}

/** Nappes de cascade épousant la falaise, et liste des nuages d'embruns. */
export function buildFalls(world) {
  const pos = [], uv = [], info = [], idx = [], spray = [], N = 14, W = 4;
  for (const f of world.meta.waterfalls) {
    const a = (f.heading * Math.PI) / 180, sx = Math.sin(a), sz = -Math.cos(a), H = f.top - f.bottom, base = pos.length / 3, sec = []; let d = -5, last = f.top + 0.15;
    // profil : la lame suit le relief dès qu'il dépasse la trajectoire de chute
    let out = 0; while (out < 90 && world.heightAt(f.x + sx * out, f.z + sz * out) > f.bottom + 2) out += 2; out = Math.max(9, out + 3);
    for (let i = 0; i <= N; i++) { const t = i / N; d = -5 + (out + 5) * Math.pow(t, 0.62); const free = t < 0.08 ? f.top + 0.15 : f.top - H * Math.pow((t - 0.08) / 0.92, 1.35); let g = -1e9; for (const s of [-0.4, 0, 0.4]) g = Math.max(g, world.heightAt(f.x + sx * d - sz * s * f.width, f.z + sz * d + sx * s * f.width)); last = Math.min(last, Math.max(free, Math.min(g + 0.9, f.top + 0.4))); sec.push([d, last]); }
    let len = 0;
    sec.forEach(([dd, y], i) => { if (i) len += Math.hypot(dd - sec[i - 1][0], y - sec[i - 1][1]); const w = f.width * (0.5 + 0.22 * (i / N)); for (let k = 0; k <= W; k++) { const c = k / W * 2 - 1, bow = (1 - c * c) * 1.6 * Math.min(1, i / 3); pos.push(f.x + sx * (dd + bow) - sz * c * w, y, f.z + sz * (dd + bow) + sx * c * w); uv.push(c, len); info.push(i / N, f.width, (f.x * 0.013 + f.z * 0.007) % 1); } });
    for (let i = 0; i < N; i++) for (let k = 0; k < W; k++) { const p = base + i * (W + 1) + k, q = p + W + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    const n = Math.min(12, 6 + Math.round(H / 16)); for (let i = 0; i < n; i++) { const r = i / n; spray.push(f.x + sx * (out + 2 + 10 * r), f.bottom + 1 + (i % 3) * 0.05 * H, f.z + sz * (out + 2 + 10 * r), 5 + f.width * 0.5 + H * 0.09 + 6 * r, r, H); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx);
  const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); q.setIndex([0, 1, 2, 2, 1, 3]);
  const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(spray), 6); q.setAttribute('aPos', new THREE.InterleavedBufferAttribute(ib, 4, 0)); q.setAttribute('aSeed', new THREE.InterleavedBufferAttribute(ib, 2, 4)); q.instanceCount = spray.length / 6;
  return { sheet: g, spray: q };
}

/** Normales de vagues périodiques (somme de houles entières) : rg pente, b hauteur, a bruit d'écume. */
export function waveTexture(aniso) {
  const N = 256, o = new Uint8Array(N * N * 4), h = new Float32Array(N * N), W = []; let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const k = 2 + Math.floor(20 * r() * r() * 1.4), a = (r() * 2 - 1) * 2.4, x = Math.round(k * Math.cos(a)), y = Math.round(k * Math.sin(a)); W.push([x, y, r() * 6.283, 1 / (1.2 + Math.hypot(x, y))]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (const w of W) { const p = Math.sin(((w[0] * x + w[1] * y) / N) * 6.28318 + w[2]); v += w[3] * (1 - Math.abs(p) * 1.1 + 0.3 * p); } h[y * N + x] = v; }
  const M = N - 1; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const j = (y * N + x) * 4, q = (a, b) => h[((y + b) & M) * N + ((x + a) & M)], c = (v) => Math.max(0, Math.min(255, 128 + v * 170)); o[j] = c(q(-1, 0) - q(1, 0)); o[j + 1] = c(q(0, -1) - q(0, 1)); o[j + 2] = Math.max(0, Math.min(255, 128 + q(0, 0) * 45)); o[j + 3] = Math.max(0, Math.min(255, 128 + 70 * (q(71, 13) - q(29, 133)))); }
  const t = new THREE.DataTexture(o, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
