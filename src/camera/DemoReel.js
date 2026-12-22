import { Vector3 } from 'three';
import { canSee, surfaceY } from './Clearance.js';
import { DEG, UP, aimAt, clamp } from './math.js';

const A = new Vector3(), B = new Vector3(), LAST = new Vector3();

/**
 * Bande de démonstration du menu : une suite de plans lents construits d'après world.meta. Chaque plan est
 * { at(t, p, cible), time, fov }, t de 0 à 1 ; plusieurs variantes sont évaluées et la plus dégagée est retenue.
 */
export class DemoReel {
  constructor(ctx) { this.ctx = ctx; this.list = null; this.i = -1; this.shot = null; this.t = 0; }

  /** Lieux retenus, alternés pour varier les échelles. */
  _program() {
    const m = this.ctx.world.meta, groups = [];
    const lakes = [...(m.lakes || [])].filter((l) => l.radius > 700).sort((a, b) => b.radius - a.radius).slice(0, 3);
    const peaks = [...(m.peaks || [])].sort((a, b) => b.y - a.y).slice(0, 5);
    const ponts = (m.bridges || []).filter((b) => b.type !== 'road' && b.clearance > 45).sort((a, b) => len(b) - len(a)).slice(0, 5);
    const towns = (m.towns || []).filter((t) => t.type !== 'hamlet').slice(0, 5);
    groups.push(lakes.map((l) => () => this._lake(l)), peaks.map((p) => () => this._peak(p)), ponts.map((b) => () => this._bridge(b)), towns.map((t) => () => this._town(t)), (m.canyons || []).map((c) => () => this._canyon(c)));
    const out = [];
    for (let k = 0; groups.some((g) => g.length > k); k++) for (const g of groups) if (g[k]) out.push(g[k]);
    return out;
  }

  next() {
    this.list ||= this._program();
    for (let n = 0; n < this.list.length; n++) {
      this.i = (this.i + 1) % this.list.length;
      const s = this.list[this.i]();
      if (s) { this.shot = s; this.t = 0; return; }
    }
    this.shot = { time: 60, fov: 45, at: (t, p, c) => { p.set(0, 0, 9000); p.y = surfaceY(this.ctx.world, 0, 9000) + 1200; c.set(0, p.y - 300, 0); } };
    this.t = 0;
  }

  /** Fin de plan imminente : 0 → 1 pendant la dernière `d` seconde. */
  ending(d) { return this.shot ? clamp(1 - (this.shot.time - this.t) / d, 0, 1) : 0; }

  update(dt, out, aspect) {
    if (!this.shot || this.t >= this.shot.time) this.next();
    this.t += dt;
    const s = this.shot; s.at(Math.min(1, this.t / s.time), out.p, A); out.fov = s.fov;
    aimAt(out, A, UP, s.nx || 0, s.ny || 0, aspect);
  }

  /** Meilleure variante : garde au sol suffisante partout et cible visible ; null si aucune n'est acceptable. */
  _pick(cands, clr) {
    const w = this.ctx.world, col = this.ctx.colliders; let best = null, top = 0.6;
    for (const c of cands) {
      let ok = 0; const N = 12;
      for (let i = 0; i <= N; i++) {
        c.at(i / N, A, B);
        const free = A.y - surfaceY(w, A.x, A.z);
        if (free < clr) { ok = -99; break; }
        if (i && col?.size && col.sweep(LAST, A, 4)) { ok = -99; break; }        // ni câble ni pile sur le trajet
        LAST.copy(A);
        if (canSee(w, A, B, 0, 24)) ok++;
      }
      const v = ok / (N + 1) + (c.bonus || 0);
      if (v > top) { top = v; best = c; }
    }
    return best;
  }

  /** Préfère un éclairage de côté ou dans le dos : regard d'azimut (dx, dz). */
  _light(dx, dz) { const s = this.ctx.env.sunDir, l = Math.hypot(dx, dz) * Math.hypot(s.x, s.z) || 1; return -0.22 * ((dx * s.x + dz * s.z) / l); }

  _lake(l) {
    const w = this.ctx.world, c = [];
    for (let i = 0; i < 48; i++) {
      const h = i * 7.5 * DEG, r = (i % 4) * 0.22 * l.radius, sx = Math.sin(h), sz = -Math.cos(h), n = i * 2.4;
      const x = l.x + Math.sin(n) * r, z = l.z + Math.cos(n) * r;
      let wet = 0; for (let k = 0; k < 4; k++) if (w.waterHeightAt(x + sx * k * 220, z + sz * k * 220) > -1e6) wet++;
      if (wet < 3) continue;
      let far = 0; for (let d = 2000; d <= 7000; d += 1000) far = Math.max(far, (w.heightAt(x + sx * d, z + sz * d) - l.level) / d);
      const y = l.level;
      c.push({ time: 17, fov: 46, ny: -0.02, bonus: Math.min(0.5, far) + this._light(sx, sz), at: (t, p, q) => { const d = t * 620; p.set(x + sx * d, y + 9 + 34 * t * t, z + sz * d); q.set(p.x + sx * 3000 + sz * 260 * (t - 0.5), y + 190 + 260 * t, p.z + sz * 3000 - sx * 260 * (t - 0.5)); } });
    }
    return this._pick(c, 4);
  }

