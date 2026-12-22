import * as THREE from 'three';
import { atmos } from '../render/atmosphere.js';
import { CloudField, MAP_RES, MAP_SIZE } from './CloudField.js';
import { Wind } from './Wind.js';
import { makeRng } from './noise.js';
import { WEATHERS, PARAMS } from './presets.js';

export { WEATHERS };

const DEG = Math.PI / 180;
const KEYS = Object.keys(PARAMS.clear);
const TRANSITION = 45;                       // s
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const v = new THREE.Vector3();

/**
 * Chef d'orchestre de la météo : interpole les préréglages, écrit ctx.env, possède le champ de nuages
 * (`field`) et le vent (`wind`), déclenche les éclairs. Le rendu est fait par Clouds et Precipitation.
 *
 * Réglages facultatifs (ctx.settings) : windStrength (facteur, 1), windDirection (provenance en degrés,
 * absent = selon la météo), turbulence (facteur, 1).
 */
export class WeatherSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.field = new CloudField();
    this.id = 'clear';
    this.cur = { ...PARAMS.clear }; this.from = { ...PARAMS.clear }; this.to = { ...PARAMS.clear };
    this.k = 1;
    this.clock = 0;                          // évolution lente, avance hors pause
    this.rng = makeRng(2024);
    this.flash = { t: 99, n: 0, at: new Float32Array(6), amp: new Float32Array(6), position: new THREE.Vector3(), id: 0 };
    this.nextFlash = 5;
    this.wind = null;
    this.rainBase = 0;
    this._params = {};
    for (const id in PARAMS) this._params[id] = { ...PARAMS[id] };

    const env = ctx.env;
    env.weatherFog = PARAMS.clear.fog;
    env.inCloud = 0;                         // densité lissée autour de la CAMÉRA (l'avion : state.inCloud)
    env.cirrus = PARAMS.clear.cirrus;
    env.freezingLevel = PARAMS.clear.freeze;
    env.turbulenceAt = () => 0;
    // Uniforms d'ombre créés avant la compilation des matériaux (voir cloudShadow.glsl.js).
    atmos.uCloudMap = { value: null };
    atmos.uCloudShadowA = { value: new THREE.Vector4(0, 0, 1 / MAP_SIZE, 0) };
    atmos.uCloudShadowB = { value: new THREE.Vector4(1, 1, 2000, 3000) };
  }

  async init(onProgress) {
    const { ctx, field } = this;
    await field.generate(onProgress);
    const tex = this.mapTexture = new THREE.DataTexture(field.map, MAP_RES, MAP_RES, THREE.RGFormat, THREE.UnsignedByteType);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true; tex.needsUpdate = true;
    atmos.uCloudMap.value = tex;

    // Plafond du brouillard calé sur l'aérodrome principal : décollage possible, puis percée au soleil.
    const ground = ctx.world?.meta?.airports?.[0]?.elevation;
    if (ground !== undefined) { this._params.fog.base = ground + 190; this._params.fog.top = ground + 800; }

    const wind = this.wind = new Wind(ctx.world, field);
    ctx.env.windAt = (p, t, out) => wind.windAt(p, t, out);
    ctx.env.turbulenceAt = (p) => wind.turbulenceAt(p);
    this.#apply();
  }

  /** Change de temps ; `immediate` : sans transition (début de partie). */
  setWeather(id, immediate = false) {
    if (!PARAMS[id]) id = 'clear';
    const target = this._params[id];
    this.id = id; this.ctx.env.weatherId = id;
    Object.assign(this.from, this.cur); Object.assign(this.to, target);
    this.k = immediate ? 1 : 0;
    if (immediate) {
      Object.assign(this.cur, target);
      this.ctx.env.wetness = target.rain > 0 ? 0.6 + 0.35 * target.rain : id === 'fog' ? 0.2 : 0;
      this.flash.t = 99; this.nextFlash = 3; this.ctx.env.lightning = 0;
      this.#apply();
    }
  }

  reset() {
    const w = this.wind;
    if (w) { w.advX = w.advZ = 0; w.time = 0; }
    const s = this.ctx.aircraft?.state;
    if (s) s.inCloud = this.field.density(s.position.x, s.position.y, s.position.z);
  }

  /** Reporte les paramètres courants (et leur lente respiration) dans le champ, le vent et env. */
  #apply() {
    const { cur: c, field: f, wind: w, ctx } = this, { env, settings } = ctx;
    const slow = Math.sin(this.clock * 0.011) * 0.6 + Math.sin(this.clock * 0.0047 + 1.3) * 0.4;
    f.base = c.base; f.top = c.top; f.soft = c.soft; f.type = c.type; f.tower = c.tower; f.sigma = c.sigma;
    f.cover = c.cover + slow * 0.05 * (1 - c.type);
    const strength = settings?.get('windStrength') ?? 1, turb = settings?.get('turbulence') ?? 1;
    const from = (settings?.get('windDirection') ?? c.dir) + slow * 8;
    const sp = c.wind * strength * (1 + slow * 0.12);
    // `from` est la provenance : le souffle va à l'opposé de ce cap.
    env.wind.set(-Math.sin(from * DEG) * sp, 0, Math.cos(from * DEG) * sp);
    if (w) {
      w.mx = env.wind.x; w.mz = env.wind.z; w.speed = sp;
      w.gust = c.gust * (0.5 + 0.5 * strength); w.storm = c.tower; w.turbulenceScale = turb;
      w.thermal = c.thermal * sat(env.sunDir.y * 1.8);
    }
    env.cloudBase = c.base; env.cloudTop = c.top; env.cloudCover = sat(f.cover);
    env.cirrus = c.cirrus; env.freezingLevel = c.freeze;
    const A = atmos.uCloudShadowA.value, B = atmos.uCloudShadowB.value;
    A.set(f.ox, f.oz, 1 / MAP_SIZE, 0.78 * sstep(0.02, 0.16, env.sunDir.y) + 0.1);
    B.set(1 - f.cover, 1 / f.soft, f.base, f.top);
  }

  fixedUpdate(h) { this.wind?.advance(this.ctx.time, h); }

  update(dt) {
    const { ctx, cur, from, to, field } = this, { env } = ctx;
    if (ctx.paused) return;
    this.clock += dt;
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / TRANSITION);
      const e = this.k * this.k * (3 - 2 * this.k);
      for (let i = 0; i < KEYS.length; i++) { const n = KEYS[i]; cur[n] = from[n] + (to[n] - from[n]) * e; }
    }
    const lift = 1.5;                         // le vent est plus fort à l'altitude des nuages
    field.drift(env.wind.x * lift * dt, env.wind.z * lift * dt, 1.2 * dt);
    this.#apply();

    const p = ctx.camera.position, below = 1 - sstep(cur.base, cur.base + (cur.top - cur.base) * 0.8, p.y);
    const cloud = field.density(p.x, p.y, p.z);
    env.inCloud += (cloud - env.inCloud) * (1 - Math.exp(-dt * 4));
    const s = ctx.aircraft?.state;
    if (s) s.inCloud += (field.density(s.position.x, s.position.y, s.position.z) - s.inCloud) * (1 - Math.exp(-dt * 5));

    // Averses : intensité locale selon l'épaisseur de nuage au-dessus.
    const cell = sstep(0.25, 0.95, field.mapAt(p.x, p.z, 0));
    const local = cur.rain * (1 - cur.showers + cur.showers * cell) * below;
    const cold = sstep(cur.freeze - 180, cur.freeze + 120, p.y);
    env.rain = local * (1 - cold); env.snowfall = local * cold;
    this.rainBase = cur.rain;

    // Brume : dense sous la couche, transparente au-dessus.
    env.weatherFog = (cur.fogHigh + (cur.fog - cur.fogHigh) * below) * (1 + 0.6 * local);
    if (ctx.systems.clouds?.mode === 'sprites') env.weatherFog += env.inCloud * 0.02;

    // Sol : mouillage en ~30 s, séchage en quelques minutes, plus vite au soleil.
    if (cur.rain > 0.05) env.wetness = Math.min(0.35 + 0.65 * cur.rain, env.wetness + (dt * cur.rain) / 30);
    else env.wetness = Math.max(this.id === 'fog' ? Math.min(env.wetness, 0.2) : 0, env.wetness - dt / (420 - 260 * sat(env.sunDir.y)));

    this.#lightning(dt, p);
  }

  #lightning(dt, cam) {
    const { cur, flash: f, ctx, field, rng } = this;
    if (cur.flashes > 0.2) {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        // Meilleure cellule d'orage parmi quelques tirages autour de la caméra.
        let best = -1;
        for (let i = 0; i < 6; i++) {
          const a = rng() * Math.PI * 2, d = 1200 + rng() * rng() * 9000;
          const x = cam.x + Math.sin(a) * d, z = cam.z - Math.cos(a) * d, q = field.mapAt(x, z, 0);
          if (q > best) { best = q; f.position.set(x, 0, z); }
        }
        this.strike(f.position.x, f.position.z);
        this.nextFlash = (60 / cur.flashes) * (0.25 - Math.log(1 - rng() * 0.95) * 0.75);
      }
    }
    f.t += dt;
    let L = 0;
    if (f.t < 2.5) {
      for (let i = 0; i < f.n; i++) {
        const u = f.t - f.at[i];
        if (u >= 0) L += f.amp[i] * (0.8 * Math.exp(-u * 16) + 0.2 * Math.exp(-u * 4));
      }
    }
    ctx.env.lightning = L > 0.002 ? Math.min(1, L) * f.near : 0;
    f.level = Math.min(1.3, L);
  }

  /** Déclenche un éclair à la verticale de (x,z), avec plusieurs arcs en retour. */
  strike(x, z) {
    const { flash: f, rng, cur, ctx } = this;
    const ground = ctx.world.heightAt(x, z);
    f.position.set(x, cur.base + Math.min(900, (cur.top - cur.base) * 0.25), z);
    f.ground = ground; f.id++;
    f.toGround = rng() < 0.7;
    f.t = 0; f.n = 2 + Math.floor(rng() * 4);
    for (let i = 0, t = 0; i < f.n; i++) { f.at[i] = t; f.amp[i] = i ? 0.35 + rng() * 0.5 : 1; t += 0.05 + rng() * 0.13; }
    const distance = v.copy(f.position).sub(ctx.camera.position).length();
    f.near = 1 / (1 + (distance / 6000) ** 2); f.level = 1;
    ctx.bus.emit('lightning', { position: f.position.clone(), distance });
  }
}
