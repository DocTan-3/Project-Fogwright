# Squad Defense soldier art

Code-drawn, soft-shaded top-down soldiers for the four classes. Everything is
canvas 2D: paths, gradients, outlines and shading, no images or textures.

- `soldier.js` is the drawing module. It has no imports and no game state, so
  the renderer can call it without touching the simulation.
- `preview.html` is the viewer: every class, weapon and pose, a facing
  control and mouse aim. ES modules don't load over `file://`, so serve the
  folder (for example `npx serve squad-defense/art` or
  `python3 -m http.server` from this folder) and open `preview.html`.

## API

```js
import { drawSoldier, CLASSES, BACKPACKS, WEAPONS, POSES, GAME_WEAPON_ART, GAME_CLASS_ART, CLASS_DEFAULT_BACKPACK } from './art/soldier.js';

drawSoldier(ctx, screenX, screenY, sizePx, {
  cls: 'assault',     // assault | vanguard | engineer | medic
  backpack: 'radio',  // none | radio | shield | tools | medic  (loadout item, any class)
  weapon: 'rifle',    // pistol | smg | rifle | shotgun | lmg | marksman | flamethrower | tool
  pose: 'idle',       // idle | walk | run | fire | reload | build | downed | revive
  facing: angle,      // world angle in radians, 0 = east, canvas y down
  t: seconds,         // animation clock; every pose loops on it
  progress: 0..1,     // optional: reload progress, or the revive ring on a downed soldier
  palette: { ... },   // optional color overrides (for example team tint)
});
```

`sizePx` is the soldier's footprint (shoulders plus backpack). About 48 px is
the in-game size. Fine detail (stitching, rivets, rail notches, scratches on
boots) turns off by itself below about 70 px, so small sprites stay clean.

The light always comes from the top-left of the screen and the drop shadow
always falls down-right, whatever way the soldier faces.

## What each class looks like (body only)

| Class | Accent | Body gear |
| --- | --- | --- |
| Assault | blue `#4fa3ff` | triple mag pouches, grenade bandolier, helmet cam |
| Vanguard | orange `#ffb347` | stacked three-plate pauldrons with rivets, forearm bracer, face-guard grille, crest helmet |
| Engineer | green `#5ee08a` | hard hat with headlamp, hazard-striped pauldrons, tool loops, hazard tape |
| Combat Medic | pink `#ff6b8a` | cross on helmet and armbands, chest pouches, glowing stim injectors |

## Backpacks (loadout layer)

Backpacks are separate from the body so they can be part of the loadout: any
class can wear any pack, or none (then the back of the plate carrier shows).
Packs keep their own colors; tags and some parts pick up the wearer's accent.

| Id | Pack |
| --- | --- |
| `none` | no pack, carrier back panel with drag handle |
| `radio` | compact radio pack with antenna, ammo can, side pouches |
| `shield` | folded shield plate over a power unit, hazard chevrons |
| `tools` | two welding tanks with gauges, toolbox, wrench and hammer, cable coil |
| `medic` | med pack with cross, IV bag, defib unit |

`CLASS_DEFAULT_BACKPACK` gives a sensible pack per class until loadouts exist.
New packs are one function each in `soldier.js` plus an entry in `BACKPACKS`.

## Poses

- **idle**: breathing (shoulders, chest and weapon sway).
- **walk / run**: stride cycle with shoulder counter-twist; running carries
  the weapon at low ready across the body.
- **fire**: recoil kick at each weapon's own fire rate, muzzle flash, flying
  brass (red shells for the shotgun, which also pumps). The flamethrower
  shoots a flame stream with smoke; the tool sparks.
- **reload**: support hand pulls the magazine, goes to the chest pouch and
  back, then slaps it home. Pass `progress` to sync it with the game's reload.
- **build**: kneels, weapon slung on the back, construction tool held out
  with welding sparks.
- **downed**: lying on the back, cracked visor, weapon dropped, pulsing
  bleed-out ring and a help beacon. Pass `progress` to show a revive ring.
- **revive**: kneels, weapon slung, both hands pressing forward with a glowing
  stim injector.

## Hooking it into the game

Not wired in yet, on purpose: `client/render.js` belongs to the build work.
The change there is small: in `drawPlayer`, replace the circle and the facing
line with

```js
drawSoldier(ctx, sx, sy, r * 2 * 2.1, {
  cls: GAME_CLASS_ART[CLASSES[p.cls].name],
  backpack: p.backpack ?? CLASS_DEFAULT_BACKPACK[GAME_CLASS_ART[CLASSES[p.cls].name]],
  weapon: GAME_WEAPON_ART[p.weapon] ?? 'rifle',
  pose,                 // see below
  facing: Math.atan2(p.fy, p.fx),
  t: performance.now() / 1000 + p.id * 0.37,
});
```

and pick `pose` from player state: `downed` when down, `revive` while
reviving, `build` while placing, `reload` while reloading, `fire` on the
frames after a shot, `run` when sprinting, `walk` when moving, else `idle`.
The sim may need to expose a reloading flag and a "fired this tick" flag if it
does not already.

`GAME_WEAPON_ART` maps the game's weapon ids to the drawn weapons. Grenade
launcher and rocket have no drawing of their own yet and fall back to the
shotgun and LMG shapes.
