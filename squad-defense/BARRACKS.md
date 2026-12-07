# Barracks: Garrison Drop (built on claude/garrison-drop-1)

Decided by Doc Tan (2026-12-07): ONE support call, "Garrison Drop". The squad grows with each Barracks upgrade, starting
2 rifles + 1 SMG + 1 medic. Troopers are generic cannon fodder, not soldiers like the players, and must not look like players.
The medic heals troopers AND players, weakly. Look approved "fine for now" (art/trooper.js).

Proposed, awaiting Doc:
- Ladder: Mk I 4 (2 AR, SMG, medic), II +AR, III +SMG, IV +AR, V +medic (8). One fixed 150 s cooldown (Drop Bay perk applies).
- Barracks = new 7th ship deck, Mk I-V, same levels/cores as the others (2/8/16/28/40, 10/25/45/70/100).
- Cannon fodder stats: 35 HP (player 100), weak accuracy (spread x1.5), no cover-seeking, stay 120 s then the carrier collects survivors,
  max 12 alive on the map, call refused (cooldown kept) when full. Use approved guns (AR54, SMG15), so they make real noise.
- Medic: heals nearest wounded trooper or player within 5 tiles at 3 HP/s, one patient at a time, no revives.
- Delivery: TC-1 lands on a flat pad of 14 x 9 tiles (hull ~11 x 5, ~12 x 7 with fan pods), ~4 s down, untouchable.
- Ring colour: orange (suggested, new).

Built: src/garrison.js (carrier + troopers), call garrison_drop in config.js, Barracks deck (7th, Mk I-V) in progression.js, drawing in client/render.js, crew in client/hub.js. Not built: carrier returning for survivors (troopers just leave with a ring), bots using the call, explosions hurting troopers, troopers visible through fog.
