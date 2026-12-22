/** Provisoire (agent terrain) : relief analytique pour tester le reste. */
const r = (x, z) => { const h = Math.abs(Math.sin(x * 0.00031 + Math.sin(z * 0.0002) * 1.3) * Math.cos(z * 0.00027 + Math.sin(x * 0.00017))); return h; };
export class WorldData {
  static async load() { return new WorldData(); }
  constructor() {
    this.size = 40960; this.seaLevel = 0;
    this.meta = { size: 40960, snowLine: 2300, treeLine: 1900, minHeight: 400, maxHeight: 3500,
      airports: [{ id: 'valmont', name: 'Valmont Alpes', icao: 'LFAV', type: 'airport', x: 0, z: 0, elevation: 450, runways: [{ id: '18/36', x: 0, y: 450, z: 0, heading: 0, length: 2600, width: 45, surface: 'asphalt', slope: 0 }], apron: { x: 150, z: 0, heading: 0, w: 200, d: 400 } }],
      lakes: [], rivers: [], waterfalls: [], towns: [], roads: [], bridges: [], canyons: [], peaks: [] };
  }
  heightAt(x, z) {
    const d = Math.max(Math.abs(x) / 900, Math.abs(z) / 2300); const k = Math.min(1, Math.max(0, d - 1)); const s = k * k * (3 - 2 * k);
    return 450 + s * (2600 * r(x, z) + 220 * r(z * 5, x * 5) + 40 * r(x * 21, z * 23));
  }
  normalAt(x, z, o) { const e = 4, a = this.heightAt(x - e, z) - this.heightAt(x + e, z), b = this.heightAt(x, z - e) - this.heightAt(x, z + e), l = Math.hypot(a, 2 * e, b); o.x = a / l; o.y = 2 * e / l; o.z = b / l; return o; }
  waterHeightAt() { return -Infinity; }
  surfaceAt(x, z) { return Math.abs(x) < 22 && Math.abs(z) < 1300 ? 'asphalt' : 'grass'; }
  slopeAt() { return 0; }
  maskAt(x, z, o) { o.forest = o.snow = o.rock = o.urban = o.road = 0; o.grass = 1; return o; }
}
