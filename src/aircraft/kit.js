import * as THREE from 'three';
import { emptyGeo, append, norm, sub } from './geom.js';

/**
 * Palette des pièces de détail : [couleur sRGB, rugosité, métal]. Toutes les pièces non peintes
 * partagent un seul matériau, ce qui limite les draw calls.
 */
const SWATCHES = {
  rubber: ['#17181a', 0.92, 0], steel: ['#b9bec4', 0.28, 1], darkMetal: ['#4a4d52', 0.42, 0.9], chrome: ['#eef1f4', 0.08, 1],
  black: ['#0c0d0f', 0.55, 0], void: ['#020203', 1, 0], interior: ['#2b2f35', 0.85, 0], interiorLight: ['#5a626b', 0.8, 0],
  leather: ['#7a4a2e', 0.6, 0], fabric: ['#2a3444', 0.95, 0], fabricRed: ['#8d1a1f', 0.9, 0], whitePaint: ['#eef0f2', 0.22, 0],
  redPaint: ['#c8141d', 0.22, 0], navyPaint: ['#0d1b3e', 0.22, 0], yellowPaint: ['#f5b800', 0.25, 0], greyPaint: ['#8d969f', 0.5, 0.05],
  suit: ['#4d5a3c', 0.9, 0], suitBlue: ['#1f3560', 0.88, 0], skin: ['#c98f6e', 0.65, 0], helmetWhite: ['#f2f3f4', 0.18, 0],
  visor: ['#1a1208', 0.05, 0.6], glove: ['#23262a', 0.8, 0], burnt: ['#5d4a3d', 0.4, 0.85], titanium: ['#7e7a76', 0.35, 0.95],
  ceramic: ['#3a3633', 0.75, 0.2], navRed: ['#ff2a1c', 0.1, 0], navGreen: ['#16d968', 0.1, 0], lensClear: ['#f4f6ff', 0.05, 0.3],
  bandBlue: ['#1669c9', 0.35, 0], carbon: ['#1b1d20', 0.3, 0.2], seatGrey: ['#3c4147', 0.7, 0], brass: ['#b58a3c', 0.3, 1],
};
const NAMES = Object.keys(SWATCHES), PW = 8, PH = Math.ceil(NAMES.length / PW);
const UV = Object.fromEntries(NAMES.map((n, i) => [n, [((i % PW) + 0.5) / PW, (Math.floor(i / PW) + 0.5) / PH]]));

let shared = null;
function detailTextures() {
  if (shared) return shared;
  const c = new Uint8Array(PW * PH * 4), o = new Uint8Array(PW * PH * 4);
  NAMES.forEach((n, i) => {
    const [hex, r, m] = SWATCHES[n], v = parseInt(hex.slice(1), 16);
    c.set([v >> 16, (v >> 8) & 255, v & 255, 255], i * 4); o.set([255, r * 255, m * 255, 255], i * 4);
  });
  const make = (d, srgb) => { const t = new THREE.DataTexture(d, PW, PH); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return (shared = { map: make(c, true), orm: make(o, false) });
}

/** Affecte une teinte de palette à une géométrie brute. */
export function tint(g, name) {
  const [u, v] = UV[name];
  for (let i = 0; i < g.uv.length; i += 2) { g.uv[i] = u; g.uv[i + 1] = v; }
  return g;
}

/** Verrière : réflexions conservées malgré la transparence (alpha prémultiplié, spéculaire non atténué). */
function makeGlass({ color = 0x9fb8c8, opacity = 0.16 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.03, metalness: 0, ior: 1.5, specularIntensity: 1, transparent: true, opacity, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    envMapIntensity: 1, side: THREE.FrontSide,
  });
  m.forceSinglePass = true;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float gf = pow(1.0 - saturate(abs(dot(normalize(normal), normalize(vViewPosition)))), 3.0);
      diffuseColor.a = mix(diffuseColor.a, 0.5, gf);
      outgoingLight = totalDiffuse * diffuseColor.a + totalSpecular;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'aircraft-glass';
  return m;
}

