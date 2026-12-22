// Contrôle statique des programmes réellement compilés par le jeu, sous les limites minimales d'un iPhone.
// Lancer : flock /tmp/gpu.lock node tools/check-shaders.mjs [high,eco] [--dump dossier]
// Les extensions absentes ou incertaines sur iPhone (rendu et mélange 32 bits, filtrage 32 bits) sont masquées.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Minimums garantis par OpenGL ES 3.0 : tout ce qui les respecte passe sur n'importe quel iPhone.
export const LIMITS = { textureUnits: 16, vertexUnits: 16, combinedUnits: 32, varyings: 15, vertexUniforms: 256, fragmentUniforms: 224, attributes: 16 };
const NO_DEFAULT = /\buniform\s+(?:(lowp|mediump|highp)\s+)?((?:[iu]?sampler(?:3D|2DArray|2DArrayShadow|2DShadow|CubeShadow)|[iu]sampler(?:2D|Cube)))\b/g;
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '');

/** Développe #if/#ifdef/#else pour n'analyser que le code compilé. */
export function preprocess(src) {
  const D = new Map([['GL_ES', '1'], ['__VERSION__', '300']]), out = [], stack = [];
  const live = () => stack.every((s) => s.on);
  const value = (x) => {
    let e = x.replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a, b) => (D.has(a || b) ? '1' : '0'));
    for (let i = 0; i < 8; i++) e = e.replace(/\b[A-Za-z_]\w*\b/g, (n) => (D.has(n) ? D.get(n) || '1' : '0'));
    if (!/^[\d\s.()!<>=&|+\-*/%]*$/.test(e)) return true;
    try { return !!Function(`return (${e})`)(); } catch { return true; }
  };
  for (const line of strip(src).split('\n')) {
    const m = line.match(/^\s*#\s*(\w+)\s*(.*)$/);
    if (!m) { if (live()) out.push(line); continue; }
    const [, d, rest] = m, top = stack.at(-1);
    if (d === 'ifdef' || d === 'ifndef') { const v = D.has(rest.trim()) === (d === 'ifdef'); stack.push({ on: v, done: v }); }
    else if (d === 'if') { const v = live() && value(rest); stack.push({ on: v, done: v }); }
    else if (d === 'elif') { const v = !top.done && value(rest); top.on = v; top.done ||= v; }
    else if (d === 'else') { top.on = !top.done; top.done = true; }
    else if (d === 'endif') stack.pop();
    else if (live() && d === 'define') { const k = rest.match(/^(\w+)(\(.*?\))?\s*(.*)$/); if (k) D.set(k[1], k[2] ? '1' : k[3].trim()); out.push(line); }
    else if (live() && d === 'undef') D.delete(rest.trim());
    else if (live()) out.push(line);
  }
  return out.join('\n');
}

/** Problèmes d'une étape : { errors, warnings }. */
export function lintStage(source, stage) {
  const errors = [], warnings = [], s = preprocess(source);
  const defaults = new Set([...s.matchAll(/\bprecision\s+\w+\s+(\w+)\s*;/g)].map((m) => m[1]));
  for (const m of s.matchAll(NO_DEFAULT)) if (!m[1] && !defaults.has(m[2])) errors.push(`précision absente : ${m[2]}`);
  if (stage === 'fragment' && !defaults.has('float')) errors.push('aucune précision float par défaut');
  if (/\bprecision\s+(lowp|mediump)\s+(float|int)\b/.test(s)) warnings.push('précision réduite par défaut');
  // WebKit 286297 : un varying `flat` fait perdre le contexte avant iOS 18.5.
  if (/\bflat\s+(?:(?:in|out|varying|highp|mediump|lowp)\s+)+\w+/.test(s)) errors.push('varying `flat` (perte de contexte avant iOS 18.5)');
  if (/\bwhile\s*\(/.test(s)) warnings.push('boucle while');
  for (const m of s.matchAll(/\bfor\s*\(([^;]*);([^;]*);/g)) if (!m[2].trim()) errors.push('boucle for sans borne');
  if (/\bgl_FragDepth\s*=/.test(s)) warnings.push('écrit gl_FragDepth (rejet Z précoce perdu)');
  return { errors, warnings, text: s };
}

const VEC = { mat4: 4, mat3: 3, mat2: 2 };
export function varyingVectors(text) {
  let n = 0;
  for (const m of text.matchAll(/(?:^|;)\s*(?:layout\s*\([^)]*\)\s*)?(?:(?:flat|centroid|smooth)\s+)?(?:out|varying)\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;()]+)(?=;)/gm)) for (const v of m[2].split(',')) n += (VEC[m[1]] || 1) * (+(v.match(/\[\s*(\d+)\s*\]/)?.[1] || 1));
  return n;
}

