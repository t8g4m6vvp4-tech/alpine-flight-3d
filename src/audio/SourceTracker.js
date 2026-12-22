/**
 * Propagation du son entre l'avion et une caméra extérieure.
 *
 * On garde ~17 s d'historique de l'avion et l'on cherche l'instant d'ÉMISSION du son qui arrive maintenant :
 *     |caméra - avion(te)| = c · (t - te)
 * Retard, effet Doppler, angle d'émission et régime moteur entendus en découlent exactement. En supersonique,
 * l'équation n'a aucune solution tant que le cône de Mach n'est pas arrivé : silence, puis bang.
 */
export const SOUND_SPEED = 340;
const N = 512, F = 14;               // t, pos, avant, vitesse, rpm, charge, postcombustion, combustion

const mixAt = (b, o, p, u, j) => b[o + j] + (b[p + j] - b[o + j]) * u;

export class SourceTracker {
  constructor() { this.b = new Float64Array(N * F); this.clear(); }
  clear() { this.n = 0; this.head = -1; }
  push(t, p, fwd, v, rpm, load, ab, fire) {
    this.head = (this.head + 1) % N; if (this.n < N) this.n++;
    const b = this.b, o = this.head * F;
    b[o] = t; b[o + 1] = p.x; b[o + 2] = p.y; b[o + 3] = p.z; b[o + 4] = fwd.x; b[o + 5] = fwd.y; b[o + 6] = fwd.z;
    b[o + 7] = v.x; b[o + 8] = v.y; b[o + 9] = v.z; b[o + 10] = rpm; b[o + 11] = load; b[o + 12] = ab; b[o + 13] = fire;
  }
  /**
   * cam {x,y,z}, camV {x,y,z} ; écrit dans out : audible, distance, delay, doppler, front (cos de l'angle
   * d'émission, 1 = de face), mach, rpm, load, ab, fire, x, y, z.
   */
  solve(t, cam, camV, out) {
    const b = this.b, c = SOUND_SPEED;
    out.audible = false;
    if (!this.n) return out;
    let i = this.head, k = 0, pf = 0, po = -1, o = 0, f = 0;
    for (; k < this.n; k++) {
      o = i * F;
      f = Math.hypot(cam.x - b[o + 1], cam.y - b[o + 2], cam.z - b[o + 3]) - c * (t - b[o]);
      if (f <= 0) break;
      pf = f; po = o; i = (i + N - 1) % N;
    }
    let u = 0;                                                            // fraction entre l'échantillon o (ancien) et po (récent)
    if (k === this.n) {                                                   // plus loin que l'historique
      const sp = Math.hypot(b[o + 7], b[o + 8], b[o + 9]);
      if (sp > c * 0.98) return out;                                      // le son n'est pas encore arrivé
      po = -1;
    } else if (po >= 0) u = f / (f - pf);
    if (po < 0) po = o;
    const x = mixAt(b, o, po, u, 1), y = mixAt(b, o, po, u, 2), z = mixAt(b, o, po, u, 3);
    let nx = cam.x - x, ny = cam.y - y, nz = cam.z - z;
    const d = Math.hypot(nx, ny, nz) || 1e-3; nx /= d; ny /= d; nz /= d;
    const vx = mixAt(b, o, po, u, 7), vy = mixAt(b, o, po, u, 8), vz = mixAt(b, o, po, u, 9);
    const vs = vx * nx + vy * ny + vz * nz, vo = camV.x * nx + camV.y * ny + camV.z * nz;
    const den = Math.max(c - vs, c * 0.05);
    out.audible = true; out.distance = d; out.delay = d / c; out.x = x; out.y = y; out.z = z;
    out.doppler = Math.min(2.1, Math.max(0.35, (c - vo) / den));
    out.front = mixAt(b, o, po, u, 4) * nx + mixAt(b, o, po, u, 5) * ny + mixAt(b, o, po, u, 6) * nz;
    out.mach = Math.hypot(vx, vy, vz) / c;
    out.rpm = mixAt(b, o, po, u, 10); out.load = mixAt(b, o, po, u, 11); out.ab = mixAt(b, o, po, u, 12); out.fire = mixAt(b, o, po, u, 13);
    return out;
  }
}
