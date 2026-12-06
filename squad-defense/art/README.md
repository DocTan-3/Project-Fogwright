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
  cls: 'cadet',       // cadet (default, plain issue kit) | assault | vanguard | engineer | medic: now only legacy look ids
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

## Look layers (transmog)

Gear stats and looks are separate: helmets and armor carry perks in the game,
but any look can go over any gear. The soldier is drawn in layers: body,
armor, backpack, helmet, and a reserved `cyber` layer for cybernetics later.

```js
drawSoldier(ctx, x, y, size, { cls: 'medic', helmet: 'vanguard', armor: 'engineer', backpack: 'radio', ... });
```

`HELMET_LOOKS` and `ARMOR_LOOKS` list the looks: the cadet issue kit (default),
the old class looks, pilot and boonie helmets, and five themed sets with bold
silhouettes (no capes), one per tree branch: Lifeline (green, round cross
shoulders, vial rig), Breacher (red, wedge breastplate, armored collar, slit
visor), Bulwark (yellow, huge slab shoulders with hazard edges, brow guard),
Strike Command (purple, swept shoulder fins, whip antenna, monocle) and
Logistics (blue, bulging cargo pouches, cap with headset). `opts.loadout`
draws the helmet light ring. The class sets only the accent color (stripes, tags, medic armband),
so the class stays readable whatever the look. New look sets are being decided.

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

# Bugs, defenses and terrain

Same soft-shaded style as the soldiers, same light (top-left) and shadow
(down-right). `kit.js` holds the shared painter and shape helpers; `bugs.js`
and `base.js` import it. `world.html` is the viewer for all of it (serve the
folder as above and open `world.html`).

## Bugs (`bugs.js`)

```js
import { drawBug, BUGS, BUG_ARMOR, GAME_BUG_ART, drawAcidGlob, drawAcidPool } from './art/bugs.js';

drawBug(ctx, screenX, screenY, sizePx, {
  kind: 'warrior',  // skitter | warrior | spitter | ravager | broodmother | nest | burrower | bomber | shrieker
  pose: 'walk',     // idle | walk | attack | dead  (+ emerge for burrower, spawn for nest)
  facing: angle,    // radians, 0 = east
  t: seconds,
  elite: false,     // darker, redder shell, bone crest, glowing veins, doubled front armor
  hp: 1,            // 0..1, cracks and leaking glow below 0.6
  scheme: 'rust',   // rust (chosen) | violet | bone
  seed: e.id,       // gait phase and small variation per bug
});
```

Doc's picks: hard-shell arachnid insects, rust chitin with acid green glow,
elites marked by an armor crest plus glowing veins, the game's roster plus
three new bugs (Burrower, Bile Bomber, Shrieker).

