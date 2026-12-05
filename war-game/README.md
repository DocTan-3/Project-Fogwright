# War Game (working title)

A brand-new game, separate from Fogwright: a card-army autobattler. You build a deck, place units and cards in a timed planning phase, then watch the battle play out by itself. Survivors carry over to the next round, so armies grow over the match. It is built to grow into 2v2 and 5v5 team wars, with a persistent card collection, played against an authoritative server.

**This folder is milestone 1:** a browser 1v1 against a bot, with 12 cards, plus a headless bot-vs-bot balance runner. Every name here (the game, factions, cards, "Bastion") is a placeholder. Nothing uses Fogwright's lore, and nothing outside this folder was changed.

## Run it

You need Node 18+ (for the tests and runner) and any static file server (for the browser game).

```sh
cd war-game
python3 -m http.server 8000        # or: npm run serve
# open http://localhost:8000/
```

`file://` won't work because the page uses ES modules. To get one self-contained file that opens anywhere (also how the shared in-app version is made), run `npm run build`; it writes `dist/war-game.html`.

- `?seed=123` fixes the match seed, so the same deck and moves replay the same match.
- `?auto` lets the bot plan for you too, which is handy for watching battles.

**How to play:** pick 8 of the 12 cards. Each round you draw 4 cards and gain supply (4 in round 1, rising to 10; unspent supply carries over up to 20). Click a card, then click the field: units go in your blue deploy zone, traps anywhere in your half, magic anywhere, and buffs on one of your squads already on the field. Orders apply at once. Click a played card to take it back. Press Ready (or Enter) before the 45-second timer runs out. Units that reach the far edge hit the enemy Bastion for their siege value. A Bastion at 0 loses; after 10 rounds the higher Bastion wins.

## Tests and balance runner

```sh
npm test                                   # 19 simulation tests (node --test)
npm run sim -- --matches 2000 --seed 1     # bot vs bot, prints card win rates
node tools/simulate.mjs --matches 500 --team-size 2   # same rules, 2v2
node tools/simulate.mjs --matches 2000 --json out.json
```

The runner gives each bot a random 8-card deck from the pool. A card's win rate is how often a deck that contains it wins (a draw counts as half). Cards above 55% or below 45% are flagged, and so are cards a deck plays less than once every two matches. It runs about 75 matches a second on one core.

Result for `--matches 5000 --seed 1` (team 0 won 2,479, team 1 won 2,520, 1 draw; 6.8 rounds on average):

| Card | Type | Cost | Win rate | Plays per match | Flag |
| --- | --- | --- | --- | --- | --- |
| Golem | unit | 6 | 61.1% | 2.54 | HIGH |
| Raiders | unit | 3 | 55.3% | 2.49 | HIGH |
| Militia | unit | 2 | 50.2% | 2.06 | |
| Hold the Line | order | 1 | 48.7% | 1.11 | |
| Mines | trap | 2 | 48.6% | 1.81 | |
| Gunners | unit | 4 | 48.5% | 2.33 | |
| Catapult | unit | 5 | 48.4% | 2.33 | |
| Iron Plating | buff | 2 | 48.4% | 0.95 | |
| Whetstone | buff | 2 | 48.1% | 0.96 | |
| Firestorm | magic | 4 | 48.0% | 0.48 | rarely played |
| Outriders | unit | 3 | 47.4% | 1.97 | |
| Charge | order | 2 | 47.2% | 0.84 | |

These numbers say as much about the scripted bot as about the cards. A better bot will move them.

## Layout

| Path | What it is |
| --- | --- |
| `src/sim.js` | The rules: match setup, rounds, plan validation, battle ticks, Bastion damage, player views. No DOM. |
| `src/cards.js` | The 12 cards and their numbers. Code refers to cards by `id` only, so renaming a card is a one-line change to `name`. |
| `src/bot.js` | The scripted bot. It reads only a player view, so it cannot see hidden information. |
| `src/rng.js`, `src/fixed.js`, `src/hash.js` | Seeded integer RNG, integer maths (`isqrt`, truncating division), and the state hash. |
| `src/botmatch.js` | Plays a whole bot-vs-bot match (used by the runner and the tests). |
| `index.html`, `client/` | The browser client: canvas renderer, code-drawn pixel sprites, input. It never changes the rules. |
| `tools/simulate.mjs` | Headless balance runner. |
| `tools/build-single.mjs` | Bundles the client and rules into one HTML file in `dist/` (not committed). |
| `test/` | Simulation tests. |

