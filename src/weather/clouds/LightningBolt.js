import * as THREE from 'three';
import { atmos, ATMOS_PARS } from '../../render/atmosphere.js';
import { makeRng } from '../noise.js';

const MAX = 420;

/** Éclair 3D ramifié : rubans face caméra, reconstruits à chaque coup de foudre dans des tampons fixes. */
export class LightningBolt {
  constructor(ctx, field) {
    this.ctx = ctx; this.field = field; this.rng = makeRng(31); this.n = 0;
    const g = this.geometry = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array(MAX * 4); this.b = new Float32Array(MAX * 4);
    this.aA = new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage);
    this.aB = new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.aA); g.setAttribute('aB', this.aB); g.instanceCount = 0;
    this.uniforms = {
      ...atmos, uLevel: { value: 0 }, uPx: { value: 0.002 }, uLayerY: { value: new THREE.Vector2() },
      uCloud: { value: null }, uCloudMeta: { value: null }, uScreen: { value: new THREE.Vector3(1, 1, 0) }, uUvScale: { value: new THREE.Vector2(1, 1) },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
      attribute vec4 aA, aB; uniform float uPx;
      varying float vS, vB; varying highp vec3 vP;
      void main(){
        vec3 p = mix(aA.xyz, aB.xyz, position.y), d = normalize(aB.xyz - aA.xyz), v = p - cameraPosition;
        float w = max(aA.w * 3.2, length(v) * uPx * 3.0);
        p += normalize(cross(d, v)) * position.x * w + d * (position.y * 2.0 - 1.0) * w * 0.12;
        vS = position.x; vB = aB.w; vP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
      fragmentShader: /* glsl */`
      precision highp float;
      ${ATMOS_PARS}
      uniform float uLevel; uniform vec2 uLayerY; uniform sampler2D uCloud, uCloudMeta; uniform vec3 uScreen; uniform vec2 uUvScale;
      varying float vS, vB; varying highp vec3 vP;
      void main(){
        float x = abs(vS), core = 1.0 - smoothstep(0.1, 0.34, x), halo = exp(-x * x * 7.0) * 0.16 * (1.0 - x);
        float inside = exp(-max(vP.y - uLayerY.x, 0.0) / 170.0);
        float vis = 1.0;
        if (uScreen.z > 0.5) {
          vec2 uv = gl_FragCoord.xy / uScreen.xy;
          float tc = texture2D(uCloudMeta, uv / uUvScale).x * 1000.0;
          if (tc < distance(vP, cameraPosition) - 250.0) vis = 1.0 - texture2D(uCloud, uv).a;
        }
        float a = (core * 14.0 + halo * 5.0) * vB * uLevel * inside * vis * (1.0 - atmosAmount(vP));
        gl_FragColor = vec4(mix(vec3(0.5, 0.62, 1.0), vec3(0.92, 0.95, 1.0), core) * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const m = this.object = new THREE.Mesh(g, this.material);
    m.name = 'eclair'; m.frustumCulled = false; m.renderOrder = -800; m.visible = false;
    this.lastId = 0;
  }

  #segment(x0, y0, z0, x1, y1, z1, w, b) {
    if (this.n >= MAX) return;
    const o = this.n++ * 4, { a, b: e } = this;
    a[o] = x0; a[o + 1] = y0; a[o + 2] = z0; a[o + 3] = w; e[o] = x1; e[o + 1] = y1; e[o + 2] = z1; e[o + 3] = b;
  }

  /** Marche aléatoire dirigée ; `depth` limite les ramifications. */
  #branch(x, y, z, tx, ty, tz, w, b, steps, depth) {
    const r = this.rng;
    let kx = 0, kz = 0;
    for (let i = 0; i < steps; i++) {
      const left = steps - i, sx = (tx - x) / left, sy = (ty - y) / left, sz = (tz - z) / left;
      const len = Math.hypot(sx, sy, sz), j = i === steps - 1 ? 0 : len * 0.85;
      kx = kx * 0.35 + (r() - 0.5) * j; kz = kz * 0.35 + (r() - 0.5) * j;
      const nx = x + sx + kx, ny = y + sy + (r() - 0.5) * j * 0.45, nz = z + sz + kz;
      this.#segment(x, y, z, nx, ny, nz, w, b);
      if (depth > 0 && r() < 0.2 && i > 1) {
        const l = (steps - i) * len * (0.35 + r() * 0.4), a = r() * 6.283;
        this.#branch(nx, ny, nz, nx + Math.cos(a) * l * 0.7, ny + (ty > y ? 1 : -1) * l * 0.6, nz + Math.sin(a) * l * 0.7, w * 0.55, b * 0.38, 5 + Math.floor(r() * 9), depth - 1);
      }
      x = nx; y = ny; z = nz;
    }
  }

  /** Nouveau coup de foudre décrit par WeatherSystem.flash. */
  #build(f) {
    const r = this.rng, p = f.position; this.n = 0;
    if (f.toGround) this.#branch(p.x, p.y, p.z, p.x + (r() - 0.5) * 900, f.ground, p.z + (r() - 0.5) * 900, 1.7, 1, 46, 2);
    else {
      const a = r() * 6.283, l = 1500 + r() * 1800, y = this.field.base - 40;
      this.#branch(p.x - Math.cos(a) * l * 0.5, y + 60, p.z - Math.sin(a) * l * 0.5, p.x + Math.cos(a) * l * 0.5, y - 120, p.z + Math.sin(a) * l * 0.5, 1.3, 0.8, 46, 2);
    }
    this.geometry.instanceCount = this.n;
    this.aA.needsUpdate = this.aB.needsUpdate = true;
  }

  /** volumetric : instance VolumetricClouds active, ou null. */
  update(flash, volumetric) {
    if (flash.id !== this.lastId) { this.lastId = flash.id; if (flash.id) this.#build(flash); }
    const on = flash.t < 1.6 && flash.level > 0.01 && this.n > 0, u = this.uniforms;
    this.object.visible = on;
    if (!on) return;
    const { camera, size } = this.ctx;
    u.uLevel.value = flash.level;
    u.uPx.value = 1 / (camera.projectionMatrix.elements[5] * size.h * size.dpr * 0.5);
    u.uLayerY.value.set(this.field.base, this.field.top);
    if (volumetric) {
      u.uCloud.value = volumetric.rtFull.texture; u.uCloudMeta.value = volumetric.rtMarch.textures[1];
      u.uUvScale.value.copy(volumetric.ray.uUvScale.value);
      u.uScreen.value.set(volumetric.rtFull.width, volumetric.rtFull.height, 1);
    } else u.uScreen.value.z = 0;
  }

  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