async function run() {
  const args = process.argv.slice(2), dump = args.includes('--dump') ? args[args.indexOf('--dump') + 1] : '';
  const modes = (args[0] && !args[0].startsWith('--') ? args[0] : 'high,eco').split(',');
  process.env.NO_HMR = '1';
  const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', cacheDir: 'node_modules/.vite-shot' });
  await server.listen();
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium_headless_shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  let bad = 0;
  try {
    for (const quality of modes) {
      const page = await browser.newPage({ viewport: { width: 480, height: 222 }, deviceScaleFactor: 1, hasTouch: true });
      page.setDefaultTimeout(400000);
      const logs = new Set();
      page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.add(m.text().slice(0, 400)); });
      page.on('pageerror', (e) => logs.add(`exception ${e.message}`));
      await page.addInitScript(() => {
        const P = WebGL2RenderingContext.prototype, get = P.getExtension, list = P.getSupportedExtensions, hide = /^(EXT_color_buffer_float|EXT_float_blend|OES_texture_float_linear|KHR_parallel_shader_compile)$/;
        P.getExtension = function (n) { return hide.test(n) ? null : get.call(this, n); };
        P.getSupportedExtensions = function () { return list.call(this).filter((n) => !hide.test(n)); };
      });
      await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?auto=1&plane=fighter&start=air&x=0&z=0&weather=storm&quality=${quality}&loop=0&capture=1&dpr=1`);
      await page.waitForFunction(() => window.__ready || window.__error);
      const r = await page.evaluate(() => {
        if (window.__error) return { error: window.__error };
        const g = window.__game; g.advance(0.2); g.renderOnce(); g.renderOnce();
        const R = g.ctx.renderer, gl = R.getContext();
        const programs = R.info.programs.map((p) => {
          const n = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS), uniforms = [];
          for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p.program, i); uniforms.push([u.name, u.type, u.size]); }
          return { name: p.name || p.type, uniforms, attributes: gl.getProgramParameter(p.program, gl.ACTIVE_ATTRIBUTES), linked: gl.getProgramParameter(p.program, gl.LINK_STATUS), log: gl.getProgramInfoLog(p.program), vs: gl.getShaderSource(p.vertexShader), fs: gl.getShaderSource(p.fragmentShader) };
        });
        return { programs, glError: gl.getError(), failed: g.failed };
      });
      if (r.error) throw new Error(r.error);
      console.log(`\n== ${quality} : ${r.programs.length} programmes`);
      const top = { textureUnits: 0, vertexUnits: 0, varyings: 0, fragmentUniforms: 0 };
      const SAMPLER = new Set([35678, 35679, 35680, 35682, 36289, 36292, 36298, 36299, 36300, 36303, 36306, 36307, 36308, 36311]);
      const MATS = { 35674: 2, 35675: 3, 35676: 4 };
      r.programs.forEach((p, i) => {
        const V = lintStage(p.vs, 'vertex'), F = lintStage(p.fs, 'fragment');
        const uses = (t, u) => (t.match(new RegExp(`\\b${u.replace(/\[.*$/, '').replace(/^.*\./, '')}\\b`, 'g')) || []).length > 1;
        const c = { textureUnits: 0, vertexUnits: 0, combinedUnits: 0, vertexUniforms: 0, fragmentUniforms: 0, attributes: p.attributes, varyings: varyingVectors(V.text) };
        for (const [name, type, size] of p.uniforms) {
          const inV = uses(V.text, name), inF = uses(F.text, name);
          if (SAMPLER.has(type)) { if (inF) c.textureUnits += size; if (inV) c.vertexUnits += size; c.combinedUnits += size * ((inF ? 1 : 0) + (inV ? 1 : 0) || 1); }
          else { const v = size * (MATS[type] || 1); if (inV) c.vertexUniforms += v; if (inF) c.fragmentUniforms += v; }
        }
        for (const k in top) top[k] = Math.max(top[k], c[k]);
        const errors = [...V.errors.map((e) => `sommet : ${e}`), ...F.errors.map((e) => `fragment : ${e}`)], warnings = [...new Set([...V.warnings, ...F.warnings])];
        for (const k in LIMITS) if (c[k] > LIMITS[k]) errors.push(`${k} ${c[k]} > ${LIMITS[k]}`);
        if (!p.linked) errors.push(`édition de liens : ${p.log}`);
        bad += errors.length;
        console.log(`${errors.length ? 'KO ' : 'ok '} ${p.name.padEnd(28)} tex ${c.textureUnits}+${c.vertexUnits} var ${c.varyings} unif ${c.vertexUniforms}/${c.fragmentUniforms} attr ${c.attributes}${errors.length ? `  ERREURS ${errors.join(' ; ')}` : ''}${warnings.length ? `  (${warnings.join(' ; ')})` : ''}`);
        if (dump) { mkdirSync(dump, { recursive: true }); const f = `${dump}/${quality}-${String(i).padStart(2, '0')}-${p.name.replace(/\W+/g, '_')}`; writeFileSync(`${f}.vert`, V.text); writeFileSync(`${f}.frag`, F.text); }
      });
      console.log('maximums', JSON.stringify(top), 'erreur GL', r.glError, 'systèmes en échec', JSON.stringify(r.failed));
      if (r.glError || r.failed.length) bad++;
      for (const l of logs) { console.log('[console]', l); if (/GL_INVALID|Feedback|exception|THREE\.WebGLProgram|incomplete/i.test(l)) bad++; }
      await page.close();
    }
  } catch (e) { console.log('ÉCHEC', e.message); bad++; }
  await browser.close(); await server.close();
  console.log(bad ? `\n${bad} problème(s)` : '\nAucun problème');
  process.exit(bad ? 1 : 0);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) run();