## How the simulation is built for a server later

- **Deterministic.** Positions are integers in milli-tiles, all maths is integer (no `Math.random`, no trig, no float positions; a test checks the source), the battle runs at a fixed 20 ticks per second, and randomness comes from one seeded RNG in the match state.
- **Fair within a tick.** Every unit decides from start-of-tick positions, moves are applied together, and damage is applied together, so unit order never gives one side a first strike. A test checks that mirrored armies stay identical tick by tick.
- **Separate from rendering.** The client only calls `submitPlan`, `startBattle`, `stepBattle` and `finishBattle`, and draws what they return.
- **Server-ready.** `submitPlan` validates every action (card in hand, supply, zone, one order) and drops bad ones. `getPlayerView` is what a server would send each player: enemy hands, supply, deck order and hidden traps are removed. A match replays from its seed, decks and recorded plans (`replayMatch`), and `hashState` lets clients confirm they ran the same battle.
- **Scales by sectors.** `config.teamSize` sets players per team; each player owns one sector of the front, and each team shares one Bastion. 2v2 already runs through the same code and is tested; 5v5 is `teamSize: 5`.

## Rules in this prototype

- **Units** come as squads, placed in your deploy zone. Survivors keep their buffs, heal fully, and return to where you placed them at the end of each battle. The dead are gone.
- **Orders** (one per battle): Hold the Line (+3 armour, stay back unless enemies come within 7 tiles, for 15 s) or Charge (+50% speed, +25% attack, for 15 s).
- **Buffs** are permanent on one squad: Iron Plating (+3 armour, +25% health) or Whetstone (+30% attack).
- **Traps** (Mines) are hidden from the enemy, stay until something walks into them, and deal 150 damage around them.
- **Magic** (Firestorm) deals 100 damage that ignores armour, in a 3-tile circle, 2 seconds into the battle.
- Damage is attack minus armour, at least 1. Range is measured edge to edge. Units that reach the far edge deal their siege value to the Bastion once per battle and then stand aside until the round ends.
- Both sides plan at the same time and cannot see each other's new cards until the battle starts.

## Open design questions

1. **Name and theme.** Everything is a placeholder: the game, Faction A (Iron Pact) and Faction B (Wild Clans), the cards, the Bastion. What setting do you want?
2. **Factions in decks.** Right now any 8 cards make a deck. Should a deck be one faction plus neutral cards, as the brief suggested?
3. **Commander.** The brief has one hero unit per player with augment slots. It is left out of this milestone. Add it next?
4. **What you can see while planning.** Plans are blind and simultaneous, and traps stay hidden. Should there be scouting, vision cards, or a short reveal of the enemy's placements before the battle?
5. **Carry-over.** Survivors heal fully and reset to their placement (Mechabellum-style). Keep that, or keep damage and positions between rounds?
6. **Bastion damage.** Units that break through deal siege once. The alternative is end-of-round damage from every surviving unit. Which feels better?
7. **Hand and supply.** You discard and draw 4 each round, and supply banks up to 20. Keep cards between rounds instead? Is a 45-second timer right?
8. **Balance.** The runner flags Golem (61%) and Raiders (55%) as too strong, and Firestorm as rarely played. Fix with numbers now, or after the bot is smarter?
9. **Team play.** For 2v2 and 5v5: shared Bastion (current), how units spill into a teammate's sector, and how much teammates see of each other's plans.
10. **Progression and money.** The brief recommends fixed card levels in ranked, crafting from shards, and cosmetic-only purchases. Still the plan?

## Next milestones (from the brief)

- **M2:** a small Node server running this same `src/` for online 1v1, with replays checked by hash.
- **M3:** 2v2 with bots filling seats.
- **M4:** accounts and the persistent card collection.
- **M5:** 5v5.
