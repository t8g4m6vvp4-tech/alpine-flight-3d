import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WorldData } from '../src/world/WorldData.js';
import { Quadtree, LEVELS, LEAF, GRID } from '../src/world/terrain/Quadtree.js';
const w = await WorldData.load();

test('le maillage à 2,5 m concorde avec heightAt', () => {
  const s = 2.5, E = []; let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60000; i++) {
    const X = Math.floor(r() * 16000) - 8000, Z = Math.floor(r() * 16000) - 8000, u = r(), v = r(), a = w.heightAt(X * s, Z * s), b = w.heightAt((X + 1) * s, Z * s), c = w.heightAt(X * s, (Z + 1) * s), d = w.heightAt((X + 1) * s, (Z + 1) * s);
    const h = (X ^ Z) & 1 ? (u > v ? a + u * (b - a) + v * (d - b) : a + v * (c - a) + u * (d - c)) : u + v < 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
    E.push(Math.abs(h - w.heightAt((X + u) * s, (Z + v) * s)));
  }
  E.sort((a, b) => a - b); assert.ok(E[Math.floor(E.length * 0.995)] < 0.3, `p99,5 = ${E[Math.floor(E.length * 0.995)].toFixed(3)} m`); assert.ok(E[Math.floor(E.length / 2)] < 0.03);
});
test('quadtree : couverture complète sans recouvrement, rapide', () => {
  const q = new Quadtree(w); q.setDetail(3.9); const cam = new THREE.PerspectiveCamera(60, 2.17, 0.6, 90000); let ms = 0, mx = 0;
  for (let i = 0; i < 300; i++) {
    const x = Math.sin(i * 1.7) * 19000, z = Math.cos(i * 2.3) * 19000; cam.position.set(x, w.heightAt(x, z) + 5 + (i % 7) * 400, z); cam.rotation.set(-0.15, i, 0, 'YXZ'); cam.updateMatrixWorld();
    const t = performance.now(); q.select(cam); ms += performance.now() - t; mx = Math.max(mx, q.count); assert.ok(q.count > 5 && q.count < 400, `${q.count} nœuds`);
    // chaque point visible du sol est couvert par exactement un carreau
    for (const d of [30, 300, 2500, 9000]) { const px = x - Math.sin(i) * d, pz = z - Math.cos(i) * d, p = new THREE.Vector3(px, w.heightAt(px, pz), pz).project(cam); if (p.z > 1 || Math.abs(p.x) > 0.98 || Math.abs(p.y) > 0.98) continue; let c = 0; for (let k = 0; k < q.count; k++) { const s = q.data[k * 4 + 2] * GRID, u = px - q.data[k * 4], v = pz - q.data[k * 4 + 1]; if (u >= 0 && v >= 0 && u < s && v < s) c++; } assert.equal(c, 1); }
  }
  assert.ok(ms / 300 < 1.5, `${(ms / 300).toFixed(2)} ms`); assert.equal(LEAF * 2 ** (LEVELS - 1), w.outerSize);
});
