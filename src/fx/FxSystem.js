import { Kernel } from './Kernel.js';
import { Particles } from './Particles.js';
import { Ribbons } from './Ribbons.js';
import { Volumes } from './Volumes.js';
import { LightPools } from './LightPools.js';
import { Decals } from './Decals.js';
import { AirMotes } from './AirMotes.js';
import { AircraftFx } from './AircraftFx.js';
import * as THREE from 'three';

const MAX_HEAT = 4;

/**
 * Effets visuels : six appels de dessin au plus, tous avions confondus.
 *
 * API : setSmoke(on, color?) — fumigènes de l'avion local (bus 'fx:smoke' : sans donnée = bascule, sinon booléen
 *   ou { on, color }). attach(visual, spec, source) → AircraftFx, pour un avion supplémentaire ;
 *   source = { render: { position, quaternion }, state }. detach(fx).
 *
 * Avec post-traitement, les effets sont composés après les nuages en lisant la profondeur (fondu doux) ; sinon ils
 * sont rendus dans la scène avec le test de profondeur matériel.
 */
export class FxSystem {
  constructor(ctx) { this.ctx = ctx; this.units = []; this.local = null; this.localId = null; this.locals = new Map(); this.pass = null; this.ready = false; this.autoSmoke = false; }

  init() {
    const { ctx } = this, k = this.kernel = new Kernel(ctx);
    k.particles = this.particles = new Particles(k); k.ribbons = this.ribbons = new Ribbons(k); k.volumes = this.volumes = new Volumes(k);
    k.lights = this.lights = new LightPools(k); k.decals = this.decals = new Decals(k); this.motes = new AirMotes(k);
    this.group = new THREE.Group(); this.group.name = 'fx'; this.group.matrixAutoUpdate = false;
    this.group.add(this.lights.mesh, this.ribbons.mesh, this.particles.mesh, this.volumes.mesh, this.motes.mesh);
    ctx.scene.add(this.group, this.decals.mesh);
    this.heat = Array.from({ length: MAX_HEAT }, () => ({ position: new THREE.Vector3(), strength: 0, radius: 1, d: 0 }));
    this.#amount(ctx.quality);
    const b = ctx.bus;
    this.off = [
      b.on('quality', (q) => { this.#amount(q); if (this.ready) this.#configure(); }),
      b.on('state', (s) => { if (s === 'menu') { this.prepare(); this.reset(); } }),
      b.on('crash', (e) => this.local?.crashed(e)),
      b.on('sonicBoom', () => this.local?.sonicBoom()),
      b.on('fx:smoke', (e) => { if (e == null) this.setSmoke(!this.local?.smoke); else if (typeof e === 'object') this.setSmoke(e.on ?? true, e.color); else this.setSmoke(e); }),
      b.on('spawn', () => { if (this.autoSmoke) { this.autoSmoke = false; this.setSmoke(false); } }),
      b.on('mission:start', () => { if (this.#aerobatic()) { this.setSmoke(true); this.autoSmoke = true; } }),
    ];
  }

  /** Choix du mode et compilation ; appelé par Game juste avant la compilation générale. */
  prepare() { if (!this.ready) { this.ready = true; this.#configure(); } }

  #amount(q) { const a = Math.max(0.55, q.particles ?? 1); if (a === this.kernel.amount && this.particles.limit < 2600) return; this.kernel.amount = a; this.particles.setAmount(a); }

  #aerobatic() {
    const { mission: m, aircraft: a } = this.ctx; if (!m || a?.id !== 'aero') return false;
    return /aero|volt/i.test(`${m.type ?? ''} ${m.kind ?? ''} ${m.category ?? ''} ${m.id ?? ''}`);
  }

  /** Choix du mode de composition et compilation des variantes correspondantes. */
  #configure() {
    const { ctx, kernel: k } = this, post = ctx.systems.post, on = !!post?.active, r = ctx.renderer;
    this.pass?.(); this.pass = null;
    k.uniforms.uPass.value = on ? 1 : 0; this.volumes.setPass(on); this.lights.setPass(on);
    k.uniforms.uCloudInfo.value.z = 0;
    if (!on) { if (this.group.parent !== ctx.scene) ctx.scene.add(this.group); return; }
    ctx.scene.remove(this.group);
    k.uniforms.uDepthParams.value = post.depthParams.value;
    const prev = r.getRenderTarget();
    r.setRenderTarget(post.colorTarget); r.compile(this.group, ctx.camera); r.setRenderTarget(prev);
    this.pass = post.addPass({ name: 'effets', order: 50, render: (gl, target, depth, p) => this.#compose(gl, target, depth, p) });
  }

  #compose(r, target, depth) {
    let any = false; for (const m of this.group.children) if (m.visible) { any = true; break; }
    if (!any) return;
    const u = this.kernel.uniforms, v = this.ctx.systems.clouds, vol = v?.mode === 'volumetric' ? v.volumetric : null;
    u.uFxDepth.value = depth;
    const ci = u.uCloudInfo.value; ci.z = 0;
    if (vol?.rtFull && vol.rtMarch?.textures?.[1] && vol.ray) { u.uCloudColor.value = vol.rtFull.texture; u.uCloudMeta.value = vol.rtMarch.textures[1]; ci.x = vol.ray.uUvScale.value.x; ci.y = vol.ray.uUvScale.value.y; ci.z = 1; }
    r.setRenderTarget(target); r.render(this.group, this.ctx.camera);
  }

  attach(visual, spec, source) { const f = new AircraftFx(visual, spec, this.kernel); f.source = source; this.units.push(f); return f; }
  detach(f) { const i = this.units.indexOf(f); if (i >= 0) { this.units.splice(i, 1); f.dispose(); } }

  setSmoke(on, color) { this.#follow(); this.local?.setSmoke(on, color); }
  get smoke() { return !!this.local?.smoke; }

  /** L'avion local change de type sans recréer d'objets : un AircraftFx par modèle, gardé. */
  #follow() {
    const a = this.ctx.aircraft, id = a?.id ?? null;
    if (id === this.localId && (!a || this.local?.source === a)) return;
    this.localId = id;
    if (this.local) { this.local.dispose(); this.units.splice(this.units.indexOf(this.local), 1); this.local = null; }
    if (!a) return;
    let f = this.locals.get(id); if (!f) { f = new AircraftFx(a.visual, a.spec, this.kernel); this.locals.set(id, f); }
    f.source = a; f.smoke = false; f.reset(); this.local = f; this.units.push(f);
  }

  update(dt) {
    const { ctx, kernel: k } = this;
    this.#follow(); k.view();
    if (ctx.paused || !ctx.playing || dt <= 0) return;
    dt *= ctx.timeScale ?? 1; k.advance(dt);
    this.volumes.begin(); this.lights.begin();
    for (let i = 0; i < this.units.length; i++) { const f = this.units[i], s = f.source; if (s?.state) f.update(dt, s.render.position, s.render.quaternion, s.state); }
    this.volumes.end(); this.lights.end();
    this.particles.update(); this.ribbons.update(); this.decals.update(); this.motes.update(dt);
    this.#heat();
  }

  /** Les quatre sources de chaleur les plus proches de la caméra. */
  #heat() {
    const post = this.ctx.systems.post, cam = this.ctx.camera.position, H = this.heat;
    if (!post) return;
    if (post.heatSources[0] !== H[0]) for (const h of H) if (!post.heatSources.includes(h)) post.heatSources.push(h);
    for (const h of H) { h.strength = 0; h.d = 1e12; }
    for (let i = 0; i < this.units.length; i++) for (let j = 0; j < 2; j++) {
      const s = this.units[i].heat[j]; if (s.strength <= 0) continue;
      const d = s.position.distanceToSquared(cam); if (d > 160000) continue;
      let far = 0; for (let n = 1; n < MAX_HEAT; n++) if (H[n].d > H[far].d) far = n;
      if (d < H[far].d) { const h = H[far]; h.d = d; h.position.copy(s.position); h.strength = s.strength; h.radius = s.radius; }
    }
  }

  reset() {
    const k = this.kernel; if (!k) return;
    k.reset(); this.particles.reset(); this.ribbons.reset(); this.volumes.reset(); this.lights.reset(); this.decals.reset(); this.motes.reset();
    for (const f of this.units) f.reset();
    for (const h of this.heat) h.strength = 0;
  }

  dispose() {
    this.off.forEach((f) => f()); this.pass?.();
    const post = this.ctx.systems.post; if (post) for (const h of this.heat) { const i = post.heatSources.indexOf(h); if (i >= 0) post.heatSources.splice(i, 1); }
    this.group.removeFromParent(); this.decals.mesh.removeFromParent();
    for (const s of [this.particles, this.ribbons, this.volumes, this.lights, this.decals, this.motes, this.kernel]) s.dispose();
  }
}
