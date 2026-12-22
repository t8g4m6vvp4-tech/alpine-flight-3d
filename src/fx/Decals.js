import { InstanceBuffer, quadGeometry } from './InstanceBuffer.js';
import { HEAD, OUT, VERT } from './shaders/common.js';

const MAX = 480, LIFE = 420;

/** i0/i1 : extrémités + opacités — i2 : normale, demi-largeur — i3 : naissance, genre (0 bande, 1 tache), couleur grise, rang */
const DECAL_VERT = VERT + /* glsl */`
uniform float uHead;
attribute vec4 i0, i1, i2, i3;
varying vec3 vQ; flat varying float vSpot; varying vec3 vLight; varying vec4 vFog; varying vec2 vW;
void main(){
  float age = uFx - i3.x, y = position.y;
  if (i2.w <= 0.0 || age > ${LIFE.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 d = i1.xyz - i0.xyz; float len = max(length(d), 1e-3); d /= len;
  vec3 s = normalize(cross(d, i2.xyz));
  vec3 p = mix(i0.xyz, i1.xyz, y) + s * position.x * i2.w + d * (y * 2.0 - 1.0) * (i3.y > 0.5 ? 0.0 : 0.04);
  vec3 v = cameraPosition - p; float dist = length(v);
  p += i2.xyz * 0.025;
  gl_Position = fxClip(p + v * min(0.012, 0.6 / dist));   // même pixel, devant le revêtement
  float room = mod(i3.w - uHead + ${MAX.toFixed(1)}, ${MAX.toFixed(1)});   // les plus anciens s'effacent avant d'être réécrits
  float a = mix(i0.w, i1.w, y) * (1.0 - smoothstep(${(LIFE * 0.7).toFixed(1)}, ${LIFE.toFixed(1)}, age)) * smoothstep(0.0, 40.0, room) * (1.0 - smoothstep(900.0, 1800.0, dist));
  vQ = vec3(position.x, y * 2.0 - 1.0, a); vSpot = i3.y; vW = p.xz;
  vLight = i3.z * (uSunColor * sunVisibility(p) * max(dot(i2.xyz, uSunDir), 0.0) / 3.14159 + fxAmbient(1.0));
  vFog = atmosFog(p);
}`;

const DECAL_FRAG = HEAD + /* glsl */`
varying vec3 vQ; flat varying float vSpot; varying vec3 vLight; varying vec4 vFog; varying vec2 vW;
void main(){
  vec4 n = texture2D(uNoise, vW * 0.35), m = texture2D(uNoise, vW * 0.09);
  float a = vSpot > 0.5
    ? 1.0 - smoothstep(0.25, 1.0, length(vQ.xy) + (n.r - 0.5) * 0.5 + (m.g - 0.5) * 0.5)
    : (1.0 - smoothstep(0.7, 1.0, abs(vQ.x))) * (0.72 + 0.28 * cos(vQ.x * 9.0)) * (0.6 + 0.6 * n.b);
  a *= vQ.z;
  if (a < 0.004) discard;
  vec3 c = vLight * vFog.a + vFog.rgb;
  ${OUT('c', 'a')}
}`;

/** Traces de pneus et sols brûlés : anneau de quads posés dans le plan local du terrain. */
export class Decals {
  constructor(kernel) {
    this.k = kernel; this.next = 0; this.until = 0; this.high = 0; this.data = new InstanceBuffer(MAX, 4);
    this.geometry = quadGeometry(false); this.data.bind(this.geometry);
    this.uHead = { value: 0 };
    this.material = kernel.material('fx-traces', DECAL_VERT, DECAL_FRAG, { uniforms: { uHead: this.uHead }, side: 2, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mesh = kernel.mesh('traces', this.geometry, this.material, -3);
  }

  /** Renvoie le rang, à repasser à stretch() pour allonger la bande. */
  add(ax, ay, az, bx, by, bz, n, half, alpha0, alpha1, spot, shade) {
    const s = this.next, a = this.data.array, o = s * 16; this.next = (s + 1) % MAX; this.uHead.value = this.next;
    a[o] = ax; a[o + 1] = ay; a[o + 2] = az; a[o + 3] = alpha0; a[o + 4] = bx; a[o + 5] = by; a[o + 6] = bz; a[o + 7] = alpha1;
    a[o + 8] = n.x; a[o + 9] = n.y; a[o + 10] = n.z; a[o + 11] = half; a[o + 12] = this.k.time; a[o + 13] = spot ? 1 : 0; a[o + 14] = shade; a[o + 15] = s;
    this.data.touch(s); this.until = this.k.time + LIFE; if (s >= this.high) this.high = s + 1;
    return s;
  }

  stretch(s, x, y, z, alpha) { const a = this.data.array, o = s * 16; a[o + 4] = x; a[o + 5] = y; a[o + 6] = z; a[o + 7] = alpha; this.data.touch(s); }

  update() { this.mesh.visible = this.k.time < this.until; this.geometry.instanceCount = this.high; }
  reset() { this.data.clear(); this.next = this.high = 0; this.until = 0; this.mesh.visible = false; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
