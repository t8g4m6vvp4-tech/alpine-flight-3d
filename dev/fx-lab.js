// Aide aux captures : plusieurs mises en scène par chargement, assemblées en planche. Usage dans --eval :
//   const { sheet } = await import('/dev/fx-lab.js'); return sheet(__game, [{ start, run(g){}, cam:{ off:[x,y,z], at:[x,y,z], fov, world } }], colonnes)
export async function sheet(g, shots, cols = 2) {
  const { ctx } = g;
  const W = innerWidth, H = innerHeight, rows = Math.ceil(shots.length / cols), w = Math.floor(W / cols), h = Math.floor(H / rows);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.style.cssText = 'position:fixed;inset:0;z-index:99999;width:100vw;height:100vh;background:#000'; const c2 = cv.getContext('2d');
  const log = [];
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i]; if (s.start) g.start(s.start);
    await s.run?.(g);
    const a = ctx.aircraft, cam = ctx.camera, V = cam.position.clone();
    const place = () => {
      const c = s.cam; if (!c) return;
      cam.position.set(...c.off); if (!c.world) cam.position.applyQuaternion(a.render.quaternion); cam.position.add(a.render.position);
      V.set(...(c.at || [0, 0, 0])); if (!c.world) V.applyQuaternion(a.render.quaternion); V.add(a.render.position);
      if (!c.world) cam.up.set(0, 1, 0).applyQuaternion(a.render.quaternion); else cam.up.set(0, 1, 0);
      cam.lookAt(V); cam.up.set(0, 1, 0); cam.fov = c.fov || 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    };
    const real = ctx.systems.camera.update; ctx.systems.camera.update = place;
    g.tick(1 / 60);
    const before = new Set(ctx.renderer.info.programs.map((p) => p.id));
    g.render(); g.tick(1 / 120); g.render();
    const k = Math.max(w / W, h / H), sw = w / k, sh = h / k;
    c2.drawImage(ctx.canvas, (W - sw) / 2 * ctx.canvas.width / W, (H - sh) / 2 * ctx.canvas.height / H, sw * ctx.canvas.width / W, sh * ctx.canvas.height / H, (i % cols) * w, Math.floor(i / cols) * h, w - 2, h - 2);
    const st = a?.state, fx = ctx.systems.fx;
    log.push({ i, newProg: ctx.renderer.info.programs.filter((p) => !before.has(p.id)).map((p) => p.type + ':' + p.name + ':' + p.cacheKey.length + p.cacheKey.slice(-60)).join(' ; '), calls: ctx.renderer.info.render.calls, g: +st.gForce.toFixed(1), m: +st.mach.toFixed(2), agl: Math.round(st.agl), v: Math.round(st.airspeed), ab: st.afterburner, crash: st.crashed, parts: fx.particles?.high, vol: fx.volumes?.n, lights: fx.lights?.n, vis: fx.group?.children.filter((m) => m.visible).length });
    ctx.systems.camera.update = real;
  }
  document.body.appendChild(cv);
  return log;
}

// Page dev/fx.html : jeu complet sans interface, végétation, audio ni missions. ?plane=…&quality=… comme le jeu.
if (location.pathname.endsWith('/dev/fx.html')) {
  const [{ REGISTRY }, { Game }, { readDebug, applyDebug }] = await Promise.all([import('../src/core/registry.js'), import('../src/core/Game.js'), import('../src/core/debug.js')]);
  const skip = new Set(['pwa', 'input', 'vegetation', 'audio', 'missions', 'hud', 'minimap', 'menu', ...(new URLSearchParams(location.search).get('skip') || '').split(',')]);
  for (let i = REGISTRY.length - 1; i >= 0; i--) if (skip.has(REGISTRY[i][0])) REGISTRY.splice(i, 1);
  const debug = readDebug(), game = new Game({ canvas: document.getElementById('view'), uiRoot: document.getElementById('ui'), debug });
  window.__game = game;
  try { if (debug.quality) game.ctx.settings.override('quality', debug.quality); await game.load(); applyDebug(game, debug); if (debug.loop) game.run(); window.__ready = true; } catch (e) { console.error(e); window.__error = String(e?.stack || e); }
}