**Armor and flanking.** Every bug wears plates on its front and sides and has a
soft, pale, glowing weak spot at the rear (the abdomen tip; the Broodmother's
is around her ovipositor, the Burrower's is its tail). `BUG_ARMOR` gives
suggested armor per facing for the build, not tuned yet. Elites draw a second
layer of front armor and should add +1 front and side.

Size: pass about `radius * 2 * 2.1` like the soldiers, times
`ELITE.radius` (1.2) for elites. The Broodmother and Ravager are scaled to fit
their footprint.

`drawAcidGlob` draws a spitter projectile in flight; `drawAcidPool` a puddle
on the ground.

## Structures and objectives (`base.js`)

```js
import { drawStructure, STRUCTURES, GAME_STRUCTURE_ART } from './art/base.js';

drawStructure(ctx, screenX, screenY, sizePx, {
  kind: 'sentry',   // sentry | heavy_sentry | barricade | mine | tar | hq | terminal | uplink | sample | extraction | tank | wall | crate
  facing: angle,    // turret aim, barricade long axis, sample canister turn
  t: seconds,
  hp: 1,            // scorch, smoke, sparks, cracks as it drops
  firing: false,    // turrets: alternating muzzle flash and recoil
  progress: null,   // objectives: 0..1 ring
  active: false,    // objectives: lit / in use (screen on, dish turning, flare smoke)
  links: { n, e, s, w }, // wall only: which neighbours are wall too
});
```

Military prefab look: olive and gunmetal with hazard stripes, concrete,
sandbags. `GAME_STRUCTURE_ART` maps the game's device and objective ids.

## Terrain (`base.js`)

- `drawGround(ctx, x, y, w, h, { seed, unit })`: mottled rusty rock with
  cracks, pebbles, dust and scrub. Draw once into an offscreen canvas.
- `drawPlateau(ctx, outlinePts, { height, seed })`: raised ledge with cast
  shadow, cliff face on the south side and a lit rim on north and west edges.
  This can replace the blob plateaus in `client/terrain.js`.
- `drawRock`, `drawCreep` (hive goo with pulsing veins, for nests and
  bug-held ground), `drawCrater`, `drawScrub`.

None of this is wired into `client/render.js` yet, on purpose: that belongs to
the build work, like the soldier hookup above.

# Design decisions so far (Doc's picks, 2026-12-06)

Read this before changing the art. Doc's rule: **ask design questions
(multiple-choice cards with a recommendation) before drawing anything new.**

**No classes.** Everyone starts as a cadet. `cls` survives only as a legacy
look id; the default is `cadet`.

**Soldier layers (transmog).** Helmets and armor carry perks in the game, but
looks are separate: any look over any gear. Layers: body, armor, backpack,
helmet, helmet light, and a reserved `cyber` layer for cybernetics later.
- Default look: cadet "plain issue kit" (clean olive helmet, basic carrier,
  one pouch each side). Other looks unlock later.
- Helmet looks: cadet, the four old class helmets, full-visor pilot helmet,
  boonie hat, plus one per armor set.
- Armor looks are **themed sets, one per skill-tree branch**, each with a
  matching helmet and **bold silhouettes, no capes**: Lifeline (green),
  Breacher (red), Bulwark (yellow), Strike Command (purple), Logistics (blue).

## Helmet light ring rule

Every helmet has a light ring so squadmates can read your loadout at a glance
(this replaces classes as the way to tell roles apart):
- The ring is split into **one segment per support slot** the player brought
  (1 to 5 slots). Empty slots show as dark segments.
- Each segment takes the color of that support item's role / tree branch:
  - **green**: medical (Lifeline)
  - **red**: anti-armor, e.g. rocket tube, railgun, AT mines (Breacher)
  - **yellow**: sentries, mines, barricades, defenses (Bulwark)
  - **purple**: airstrikes and other strikes (Strike Command)
  - **blue**: supply and recon (Logistics)
- Mixed loadouts are shown honestly, segment by segment (two medical plus one
  anti-armor = two green segments and one red), never blended or majority-only.
- Code: `drawSoldier(..., { loadout: ['medical', 'medical', 'antiarmor'] })`,
  colors in `LOADOUT_COLORS` in `soldier.js`. The game should build `loadout`
  from the player's equipped support calls, in slot order.

**Support items are all called in** (no scrap building). Each call-in is a
thrown beacon, then an armored drop pod that lands (crushing what is under it)
and opens its petals. Call-ins kept: gun, rocket and flame sentries (one
shared body, only the weapon on top changes, `weapon` option on `sentry`),
heavy sentry, barricade, mine, anti-tank mine, tar pit, supply pod.

**Anti-armor.** Disposable one-shot rocket tube (`weapon: 'rocket'`, like an
EAT, no backpack; backpack-fed reloadable launchers come later from an
explosives R&D division), self-contained railgun with a swappable power cell
(`weapon: 'railgun'`), anti-tank mines.

**Bugs.** Hard-shell arachnids, rust chitin with acid green glow. Elites:
bone crest, darker shell, glowing veins, doubled front armor. Roster: the
game's six plus Burrower, Bile Bomber, Shrieker. Every bug shows front/side
plates and a soft glowing rear weak spot (armor per facing, flank or use AP).
`BUG_ARMOR` is a suggestion; the game's own armor values live in
`src/config.js` and win.

**World.** Military prefab gear on rusty alien rock.

## Previews
- `preview.html`: soldiers (serve the folder, open it).
- `world.html`: bugs, call-ins, structures, terrain, live battle scene.
- One-file build of `world.html`: `python3 art/build-preview.py out.html`.
- Published preview (Doc's account): https://claude.ai/artifact/XRtgfcpYmHAB8JGNbvJia4

Nothing here is wired into `client/render.js` yet.
