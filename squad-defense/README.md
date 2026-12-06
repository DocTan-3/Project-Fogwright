# Squad Defense (working title)

A top-down co-op horde game in plain shapes: a sci-fi bug war where a squad drops onto a hostile planet against impossible odds, completes its objectives while the swarm escalates, and fights its way to the dropship. Inspired by Helldivers, SAS: Zombie Assault and Orcs Must Die. This folder is a new game, separate from Fogwright and from `war-game/`.

- **Milestone 1:** one defend-then-extract mission ("Hold the base"). You pick one of four classes and bots fill the squad (4, 8 or 12 players).
- **Milestone 2:** operations on a big scrolling procedural map with objectives, breakable and buildable parts, an escalating spawn director, weapon view cones with shared squad vision, bot personalities, and organic terrain with ledges. "Operation" is now the default mission; "Hold the base" is still there.

## Run it

No build step and no dependencies. Needs Node 20+ for the tests and tools.

```sh
cd squad-defense
npm run serve            # python3 -m http.server 8000, then open http://localhost:8000/
npm test                 # simulation tests
npm run balance          # headless balance runner, operations (about 6 minutes on 4 cores)
npm run balance -- --mode defense   # the same for Hold the base (about 1 minute)
npm run build            # one self-contained HTML file in dist/squad-defense.html
```

`node tools/balance.mjs --missions 60 --sizes 4,12 --size-missions 20` runs a shorter pass. Missions run in parallel worker threads (`--workers N`). The last full reports are [BALANCE-op.md](BALANCE-op.md) (operations) and [BALANCE.md](BALANCE.md) (Hold the base).

**Controls:** WASD move · Shift run (uses stamina) · mouse aim · left click fire · R reload · Q swap weapon · 1/2 place device at the cursor · 3/4 use backup item (grenades go to the cursor) · Z/X call stratagem at the cursor · Enter skip the build timer · Esc pause.

## Operations (milestone 2)

The squad drops at one edge of a 144 × 108 tile map generated from the seed. The camera follows you; the minimap (bottom right) shows objectives, breaches, the landing zone and what the squad can see.

**Objectives.** Each operation rolls 3 of these 4, spread across the map. All of them must be done before the dropship can be called.

| Objective | What you do |
| --- | --- |
| Destroy the bug nests | Kill 3 nests. Nests keep spawning bugs while they live and take double damage from explosives. |
| Hold the uplink | Keep at least one player in the ring for 90 seconds in total. |
| Upload from the terminal | Stand next to the terminal to start a 90-second upload, then keep it alive. Bugs target it. If it is destroyed, it reboots damaged and the upload restarts. |
| Retrieve the sample | Pick it up and carry it to the landing zone. The carrier is slower and can't run; it drops if they go down. |

Each completed objective gives +1 reinforcement and +40 scrap each, and raises the threat level.

**The swarm director ("threat").** Threat starts at 1 and rises every 3 minutes, with each objective done, and when the dropship is called (max 10). Higher threat means more roaming bugs near the squad, bigger and more frequent **breaches** (bugs burst out of the ground near the squad, with a 2-second warning ring), tougher bug mixes, and Broodmothers from threat 6. Holding a point brings breaches every 11 seconds. Bugs far from every player despawn. The time limit is 25 minutes.

**Terrain.** The ground is a heightmap from seeded noise in four levels. Where a level drops, the edge is a cliff: it blocks movement, shots and sight. Ramps (gaps in the cliff) let you cross. Ruins are destructible walls (explosives and bug claws break them; bugs path through them when that is shorter). Fuel tanks explode when shot or blasted and hurt everything nearby, squadmates included. You can still build devices anywhere on open ground. The renderer draws the grid as soft plateaus with a dark ledge face on the south side and lit rims; the rules still use the tile grid. `heightAt(map, x, y)` is the hook for high-ground rules later; none exist yet.

**Vision.** Each player sees a small circle all around (3.5 tiles) plus a cone set by the weapon in hand, pointing where they aim. Rock, cliffs and walls block sight. Sentries see their own range. Vision is shared across the squad: you see what any squadmate sees. Bugs outside it are not drawn, and bots only target bugs the squad can see. Bugs use their own simple senses (they path toward the nearest players).

