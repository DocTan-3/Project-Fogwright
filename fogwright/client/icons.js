// Fogwright icon set: small flat SVG icons drawn on a 24×24 grid, same "polished flat" look as the
// map (solid fills, a darker outline, one highlight). ico(name, px) returns an inline <svg> string.

const O = '#1d2128'; // outline
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" stroke="${O}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const C = (cx, cy, r, fill, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${O}" stroke-width="1.4" ${extra}/>`;
const R = (x, y, w, h, rx, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${O}" stroke-width="1.4"/>`;
const L = (d, col = O, w = 1.4) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const ICONS = {
  // ---- resources --------------------------------------------------------------------------
  wood: R(3, 9, 18, 7, 3.5, '#a8743f') + C(18, 12.5, 3, '#e0b47a') + L('M17 12.5h2', '#a8743f') + L('M6 11.5h7'),
  scrap: P('M4 15l4-8 5 3 3-4 4 9-6 4z', '#9aa3ad') + L('M9 11l2 5M15 9l1 6', '#6c757f'),
  cans: R(6, 5, 12, 15, 2.5, '#c9524a') + `<rect x="6" y="10" width="12" height="5" fill="#f0e2c4" stroke="${O}" stroke-width="1.4"/>` + L('M6 7.5h12'),
  meal: P('M3 13h18a9 6 0 0 1-18 0z', '#e7ddd0') + C(9, 11.5, 2.2, '#d9893f') + C(14.5, 11, 2.4, '#7cb85a') + L('M8 6c0-1.5 1.5-1.5 1.5-3M12.5 6c0-1.5 1.5-1.5 1.5-3', '#9aa3ad'),
  veg: P('M12 21c-4-3-6-7-4-11 2-3 6-3 8 0 2 4 0 8-4 11z', '#e08a3a') + P('M12 8c-1-3-3-4-5-4 1 2 3 4 5 4zM12 8c1-3 3-4 5-4-1 2-3 4-5 4z', '#6fb257'),
  bandage: `<g transform="rotate(-40 12 12)">` + R(3, 8.5, 18, 7, 3.5, '#f1d9b8') + R(9, 8.5, 6, 7, 0, '#e9c69c') + `</g>` + C(11, 11, 0.6, O) + C(13, 13, 0.6, O),
  medicine: R(5, 7, 14, 13, 3, '#f4f1ea') + R(8, 3, 8, 4, 1, '#5fb3d9') + P('M10.5 10h3v2.5H16v3h-2.5V18h-3v-2.5H8v-3h2.5z', '#e0675a'),
  cloth: P('M4 7c3-2 5 1 8 0s5-2 8 0v10c-3-2-5 1-8 0s-5-2-8 0z', '#8f7bb8') + L('M8 9v8M14 8.5v8', '#6f5d96'),
  ammo: R(5, 9, 4, 11, 1, '#d6a637') + P('M5 9c0-3 2-5 2-5s2 2 2 5z', '#b06c3a') + R(10, 9, 4, 11, 1, '#d6a637') + P('M10 9c0-3 2-5 2-5s2 2 2 5z', '#b06c3a') + R(15, 9, 4, 11, 1, '#d6a637') + P('M15 9c0-3 2-5 2-5s2 2 2 5z', '#b06c3a'),
  bolts: L('M5 19L17 7', O, 3.4) + L('M5 19L17 7', '#a8743f', 1.8) + P('M15 4l6 0-1 5z', '#9aa3ad') + P('M4 17l-1 4 4-1z', '#e8b04a'),
  gadgets: R(4, 5, 16, 11, 2, '#4b5563') + R(6, 7, 12, 7, 1, '#7fa8b8') + L('M9 8l3 3-2 1 3 2', '#e8f1f4', 1.2) + R(9, 16, 6, 3, 0.5, '#6b7280'),
  oldclothes: P('M8 4l4 2 4-2 4 4-3 3v9H7v-9L4 8z', '#7f9b6b') + L('M10 14l2 2 2-2', '#5e7a4c'),
  furniture: R(5, 10, 14, 4, 1, '#a8743f') + P('M7 14v6M17 14v4', '#a8743f') + L('M17 18l2 2') + R(6, 4, 4, 6, 1, '#c08a55'),
  carparts: C(12, 12, 8, '#4b5563') + C(12, 12, 4.5, '#9aa3ad') + C(12, 12, 1.5, O),
  syringe: `<g transform="rotate(45 12 12)">` + R(9, 5, 6, 12, 1, '#e8f1f4') + `<rect x="9.7" y="10" width="4.6" height="6.3" fill="#d24a4a"/>` + R(8, 3, 8, 2, 0.6, '#9aa3ad') + L('M12 17v5', O, 1.4) + `</g>`,

  // ---- decision kinds ---------------------------------------------------------------------
  build: P('M3 20l9-9 2 2-9 9z', '#a8743f') + P('M11 6l4-3 6 6-3 4-3-1-3-3z', '#9aa3ad'),
  scavenge: P('M6 8h12l1 12H5z', '#a17c4f') + P('M9 8a3 3 0 0 1 6 0', 'none') + L('M9 12h6', '#7b5c37'),
  research: P('M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3', '#e8f1f4') + P('M7 15h10l2 3.5a1.5 1.5 0 0 1-1.3 2.2H6.3A1.5 1.5 0 0 1 5 18.5z', '#7cc47f'),
  craft: P('M4 18l8-8 2 2-8 8H4z', '#9aa3ad') + C(16, 8, 4, '#e8b04a') + C(16, 8, 1.5, O),
  night: P('M15 3a8 8 0 1 0 6 13A9 9 0 0 1 15 3z', '#e8d9a0'),
  day: C(12, 12, 4.5, '#f0c24a') + L('M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8', '#d99b2b', 1.8),
  rations: R(5, 4, 14, 16, 2, '#f0e2c4') + L('M8 9h8M8 12h8M8 15h5', '#9a8a6b'),
  stranger: C(12, 8, 4, '#c9b49a') + P('M4 21c0-5 4-8 8-8s8 3 8 8z', '#56606d') + P('M7 7c1-4 9-4 10 0-3-1-7-1-10 0z', '#3b4048'),
  traders: P('M3 9h18l-2 11H5z', '#c08a55') + P('M7 9l2-5M17 9l-2-5', 'none') + C(12, 14, 2.5, '#e8b04a'),
  radio: R(3, 9, 18, 11, 2, '#6b7280') + C(8, 14.5, 3, '#4b5563') + L('M14 13h4M14 16h4', '#e8f1f4') + L('M7 9l10-6', O, 1.6),
  find: C(10, 10, 6, '#bfe1ee') + L('M14.5 14.5L20 20', O, 3) + L('M8 8a3 3 0 0 1 3-1.5', '#fff', 1.3),
  bitten: P('M4 8c2 8 14 8 16 0', '#f0d7c4') + P('M7 10l1.5 3 1.5-2.5 2 3 2-3 1.5 2.5 1.5-3', '#fff') + C(18, 17, 2, '#c9332f') + C(8, 18.5, 1.3, '#c9332f'),
  sick: C(12, 12, 9, '#a6c96a') + C(9, 10, 1.2, O) + C(15, 10, 1.2, O) + L('M8.5 16c2-2 5-2 7 0'),
  story: P('M2 6c3-1.5 7-1.5 10 1 3-2.5 7-2.5 10-1v13c-3-1.5-7-1.5-10 1-3-2.5-7-2.5-10-1z', '#b58cff') + L('M12 7v13', '#3a2a5c', 1.4) + L('M5 10c1.5-.5 3-.3 4.5.3M5 13.5c1.5-.5 3-.3 4.5.3M14.5 10.3c1.5-.6 3-.8 4.5-.3M14.5 13.8c1.5-.6 3-.8 4.5-.3', '#efe6ff', 1.2),
  danger: P('M12 3l10 18H2z', '#e8b04a') + L('M12 9v6', O, 2) + C(12, 18, 0.8, O),

  // ---- story items (keepsakes) ------------------------------------------------------------
  frequency: P('M5 20c3-1 5-4 5-8M10 12c0-3-2-5-4-6', 'none') + L('M4 18a10 10 0 0 0 0-12M8 15a5 5 0 0 0 0-6', '#5fb3d9', 1.8) + C(13, 12, 2, '#e8b04a') + L('M15 12h6', O),
  file: P('M6 3h9l4 4v14H6z', '#e9dcc0') + P('M15 3v4h4', '#d2c19d') + L('M9 11h7M9 14h7M9 17h4', '#8f7f5f') + R(8, 5, 4, 3, 0.5, '#c9524a'),
  keycard: R(3, 6, 18, 12, 2, '#5c7a5a') + R(5, 9, 5, 6, 1, '#e8b04a') + L('M13 10h6M13 13h4', '#cfe0cc'),
  sample: R(9, 3, 6, 3, 1, '#9aa3ad') + P('M10 6h4v12a2 2 0 0 1-4 0z', '#f4f1ea') + `<path d="M10.7 11h2.6v7a1.3 1.3 0 0 1-2.6 0z" fill="#c9332f"/>`,
  blood: P('M12 3c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z', '#c9332f') + L('M9.5 14a3 3 0 0 0 1.5 3', '#f19a95', 1.4),
  zero: C(12, 8, 4.5, '#b7c49a') + P('M4 21c0-5 4-8 8-8s8 3 8 8z', '#d9d4c7') + C(10.3, 7.5, 0.9, '#c9332f') + C(13.7, 7.5, 0.9, '#c9332f'),
  loop: L('M5 12a7 7 0 0 1 12-5l2 2', '#9ab0d9', 2.2) + P('M20 4v6h-6z', '#9ab0d9') + L('M19 12a7 7 0 0 1-12 5l-2-2', '#9ab0d9', 2.2) + P('M4 20v-6h6z', '#9ab0d9'),
  cure: R(9, 2.5, 6, 3, 1, '#9aa3ad') + P('M10 5.5h4v13a2 2 0 0 1-4 0z', '#f4f1ea') + `<path d="M10.7 9h2.6v9.5a1.3 1.3 0 0 1-2.6 0z" fill="#5fd0b0"/>`,

  // ---- interface -------------------------------------------------------------------------
  lock: R(5, 10, 14, 11, 2, '#e8b04a') + P('M8 10V7a4 4 0 0 1 8 0v3', 'none') + C(12, 15, 1.4, O),
  clock: C(12, 12, 9, '#f4f1ea') + L('M12 7v5l3 2', O, 1.8),
  people: C(9, 8, 3.2, '#c9b49a') + P('M3 20c0-4 3-6 6-6s6 2 6 6z', '#5fb3d9') + C(16.5, 9, 2.8, '#c9b49a') + P('M13 15c1-1 2-1.5 3.5-1.5 3 0 4.5 2 4.5 5.5h-6', '#e8b04a'),
  world: P('M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z', '#c9d7a6') + L('M9 4v14M15 6v14', '#8fa070') + C(16, 11, 1.4, '#c9332f'),
  camp: P('M3 20L12 5l9 15z', '#c08a55') + P('M12 20l-3-6h6z', '#3b2a1c'),
  skull: P('M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14z', '#efe8da') + C(9, 11, 1.8, O) + C(15, 11, 1.8, O) + L('M10 20v-2M14 20v-2'),
  heart: P('M12 20S4 14 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5-8 11-8 11z', '#e0675a'),
  fog: L('M3 9h12M6 13h15M3 17h11', '#c3cdd8', 2.4),
  ff: P('M3 6l8 6-8 6zM12 6l8 6-8 6z', '#e8b04a'),
  gain: C(12, 12, 9, '#7cc47f') + L('M12 7.5v9M7.5 12h9', '#13301a', 2.2),
  lose: C(12, 12, 9, '#e0675a') + L('M7.5 12h9', '#3a1210', 2.2),
  uses: C(12, 12, 9, '#e8b04a') + L('M12 7v5l3 2', '#3a2a10', 2),
  skip: P('M5 6l9 6-9 6z', '#9aa3ad') + R(16, 6, 3, 12, 0.5, '#9aa3ad'),
};
Object.assign(ICONS, {
  candle: R(9, 10, 6, 11, 1, '#efe8da') + P('M12 3c2 2.5 2.5 4 2.5 5a2.5 2.5 0 0 1-5 0c0-1 .5-2.5 2.5-5z', '#f5a640') + L('M12 8v2'),
  cake: R(4, 12, 16, 8, 2, '#e9c69c') + P('M4 14c2 1.5 4 1.5 6 0s4-1.5 6 0 3 1 4 0', 'none') + L('M4 14.5c2 1.5 4 1.5 6 0s4-1.5 6 0 3 1 4 0', '#e88fa0', 2) + R(11, 6, 2, 6, 0.5, '#5fb3d9') + P('M12 2.5c1 1.2 1.3 2 1.3 2.5a1.3 1.3 0 0 1-2.6 0c0-.5.3-1.3 1.3-2.5z', '#f5a640'),
  keys: C(8, 9, 4.5, 'none') + L('M8 9m-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0', '#c9a24a', 2) + L('M11 12l8 8M16 17l2-2M18.5 19.5l1.5-1.5', '#c9a24a', 2),
  broken: P('M12 20S4 14 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5-8 11-8 11z', '#b04a4a') + L('M12 8l-2 4 3 2-2 5', '#1d2128', 1.6),
});
// structures share the build icon set
Object.assign(ICONS, {
  wall: R(3, 8, 18, 9, 1.5, '#a8743f') + L('M9 8v9M15 8v9', '#7b5530'),
  rwall: R(3, 8, 18, 9, 1.5, '#8d8f93') + L('M9 8v9M15 8v9M3 12.5h18', '#5d6066'),
  door: R(6, 3, 12, 18, 1.5, '#a8743f') + C(15, 12, 1, '#e8b04a'),
  campfire: L('M5 20l14-4M5 16l14 4', '#7b5530', 2.4) + P('M12 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-5 1-8z', '#f08a3a') + P('M12 10c1.5 2 2.5 3 2.5 4a2.5 2.5 0 0 1-5 0c0-1 1-2 2.5-4z', '#ffd36b'),
  torch: R(10.5, 10, 3, 11, 1, '#7b5530') + P('M12 2c2 3 3 4 3 6a3 3 0 0 1-6 0c0-2 1-3 3-6z', '#f5a640'),
  bed: R(3, 6, 18, 14, 2, '#5a6f9a') + R(5, 7.5, 14, 4, 1.5, '#eae4d8'),
  workbench: R(3, 9, 18, 4, 1, '#a8743f') + P('M5 13v7M19 13v7', '#a8743f') + R(13, 5, 5, 4, 1, '#9aa3ad'),
  salvage: R(3, 11, 18, 4, 1, '#8a6a45') + P('M5 15v5M19 15v5', '#8a6a45') + P('M7 4l6 6-2 1-6-6z', '#9aa3ad'),
  stockpile: R(4, 9, 16, 11, 1.5, '#c08a55') + L('M4 13h16M12 9v11', '#8a6a45'),
  trap: P('M3 19h18', 'none') + P('M5 19l2-8 2 8M10 19l2-10 2 10M15 19l2-8 2 8', '#9aa3ad'),
  coolbox: R(4, 8, 16, 12, 2, '#5fb3d9') + R(4, 5, 16, 4, 1.5, '#e8f1f4') + L('M10 13h4'),
  garden: R(3, 13, 18, 7, 1.5, '#6b4a2e') + P('M7 13c0-4 2-5 3-6-1 3 0 5-3 6zM12 13c0-5 2-6 4-7-1 4-1 6-4 7zM17 13c0-3 1-4 2-5 0 3 0 4-2 5z', '#6fb257'),
  tower: P('M8 21l2-12h4l2 12z', '#a8743f') + P('M6 9h12l-2-5H8z', '#c08a55') + L('M9 15h6'),
});
// places, controls and status (no emoji anywhere: everything is drawn)
Object.assign(ICONS, {
  house: P('M3 11l9-7 9 7v9H3z', '#b08a62') + R(10, 14, 4, 6, 0.5, '#5a4128') + R(6, 12, 3, 3, 0.5, '#e8d89a'),
  gas: R(4, 5, 10, 15, 1.5, '#c0463a') + R(6, 7, 6, 4, 0.8, '#e8f1f4') + L('M14 9l3 2v7a1.5 1.5 0 0 0 3 0v-8l-3-3', O, 1.6),
  farm: P('M4 20V11l8-6 8 6v9z', '#a8463a') + R(9, 13, 6, 7, 0.5, '#e9dcc3') + L('M9 13l6 7M15 13l-6 7', '#a8463a', 1.2),
  pharmacy: R(4, 4, 16, 16, 3, '#4fa36a') + R(10, 7, 4, 10, 0.5, '#f3f6f4') + R(7, 10, 10, 4, 0.5, '#f3f6f4'),
  hospital: R(3, 6, 18, 14, 1.5, '#dfe3e6') + R(10.5, 8.5, 3, 9, 0.5, '#c0392b') + R(7.5, 11.5, 9, 3, 0.5, '#c0392b'),
  quarantine: C(12, 12, 9, '#e8b04a') + C(12, 12, 2.2, '#1d2128') + P('M12 4.5a3.5 3.5 0 0 1 3 5.2M12 4.5a3.5 3.5 0 0 0-3 5.2M5.6 16.2a3.5 3.5 0 0 0 5.9.3M18.4 16.2a3.5 3.5 0 0 1-5.9.3', 'none'),
  relay: L('M12 4v17M8 21l4-9 4 9M9 14h6', '#9aa3ad', 1.6) + P('M7 6a7 7 0 0 1 10 0', 'none') + L('M7.5 6.5a6 6 0 0 1 9 0M9.5 8.5a3 3 0 0 1 5 0', '#c96a52', 1.4),
  checkpoint: P('M4 14a8 6 0 0 1 16 0z', '#5f6b46') + R(3, 14, 18, 3, 1, '#4b5537') + L('M12 8v2', '#2a2f20', 1.6),
  police: R(3, 10, 18, 8, 2.5, '#2f3a58') + P('M7 10l2-4h6l2 4z', '#dfe3e6') + R(9, 4, 6, 2.5, 1, '#3b6fd1') + C(7, 18, 2, '#1d2128') + C(17, 18, 2, '#1d2128'),
  trash: R(6, 7, 12, 14, 1.5, '#8f979e') + R(4, 4.5, 16, 3, 1, '#aab1b7') + L('M10 10v8M14 10v8', '#4a5056'),
  zombie: C(12, 10, 6.5, '#8c9479') + C(9.6, 9.5, 1.3, '#d8483a') + C(14.4, 9.5, 1.3, '#d8483a') + L('M9 14l1.5-1 1.5 1 1.5-1 1.5 1', '#3a1210', 1.2) + P('M6 20c1-3 3.5-4 6-4s5 1 6 4', '#5d6878'),
  walk: C(13, 4.5, 2.3, '#c9d1da') + L('M12 8l-2 6 3 3 1 5M12 8l3 4 3 1M10 14l-3 6M12 9l-4 2-1 3', '#c9d1da', 2.2),
  pause: R(6, 5, 4, 14, 1, '#e9ecef') + R(14, 5, 4, 14, 1, '#e9ecef'),
  play: P('M7 5l12 7-12 7z', '#e9ecef'),
  down: L('M6 9l6 6 6-6', '#e9ecef', 2.4),
  up: L('M6 15l6-6 6 6', '#e9ecef', 2.4),
  dusk: P('M3 17a9 9 0 0 1 18 0z', '#f0a24a') + L('M2 20h20', '#9aa3ad', 1.6),
  mood: C(12, 12, 9, '#e8c25a') + C(9, 10, 1.2, '#1d2128') + C(15, 10, 1.2, '#1d2128') + L('M8.5 14.5c2 2 5 2 7 0', '#1d2128', 1.6),
  food: P('M4 12c0-4 4-7 8-7s8 3 8 7v7H4z', '#d9a35a') + L('M8 12v3M12 11v4M16 12v3', '#8a5a2a', 1.4),
  rest: C(12, 12, 9, '#5f7fb3') + L('M8.5 9h5l-5 6h5', '#e9ecef', 1.8),
  fight: L('M5 19L17 7M7 7l12 12', '#c9d1da', 2.4) + L('M15 5l4 4M5 15l4 4', '#8a6a45', 2.4),
  alert: C(12, 12, 9, '#e8b04a') + R(10.8, 6, 2.4, 8, 1, '#1d2128') + C(12, 17, 1.4, '#1d2128'),
  grave: P('M7 21V10a5 5 0 0 1 10 0v11z', '#8f979e') + L('M12 9v7M9.5 11.5h5', '#4a5056', 1.6),
  close: L('M6 6l12 12M18 6L6 18', '#c9d1da', 2.4),
  log: R(3, 9, 18, 6, 3, '#8a6a45') + C(18, 12, 2.6, '#c19a6b'),
});
// decision cards → icon
export const CARD_ICON = {
  firstday: 'camp', build: 'build', scavenge: 'scavenge', research: 'research', craft: 'craft', night: 'night', rations: 'rations',
  stranger: 'stranger', strangerReturns: 'stranger', strangerTurns: 'danger', traders: 'traders', varga: 'radio', radioWreck: 'radio',
  cureStart: 'cure', needBench: 'workbench', radioGuests: 'radio', find: 'find', radioFind: 'radio', story_file: 'file',
  story_keycard: 'keycard', sealed: 'lock', story_blood: 'blood', bitten: 'bitten', sick: 'sick',
  lastWords: 'candle', breaking: 'broken', quarrel: 'danger', closer: 'heart', birthday: 'cake', joelDream: 'keys', joelTruth: 'keys', joelAfter: 'keys', piaLost: 'broken', dejavu: 'loop', joelDoubt: 'stranger', kesselRoute: 'world', routeBack: 'danger', vargaTower: 'radio', vargaDead: 'file', kinOffer: 'stranger', coastDream: 'heart',
};

export function ico(name, px = 18, cls = '') {
  const body = ICONS[name];
  if (!body) return '';
  return `<svg class="ico ${cls}" width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
export const ICON_NAMES = Object.keys(ICONS);
// for canvas drawing: the same icon as an Image (ready on the next frame)
const IMG = {};
export function icoImg(name) {
  if (IMG[name]) return IMG[name].complete ? IMG[name] : null;
  const body = ICONS[name]; if (!body || typeof Image === 'undefined') return null;
  const im = new Image(); im.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24">${body}</svg>`);
  IMG[name] = im; return null;
}