export function makeMaterials(atlas, ctx, { paint = {}, glass } = {}) {
  const eco = ctx.quality?.id === 'eco';
  const d = detailTextures();
  const aniso = Math.min(ctx.quality?.anisotropy || 4, ctx.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const tex = atlas.textures(aniso, !eco);
  const mats = {
    paint: new THREE.MeshPhysicalMaterial({
      map: tex.color, roughnessMap: tex.rough || null, normalMap: tex.normal || null, normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: tex.rough ? 1 : 0.32, metalness: 0, clearcoat: eco ? 0 : (paint.clearcoat ?? 1), clearcoatRoughness: paint.clearcoatRoughness ?? 0.05, envMapIntensity: 1,
    }),
    detail: new THREE.MeshStandardMaterial({ map: d.map, roughnessMap: d.orm, metalnessMap: d.orm, roughness: 1, metalness: 1 }),
    glass: makeGlass(glass),
  };
  const ownTextures = Object.values(tex);
  return {
    mats,
    setQuality(q) {
      const cc = q.id === 'eco' ? 0 : (paint.clearcoat ?? 1);
      if ((mats.paint.clearcoat > 0) !== (cc > 0)) mats.paint.needsUpdate = true;
      mats.paint.clearcoat = cc;
    },
    dispose() { for (const k in mats) mats[k].dispose(); for (const t of ownTextures) t?.dispose(); },
  };
}

/** Partie mobile : nœud + géométries par matériau (coordonnées avion, ramenées au pivot à la construction). */
class Part {
  constructor(name, pivot, parent) {
    this.name = name; this.pivot = pivot; this.node = new THREE.Group(); this.node.name = name; this.geos = {}; this.shadow = {};
    const o = parent ? parent.pivot : [0, 0, 0];
    this.node.position.set(pivot[0] - o[0], pivot[1] - o[1], pivot[2] - o[2]);
    this.rest = this.node.position.clone();
  }
  /** add('paint', geo…) ou add('detail:rubber', geo…). */
  add(mat, ...geos) {
    const [key, sw] = mat.split(':');
    const t = (this.geos[key] ||= emptyGeo());
    for (const g of geos.flat()) append(t, sw ? tint(g, sw) : g);
    return this;
  }
}

export class Kit {
  constructor() { this.group = new THREE.Group(); this.parts = []; this.tris = 0; }
  part(name, pivot = [0, 0, 0], parent = null) {
    const p = new Part(name, pivot, parent);
    (parent ? parent.node : this.group).add(p.node);
    this.parts.push(p);
    return p;
  }
  /** Partie articulée autour de l'axe a→b. part.turn(angle) sans allocation. */
  hinge(name, a, b, parent = null) {
    const p = this.part(name, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], parent);
    p.axis = new THREE.Vector3(...norm(sub(b, a)));
    p.turn = (ang) => p.node.quaternion.setFromAxisAngle(p.axis, ang);
    return p;
  }
  build(mats) {
    for (const p of this.parts) for (const key in p.geos) {
      const g = p.geos[key], n = g.pos.length / 3;
      if (!g.idx.length) continue;
      const pos = new Float32Array(g.pos), b = new THREE.BufferGeometry();
      for (let i = 0; i < n; i++) { pos[i * 3] -= p.pivot[0]; pos[i * 3 + 1] -= p.pivot[1]; pos[i * 3 + 2] -= p.pivot[2]; }
      b.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      b.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.nor), 3));
      b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.uv), 2));
      b.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx), 1));
      b.computeBoundingSphere();
      const m = new THREE.Mesh(b, mats[key]);
      m.name = p.name + ':' + key;
      m.receiveShadow = key === 'paint' || key === 'detail';
      m.castShadow = m.receiveShadow && !p.noShadow;
      if (key === 'glass') m.renderOrder = 5;
      p.node.add(m);
      (p.meshes ||= {})[key] = m;
      p.tris = (p.tris || 0) + g.idx.length / 3; this.tris += g.idx.length / 3;
      p.geos[key] = null;
    }
    return this.group;
  }
  dispose() { this.group.traverse((o) => o.geometry?.dispose()); this.group.removeFromParent(); }
}

/**
 * Halos lumineux (feux de navigation, éclats, phares) : un seul Points.
 * lights : [{ p:[x,y,z], color:hex, size:m, dir?:[x,y,z], kind:'nav'|'strobe'|'beacon'|'landing' }].
 */
