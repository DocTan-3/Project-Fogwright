# Squad Defense (working title)

A top-down co-op horde game in plain shapes: a sci-fi bug war where a squad drops onto a hostile planet against impossible odds, completes its objectives while the swarm escalates, and fights its way to the dropship. Inspired by squad-based co-op shooters and horde defense games. This folder is a new game, separate from Fogwright and from `war-game/`.

- **Milestone 1:** one defend-then-extract mission ("Hold the base"). Everyone starts as a cadet (no classes) and bots fill the squad (4, 8 or 12 players).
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

**The ship hub (start screen):** the menu is the player's ship, a carrier about 220 m long with a narrow main passage, four cross passages, sliding doors, a hangar (ground support jet and troop carrier), a vehicle and mech bay, barracks, cybernetics bay, and a landing bay with 12 arrival pads, an airlock and a muster hall where co-op squads gather (layout only, no networking yet). You walk it top-down (WASD, E to use a station, or click to walk). Each station opens its menu in a panel: **Armory** (weapons, items), **Support Console**, **Quarters** (armor, helmet, implants), **R&D Lab** (research), **Neural Core** (the skill tree as a pan and zoom map), **Engineering** (upgrade the six ship decks with data cores, rename the ship; the Gun Deck brings hull turrets online and scales ship-based support calls), **Bridge** (mission type, squad size) and the **Drop Pods** (Deploy). Station lights show the deck's Mk tier. PC first; phones come later. Profile, loadout and ship name are saved in the browser; finishing a mission credits XP and banks loot you carried out (`client/hub.js`, `client/ship.js`, `client/tree.js`, `client/profile.js`, `src/ship.js`).

**Controls:** WASD move · Shift run (uses stamina) · mouse aim · left click fire · R reload · Q swap weapon · 1-4 call in support at the cursor · Z/X use backup items (grenades go to the cursor) · walk over scrap and dropped weapons to pick them up · Enter skip the prep timer · Esc pause. Gamepad and touch come with the crossplay work (see Crossplay).

## Hold the base (milestone 1)

1. **Prep phase** (20 s, Enter skips): call in mines, barricades and sentries. Pulsing hives show where the next wave comes from.
2. **Eight waves** from a seed: a theme per wave (mixed, swarm, siege, artillery), one to three active hives, elite bugs from wave 2 on (gold outline), a Broodmother boss on the last wave and sometimes mid-mission. Elites, bosses and scrap caches around the base drop scrap; each cleared wave gives +1 reinforcement.
3. **Extraction:** a green landing zone opens. Someone stands in it to call the dropship; bugs keep coming for 40 s. Everyone alive inside the zone when it lands is extracted. One is enough to win.

You lose if the base is destroyed, or the whole squad is down with no reinforcements left.

## Squad, loadouts and rules

The prototype still has the four starting classes. They go away with the progression milestone, where everyone starts as a cadet (see [PROGRESSION.md](PROGRESSION.md)).

| Class | Main weapon | Secondary | Perk |
| --- | --- | --- | --- |
| Assault | Assault Rifle / Battle Rifle | Magnum / Grenade Launcher | Reloads 25% faster, +1 frag |
| Vanguard | LMG / Flamethrower | Rocket Launcher / Breaching Shotgun | 150 health |
| Engineer | SMG / Combat Shotgun | Sidearm / Machine Pistol | Call-in deployables recharge 25% faster, are 50% tougher, sentries +1 range |
| Combat Medic | Service Carbine / Marksman Rifle | Sidearm / Machine Pistol | Heals squadmates nearby, stronger med kits |

Everything else is classless:
- **Support calls** (pick 4, keys 1-4): all support is called in. Throw a beacon and an armored drop pod lands. Nothing is built with scrap. There are 13 calls:
  - Cooldown calls: Supply Pod, Field Repair, Gun / Rocket / Flame Sentry, Minefield, Anti-tank Mines, Barricades, Tar Pit, Disposable Rockets and Railgun Drop.
  - Limited-charge calls: Napalm Strike ×3, Heavy Sentry Drop ×2.
- **Disposable Rockets** drop two single-shot anti-tank tubes anyone can grab. Holding one stows your secondary, which comes back after you fire. Reloadable backpack launchers come later from the Explosives division.
- **Backup items** (pick 2, Z/X): Frag Grenade, Med Kit, Ammo Pack.
- **Scrap is mission loot**, like carried samples in a salvage game. It comes from caches on the map, elites, bosses, nests and finished objectives. You drop what you carry when you go down, and only scrap carried onto the dropship is banked. Spending it comes with the progression milestone.

**Friendly fire is on** for bullets and explosions (mines, grenades, napalm, rockets). Sentries never hit players. **Death** costs one squad reinforcement: after 5 s you drop back in a pod next to a living squadmate. **Stamina** drains while running and throwing, and refills after a short rest; at zero you can't run until it is back to 30.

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

