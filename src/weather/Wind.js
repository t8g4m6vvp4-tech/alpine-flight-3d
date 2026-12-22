import { makeRng } from './noise.js';

const N = 32, M = N - 1;
const GRID = 257;
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * Vent local : profil vertical, rafales et turbulence multi-échelles (bruit cohérent transporté par le
 * vent), ascendances et rabattants de relief, rotors sous le vent, thermiques, convection d'orage.
 * Déterministe pour une même suite de pas, sans allocation.
 */
export class Wind {
  constructor(world, field) {
    this.world = world; this.field = field;
    this.mx = 0; this.mz = 0;          // vent moyen de référence (m/s, vers où il souffle)
    this.speed = 0;
    this.gust = 0; this.thermal = 0; this.storm = 0;
    this.turbulenceScale = 1;
    this.advX = 0; this.advZ = 0; this.time = 0; // transport intégré du bruit
    const r = makeRng(9001), n = N * N * N;
    this.nx = new Float32Array(n); this.ny = new Float32Array(n); this.nz = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.nx[i] = r() * 2 - 1; this.ny[i] = r() * 2 - 1; this.nz[i] = r() * 2 - 1; }
    this._x = 0; this._y = 0; this._z = 0;          // sortie de #noise
    this._h = 0; this._gx = 0; this._gz = 0;        // sortie de #relief
    this._lee = 0; this._slope = 0; this._agl = 0;
    if (world) this.#bakeRelief();
  }

  /** Relief lissé (maille ~160 m) et ses pentes, pour des effets continus et peu coûteux. */
  #bakeRelief() {
    const { world } = this, S = world.size, step = S / (GRID - 1);
    this.half = S / 2; this.inv = 1 / step;
    let h = new Float32Array(GRID * GRID), t = new Float32Array(GRID * GRID);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) h[j * GRID + i] = world.heightAt(i * step - this.half, j * step - this.half);
    const at = (a, i, j) => a[Math.min(GRID - 1, Math.max(0, j)) * GRID + Math.min(GRID - 1, Math.max(0, i))];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      t[j * GRID + i] = (at(h, i, j) * 4 + (at(h, i - 1, j) + at(h, i + 1, j) + at(h, i, j - 1) + at(h, i, j + 1)) * 2
        + at(h, i - 1, j - 1) + at(h, i + 1, j - 1) + at(h, i - 1, j + 1) + at(h, i + 1, j + 1)) / 16;
    }
    [h, t] = [t, h];
    const g = this.relief = new Float32Array(GRID * GRID * 3);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const k = (j * GRID + i) * 3;
      g[k] = h[j * GRID + i];
      g[k + 1] = (at(h, i + 1, j) - at(h, i - 1, j)) / (2 * step);
      g[k + 2] = (at(h, i, j + 1) - at(h, i, j - 1)) / (2 * step);
    }
  }

  #relief(x, z) {
    const g = this.relief;
    let u = (x + this.half) * this.inv, v = (z + this.half) * this.inv;
    u = u < 0 ? 0 : u > GRID - 1.001 ? GRID - 1.001 : u;
    v = v < 0 ? 0 : v > GRID - 1.001 ? GRID - 1.001 : v;
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, a = (j * GRID + i) * 3, b = a + GRID * 3;
    const w0 = (1 - fu) * (1 - fv), w1 = fu * (1 - fv), w2 = (1 - fu) * fv, w3 = fu * fv;
    this._h = g[a] * w0 + g[a + 3] * w1 + g[b] * w2 + g[b + 3] * w3;
    this._gx = g[a + 1] * w0 + g[a + 4] * w1 + g[b + 1] * w2 + g[b + 4] * w3;
    this._gz = g[a + 2] * w0 + g[a + 5] * w1 + g[b + 2] * w2 + g[b + 5] * w3;
  }

  /** Ajoute dans _x,_y,_z un bruit vectoriel C1 d'amplitude `a`. Coordonnées en mailles. */
  #noise(x, y, z, a) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let u = x - xi, v = y - yi, w = z - zi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const x0 = xi & M, x1 = (xi + 1) & M, y0 = (yi & M) * N, y1 = ((yi + 1) & M) * N, z0 = (zi & M) * N * N, z1 = ((zi + 1) & M) * N * N;
    const u0 = 1 - u, v0 = (1 - v), w0 = 1 - w;
    const a0 = a * u0 * v0 * w0, a1 = a * u * v0 * w0, a2 = a * u0 * v * w0, a3 = a * u * v * w0;
    const a4 = a * u0 * v0 * w, a5 = a * u * v0 * w, a6 = a * u0 * v * w, a7 = a * u * v * w;
    const i0 = z0 + y0 + x0, i1 = z0 + y0 + x1, i2 = z0 + y1 + x0, i3 = z0 + y1 + x1;
    const i4 = z1 + y0 + x0, i5 = z1 + y0 + x1, i6 = z1 + y1 + x0, i7 = z1 + y1 + x1;
    const { nx, ny, nz } = this;
    this._x += nx[i0] * a0 + nx[i1] * a1 + nx[i2] * a2 + nx[i3] * a3 + nx[i4] * a4 + nx[i5] * a5 + nx[i6] * a6 + nx[i7] * a7;
    this._y += ny[i0] * a0 + ny[i1] * a1 + ny[i2] * a2 + ny[i3] * a3 + ny[i4] * a4 + ny[i5] * a5 + ny[i6] * a6 + ny[i7] * a7;
    this._z += nz[i0] * a0 + nz[i1] * a1 + nz[i2] * a2 + nz[i3] * a3 + nz[i4] * a4 + nz[i5] * a5 + nz[i6] * a6 + nz[i7] * a7;
  }

  /** À appeler à chaque pas de simulation. */
  advance(time, dt) { this.advX += this.mx * dt; this.advZ += this.mz * dt; this.time = time; }

  /** Intensité de turbulence 0..1 ; remplit _agl, _slope (vent·pente) et _lee (abri sous le vent). */
  #intensity(x, y, z) {
    let agl = 500, lee = 0, slope = 0;
    const inv = this.speed > 0.1 ? 1 / this.speed : 0;
    if (this.relief) {
      agl = y - this.world.heightAt(x, z);
      if (agl < 0) agl = 0;
      if (inv && agl < 2500) {
        const ux = this.mx * inv, uz = this.mz * inv;
        // Le relief au vent dépasse-t-il l'avion ? (sillage des crêtes)
        this.#relief(x - ux * 1100, z - uz * 1100); lee = sat((this._h - y + 150) / 500);
        this.#relief(x - ux * 450, z - uz * 450); lee = Math.max(lee, sat((this._h - y + 100) / 350));
        this.#relief(x, z);
        slope = (ux * this._gx + uz * this._gz) * Math.exp(-agl / 650);
        slope = slope < -0.9 ? -0.9 : slope > 0.9 ? 0.9 : slope;
      }
    }
    this._agl = agl; this._lee = lee; this._slope = slope;
    const v = sat(this.speed / 18);
    let k = this.gust * (0.32 + 0.4 * Math.exp(-agl / 500));
    k += v * (0.55 * lee + 0.7 * Math.max(0, -slope));
    k += 0.05 * this.thermal * Math.exp(-agl / 1500);
    if (this.field && (this.storm > 0 || this.gust > 0.1)) {
      const d = this.field.density(x, y, z, false);
      this._cloud = d;
      k += d * (0.15 * this.gust + 0.55 * this.storm);
    } else this._cloud = 0;
    return sat(k * this.turbulenceScale);
  }

  turbulenceAt(p) { return this.#intensity(p.x, p.y, p.z); }

  windAt(p, t, out) {
    const x = p.x, y = p.y, z = p.z, k = this.#intensity(x, y, z);
    const agl = this._agl, lee = this._lee, slope = this._slope;
    // Couche limite (loi en puissance), renforcement en altitude, rotation d'Ekman.
    const bl = agl > 600 ? 1 : 0.2 + 0.8 * Math.pow((agl + 12) / 612, 0.3);
    const f = bl * (1 + sat((y - 1500) / 6000) * 0.8) * (1 - 0.65 * lee) * (1 + 0.45 * Math.max(0, slope));
    const veer = 0.3 * (1 - bl) * -1, c = 1 - veer * veer * 0.5;
    let wx = (this.mx * c + this.mz * veer) * f, wz = (this.mz * c - this.mx * veer) * f;
    // Ascendance dynamique et rabattant ; le sol bloque la composante verticale.
    const ground = sat(agl / 60);
    let wy = this.speed * slope * (slope > 0 ? 0.75 : 0.6) * ground;
    if (this.field && this.thermal > 0) {
      const zi = Math.max(600, this.field.base - (y - agl)), hz = agl / zi;
      if (hz < 1.25) {
        const core = sat((this.field.mapAt(x, z, 0) - 0.72) / 0.22);
        const prof = Math.min(1, hz * 5) * sat((1.25 - hz) * 3);
        wy += this.thermal * prof * (1.6 * core * core * (3 - 2 * core) - 0.28);
      }
    }
    // Bruit figé transporté par le vent + évolution propre lente.
    const dt = t - this.time, X = x - this.advX - this.mx * dt, Z = z - this.advZ - this.mz * dt;
    this._x = this._y = this._z = 0;
    this.#noise(X / 620, y / 480 + t * 0.03, Z / 620, 5.5);
    this.#noise(X / 170 + 7.3, y / 150 - t * 0.09, Z / 170 + 3.1, 4.2);
    this.#noise(X / 48 + 1.7, y / 48 + t * 0.3, Z / 48 + 9.4, 2.4);
    const a = k * (0.9 + 0.8 * k);
    wx += this._x * a; wz += this._z * a;
    wy += this._y * a * 0.75 * (0.25 + 0.75 * ground);
    // Courants verticaux violents dans les cellules d'orage.
    if (this.storm > 0 && this._cloud > 0) {
      this._y = 0;
      this.#noise(X / 1400 + 4.4, t * 0.012, Z / 1400 + 6.6, 1);
      wy += this._y * 13 * this.storm * this._cloud;
    }
    out.x = wx; out.y = wy; out.z = wz;
    return out;
  }
}
