/**
 * Emprises sans végétation, déduites des obstacles réellement posés : bâtiments, pylônes, tranchée des lignes
 * et des remontées, rues. declare(x, z, r) reçoit des disques ; données pures (node et navigateur).
 */
const MARGIN = 2.2, TREE_TOP = 30;

export function clearings(world, colliders, towns, declare) {
  const seen = new Set();
  /** Disque aimanté à une maille : les câbles parallèles et les rues qui se croisent ne se répètent pas. */
  const strip = (x, z, r, cell) => { const k = `${cell}:${Math.round(x / cell)},${Math.round(z / cell)}`; if (!seen.has(k)) { seen.add(k); declare(x, z, r); } };
  for (const o of colliders.items) {
    if (o.type === 'box' && (o.kind === 'building' || o.kind === 'pole')) {
      const g = world.heightAt(o.x, o.z); if (o.minY > g + (o.kind === 'pole' ? 4 : 10)) continue; // bras, ponts, étages
      const long = Math.max(o.hx, o.hz), wide = Math.min(o.hx, o.hz), n = Math.ceil(long / Math.max(wide, 1)), r = Math.hypot(wide, long / n) + MARGIN, ax = o.hx >= o.hz;
      for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n * 2 - 1) * long; declare(o.x + t * (ax ? o.c : o.s), o.z + t * (ax ? -o.s : o.c), r); }
    } else if (o.type === 'capsule' && o.kind === 'cable') {
      const L = Math.hypot(o.bx - o.ax, o.bz - o.az), n = Math.max(1, Math.ceil(L / 9));
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = o.ax + (o.bx - o.ax) * t, z = o.az + (o.bz - o.az) * t; if (o.ay + (o.by - o.ay) * t - world.heightAt(x, z) < TREE_TOP) strip(x, z, 6.5, 7); }
    }
  }
  for (const t of towns) for (const s of t.streets) for (let i = 1; i < s.pts.length; i++) {
    const [ax, az] = s.pts[i - 1], [bx, bz] = s.pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5)); for (let k = 0; k < n; k++) strip(ax + (bx - ax) * k / n, az + (bz - az) * k / n, s.w + 1, 4);
  }
}