The target is "impossible odds": bots should lose most missions, but not nearly all of them. These are the numbers after the support rework (everything called in, scrap as loot, disposable rockets):

- **Operations** ([BALANCE-op.md](BALANCE-op.md)): bots win **35%**, and 37 / 30 / 30% at 4 / 8 / 12 players.
- **Hold the base** ([BALANCE.md](BALANCE.md)): bots win **38%**, and 33 / 40 / 43% at 4 / 8 / 12 players.
- Both are a little above the 25 to 30% target. A small bump in spawn pressure would bring them down; I held off until the support mix settles.
- **Scrap banked:** about 49 per mission on average, about 146 when the squad extracts.
- **Flags:** the Flamethrower beats the LMG; Railgun Drop beats Disposable Rockets in bot hands; the Minefield causes the most friendly fire.
- Operations are still short, about 5 minutes (open question 1).

**Friendly fire.** Bots check their line of fire on every shot, and discipline sets how much room they leave. That cut team damage about tenfold compared with the first milestone 2 build.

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

- **Done:** all support is called in (stratagem-style cooldowns and charges, nothing is built), scrap is mission loot (picked up, dropped when you go down, banked only on extraction), and a phone-first start screen.
- **Next:** progression, see [PROGRESSION.md](PROGRESSION.md).
  - Levels give points on a shared Path of Exile-style passive tree, with classes as head starts.
  - Nodes are real power for the soldier; cybernetics and extra slots are big keystones.
  - Weapons keep fixed stats, and difficulty tiers keep the odds impossible.
  - Each mission type yields its own resource (scrap, bio-samples, alloy, data cores), which funds ship R&D to unlock gear.
- **Then:** the personal ship hub, where the tree, R&D and loadouts live.
- **Later:** two squads on one map; the Headhunter class.

## Open design questions

Milestone 2:

1. **Operation length:** bots finish an operation in about 5 minutes; longer co-op shooters run 15 to 40. Lengthen with more objectives per operation, optional side objectives, longer holds, or a bigger map? What length do you want?
2. **Shared vision:** squad vision is shared (assumed, not confirmed). The other choice is that each player only sees their own cone, and the squad relies on callouts and the minimap.
3. **Extraction is the killer:** most failed operations die at the landing zone. Is that the climax you want, or should the 45-second dropship wait be shorter?
4. **Objective mix:** 3 of 4 types per operation, all required. Do you want optional objectives with rewards (scrap, samples for the ship hub)?
5. **Two squads on one map:** players and vision already carry a squad number. When this comes, co-op on separate objectives, or competitive?
6. **High ground:** the height hook exists. Should high ground add range, accuracy or vision later?
7. **Bot personalities:** the six above. Add, cut or rename any? Should the human pick the bots' personalities, or should they stay random?
8. **Carbine and Marksman Rifle:** Marksman squads win much more, and armor widened the gap (heavy AP gets through Ravager fronts). Make the Carbine medium-plus, or trim the Marksman?
9. **Armor strictness:** hits below the armor do nothing. Should they chip a little (say 10%) instead, so light weapons are never useless? Are the armor values per bug right?
10. **Minefield friendly fire:** mines are the top source of team damage. Keep them that dangerous, or make squadmates step over them safely?

From milestone 1, still open:

11. **Reinforcements:** the pool is squad size + 2, +1 per cleared wave or objective. Should downed players also be revivable by squadmates?
12. **Friendly fire strength:** full damage for bullets and explosions right now. Keep it full?
13. **Elites and bosses:** one boss so far (the Broodmother). What else, and should bosses have weak points?

**Loadout pictures:** every weapon, item, support call, armor, helmet and implant has a drawn picture next to its stats (`client/gearart.js`; weapons and armor reuse the soldier art), and the Loadout panel shows your soldier wearing and holding what you picked. On the ship you walk unarmed; in missions the gun is drawn over the hands.

## Playing online (0.1 alpha)

The host PC is the server. Nothing is stored online; each player's progress stays in their own browser.

- **One file for Windows:** `SquadDefenseHost.exe` (see `tools/build-exe.mjs`, or the "Build Squad Defense host exe" GitHub Action). Double-click it; it always listens on port 8080 (friends use `http://<your address>:8080`). The zip also holds HOW-TO-HOST.txt. Windows may say "unknown publisher" because the file is not code-signed: More info, then Run anyway.
- **From source:** `npm install`, then `npm run host` (or `npm run host:tunnel` for an internet link; needs `cloudflared`).
- The host opens their own address in a browser, presses **Play online with friends**, **Host a game**, and sends friends the address plus the 4-letter room code. Same Wi-Fi: the `192.168...` address the window prints. Over the internet: the tunnel link.
- Up to 4 people per room; bots fill the squad. If someone drops, a bot takes over their soldier.
- Code: `src/net/` (rooms and snapshots, tested without sockets), `server/` (host, launcher, exe entry), `client/net.js` (lobby and connection).
