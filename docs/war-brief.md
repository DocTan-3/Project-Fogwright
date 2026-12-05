# Fogwright: War of Lanterns (design brief)

Dec 5, 2026 · draft for Doc Tan · working title · nothing here is final

A 5v5 team autobattler in the Fogwright world. Each player owns a persistent, growing card collection and brings a deck. In a timed planning phase everyone places unit, order, buff, trap and magic cards on their part of the front; then the battle plays out on its own and both teams watch their armies fight. Think Mechabellum's "plan, then watch" scaled up to a real war of ten commanders. It is competitive, crossplay (web client plus an authoritative server) and updated through seasons and balance patches.

This brief is design only. No game code is proposed here beyond the tech outline.

## 1. Core loop

**One match (about 15 to 20 minutes):**

1. **Draft the hand.** Each round you draw from your deck and get supply (a points budget).
2. **Plan (45 to 60 seconds, timed).** Place units in your sector, queue orders, attach buffs, hide traps, prime magic. Spend supply. Ping teammates.
3. **Battle (about 30 to 60 seconds, automatic).** The simulation resolves; everyone watches. Surviving units stay for the next round, as in Mechabellum, so armies grow and wars build up.
4. **Damage.** Units that break through hit the enemy team's **Bastion** (one shared health pool per team). Repeat until a Bastion falls or round 10 ends (then highest Bastion health wins).

**Between matches:** earn marks and card shards, unlock and upgrade cards, tune your deck and commander, climb the season ladder.

## 2. Card types and a starter set

Decks are 20 cards: one **people** (faction) plus neutral cards. Every card has a supply cost.

| Type | What it does | Example starters |
| --- | --- | --- |
| **Units** | Squads or machines placed in your sector | Wayfolk Militia (cheap line), Hrimfolk Raiders (fast melee), Ferrin Gun Crew (artillery), Zarhim Outriders (flankers), Ferrin War Golem (heavy tank) |
| **Orders** | Change how units behave this battle | Hold the Line, Charge at Dawn, Flank Left/Right, Fall Back to the Lamps |
| **Buffs (augments)** | Permanent upgrades to a unit squad or your commander | Iron Plating, Coil Legs (speed), Fog-shard Core (big power, see Fog rules) |
| **Traps** | Hidden in your sector, triggered by enemies | Powder Mines, Snare Pits, Dead Lamp (darkens an area when stepped on) |
| **Magic (rites)** | Quiet, god-granted effects; strong but they thicken the Fog | Galeth's Ward (shield a squad), Lantern Flare (reveal and weaken), Hollin's Road (redeploy a squad) |
| **Lanterns** | Structures that give your team light and vision | Pusher Lamp, Signal Lantern (shares vision with one teammate) |

**Starter set:** about 30 cards per people at launch scale; for the first milestone, 12 cards total (6 units, 2 orders, 2 buffs, 1 trap, 1 magic) across two peoples, Ferrin and Hrimfolk, plus a neutral lantern.

**Commander.** Each player fields one **chosen**: a single hero unit on the field, with augment slots and a short ability. This is the single-character theme: your commander is your identity across matches, with a body you modify over time (cosmetic look plus augment loadout).

## 3. Progression and economy

The big risk with persistent collections in a competitive game is pay-to-win. The recommendation:

