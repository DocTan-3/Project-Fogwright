// The approved gun drawings (side view for menus, top-down for the field) and how the soldier holds
// them. Each spec says which game weapon it draws, how it is held, and where the hands, magazine and
// muzzle sit in DRAWING units; `scale` converts drawing units to the soldier's gun space, picked per
// gun so a pistol is pistol sized next to a rifle. Real-world references: tools/gun-art and
// squad-defense/GUN-REFERENCES.md. Hand ring positions come from the approved sheets.

import { GUN_SPRITE_DATA } from './gun-sprite-data.js';

// game weapon id -> { hold, gripU, muzzleU, grip, fore, mag, base } (base: the generic art whose timing we reuse)
const S = {
  assault_rifle: { hold: 'shoulder', gripU: 20, muzzleU: 64, gripX: 125, foreX: 274, magX: 196, base: 'rifle' },
  carbine: { hold: 'shoulder', gripU: 20, muzzleU: 62, gripX: 115, foreX: 264, magX: 190, base: 'rifle' },
  ar_compact: { hold: 'shoulder', gripU: 20, muzzleU: 58, gripX: 120, foreX: 262, magX: 184, base: 'rifle' },
  smg: { hold: 'shoulder', gripU: 15, muzzleU: 44, gripX: 120, foreX: 232, magX: 175, base: 'smg' },
  smg_quiet: { hold: 'shoulder', gripU: 15, muzzleU: 44, gripX: 100, foreX: 228, magX: 152, base: 'smg' },
  shotgun: { hold: 'shoulder', gripU: 19, muzzleU: 60, gripX: 90, foreX: 231, magX: 150, base: 'shotgun', pump: true },
  breaching_shotgun: { hold: 'shoulder', gripU: 19, muzzleU: 52, gripX: 112, foreX: 256, magX: 150, base: 'shotgun' },
  lmg: { hold: 'hip', gripU: 18, muzzleU: 68, gripX: 111, foreX: 233, magX: 160, base: 'lmg', foreV: -3.6, magV: -7 },
  flamer: { hold: 'hip', gripU: 17, muzzleU: 56, gripX: 111, foreX: 250, magX: 150, base: 'flamethrower', foreV: -3.2 },
  battle_rifle: { hold: 'shoulder', gripU: 20, muzzleU: 70, gripX: 124, foreX: 262, magX: 177, base: 'marksman' },
  marksman_rifle: { hold: 'shoulder', gripU: 20, muzzleU: 70, gripX: 140, foreX: 292, magX: 96, base: 'marksman' },
  sniper: { hold: 'shoulder', gripU: 21, muzzleU: 82, gripX: 118, foreX: 222, magX: 176, base: 'marksman' },
  railgun: { hold: 'shoulder', gripU: 21, muzzleU: 80, gripX: 140, foreX: 262, magX: 200, base: 'railgun' },
  sidearm: { hold: 'pistol', gripU: 3, muzzleU: 18, gripX: 100, foreX: 100, magX: 100, base: 'pistol' },
  saber: { hold: 'pistol', gripU: 3, muzzleU: 26, gripX: 94, foreX: 94, magX: 94, base: 'pistol' },
  hammer: { hold: 'shoulder', gripU: 20, muzzleU: 62, gripX: 90, foreX: 200, magX: 90, base: 'rifle' },
  magnum: { hold: 'pistol', gripU: 3, muzzleU: 20, gripX: 70, foreX: 70, magX: 70, base: 'pistol' },
  machine_pistol: { hold: 'pistol', gripU: 3, muzzleU: 20, gripX: 66, foreX: 66, magX: 56, base: 'pistol' },
  syringe: { hold: 'pistol', gripU: 3, muzzleU: 18, gripX: 66, foreX: 66, magX: 66, base: 'pistol' },
  shield: { hold: 'pistol', gripU: 3, muzzleU: 14, gripX: 40, foreX: 40, magX: 40, base: 'pistol' },
  kestrel: { hold: 'pistol', gripU: 3, muzzleU: 20, gripX: 66, foreX: 66, magX: 60, base: 'pistol' },
  grenade_launcher: { hold: 'shoulder', gripU: 19, muzzleU: 48, gripX: 108, foreX: 258, magX: 150, base: 'shotgun' },
  rocket: { hold: 'shoulder', gripU: 21, muzzleU: 56, gripX: 184, foreX: 256, magX: 184, base: 'rocket', foreV: -1.2 },
  eat: { hold: 'shoulder', gripU: 20, muzzleU: 54, gripX: 180, foreX: 250, magX: 180, base: 'rocket' },
};

export const GUN_ART_SPECS = {};
for (const [id, s] of Object.entries(S)) {
  const top = GUN_SPRITE_DATA[id].top;
  const muzzleX = top.ox + top.w;
  const scale = (s.muzzleU - s.gripU) / (muzzleX - s.gripX);
  const u = (x) => (x - s.gripX) * scale + s.gripU;
  GUN_ART_SPECS[id] = {
    sprite: id, scale, hold: s.hold, pump: !!s.pump, base: s.base,
    muzzle: s.muzzleU, grip: [s.gripU, 0.5], fore: [u(s.foreX), s.foreV ?? (s.hold === 'pistol' ? -2.6 : -0.7)],
    mag: [u(s.magX), s.magV ?? 0], eject: u(s.foreX) * 0.45, u,
    box: { x: u(top.ox), y: top.oy * scale, w: top.w * scale, h: top.h * scale },
  };
}

const imgs = {};
// An Image for a gun's view, or null where there is no Image (tests, node)
export function gunImage(id, view) {
  const d = GUN_SPRITE_DATA[id]?.[view];
  if (!d || typeof Image === 'undefined') return null;
  const key = `${id}.${view}`;
  if (!imgs[key]) { const im = new Image(); im.src = d.uri; imgs[key] = im; }
  return imgs[key];
}
export const gunSpriteBox = (id, view) => GUN_SPRITE_DATA[id]?.[view] ?? null;
export const GUN_SPRITE_IDS = Object.keys(GUN_SPRITE_DATA);

// Resolves once every drawing has decoded, so menus can redraw their pictures
export const gunSpritesReady = typeof Image === 'undefined' ? Promise.resolve() : Promise.all(
  GUN_SPRITE_IDS.flatMap((id) => ['side', 'top'].map((v) => { const im = gunImage(id, v); return im.decode ? im.decode().catch(() => {}) : Promise.resolve(); })),
);
