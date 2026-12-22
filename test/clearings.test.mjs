import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldData } from '../src/world/WorldData.js';
import { Colliders } from '../src/physics/Colliders.js';
import { assemble } from '../src/world/structures/assemble.js';
import { clearings } from '../src/world/structures/clearings.js';
import { CELL, Placement, SLOTS, TREE_SPECIES } from '../src/world/vegetation/Placement.js';

const world = await WorldData.load(), colliders = new Colliders(), data = await assemble(world, colliders), P = new Placement(world);
clearings(world, colliders, data.towns, (x, z, r) => P.clear(x, z, r));

test('aucun arbre ne traverse une ferme, un refuge ou une maison ; treeHit suit', () => {
  const cells = new Set(), add = (x, z) => cells.add(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
  for (const [x, z] of data.landmarks.farmList) add(x, z);
  for (const h of data.landmarks.huts) add(h.x, h.z);
  for (const t of world.meta.towns) add(t.x, t.z);
  let trees = 0, bad = 0, hits = 0;
  for (const c of cells) { const [a, b] = c.split(',').map(Number); for (let n = 0; n < SLOTS; n++) if (P.slotOfCell(a, b, n) && P.species < TREE_SPECIES) {
    const p = { x: P.x, y: P.y + 2, z: P.z }; trees++;
    colliders.query(p, 1, (o) => { if (o.type !== 'box') return false; const dx = p.x - o.x, dz = p.z - o.z; if (Math.abs(dx * o.c - dz * o.s) > o.hx || Math.abs(dx * o.s + dz * o.c) > o.hz) return false; bad++; return true; });
  } }
  for (const b of data.towns.flatMap((t) => t.buildings).slice(0, 800)) if (P.hit(b.f.x, b.f.y + 3, b.f.z, 0.5)) hits++;
  assert.ok(trees > 1000); assert.equal(bad, 0); assert.equal(hits, 0);
});

test('surfaceAt : le revêtement injecté est pris en compte, sans lui rien ne change', () => {
  const [ax, az, bx, bz] = data.taxi[0], x = (ax + bx) / 2, z = (az + bz) / 2, before = world.surfaceAt(x, z);
  world.paved = (px, pz) => Math.hypot(px - x, pz - z) < 3;
  assert.equal(world.surfaceAt(x, z), 'asphalt'); world.paved = null; assert.equal(world.surfaceAt(x, z), before);
});