| Weapon | View range | Cone |
| --- | --- | --- |
| Marksman Rifle | 22 | narrow (about 30°) |
| Battle Rifle | 18 | about 50° |
| Assault Rifle, Service Carbine, LMG | 14 to 15 | about 60° |
| Sidearm, Grenade Launcher | 12 to 13 | about 70° |
| SMG, shotguns, Flamethrower, Machine Pistol | 8 to 10 | wide (90° to 110°) |

`visibleEnemyIds(state, squad)` in `src/vision.js` is a pure function of the state, so a server can send each squad only what it sees.

### Armor and flanking

Bugs carry armor on three plates (front, side, rear), and every weapon, device, grenade and stratagem has an armor-penetration (AP) value. This works the way Helldivers does it:

- **AP above the plate:** full damage.
- **AP equal to the plate:** 60% damage.
- **AP below the plate:** the hit bounces off. You see a white spark, and the shot stops.
- **Rear hits** are weak spots and do 25% extra damage.
- **Blasts** (grenades, rockets, napalm, mines, fuel tanks) wrap around the bug, so they test the side plate.

Bugs turn toward where they walk or what they attack, each at its own speed. Heavy bugs turn slowly. A bug chasing one squadmate shows its side and back to the others, which is where flanking pays off. Plates are drawn as grey arcs on the bug: thicker and brighter means heavier.

| Bug | Front | Side | Rear | Turns |
| --- | --- | --- | --- | --- |
| Skitterling | 0 | 0 | 0 | fast |
| Warrior Bug | 1 | 0 | 0 | quick |
| Acid Spitter | 0 | 0 | 0 | quick |
| Ravager | 2 | 1 | 0 | slow |
| Broodmother | 3 | 2 | 1 | very slow |
| Bug Nest | 2 | 2 | 2 | never moves |

Elites get +1 front armor.

| AP | Weapons and tools |
| --- | --- |
| 1 light | SMG, Combat Shotgun, Sidearm, Machine Pistol |
| 2 medium | Assault Rifle, Battle Rifle, Service Carbine, LMG, Sentry Turret |
| 3 heavy | Marksman Rifle, Magnum, Breaching Shotgun, Flamethrower, Grenade Launcher, Frag Grenade, Heavy Sentry |
| 4 anti-tank | Rocket Launcher, Railgun, Mine, Napalm Strike, Supply Pod impact, fuel tanks |

So a light weapon needs to flank Warriors, and needs to get behind Ravagers. Medium weapons need the flank on a Ravager's front or a Broodmother's side. Heavy and anti-tank weapons get through from almost anywhere.

Bots understand armor:
- they swap to the gun that gets through
- they hold fire rather than waste shots that would bounce
- they prefer targets they can hurt
- when nothing they carry penetrates, they circle round toward the bug's softer side or back

Armor values live in `ENEMIES[*].armor` and `ARMOR` (`src/config.js`); the rules are in `src/armor.js`.

### Bot personalities (for review)

Each bot rolls one personality. They are data in `PERSONALITIES` (`src/config.js`): seven traits from 0 to 1, and the bot logic reads only the traits, so new personalities need no code.

| Personality | Aggression | Cohesion | Caution | Builder | Support | Calls | Discipline | How it plays |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Steady | 0.5 | 0.7 | 0.5 | 0.5 | 0.5 | 0.5 | 0.9 | The baseline: stays near the squad, fights, builds and helps in balance. |
| Hothead | 0.95 | 0.3 | 0.1 | 0.2 | 0.2 | 0.9 | 0.4 | Pushes into bugs, fights until nearly dead, calls stratagems early, shoots past squadmates. |
| Careful | 0.2 | 0.9 | 0.9 | 0.6 | 0.6 | 0.3 | 1.0 | Kites at long range, falls back to heal early, never risks a friendly hit. |
| Tinkerer | 0.35 | 0.6 | 0.6 | 1.0 | 0.4 | 0.5 | 0.85 | Spends every scrap on devices and rings objectives with them. |
| Guardian | 0.45 | 1.0 | 0.5 | 0.4 | 1.0 | 0.5 | 0.95 | Sticks to the squad, heals and resupplies others first. |
| Lone Wolf | 0.75 | 0.1 | 0.35 | 0.3 | 0.15 | 0.7 | 0.7 | Roams away from the squad and hunts on its own. |

