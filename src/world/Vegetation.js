/**
 * Végétation : forêts étagées, arbres isolés, haies, arbustes, rochers et herbes.
 * Implantation déterministe (./vegetation/Placement.js), peuplement par cellules autour de la caméra
 * (./vegetation/Forest.js), trois niveaux d'affichage en fondu tramé : cartes détaillées, cartes
 * simplifiées, imposteurs. Au plus 5 appels de dessin, plus 1 pour les ombres portées.
 *
 * API : treeHit(p, r) → bool, clearing(x, z, r) avant l'apparition (bâtiments), setGold(0..1) mélèzes dorés.
 */
import * as THREE from 'three';
import { Placement } from './vegetation/Placement.js';
import { CHUNK, Forest, MAX_CAST, MAX_CHUNKS, MAX_MID, MAX_NEAR, SEG, TEX_W } from './vegetation/Forest.js';
import { N_SPECIES, QUADS, buildModels } from './vegetation/models.js';
import { foliageTexture } from './vegetation/textures.js';
import { impostorMaterial, meshMaterial, shadowMaterial } from './vegetation/shaders.js';
import { ImpostorAtlas } from './vegetation/atlas.js';
import { readParcels } from './vegetation/parcels.js';
import { Grass } from './vegetation/Grass.js';

const pause = () => new Promise((r) => setTimeout(r, 0));
const LOD = { eco: [55, 170], balanced: [75, 215], high: [85, 250], ultra: [130, 340] };
const CAST = 240, BUDGET = 0.6;           // m ; ms par image pour la génération

/** Quads numérotés, partagés par toutes les instances. */
function quads(count, attr, size, max) {
  const g = new THREE.InstancedBufferGeometry(), p = new Float32Array(count * 12), ix = new Uint16Array(count * 6);
  for (let i = 0; i < count * 4; i++) p[i * 3] = i;
  for (let q = 0; q < count; q++) ix.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(attr, a); g.instanceCount = 0; return g;
}

export class Vegetation {
  constructor(ctx) { this.ctx = ctx; this.ready = false; this.meshes = []; this.planes = new Float32Array(24); this._f = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._last = new THREE.Vector3(1e9, 0, 0); this._vel = new THREE.Vector3(); this._ranges = []; this._ri = 0; this._full = true; this.stats = { ms: 0, max: 0 }; }

