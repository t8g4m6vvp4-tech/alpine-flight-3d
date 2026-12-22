/**
 * Relief : CDLOD sur GPU. Un seul maillage instancié (32×32 quads), sommets déplacés par texture,
 * transitions géomorphées étanches ; aucune construction de géométrie en vol.
 *
 * API pour les autres systèmes :
 *   terrain.heightUniforms + HEIGHT_GLSL (./terrain/heightGlsl.js) → hauteur du sol dans un shader ;
 *   terrain.maps.splat (forêt, neige, roche, cultures), .splat2 (urbain, éboulis, grève, occlusion), .normal.
 */
import * as THREE from 'three';
import { buildMaps, buildRoadTextures, rebuildNormals } from './terrain/maps.js';
import { releaseSource } from '../render/releaseSource.js';
import { createHeightUniforms } from './terrain/heightGlsl.js';
import { GroundLayers } from './terrain/layers.js';
import { createTerrainMaterial } from './terrain/material.js';
import { LEVELS, Quadtree, patchGeometry } from './terrain/Quadtree.js';

export class TerrainRenderer {
  constructor(ctx) { this.ctx = ctx; }

  async init(onProgress = () => {}) {
    const { ctx } = this, { world, renderer, scene, quality } = ctx, aniso = Math.min(quality.anisotropy, renderer.capabilities.getMaxAnisotropy());
    this.maps = await buildMaps(world, aniso, (p) => onProgress(p * 0.7));
    this._sources = [releaseSource(this.maps.normal, ctx.canvas, () => rebuildNormals(world, false)), releaseSource(this.maps.outerNormal, ctx.canvas, () => rebuildNormals(world, true))];
    this.layers = new GroundLayers(renderer, quality.textureSize >= 2048 ? 1024 : 512, aniso);
    await this.layers.paint((p) => onProgress(0.7 + p * 0.25));
    const roads = buildRoadTextures(world.roads);
    this.heightUniforms = createHeightUniforms(world, this.maps.normal);
    this.uniforms = {
      ...this.heightUniforms, uRanges: { value: new Float32Array(LEVELS) },
      uOuterNormal: { value: this.maps.outerNormal }, uSplat: { value: this.maps.splat }, uSplat2: { value: this.maps.splat2 }, uDetailNormal: { value: this.maps.detailNormal },
      uRoadCells: { value: roads.cells }, uRoadSegs: { value: roads.segs }, uLayerColor: { value: this.layers.color.texture }, uLayerNormal: { value: this.layers.normal.texture },
      uSnowLine: { value: world.meta.snowLine }, uTreeLine: { value: world.meta.treeLine }, uNearDist: { value: 500 },
    };
    this.tree = new Quadtree(world);
    const attr = this.attr = new THREE.InstancedBufferAttribute(this.tree.data, 4); attr.setUsage(THREE.DynamicDrawUsage);
    this.geometry = patchGeometry(attr); this.geometry.instanceCount = 0;
    this.material = createTerrainMaterial(this.uniforms);
    const mesh = this.mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.name = 'terrain'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 5; // après les objets proches : rejet Z précoce
    scene.add(mesh);
    this.applyQuality(quality);
    this._off = ctx.bus.on('quality', (q) => this.applyQuality(q));
    this._restored = () => { this.painting = this.layers.paint(); }; ctx.canvas.addEventListener('webglcontextrestored', this._restored);
    this.update(0); onProgress(1);
  }

  applyQuality(q) {
    const k = 3.9 * q.terrainDetail ** 0.75;
    this.tree.setDetail(Math.max(2.9, k)); this.uniforms.uRanges.value.set(this.tree.ranges);
    this.tree.maxDist = Math.max(60000, q.viewDistance * 1.4);
    this.uniforms.uNearDist.value = q.id === 'eco' ? 260 : 330 + 170 * q.terrainDetail;
  }

  update() {
    this.geometry.instanceCount = this.tree.select(this.ctx.camera);
    this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, this.tree.count * 4); this.attr.needsUpdate = true;
  }

  dispose() {
    this._off?.(); this._sources.forEach((f) => f()); this.ctx.canvas.removeEventListener('webglcontextrestored', this._restored); this.ctx.scene.remove(this.mesh);
    this.geometry.dispose(); this.material.dispose(); this.layers.dispose(); for (const k in this.maps) this.maps[k].dispose();
    for (const k of ['uHeightTex', 'uOuterTex', 'uDetailTex', 'uRoadCells', 'uRoadSegs']) this.uniforms[k].value.dispose();
  }
}
