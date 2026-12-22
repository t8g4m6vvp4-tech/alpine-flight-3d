/** Tracés communs à la mini-carte et à la grande carte. v = { cx, cz, s (pt par m), w, h } : nord en haut. */
export const AMBER = '#ffb547', ICE = '#9fd6ff';
const D = Math.PI / 180;
export const sx = (v, x) => (x - v.cx) * v.s + v.w / 2;
export const sy = (v, z) => (z - v.cz) * v.s + v.h / 2;

/** Fond de carte : seule la partie visible est copiée. */
export function drawBase(g, v, img, size) {
  g.fillStyle = '#16222d'; g.fillRect(0, 0, v.w, v.h);
  if (!img) return;
  const half = size / 2, k = img.width / size;
  const x0 = Math.max(-half, v.cx - v.w / 2 / v.s), x1 = Math.min(half, v.cx + v.w / 2 / v.s), z0 = Math.max(-half, v.cz - v.h / 2 / v.s), z1 = Math.min(half, v.cz + v.h / 2 / v.s);
  if (x1 <= x0 || z1 <= z0) return;
  g.drawImage(img, (x0 + half) * k, (z0 + half) * k, (x1 - x0) * k, (z1 - z0) * k, sx(v, x0), sy(v, z0), (x1 - x0) * v.s, (z1 - z0) * v.s);
}

export function drawRunways(g, v, airports, guided, min = 12) {
  for (const a of airports) for (const r of a.runways) {
    const x = sx(v, r.x), y = sy(v, r.z);
    if (x < -40 || y < -40 || x > v.w + 40 || y > v.h + 40) continue;
    const l = Math.max(min, r.length * v.s) / 2, s = Math.sin(r.heading * D) * l, c = -Math.cos(r.heading * D) * l;
    const wd = Math.max(2.4, r.width * v.s);
    g.lineCap = 'butt';
    g.strokeStyle = 'rgba(9,17,27,.9)'; g.lineWidth = wd + 2.5; line(g, x - s, y - c, x + s, y + c);
    g.strokeStyle = a === guided ? ICE : '#fff'; g.lineWidth = wd; line(g, x - s, y - c, x + s, y + c);
  }
}
function line(g, a, b, c, d) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }

/** trail : { x, z: Float32Array, n, head } (tampon circulaire). */
export function drawTrail(g, v, t, px, pz) {
  if (!t.n) return;
  const N = t.x.length;
  g.beginPath();
  for (let i = 0; i < t.n; i++) { const k = (t.head - t.n + i + N) % N, x = sx(v, t.x[k]), y = sy(v, t.z[k]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.lineTo(sx(v, px), sy(v, pz));
  g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.6; g.stroke();
}

export function drawPlane(g, x, y, heading, size, color = AMBER) {
  g.save(); g.translate(x, y); g.rotate(heading * D); g.scale(size, size);
  g.beginPath(); g.moveTo(0, -1); g.lineTo(0.74, 0.86); g.lineTo(0, 0.48); g.lineTo(-0.74, 0.86); g.closePath();
  g.lineJoin = 'round'; g.strokeStyle = 'rgba(9,17,27,.9)'; g.lineWidth = 3 / size; g.stroke(); g.fillStyle = color; g.fill();
  g.restore();
}

/** Anneau de mission ; à l'extérieur du cadre, flèche au bord. Renvoie vrai si la cible est visible. */
export function drawTarget(g, v, x, z, color, inset = 9) {
  const px = sx(v, x), py = sy(v, z), hw = v.w / 2 - inset, hh = v.h / 2 - inset, dx = px - v.w / 2, dy = py - v.h / 2;
  const k = Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  if (k <= 1) {
    g.strokeStyle = 'rgba(9,17,27,.85)'; g.lineWidth = 5; g.beginPath(); g.arc(px, py, 5.500, 0, 7); g.stroke();
    g.strokeStyle = color; g.lineWidth = 2.4; g.stroke();
    return true;
  }
  g.save(); g.translate(v.w / 2 + dx / k, v.h / 2 + dy / k); g.rotate(Math.atan2(dy, dx));
  g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, -5.500); g.lineTo(-4, 5.500); g.closePath();
  g.strokeStyle = 'rgba(9,17,27,.85)'; g.lineWidth = 2.500; g.stroke(); g.fillStyle = color; g.fill(); g.restore();
  return false;
}
