/**
 * Illustration vectorielle d'Alpine Flight : générateur déterministe de sommets
 * (silhouette fractale, versant éclairé / versant à l'ombre, calotte de neige).
 * Utilisé par make-icons.mjs pour l'icône, l'écran de chargement et les écrans de démarrage.
 */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ligne brisée fractale de a vers b (déplacement du point milieu, vertical surtout). */
function jag(a, b, rough, depth, r) {
  let pts = [a, b];
  for (let d = 0; d < depth; d++) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const t = 0.38 + r() * 0.24;
      const k = (r() - 0.5) * rough * len;
      out.push([p[0] + (q[0] - p[0]) * t + k * 0.35, p[1] + (q[1] - p[1]) * t + k], q);
    }
    pts = out;
  }
  return pts;
}
const path = (pts) => 'M' + pts.map((p) => `${Math.round(p[0])} ${Math.round(p[1])}`).join('L') + 'Z';

/** Interpole l'abscisse d'une ligne descendante à la hauteur y. */
function xAt(line, y) {
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1], q = line[i];
    if ((p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]) return p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]);
  }
  return line[line.length - 1][0];
}
const above = (line, y) => line.filter((p) => p[1] < y);

/**
 * Un sommet. o = { x, y (cime), base, l, r (demi-largeurs), seed, snow (0..1), detail,
 *   c: { lit, shade, snowLit, snowShade, rib } } ; la lumière vient de la droite.
 */
export function peak(o) {
  const r = rng(o.seed), { x, y, base, c } = o, h = base - y, det = o.detail ?? 4;
  const top = [x, y];
  const left = jag(top, [x - o.l, base], 0.22, det, r);
  const right = jag(top, [x + o.r, base], 0.22, det, r);
  // Arête centrale : zigzag qui descend de la cime vers la base.
  const spine = [top];
  let sx = x, dir = 1;
  for (let k = 1; k <= 7; k++) {
    sx += dir * (0.035 + r() * 0.06) * h * (0.6 + k * 0.12); dir = -dir;
    spine.push([sx - (o.lean ?? 0.06) * h * (k / 7), y + h * (k / 7) ** 1.15]);
  }
  let s = `<path fill="${c.shade}" d="${path([...left, ...spine.slice().reverse()])}"/>`;
  s += `<path fill="${c.lit}" d="${path([...right, ...spine.slice().reverse()])}"/>`;
  // Contreforts : facettes secondaires qui accrochent la lumière ou l'ombre.
  if (o.ribs !== 0) {
    for (let k = 0; k < (o.ribs ?? 3); k++) {
      const f = 0.2 + k * 0.2 + r() * 0.06, y0 = y + h * f, y1 = y0 + h * (0.24 + r() * 0.2);
      const xs = xAt(spine, y0), xr = xAt(right, y0), xl = xAt(left, y0);
      const a = xs + (xr - xs) * (0.4 + r() * 0.25), b = xs - (xs - xl) * (0.35 + r() * 0.25);
      s += `<path fill="${c.shade}" opacity=".55" d="${path([[a, y0], [a + h * 0.1, y1], [a - h * 0.02, y1 - h * 0.05], [a - h * 0.09, y1]])}"/>`;
      s += `<path fill="${c.rib}" opacity=".5" d="${path([[b, y0], [b + h * 0.05, y1 - h * 0.04], [b - h * 0.01, y1 - h * 0.08], [b - h * 0.08, y1]])}"/>`;
    }
  }
  if (o.snow) {
    const ys = y + h * o.snow;
    const edge = (from, to) => {
      const n = 7, out = [];
      for (let i = 0; i <= n; i++) {
        const inner = i > 0 && i < n;
        const t = (i + (inner ? (r() - 0.5) * 0.7 : 0)) / n;
        const drip = inner ? (i % 2 ? 0.15 + r() * 0.75 : -0.1 - r() * 0.3) * h * o.snow * 0.42 : 0;
        out.push([from + (to - from) * t, ys + drip]);
      }
      return out;
    };
    const xs = xAt(spine, ys), xl = xAt(left, ys), xr = xAt(right, ys);
    s += `<path fill="${c.snowShade}" d="${path([...above(left, ys), ...edge(xl, xs), ...above(spine, ys).reverse()])}"/>`;
    s += `<path fill="${c.snowLit}" d="${path([...above(right, ys), ...edge(xr, xs), ...above(spine, ys).reverse()])}"/>`;
  }
  return s;
}

/** Crête continue lointaine ou forestière. pts = [[x,y]...] */
export function ridge(pts, base, fill, seed, rough = 0.2, depth = 4) {
  const r = rng(seed);
  let line = [pts[0]];
  for (let i = 1; i < pts.length; i++) line = line.concat(jag(pts[i - 1], pts[i], rough, depth, r).slice(1));
  return `<path fill="${fill}" d="${path([...line, [pts.at(-1)[0], base], [pts[0][0], base]])}"/>`;
}