Traits: **aggression** (push in vs kite), **cohesion** (how close it stays to the squad), **caution** (health level at which it backs off to heal), **builder** (how eagerly it spends scrap on devices), **support** (how readily it heals and resupplies others), **calls** (how readily it uses stratagems), **discipline** (how much room it leaves around squadmates when shooting or throwing).

## Hold the base (milestone 1)

1. **Build phase** (20 s, Enter skips): spend scrap on devices. Pulsing hives show where the next wave comes from.
2. **Eight waves** from a seed: a theme per wave (mixed, swarm, siege, artillery), one to three active hives, elite bugs from wave 2 on (gold outline), a Broodmother boss on the last wave and sometimes mid-mission. Kills earn scrap; each cleared wave gives +25 scrap and +1 reinforcement.
3. **Extraction:** a green landing zone opens. Someone stands in it to call the dropship; bugs keep coming for 40 s. Everyone alive inside the zone when it lands is extracted. One is enough to win.

You lose if the base is destroyed, or the whole squad is down with no reinforcements left.

## Squad, loadouts and rules

| Class | Main weapon | Secondary | Perk |
| --- | --- | --- | --- |
| Assault | Assault Rifle / Battle Rifle | Magnum / Grenade Launcher | Reloads 25% faster, +1 frag |
| Vanguard | LMG / Flamethrower | Rocket Launcher / Breaching Shotgun | 150 health |
| Engineer | SMG / Combat Shotgun | Sidearm / Machine Pistol | Devices 25% cheaper, 50% tougher, turrets +1 range |
| Combat Medic | Service Carbine / Marksman Rifle | Sidearm / Machine Pistol | Heals squadmates nearby, stronger med kits |

Everything else is classless; each player picks 2 of each:
- **Devices** (cost scrap): Sentry Turret, Mine, Barricade, Tar Pit.
- **Backup items** (limited uses): Frag Grenade, Med Kit, Ammo Pack.
- **Stratagems:** utility calls on a cooldown (Supply Pod, Field Repair) and strong calls with limited charges (Napalm Strike ×3, Heavy Sentry Drop ×2).

**Friendly fire is on** for bullets and explosions (mines, grenades, napalm, rockets). Sentries never hit players. **Death** costs one squad reinforcement: after 5 s you drop back in a pod next to a living squadmate. **Stamina** drains while running, throwing and placing devices, and refills after a short rest; at zero you can't run until it is back to 30.

## How the code is laid out

| Path | What it is |
| --- | --- |
| `src/config.js` | All tunable data: rules, classes, weapons, devices, items, stratagems, bugs, headcount scaling. |
| `src/rng.js` | Seeded RNG whose state is plain data inside the mission state. |
| `src/map.js` | Hold-the-base map from a seed, plus shared tile helpers and the `heightAt` hook. |
| `src/opmap.js` | Operation map: heightmap, cliffs and ramps, ruins, fuel tanks, drop and landing zones, objective sites, connectivity checks. |
| `src/ops.js` | Operation rules: objectives, extraction, and the threat/spawn director. |
| `src/vision.js` | View cones and shared squad vision, as a pure function of the state. |
| `src/armor.js` | Armor facing and penetration rules, shared by the simulation and the bots. |
| `src/waves.js` | Wave plan from seed and headcount: themes, budgets, elites, bosses, spawn schedule. |
| `src/pathing.js` | Dijkstra flow field toward the base (bugs) and toward any tile (bots). |
| `src/sim.js` | The simulation: `createMission(opts)` and `step(state, inputs)`. |
| `src/bots.js` | Bot squadmates. They return the same input object a human sends. |
| `src/mission.js` | Squad builder (human plus bots) and a headless `runMission`. |
| `client/` | Browser renderer (canvas shapes, camera, fog of vision, minimap), organic terrain drawing, and the menu/HUD/input loop. |
| `tools/balance.mjs` | Headless balance runner. |
| `tools/build-single.mjs` | Bundles everything into one HTML file. |

### Built for a server later

