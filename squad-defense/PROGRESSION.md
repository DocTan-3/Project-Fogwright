# Progression: levels, the passive tree, and ship R&D

**Built** (first pass) in `src/progression.js`, the Ship tab (tree and R&D) and the Loadout tab. Numbers are first-pass and tunable; the decisions below are Doc's.

A new player starts as a **Cadet** with a small kit and grows in two ways:

1. **Character growth (levels and the passive tree).** XP gives levels, and each level gives a point on one shared passive tree, Path of Exile style. There are **no classes**: every player starts as a cadet, and the path you take on the tree plus the loadout you bring make your role. This is real power growth for your soldier.
2. **Gear (ship R&D).** Missions bring back resources. They fund the ship's R&D division, which unlocks the weapons, support calls and backup items you can bring.

Weapons keep fixed stats. The tree makes the soldier stronger, not the gun, so no weapon turns overpowered. Difficulty tiers keep the odds impossible as squads grow stronger.

## Decisions so far (Doc, 2026-12-06)

| Question | Decision |
| --- | --- |
| Tree start | One center start with a short exit into each of the five branches; no pick |
| Classes | None. Everyone starts as a cadet; the tree path and loadout define the role |
| Leveling | One level per player |
| Power growth | Real power growth on character nodes, balanced by difficulty tiers |
| Weapon mastery | None for now |
| Failed mission | Keep XP, lose any loot you were carrying |
| Rank names | Real military ranks |
| Scrap | Mission loot like Helldivers samples: picked up, dropped when you go down, banked only on extraction, spent after missions |
| Gear unlocks | Ship R&D divisions (themed, like warbonds, earned with mission resources); divisions are gear themes, not support colors |
| Division unlocks | Pages in order, like warbonds |
| Vehicles and mechs | After the ship hub milestone |
| Rocket launcher | Starts as a disposable single-shot tube; reloadable backpack launchers later from the Explosives Division |
| Level 1 | Basic guns and grenades only, no support calls |
| Support call slots | Up to 5, opening at fixed levels only (never from the tree); any call fits any slot |
| Helmets and armor | Small perks each; looks are separate from stats (any look over any gear, like transmog) |
| Tree size | About 200 nodes (196 built), max level 60, one point per level after 1 |
| Respec | Scrap per refunded node (15 each, built); refunds must keep the tree connected |
| Cybernetics | Tree keystones open body-part slots (heart, arms, spine, eyes, legs); the parts are unlocked in R&D divisions |
| Aim assist | Gamepad and touch only: gentle slowdown and pull toward visible bugs, never toward squadmates; none for mouse |
| Platforms | Crossplay: desktop and mobile web, keyboard and mouse, gamepad and touch (see the README's Crossplay section) |

## Experience and levels

| Source | XP |
| --- | --- |
| Objective completed (squad-wide) | 100 each |
| Extracted | +150 |
| Mission played, win or lose | 50 |
| Threat level reached | 10 per level |

Kills give no XP, so nobody farms kills instead of playing the mission. A loss keeps its XP; only carried loot is lost. Built: each level needs min(2000, 250 + 80 × level) XP and the cap is level 60. A good mission gives 400 to 600 XP, so level 2 comes after one or two missions, level 20 after about 50, and level 60 after about 200 good missions. XP per completed wave (30) also counts in Hold the base. Ranks (one per 4 levels) run Cadet, Private, Private First Class, Lance Corporal, Corporal, Sergeant, Staff Sergeant, Sergeant First Class, Master Sergeant, First Sergeant, Warrant Officer, Lieutenant, Captain, Major, Colonel. They are labels for level ranges.

## Support call slots

| Level | Support call slots |
| --- | --- |
| 1 | 0 |
| 2 | 1 |
| 5 | 2 |
| 10 | 3 |
| 15 | 4 |
| 20 | 5 (max) |

Any researched call can go in any slot, even four sentries. Cooldowns and charges keep any one call from dominating. Built. Missions created without modifiers (old tests, tools) still get 4 slots.

## The passive tree

One tree for everyone. Each level gives 1 point, and a node can only be taken next to one you already have.

**Five branches, one per support type** (Doc, 2026-12-06). Each branch matches a helmet-light color and makes that kind of support stronger, plus character nodes that suit it. Nearer the start, the nodes are small. Further out come notables, and the far ends hold the big keystones.

| Branch | Color | Powers up | Example small nodes | Example notables |
| --- | --- | --- | --- | --- |
| **Lifeline** | green | Medical support (med kits, Supply Pod healing, revives) | +4% healing done, +3% max health, faster revive | "Triage": a med kit also cleanses acid. "Combat Lifesaver": revive squadmates without a call-in |
| **Breacher** | red | Anti-armor (Rocket Launcher and Railgun drops, anti-tank mines, Rocket Sentry) | -4% anti-armor call cooldown, +3% rear-hit damage, faster heavy-weapon reload | "Spotter": bugs you hit show their weak side to the squad. "Second Tube": called-in launchers come with +2 rockets |
| **Bulwark** | yellow | Sentries, mines, barricades, tar | +5% sentry life, +3% sentry health, mines arm faster | "Overwatch": sentries turn faster and target armor first. "Deep Field": +2 mines per minefield |
| **Strike Command** | purple | Airstrikes and orbital calls (Napalm Strike, future strikes) | -4% strike cooldown, +5% blast radius, faster beacon throw | "Danger Close": your strikes hurt squadmates 50% less. "Extra Payload": +1 charge on charge-based calls |
| **Logistics** | blue | Supply and recon (Supply Pod, Field Repair, future scans) | +4% move speed, +5% stamina, +4% reload speed | "Pack Mule": carry the sample at full speed. "Recon Uplink": wider view cones for the squad |

**Keystones far from the start**, between branches, so reaching one takes a commitment:
- **Cybernetics.** Each limb is its own keystone: legs for a dash and more speed, arms for reload and recoil, eyes for wider view cones and weak-spot highlights, spine for stamina and carry weight.
- **Extra grenade slot** and **extra backup item slot.**
- **Trade-off keystones**, such as "Berserker": damage rises as health falls, but healing received is halved.

Support call *slots* never come from the tree; they open by level for everyone.

**Starting gear.** Every cadet gets the same starter armor and starter helmet. Other helmets and armor come from R&D; each has small perks, and its look can go on any gear (transmog).

**Start** (decided): every cadet starts in the center. A short path leads into each of the five branches, and there is nothing to pick: you walk whichever way you like.

**Readable roles without classes.** A helmet light shows your role from the support calls you bring:
- green: medical
- red: anti-armor
- yellow: sentries and mines
- purple: airstrikes
- blue: supply and recon

A mixed loadout shows a ring of colored segments, one per slot. These colors were decided in the art thread.

**Node sizes:**
- **Small nodes**, about 80% of the tree. A few percent each, and all about the soldier:
  - move speed, sprint speed, stamina, stamina regen
  - reload speed, weapon swap speed, recoil (spread) control
  - health, armor against bug hits, healing received
  - support call cooldowns, throw range, carry speed with the sample
- **Notables**, after every 4 to 6 small nodes. Bigger effects with a theme: "Second Wind" (when your stamina hits zero, regain half of it once a minute), "Quartermaster" (+1 ammo pack charge), "Steady Hands" (no spread penalty while walking).
- **Keystones**: see above.

Respecs cost resources (refunding a node costs scrap), so builds matter but are never permanent traps.

## Difficulty tiers

Real power growth needs the bugs to grow too. Operations get Helldivers-style tiers (1 Trivial to 10 Impossible), each with a recommended level. Higher tiers add:
- more heat at the start, and faster escalation
- more elites, and more armor (ravagers earlier, armored variants)
- more objectives and longer holds (this also answers "operations are too short")
- better and rarer resources

The balance runner gets `--tier` and `--level` (bots get a generic build for that level), and we tune each tier so a squad at its recommended level wins about 25%, like today.

## Resources and ship R&D

Each mission type yields its own resource, so what you need decides which missions you pick:

| Resource | Found in | Used for |
| --- | --- | --- |
| **Scrap** | Caches on every map, elites, bosses | Common R&D costs, respecs |
| **Bio-samples** | Bug nests, Broodmothers, sample retrieval missions | Support calls (mines, napalm, tar) and medical gear |
| **Alloy** | Ruins and walls you break, industrial maps | Sentries, barricades, heavy weapons |
| **Data cores** | Terminals and uplinks | Advanced tech: railgun, cybernetics research, ship modules |

All resources work the same way as scrap does now: picked up, dropped when you go down, banked only on extraction.

**R&D unlocks gear**, not power. It is split into **divisions**, themed collections that work like Helldivers warbonds, except they're earned with mission resources and never bought with money (Doc, 2026-12-06). Divisions are gear themes, not support colors: one division mixes weapons, armor and support calls of several helmet colors (decided). Your tree branches and your helmet light come from what you equip, whichever division it came from.

**Basic Issue** (free, level 1): Assault Rifle, Sidearm, Frag Grenade, cadet armor and helmet. No support calls (a level 1 cadet really is level 1).

| Division | Theme | Example unlocks (helmet color of support calls) | Main resources |
| --- | --- | --- | --- |
| **Field Medical Corps** | Keeping the squad alive | Med Kit; Supply Pod (blue); revive drone (green); medic backpack; light armor with healing perks | Bio-samples, scrap |
| **Combat Engineers** | Holding ground | Gun Sentry, Rocket Sentry, Flame Sentry, Heavy Sentry (yellow); Tar Pit (yellow); Field Repair (blue); SMG; tool backpack | Alloy, scrap |
| **Shock Trooper Division** | Front-line assault | Heavier personnel armor and helmets; LMG, Flamethrower, Breaching Shotgun; Barricade Drop (yellow); riot shield backpack | Alloy |
| **Marksman Division** | Precision and vision | Marksman Rifle, Battle Rifle; special ammo drops: armor-piercing and incendiary rounds (blue); UAV vision drone that widens squad vision (blue); Railgun drop (red) | Data cores, scrap |
| **Explosives Division** | Blowing things up | Disposable Rockets (red) early; Grenade Launcher; Minefield and Anti-tank Mines (yellow); later a backpack-reloaded Rocket Launcher (red) | Alloy, bio-samples |
| **Air Wing** | Calls from above | Napalm Strike, strafing run, precision strike, orbital barrage (purple); recon flyover (blue) | Data cores |
| **Armored Division** | Vehicles and mechs | Called-in exosuit mech, light walker, armored transport | Alloy, data cores (expensive, high tier) |

**Rocket launchers** (Doc, 2026-12-06):
- The first rocket launcher is the **Disposable Rockets** call, like the Helldivers EAT. It drops two single-shot tubes that anyone can grab.
- Picking a tube up stows your secondary, and you get the secondary back once the tube is fired.
- Reloadable launchers with a backpack come later from the Explosives Division.
- This is already in the playable build.

**Vehicles and mechs are new scope.** They need boarding and leaving, driving physics on the tile grid, bug targeting, friendly fire, net sync, and their own touch and gamepad controls. That's the biggest single feature on the list, probably as large as the operations milestone. Decided: vehicles and mechs come after the ship hub milestone. The Armored Division stays on paper until then.

**Unlocking inside a division** (decided): pages in order, like warbonds.
- Each division has pages of about 6 to 8 items.
- Buying enough items on a page opens the next page.
- Each page also has a minimum level, so a cadet can't skip straight to the railgun.
- Page 1 of every division is open from level 2, so new players get a taste of each theme.

| Basic Issue | Researched in divisions |
| --- | --- |
| Assault Rifle, Sidearm | Every other weapon (see the divisions) |
| Frag Grenade | Med Kit, Ammo Pack; an extra grenade slot is a tree keystone |
| No support calls | Every support call, in its division |

## Matchmaking and bots

- A mission picks a tier, and each tier recommends a level. Anyone can join. Lower levels have fewer points and less gear, and the tier stays as hard as it is.
- Bots fill a squad at its median level, with a preset build and gear for that level.

## Where it lives in code

- `src/progression.js`: XP and levels, the tree as data (nodes, links, effects) and `statsFor(build)`. That function turns taken nodes into plain modifiers (speed, reload, health, slots...).
- The simulation receives each player's modifiers and validated loadout at mission start, and never reads the profile. That keeps it deterministic and lets a server check builds.
- The profile (level, XP, tree points, banked resources, researched gear) is plain JSON. It lives in localStorage (`squad-defense-profile`) in the browser prototype and on the server later. For now the Ship tab holds the tree and R&D; the ship hub milestone turns it into a place.
- Built tree layout: a start node, a gate into each branch, three lanes of 12 nodes per branch (notables every 4th node, cross-links every 3rd), a cybernetic slot keystone at the end of each middle lane, and a trade-off keystone where two branches meet.
- Built R&D: 6 divisions with 3 pages each (page levels 2, 8 and 15; a page opens once you own half of the one before). Costs: page 1 = 40 scrap + 15 of the division's resource, page 2 = 90 + 35, page 3 = 160 + 70. The Armored division is listed but locked.
- Difficulty tiers live in `src/config.js` (TIERS).

## Open questions

Answered by Doc on 2026-12-06: tree size (about 200 nodes, level 60), respec (scrap per node), cybernetics (slots on the tree, parts from R&D). Still open:

1. **Resource drops by mission type.** Is the built mapping right (bio-samples from nests and samples, alloy from caches, walls and tanks, data cores from uplinks and terminals), and should some resources appear only on higher tiers?
2. **Node contents.** Names and numbers of the small nodes, notables and the five trade-off keystones are a first pass.
3. **R&D contents and prices.** Which item sits in which division and page, and how many missions an unlock should take.