/** Lisière de sapins : dents de tailles variées le long d'une crête douce. */
export function firs(x0, x1, yFn, base, fill, seed, size) {
  const r = rng(seed), out = [];
  for (let x = x0; x < x1;) {
    const w = size * (0.35 + r() * 0.3), h = size * (0.7 + r() * 0.9), y = yFn(x + w / 2);
    out.push([x, y], [x + w * 0.28, y - h * 0.45], [x + w * 0.2, y - h * 0.43], [x + w / 2, y - h], [x + w * 0.8, y - h * 0.43], [x + w * 0.72, y - h * 0.45], [x + w, y]);
    x += w * 0.92;
  }
  return `<path fill="${fill}" d="${path([...out, [x1, base], [x0, base]])}"/>`;
}

/**
 * Avion léger vu de dessus, nez vers le haut, envergure ~200, centré sur (0,0).
 * Moitié droite éclairée, moitié gauche dans l'ombre.
 */
export function plane({ lit = '#fff', shade = '#c9d3ea', accent = '#ff5a36', accentShade = '#c93a22', glass = '#1c2b52' } = {}) {
  const half = (m, body, acc) => {
    const p = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${m * a},${b}`);
    return `<path fill="${body}" d="${p('M0,-92C8,-88 12,-70 12.5,-46L13,-26L96,2C101,4 102,8 102,13L102,20L13,14L8,62L38,78C40,79 41,82 41,85L41,90L6,86L0,96Z')}"/>`
      + `<path fill="${acc}" d="${p('M78,-4.1L96,2C101,4 102,8 102,13L102,20L78,18.4Z')}"/>`
      + `<path fill="${acc}" d="${p('M0,-92C5,-89.5 8.4,-82 10.3,-71L0,-74Z')}"/>`;
  };
  return half(-1, shade, accentShade) + half(1, lit, accent)
    + `<path fill="${glass}" d="M0,-52C6,-50 8,-40 8,-26C8,-14 5,-6 0,-4C-5,-6 -8,-14 -8,-26C-8,-40 -6,-50 0,-52Z"/>`
    + `<path fill="#fff" opacity=".35" d="M1,-49C5,-46 6,-38 6,-28L1,-30Z"/>`
    + `<path fill="${accentShade}" d="M-2.2,52L2.2,52L2.6,96L-2.6,96Z"/>`;
}

const SKY = `<linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1840"/><stop offset=".3" stop-color="#2f3a7e"/><stop offset=".47" stop-color="#8a5a9c"/><stop offset=".6" stop-color="#ee8372"/><stop offset=".7" stop-color="#ffc27a"/><stop offset=".78" stop-color="#ffe6ae"/></linearGradient>`;

/** Scène de l'écran de chargement (1600 × 900, recadrée par « slice »). */
export function splashScene() {
  const far = { lit: '#e79a94', shade: '#a573a4', rib: '#c98aa4', snowLit: '#ffe3cd', snowShade: '#cfa0c0' };
  const mid = { lit: '#c26f80', shade: '#574a8c', rib: '#7a62a0', snowLit: '#fff0dc', snowShade: '#a7a3d8' };
  const near = { lit: '#6d4474', shade: '#2a2b62', rib: '#43407c', snowLit: '#ffd9c4', snowShade: '#7f84c6' };
  let s = `<defs>${SKY}<radialGradient id="g-sun"><stop offset="0" stop-color="#fffbe6"/><stop offset=".1" stop-color="#fff0b8" stop-opacity=".95"/><stop offset=".3" stop-color="#ffc37a" stop-opacity=".5"/><stop offset="1" stop-color="#ff9a6a" stop-opacity="0"/></radialGradient><linearGradient id="g-mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd2a8" stop-opacity="0"/><stop offset="1" stop-color="#ffcfae" stop-opacity=".75"/></linearGradient><linearGradient id="g-mist2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98cc0" stop-opacity="0"/><stop offset="1" stop-color="#a884c4" stop-opacity=".6"/></linearGradient><linearGradient id="g-dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1f50"/><stop offset="1" stop-color="#0a0f2a"/></linearGradient><linearGradient id="g-trail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".85"/></linearGradient></defs>`;
  s += '<rect width="1600" height="900" fill="url(#g-sky)"/>';
  s += '<circle cx="945" cy="585" r="430" fill="url(#g-sun)"/><circle cx="945" cy="585" r="34" fill="#fffdf0"/>';
  s += peak({ x: 180, y: 540, base: 800, l: 260, r: 230, seed: 5, snow: 0.34, c: far });
  s += peak({ x: 470, y: 560, base: 800, l: 220, r: 240, seed: 12, snow: 0.3, c: far });
  s += peak({ x: 1120, y: 548, base: 800, l: 210, r: 230, seed: 23, snow: 0.34, c: far });
  s += peak({ x: 1420, y: 530, base: 800, l: 270, r: 260, seed: 31, snow: 0.36, c: far });
  s += '<rect y="600" width="1600" height="240" fill="url(#g-mist)"/>';
  s += peak({ x: 1290, y: 520, base: 830, l: 330, r: 400, seed: 44, snow: 0.36, detail: 5, c: mid });
  s += peak({ x: 330, y: 500, base: 830, l: 400, r: 330, seed: 52, snow: 0.36, detail: 5, c: mid });
  s += peak({ x: 690, y: 452, base: 830, l: 330, r: 340, seed: 67, snow: 0.4, detail: 5, ribs: 4, c: mid });
  s += '<rect y="660" width="1600" height="170" fill="url(#g-mist2)"/>';
  s += peak({ x: 60, y: 610, base: 900, l: 300, r: 420, seed: 71, snow: 0.2, detail: 5, c: near });
  s += peak({ x: 1530, y: 590, base: 900, l: 460, r: 300, seed: 83, snow: 0.22, detail: 5, c: near });
  s += ridge([[-20, 770], [260, 748], [560, 790], [860, 770], [1120, 796], [1380, 760], [1620, 780]], 900, '#262a63', 91, 0.12, 4);
  s += firs(-20, 1620, (x) => 838 + Math.sin(x * 0.006) * 16 + Math.sin(x * 0.017) * 6, 900, 'url(#g-dark)', 97, 42);
  s += `<g class="af-plane"><path d="M800 400Q1100 392 1352 318" fill="none" stroke="url(#g-trail)" stroke-width="3" stroke-linecap="round"/><g transform="translate(1370 312) rotate(73) scale(.3)">${plane({})}</g></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${s}</svg>`;
}

/** Icône carrée 1024 × 1024 plein cadre (iOS arrondit lui-même les coins). `inset` réduit le motif pour la version maskable. */
export function iconSvg({ inset = 0 } = {}) {
  const main = { lit: '#e0707a', shade: '#3f3f8c', rib: '#6458a6', snowLit: '#fff6e6', snowShade: '#a9b3ea' };
  const back = { lit: '#f0a08c', shade: '#a868a0', rib: '#c987a4', snowLit: '#ffead2', snowShade: '#d6a6c6' };
  let s = `<defs><linearGradient id="i-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14265f"/><stop offset=".32" stop-color="#4a4a9c"/><stop offset=".52" stop-color="#d86f8c"/><stop offset=".68" stop-color="#ffab6e"/><stop offset=".82" stop-color="#ffe09a"/></linearGradient><radialGradient id="i-sun"><stop offset="0" stop-color="#fffbe0"/><stop offset=".25" stop-color="#ffe9a0" stop-opacity=".9"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/></radialGradient><linearGradient id="i-mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf9e" stop-opacity="0"/><stop offset="1" stop-color="#ffcf9e" stop-opacity=".7"/></linearGradient><linearGradient id="i-trail" gradientUnits="userSpaceOnUse" x1="130" y1="560" x2="600" y2="330"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></linearGradient></defs>`;
  s += '<rect x="-200" y="-200" width="1424" height="1424" fill="#14265f"/><rect x="-200" width="1424" height="1224" fill="url(#i-sky)"/>';
  s += '<circle cx="765" cy="640" r="380" fill="url(#i-sun)"/><circle cx="765" cy="640" r="78" fill="#fffdea"/>';
  s += peak({ x: 960, y: 660, base: 960, l: 330, r: 330, seed: 23, snow: 0.34, detail: 3, ribs: 2, c: back });
  s += peak({ x: 60, y: 640, base: 960, l: 330, r: 330, seed: 31, snow: 0.34, detail: 3, ribs: 2, c: back });
  s += '<rect x="-200" y="700" width="1424" height="260" fill="url(#i-mist)"/>';
  s += peak({ x: 410, y: 500, base: 1060, l: 520, r: 520, seed: 67, snow: 0.4, detail: 4, ribs: 3, c: main });
  s += ridge([[-220, 900], [120, 930], [420, 985], [760, 940], [1240, 860]], 1240, '#1a1f55', 9, 0.1, 4);
  s += '<path d="M120 480C300 500 470 430 600 330" fill="none" stroke="url(#i-trail)" stroke-width="20" stroke-linecap="round"/>';
  s += `<g transform="translate(660 285) rotate(52) scale(1.95)">${plane({})}</g>`;
  const k = 1 - inset * 2, t = 1024 * inset;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${inset ? `<rect width="1024" height="1024" fill="#14265f"/><g transform="translate(${t} ${t}) scale(${k})">${s}</g>` : s}</svg>`;
}
