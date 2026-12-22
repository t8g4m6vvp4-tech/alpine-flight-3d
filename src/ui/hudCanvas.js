/** Instruments dessinés : horizon artificiel (avec aiguilles d'approche) et ruban de cap. Aucun objet créé par image. */
import { clamp, wrap180, wrap360 } from './nav.js';

const FONT = '-apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif';
const D = Math.PI / 180, AMBER = '#ffb547', ICE = '#9fd6ff';
export const BALL = { w: 108, h: 92, x: 50, y: 41, r: 37, ppd: 1.35 };

export function sizeCanvas(c, w, h, dpr) {
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  c.style.width = `${w}px`; c.style.height = `${h}px`;
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

/** pitch/roll en degrés ; ap : écarts { loc, glide } ou null. */
export function drawBall(g, pitch, roll, ap) {
  const { w, h, x, y, r, ppd } = BALL;
  g.clearRect(0, 0, w, h);
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.clip();
  g.translate(x, y); g.rotate(-roll * D);
  const o = clamp(pitch * ppd, -r + 5, r - 5);                 // un liseré de ciel ou de sol reste toujours visible
  g.fillStyle = 'rgba(72,136,196,.82)'; g.fillRect(-r, -r, 2 * r, r + o);
  g.fillStyle = 'rgba(88,68,48,.9)'; g.fillRect(-r, o, 2 * r, 2 * r);
  g.fillStyle = '#fff'; g.fillRect(-r, o - 0.75, 2 * r, 1.5);
  const base = pitch * ppd, first = Math.ceil((pitch - r / ppd) / 10) * 10;
  g.fillStyle = 'rgba(255,255,255,.75)';
  for (let a = first; a <= pitch + r / ppd; a += 10) {
    if (!a || a > 90 || a < -90) continue;
    const l = a % 20 ? 5 : 9;
    g.fillRect(-l, base - a * ppd - 0.5, 2 * l, 1);
  }
  g.restore();
  // couronne : graduations fixes, repère d'inclinaison mobile
  g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.42)';
  g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath();
  for (let a = -60; a <= 60; a += 30) { const s = Math.sin(a * D), c = -Math.cos(a * D), k = a ? 4 : 6; g.moveTo(x + s * r, y + c * r); g.lineTo(x + s * (r - k), y + c * (r - k)); }
  g.stroke();
  g.save(); g.translate(x, y); g.rotate(-roll * D); g.fillStyle = AMBER;
  g.beginPath(); g.moveTo(0, -r + 5.5); g.lineTo(-3.6, -r + 11.5); g.lineTo(3.6, -r + 11.5); g.fill(); g.restore();
  // maquette
  g.strokeStyle = AMBER; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x - 21, y); g.lineTo(x - 9, y); g.lineTo(x - 5, y + 4.5); g.moveTo(x + 21, y); g.lineTo(x + 9, y); g.lineTo(x + 5, y + 4.5); g.stroke();
  g.fillStyle = AMBER; g.fillRect(x - 1.1, y - 1.1, 2.2, 2.2);
  if (!ap) return;
  // aiguilles d'approche : le losange indique où se trouvent l'axe et le plan
  g.fillStyle = 'rgba(255,255,255,.6)';
  for (let k = -2; k <= 2; k++) { if (!k) continue; g.beginPath(); g.arc(x + k * 15, 86, 1.3, 0, 7); g.arc(96, y + k * 14, 1.3, 0, 7); g.fill(); }
  g.fillRect(x - 0.5, 82, 1, 8); g.fillRect(92, y - 0.5, 8, 1);
  g.fillStyle = ICE;
  diamond(g, x - clamp(ap.loc / 4, -1, 1) * 30, 86); diamond(g, 96, y + clamp(ap.glide / 1.4, -1, 1) * 28);
}
function diamond(g, x, y) { g.beginPath(); g.moveTo(x, y - 4.6); g.lineTo(x + 4.6, y); g.lineTo(x, y + 4.6); g.lineTo(x - 4.6, y); g.fill(); }

const CARD = { 0: 'N', 90: 'E', 180: 'S', 270: 'O' };
export const TAPE_H = 34;
/**
 * Ruban de cap magnétique, 72° visibles. marks : [{ on, heading (magnétique), kind: 'target'|'runway'|'field' }].
 * La cible reste épinglée au bord quand elle sort du ruban.
 */
export function drawTape(g, w, hdg, marks) {
  const c = w / 2, ppd = w / 72;
  g.clearRect(0, 0, w, TAPE_H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,.62)';
  for (let a = Math.ceil((hdg - 36) / 5) * 5; a <= hdg + 36; a += 5) {
    const x = c + (a - hdg) * ppd, fade = Math.min(1, (c - Math.abs(x - c)) / 26);
    if (fade <= 0) continue;
    g.globalAlpha = fade;
    const l = a % 10 ? 3 : 5.5;
    g.fillRect(x - 0.5, 0, 1, l);
    if (a % 30 === 0 && Math.abs(x - c) > 27) {
      const n = wrap360(a), card = CARD[n];
      g.font = `${card ? 700 : 500} ${card ? 13 : 11.5}px ${FONT}`;
      g.fillStyle = card ? '#fff' : 'rgba(255,255,255,.8)';
      g.fillText(card || LABEL[n / 30], x, 14); g.fillStyle = 'rgba(255,255,255,.62)';
    }
  }
  g.globalAlpha = 1;
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    if (!m.on) continue;
    const d = wrap180(m.heading - hdg), lim = 36 - 7 / ppd, out = Math.abs(d) > lim;
    if (out && m.kind === 'field') continue;
    const x = c + clamp(d, -lim, lim) * ppd;
    if (m.kind === 'field') { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x - 3, 27, 1.4, 6); g.fillRect(x + 1.6, 27, 1.4, 6); continue; }
    g.fillStyle = m.kind === 'runway' ? ICE : AMBER;
    g.beginPath();
    if (out) { const s = Math.sign(d); g.moveTo(x + 6 * s, 29); g.lineTo(x - 2 * s, 24.500); g.lineTo(x - 2 * s, 33.500); }
    else { g.moveTo(x, 23.500); g.lineTo(x + 5.2, 28.800); g.lineTo(x, 34); g.lineTo(x - 5.2, 28.800); }
    g.fill();
  }
  // lecture centrale
  g.fillStyle = 'rgba(9,17,27,.86)'; g.beginPath(); g.roundRect(c - 23, 2, 46, 20, 7); g.fill();
  g.fillStyle = '#fff'; g.font = `700 14px ${FONT}`; g.fillText(NUM[Math.round(hdg) % 360], c, 12.5);
}
const LABEL = Array.from({ length: 12 }, (_, i) => String(i * 3).padStart(2, '0'));
const NUM = Array.from({ length: 360 }, (_, i) => String(i).padStart(3, '0'));
