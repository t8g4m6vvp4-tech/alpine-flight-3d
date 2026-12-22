import * as THREE from 'three';
import { EventBus } from './EventBus.js';
import { Settings } from './Settings.js';
import { QUALITY } from './Quality.js';
import { REGISTRY } from './registry.js';
import { FrameSlots } from './FrameSlots.js';
import { prefetch, release } from './workers/pool.js';
import { releaseOthers, warmUp } from '../render/warmup.js';
import { atmos, patchScene } from '../render/atmosphere.js';
import { WorldData } from '../world/WorldData.js';
import { Colliders } from '../physics/Colliders.js';
import { FlightModel } from '../physics/FlightModel.js';
import { SPECS } from '../physics/aircraftSpecs.js';

const H = 1 / 120;
const MAX_STEPS = 12;           // ≥ 10 images/s sans ralenti
const DEG = Math.PI / 180;

export class Game {
  constructor({ canvas, uiRoot, onProgress, debug = {} }) {
    this.debug = debug;
    this.onProgress = onProgress || (() => {});
    const settings = new Settings();
    const renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, alpha: false, stencil: false, reversedDepthBuffer: true,
      powerPreference: 'high-performance', preserveDrawingBuffer: !!debug.capture,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 2, 0.6, 90000);
    this.ctx = {
      game: this, renderer, scene, camera, canvas, uiRoot,
      bus: new EventBus(), settings,
      quality: QUALITY[settings.get('quality')] || QUALITY.high,
      slots: new FrameSlots(),           // au plus une tranche de travail lourde par image
      world: null, colliders: new Colliders(), atmos,
      env: {
        timeOfDay: 9.5, dayLength: 1440, sunDir: new THREE.Vector3(0.4, 0.6, 0.3).normalize(),
        moonDir: new THREE.Vector3(-0.4, 0.6, -0.3).normalize(),
        sunColor: new THREE.Color(1, 0.95, 0.88), sunIntensity: 3,
        ambientSky: new THREE.Color(0.4, 0.55, 0.85), ambientGround: new THREE.Color(0.25, 0.22, 0.18), night: 0,
        fogDensity: 0.00003, fogHeightFalloff: 0.00035, fogColor: new THREE.Color(0.6, 0.72, 0.88), sunScatter: new THREE.Color(1, 0.8, 0.55),
        weatherId: 'clear', cloudBase: 2600, cloudTop: 3400, cloudCover: 0.25, rain: 0, wetness: 0, snowfall: 0, lightning: 0,
        wind: new THREE.Vector3(2, 0, 1),
        windAt(pos, t, out) { return out.copy(this.wind); },
      },
      controls: {
        pitch: 0, roll: 0, yaw: 0, throttle: 0, afterburner: false, brake: 0,
        gearDown: true, flaps: 0, airbrake: 0, engineOn: true,
      },
      aircraft: null, cam: null, mission: null,
      time: 0, frame: 0, dt: 0, alpha: 1, paused: false, playing: false,
      systems: {}, state: 'loading', size: { w: 1, h: 1, dpr: 1 },
    };
    this.order = [];
    this.failed = [];
    this._acc = 0; this._last = 0; this._raf = 0; this._running = false;
    this._prevP = new THREE.Vector3(); this._prevQ = new THREE.Quaternion();
    this._visuals = new Map();
    this._loop = this._loop.bind(this);
    settings.onChange('quality', (q) => this.setQuality(q));
    addEventListener('resize', () => this.resize());
    visualViewport?.addEventListener('resize', () => this.resize());
  }

  async load() {
    const { ctx } = this, log = this.loadLog = {};              // durées par étape, lues par tools/perf.mjs
    prefetch();                                                  // sons, nuages et ciel calculés en parallèle
    let mark = performance.now(); const lap = (n) => { const t = performance.now(); log[n] = Math.round(t - mark); mark = t; };
    this.onProgress(0.02, 'Chargement du relief…');
    ctx.world = await WorldData.load(undefined, (p) => this.onProgress(0.02 + p * 0.2, 'Chargement du relief…'));
    lap('monde'); this.resize();
    const LABEL = { terrain: 'Sculpture des montagnes…', water: 'Remplissage des lacs…', vegetation: 'Plantation des forêts…', structures: 'Construction des villages…', clouds: 'Formation des nuages…', audio: 'Accord des moteurs…', sky: 'Lever du soleil…' };
    let i = 0;
    for (const [name, imp, cls] of REGISTRY) {
      const base = 0.22 + (i / REGISTRY.length) * 0.6; i++;
      const label = LABEL[name] || 'Préparation du vol…';
      this.onProgress(base, label);
      try {
        const mod = await imp();
        const sys = new mod[cls](ctx);
        ctx.systems[name] = sys;
        await sys.init?.((p) => this.onProgress(base + (p * 0.6) / REGISTRY.length, label));
        this.order.push([name, sys]);
      } catch (e) {
        this.failed.push(name);
        delete ctx.systems[name];
        console.error(`[système ${name}] échec`, e);
      }
      lap(name);
      await new Promise((r) => setTimeout(r, 0));
    }
    ctx.cam = ctx.systems.camera || null;
    // Les trois avions sont construits au chargement : aucun à-coup ni compilation en vol.
    const { createAircraftVisual } = await import('../aircraft/AircraftFactory.js');
    const ids = this.debug.plane ? [this.debug.plane] : Object.keys(SPECS);
    for (const id of ids) {
      this.onProgress(0.84, 'Préparation des avions…');
      try {
        const v = await createAircraftVisual(id, ctx);
        v.group.visible = false;
        ctx.scene.add(v.group);
        this._visuals.set(id, v);
      } catch (e) { this.failed.push(`avion ${id}`); console.error(`[avion ${id}] échec`, e); }
      await new Promise((r) => setTimeout(r, 0));
    }
    if (!this._visuals.size) throw new Error('Aucun avion n’a pu être construit');
    lap('avions'); this.resize();
    patchScene(ctx.scene);
    this.onProgress(0.92, 'Compilation des effets…');
    for (const v of this._visuals.values()) v.group.visible = true;
    ctx.systems.fx?.prepare?.();
    try { await (ctx.systems.post?.compileAsync ? ctx.systems.post.compileAsync(ctx.scene, ctx.camera) : ctx.renderer.compileAsync(ctx.scene, ctx.camera)); } catch (e) { console.warn(e); }
    for (const v of this._visuals.values()) v.group.visible = false;
    lap('compilation'); this._warm(); lap('préchauffe'); release();
    this.onProgress(1, 'Prêt');
    this.setState('menu');
  }

  /** Premier dessin de tout ce qui peut apparaître, hors vol ; à refaire quand la qualité change de programmes. */
  _warm() {
    const { ctx } = this;
    try {
      this._upd('lighting', 0); ctx.camera.updateMatrixWorld();
      warmUp(ctx, () => this.render()); if (ctx.aircraft) releaseOthers(this._visuals.values(), ctx.aircraft.visual);
    } catch (e) { console.error('[préchauffe]', e); }
    ctx.systems.clouds?.volumetric?.reset?.();
  }

  setState(s) { this.ctx.state = s; this.ctx.bus.emit('state', s); }

  setQuality(id) {
    const q = QUALITY[id];
    if (!q || q === this.ctx.quality) return;
    this.ctx.quality = q;
    this.ctx.bus.emit('quality', q);
    this.resize();
    patchScene(this.ctx.scene);
    if (this.ctx.state !== 'loading') this._warm();
  }

  resize() {
    const { ctx } = this;
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const dpr = this.debug.dpr || ctx.systems.perf?.pixelRatio?.() || Math.min(devicePixelRatio || 1, ctx.quality.pixelRatioMax);
    ctx.size.w = w; ctx.size.h = h; ctx.size.dpr = dpr;
    ctx.renderer.setPixelRatio(dpr);
    ctx.renderer.setSize(w, h, false);
    ctx.camera.aspect = w / h;
    ctx.camera.updateProjectionMatrix();
    for (const [, s] of this.order) s.resize?.(w, h, dpr);
  }

  /**
   * Lance une partie. o = { aircraftId, weather, time, missionId?, flightMode?,
   *  start: {type:'runway', airportId, runwayIndex?, reverse?} | {type:'air', x,y,z, heading, speed?, pitch?, throttle?, engineOn?, gearDown?, flaps?} }
   */
  start(o) {
    const { ctx } = this;
    this.lastStart = o;
    const id = SPECS[o.aircraftId] ? o.aircraftId : 'trainer';
    if (o.flightMode) ctx.settings.set('flightMode', o.flightMode);
    if (!ctx.aircraft || ctx.aircraft.id !== id) {
      if (ctx.aircraft) ctx.aircraft.visual.group.visible = false;
      const model = new FlightModel(SPECS[id], ctx);
      const visual = this._visuals.get(id) || this._visuals.values().next().value;
      visual.group.visible = true;
      ctx.aircraft = {
        id, spec: SPECS[id], state: model.state, model, visual,
        render: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() },
      };
    }
    ctx.aircraft.visual.group.visible = true;
    releaseOthers(this._visuals.values(), ctx.aircraft.visual);
    ctx.time = 0;
    if (o.time != null) ctx.env.timeOfDay = o.time;
    ctx.systems.weather?.setWeather?.(o.weather || 'clear', true);
    this._spawn(o.start || { type: 'runway', airportId: ctx.world.meta.airports[0].id });
    ctx.playing = true; ctx.paused = false;
    ctx.systems.missions?.begin?.(o.missionId || null, o);
    this.setState('flying');
  }

  _spawn(st) {
    const { ctx } = this;
    const c = ctx.controls;
    c.pitch = c.roll = c.yaw = c.brake = c.airbrake = 0;
    c.afterburner = false; c.engineOn = st.engineOn !== false;
    const spec = ctx.aircraft.spec;
    if (st.type === 'runway') {
      const ap = ctx.world.meta.airports.find((a) => a.id === st.airportId) || ctx.world.meta.airports[0];
      const rw = ap.runways[st.runwayIndex || 0];
      const hdg = rw.heading + (st.reverse ? 180 : 0);
      const back = rw.length / 2 - Math.min(35, rw.length * 0.06);
      const sx = Math.sin(hdg * DEG), sz = -Math.cos(hdg * DEG);
      const x = rw.x - sx * back, z = rw.z - sz * back;
      const slope = (rw.slope || 0) * (st.reverse ? -1 : 1);
      c.gearDown = true; c.flaps = spec.geometry.flaps ? 0.5 : 0; c.throttle = 0; c.brake = 0;
      ctx.aircraft.model.spawn({
        position: { x, y: ctx.world.heightAt(x, z), z }, heading: hdg, pitch: Math.atan(slope) / DEG,
        speed: 0, onGround: true, gearDown: true, throttle: 0, engineOn: true, flaps: c.flaps,
      });
    } else {
      c.gearDown = st.gearDown ?? !spec.retractable; c.flaps = st.flaps || 0;
      c.throttle = st.throttle ?? 0.7;
      ctx.aircraft.model.spawn({
        position: { x: st.x, y: st.y, z: st.z }, heading: st.heading || 0, pitch: st.pitch || 0, roll: st.roll || 0,
        speed: st.speed ?? spec.cruiseSpeed, onGround: false, gearDown: c.gearDown, throttle: c.throttle, engineOn: c.engineOn, flaps: c.flaps,
      });
    }
    const s = ctx.aircraft.state;
    this._prevP.copy(s.position); this._prevQ.copy(s.quaternion);
    ctx.aircraft.render.position.copy(s.position); ctx.aircraft.render.quaternion.copy(s.quaternion);
    this._acc = 0;
    for (const [, sys] of this.order) sys.reset?.();
    ctx.bus.emit('spawn', { aircraftId: ctx.aircraft.id });
  }

  restart() { if (this.lastStart) this.start(this.lastStart); }
  /** Réinitialisation de l'avion : retour au départ. */
  resetAircraft() { this.ctx.bus.emit('reset'); this.restart(); }
  pause() { const c = this.ctx; if (c.playing && !c.paused) { c.paused = true; this.setState('paused'); } }
  resume() { const c = this.ctx; if (c.playing && c.paused) { c.paused = false; this._last = 0; c.systems.perf?.restart(); this.setState('flying'); } }
  quitToMenu() {
    const c = this.ctx;
    c.systems.missions?.abort?.();
    c.playing = false; c.paused = false; c.mission = null;
    if (c.aircraft) c.aircraft.visual.group.visible = false;
    c.aircraft = null;
    this.setState('menu');
  }

  run() {
    if (this._running) return;
    this._running = true; this._last = 0; this.ctx.systems.perf?.restart();
    this._raf = requestAnimationFrame(this._loop);
  }
  stop() { this._running = false; cancelAnimationFrame(this._raf); }

  _loop(now) {
    if (!this._running) return;
    this._raf = requestAnimationFrame(this._loop);
    const perf = this.ctx.systems.perf;
    // premiers rappels sans dessin : cadence réelle de l'écran (60, 120, ou 30 en économie d'énergie)
    if (perf && !this._timed) { this._timed = perf.idle(now); return; }
    if (perf?.shouldSkip(now)) return;            // limiteur d'images
    const dt = perf ? perf.delta(now) : this._last ? Math.min((now - this._last) / 1000, 0.1) : 1 / 60;
    this._last = now;
    perf?.beginFrame(now, dt);
    this.tick(dt);
    if (!perf?.holdRender) this.render();
    perf?.endFrame();
  }

  _fixed(dt) {
    const { ctx } = this;
    const a = ctx.aircraft;
    if (!a || ctx.paused || !ctx.playing) return;
    const slow = ctx.timeScale ?? 1;
    this._acc += dt * slow;
    let n = 0;
    while (this._acc >= H && n < MAX_STEPS) {
      this._prevP.copy(a.state.position); this._prevQ.copy(a.state.quaternion);
      ctx.time += H;
      for (const [, s] of this.order) s.fixedUpdate?.(H);
      a.model.step(H, ctx.controls);
      this._acc -= H; n++;
    }
    if (n === MAX_STEPS) this._acc = Math.min(this._acc, H);
    ctx.alpha = Math.min(1, this._acc / H);
    a.render.position.lerpVectors(this._prevP, a.state.position, ctx.alpha);
    a.render.quaternion.slerpQuaternions(this._prevQ, a.state.quaternion, ctx.alpha);
  }

  tick(dt) {
    const { ctx } = this;
    ctx.dt = dt; ctx.frame++; ctx.slots.begin();
    atmos.uTime.value = (atmos.uTime.value + (ctx.paused ? 0 : dt)) % 7200;
    this._upd('input', dt);
    this._fixed(dt);
    const a = ctx.aircraft;
    if (a) {
      a.visual.group.position.copy(a.render.position);
      a.visual.group.quaternion.copy(a.render.quaternion);
      if (!ctx.paused) a.visual.update(dt, a.state, ctx.controls);
      a.visual.group.updateMatrixWorld();
    }
    // caméra avant les systèmes qui en dépendent (terrain, végétation, nuages…)
    this._upd('camera', dt);
    ctx.camera.updateMatrixWorld();
    for (const e of this.order) if (e[0] !== 'input' && e[0] !== 'camera') this._run(e, dt);
  }
  _upd(name, dt) { for (const e of this.order) if (e[0] === name) this._run(e, dt); }
  _run(e, dt) {
    try { e[1].update?.(dt); } catch (err) {
      e[2] = (e[2] || 0) + 1;
      if (e[2] < 4) console.error(`[update ${e[0]}]`, err);
    }
  }

  render() {
    const { ctx } = this;
    ctx.renderer.info.reset();
    if (ctx.systems.post?.render) ctx.systems.post.render();
    else ctx.renderer.render(ctx.scene, ctx.camera);
  }

  // ---- outils de test ----
  /** Simule `seconds` sans rendre, par images de 1/60 s. controls : objet ou fonction(ctx,t). */
  advance(seconds, controls) {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) {
      const c = typeof controls === 'function' ? controls(this.ctx, i / 60) : controls;
      this.ctx.controlsOverride = c || null;
      if (c) Object.assign(this.ctx.controls, c);
      this.tick(1 / 60);
    }
    this.ctx.controlsOverride = null;
  }
  renderOnce() { this.tick(1 / 60); this.render(); }
}
