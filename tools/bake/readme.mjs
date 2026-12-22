/** Résumé lisible du monde cuit (≤ 60 lignes). */
export function writeReadme(m) {
  const k = (v) => Math.round(v), p = (x, z) => `(${k(x)}, ${k(z)})`, big = m.bridges.filter((b) => b.clearance >= 25), L = [];
  L.push('# Monde cuit (généré par `npm run bake`, ne pas éditer)', '', `Carte ${m.size} m centrée sur (0,0), +X est, +Z sud ; altitudes ${m.minHeight} à ${m.maxHeight} m ; neige ~${m.snowLine} m, forêts jusqu'à ~${m.treeLine} m.`, `Fichiers : height (${m.res}², 0,1 m), outer (${m.files.outerRes}² sur ${m.files.outerSize / 1000} km), masks, world.json, minimap.jpg (1024², nord en haut, couvre toute la carte). Lire via WorldData.`, 'Coordonnées ci-dessous : (x, z) en m, y = altitude. `flats` : rectangles rigoureusement plans autour des pistes. Les `roads` sont coupées au droit des `bridges` (tablier a→b, y = chaussée).', '', '## Aérodromes');
  for (const a of m.airports) { const r = a.runways[0]; L.push(`- \`${a.id}\` ${a.name} ${a.icao} ${p(a.x, a.z)} y ${a.elevation} : piste ${r.id}, cap ${r.heading}°, ${r.length}×${r.width} m ${r.surface}, pente ${(r.slope * 100).toFixed(1)} % ; parking ${p(a.apron.x, a.apron.z)}`); }
  L.push('', '## Lacs', ...m.lakes.map((l) => `- ${l.name} ${p(l.x, l.z)} niveau ${l.level}, rayon ${l.radius} m`));
  L.push('', '## Canyons volables', ...m.canyons.map((c) => { const a = c.points[0], b = c.points[c.points.length - 1]; return `- ${c.name}, ${c.width} m : amont ${p(a[0], a[2])} y ${k(a[1])} → aval ${p(b[0], b[2])} y ${k(b[1])}`; }));
  L.push('', `## Ponts volables (tirant d'air ≥ 25 m) — ${m.bridges.length} ouvrages au total`, ...big.map((b) => `- ${b.name} [${b.type}] ${p((b.a[0] + b.b[0]) / 2, (b.a[2] + b.b[2]) / 2)} tablier y ${k((b.a[1] + b.b[1]) / 2)}, portée ${k(Math.hypot(b.a[0] - b.b[0], b.a[2] - b.b[2]))} m, tirant ${k(b.clearance)} m`));
  L.push('', `## Cascades (${m.waterfalls.length})`, m.waterfalls.map((w) => `${p(w.x, w.z)} ${k(w.top)}→${k(w.bottom)}`).join(' ; '));
  L.push('', '## Localités', m.towns.map((t) => `${t.name} [${t.type}] ${p(t.x, t.z)}`).join(' ; '), '', '## Sommets', m.peaks.map((q) => `${q.name} ${p(q.x, q.z)} ${k(q.y)} m`).join(' ; '));
  L.push('', `Rivières : ${m.rivers.length} ; routes : ${m.roads.length} tronçons.`, ''); return L.join('\n');
}
