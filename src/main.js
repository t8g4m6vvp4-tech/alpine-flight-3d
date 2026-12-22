import { Game } from './core/Game.js';
import { readDebug, applyDebug } from './core/debug.js';
import { createSplash } from './pwa/Splash.js';
import { Diagnostics } from './diag/Diagnostics.js';

const diag = new Diagnostics();          // en premier : retient aussi les erreurs du démarrage
const debug = readDebug();
const uiRoot = document.getElementById('ui');
const splash = createSplash(uiRoot);

async function boot() {
  const game = new Game({
    canvas: document.getElementById('view'), uiRoot, debug,
    onProgress: (p, label) => splash.progress(p, label),
  });
  window.__game = game;
  game.diag = diag; diag.attach(game);
  if (debug.quality) game.ctx.settings.override('quality', debug.quality);
  await game.load();
  applyDebug(game, debug);
  splash.done();
  if (debug.loop) game.run();
  if (debug.diag) diag.open();
  window.__ready = true;
}
boot().catch((e) => {
  console.error(e);
  splash.error(e);
  if (debug.diag) diag.open(); else diag.offer();
  window.__error = String(e?.stack || e);
});
