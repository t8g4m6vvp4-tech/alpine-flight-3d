import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
/** Numéro affiché dans les réglages : version du paquet et empreinte des sources (identique d'une machine à l'autre). */
function buildId(command) {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (command !== 'build') return `${version} · développement`;
  const names = readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  const hash = createHash('sha256');
  for (const f of [join(root, 'index.html'), ...names]) hash.update(relative(root, f).split(sep).join('/')).update(readFileSync(f));
  return `${version} · ${hash.digest('hex').slice(0, 7)}`;
}

const digest = (data) => createHash('sha256').update(data).digest('hex').slice(0, 12);
// Hors précache : le service worker lui-même, les écrans de démarrage (gérés par iOS) et les fichiers techniques.
const SKIP = /^(sw\.js|\..*|icons\/startup-.*|.*\.map)$/;

/** Écrit dist/sw.js avec la liste complète et versionnée des fichiers à garder hors connexion. */
export function writeServiceWorker(dist) {
  const files = {};
  for (const e of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const abs = join(e.parentPath, e.name);
    const path = relative(dist, abs).split(sep).join('/');
    if (!SKIP.test(path)) files[path] = digest(readFileSync(abs));
  }
  const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
  const json = JSON.stringify(sorted);
  const sw = readFileSync(join(root, 'src/pwa/sw.template.js'), 'utf8')
    .replace("'__VERSION__'", () => `'${digest(json)}'`)
    .replace(/= __FILES__;/, () => `= ${json};`);
  writeFileSync(join(dist, 'sw.js'), sw);
  return sorted;
}

function precache() {
  let dist;
  return {
    name: 'alpine-precache',
    apply: 'build',
    configResolved(c) { dist = resolve(c.root, c.build.outDir); },
    closeBundle: {
      order: 'post',
      sequential: true,
      handler(error) {
        if (error) return;
        writeFileSync(join(dist, '.nojekyll'), '');   // GitHub Pages : servir tous les fichiers tels quels
        writeServiceWorker(dist);
      },
    },
  };
}

export default defineConfig(({ command }) => ({
  define: { __BUILD__: JSON.stringify(buildId(command)) },
  base: './',
  plugins: [precache()],
  server: { hmr: process.env.NO_HMR ? false : undefined },
  build: {
    target: 'safari16.4',
    cssTarget: 'safari16.4',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } },
    },
  },
}));