  _peak(k) {
    const c = [];
    for (const r of [1300, 1900, 2600]) for (let i = 0; i < 12; i++) {
      const a0 = i * 30 * DEG, y = k.y + 60 + r * 0.1;
      c.push({ time: 18, fov: 44, ny: 0.12, bonus: this._light(-Math.sin(a0), -Math.cos(a0)) + r * 2e-5, at: (t, p, q) => { const a = a0 + t * 0.42; p.set(k.x + Math.sin(a) * r, y - 90 * t, k.z + Math.cos(a) * r); q.set(k.x, k.y - 0.06 * r, k.z); } });
    }
    return this._pick(c, 60);
  }

  _bridge(b) {
    const mx = (b.a[0] + b.b[0]) / 2, mz = (b.a[2] + b.b[2]) / 2, my = (b.a[1] + b.b[1]) / 2, L = len(b), ux = (b.b[0] - b.a[0]) / L, uz = (b.b[2] - b.a[2]) / L, c = [];
    // ouvrage et versants dans l'ombre : on montrera un autre lieu
    const w = this.ctx.world, sun = this.ctx.env.sunDir; let lit = 0;
    for (let i = 0; i < 9; i++) {
      const u = ((i % 3) - 1) * 0.4 * L, v = (Math.floor(i / 3) - 1) * 0.6 * L; A.set(mx + ux * u - uz * v, 0, mz + uz * u + ux * v); A.y = w.heightAt(A.x, A.z) + 4;
      B.copy(A).addScaledVector(sun, 4000); if (canSee(w, A, B, 0, 48)) lit++;
    }
    if (sun.y > 0.05 && lit < 4) return null;
    for (const s of [-1, 1]) for (const k of [0.75, 1.05, 1.4]) for (const dy of [-0.35, 0.12, 0.3]) for (const g of [-1, 1]) {
      const r = clamp(L * k, 170, 700), h = my + (dy < 0 ? Math.max(dy * b.clearance, -45) : dy * r);
      c.push({ time: 15, fov: 46, bonus: (dy < 0 ? 0.12 : 0) + this._light(uz * s, -ux * s), at: (t, p, q) => { const d = (t - 0.5) * 0.5 * L * g; p.set(mx - uz * r * s + ux * d, h + 10 * t, mz + ux * r * s + uz * d); q.set(mx + ux * d * 0.35, my - 6, mz + uz * d * 0.35); } });
    }
    return this._pick(c, 5);
  }

  _town(o) {
    const c = [], y = this.ctx.world.heightAt(o.x, o.z);
    for (const k of [2.2, 3]) for (let i = 0; i < 12; i++) {
      const a0 = i * 30 * DEG, r = clamp(o.radius * k, 550, 2600), h = y + r * 0.24;
      c.push({ time: 16, fov: 44, ny: -0.12, bonus: this._light(-Math.sin(a0), -Math.cos(a0)), at: (t, p, q) => { const a = a0 + t * 0.35; p.set(o.x + Math.sin(a) * r * (1 - 0.12 * t), h, o.z + Math.cos(a) * r * (1 - 0.12 * t)); q.set(o.x, y + 20, o.z); } });
    }
    return this._pick(c, 25);
  }

  _canyon(o) {
    const P = o.points, c = [], w = this.ctx.world;
    const at = (d, out, up) => {          // point lissé à la distance d (m) du départ
      let i = 0; while (i < P.length - 2 && d > seg(P, i)) d -= seg(P, i++);
      const t = clamp(d / seg(P, i), 0, 1); return out.set(P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t + up, P[i][2] + (P[i + 1][2] - P[i][2]) * t);
    };
    const soft = (d, out, up) => { let x = 0, y = 0, z = 0; for (let k = -3; k <= 3; k++) { at(d + k * 45, out, up); x += out.x; y += out.y; z += out.z; } return out.set(x / 7, y / 7, z / 7); };
    let total = 0; for (let i = 0; i < P.length - 1; i++) total += seg(P, i);
    for (let d0 = 300; d0 < total - 1100; d0 += total / 22) {
      soft(d0 + 300, A, 0);
      let wall = 0; for (let k = 0; k < 8; k++) wall += clamp((w.heightAt(A.x + Math.sin(k * 0.785) * o.width, A.z + Math.cos(k * 0.785) * o.width) - A.y) / 200, 0, 1.4) / 8;
      // une gorge dans l'ombre est illisible : il faut des parois éclairées dans le champ
      const sun = this.ctx.env.sunDir; let lit = 0;
      for (let k = 0; k < 9; k++) {
        soft(d0 + 250 + 110 * k, A, 0); const e = ((k % 3) - 1) * o.width * 0.6;
        A.x += e; A.z += e; A.y = Math.max(A.y + 70, w.heightAt(A.x, A.z) + 3);
        B.set(A.x + sun.x * 1500, A.y + sun.y * 1500, A.z + sun.z * 1500); if (canSee(w, A, B, 0, 30)) lit += 1 / 9;
      }
      if (sun.y > 0.05 && lit < 0.4) continue;
      c.push({ time: 17, fov: 52, bonus: wall + lit, at: (t, p, q) => { const d = d0 + t * 520; soft(d + 380, q, 60); soft(d, p, 135); } });
    }
    return this._pick(c, 14);
  }
}
const len = (b) => Math.hypot(b.b[0] - b.a[0], b.b[2] - b.a[2]) || 1;
const seg = (P, i) => Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][2] - P[i][2]) || 1;
