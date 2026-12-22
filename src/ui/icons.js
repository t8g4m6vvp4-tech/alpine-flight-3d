/** Icônes maison : trait 1,7, grille 24. */
const i = (d, w = 1.7) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const CLOUD = 'M7.2 17.5h9.6a3.7 3.7 0 0 0 .5-7.4 5.3 5.3 0 0 0-10.2-.8 4.1 4.1 0 0 0 .1 8.200Z';
const HIGH = 'M7.200 13.800h9.600a3.400 3.400 0 0 0 .400-6.800 5 5 0 0 0-9.600-.700 3.800 3.800 0 0 0-.400 7.500Z';
export const ICON = {
  back: i('<path d="M14.500 5.500 8 12l6.500 6.500"/>', 2.1),
  next: i('<path d="M9.500 5.500 16 12l-6.500 6.500"/>', 2.1),
  close: i('<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>', 2.1),
  play: i('<path d="M8 5.600v12.800L18.500 12Z" fill="currentColor"/>'),
  plane: i('<path d="M12 2.800c.9 0 1.500 1.300 1.500 3v3.500l7.500 4.500v2l-7.500-2.300v4l2.200 1.700v1.500L12 19.800l-3.700.9v-1.500l2.200-1.700v-4L3 15.800v-2l7.500-4.500V5.800c0-1.700.6-3 1.500-3Z" fill="currentColor" stroke="none"/>'),
  missions: i('<path d="M6 21V4"/><path d="M6 4.500c4-2 7 1.700 12 0v8.500c-5 1.700-8-2-12 0"/>'),
  records: i('<path d="M7.500 4h9v5.500a4.500 4.500 0 0 1-9 0Z"/><path d="M7.500 5.500H4.200c0 3 1.200 4.700 3.500 5M16.500 5.500h3.300c0 3-1.200 4.700-3.500 5M12 14v4M8.500 20.500c0-1.700 1.300-2.500 3.500-2.500s3.500.8 3.500 2.500Z"/>'),
  settings: i('<path d="M4 7h9M17.500 7H20M4 17h2.500M11 17h9"/><circle cx="15.200" cy="7" r="2.300"/><circle cx="8.800" cy="17" r="2.300"/>'),
  install: i('<path d="M12 3.500v10.500M8 10.200l4 4 4-4"/><path d="M4.500 15v3.500a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15"/>'),
  map: i('<path d="M3.500 6.500 9 4.200l6 2.300 5.500-2.300v13.300L15 19.800l-6-2.300-5.500 2.300Z"/><path d="M9 4.200v13.300M15 6.500v13.300"/>'),
  restart: i('<path d="M5.200 9.200A7.600 7.600 0 1 1 4.400 13"/><path d="M4.600 4.800v4.600h4.600"/>'),
  quit: i('<path d="M10 4.500H6.500a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10M14.500 8l4 4-4 4M18.500 12H9.500"/>'),
  runway: i('<path d="M8.500 3.500 4.500 20.500M15.500 3.500l4 17"/><path d="M12 5v2.500M12 11v2.500M12 17v2.500"/>'),
  sky: i('<path d="M3 17.500h18M6 13.500h5M14 13.500h4"/><path d="m12 3.500 3 4M12 3.500l-3 4M12 3.500v7"/>'),
  locate: i('<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/><path d="M12 2.800V6M12 18v3.200M2.800 12H6M18 12h3.200"/>'),
  route: i('<circle cx="6" cy="18" r="2.200"/><circle cx="18" cy="6" r="2.200"/><path d="M8.200 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.800"/>'),
  check: i('<path d="m5 12.500 4.500 4.500L19 7.500"/>', 2.2),
  info: i('<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 7.800v.1"/>', 1.900),
  warn: i('<path d="M12 4 2.800 19.500h18.400Z"/><path d="M12 10v4.500M12 17v.1"/>', 1.900),
  graphics: i('<rect x="3" y="4.500" width="18" height="12.500" rx="2"/><path d="M9 20.500h6M6.500 13.500l3.500-4 3 3 2-2 2.500 3"/>'),
  controls: i('<path d="M12 4v9"/><circle cx="12" cy="5" r="2.200" fill="currentColor"/><path d="M5 13.500h14l1.500 6.500h-17Z"/>'),
  camera: i('<path d="M3.500 8.200h3.300l1.500-2.400h7.400l1.500 2.400h3.300v10.400h-17z"/><circle cx="12" cy="13" r="3.200"/>'),
  sound: i('<path d="M4 9.500v5h3.200L12 18.500v-13L7.200 9.500Z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>'),
  ui: i('<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M3 9.500h18M7 14.500h4M14.500 14.500H17"/>'),
  data: i('<ellipse cx="12" cy="6" rx="7" ry="2.700"/><path d="M5 6v12c0 1.500 3.100 2.700 7 2.700s7-1.200 7-2.700V6M5 12c0 1.500 3.100 2.700 7 2.700s7-1.200 7-2.700"/>'),
  weather: {
    clear: i('<circle cx="12" cy="12" r="4"/><path d="M12 3v2.200M12 18.800V21M3 12h2.200M18.800 12H21M5.600 5.600l1.600 1.600M16.800 16.800l1.600 1.600M18.400 5.600l-1.600 1.600M7.200 16.800l-1.600 1.600"/>'),
    cloudy: i(`<path d="${CLOUD}"/>`),
    rain: i(`<path d="${HIGH}"/><path d="M8.500 17l-1 3M12.500 17l-1 3M16.500 17l-1 3"/>`),
    fog: i(`<path d="M7 11.500h10a3.300 3.300 0 0 0 .3-6.600 4.900 4.900 0 0 0-9.300-.600A3.700 3.700 0 0 0 7 11.500Z"/><path d="M4 15h16M6 18h12M9 21h6"/>`),
    storm: i(`<path d="${HIGH}"/><path d="m12.800 13.800-2.600 3.700h3.600l-2.300 3.500"/>`),
  },
  category: {
    default: i('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>'),
  },
};