  async init(onProgress = () => {}) {
    const { ctx } = this, { renderer, scene, world, quality } = ctx, aniso = Math.min(8, quality.anisotropy);
    this.placement = new Placement(world); this.placement.parcels = readParcels(renderer); onProgress(0.05); await pause();
    this.forest = new Forest(this.placement, this.#options(quality));
    this.leaf = await foliageTexture(aniso); onProgress(0.3); await pause();
    const M = buildModels(), model = this.model = new THREE.DataTexture(M.data, M.width, M.height, THREE.RGBAFormat, THREE.FloatType); model.needsUpdate = true; this.bounds = M.bounds; await pause();
    this.atlas = new ImpostorAtlas(renderer, aniso);
    this.uniforms = {
      uTrees: { value: null }, uModel: { value: model }, uLeaf: { value: this.leaf }, uAtlas: { value: this.atlas.color.texture }, uAtlasN: { value: this.atlas.normal.texture },
      uRange: { value: new THREE.Vector4() }, uVegWind: { value: new THREE.Vector4(1, 0, 0, 0.3) }, uVegTime: { value: 0 }, uGold: { value: 0 },
      uBox: { value: Array.from({ length: N_SPECIES }, (_, s) => new THREE.Vector3(M.bounds[s].R, M.bounds[s].y0, M.bounds[s].y1)) }, uEye: { value: ctx.camera.position }, uSunDir: ctx.atmos.uSunDir, uCast: { value: CAST },
    };
    const add = (name, g, m, order) => { const o = new THREE.Mesh(g, m); o.name = name; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; scene.add(o); this.meshes.push(o); return o; };
    this.near = add('arbres proches', quads(QUADS[0], 'aTree', 1, MAX_NEAR), meshMaterial(0, this.uniforms), 0); this.near.receiveShadow = true;
    this.mid = add('arbres moyens', quads(QUADS[1], 'aTree', 1, MAX_MID), meshMaterial(1, this.uniforms), 2); this.mid.receiveShadow = true;
    this.far = add('arbres lointains', quads(CHUNK, 'aChunk', 2, MAX_CHUNKS), impostorMaterial(this.uniforms), 6); // après le relief : rejet Z derrière les crêtes
    // silhouettes portées : rien dans la passe principale
    this.cast = add('ombres des arbres', quads(1, 'aTree', 1, MAX_CAST), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 0); this.cast.castShadow = true; this.cast.customDepthMaterial = shadowMaterial(this.uniforms); this.cast.material.userData.noAtmos = true;
    let kept = 0; this.cast.onBeforeRender = (r, s, c, g) => { kept = g.instanceCount; g.instanceCount = 0; }; this.cast.onAfterRender = (r, s, c, g) => { g.instanceCount = kept; };
    this.#bake(); onProgress(0.45); await pause();
    this.grass = new Grass(ctx, this.uniforms.uVegWind); await pause();
    this.#texture(); this.#ranges();
    const a = world.meta.airports[0]; await this.forest.prefill(a.x, a.z, (p) => onProgress(0.5 + 0.5 * p), pause, 60000); this._stale = true; // étalonnage seulement : settle() plante tout, une fois les constructions connues
    this._off = [ctx.bus.on('quality', (q) => this.applyQuality(q)), ctx.bus.on('spawn', () => this.#spawn())];
    this._restored = () => this.#bake(); ctx.canvas.addEventListener('webglcontextrestored', this._restored);
    this.ready = true; onProgress(1);
  }
  /** Peuplement complet par tranches, après les clearing() des constructions ; à défaut, update() le fait d'un bloc. */
  async settle() {
    if (!this.ready || !this._stale) return;
    const c = this.#centre(); this._stale = false; this.forest.invalidate(); await this.forest.prefill(c.x, c.z, null, pause); this._last.copy(c); this.forest.allDirty = true; this.update(0);
  }
  #options(q) { const l = LOD[q.id] || LOD.high; return { distance: q.treeDistance, density: q.treeDensity, near0: l[0], near1: l[1] }; }
  #bake() { const g = this.near.geometry, n = g.instanceCount; g.instanceCount = 1; this.atlas.bake(g, this.uniforms, this.bounds); g.instanceCount = n; }
  #ranges() { const F = this.forest; this.uniforms.uRange.value.set(F.d1, F.distance, F.near0, F.near1); }
  /** Texture des sujets, partagée avec la mémoire du peuplement. */
  #texture() {
    this.trees?.dispose(); const F = this.forest, t = this.trees = new THREE.DataTexture(F.u32, TEX_W, F.rows, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); t.internalFormat = 'RGBA32UI'; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 4; t.onUpdate = () => { this._full = false; }; this.uniforms.uTrees.value = t; F.allDirty = true;
  }
  applyQuality(q) { const F = this.forest; if (F.distance !== q.treeDistance || F.density !== q.treeDensity) { F.setup(this.#options(q)); this.placement.forget(); this.#texture(); this.#ranges(); this.#fill(); this.#upload(); } } // prête avant tout rendu de préchauffage
  /** Remplissage immédiat, masqué par le fondu de départ. */
  #fill() { const F = this.forest, c = this.#centre(); F.bulk = true; F.generate(c.x, c.z, 0, 0, 1e9); F.bulk = false; for (const L of F.layers) L.birth.fill(-10); F.nDirty = 0; F.allDirty = true; }
  #centre() { return this.ctx.aircraft ? this.ctx.aircraft.render.position : this.ctx.camera.position; }
  #spawn() { this._last.set(1e9, 0, 0); this.#fill(); }

  /** Collision d'une sphère avec les arbres affichables ; déterministe, indépendante du chargement. */
  treeHit(p, r) { return this.placement.hit(p.x, p.y, p.z, r); }
  /** Interdit toute végétation autour d'un point (constructions). Pris en compte à la prochaine apparition. */
  clearing(x, z, r) { this.placement.clear(x, z, r); this._stale = true; }
  setGold(k) { this.uniforms.uGold.value = k; }

  update(dt) {
    if (!this.ready) return; const t0 = performance.now(), { ctx, forest: F } = this, cam = ctx.camera, c = cam.position, u = this.uniforms;
    if (this._stale) { this._stale = false; F.invalidate(); this.#fill(); }
    F.time += dt; u.uVegTime.value = F.time;
    const w = ctx.env.wind, wx = w?.x || 0, wz = w?.z || 0, s = Math.min(14, Math.hypot(wx, wz)), W = u.uVegWind.value, n = s / (Math.hypot(wx, wz) || 1); W.x = wx * n; W.y = wz * n; W.w = 0.3 + s * 0.12; if (!ctx.paused) W.z = (W.z + dt * (0.75 + s * 0.05)) % 6283.185;
    // vitesse lissée de la caméra pour le préchargement ; saut : remplissage complet
    const dx = c.x - this._last.x, dz = c.z - this._last.z; this._last.copy(c);
    if (Math.abs(dx) + Math.abs(dz) > 1500) { this._vel.set(0, 0, 0); this.#fillAt(c.x, c.z); } else if (dt > 0) { const k = Math.min(1, dt * 3); this._vel.x += (dx / dt - this._vel.x) * k; this._vel.z += (dz / dt - this._vel.z) * k; }
    // à grande vitesse la tranche s'étire ; deux garde-fous : nombre de nœuds et temps réel
    // une autre tranche lourde occupe déjà l'image : on se contente du strict nécessaire
    const fast = Math.hypot(this._vel.x, this._vel.z), room = ctx.slots?.busy ? 0.4 : 1, total = (BUDGET + (fast > 200 ? 0.25 : 0)) * room / F.cost; let left = total;
    while (left > 60) { const part = Math.min(left, 260), rest = F.generate(c.x, c.z, this._vel.x, this._vel.z, part); left -= part - Math.max(0, rest); if (rest > 0 || performance.now() - t0 > room) break; }
    this.#upload();
    this._m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this._f.setFromProjectionMatrix(this._m, cam.coordinateSystem, cam.reversedDepth);
    for (let i = 0; i < 6; i++) { const p = this._f.planes[i], P = this.planes; P[i * 4] = p.normal.x; P[i * 4 + 1] = p.normal.y; P[i * 4 + 2] = p.normal.z; P[i * 4 + 3] = p.constant; }
    const reach = u.uRange.value.y = F.distance * (ctx.quality.adapt?.trees ?? 1); // portée réduite si l'appareil peine
    F.collect(c.x, c.y, c.z, this.planes, ctx.quality.shadows ? CAST : 0, reach);
    this.#send(this.near, 'aTree', F.near, F.nNear, 1); this.#send(this.mid, 'aTree', F.mid, F.nMid, 1); this.#send(this.cast, 'aTree', F.cast, F.nCast, 1); this.#send(this.far, 'aChunk', F.chunks, F.nChunks, 2);
    this.grass.update(this.planes);
    const ms = performance.now() - t0; this.stats.ms = ms; if (ms > this.stats.max) this.stats.max = ms;
  }
  #fillAt(x, z) { const F = this.forest; F.bulk = true; F.generate(x, z, 0, 0, 1e9); F.bulk = false; for (const L of F.layers) L.birth.fill(-10); F.nDirty = 0; F.allDirty = true; }
  #send(mesh, name, src, n, size) {
    const g = mesh.geometry, a = g.getAttribute(name); g.instanceCount = n; if (!n) return;
    if (a.array !== src) a.array = src; const r = (mesh.userData.range ||= { start: 0, count: 0 }); r.count = n * size; a.updateRanges.length = 1; a.updateRanges[0] = r; a.needsUpdate = true;
  }
  /** Envoie les segments terminés, une ligne partielle chacun. */
  #upload() {
    const F = this.forest, t = this.trees; if (F.allDirty || t.updateRanges.length > 180) { this._full = true; t.updateRanges.length = 0; t.needsUpdate = true; F.allDirty = false; F.nDirty = 0; return; }
    if (!F.nDirty) return;
    if (!this._full) for (let i = 0; i < F.nDirty; i++) { const r = this._ranges[(this._ri = (this._ri + 1) & 255)] ||= { start: 0, count: 0 }; r.start = F.dirty[i] * SEG * 4; r.count = SEG * 4; t.updateRanges.push(r); }
    t.needsUpdate = true; F.nDirty = 0;
  }
  dispose() {
    this._off?.forEach((f) => f()); this.ctx.canvas.removeEventListener('webglcontextrestored', this._restored); for (const m of this.meshes) { this.ctx.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.cast?.customDepthMaterial.dispose(); this.grass?.dispose(); this.atlas?.dispose(); this.trees?.dispose(); this.model?.dispose(); this.leaf?.dispose();
  }
}
