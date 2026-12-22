/** Place le HUD entre les commandes réellement affichées (pur, testé). Points CSS. */
export const STRIP = { w: 300, h: 92 };
const MAP = 128, GAP = 8;

/**
 * rects : input.occupiedRects() ; insets : { l, r, t, b }.
 * → { x, bottom, scale } du bandeau d'instruments (centre, bas, échelle) ; { tape } largeur du ruban de cap.
 */
export function corridor(rects, w, h, insets) {
  const bottom = h - Math.max(insets.b - 6, 6), cx = w / 2;
  let left = insets.l + GAP, right = w - insets.r - GAP, topRight = w - insets.r;
  for (const id in rects) {
    const r = rects[id];
    if (id === 'stickZone' || !r) continue;
    const mid = r.x + r.w / 2;
    if (r.y + r.h > bottom - STRIP.h - 4) { if (mid < cx) left = Math.max(left, r.x + r.w + GAP); else right = Math.min(right, r.x - GAP); }
    if (r.y < 76 && mid > cx) topRight = Math.min(topRight, r.x);
  }
  const room = Math.max(0, right - left);
  const centred = 2 * Math.min(cx - left, right - cx);
  const scale = Math.max(0.7, Math.min(1, Math.max(centred, Math.min(room, STRIP.w * 0.9)) / STRIP.w));
  const half = (STRIP.w * scale) / 2;
  const x = room >= 2 * half ? Math.min(Math.max(cx, left + half), right - half) : (left + right) / 2;
  const mapRight = insets.l + GAP + MAP - GAP;
  const tape = Math.max(150, Math.min(320, 2 * Math.min(cx - mapRight - GAP, topRight - cx - GAP)));
  return { x, bottom, scale, tape };
}