/** Silhouettes vues de dessus (avant vers le haut), grille 64. */
export const SILHOUETTE = {
  trainer: '<svg viewBox="0 0 64 64" fill="currentColor"><path d="M26 8.500h12v1.600H26z" opacity=".6"/><path d="M32 7c2.600 0 4 2.500 4.200 7l.5 9.500 20.300.8c1 0 1.600.7 1.600 1.700v7c0 .9-.7 1.500-1.600 1.500L36.200 36 34.600 49l8.900.9c.7.100 1.100.600 1.100 1.200v3.600c0 .700-.500 1.200-1.200 1.200L32 56.300l-11.400-.400c-.700 0-1.200-.500-1.200-1.200v-3.600c0-.600.400-1.100 1.100-1.200l8.900-.9L27.800 36 7 34.500c-.9 0-1.600-.600-1.600-1.500v-7c0-1 .600-1.700 1.600-1.700l20.300-.8.500-9.500C28 9.500 29.400 7 32 7Z"/></svg>',
  aero: '<svg viewBox="0 0 64 64" fill="currentColor"><path d="M24.500 7.500h15v1.500h-15z" opacity=".6"/><path d="M32 6c2.700 0 4 2.500 4.200 6.500l.5 9.500 21.500 4c.8.200 1.300.800 1.300 1.500v3.200c0 .8-.6 1.300-1.300 1.300L36 35.500 34.200 49.500l8.600 1.500c.6.100 1 .600 1 1.200v2.600c0 .700-.500 1.100-1.100 1.100L32 56.500l-10.700-.6c-.6 0-1.100-.400-1.100-1.100v-2.600c0-.6.4-1.100 1-1.200l8.600-1.500L28 35.500 5.800 32c-.7 0-1.300-.500-1.300-1.300v-3.200c0-.700.500-1.300 1.300-1.500l21.500-4 .5-9.500C28 8.500 29.300 6 32 6Z"/></svg>',
  fighter: '<svg viewBox="0 0 64 64" fill="currentColor"><path d="M32 2c1.300 3 2.700 7.500 3.100 13l8.700 5.300v2.900l-8.300-.7.700 4.300L55 47.500v4L38.500 54l-.7 5h-4.300L32 57l-1.500 2h-4.300l-.7-5L9 51.500v-4l18.800-20.700.7-4.300-8.300.7v-2.900l8.700-5.300C29.300 9.500 30.700 5 32 2Z"/></svg>',
};

/** Médaille ; kind : gold | silver | bronze | none. */
const TONES = { gold: ['#ffcf5c', '#b97f12'], silver: ['#e3eaf1', '#8493a3'], bronze: ['#e6a06c', '#8c5129'], none: ['transparent', 'rgba(255,255,255,.28)'] };
export const medal = (kind) => {
  const [a, b] = TONES[kind] || TONES.none;
  const inner = kind && kind !== 'none' ? `<path d="M9 28.500 15.500 17l3.300 5 2-2.800L27 28.500Z" fill="${b}" stroke="none"/>` : '';
  const dash = inner ? '' : ' stroke-dasharray="2.500 3"';
  return `<svg viewBox="0 0 36 44" fill="none"><path d="M12 3l4 8M24 3l-4 8" stroke="${b}" stroke-width="4"/><circle cx="18" cy="25" r="14.500" fill="${a}" stroke="${b}" stroke-width="1.600"${dash}/>${inner ? `<circle cx="18" cy="25" r="11" stroke="${b}" stroke-width=".8" opacity=".7"/>` : ''}${inner}</svg>`;
};
