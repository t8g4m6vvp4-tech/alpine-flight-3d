import * as THREE from 'three';

const W = 1024, H = 448, TAU = Math.PI * 2;
const FONT = '"Arial Narrow", Arial, sans-serif';

/** Dispositions : [type, x, y, rayon | [largeur, hauteur]]. */
const LAYOUT = {
  trainer: { base: '#23272d', trim: '#3a3f47', items: [['asi', 130, 120, 84], ['adi', 318, 120, 88], ['alt', 506, 120, 84], ['turn', 130, 316, 84], ['hdg', 318, 316, 88], ['vsi', 506, 316, 84], ['rpm', 672, 104, 64], ['fuel', 672, 250, 56], ['radio', 866, 128, [230, 170]], ['switches', 800, 372, [420, 76]]] },
  aero: { base: '#15171a', trim: '#b3121c', items: [['asi', 180, 200, 118], ['alt', 844, 200, 118], ['g', 512, 150, 104], ['rpm', 372, 340, 74], ['fuel', 652, 340, 74], ['switches', 512, 28, [300, 36]]] },
  fighter: { base: '#2a2f33', trim: '#14171a', items: [['pfd', 188, 214, [320, 340]], ['radar', 512, 246, [288, 330]], ['eng', 836, 214, [320, 340]], ['switches', 512, 36, [288, 48]]] },
};
const MAX = { trainer: { kt: 180, rpm: 2700, vne: 152 }, aero: { kt: 280, rpm: 2700, vne: 229 }, fighter: { kt: 800, rpm: 100, vne: 797 } };

export class Instruments {
  constructor(id) {
    this.id = id; this.L = LAYOUT[id]; this.max = MAX[id];
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    this.bg = mk(); this.cv = mk();
    this.g = this.cv.getContext('2d');
    this.drawStatic(this.bg.getContext('2d'));
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mat = new THREE.MeshStandardMaterial({ map: this.tex, emissiveMap: this.tex, emissive: 0xffffff, emissiveIntensity: id === 'fighter' ? 0.75 : 0.3, roughness: 0.4, metalness: 0 });
    this.t = 0; this.sweep = 0;
    this.draw(REST);
  }
  /** Au plus 10 rafraîchissements par seconde. */
  update(dt, s) { this.t += dt; if (this.t < 0.1) return; this.sweep = (this.sweep + this.t) % 4; this.t = 0; this.draw(s); }

