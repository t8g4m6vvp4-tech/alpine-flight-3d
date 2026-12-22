/**
 * Essais joués. Lancer :
 *   node tools/playtest.mjs [scénario…]                          sans rendu (tools/playtest/sim.mjs)
 *   flock /tmp/gpu.lock node tools/playtest.mjs jeu:<scénario>…  jeu complet, écran tactile émulé (tools/playtest/jeu.mjs)
 *   node tools/playtest.mjs --liste
 * Sans argument : tous les scénarios sans rendu. Un scénario du jeu dure moins d'une minute, chargement non compris.
 */
const args = process.argv.slice(2), inGame = args.some((a) => a.startsWith('jeu:'));
let n = 0, fails = 0;
const ok = (c, m, extra = '') => { n++; if (!c) fails++; console.log(c ? 'ok  ' : 'KO  ', m, extra === '' ? '' : `· ${extra}`); };

if (args.includes('--liste')) {
  const [{ SIM }, { JEU }] = await Promise.all([import('./playtest/sim.mjs'), import('./playtest/jeu.mjs')]);
  console.log([...Object.keys(SIM), ...Object.keys(JEU).map((k) => `jeu:${k}`)].join('\n')); process.exit(0);
}
if (inGame) {
  const { JEU, play } = await import('./playtest/jeu.mjs'), names = args.flatMap((a) => (a === 'jeu:tout' ? Object.keys(JEU) : a.startsWith('jeu:') ? [a.slice(4)] : []));
  await play(names, ok);
} else {
  const { SIM } = await import('./playtest/sim.mjs'), names = args.length ? args : Object.keys(SIM);
  for (const name of names) {
    if (!SIM[name]) { ok(false, `scénario inconnu : ${name}`); continue; }
    const t = performance.now(); console.log(`— ${name}`);
    try { await SIM[name](ok); } catch (e) { ok(false, `${name} interrompu`, e.stack); }
    console.log(`     (${((performance.now() - t) / 1000).toFixed(1)} s)`);
  }
}
console.log(`${n - fails}/${n} vérifications réussies`);
process.exit(fails ? 1 : 0);
