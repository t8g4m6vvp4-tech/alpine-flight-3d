import { VolumetricClouds } from './clouds/VolumetricClouds.js';
import { SpriteClouds } from './clouds/SpriteClouds.js';
import { Cirrus } from './clouds/Cirrus.js';
import { LightningBolt } from './clouds/LightningBolt.js';

/**
 * Rendu des nuages. Choisit entre volumétriques et imposteurs selon la qualité ; bascule sur les
 * imposteurs si la cible de rendu ne fournit pas de profondeur lisible. Tout est instancié et compilé au
 * chargement, un changement de qualité en vol ne recrée rien.
 */
export class Clouds {
  constructor(ctx) { this.ctx = ctx; this.mode = 'none'; }

  async init() {
    const { ctx } = this, weather = this.weather = ctx.systems.weather;
    if (!weather?.field.volume) throw new Error('météo indisponible');
    this.volumetric = new VolumetricClouds(ctx, weather.field, weather.mapTexture);
    this.sprites = new SpriteClouds(ctx, weather.field, this.volumetric.volume);
    this.cirrus = new Cirrus(ctx, weather.mapTexture);
    this.bolt = new LightningBolt(ctx, weather.field);
    this.cirrus.align(ctx.env.wind);
    ctx.scene.add(this.volumetric.object, this.sprites.object, this.cirrus.object, this.bolt.object);
    ctx.bus.on('quality', () => this.#configure());
    ctx.canvas.addEventListener('webglcontextrestored', () => this.volumetric.reset());
    this.#configure();
    if (this.mode === 'volumetric') await this.volumetric.compile();
  }

  #configure() {
    const q = this.ctx.quality;
    this.volumetric.supported = true; this.volumetric.misses = 0;
    this.volumetric.setQuality(q);
    this.#setMode(q.clouds === 'volumetric' && q.post ? 'volumetric' : 'sprites');
  }

  #setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.volumetric.setEnabled(mode === 'volumetric');
    this.sprites.setEnabled(mode === 'sprites');
  }

  reset() { this.volumetric.reset(); this.sprites.reset(); this.cirrus.align(this.ctx.env.wind); }

  update(dt) {
    if (this.mode === 'volumetric' && !this.volumetric.supported) this.#setMode('sprites');
    const flash = this.weather.flash, volumetric = this.mode === 'volumetric';
    if (volumetric) this.volumetric.update(flash); else this.sprites.update(flash);
    this.cirrus.update(this.ctx.paused ? 0 : dt);
    this.bolt.update(flash, volumetric ? this.volumetric : null);
  }

  dispose() { this.volumetric.dispose(); this.sprites.dispose(); this.cirrus.dispose(); this.bolt.dispose(); }
}