- The simulation is deterministic: fixed 20 Hz ticks, seeded RNG stored in the state, no `Math.random`, no clocks, no trig in game logic. The same seed and inputs give the same state hash (tested).
- The state is plain JSON. A serialized state resumes identically (tested), so a server can snapshot, send or store it.
- Rendering only reads the state. Every player, human or bot, acts through the same input object, so moving `step()` to an authoritative server means sending inputs up and states or deltas down.
- Player count is a parameter: `RULES.defaultPlayerCap` is 12, `maxPlayerCap` is 20, bots fill empty slots, and `headcountScale()` / `opScale()` scale bug count, bug health, base health and boss count. No networking yet.
- Every player carries a `squad` number and vision is per squad, so two squads on one map can come later without reshaping the state. Only one squad is built today.
- Determinism holds within one JavaScript engine. Cross-engine lockstep would need fixed-point maths; an authoritative server avoids that need.

## Balance runner, latest results

The target is "impossible odds": bots should lose most missions, but not nearly all of them. Armor made both modes much harder at first (Operation fell to 7%, Hold the base to 3%), so spawn pressure was lowered to make room for it:
- Operation: roaming and breach budgets cut by about 25%.
- Hold the base: wave pressure went from 1.18 down to 0.9. The armor now supplies the difficulty.
- The Service Carbine got +3 damage.

**Operations** ([BALANCE-op.md](BALANCE-op.md)): 200 four-player missions, plus 30 each at 4, 8 and 12 players.
- Bots win **27%**, and 40 / 30 / 37% at 4 / 8 / 12 players.
- Squads finish their objectives (93 to 100% of each type get done). Most losses are at the landing zone: 115 of 200 end with "nobody made the dropship".
- Missions are short, about **4.7 minutes**. See open question 1.
- Combat Medic: Marksman Rifle squads win 33% against 21% for the Service Carbine.

**Hold the base** ([BALANCE.md](BALANCE.md)): 200 four-player missions, plus 30 each at 4, 8 and 12 players.
- Bots win **26%**, and 30 / 33 / 17% at 4 / 8 / 12 players.
- Armor favors heavy AP. Marksman Rifle squads win 40% against 9% for the Service Carbine, the biggest gap in the game.
- The Assault's Grenade Launcher causes the most friendly fire.

**Friendly fire.** Bots now check their line of fire on every shot, and discipline sets how much room they leave. That cut team damage about tenfold compared with the first milestone 2 build.

These are bot-played numbers, so they measure what bots do well.

## Crossplay

The game has to be cross-platform: desktop and mobile browsers, playing together with keyboard and mouse, gamepad or touch.

**Already in place**
- Every player, human or bot, acts through one plain input object: move vector, aim point, fire, run, call slot and target. It doesn't care which device produced it, and an authoritative server only ever sees that object.
- The simulation is deterministic and separate from rendering, so a phone and a PC run the same rules. Vision is a pure function of the state, so the server can send each squad only what it sees.
- The client is one HTML page with a canvas that resizes to the window.

**Still to build** (an input layer that turns each device into that object)

| Action | Keyboard and mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Move | WASD | Left stick | Left virtual stick |
| Aim | Mouse | Right stick | Right virtual stick |
| Fire | Left click | Right trigger | Aim stick fires automatically (holds fire when a squadmate is in the line) |
| Run | Shift | Click left stick | Push the move stick to the edge |
| Support call | Radial wheel (hold, flick, throw); 1 to 5 as shortcuts | Radial wheel | Radial wheel |
| Backup items | Z / X | Bumpers | Two thumb buttons |
| Reload / swap | R / Q | X / Y | Buttons |

