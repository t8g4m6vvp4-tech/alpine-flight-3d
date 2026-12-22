import test from 'node:test';
import assert from 'node:assert/strict';
import { DataUtils, Vector3 } from 'three';
import { moonDirection, sunDirection } from '../src/render/astro.js';
import { SkyModel } from '../src/render/SkyModel.js';
import { TerrainShadow } from '../src/render/TerrainShadow.js';
import { LUT_H, LUT_W } from '../src/render/scattering.js';

const v = () => new Vector3();
test('course du soleil : lever à l’est vers 6 h, sud à midi solaire, coucher à l’ouest vers 21 h', () => {
  assert.ok(Math.abs(sunDirection(6.1, v()).y) < 0.02 && sunDirection(6.1, v()).x > 0.8);
  const n = sunDirection(13.5, v());
  assert.ok(n.z > 0.4 && Math.abs(n.x) < 1e-9 && Math.abs(Math.asin(n.y) * 57.2958 - 64) < 0.1);
  assert.ok(Math.abs(sunDirection(20.9, v()).y) < 0.02 && sunDirection(20.9, v()).x < -0.8);
  assert.ok(sunDirection(0, v()).y < -0.3 && moonDirection(0, v()).y > 0.3);
  assert.ok(Math.abs(n.length() - 1) < 1e-9);
});

test('ciel : zénith bleu à midi, horizon rouge au couchant, valeurs finies et continues sur 24 h', async () => {
  const sky = new SkyModel(); await sky.init(async () => {});
  const dst = new Uint16Array(LUT_W * LUT_H * 4), run = (t, o = 0) => {
    const s = sunDirection(t, v()); sky.setSun(s.y); sky.sunLight(s.y, 2.2, sky.sunRgb);
    sky.compose({ altKm: 1, overcast: o, dim: 1, night: 0, moon: 1, sinElev: s.y }, dst); return s;
  };
  run(13); const z = (LUT_H - 1) * LUT_W * 4;
  assert.ok(sky.lut[z + 2] > 2 * sky.lut[z], 'zénith bleu');
  assert.ok(sky.sunRgb[0] > 4 && sky.sunRgb[2] > 3.5);
  run(20.7); const h = 12 * LUT_W * 4;
  assert.ok(sky.lut[h] > 2 * sky.lut[h + 2], 'horizon chaud');
  assert.ok(sky.sunRgb[0] > 5 * sky.sunRgb[2], 'soleil rouge');
  run(13, 1); assert.ok(sky.lut[z + 2] < 1.4 * sky.lut[z], 'couvert gris');
  let prev = null;
  for (let t = 0; t < 24; t += 0.02) {
    run(t); assert.ok(sky.ambSky.every((x) => Number.isFinite(x) && x >= 0 && x < 20), `ambiance ${t}`);
    const l = sky.ambSky[1]; if (prev !== null) assert.ok(Math.abs(l - prev) < 0.12, `saut à ${t} : ${prev} → ${l}`); prev = l;
  }
});

test('ombre du relief : une crête porte son ombre à l’opposé du soleil, à la bonne longueur', async () => {
  const world = { size: 40960, meta: { minHeight: 0 }, heightAt: (x) => (Math.abs(x) < 200 ? 1000 : 0) };
  const T = new TerrainShadow(world, 256); await T.init(async () => {});
  const vis = (x, y) => {
    const i = Math.round((x + 20480) / T.cell - 0.5), k = (128 * 256 + i) * 4 + (T.mix ? 2 : 0), d = T.tex.image.data;
    const s = DataUtils.fromHalfFloat(d[k]) + 2000, w = DataUtils.fromHalfFloat(d[k + 1]);
    return Math.min(1, Math.max(0, (y - s) / w * 0.5 + 0.5));
  };
  T.force(new Vector3(1, 0.25, 0).normalize()); // soleil à l'est : ombre de 4 km à l'ouest
  assert.equal(vis(3000, 0), 1); assert.equal(vis(-1500, 0), 0); assert.equal(vis(-5000, 0), 1);
  assert.equal(vis(-1500, 990), 1, 'au-dessus de l’ombre, un avion est au soleil');
  T.force(new Vector3(-1, 0.25, 0).normalize());
  assert.equal(vis(3000, 0), 0); assert.equal(vis(-3000, 0), 1);
  // mise à jour progressive : même résultat que le calcul immédiat
  const d2 = new Vector3(-1, 0.28, 0).normalize(); for (let i = 0; i < 200; i++) T.update(0.02, d2);
  assert.equal(vis(3000, 0), 0); assert.equal(vis(5000, 0), 1);
  const t0 = performance.now(); for (let i = 0; i < 20; i++) T.force(d2); console.log('balayage 256² ms', (performance.now() - t0) / 20);
});
