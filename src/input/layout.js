/** Disposition des commandes : fonction pure (points CSS), testée sous node. Positions = centres. */
import { clamp } from './curves.js';

/** Encombrement visuel de chaque commande à l'échelle 1. `util` : rangée du haut, jamais mise en miroir. */
export const SIZE = {
  throttle: { w: 56, h: 232 },
  rudder: { w: 156, h: 50 },
  stick: { w: 148, h: 148 },
  brake: { w: 48, h: 48 }, flaps: { w: 48, h: 48 }, gear: { w: 48, h: 48 }, airbrake: { w: 48, h: 48 }, smoke: { w: 48, h: 48 },
  pause: { w: 40, h: 40, util: true }, camera: { w: 40, h: 40, util: true }, hud: { w: 40, h: 40, util: true },
  engine: { w: 40, h: 40, util: true }, reset: { w: 40, h: 40, util: true }, recenter: { w: 40, h: 40, util: true },
};
export const IDS = Object.keys(SIZE);
export const MINIMAP = 136; // bas de la zone réservée en haut à gauche

/** Échelle automatique selon l'écran : 1 sur iPhone Pro Max, réduite sur petits écrans. */
export const autoScale = (w, h) => clamp(Math.min(w / 900, h / 420), 0.86, 1.15);

/**
 * @param o {w,h, insets:{l,r,t,b}, scale, leftHanded, custom:{id:{x,y}}}
 * @returns {Object} id → {x,y,s,w,h} (centre, échelle, taille à l'écran) + `zone` du joystick {x,y,w,h}
 */
export function computeLayout({ w, h, insets, scale = 1, leftHanded = false, custom = null }) {
  const k = autoScale(w, h) * scale;
  const ku = Math.max(k, 0.957);               // rangée du haut : cible tactile de 46 pt → jamais < 44
  // En gaucher on calcule pour droitier dans l'écran miroir, puis on retourne.
  const L = leftHanded ? insets.r : insets.l, R = leftHanded ? insets.l : insets.r;
  const bottom = h - insets.b - 6;
  const kt = Math.min(k, (bottom - MINIMAP - insets.t) / SIZE.throttle.h);
  const p = {};
  const put = (id, x, y, s) => { p[id] = { x, y, s, w: SIZE[id].w * s, h: SIZE[id].h * s }; };

  const tx = L + 8 + 28 * kt;
  put('throttle', tx, bottom - 116 * kt, kt);
  const rx = tx + 28 * kt + 14 * k;            // bord gauche du palonnier et de la rangée de boutons
  put('rudder', rx + 78 * k, bottom - 25 * k, k);
  const by = bottom - 50 * k - 34 * k;
  put('brake', rx + 24 * k, by, k);
  put('flaps', rx + 78 * k, by, k);
  put('gear', rx + 132 * k, by, k);
  put('airbrake', rx + 24 * k, by - 54 * k, k);
  put('smoke', rx + 78 * k, by - 54 * k, k);
  put('stick', w - R - 100 * k, bottom + 6 - 98 * k, k);

  const step = 46 * ku, ux = w - insets.r - 8 - 20 * ku, uy = insets.t + 8 + 20 * ku;
  put('pause', ux, uy, ku); put('camera', ux - step, uy, ku); put('hud', ux - 2 * step, uy, ku);
  put('engine', ux, uy + step, ku); put('reset', ux - step, uy + step, ku); put('recenter', ux - 2 * step, uy + step, ku);

  for (const id in p) {
    const q = p[id], c = custom?.[id];
    if (c && Number.isFinite(c.x) && Number.isFinite(c.y)) { q.x = c.x * w; q.y = c.y * h; }
    if (leftHanded && !SIZE[id].util) q.x = w - q.x;
    q.x = clamp(q.x, q.w / 2 + 2, w - q.w / 2 - 2);
    q.y = clamp(q.y, q.h / 2 + 2, h - q.h / 2 - 2);
  }

  // Zone d'apparition du joystick : large, prolongée jusqu'aux bords proches.
  const s = p.stick;
  let x0 = s.x - 165 * k, x1 = s.x + 165 * k, y0 = s.y - 190 * k, y1 = s.y + 150 * k;
  if (w - s.x < 240 * k) x1 = w;
  if (s.x < 240 * k) x0 = 0;
  if (h - s.y < 200 * k) y1 = h;
  // Ne pas mordre sur la rangée du haut ni sur la mini-carte dans la disposition par défaut.
  if (!custom?.stick) y0 = Math.max(y0, leftHanded ? MINIMAP : uy + step + 24 * ku);
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
  p.zone = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  return p;
}

/** Position écran → fraction mémorisée (toujours dans le repère droitier). */
export function toFraction(id, x, y, w, h, leftHanded) {
  const fx = leftHanded && !SIZE[id].util ? w - x : x;
  return { x: Math.round((fx / w) * 1e4) / 1e4, y: Math.round((y / h) * 1e4) / 1e4 };
}
