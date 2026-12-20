# Fogwright: roguelike decision survival (playable prototype)

A portrait, one-handed, top-down 2D zombie colony sim for phones, played in the browser first. RimWorld-style systems (needs, moods, autonomous work, stockpiles, blueprints), set in a modern zombie apocalypse caused by the Fog. Design notes live in the brainstorm doc; this folder is the first playable version that tests whether the core loop is fun on a phone.

**How it plays now:** you don't give orders, you make decisions, Frostpunk style. A timer counts down to each decision card (2 or 3 options, each with pros and cons, plus Skip); the game waits while you choose, then you watch the survivors live with it. Quick decisions pop up when something happens (a find, a bite, a sickness). Story chains (the stranger, the traders, the radio) come back over several days and unlock new places, buildings and research. Each run draws a new deck from the seed. Goal: survive 5 nights.

Decision code: `src/decisions.js` (cards, stories, the camp planner, the countdown). The colony sim underneath is unchanged and still fully autonomous.

## Run it

No build step and no dependencies. Node 20+ for the tests and tools.

```sh
cd fogwright
npm run serve          # python3 -m http.server 8000, then open http://localhost:8000/
npm test               # simulation tests
npm run nights -- 16   # headless runs answering decisions sensibly (--skip skips all, --random picks anything)
npm run build          # one self-contained file: dist/fogwright.html (works from file://)
```

Add `?seed=anything` to the URL to start a fresh game on a fixed seed.

## What's in it

- **Camp map** (a forest clearing with a road north) and a **world map** with five places: a suburban house, a gas station, Hollis farm, a pharmacy and a police station. Each place opens as its own small map that stays as you left it.
- **Three survivors** with a few basic items, **innate stats** (Strength, Agility, Grit, Wits, Care) and a trait. Stats drive behavior: Grit decides whether they stand or run, Care makes them help a friend under attack and do the cooking and bandaging, Strength makes them chop and salvage, Wits makes them build, craft and search.
- **Needs:** food, rest and mood. Mood shows every reason (hungry, slept in a bed, cold in the dark Fog, a friend died, wearing clothes they like). Very low mood causes a breakdown.
- **Autonomous jobs:** chop trees, salvage wrecks and junk, pick berries, haul, build blueprints, feed the campfire, cook vegetables into meals, craft at the workbench, bandage the wounded, change into better gear. **Standing orders** set how much wood, scrap and meals to keep in stock.
- **Build:** walls, doors, campfire, torch posts, beds, workbench. Survivors fetch the materials from the stockpile.
- **Crafting:** spears, clubs, machetes, scrap vests, padded jackets, bandages, and (after research) crossbows, bolts and herbal medicine. Cloth and medicine are found while scavenging.
- **Keep in stock** orders at the workbench: set how many bandages, spears, bolts and so on to keep, and survivors queue more on their own when stock runs low and the materials are there.
- **Salvage bench:** scavengers bring home broken gadgets, old clothes, broken furniture and car parts. Survivors break them down into scrap, cloth and wood on their own, and you can pick spare gear to break down too.
- **Onboarding:** a guided first day (select, send, release, build a bed, a salvage bench, walls and a door, open the world map) that you can skip or replay from How to play, then one-time tips when something new happens (dusk, a bite, illness, junk piling up, the first workbench, food going bad).
- **Research** at the workbench, done by the survivor with the best Wits: strong walls, spike traps, a cool box, herbal medicine and crossbows. Locked builds and recipes show a lock until researched.
- **Food spoils:** vegetables and meals go bad over time; a cool box slows it. Canned food keeps.
- **Illness:** food poisoning from raw vegetables, Fog cough from working in thick Fog, and infected wounds. Sick survivors rest more and work slower; medicine and bed rest help them fight it off. Cough and wound rot can kill.
- **Clothes:** survivors choose their own clothes and weapons from the stockpile (and from what they find). The player can force-wear an item; the slot then shows a lock until you let them choose again.
- **Day and night:** the Fog thickens from dusk, sight shrinks, the dead get faster and hordes come out of the Fog for the camp. Fires and torches push the Fog back. Night 5 ends with a horde.
- **Combat:** survivors fight or flee on their own. Zombies smash walls and doors; survivors can hit a zombie over the wall it is bashing.
- **Body parts:** hits land on the head, torso, arms or legs. Hurt legs slow a survivor, hurt arms make them work and fight worse, a crushed head kills. Wounds heal with rest and bandages. The survivor panel shows a body diagram.
- **Bites** infect and there is no cure. A bite on an arm or leg can be amputated (another survivor does it; the limb is gone for good). A bite on the head or torso means they will turn.
- **Squads:** Alpha and Bravo. Select a survivor or a squad and tap the map to make them hold a spot (they still fight), release them, rally at the fire, or send them to a place. Trips take hours each way and **the camp keeps running while they are away**. Scavengers search on their own and come home when someone is hurt, the bags are full, the place is picked clean, or the Fog is coming (safety rules you can switch off).
- **Controls:** tap to select, tap to send, tap again or ✕ Deselect to let go, the survivor card stays compact (More ▲ opens body, stats and gear), drag to look around, pinch to zoom, drag to paint wall lines, pause and 1x to 3x speed. Bottom bar for People, Build, World and Camp.
- **Save:** autosaves to the browser every two game hours, at dawn and when the tab is hidden.

