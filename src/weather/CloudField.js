import { cloudVolume, weatherMap, runSliced } from './noise.js';
import { heavy } from '../core/workers/pool.js';

/** Période horizontale de la carte météo (m) ; les tuiles 3D en sont des sous-multiples entiers. */
export const MAP_SIZE = 36864;
export const BASE_TILE = MAP_SIZE / 11;
export const LUMP_TILE = MAP_SIZE / 23;    // choux-fleurs
export const DETAIL_TILE = MAP_SIZE / 71;  // effilochures
/** Marge maximale, creusement par les choux-fleurs et les effilochures, durcissement du bord : partagés avec le GLSL. */
export const SHAPE = { gain: 1.22, gainCu: 1.04,  lump: 0.34, wisp: 0.24, soft: 0.2 };
export const MAP_RES = 512;
export const VOL_RES = 64;

const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/**
 * Champ de densité des nuages, source unique partagée par le rendu volumétrique (mêmes textures,
 * mêmes formules : voir clouds/cloudDensity.glsl.js), les imposteurs, la physique (ascendances,
 * turbulence) et `state.inCloud`. TOUTE modification ici doit être reportée dans le GLSL.
 */
export class CloudField {
  constructor() {
    this.map = null; this.volume = null;
    this.base = 2700; this.top = 3500;
    this.cover = 0.2;       // fraction de ciel couverte (peut dépasser 1 : couche sans trou)
    this.soft = 0.3;        // largeur de transition de la couverture
    this.type = 0;          // 0 cumulus … 1 stratus
    this.tower = 0;         // développement en cumulonimbus
    this.sigma = 0.015;     // extinction maximale (1/m)
    this.ox = 0; this.oz = 0; this.oy = 0; // dérive (m, modulo MAP_SIZE)
  }

  async generate(onProgress) {
    const make = async (task, res, gen, a, b) => { try { const r = await heavy(task, { res }); if (r) return r; } catch { /* calculé ici */ } return runSliced(gen(res), (p) => onProgress?.(a + p * b)); };
    this.map = await make('cloudMap', MAP_RES, weatherMap, 0, 0.2);
    this.volume = await make('cloudVolume', VOL_RES, cloudVolume, 0.2, 0.8);
  }

  /** Avance la dérive horizontale (vent) et l'évolution interne. */
  drift(dx, dz, dy) {
    this.ox = (this.ox + dx) % MAP_SIZE;
    this.oz = (this.oz + dz) % MAP_SIZE;
    this.oy = (this.oy + dy) % MAP_SIZE;
  }

  /** Échantillon bilinéaire de la carte : canal 0 (couverture) ou 1 (développement), 0..1. */
  mapAt(x, z, ch) {
    const m = this.map, N = MAP_RES, M = N - 1;
    if (!m) return 0.5;
    const u = ((x - this.ox) / MAP_SIZE) * N - 0.5, v = ((z - this.oz) / MAP_SIZE) * N - 0.5;
    const ui = Math.floor(u), vi = Math.floor(v), fu = u - ui, fv = v - vi;
    const x0 = ui & M, x1 = (ui + 1) & M, y0 = (vi & M) * N, y1 = ((vi + 1) & M) * N;
    const a = m[(y0 + x0) * 2 + ch], b = m[(y0 + x1) * 2 + ch], c = m[(y1 + x0) * 2 + ch], d = m[(y1 + x1) * 2 + ch];
    return (a + (b - a) * fu + (c - a + (a - b - c + d) * fu) * fv) / 255;
  }

  /** Couverture locale 0..1 après seuillage. */
  coverAt(x, z) { return sat((this.mapAt(x, z, 0) - 1 + this.cover) / this.soft); }

  #vol(x, y, z, ch) {
    const d = this.volume, N = VOL_RES, M = N - 1;
    x = x * N - 0.5; y = y * N - 0.5; z = z * N - 0.5;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
    const x0 = xi & M, x1 = (xi + 1) & M, y0 = (yi & M) * N, y1 = ((yi + 1) & M) * N, z0 = (zi & M) * N * N, z1 = ((zi + 1) & M) * N * N;
    const a = mix(mix(d[(z0 + y0 + x0) * 2 + ch], d[(z0 + y0 + x1) * 2 + ch], fx), mix(d[(z0 + y1 + x0) * 2 + ch], d[(z0 + y1 + x1) * 2 + ch], fx), fy);
    const b = mix(mix(d[(z1 + y0 + x0) * 2 + ch], d[(z1 + y0 + x1) * 2 + ch], fx), mix(d[(z1 + y1 + x0) * 2 + ch], d[(z1 + y1 + x1) * 2 + ch], fx), fy);
    return mix(a, b, fz) / 255;
  }

  /** Hauteur relative (0..1) du sommet local du nuage. */
  topFraction(c, r, g) {
    const cu = mix(0.1, 1, Math.sqrt(c)) * (0.55 + 0.45 * g);
    const st = 0.78 + 0.22 * g;
    const cb = 0.3 + 0.7 * sstep(0.5, 0.95, r) * (0.7 + 0.3 * g);
    return mix(mix(cu, st, this.type), cb, this.tower);
  }

  /** Densité normalisée 0..1 (× sigma = extinction). `detail` : avec érosion fine. */
  density(x, y, z, detail = true) {
    const h = (y - this.base) / (this.top - this.base);
    if (h <= 0 || h >= 1 || !this.volume) return 0;
    const r = this.mapAt(x, z, 0), c = sat((r - 1 + this.cover) / this.soft);
    if (c <= 0) return 0;
    const ht = this.topFraction(c, r, this.mapAt(x, z, 1));
    const p = sstep(0, 0.07, h) * (1 - sstep(ht * mix(0.45, 0.72, this.type), ht, h));
    const full = Math.min(1, this.type * 4 + this.tower); // cumulus isolés : plus découpés que les couches
    const k = Math.min(1, c * mix(1.6, 2.4, full)) * p * mix(SHAPE.gainCu, SHAPE.gain, full);
    if (k <= 0) return 0;
    const X = x - this.ox, Y = y + this.oy, Z = z - this.oz;
    const d = this.#vol(X / BASE_TILE, Y / BASE_TILE, Z / BASE_TILE, 0) + k - 1;
    if (d <= 0) return 0;
    if (d > SHAPE.lump + SHAPE.wisp + SHAPE.soft) return 1;
    return sat((d - SHAPE.lump * this.#vol(X / LUMP_TILE, Y / LUMP_TILE, Z / LUMP_TILE, 1) - SHAPE.wisp * (detail ? this.#vol(X / DETAIL_TILE, Y / DETAIL_TILE, Z / DETAIL_TILE, 1) : 0.5)) / SHAPE.soft);
  }
}