- **Progression is breadth, not power.** In ranked, every card plays at a fixed level. Collecting gives you more options, more peoples and more commander augments, not bigger numbers. (Casual or PvE modes can use levels if you want that feeling.)
- **Earn by playing.** Match rewards give marks (the lore's coin) and shards. Duplicate cards salvage into shards; shards craft any card you want, so nobody is stuck on bad luck.
- **Starter decks are competitive.** A new player's free deck should win about 45% against top decks of the same people.
- **Money, if any, goes on looks.** Commander skins, lantern colours, banner and unit palettes, a season pass with cosmetic tracks. No paid card packs. Loot boxes are restricted or banned in several countries and would hurt trust.
- **Seasons** (about 3 months) add 1 people or 15 to 25 cards, a new map, and a balance pass; small balance patches every 2 to 4 weeks.

## 4. Fog and information rules

The Fog is the main source of hidden information, and the main thing that makes this feel like Fogwright.

- **The field is fogged.** During planning you only see enemy placements inside your team's light: lanterns, commanders' lanterns and a thin strip at the front line. Traps are never shown until triggered.
- **Teammates are partly fogged too.** You see your own sector fully. A teammate's sector shows their units as silhouettes and their card type, not exact cards or orders, unless a **Signal Lantern** links you or your sectors' light overlaps. This rewards placing lanterns, pinging, and a dedicated support role. (Open question: how strict this should be; it can be fun or frustrating.)
- **Magic thickens the Fog** (the Return: godless and spent magic sours into Fog). Each rite raises Fog density in its area for the next round, shrinking light and vision there. Strong magic has a real cost.
- **Fog-shard augments** make a commander or unit stronger but leak Fog around it: less light, and after several rounds the unit can turn **Greyed** and fight for no one for a round. This is the body-versus-corruption tradeoff.
- **During the battle** everyone sees everything (it is a show). Fog applies to planning only.

## 5. Team roles

Five roles, borrowed from Fogwright's paths, so a 5v5 has a natural shape. Roles are a soft suggestion (deck archetypes), not a locked queue.

| Role (path) | Job | Typical cards |
| --- | --- | --- |
| **Ironclad** | Hold the centre, soak damage | Golems, plating, Hold the Line |
| **Lanternbearer** | Vision, shields, link teammates | Lamps, Signal Lanterns, Galeth's Ward |
| **Sapper** | Traps, siege, breaking fortifications | Mines, gun crews, Dead Lamp |
| **Beastbinder** | Fast flanks and swarms | Zarhim and Ruadhan beasts, Flank orders |
| **Technomancer** | Magic and machines, high risk | Rites, Fog-shard cores |

## 6. Scaling from 1v1 to 5v5

The field is a front split into **sectors**, one per player, side by side. Units fight in their own sector but can spill or be ordered into a neighbour's.

| Mode | Sectors per side | Supply per player | Notes |
| --- | --- | --- | --- |
| 1v1 | 1 | full | Learning and ranked duel |
| 2v2 | 2 | full | First team mode; tests flank spill-over |
| 3v3 | 3 | full | Centre plus two flanks |
| 5v5 | 5 | full | Two wings, two flanks, a centre; the "war" |

Each player keeps their own supply, deck and commander, so 5v5 is not slower per person; it is wider. The shared Bastion makes every sector matter: a collapsed flank lets enemies roll sideways.

## 7. Deterministic simulation and balance testing

- **One rules module** in TypeScript, shared by client and server (as design.md already plans for Fogwright).
- **Deterministic:** integer or fixed-point maths only, no `Math.sin` or floating-point positions in the rules, fixed tick (20 per second), seeded randomness. The repo's `mulberry32` RNG in `game/index.html` is a fine seed for this but returns floats, so the sim should use an integer version.
- **The server is the authority.** It collects all ten plans, runs the battle, and sends the inputs and a hash. Clients replay the same battle locally for display and check the hash. A replay is just the seed plus every plan, a few kilobytes.
- **Bot-vs-bot balance runs.** A headless runner (Node, no rendering) plays thousands of matches overnight between scripted bots and decks. Outputs: win rate per card, per people, per role; cards with win rate above 55% or play rate near 0% get flagged before each patch. This is also how bots get good enough to fill slots.

## 8. Server architecture

**Today:** the repo has no server code. `game/index.html` is a single-player three.js prototype that saves to localStorage. design.md has a server plan (Node or Bun, WebSockets, SQLite) for Fogwright, which this can reuse.

Proposed pieces:

- **Gateway and accounts:** login, collection, decks, currency (SQLite first, Postgres when needed).
- **Matchmaker:** queues per mode and rating, fills empty seats with bots after a timeout.
- **Match servers:** one light process handles many matches; each match is a timer, ten plans, and a sim run. Turn-based, so no lag compensation is needed and bandwidth is tiny.
- **Clients:** web first with 2D canvas, code-drawn pixel and silhouette art with lantern glow; PWA, then Tauri (desktop) and Capacitor (mobile), as already planned in design.md. Crossplay is free because every client talks to the same server.

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| **Queue times** for 10 humans at a matched skill | Launch with 1v1 and 2v2; 5v5 as a scheduled or weekend "War" event first; bots fill seats after about 60 seconds |
| **Bots** that feel bad | Train and test them with the same headless runner; label bot seats clearly; never give bots ranked rating |
| **Disconnects and AFK** in a 10-player match | A bot takes over the sector instantly; the player can rejoin next round |
| **Pay-to-win perception** | Fixed card levels in ranked, crafting with shards, cosmetic-only money |
| **Balance** with 5 roles and many peoples | Bot-vs-bot runs every patch; small, frequent patches |
| **Readability** of 10 armies on one screen | Camera follows your sector by default; strong silhouettes and team colours; slow-motion replays |
| **Analysis paralysis** in a 45-second timed phase | Small hands (4 to 5 cards), auto-place if time runs out |
| **Scope** for a solo developer | Smallest milestone below; 5v5 only after 1v1 is fun |

## 10. Smallest playable first milestone

**M1: "One sector, one bot."** A browser page where you play 1v1 against a scripted bot.

- 12 cards, two peoples, one commander each, no collection or accounts.
- Plan phase with a timer, battle phase that plays back, Bastion health, up to 10 rounds.
- Fog during planning (lantern radius only).
- Deterministic sim in its own module, plus a headless runner that plays 1,000 bot games and prints card win rates.

Success test: is watching the battle fun, and does planning feel like it matters? Then **M2** adds the server and online 1v1, **M3** adds 2v2 with bots, **M4** adds the persistent collection, and **M5** opens 5v5.

## 11. Compared with the survival-sim MMO option

| | War of Lanterns (this brief) | Single-character survival sim growing into an MMO |
| --- | --- | --- |
| Fit for code-drawn art and a small team | Strong: 2D, rules-heavy, few animations | Weaker: open world, many systems, lots of content |
| First fun prototype | Weeks | Months |
| Server difficulty | Low (turn-based, short matches) | High (persistent world, real-time movement) |
| Multiplayer risk | Queue times for 5v5 | Empty world if few players |
| Uses Fogwright's character and body work | Commander and augments only | Fully |
| Long-term updates | Seasons, cards, peoples | Regions, systems, story |

The two can share a world, lore and even commanders later. Building this one first would give the project a working server, accounts and a deterministic rules module that the MMO could reuse.

## 12. Lore check (against docs/lore.md)

Things that fit well: players are the **chosen**, so one commander each fits; the **Return** gives magic its Fog cost; **Echoes** ("a battle that fights itself every night on an old field") could explain the battlefields; lanterns, pusher lamps and Galeth's **Lantern Vigil** fit the vision rules; Ferrin golems and gun crews are canon.

Possible conflicts to decide:

1. **Peoples at war.** The third age is "the war against the Fog", not peoples against each other. Options: battles are Echo replays of second-age wars; or contests over land the Fog has just released; or it is set in the second age.
2. **Fog corruption on players.** design.md decided players have no Fog exposure meter and are never Greyed. Here commanders' units can turn Greyed. Fine for a separate game, but it differs from Fogwright.
3. **"Cyberpunk" tone.** The canon tone is medieval high-tech, light steampunk. Augments should read as relic grafts and coil work (design.md already has cybernetic implants fitted by NPCs), not neon cyberpunk.
4. **Magic.** Lore says magic is quiet and rare, "not a mage throwing fireballs", and banned for most. Magic cards should be few, subtle and costly, and only commanders (the chosen) can cast them.
5. **The Forsaken as a faction.** Only the Penitent are playable in canon. A Forsaken deck would be Penitent, or an enemy-only PvE faction.
6. **The Mourning** (five days when nobody fights) could be a real-world seasonal break between seasons, a nice touch.

## 13. Open questions for Doc Tan

1. Do you want this to be the next project, or keep it beside the survival-sim MMO idea for now?
2. Same world as Fogwright (sharing the lore, peoples and commanders), or a spin-off with looser rules?
3. Which framing for the war: Echo battles, Fog-released land, or the second age?
4. How hidden should teammates be from each other: full shared vision, silhouettes (this brief), or nearly blind?
5. Ranked with fixed card levels (recommended), or do upgraded cards stay stronger everywhere?
6. Free with cosmetics, a one-time price (Steam), or both?
7. Units kept between rounds (Mechabellum-style, recommended) or fresh armies every round?
8. Which two peoples for the first milestone? This brief suggests Ferrin and Hrimfolk.
9. Should there be PvE: a Breach mode where a team of five fights the Fog together?