## The story and the loop

A linear story disguised as a procedural decision game, in the spirit of Re:Zero. The cast is
fixed and hand-written (`src/cast.js`): Joel Hale, an ex-cop who locked the shelter gym door with
people outside; Ines Santos, a nurse who lost her son Paolo at that shelter; her brother Rey; and
Pia, a sixteen-year-old who arrives hiding a bite. Each has a past, a journal, last words, and
bonds with the others (siblings, together, friends, rivals) that move with what happens.
Authored chains (Joel's secret, Pia, Rey's birthday) sit on top of procedural ones (quarrels,
late-night closeness, grief that can break someone, burials).

The main goal runs in four acts: Varga's radio, patient zero's file at St. Bram's, the Kessel
quarantine station (army keycard or break the doors), patient zero's blood, the cure. Each act
saves a wake-up point. When everyone dies you wake at the start of the act you reached, in the
same world (same seed). Nobody remembers but you: memories (e.g. Pia's bite, Joel's secret)
unlock new options marked "You remember this from another loop". Keepsakes you were holding come
back with you, and sometimes a weapon. Making the cure breaks the loop.

There are no squads: who goes on a supply run is decided by the story (the most able volunteers,
the one who loves them most won't let them go alone, or rivals get stuck together).

Decision options show what you lose (paid now), what you gain, and what a plan will use over time.
Options you can't pay for, or that need a keepsake you don't hold, are locked and say why.
Icons live in `client/icons.js` (flat SVG, 24×24).

## Code

| Path | What it is |
| --- | --- |
| `src/config.js` | All tunable data: time, needs, stats, traits, gear, structures, recipes, places, loot, the night director. |
| `src/rng.js` | Seeded RNG kept in the state. Copied unchanged from Squad Defense. |
| `src/pathing.js` | Flow-field pathing (Dijkstra over the tile grid). From Squad Defense; walls and doors cost extra for zombies, colonists path around them. |
| `src/map.js` | Tile maps, line of sight, reachability, value noise. From Squad Defense's `map.js` and `landforms.js`, trimmed to a flat world with trees, doors and built walls. |
| `src/gen.js` | Procedural camp and place maps from a seed (buildings with rooms, containers with rolled loot, sealed rooms always get a door). |
| `src/core.js` | Time of day, the Fog, light and shared vision (after Squad Defense's `vision.js`), walking, damage, bites. |
| `src/zombies.js` | Dormant, wandering and hunting dead; wall smashing. |
| `src/director.js` | The night director (after Squad Defense's spawn director): plans each night's waves at dusk, scales them with the night number and gunfire, day wanderers, extra dead for squads still out after dark. |
| `src/colonist.js` | Needs, mood, fight-or-flight, the job brain, travel and scavenging. |
| `src/sim.js` | `createGame`, `step(state, commands)`, player commands, save and load. Deterministic: same seed and commands give the same game. |
| `client/render.js` | Canvas renderer: flat shapes, night darkness and drifting Fog with holes cut by light and sight. |
| `client/main.js` | Fixed-tick loop, camera, touch input, panels, world map screen. |
| `tools/` | Headless runner and a stand-in autopilot player, single-file build. |

Squad Defense (`squad-defense/`) is untouched; the parts above were copied and adapted.

## Balance

The night waves are tuned so that a hands-off camp with a basic wall ring survives all 5 nights about a third of the time (`npm run nights -- 16`). A player who scavenges weapons and armor, builds more walls and torches, and amputates in time should do much better.
