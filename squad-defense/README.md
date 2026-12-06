# Squad Defense (working title)

A top-down co-op horde game in plain shapes: a sci-fi bug war where a squad drops onto a hostile planet against impossible odds, completes its objectives while the swarm escalates, and fights its way to the dropship. Inspired by Helldivers, SAS: Zombie Assault and Orcs Must Die. This folder is a new game, separate from Fogwright and from `war-game/`.

- **Milestone 1:** one defend-then-extract mission ("Hold the base"), bots fill the squad (4, 8 or 12 players).
- **Milestone 2:** operations on a big scrolling procedural map with objectives, breakable parts, an escalating spawn director, weapon view cones with shared squad vision, bot personalities, and terrain with ledges. "Operation" is the default mission.
- **Since then:** bug armor and AP, all support called in, loot banked on extraction, the soft-shaded art drawn in the game, and **progression**: no classes, levels to 60, a 196-node passive tree, R&D divisions, cybernetics and difficulty tiers.

## Picking this up (handoff)

If you are a new Claude session (or a person) continuing this game, start here.

1. **Read** this README, then [PROGRESSION.md](PROGRESSION.md) (levels, tree, R&D, the decision table) and [art/README.md](art/README.md) (drawing API).
2. **Check it works:** `npm test` (all green), `npm run build`, then open `dist/squad-defense.html` in a browser (no server needed). `npm run serve` serves the source modules instead.
3. **Work on branch** `claude/project-thread-an1tb5` (PR #6 in DocTan-3/Project-Fogwright). The art PRs (#7, #8) are merged into it.
4. **Doc's working rules:**
   - Ask design questions with multiple-choice options (and a recommendation) **before** drawing or deciding anything about the game's design. Build the recommended option meanwhile.
   - Names are themed (military sci-fi). Keep it phone-friendly and crossplay (see Crossplay).
   - Commit and push often.
5. **Where things are decided:** the decision table at the top of PROGRESSION.md, plus "Decisions" below. Anything listed under "Open design questions" is still Doc's call.

### Decisions so far (all Doc's)

- Theme: sci-fi bug war against impossible odds; top-down; 12 players default, 20 max; bots fill empty slots.
- Missions: complete objectives (or survive waves), then extract. Mixed swarm + elites + bosses.
- Death: reinforcement pool (Helldivers style). Friendly fire on.
- **No classes.** Everyone is a cadet; the tree and loadout make the role. A helmet light ring shows the colors of the support calls you bring (medical green, anti-armor red, sentries/mines yellow, airstrikes purple, supply/recon blue).
- **All support is called in** (beacon, drop pod), with cooldowns or limited charges. Nothing is built.
- **Bugs have armor per facing** (front/side plates, soft rear). Weapons have AP 1-4. Flank, or bring heavier AP or support.
- **Rocket launcher starts disposable** (EAT-like tubes); backpack launchers come later from the Explosives division.
- **Loot** (scrap, bio-samples, alloy, data cores) is like Helldivers samples: picked up, dropped when you go down, banked only on extraction, spent on the ship after missions.
- **Progression:** one level per player, max 60, real military ranks. Level 1 = basic gun and grenades, no support calls. Support call slots at levels 2, 5, 10, 15 and 20 only (max 5, any call in any slot). A shared Path of Exile-style tree with 5 branches (one per support color), about 200 nodes, real power on the soldier (weapons keep fixed stats), difficulty tiers to match. Respec costs scrap per refunded node. No weapon mastery for now. A failed mission keeps XP, loses carried loot.
- **Cybernetics:** the tree's far keystones open body-part slots; the parts themselves are unlocked in R&D divisions.
- **R&D divisions** are gear themes (like warbonds, but earned with mission resources), pages in order. Vehicles and mechs (Armored division) come after the ship hub milestone.
- **Helmets and armor** have small perks; their looks are separate (transmog).
- **Crossplay:** desktop and mobile web; keyboard/mouse, gamepad, touch. Support calls via a radial wheel then throw (1-5 as keyboard shortcuts). Touch aim stick fires automatically. Aim assist for gamepad and touch only, never onto squadmates.
- **Art:** code-drawn, soft-shaded realism; hard-shell arachnid bugs in rust chitin with acid green glow; military prefab structures on rusty rock.
- **Start screen:** phone-first, a big Deploy button and bottom tabs.

## Run it

No build step and no dependencies. Needs Node 20+ for the tests and tools.

```sh
cd squad-defense
npm run serve            # python3 -m http.server 8000, then open http://localhost:8000/
npm test                 # simulation tests
npm run balance          # headless balance runner, operations (about 8 minutes on 4 cores; --missions 160 --size-missions 24 takes 5)
npm run balance -- --mode defense   # the same for Hold the base (about 1 minute)
npm run build            # one self-contained HTML file in dist/squad-defense.html
```

`node tools/balance.mjs --missions 60 --sizes 4,12 --size-missions 20` runs a shorter pass. Missions run in parallel worker threads (`--workers N`). The last full reports are [BALANCE-op.md](BALANCE-op.md) (operations) and [BALANCE.md](BALANCE.md) (Hold the base).

**Start screen:** phone-first. The home tab shows your rank, level, XP and banked resources, the next mission and one big **Deploy** button. Bottom tabs:
- **Loadout:** weapons, support calls, backup items, and gear (armor, helmet, cybernetic parts, looks). Locked options say which R&D division and page unlocks them.
- **Mission:** Operation or Hold the base, the difficulty tier (the one recommended for your level is marked), squad size, and under Advanced the seed plus prototype testing buttons (+5 levels, +500 of each resource, reset progress).
- **Ship:** the passive tree (drag to pan, pinch or scroll to zoom, tap a node, then take or refund it) and R&D (research gear with banked resources).
- **Help:** controls.

Progress is a plain-JSON profile in the browser's localStorage (`squad-defense-profile`). After each mission the end screen shows the XP earned, level-ups and what was banked.

**Controls:** WASD move · Shift run (uses stamina) · mouse aim · left click fire · R reload · Q swap weapon · 1-5 call in support at the cursor · Z/X use backup items (grenades go to the cursor) · walk over loot and dropped weapons to pick them up · Enter skip the prep timer · Esc pause. Gamepad and touch come with the crossplay work (see Crossplay).

## Hold the base (milestone 1)

1. **Prep phase** (20 s, Enter skips): call in mines, barricades and sentries. Pulsing hives show where the next wave comes from.
2. **Waves** from a seed (8 on Hard and above; 4, 5 and 6 on the three lowest tiers): a theme per wave (mixed, swarm, siege, artillery), one to three active hives, elite bugs from wave 2 on (gold outline), a Broodmother boss on the last wave and sometimes mid-mission (not on the two lowest tiers). Caches, elites, nests and bosses drop loot; each cleared wave gives +1 reinforcement.
3. **Extraction:** a green landing zone opens. Someone stands in it to call the dropship; bugs keep coming for 40 s. Everyone alive inside the zone when it lands is extracted. One is enough to win.

You lose if the base is destroyed, or the whole squad is down with no reinforcements left.

## Squad, loadouts and rules

Everyone is a cadet. What you can bring comes from your level (support and item slots) and from R&D (which weapons, calls, items, armor, helmets and cybernetic parts you own). A new cadet has the Assault Rifle, the Sidearm and frag grenades: see [PROGRESSION.md](PROGRESSION.md) for the full unlock list.

- **Support calls** (keys 1-5, slots by level): all support is called in. Throw a beacon and an armored drop pod lands. There are 13 calls:
  - Cooldown calls: Supply Pod, Field Repair, Gun / Rocket / Flame Sentry, Minefield, Anti-tank Mines, Barricades, Tar Pit, Disposable Rockets and Railgun Drop.
  - Limited-charge calls: Napalm Strike ×3, Heavy Sentry Drop ×2.
- **Disposable Rockets** drop two single-shot anti-tank tubes anyone can grab. Holding one stows your secondary, which comes back after you fire.
- **Backup items** (2 slots, Z/X; a tree keystone adds one): Frag Grenade, Med Kit, Ammo Pack.
- **Loot:** scrap (map caches, elites, bosses, nests, objectives), bio-samples (nests, Broodmothers, the sample and nest objectives), alloy (some operation caches, broken walls, fuel tanks) and data cores (uplink and terminal objectives). You drop what you carry when you go down; only loot carried onto the dropship is banked.
- **Difficulty tiers** 1 Trivial to 10 Annihilation, each recommending a level. They scale bug numbers and health, elite share, whether bosses come, and (Hold the base) wave count and base health. Missions without a tier play like Hard.

**Friendly fire is on** for bullets and explosions (mines, grenades, napalm, rockets). Sentries never hit players. **Death** costs one squad reinforcement: after 5 s you drop back in a pod next to a living squadmate. **Stamina** drains while running and throwing, and refills after a short rest; at zero you can't run until it is back to 30.

## How the code is laid out

| Path | What it is |
| --- | --- |
| `src/config.js` | All tunable data: rules, weapons and weapon slots, deployables, items, support calls (with helmet-light role), bugs and armor, loot, difficulty tiers, headcount scaling. |
| `src/progression.js` | Profile (plain JSON), XP and ranks, support slots by level, the passive tree (generated as data), gear and cybernetics, R&D divisions, `buildFor(profile, choice)` (loadout plus modifiers for a mission), `applyMission`, bot builds. The simulation never reads the profile. |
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
| `src/mission.js` | Squad builder (human plus bots at the squad's level) and a headless `runMission`. |
| `art/` | Code-drawn art: soldiers (layers, poses, helmet light), bugs (armor plates, elites), structures, drop pods, terrain. See art/README.md. |
| `client/` | Renderer (draws the art, camera, fog of vision, minimap), terrain, the passive tree view (`tree.js`), and the menu/HUD/input loop (`main.js`). |
| `tools/balance.mjs` | Headless balance runner. |
| `tools/build-single.mjs` | Bundles everything into one HTML file. |

### Built for a server later

- The simulation is deterministic: fixed 20 Hz ticks, seeded RNG stored in the state, no `Math.random`, no clocks, no trig in game logic. The same seed and inputs give the same state hash (tested).
- The state is plain JSON. A serialized state resumes identically (tested), so a server can snapshot, send or store it.
- Rendering only reads the state. Every player, human or bot, acts through the same input object, so moving `step()` to an authoritative server means sending inputs up and states or deltas down.
- Each player's power arrives as plain modifiers (`mods`: move, reload, armor, cooldowns, slots...) computed by `statsFor` from the tree and gear, so a server can validate a build without the client.
- Player count is a parameter: `RULES.defaultPlayerCap` is 12, `maxPlayerCap` is 20, bots fill empty slots, and `headcountScale()` / `opScale()` scale bug count, bug health, base health and boss count. No networking yet.
- Every player carries a `squad` number and vision is per squad, so two squads on one map can come later without reshaping the state. Only one squad is built today.
- Determinism holds within one JavaScript engine. Cross-engine lockstep would need fixed-point maths; an authoritative server avoids that need.

## Balance runner, latest results

The target is "impossible odds": bots should lose most missions, but not nearly all of them (about 25 to 35%). Bots play at a level with a preset build: gear from every R&D page open at that level, and tree points along one or two branches (`botBuild` in src/progression.js). The default report is level 15 on its recommended tier (Hard), the tuned baseline.

- **Operations** ([BALANCE-op.md](BALANCE-op.md)): bots win **34%**, and 42 / 38 / 42% at 4 / 8 / 12 players. About 5 minutes per mission (open question 1).
- **Hold the base** ([BALANCE.md](BALANCE.md)): bots win **38%**, and 47 / 47 / 27% at 4 / 8 / 12 players.
- **Tiers at their recommended level** (Hold the base, 24 missions each): 33% at level 1 (Trivial), 46% at 3, 50% at 6, 38% at 10, 33% at 20, 25% at 28, 21% at 36, 21% at 45, 25% at 55. Operations land in the same range. Samples are small, so expect ±10 points of noise; run `--sweep` with more missions before fine-tuning.
- **Loot banked per mission** (all / when the squad extracts): scrap 46 / 136, bio-samples 8 / 23, alloy 4 / 12, data cores 5 / 15 in operations. A page-1 R&D item costs 40 scrap plus 15 of the division's resource, so a new cadet unlocks about one item per good mission.
- **Flags:** Battle Rifle beats the Flamethrower in operations; Railgun Drop beats Field Repair; the Minefield and Anti-tank Mines cause the most friendly fire.
- **Friendly fire rose** to about 160 damage per player per mission in Hold the base (bots at level 15 carry more explosives than the old class kits, and they now run back to defend the base). Worth a look before tuning further.

`node tools/balance.mjs --level 1` plays at another level; `--tier N` overrides the tier (0-9); `--sweep 1,10,20 --sweep-missions 40` adds the tier table.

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

- **Done:** called-in support; loot banked on extraction; bug armor and AP; phone-first start screen; the art drawn in the game; progression (no classes, levels, passive tree, R&D divisions, gear, cybernetics, tiers).
- **Next (suggested):**
  - Crossplay input: touch sticks with auto-fire, gamepad, and the support radial wheel (decided, not built). The in-game HUD is still crowded on phones.
  - Make operations longer (open question 1), more objective types, optional objectives with extra loot.
  - More support calls per division (strafing run, UAV drone, armor-piercing ammo drop...), more armor and helmet looks wired to the new art sets, the new bugs from the art (Burrower, Bile Bomber, Shrieker).
- **Then:** the personal ship hub (a place to walk around; the tree and R&D move there), then multiplayer with an authoritative server.
- **Later:** vehicles and mechs (Armored division), two squads on one map.

## Open design questions

Still open:

1. **Operation length:** bots finish an operation in about 5 minutes; Helldivers runs 15 to 40. Lengthen with more objectives per operation, optional side objectives, longer holds, or a bigger map? What length do you want?
2. **Shared vision:** squad vision is shared (assumed, not confirmed). The other choice is that each player only sees their own cone, and the squad relies on callouts and the minimap.
3. **Extraction is the killer:** most failed missions end at the landing zone or with the base lost during extraction. Is that the climax you want, or should the base stop mattering once the dropship is called?
4. **Objective mix:** 3 of 4 types per operation, all required. Do you want optional objectives with rewards?
5. **Two squads on one map:** players and vision already carry a squad number. When this comes, co-op on separate objectives, or competitive?
6. **High ground:** the height hook exists. Should high ground add range, accuracy or vision later?
7. **Bot personalities:** six today. Add, cut or rename any? Should the human pick the bots' personalities?
8. **Armor strictness:** hits below the armor do nothing, Helldivers style. Should they chip a little (say 10%) instead? Are the armor values per bug right?
9. **Minefield friendly fire:** mines are the top source of team damage. Keep them that dangerous, or make squadmates step over them safely?
10. **Reinforcements:** the pool is squad size + 2, +1 per cleared wave or objective. Should downed players also be revivable by squadmates?
11. **Elites and bosses:** one boss so far (the Broodmother). What else, and should bosses have weak points?
12. **Tree contents:** the node names, numbers and the five trade-off keystones (Berserker, Extra Backup Slot, Payload Specialist, Grenadier, Medic Runner) are my first pass. Which to keep, rename or change?
13. **R&D page contents and prices:** which item sits in which division and page, and how many missions an unlock should take.
14. **Level 1 experience:** a new cadet has no support calls, so the first missions are rifle-only. Is Trivial at about a third of bot wins right, or should the first mission be easier (a tutorial drop)?
15. **Prototype testing buttons** (+5 levels, +500 resources) live under Mission > Advanced. Keep them until there is a server?
