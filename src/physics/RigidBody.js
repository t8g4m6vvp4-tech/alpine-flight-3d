/** Corps rigide : état en Float64Array (aucune allocation). Vitesse en repère monde, rotation en repère avion. */
export const PX = 0, PY = 1, PZ = 2, VX = 3, VY = 4, VZ = 5, WX = 6, WY = 7, WZ = 8, QX = 9, QY = 10, QZ = 11, QW = 12, R = 13;

export class RigidBody {
  constructor(mass, inertia) {
    this.s = new Float64Array(22); this.s[QW] = 1;
    this.mass = mass; this.ix = inertia.x; this.iy = inertia.y; this.iz = inertia.z;
    this.F = new Float64Array(3);    // force (monde)
    this.M = new Float64Array(3);    // moment (avion)
    this.updateRotation();
  }

  setQuaternion(q) { const s = this.s; s[QX] = q.x; s[QY] = q.y; s[QZ] = q.z; s[QW] = q.w; this.updateRotation(); }

  /** Matrice avion → monde, rangée par lignes. */
  updateRotation() {
    const s = this.s, x = s[QX], y = s[QY], z = s[QZ], w = s[QW];
    s[R] = 1 - 2 * (y * y + z * z); s[R + 1] = 2 * (x * y - z * w); s[R + 2] = 2 * (x * z + y * w);
    s[R + 3] = 2 * (x * y + z * w); s[R + 4] = 1 - 2 * (x * x + z * z); s[R + 5] = 2 * (y * z - x * w);
    s[R + 6] = 2 * (x * z - y * w); s[R + 7] = 2 * (y * z + x * w); s[R + 8] = 1 - 2 * (x * x + y * y);
  }

  /** Force en repère monde appliquée au point (rx,ry,rz) du repère avion. */
  addForceAt(fx, fy, fz, rx, ry, rz) {
    const F = this.F, M = this.M, s = this.s;
    F[0] += fx; F[1] += fy; F[2] += fz;
    const bx = s[R] * fx + s[R + 3] * fy + s[R + 6] * fz, by = s[R + 1] * fx + s[R + 4] * fy + s[R + 7] * fz, bz = s[R + 2] * fx + s[R + 5] * fy + s[R + 8] * fz;
    M[0] += ry * bz - rz * by; M[1] += rz * bx - rx * bz; M[2] += rx * by - ry * bx;
  }

  /** Impulsion (N·s, monde) appliquée au point r (avion). */
  addImpulseAt(jx, jy, jz, rx, ry, rz) {
    const s = this.s, m = this.mass;
    s[VX] += jx / m; s[VY] += jy / m; s[VZ] += jz / m;
    const bx = s[R] * jx + s[R + 3] * jy + s[R + 6] * jz, by = s[R + 1] * jx + s[R + 4] * jy + s[R + 7] * jz, bz = s[R + 2] * jx + s[R + 5] * jy + s[R + 8] * jz;
    s[WX] += (ry * bz - rz * by) / this.ix; s[WY] += (rz * bx - rx * bz) / this.iy; s[WZ] += (rx * by - ry * bx) / this.iz;
  }

  /** Euler semi-implicite, terme gyroscopique inclus ; rotation par quaternion exponentiel. */
  integrate(h) {
    const s = this.s, F = this.F, M = this.M, im = h / this.mass;
    s[VX] += F[0] * im; s[VY] += F[1] * im; s[VZ] += F[2] * im;
    s[PX] += s[VX] * h; s[PY] += s[VY] * h; s[PZ] += s[VZ] * h;
    let x = s[WX], y = s[WY], z = s[WZ];
    const ax = (M[0] - (this.iz - this.iy) * y * z) / this.ix, ay = (M[1] - (this.ix - this.iz) * z * x) / this.iy, az = (M[2] - (this.iy - this.ix) * x * y) / this.iz;
    x += ax * h; y += ay * h; z += az * h;
    const w2 = x * x + y * y + z * z;
    if (w2 > 225) { const k = 15 / Math.sqrt(w2); x *= k; y *= k; z *= k; }
    s[WX] = x; s[WY] = y; s[WZ] = z;
    const w = Math.sqrt(x * x + y * y + z * z), a = 0.5 * w * h, k = w > 1e-9 ? Math.sin(a) / w : 0.5 * h, c = Math.cos(a);
    const dx = x * k, dy = y * k, dz = z * k, qx = s[QX], qy = s[QY], qz = s[QZ], qw = s[QW];
    const nx = qw * dx + qx * c + qy * dz - qz * dy, ny = qw * dy - qx * dz + qy * c + qz * dx, nz = qw * dz + qx * dy - qy * dx + qz * c, nw = qw * c - qx * dx - qy * dy - qz * dz;
    const n = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);
    s[QX] = nx * n; s[QY] = ny * n; s[QZ] = nz * n; s[QW] = nw * n;
    this.updateRotation();
  }
}