**Hard on touch or gamepad in the current design, and how to fix it**
- **Many hotkeyed support calls.** Up to 5 slots plus 2 items is fine on a keyboard, but too many buttons on a phone. Decided: a radial wheel on every platform. Hold, flick to a slot, then aim and throw the beacon. On sticks, the throw distance comes from how far you push the aim.
- **Precise placement.** Calls land where the cursor is. With a stick, the beacon lands at the aim direction × stick distance (up to the call's range), with a ghost marker showing where.
- **View cones.** When a touch or gamepad player isn't aiming, the cone follows the move direction, so you never walk blind.
- **Friendly fire.** Touch aim is coarse. Aim assist never pulls toward squadmates, and touch auto-fire holds fire when a squadmate is in the line, the same check the bots use.
- **Armor flanking.** Small screens make plate arcs hard to see. They get thicker on small screens, and an optional "weak spot" marker shows where the rear is.
- **HUD.** It scales with the viewport, respects phone safe areas, and keeps the minimap collapsible. On phones the objectives panel shrinks to icons.
- **Passive tree UI** (progression milestone). Pinch to zoom and drag to pan, tap a node to preview it and long-press to take it. On a gamepad, a cursor snaps between nodes.
- **Performance on phones.** The vision fog casts rays for every squadmate. Phones get fewer rays and a capped pixel ratio, and the terrain is pre-rendered once (as now). 20-player lobbies on low-end phones need testing.

**Fair play between inputs.** Decided: aim assist for gamepad and touch only, as gentle slowdown and pull toward visible bugs, never toward squadmates. Mouse gets none. Co-op PvE needs less strict fairness than PvP, but stats and leaderboards (if any) still compare players. Aim assist strength is server-side data, so it can be tuned without a client update.

## Roadmap

- **Done:** all support is called in (stratagem-style cooldowns and charges, nothing is built), and scrap is mission loot: picked up, dropped when you go down, banked only on extraction.
- **Next:** progression, see [PROGRESSION.md](PROGRESSION.md).
  - Levels give points on a shared Path of Exile-style passive tree, with classes as head starts.
  - Nodes are real power for the soldier; cybernetics and extra slots are big keystones.
  - Weapons keep fixed stats, and difficulty tiers keep the odds impossible.
  - Each mission type yields its own resource (scrap, bio-samples, alloy, data cores), which funds ship R&D to unlock gear.
- **Then:** the personal ship hub, where the tree, R&D and loadouts live.
- **Later:** two squads on one map; the Headhunter class.

## Open design questions

Milestone 2:

1. **Operation length:** bots finish an operation in about 5 minutes; Helldivers runs 15 to 40. Lengthen with more objectives per operation, optional side objectives, longer holds, or a bigger map? What length do you want?
2. **Shared vision:** squad vision is shared (assumed, not confirmed). The other choice is that each player only sees their own cone, and the squad relies on callouts and the minimap.
3. **Extraction is the killer:** most failed operations die at the landing zone. Is that the climax you want, or should the 45-second dropship wait be shorter?
4. **Objective mix:** 3 of 4 types per operation, all required. Do you want optional objectives with rewards (scrap, samples for the ship hub)?
5. **Two squads on one map:** players and vision already carry a squad number. When this comes, co-op on separate objectives, or competitive?
6. **High ground:** the height hook exists. Should high ground add range, accuracy or vision later?
7. **Bot personalities:** the six above. Add, cut or rename any? Should the human pick the bots' personalities, or should they stay random?
8. **Carbine and Marksman Rifle:** Marksman squads win much more, and armor widened the gap (heavy AP gets through Ravager fronts). Make the Carbine medium-plus, give the Combat Medic a heavy secondary, or trim the Marksman?
9. **Armor strictness:** hits below the armor do nothing, Helldivers style. Should they chip a little (say 10%) instead, so light weapons are never useless? Are the armor values per bug right?
10. **Dedicated anti-armor support:** right now the Rocket Launcher is a Vanguard secondary. Should heavy weapons like a bazooka or recoilless rifle be classless stratagem drops (call one in, carry it), as in Helldivers?

From milestone 1, still open:

11. **Classes:** each class has a small perk. Keep them, grow them into class abilities, or remove them?
12. **Reinforcements:** the pool is squad size + 2, +1 per cleared wave or objective. Should downed players also be revivable by squadmates?
13. **Friendly fire strength:** full damage for bullets and explosions right now. Keep it full like Helldivers?
14. **Scrap:** each player has their own. A shared team pool would make building more of a team decision.
15. **Stratagem slots:** any 2 of 4. Make it 1 utility + 1 strong, or more slots unlocked through progression?
16. **Elites and bosses:** one boss so far (the Broodmother). What else, and should bosses have weak points?
17. **Headhunter:** the Railgun is in the data, ready for a fifth class.
18. **Persistent loadouts and the personal ship hub** are later milestones. What unlocks between missions?
