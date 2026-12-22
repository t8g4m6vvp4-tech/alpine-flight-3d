/** Choix des alertes à afficher. La détection (hystérésis, projection sur le relief) est celle des alarmes sonores. */
export const ALERTS = {
  stall: { text: 'DÉCROCHAGE', kind: 'crit' },
  terrain: { text: 'TERRAIN – REMONTE', kind: 'crit' },
  bounds: { text: 'HORS CARTE – DEMI-TOUR', kind: 'warn' },
  gear: { text: 'TRAIN NON SORTI', kind: 'warn' },
  overspeed: { text: 'SURVITESSE', kind: 'warn' },
  overspeedFlaps: { text: 'SURVITESSE – VOLETS', kind: 'warn' },
  overspeedGear: { text: 'SURVITESSE – TRAIN', kind: 'warn' },
  overG: { text: 'FACTEUR DE CHARGE', kind: 'warn' },
};

/** a : sortie de evalAlerts. Remplit `out` avec au plus deux identifiants, par ordre de gravité. */
export function pickAlerts(a, s, spec, out) {
  out.length = 0;
  if (a.stall) out.push('stall');
  if (a.terrain) out.push('terrain');
  if (a.bounds) out.push('bounds');
  if (a.gear) out.push('gear');
  if (a.overspeed && out.length < 2) {
    const clean = s.ias <= spec.vne && !(spec.maxMach && s.mach > spec.maxMach);
    out.push(!clean ? 'overspeed' : spec.retractable && s.gear > 0.05 && s.ias > spec.vle ? 'overspeedGear' : s.flaps > 0.05 ? 'overspeedFlaps' : 'overspeed');
  }
  if (a.overG && out.length < 2) out.push('overG');
  if (out.length > 2) out.length = 2;
  return out;
}
