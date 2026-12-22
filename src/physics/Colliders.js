/**
 * Obstacles statiques dans une grille spatiale (XZ).
 *  addBox({x,y,z,hx,hy,hz,yaw,kind}) : centre, demi-dimensions, yaw = rotation autour de +Y (rad, convention three).
 *  addCapsule({a:[x,y,z], b:[x,y,z], r, kind})
 *  query(pos, radius, cb) : cb(collider) pour chaque obstacle dont l'enveloppe est à portée (rendre true arrête).
 *  sweep(p0, p1, r) : première rencontre d'une sphère balayée → { t, point, normal, collider, kind } ou null.
 *  topAt(x, z, y) : altitude du dessus de boîte le plus haut sous y (pont, toit), sinon -Infinity.
 * L'objet rendu par sweep est RÉUTILISÉ : copier ce que l'on veut garder.
 */
const CELL = 96, OFF = 4096;
const key = (i, j) => (i + OFF) * 8192 + (j + OFF);

export class Colliders {
  constructor() {
    this._hit = { t: 1, point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 }, collider: null, kind: '' };
    this.clear();
  }

  clear() { this.items = []; this.cells = new Map(); this._stamp = 0; }
  get size() { return this.items.length; }

  addBox(o) {
    const yaw = o.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
    const ex = Math.abs(c) * o.hx + Math.abs(s) * o.hz, ez = Math.abs(s) * o.hx + Math.abs(c) * o.hz;
    return this._insert({
      type: 'box', kind: o.kind || 'building', x: o.x, y: o.y, z: o.z, hx: o.hx, hy: o.hy, hz: o.hz, yaw, c, s,
      minX: o.x - ex, maxX: o.x + ex, minY: o.y - o.hy, maxY: o.y + o.hy, minZ: o.z - ez, maxZ: o.z + ez, stamp: 0,
    });
  }

  addCapsule(o) {
    const [ax, ay, az] = o.a, [bx, by, bz] = o.b, r = o.r;
    return this._insert({
      type: 'capsule', kind: o.kind || 'pole', ax, ay, az, bx, by, bz, r,
      minX: Math.min(ax, bx) - r, maxX: Math.max(ax, bx) + r, minY: Math.min(ay, by) - r, maxY: Math.max(ay, by) + r,
      minZ: Math.min(az, bz) - r, maxZ: Math.max(az, bz) + r, stamp: 0,
    });
  }

  _insert(it) {
    this.items.push(it);
    // un long câble oblique n'occupe que les cellules proches de son axe
    const cap = it.type === 'capsule';
    const i0 = Math.floor(it.minX / CELL), i1 = Math.floor(it.maxX / CELL), j0 = Math.floor(it.minZ / CELL), j1 = Math.floor(it.maxZ / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (cap && (i1 - i0 > 1 || j1 - j0 > 1)) {
        const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL, dx = it.bx - it.ax, dz = it.bz - it.az;
        const t = Math.max(0, Math.min(1, ((cx - it.ax) * dx + (cz - it.az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(it.ax + dx * t - cx, it.az + dz * t - cz) > CELL * 0.71 + it.r) continue;
      }
      const k = key(i, j);
      const list = this.cells.get(k);
      if (list) list.push(it); else this.cells.set(k, [it]);
    }
    return it;
  }

  query(pos, radius, cb) {
    if (!this.items.length) return;
    const st = ++this._stamp, x0 = pos.x - radius, x1 = pos.x + radius, y0 = pos.y - radius, y1 = pos.y + radius, z0 = pos.z - radius, z1 = pos.z + radius;
    const i1 = Math.floor(x1 / CELL), j1 = Math.floor(z1 / CELL);
    for (let i = Math.floor(x0 / CELL); i <= i1; i++) for (let j = Math.floor(z0 / CELL); j <= j1; j++) {
      const list = this.cells.get(key(i, j));
      if (!list) continue;
      for (let n = 0; n < list.length; n++) {
        const it = list[n];
        if (it.stamp === st) continue;
        it.stamp = st;
        if (it.minX > x1 || it.maxX < x0 || it.minY > y1 || it.maxY < y0 || it.minZ > z1 || it.maxZ < z0) continue;
        if (cb(it) === true) return;
      }
    }
  }

  /** Test rapide : un obstacle a-t-il son enveloppe à moins de `radius` ? */
  near(pos, radius) {
    if (!this.items.length) return false;
    const x0 = pos.x - radius, x1 = pos.x + radius, y0 = pos.y - radius, y1 = pos.y + radius, z0 = pos.z - radius, z1 = pos.z + radius;
    const i1 = Math.floor(x1 / CELL), j1 = Math.floor(z1 / CELL);
    for (let i = Math.floor(x0 / CELL); i <= i1; i++) for (let j = Math.floor(z0 / CELL); j <= j1; j++) {
      const list = this.cells.get(key(i, j));
      if (!list) continue;
      for (let n = 0; n < list.length; n++) {
        const it = list[n];
        if (it.minX <= x1 && it.maxX >= x0 && it.minY <= y1 && it.maxY >= y0 && it.minZ <= z1 && it.maxZ >= z0) return true;
      }
    }
    return false;
  }

  topAt(x, z, y) {
    if (!this.items.length) return -Infinity;
    const list = this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    let top = -Infinity;
    if (list) for (let n = 0; n < list.length; n++) {
      const it = list[n];
      if (it.type !== 'box' || it.maxY > y || it.maxY <= top || x < it.minX || x > it.maxX || z < it.minZ || z > it.maxZ) continue;
      const dx = x - it.x, dz = z - it.z, lx = dx * it.c - dz * it.s, lz = dx * it.s + dz * it.c;
      if (Math.abs(lx) <= it.hx && Math.abs(lz) <= it.hz) top = it.maxY;
    }
    return top;
  }

  sweep(p0, p1, r = 0) {
    if (!this.items.length) return null;
    const hit = this._hit; hit.collider = null; hit.t = 1.0000001;
    const len = Math.max(Math.abs(p1.x - p0.x), Math.abs(p1.z - p0.z));
    const parts = Math.max(1, Math.ceil(len / CELL)), st = ++this._stamp;
    for (let s = 0; s < parts; s++) {
      const a = s / parts, b = (s + 1) / parts;
      const xa = p0.x + (p1.x - p0.x) * a, xb = p0.x + (p1.x - p0.x) * b, za = p0.z + (p1.z - p0.z) * a, zb = p0.z + (p1.z - p0.z) * b;
      const i1 = Math.floor((Math.max(xa, xb) + r) / CELL), j1 = Math.floor((Math.max(za, zb) + r) / CELL);
      for (let i = Math.floor((Math.min(xa, xb) - r) / CELL); i <= i1; i++) for (let j = Math.floor((Math.min(za, zb) - r) / CELL); j <= j1; j++) {
        const list = this.cells.get(key(i, j));
        if (!list) continue;
        for (let n = 0; n < list.length; n++) {
          const it = list[n];
          if (it.stamp === st) continue;
          it.stamp = st;
          if (it.type === 'box') this._box(it, p0, p1, r, hit); else this._capsule(it, p0, p1, r, hit);
        }
      }
      if (hit.collider && hit.t <= b) break;
    }
    if (!hit.collider) return null;
    const t = hit.t;
    hit.point.x = p0.x + (p1.x - p0.x) * t; hit.point.y = p0.y + (p1.y - p0.y) * t; hit.point.z = p0.z + (p1.z - p0.z) * t;
    hit.kind = hit.collider.kind;
    return hit;
  }

  _box(b, p0, p1, r, hit) {
    const x = p0.x - b.x, z = p0.z - b.z, dx = p1.x - p0.x, dz = p1.z - p0.z;
    const ox = x * b.c - z * b.s, oz = x * b.s + z * b.c, oy = p0.y - b.y;
    const vx = dx * b.c - dz * b.s, vz = dx * b.s + dz * b.c, vy = p1.y - p0.y;
    let t0 = -Infinity, t1 = hit.t, ax = -1, sg = 1;
    for (let k = 0; k < 3; k++) {
      const o = k === 0 ? ox : k === 1 ? oy : oz, v = k === 0 ? vx : k === 1 ? vy : vz, e = (k === 0 ? b.hx : k === 1 ? b.hy : b.hz) + r;
      if (Math.abs(v) < 1e-12) { if (o < -e || o > e) return; continue; }
      let a = (-e - o) / v, c = (e - o) / v, s = -1;
      if (a > c) { const m = a; a = c; c = m; s = 1; }
      if (a > t0) { t0 = a; ax = k; sg = s; }
      if (c < t1) t1 = c;
      if (t0 > t1) return;
    }
    if (t1 < 0) return;
    if (t0 < 0) {               // départ à l'intérieur : sortie par la face la plus proche
      t0 = 0;
      const qx = b.hx + r - Math.abs(ox), qy = b.hy + r - Math.abs(oy), qz = b.hz + r - Math.abs(oz);
      if (qy <= qx && qy <= qz) { ax = 1; sg = oy < 0 ? -1 : 1; } else if (qx <= qz) { ax = 0; sg = ox < 0 ? -1 : 1; } else { ax = 2; sg = oz < 0 ? -1 : 1; }
    }
    if (t0 >= hit.t) return;
    hit.t = t0; hit.collider = b;
    const nx = ax === 0 ? sg : 0, nz = ax === 2 ? sg : 0;
    hit.normal.x = nx * b.c + nz * b.s; hit.normal.y = ax === 1 ? sg : 0; hit.normal.z = -nx * b.s + nz * b.c;
  }

  _capsule(c, p0, p1, r, hit) {
    const R = c.r + r;
    const bx = c.bx - c.ax, by = c.by - c.ay, bz = c.bz - c.az, dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
    const ox = p0.x - c.ax, oy = p0.y - c.ay, oz = p0.z - c.az;
    const bb = bx * bx + by * by + bz * bz, bd = bx * dx + by * dy + bz * dz, bo = bx * ox + by * oy + bz * oz;
    const dd = dx * dx + dy * dy + dz * dz, od = ox * dx + oy * dy + oz * dz, oo = ox * ox + oy * oy + oz * oz;
    let t = Infinity, s = 0;
    const s0 = bb > 0 ? Math.max(0, Math.min(1, bo / bb)) : 0;
    const ex = ox - bx * s0, ey = oy - by * s0, ez = oz - bz * s0;
    if (ex * ex + ey * ey + ez * ez <= R * R) { t = 0; s = s0; }
    else {
      const A = bb * dd - bd * bd, B = bb * od - bo * bd, C = bb * oo - bo * bo - R * R * bb;
      if (A > 1e-9) {
        const disc = B * B - A * C;
        if (disc >= 0) {
          const q = (-B - Math.sqrt(disc)) / A, u = (bo + q * bd) / bb;
          if (q >= 0 && u >= 0 && u <= 1) { t = q; s = u; }
        }
      }
      for (let e = 0; e < 2; e++) {   // calottes
        const px = ox - bx * e, py = oy - by * e, pz = oz - bz * e;
        const b2 = px * dx + py * dy + pz * dz, c2 = px * px + py * py + pz * pz - R * R, disc = b2 * b2 - dd * c2;
        if (disc < 0 || dd < 1e-12) continue;
        const q = (-b2 - Math.sqrt(disc)) / dd;
        if (q >= 0 && q < t) { t = q; s = e; }
      }
    }
    if (t >= hit.t) return;
    hit.t = t; hit.collider = c;
    let nx = ox + dx * t - bx * s, ny = oy + dy * t - by * s, nz = oz + dz * t - bz * s;
    const l = Math.hypot(nx, ny, nz);
    if (l > 1e-6) { nx /= l; ny /= l; nz /= l; } else { nx = 0; ny = 1; nz = 0; }
    hit.normal.x = nx; hit.normal.y = ny; hit.normal.z = nz;
  }
}
