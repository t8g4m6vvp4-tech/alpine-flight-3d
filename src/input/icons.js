/** Icônes SVG maison, trait 1,6, grille 24. */
const i = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  brake: i('<circle cx="12" cy="12" r="5.6"/><circle cx="12" cy="12" r="1.5"/><path d="M4.6 6.2a9.4 9.4 0 0 0 0 11.6M19.4 6.2a9.4 9.4 0 0 1 0 11.6"/>'),
  flaps: i('<path d="M2.5 11.2c3-3.3 8.4-3.9 12.6-1.2-4 1.9-8.5 2.2-12.6 1.2Z"/><path class="afi-flap" d="M16.6 10.6 21.5 12"/>'),
  gear: i('<path d="M12 3.5v9.2M7.2 3.5h9.6M12 8.6 8 3.5"/><circle cx="12" cy="16.6" r="3.9"/><circle cx="12" cy="16.6" r=".9"/>'),
  airbrake: i('<path d="M2.5 15.5h19"/><path d="M8 15.5 12.4 6M13 15.5 17.4 6"/><path d="M3 9.5h4M3 6h6"/>'),
  smoke: i('<path d="M21 6.5 14.8 9l6.2 2.5"/><path d="M14 9c-3 0-3.4 2.6-5.6 2.6S5.6 9.4 3 10.4M14 9c-2 1.6-2 6-5 6.6-2.4.4-3.6-.8-6 .8"/>'),
  camera: i('<path d="M3.5 8.2h3.3l1.5-2.4h7.4l1.5 2.4h3.3v10.4h-17z"/><circle cx="12" cy="13" r="3.2"/>'),
  reset: i('<path d="M5.2 9.2A7.6 7.6 0 1 1 4.4 13"/><path d="M4.6 4.8v4.6h4.6"/>'),
  pause: i('<path d="M9 6v12M15 6v12" stroke-width="2.2"/>'),
  hud: i('<path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3"/><path d="M6.5 12h3.4l2.1 2 2.1-2h3.4"/>'),
  hudOff: i('<path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3"/><path d="M7 17 17 7"/>'),
  engine: i('<path d="M12 4v7.2"/><path d="M7.4 7.2a6.9 6.9 0 1 0 9.2 0"/>'),
  recenter: i('<circle cx="12" cy="12" r="6.4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>'),
};
