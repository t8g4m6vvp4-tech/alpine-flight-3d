/**
 * Génère, à partir de tools/art.mjs :
 *  - public/icons/*.png (icônes et écrans de démarrage iOS) ;
 *  - la scène SVG et les balises apple-touch-startup-image dans index.html.
 * Usage : node tools/make-icons.mjs   (CHROMIUM=/chemin/vers/chromium si besoin)
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { iconSvg, splashScene } from './art.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${root}public/icons/`;
const HTML = `${root}index.html`;
// Largeur × hauteur en points (portrait), densité 3 : iPhone récents.
const STARTUP = [
  [440, 956],   // 16 Pro Max, 17 Pro Max
  [402, 874],   // 16 Pro, 17, 17 Pro
  [430, 932],   // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [393, 852],   // 14 Pro, 15, 15 Pro, 16
];

const between = (s, tag, body) => s.replace(new RegExp(`(<!-- ${tag}:start -->)[\\s\\S]*?(<!-- ${tag}:end -->)`), (_, a, b) => `${a}\n${body}\n${b}`);
const links = STARTUP.flatMap(([w, h]) => ['portrait', 'landscape'].map((o) => {
  const [pw, ph] = o === 'portrait' ? [w * 3, h * 3] : [h * 3, w * 3];
  return `<link rel="apple-touch-startup-image" media="screen and (device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:3) and (orientation:${o})" href="./icons/startup-${pw}x${ph}.png">`;
}));
let html = readFileSync(HTML, 'utf8');
html = between(between(html, 'scene', splashScene()), 'startup', links.join('\n'));
writeFileSync(HTML, html);
mkdirSync(OUT, { recursive: true });

const local = '/opt/pw-browsers/chromium_headless_shell';
const executablePath = process.env.CHROMIUM || (existsSync(local) ? local : undefined);
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
const save = (name, buf) => { writeFileSync(OUT + name, buf); console.log(name, `${(statSync(OUT + name).size / 1024).toFixed(0)} Ko`); };

const icon = async (name, size, svg) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0;background:#14265f}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  save(name, await page.screenshot());     // fond opaque : aucune transparence, exigé par iOS
  await page.close();
};
await icon('icon-192.png', 192, iconSvg());
await icon('icon-512.png', 512, iconSvg());
await icon('apple-touch-icon.png', 180, iconSvg());
await icon('favicon-64.png', 64, iconSvg());
await icon('maskable-512.png', 512, iconSvg({ inset: 0.1 }));

/** Encodeur PNG RVB 8 bits à filtre adaptatif : bien plus compact que la capture brute du navigateur. */
function encodePng(rgb, w, h) {
  const stride = w * 3, out = Buffer.alloc((stride + 1) * h), cand = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const o = y * stride;
    let best = Infinity;
    for (const f of [0, 1, 2]) {
      let cost = 0;
      for (let i = 0; i < stride; i++) {
        const ref = f === 1 ? (i >= 3 ? rgb[o + i - 3] : 0) : f === 2 ? (y ? rgb[o + i - stride] : 0) : 0;
        const v = (rgb[o + i] - ref) & 255;
        cand[i] = v;
        // Coût : nombre de ruptures de séquence, plus fidèle à deflate sur des aplats.
        if (i >= 3 && v !== cand[i - 3]) cost++;
      }
      if (cost < best) { best = cost; out[y * (stride + 1)] = f; cand.copy(out, y * (stride + 1) + 1); }
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), b = Buffer.alloc(body.length + 8);
    b.writeUInt32BE(data.length, 0); body.copy(b, 4); b.writeUInt32BE(crc32(body), body.length + 4);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(out, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Arrondit les couleurs par pas de 4 (supprime le tramage des dégradés, invisible à l'œil) et réencode. */
async function lighten(page, png, w, h) {
  const b64 = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d', { alpha: false });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const rgb = new Uint8Array((d.length / 4) * 3);
    for (let i = 0, j = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) rgb[j++] = Math.min(255, Math.round(d[i + k] / 4) * 4);
    const url = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([rgb])); });
    return url.split(',')[1];
  }, png.toString('base64'));
  return encodePng(Buffer.from(b64, 'base64'), w, h);
}

// Écrans de démarrage : le véritable écran de chargement, sans barre ni conseil, pour une transition invisible.
const still = html.replace(/<script[\s\S]*?<\/script>/g, '')
  .replace('</head>', '<style>.sp-foot,.sp-turn{display:none!important}*{animation:none!important}</style></head>');
for (const [w, h] of STARTUP) for (const [vw, vh] of [[w, h], [h, w]]) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 3 });
  await page.setContent(still);
  save(`startup-${vw * 3}x${vh * 3}.png`, await lighten(page, await page.screenshot(), vw * 3, vh * 3));
  await page.close();
}
await browser.close();