  drawStatic(g) {
    const { base, trim, items } = this.L;
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    g.strokeStyle = trim; g.lineWidth = 6; g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 900; i++) g.fillRect((i * 397) % W, (i * 211) % H, 2, 2);
    for (const [x, y] of [[20, 20], [W - 20, 20], [20, H - 20], [W - 20, H - 20], [W / 2, H - 16]]) this.screw(g, x, y);
    for (const [t, x, y, r] of items) {
      if (Array.isArray(r)) { this.staticBox(g, t, x, y, r[0], r[1]); continue; }
      g.fillStyle = '#4a5058'; g.beginPath(); g.arc(x, y, r + 7, 0, TAU); g.fill();
      g.fillStyle = '#08090b'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      for (const a of [0.785, 2.356, 3.927, 5.498]) this.screw(g, x + Math.cos(a) * (r + 13), y + Math.sin(a) * (r + 13));
      if (t === 'asi') { this.arc(g, x, y, r, 0.17, 0.62, '#23b14d'); this.arc(g, x, y, r, 0.62, 0.84, '#f2c21b'); this.dial(g, x, y, r, 0, this.max.kt, this.max.kt > 200 ? 40 : 20, 1, 'kt', 0.75); this.arc(g, x, y, r, this.max.vne / this.max.kt, this.max.vne / this.max.kt + 0.012, '#ff2a20', 14); }
      if (t === 'alt') this.dial(g, x, y, r, 0, 10, 1, 1, 'm ×100', 1, true);
      if (t === 'vsi') { this.dial(g, x, y, r, -10, 10, 5, 1, 'm/s', 0.9); }
      if (t === 'rpm') { this.arc(g, x, y, r, 0.6, 0.88, '#23b14d'); this.arc(g, x, y, r, 0.96, 1, '#ff2a20', 10); this.dial(g, x, y, r, 0, 28, 7, 1, 'tr/min', 0.75); }
      if (t === 'fuel') this.dial(g, x, y, r, 0, 4, 1, 1, 'carb.', 0.5);
      if (t === 'g') { this.arc(g, x, y, r, 0.9, 1, '#ff2a20', 9); this.arc(g, x, y, r, 0, 0.1, '#ff2a20', 9); this.dial(g, x, y, r, -10, 10, 2, 1, 'G', 0.85); }
      if (t === 'turn') { g.fillStyle = '#dfe5ea'; g.font = `600 ${r * 0.16}px ${FONT}`; g.textAlign = 'center'; g.fillText('2 MIN', x, y + r * 0.82); g.fillStyle = '#d8dde2'; g.fillRect(x - r * 0.42, y + r * 0.4, r * 0.84, r * 0.2); }
    }
  }
  screw(g, x, y) { g.fillStyle = '#6b727a'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); g.strokeStyle = '#1c1f23'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 3.4, y - 2); g.lineTo(x + 3.4, y + 2); g.stroke(); }
  /** Fraction 0..1 → angle ; span = part du tour. */
  ang(f, span) { return -Math.PI / 2 + (f - 0.5) * TAU * span; }
  arc(g, x, y, r, a, b, c, w = 7) { const s = 0.75; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r * 0.93, this.ang(a, s), this.ang(b, s)); g.stroke(); }
  dial(g, x, y, r, a, b, major, minorDiv, label, span, full) {
    g.strokeStyle = '#f0f3f5'; g.fillStyle = '#f0f3f5'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = Math.round((b - a) / major);
    for (let i = 0; i <= n * 5; i++) {
      const f = i / (n * 5), q = full ? -Math.PI / 2 + f * TAU : this.ang(f, span), M = i % 5 === 0;
      g.lineWidth = M ? 3 : 1.5; g.beginPath(); g.moveTo(x + Math.cos(q) * r * 0.95, y + Math.sin(q) * r * 0.95); g.lineTo(x + Math.cos(q) * r * (M ? 0.8 : 0.87), y + Math.sin(q) * r * (M ? 0.8 : 0.87)); g.stroke();
      if (M && !(full && i === n * 5)) { g.font = `700 ${r * 0.21}px ${FONT}`; g.fillText(String(Math.round(a + (b - a) * f)), x + Math.cos(q) * r * 0.62, y + Math.sin(q) * r * 0.62); }
    }
    g.font = `600 ${r * 0.16}px ${FONT}`; g.fillStyle = '#9fb0bd'; g.fillText(label, x, y + r * 0.34);
  }
  staticBox(g, t, x, y, w, h) {
    const X = x - w / 2, Y = y - h / 2;
    if (t === 'switches') {
      const n = Math.round(w / 46);
      for (let i = 0; i < n; i++) { const c = X + (i + 0.5) * (w / n); g.fillStyle = '#0c0e10'; g.fillRect(c - 11, y - h * 0.4, 22, h * 0.8); g.fillStyle = i % 5 === 0 ? '#d32118' : i % 3 === 0 ? '#e9b51c' : '#c8d0d6'; g.fillRect(c - 7, y - h * (i % 2 ? 0.3 : 0.02), 14, h * 0.32); }
      return;
    }
    g.fillStyle = '#0a0c0e'; g.fillRect(X - 14, Y - 14, w + 28, h + 28);
    g.fillStyle = '#596169'; for (let i = 0; i < 6; i++) { g.fillRect(X + (i + 0.5) * w / 6 - 9, Y - 11, 18, 7); g.fillRect(X + (i + 0.5) * w / 6 - 9, Y + h + 4, 18, 7); }
    g.fillStyle = '#04110c'; g.fillRect(X, Y, w, h);
  }
  needle(x, y, a, l, w, c = '#ffffff', tail = 0.2) {
    const g = this.g; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(-l * tail, -w); g.lineTo(l * 0.8, -w * 0.7); g.lineTo(l, 0); g.lineTo(l * 0.8, w * 0.7); g.lineTo(-l * tail, w); g.fill();
    g.fillStyle = '#2b2f34'; g.beginPath(); g.arc(0, 0, w * 2.2, 0, TAU); g.fill(); g.restore();
  }
  horizon(x, y, rx, ry, s, square) {
    const g = this.g, k = ry / 28, p = Math.max(-60, Math.min(60, s.pitchDeg || 0));
    g.save(); g.beginPath(); if (square) g.rect(x - rx, y - ry, rx * 2, ry * 2); else g.arc(x, y, rx, 0, TAU); g.clip();
    g.translate(x, y); g.rotate(-(s.rollDeg || 0) / 57.2958);
    const R = 3 * (rx + ry), oy = p * k;
    g.fillStyle = '#2f86d6'; g.fillRect(-R, -R + oy, 2 * R, R); g.fillStyle = '#7a4a22'; g.fillRect(-R, oy, 2 * R, R);
    g.fillStyle = '#fff'; g.fillRect(-R, oy - 1.5, 2 * R, 3);
    for (let d = -60; d <= 60; d += 10) if (d) { const l = d % 20 ? ry * 0.22 : ry * 0.38; g.fillRect(-l, oy - d * k - 1, 2 * l, 2); }
    g.restore();
    g.fillStyle = '#ffb000'; g.fillRect(x - rx * 0.6, y - 3, rx * 0.36, 6); g.fillRect(x + rx * 0.24, y - 3, rx * 0.36, 6); g.fillRect(x - 4, y - 4, 8, 8);
  }
  draw(s) {
    const g = this.g, id = this.id; g.drawImage(this.bg, 0, 0);
    const kt = (s.ias || 0) * 1.9438, altM = s.position?.y || 0;
    for (const [t, x, y, r] of this.L.items) {
      if (t === 'asi') this.needle(x, y, this.ang(Math.min(1, kt / this.max.kt), 0.75), r * 0.82, r * 0.05);
      else if (t === 'adi') this.horizon(x, y, r * 0.94, r * 0.94, s);
      else if (t === 'alt') { this.needle(x, y, -Math.PI / 2 + ((altM / 10000) % 1) * TAU, r * 0.5, r * 0.07); this.needle(x, y, -Math.PI / 2 + ((altM / 1000) % 1) * TAU, r * 0.85, r * 0.045); }
      else if (t === 'vsi') this.needle(x, y, this.ang((Math.max(-10, Math.min(10, s.verticalSpeed || 0)) + 10) / 20, 0.9), r * 0.82, r * 0.05);
      else if (t === 'rpm') this.needle(x, y, this.ang(Math.min(1, (s.rpm || 0) * 27 / 28), 0.75), r * 0.8, r * 0.055);
      else if (t === 'fuel') this.needle(x, y, this.ang(0.78, 0.5), r * 0.75, r * 0.05);
      else if (t === 'g') this.needle(x, y, this.ang((Math.max(-10, Math.min(10, s.gForce ?? 1)) + 10) / 20, 0.85), r * 0.82, r * 0.05);
      else if (t === 'turn') {
        g.save(); g.translate(x, y); g.rotate(Math.max(-0.6, Math.min(0.6, -(s.angularVelocity?.y || 0) * 3))); g.fillStyle = '#f4f6f8'; g.fillRect(-r * 0.7, -r * 0.035, r * 1.4, r * 0.07); g.beginPath(); g.arc(0, 0, r * 0.12, 0, TAU); g.fill(); g.fillRect(-r * 0.03, -r * 0.32, r * 0.06, r * 0.3); g.restore();
        g.fillStyle = '#101316'; g.beginPath(); g.arc(x + Math.max(-1, Math.min(1, (s.beta || 0) * 5)) * r * 0.33, y + r * 0.5, r * 0.09, 0, TAU); g.fill();
      } else if (t === 'hdg') {
        g.save(); g.translate(x, y); g.rotate(-(s.heading || 0) / 57.2958); g.fillStyle = '#f0f3f5'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${r * 0.23}px ${FONT}`;
        for (let i = 0; i < 36; i++) { g.fillRect(-1, -r * 0.95, 2, i % 3 ? r * 0.08 : r * 0.14); if (i % 3 === 0) g.fillText(CARD[i / 3], 0, -r * 0.66); g.rotate(TAU / 36); }
        g.restore(); g.fillStyle = '#ffb000'; g.beginPath(); g.moveTo(x, y - r * 0.42); g.lineTo(x + r * 0.13, y + r * 0.25); g.lineTo(x - r * 0.13, y + r * 0.25); g.fill();
      } else if (t === 'radio') {
        g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffa21f'; g.font = `700 32px ${FONT}`; g.fillText('123.500', x - 104, y - 54); g.fillText('118.250', x + 6, y - 54);
        g.fillStyle = '#3df08a'; g.font = `600 27px ${FONT}`; g.fillText('CAP', x - 104, y - 4); g.fillText(String(Math.round(s.heading || 0)).padStart(3, '0') + '°', x - 20, y - 4); g.fillText('ALT', x - 104, y + 36); g.fillText(Math.round(altM) + ' m', x - 20, y + 36);
      } else if (t === 'pfd') {
        this.horizon(x, y - 14, r[0] * 0.31, r[1] * 0.42, s, true);
        g.fillStyle = '#3dff9a'; g.font = `700 26px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(String(Math.round(kt)), x - r[0] / 2 + 6, y - 14); g.textAlign = 'right'; g.fillText(String(Math.round(altM)), x + r[0] / 2 - 4, y - 14);
        g.textAlign = 'center'; g.fillText(String(Math.round(s.heading || 0)).padStart(3, '0'), x, y + r[1] / 2 - 14); g.textAlign = 'left'; g.font = `600 20px ${FONT}`; g.fillText('M ' + (s.mach || 0).toFixed(2), x - r[0] / 2 + 6, y + 50); g.fillText('G ' + (s.gForce ?? 1).toFixed(1), x - r[0] / 2 + 6, y + 78);
      } else if (t === 'radar') {
        const cy = y + r[1] * 0.4; g.strokeStyle = '#1f9d62'; g.lineWidth = 2;
        for (let i = 1; i < 5; i++) { g.beginPath(); g.arc(x, cy, i * r[1] * 0.19, -Math.PI * 0.82, -Math.PI * 0.18); g.stroke(); }
        const a = -Math.PI / 2 + Math.sin(this.sweep * Math.PI / 2) * 1.0; g.strokeStyle = '#5dffb0'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, cy); g.lineTo(x + Math.cos(a) * r[1] * 0.78, cy + Math.sin(a) * r[1] * 0.78); g.stroke();
        g.fillStyle = '#ffe14a'; g.beginPath(); g.moveTo(x, cy - 12); g.lineTo(x + 9, cy + 10); g.lineTo(x - 9, cy + 10); g.fill();
        g.fillStyle = '#3dff9a'; g.font = `600 20px ${FONT}`; g.textAlign = 'center'; g.fillText('EXERCICE', x, y - r[1] / 2 + 16);
      } else if (t === 'eng') {
        const n = Math.min(1.05, s.rpm || 0), ab = s.afterburner || 0;
        for (let i = 0; i < 2; i++) { const X = x + (i ? 72 : -72); g.strokeStyle = '#1e3a30'; g.lineWidth = 14; g.beginPath(); g.arc(X, y - 74, 50, Math.PI * 0.75, Math.PI * 2.25); g.stroke(); g.strokeStyle = ab > 0.1 ? '#ff9a2a' : '#3dff9a'; g.beginPath(); g.arc(X, y - 74, 50, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * n / 1.05)); g.stroke(); g.fillStyle = '#e8fff4'; g.font = `700 28px ${FONT}`; g.textAlign = 'center'; g.fillText(String(Math.round(n * 100)), X, y - 70); }
        const G = s.gear ?? 1; g.font = `700 22px ${FONT}`; g.fillStyle = G > 0.98 ? '#3dff9a' : G < 0.02 ? '#3a4a44' : '#ff5040';
        for (let i = -1; i < 2; i++) { g.beginPath(); g.arc(x + i * 38, y + (i ? 76 : 44), 12, 0, TAU); g.fill(); }
        g.fillStyle = ab > 0.1 ? '#ff9a2a' : '#2f4d42'; g.fillText('PC', x - 110, y + 60); g.fillStyle = (s.airbrake || 0) > 0.05 ? '#ffe14a' : '#2f4d42'; g.fillText('AF', x + 110, y + 60);
        g.fillStyle = '#3dff9a'; g.fillText('CARB 3850', x, y + 128);
      }
    }
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.mat.dispose(); }
}
const CARD = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'O', '30', '33'];
const REST = { rpm: 0, gForce: 1, gear: 1 };