export class LightGlow {
  constructor(lights) {
    this.lights = lights;
    const n = lights.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), dir = new Float32Array(n * 3);
    this.level = new Float32Array(n);
    const c = new THREE.Color(), size = new Float32Array(n);
    lights.forEach((l, i) => { pos.set(l.p, i * 3); c.set(l.color); col.set([c.r, c.g, c.b], i * 3); dir.set(l.dir || [0, 0, 0], i * 3); size[i] = l.size; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.attr = new THREE.BufferAttribute(this.level, 1); this.attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aLevel', this.attr);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 400 }, uNight: { value: 0 } },
      vertexShader: /* glsl */`
        precision highp float;
        attribute vec3 aCol, aDir; attribute float aSize, aLevel; uniform float uScale, uNight; varying vec3 vC;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float facing = 1.0;
          vec3 v = normalize(-mv.xyz);
          if (dot(aDir, aDir) > 0.01) facing = smoothstep(-0.25, 0.6, dot(normalize((modelViewMatrix * vec4(aDir, 0.0)).xyz), v));
          float dist = -mv.z;
          mv.xyz += v * min(0.12, dist * 0.1);
          gl_Position = projectionMatrix * mv;
          float s = aSize * mix(0.42, 1.0, uNight) * uScale / max(dist, 0.1);
          vC = aCol * aLevel * facing;
          gl_PointSize = aLevel * facing > 0.003 ? clamp(max(s, 3.0), 0.0, 220.0) : 0.0;
        }`,
      fragmentShader: /* glsl */`
        precision highp float; varying vec3 vC;
        void main(){
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float k = 1.0 - r;
          gl_FragColor = vec4(vC * (k * k * k * 0.9 + smoothstep(0.22, 0.0, r) * 2.2), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.name = 'lights'; this.points.renderOrder = 8; this.points.frustumCulled = false;
    this.points.onBeforeRender = (r, s, cam) => { this.mat.uniforms.uScale.value = r.getDrawingBufferSize(TMP2).y * 0.5 * cam.projectionMatrix.elements[5]; };
    this.t = 0;
  }
  update(dt, { night = 0, landing = 0 }) {
    this.t = (this.t + dt) % 60;
    const t = this.t, s = t % 1.2, strobe = s < 0.05 || (s > 0.16 && s < 0.21) ? 1 : 0, beacon = Math.pow(Math.max(0, Math.sin(t * 5.2)), 8);
    const base = 0.3 + night * 0.7;
    this.mat.uniforms.uNight.value = night;
    for (let i = 0; i < this.lights.length; i++) {
      const k = this.lights[i].kind;
      this.level[i] = k === 'nav' ? base : k === 'strobe' ? strobe * (1.2 + night) : k === 'beacon' ? beacon * base * 1.4 : landing * (0.3 + night * 0.7);
    }
    this.attr.needsUpdate = true;
  }
}
const TMP2 = new THREE.Vector2();

/** Disque d'hélice flou : traînées angulaires translucides. */
export function makePropDisc(radius, hub, blades, tip) {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), id = g.createImageData(S, S), D = id.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x + 0.5) / S * 2 - 1, dy = (y + 0.5) / S * 2 - 1, r = Math.hypot(dx, dy), k = (y * S + x) * 4;
    if (r > 1 || r * radius < hub) continue;
    const a = Math.atan2(dy, dx), lobe = 0.5 + 0.5 * Math.cos(a * blades), edge = Math.min(1, (1 - r) * 22);
    const band = r > 0.9 && r < 0.965;
    const al = edge * (0.07 + 0.26 * lobe ** 6 * (0.5 + r * 0.5) + 0.05 * (1 - r)) * (band ? 1.15 : 1);
    const c = band ? tip : [38, 40, 44];
    D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; D[k + 3] = al * 255;
  }
  g.putImageData(id, 0, 0);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, roughness: 0.45 });
  mat.forceSinglePass = true;
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), mat);
  mesh.name = 'propDisc'; mesh.renderOrder = 6; mesh.visible = false;
  return { mesh, mat, dispose() { map.dispose(); mat.dispose(); mesh.geometry.dispose(); } };
}
