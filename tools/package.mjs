/**
 * Compile le jeu et produit :
 *   release/alpine-flight-3d-web.zip     site prêt à héberger (contenu de dist/)
 *   release/alpine-flight-3d-source.zip  sources complètes, sans node_modules
 * Usage : node tools/package.mjs
 */
import { build } from 'vite';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const root = fileURLToPath(new URL('..', import.meta.url));
const release = join(root, 'release');
// Date fixe (1er janvier 2026) : deux compilations identiques donnent des archives identiques.
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

function zip(entries) {
  const parts = [], central = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name, 'utf8'), packed = deflateRawSync(data, { level: 9 });
    const method = packed.length < data.length ? 8 : 0, body = method ? packed : data;
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(method, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(DOS_DATE, 8);
    h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(body.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
    const local = Buffer.from([0x50, 0x4b, 3, 4]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE((0o100644 << 16) >>> 0, 6); tail.writeUInt32LE(offset, 10);
    central.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 3]), h, tail, n);
    parts.push(local, h, n, body);
    offset += 4 + h.length + n.length + body.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

function collect(dir, prefix = '', skip = () => false) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = prefix + e.name;
    if (skip(path)) continue;
    if (e.isDirectory()) out.push(...collect(join(dir, e.name), `${path}/`, skip));
    else if (e.isFile()) out.push([path, readFileSync(join(dir, e.name))]);
  }
  return out;
}

await build({ root, logLevel: 'warn' });
mkdirSync(release, { recursive: true });
const SKIP = /^(node_modules|dist|release|shots|\.git|\.claude|\.vscode|\.env.*|.*\.log|AGENTS_BRIEF\.md)$|(^|\/)\.DS_Store$/;
const jobs = {
  'alpine-flight-3d-web.zip': collect(join(root, 'dist')),
  'alpine-flight-3d-source.zip': collect(root, '', (p) => SKIP.test(p)).map(([n, d]) => [`alpine-flight-3d/${n}`, d]),
};
if (!existsSync(join(root, 'dist/sw.js'))) throw new Error('dist/sw.js manquant : la compilation est incomplète.');
for (const [name, entries] of Object.entries(jobs)) {
  // macOS et Windows confondent majuscules et minuscules : deux noms voisins s'écraseraient à l'extraction.
  const seen = new Map();
  for (const [path] of entries) {
    const key = path.toLowerCase();
    if (seen.has(key)) console.warn(`Attention, noms en conflit sur macOS/Windows : ${seen.get(key)} et ${path}`);
    seen.set(key, path);
  }
  const file = join(release, name);
  writeFileSync(file, zip(entries));
  console.log(`release/${name} — ${entries.length} fichiers, ${(statSync(file).size / 1048576).toFixed(2)} Mo`);
}
