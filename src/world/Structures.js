/**
 * Tout ce qui est bâti : aérodromes, ponts, localités, remontées, lignes, barrage, refuges, bateaux, trafic.
 * Les données viennent de ./structures/assemble.js ; ce fichier en fait des maillages, choisit les niveaux de
 * détail par zone et anime les éléments mobiles (GPU). Aucune création après init().
 *
 * API : structures.onTaxiway(x, z) → bool ; structures.towns (bâtiments, rues) ; structures.landmarks.
 */
import * as THREE from 'three';
import { assemble } from './structures/assemble.js';
import { createTextureArray, paintLayers } from './structures/textures.js';
import { createBuildMaterial, createGroundMaterial } from './structures/materials.js';
import { Lights } from './structures/lights.js';
import { Wires } from './structures/wires.js';
import { Movers } from './structures/movers.js';
import { moverGeometry } from './structures/landmarks.js';
import { Windsocks } from './structures/windsocks.js';
import { releaseSource } from '../render/releaseSource.js';
import { clearings } from './structures/clearings.js';

/** Portée des détails et densité du trafic par préréglage. */
const DETAIL = { eco: { near: 0.55, far: 0.6, cars: 0.35, shadow: false }, balanced: { near: 0.8, far: 0.85, cars: 0.7, shadow: true }, high: { near: 1, far: 1, cars: 1, shadow: true }, ultra: { near: 1.6, far: 1.25, cars: 1, shadow: true } };

export class Structures {
  constructor(ctx) { this.ctx = ctx; this.zones = []; }

  async init(onProgress = () => {}) {
    const { ctx } = this, { scene, quality, renderer } = ctx, root = this.root = new THREE.Group(); root.name = 'structures'; root.matrixAutoUpdate = false;
    this.texture = await createTextureArray(renderer, quality.textureSize >= 1024 ? 512 : 256, quality.anisotropy, (p) => onProgress(p * 0.2));
    this._source = releaseSource(this.texture, ctx.canvas, () => paintLayers(this.texture.image.width)); // 17 Mo rendus après l'envoi
    const d = await assemble(ctx.world, ctx.colliders, (p) => onProgress(0.2 + p * 0.75));
    this.build = createBuildMaterial(this.texture); this.ground = createGroundMaterial(this.texture); this.towns = d.towns; this.landmarks = d.landmarks; this.taxi = d.taxi;
    ctx.world.paved = (x, z) => this.onTaxiway(x, z);
    if (ctx.systems.vegetation?.clearing) clearings(ctx.world, ctx.colliders, d.towns, (x, z, r) => ctx.systems.vegetation.clearing(x, z, r));
    for (const z of d.zones) {
      const c = z.near, zone = { x: c.origin[0] + c.center[0], y: c.origin[1] + c.center[1], z: c.origin[2] + c.center[2], r: Math.max(c.radius, z.far?.radius || 0), nearDist: z.far ? z.nearDist : z.reach, reach: z.reach, paintReach: z.paintReach || 0, isNear: false };
      zone.near = this.#mesh(z.near, this.build, z.name, true); zone.far = z.far ? this.#mesh(z.far, this.build, z.name + ' (loin)', false) : null; zone.paint = z.paint ? this.#ground(z.paint, z.name) : null; this.zones.push(zone);
    }
    this.lights = new Lights(d.lights); this.wires = new Wires(d.wires); this.socks = new Windsocks(d.socks); root.add(this.lights.object, this.wires.object, this.socks.object);
    this.cars = new Movers('voitures', moverGeometry('car'), d.traffic.set, d.traffic.cars, { reach: 2600 }); this.movers = [this.cars]; root.add(this.cars.object, this.cars.headlights());
    if (d.ropes.cabins.length) this.movers.push(new Movers('cabines', moverGeometry('cabin'), d.ropes.set, d.ropes.cabins, { upright: true, reach: 5000 })); if (d.ropes.chairs.length) this.movers.push(new Movers('sieges', moverGeometry('chair'), d.ropes.set, d.ropes.chairs, { upright: true, reach: 2200 })); for (const m of this.movers) root.add(m.object);
    scene.add(root); this.applyQuality(quality); this._off = ctx.bus.on('quality', (q) => this.applyQuality(q)); await ctx.systems.vegetation?.settle?.(); this.update(0); onProgress(1);
  }

  #geometry(d) { const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(d.index, 1)); g.setAttribute('position', new THREE.BufferAttribute(d.position, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...d.center), d.radius); return g; }
  #add(g, mat, d, name) { const o = new THREE.Mesh(g, mat); o.name = name; o.position.set(...d.origin); o.updateMatrix(); o.matrixAutoUpdate = false; o.visible = false; this.root.add(o); return o; }
  #mesh(d, mat, name, shadow) {
    const g = this.#geometry(d); g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(d.aCol, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(d.aMat, 4));
    const o = this.#add(g, mat, d, name); o.userData.shadow = shadow; o.receiveShadow = true; return o;
  }
  #ground(d, name) { const g = this.#geometry(d); g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3)); g.setAttribute('aG', new THREE.BufferAttribute(d.aG, 4)); g.setAttribute('aK', new THREE.BufferAttribute(d.aK, 4)); const o = this.#add(g, this.ground, d, name + ' (sol)'); o.receiveShadow = true; o.renderOrder = -10; return o; }

  applyQuality(q) { this.detail = DETAIL[q.id] || DETAIL.high; this.cars.setDensity(this.detail.cars); for (const z of this.zones) { const s = this.detail.shadow && q.shadows; z.near.castShadow = s; if (z.far) z.far.castShadow = false; } }

  update(dt) {
    const { ctx } = this, c = ctx.camera.position, k = this.detail, cut = Math.min(1, ctx.quality.viewDistance / 45000);
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i], d = Math.sqrt((z.x - c.x) ** 2 + (z.y - c.y) ** 2 + (z.z - c.z) ** 2) - z.r;
      z.isNear = d < z.nearDist * (z.far ? k.near : k.far) * (z.isNear ? 1.08 : 1);                     // hystérésis
      z.near.visible = z.isNear; if (z.far) z.far.visible = !z.isNear && d < z.reach * k.far * cut; if (z.paint) z.paint.visible = d < z.paintReach * k.far;
    }
    const run = ctx.paused ? 0 : dt; for (let i = 0; i < this.movers.length; i++) this.movers[i].update(run);
    const night = (ctx.env.night || 0) > 0.02; this.cars.lights.visible = night; if (night) { this.cars.lightUniforms.uPx.value = this.lights.uniforms.uPx.value; this.cars.lightUniforms.uMinPx.value = this.lights.uniforms.uMinPx.value * 0.8; }
    this.lights.update(ctx); this.wires.update(ctx); this.socks.update(ctx, run);
  }

  /** Vrai sur une voie de circulation revêtue (hors pistes et aires déjà connues de world.surfaceAt). */
  onTaxiway(x, z) { const T = this.taxi; for (let i = 0; i < T.length; i++) { const [ax, az, bx, bz, w] = T[i], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))), dx = x - ax - ex * t, dz = z - az - ez * t; if (dx * dx + dz * dz < w * w) return true; } return false; }

  dispose() { this._off?.(); this._source?.(); this.ctx.scene.remove(this.root); this.root.traverse((o) => { o.geometry?.dispose(); }); for (const m of [this.build, this.ground, this.texture, this.lights.material, this.wires.material, this.socks.material, this.cars.lights.material, ...this.movers.map((q) => q.material)]) m.dispose(); for (const m of this.movers) m.uniforms.uPath.value.dispose(); }
}
