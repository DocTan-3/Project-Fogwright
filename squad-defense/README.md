# Squad Defense (working title)

A top-down co-op horde defense game in plain shapes: a sci-fi bug war where a squad holds a base against escalating waves, then fights its way to a landing zone to extract. Inspired by Helldivers, SAS: Zombie Assault and Orcs Must Die. This folder is a new game, separate from Fogwright and from `war-game/`.

**Milestone 1:** one defend-then-extract mission. You pick one of four classes and three bots fill the squad (or 8 or 12 players, all bots but you).

## Run it

No build step and no dependencies. Needs Node 20+ for the tests and tools.

```sh
cd squad-defense
npm run serve            # python3 -m http.server 8000, then open http://localhost:8000/
npm test                 # simulation tests
npm run balance          # headless balance runner (about 3 minutes), prints a Markdown report
npm run build            # one self-contained HTML file in dist/squad-defense.html
```

`node tools/balance.mjs --missions 100 --sizes 4,12 --size-missions 20 --out BALANCE.md` runs a shorter pass. The last full report is in [BALANCE.md](BALANCE.md).

**Controls:** WASD move · Shift run (uses stamina) · mouse aim · left click fire · R reload · Q swap weapon · 1/2 place device at the cursor · 3/4 use backup item (grenades go to the cursor) · Z/X call stratagem at the cursor · Enter skip the build timer · Esc pause.

## The mission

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
| `src/map.js` | Procedural map from a seed: rocks, base, three hives, landing zone, guaranteed paths. |
| `src/waves.js` | Wave plan from seed and headcount: themes, budgets, elites, bosses, spawn schedule. |
| `src/pathing.js` | Dijkstra flow field toward the base (bugs) and toward any tile (bots). |
| `src/sim.js` | The simulation: `createMission(opts)` and `step(state, inputs)`. |
| `src/bots.js` | Bot squadmates. They return the same input object a human sends. |
| `src/mission.js` | Squad builder (human plus bots) and a headless `runMission`. |
| `client/` | Browser renderer (canvas shapes) and the menu/HUD/input loop. |
| `tools/balance.mjs` | Headless balance runner. |
| `tools/build-single.mjs` | Bundles everything into one HTML file. |

### Built for a server later

- The simulation is deterministic: fixed 20 Hz ticks, seeded RNG stored in the state, no `Math.random`, no clocks, no trig in game logic. The same seed and inputs give the same state hash (tested).
- The state is plain JSON. A serialized state resumes identically (tested), so a server can snapshot, send or store it.
- Rendering only reads the state. Every player, human or bot, acts through the same input object, so moving `step()` to an authoritative server means sending inputs up and states or deltas down.
- Player count is a parameter: `RULES.defaultPlayerCap` is 12, `maxPlayerCap` is 20, bots fill empty slots, and `headcountScale()` scales bug count, bug health, base health and boss count. No networking yet.
- Determinism holds within one JavaScript engine. Cross-engine lockstep would need fixed-point maths; an authoritative server avoids that need.

## Balance runner, first results

300 all-bot missions with random loadouts, plus 40 each at 4, 8 and 12 players. Bots win 53% at 4 players. The runner flagged:

- **Vanguard:** Flamethrower squads win 61%, LMG squads 44%.
- **Combat Medic:** Marksman Rifle 63% vs Service Carbine 43%. The Marksman Rifle also does a third of the squad's damage.
- **Devices:** Sentry Turret 59% vs Barricade 44%. Bots place barricades badly, so this may be bot skill rather than the device.
- **Headcount:** 55% at 4, 80% at 8, 60% at 12. Bug count scales a bit slower than squad size; 12-player squads crowd each other and shoot each other more.
- Assault deals the most friendly-fire damage (about 110 per mission, mostly the grenade launcher).

These are bot-played numbers, so they measure what bots do well. Full tables in [BALANCE.md](BALANCE.md).

## Open design questions

1. **Classes:** the brief said classes only decide weapon families. The four named classes (Engineer, Combat Medic) seemed to want a small perk each, so each has one. Keep perks, grow them into class abilities, or remove them?
2. **Base during extraction:** right now the base must still survive while you extract. Should extraction be its own fight, with the base no longer mattering?
3. **Reinforcements:** pool is squad size + 2, +1 per cleared wave. Is that the right scarcity? Should downed players be revivable by squadmates as well?
4. **Friendly fire strength:** full damage for bullets and explosions. Lower it for bullets only, or keep it full like Helldivers?
5. **Scrap:** each player has their own scrap. A shared team pool would make building more of a team decision.
6. **Stratagem slots:** any 2 of 4 right now. Should it be 1 utility + 1 strong, or more slots that unlock with progression?
7. **Elites and bosses:** one boss type (Broodmother, spawns skitterlings). What other elites or bosses do you want, and should bosses have weak points?
8. **Headhunter:** a fifth class was liked as a name. The Railgun is in the data, unassigned, ready for it.
9. **Big lobbies:** at 12 to 20 players, should the map grow and the hives multiply, rather than just more bugs per wave?
10. **Persistent loadouts and the personal ship hub** are later milestones. What unlocks between missions?
