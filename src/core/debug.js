/** Paramètres d'URL pour les tests et captures automatiques. */
export function readDebug() {
  const p = new URLSearchParams(location.search);
  const n = (k) => (p.has(k) ? Number(p.get(k)) : undefined);
  return {
    auto: p.get('auto') === '1', loop: p.get('loop') !== '0', capture: p.has('capture'), dpr: n('dpr'),
    plane: p.get('plane') || undefined, quality: p.get('quality') || undefined, weather: p.get('weather') || 'clear',
    time: n('time') ?? 9.5, cam: p.get('cam') || undefined, hud: p.get('hud') !== '0', mission: p.get('mission') || undefined,
    start: p.get('start') || undefined, x: n('x'), y: n('y'), z: n('z'), hdg: n('hdg'), pitch: n('pitch'), roll: n('roll'), speed: n('speed'),
    assist: p.get('assist') || undefined, diag: p.get('diag') === '1',
  };
}
export function applyDebug(game, d) {
  const { ctx } = game;
  if (d.quality) ctx.settings.override('quality', d.quality);
  if (!d.hud) { ctx.settings.override('hud', false); ctx.bus.emit('ui:hudVisible', false); }
  if (d.assist) ctx.settings.override('flightMode', d.assist);
  if (!d.auto) return;
  let start;
  if (d.start?.startsWith('runway')) start = { type: 'runway', airportId: d.start.split(':')[1] };
  else if (d.x !== undefined || d.start === 'air') {
    const x = d.x ?? 0, z = d.z ?? 0;
    start = { type: 'air', x, z, y: d.y ?? ctx.world.heightAt(x, z) + 500, heading: d.hdg ?? 0, pitch: d.pitch ?? 0, roll: d.roll ?? 0, speed: d.speed };
  }
  game.start({ aircraftId: d.plane || 'trainer', weather: d.weather, time: d.time, missionId: d.mission, start });
  if (d.cam) ctx.cam?.setMode?.(d.cam);
}
