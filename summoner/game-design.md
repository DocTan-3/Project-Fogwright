# The Summoner: design and handoff notes

Updated 2026-11-29. Playable build ("Act 1", with defending and upgrade notices): https://claude.ai/artifact/VjT8JuZG86hgQBp9bRg8Dv
(private to its owner unless shared). The owner's feedback on the first Act 1 build: "It's good".

How to read this: **Your decisions** came from the owner. **Approved suggestions** were proposed by Claude and
accepted with a go-ahead. **Temporary choices** were made by Claude while building and are open to change.
The owner asked early on for no guessing, so ask before settling anything that is not decided.

## Your decisions

- A deck-building autobattler, like Slay the Spire with an army. 2D battlefield in the spirit of Epic War and Warlords.
- Landscape on both PC and phones (2026-11-29; this replaces the earlier portrait layout). Wide field, action camera
  so larger armies can be seen.
- The player is the Summoner on the left; enemies come from the right. Every battle is won by defeating a monster boss
  and lost when the Summoner's health reaches zero. Bosses act like an automatic opponent that spawns enemies.
- Battles are watched; preparation wins them. Before every battle: pick a starting hero and 3 cards from a hand of 5.
  During battle: after a set time it pauses and you pick 1 from a new hand of 3. Unpicked cards go to a discard pile.
- More control over battles unlocks over time.
- Losing ends a run. A run is finished by beating a final boss, maybe after several acts.
  Choices come from events, not a branching map. Some choices grant special heroes, units, equipment, spells and more.
- A new card after a match. Getting the same card empowers it. Cards have rarities and unlock over time.
- Card types: unit, spell, equipment, hero; later structure (dedicated battlefield slots), trap, technology and more.
  Start with only the 5 unit cards (replaces the earlier fixed set of 10). 3 basic melee, 1 ranged, 1 heavy melee.
- Player, heroes and cards gain experience. Card usage experience raises basic stats.
- Heroes are special units that respawn. A level-up within a run gives a random permanent skill or passive for that
  run, as if the hero is discovering themselves.
- Level 3 unlocks reinforcements: some cards gain barracks summons that send waves of the same unit.
- An upgrade must be shown as a notice the player sees and has to press to confirm.
- Lurkers should appear later in the act, not later within a battle (clarified 2026-11-29).
- Special moves: **no cost, with a cooldown** (changed 2026-11-29; replaces the earlier rule that a special move
  exhausted the soldier who did it). They fire on their own, at most once every 20 seconds per regiment.
- Small armies at the start: a lowly summoner.
- Units have roles (such as tanks and assassins), favorite targets and unique paths.
- Heroes, elites, bosses and the Summoner get larger sprites.
- Later: card themes as sources of power (like card packs?) that slowly change the Summoner. Now defined as the themed
  card packs under Story direction.

### Story

- Follows Fogwright's lore (`docs/lore.md` in this repository), set in the second age.
- The Summoner is a claimed of Merrith fighting that age's Fog. The story ends with her sacrifice.
- Regular units are living volunteers; heroes are spirits called back by Merrith; some special units are spirits.
- On a loss, Merrith picks another claimed and puts the Summoner's spirit in them.
- Known in lore simply as the Summoner, one of Adam's companions, and could appear in the Fogwright MMO.
- Adam can be a hero. His lore ("Adam, the undying soldier") is in docs/lore.md on the Fogwright branch
  `claude/project-thread-lajxss`. There he is alive and blessed by Merrith, so he is not a spirit.

### Story direction (2026-11-29)

- Start with a prologue and an actual story before the war, so the game doesn't open on Fog monsters. The game tells
  how the second age started and passed, and the story is built around the battles. The outline proposed for this is
  in `story.md`: its shape (one spirit across the second age, prologue, four acts) was approved on 2026-11-29.
- **Themed card packs from story choices** (2026-11-29). Event choices decide who the Summoner protects and what she
  believes in, and each answer opens a themed pack:
  - **Which people she protects** gives unit packs from that people. First version: **Ruadhan, Aurelans, Wayfolk**.
  - **Steampunk tech or magic** is a **sliding scale**: each choice leans her one way, leaning further unlocks
    stronger cards of that side, and she can still pick up a few of the other.
  - Pack choices last **only within a run**; each run starts clean.
- **Story review (2026-11-29), answered on cards.** Kept: the prologue (healer origin, Merrith's candle, the call),
  all four Act 1 villains and the Open Hand, Redhook Keep's history repeating. Changed: Adam is fully human in Act 1;
  the gods' own claimed enforce the Ban (the Censure is founded later); Merrith suspects at the end of Act 1 that spent
  magic with no god has nowhere to go. Baked into `docs/lore.md` under "The Summoner (second age)".
- **Every choice has a cost** (2026-11-29). Waystone: Wayfolk means Redhook gets an extra enforcer; powder to Aldrath
  means losing a Spears card. Millrace: letting her heal costs 10 health for the act; stopping her loses a random card.
  Hangman's Rise: cutting her down brings two rival claimed to the Kingsbarrows; standing with the law silences
  Merrith, so Adam learns nothing from the next win.
- **Keywords drive rules** (2026-11-29), like Duels Warstorm: uniform keywords on every unit and foe, explained on tap;
  units are built from keywords and upgrades can add keywords.
- Proposed with the packs, not yet confirmed: tech brings guns, turrets, traps and structures, and she slowly grows
  brass like Adam; magic brings spells and spirits, and outlaw magic she shelters feeds the Fog and draws the Censure.
  Ruadhan: beast riders, war hounds, tamers. Aurelans: pikes, builders, structures. Wayfolk: skirmishers, supply
  wagons, reinforcements.

### Roguelite structure (owner, 2026-11-29)

- **You shouldn't win on the first run.** Act 1 (through Father Callow) should take a new player about **5–10 runs**.
- **When the Summoner falls, the whole run ends** (replaces "a loss restarts the act"). The prologue plays once.
- **Soldiers don't gain experience any more** (replaces "card usage experience raises basic stats").
- **Battles come in stages**, so upgrades come more often: each place is two lieutenant stages, then the boss.
- **You choose how heroes grow:** after each boss, pick 1 of 3 skills for Adam (replaces the random skill).
- **Card types unlock with level**, not with the story; story choices still pick the theme (pack).
- **The Supply Wagon is replaced by the Caravan Guard** (Wayfolk drivers with long poles: Guard, Taunt).
- Difficulty can come from more enemy spawns (the owner's suggestion): late battles get more foes per wave.
- Carry over between runs: Merrith's blessings (bought with Grace), card unlocks, a higher level cap, hero unlocks.

### The story and its acts (owner, 2026-11-30)

- Approved and baked into `docs/lore.md`: Merrith's small meddling (lending the dead back, then moving the Summoner's
  soul into new bodies) thins her life by life until her sacrifice; a love story between the Summoner and Adam across
  her lives; the Fog learns her and sends back grey copies of her past lives; Aldrath offers Merrith his rest and she
  refuses. The full outline is in `story.md`.
- Seven parts: Prologue, 1 The Ban, 2 The Ford Wars, 3 The Drowning, 4 The Old Front greys (today's wolf act),
  5 The Crossing, 6 The Mourning. Each act brings new cultures with their own cards, choices and enemies.
- Fog-touched: **Greyed cards only.** Her call reaches the half-changed; the Summoner herself is never greyed.
- Ford Wars: Aurelan knights leading Wayfolk levies, against the Ruadhan; Ferrin of Copperhythe sell guns to both.
- Story beats after fights must not look like reward picking: story pages are now parchment book pages.
- Units must look their culture (done for the current cards).

### Cultures replace the tech/magic lean (owner, 2026-11-29)

- The tech/magic lean is gone; choices open a **culture's** cards instead. Cards show their culture in the top-right corner.
- Wayfolk: Spears, Bows, Mauls, Knives, Skirmishers, Caravan Guard, Kin of the Road. **No bonus.**
- Ferrin: Gun Crew, Clockwork Turret, Engineers' Barricade. **Armor 10%** (20% with 3+ Ferrin cards).
- Ilvari: The Hedge-Witch, Hedge Charm (the Ilvari "loved the magic they lost": in the early second age they still
  practice it in secret). Proposed by Claude: healing 15% stronger (30% with 3+ Ilvari cards).
- Spirit: Wild Spirit (its own tag). Merrith: Merrith's Mercy, Rallying Cry, Fallen Bannerman. No bonus for either.
- Bonuses are both kinds: a small passive always, a stronger one with 3 or more cards of that culture.
- Bosses start with structures and play structure cards during the battle (owner's idea).
- Pending spells are visible: yours wait above the draw pile with what they wait for; the enemy's next wave, elite,
  roar and structure show with timers under the boss bar.
- Choices show the real cards gained and lost; a "random" loss is decided in advance and named.

### How it works now (Claude, 2026-11-29, open to change)

- **Health carries over** between stages. After every stage: pick 1 of 3 rewards (a card, an upgrade, or rest).
  Upgrades: +1 soldier (twice per card), strength +1 (+12%, up to 4), or the card's keyword (Spears Guard, Bows
  Hunter, Mauls Swift, Knives Breaker, Bannerman Guard, Skirmishers Flanker, Caravan Swift, Gun Crew Guard, Witch
  Mend, Spirit Swift). A card you already have gives strength instead. Rest heals 30% (offered under 70% health).
- **The Summoner's level only changes between runs** (owner, 2026-11-29): experience is banked during a run and
  added when it ends, so levels and their unlocks never change mid-run.
- **Levels 1–10** (experience from every stage): 2 Spells unlock (Mercy joins the starting deck), 3 reinforcements,
  4 Structures unlock, 5 +10 health and Knives, 6 Spirits unlock, 7 +10 health, 8 four reward choices, 9 a free upgrade
  at the start of each run, 10 +10 health. A choice that gives a locked type gives strength to a card instead.
- **Grace**: 1 per stage won, 2 per boss, +1 per run. **Blessings**: Merrith's Thread (+8 health, 3 ranks: 2/4/6),
  Kind Hands (rest 45%: 3), Swift Answer (first pick 5s sooner: 3), Veterans (Spears start at strength 1: 4),
  Steady Call (keep 4 of 5 starting cards: 6), Foresight (one more reward choice: 7).
- Lieutenants: Jack's lookout, Vane's sergeant, Redhook's hookman, an Open Hand acolyte; grey wolves in Act 3.
  Stage 1 is a third of the boss's health with smaller waves; stage 2 is about half, with the boss's flankers and elites.
- Enemy pressure ramps through Act 1 (`foeK`: Tollford 1.3, Redhook 1.75, Kingsbarrows 2.28): half as tougher foes,
  half as more foes per wave. Computer player: median 7 runs to clear Act 1 (quartiles 4 and 17); most runs end at
  the Kingsbarrows, some at Redhook Keep.
- Career simulation (2026-11-30, 8 players, before the last easing): median 10 runs to clear Act 1, 20 to clear
  Act 2; Act 4 not cleared within 80 runs. Then eased: Redhook 1.5, Kingsbarrows 1.85; Act 4 bosses 2.9 to 3.6.
  Act 2 ramps 1.6 (fords) to 2.3 (Trenchworks). The whole story is meant to take far longer as Acts 3, 5, 6 arrive.
  After easing (same test): median 9 runs for Act 1 (quartiles 7 and 12), 20 for Act 2 (16 and 30); Act 4 still
  not cleared within 80 runs by the computer player.
- **Hero unlocks are not built yet:** which heroes, and how they unlock, is for the owner to decide.

## Open feedback

- "The UI deserves some work." On the landscape build (2026-11-29): too much text in the right column. The game
  should use the whole screen, like Slay the Spire, with the card hand shown over the battlefield like Slay the Spire.

## Approved suggestions

- A card returns when its regiment leaves the field (wiped out or exhausted).
- Reinforcements bring soldiers (a limited two waves, shown by a banner mark). Structures shape the ground and never
  spawn units.
- Army: Spears 4, Bows 3, Mauls 2, plus Adam.
- Special moves (now cooldown-based, see above): Spears **Brace** (stops a big enemy), Bows **Volley** (hits a bunched group),
  Mauls **Great Swing** (hits all around when surrounded).
- Act 1, the Old Front: Trenchworks (Pack Alpha), Gunhill (Elder Howler), Sunken Field (Lurker Matriarch),
  Fort Cinder (Many-Eyed Wolf). Card reward after wins, story events between battles, level 2 spells,
  level 3 reinforcements. A loss restarts the act and keeps experience.
- Action, Overview and Free cameras with a mini map. Tap a card to read it, tap again to play it.

## Temporary choices (Claude)

- Experience: a win gives 80 + 20 per battle position; a loss 25 to 75 by damage dealt.
  Level 2 at 80, level 3 at 170. Experience is given after each battle (the owner described it at the end of a run).
- Rewards: one random card. A duplicate unit gives that type +12% health and damage.
- Card experience: every 6 plays, +4% (up to 10 times).
- Adam gains a random skill after each win: Bulwark, Heavy Arm, Quick Return, Wide Guard, Furnace Heart.
- Three events: "A torn banner", "The bridge at Gunhill", "Voices in the mud".
- Level 2 adds Merrith's Mercy to the deck. Rallying Cry can appear as a reward.
- Reinforcements apply to Spears and Bows. Volunteer Knives (assassin) and the Fallen Bannerman are rewards or events.
- Foes within reach of the Summoner's side now call fighters back: Adam, anyone close, and at least three others.
  Lurkers are noticed from farther away. Cause of the old bug: Adam ignored lurkers and Spears barely saw them.
- The second battle was retuned after those changes.
- Upgrade notices cover duplicate-card upgrades, card experience, reinforcements and Adam's skills.
- Speed: 1× and 2× only; the owner removed 4× for now (too fast).
- Enemies: wolf, lurker, howler, elite brute. The first three bosses are enlarged, recolored wolf sprites.
- Numbers live at the top of `sim.js`. A pick comes every 15 seconds. Adam returns after 10 seconds.
- Progress is saved in the player's browser only.

## Landscape layout (Claude, 2026-11-29)

- The battlefield fills the left; status bars and the mini map sit above it. A side column on the right holds the
  title, camera buttons, speed and pause, and the card tray.
- The close camera shows the field's full depth and at least 400 units across, so landscape sees more of the battle.
- Phones and tablets held upright get a "Turn your device sideways" screen (with a fullscreen button), and the battle
  holds until they turn. Narrow desktop windows fall back to one column.

## Keywords (Claude, 2026-11-29, open to change)

Behaviour comes from keywords (`KEYWORDS` in `sim.js`); cards show them, a tap explains them, the menu has a glossary
and the act map lists each foe's keywords. A second copy of a unit card (rank 2) adds its bonus keyword.

- Ally: Ranged, Swift, Slow, Flanker, Breaker (+50% vs elites and bosses), Hunter, Guard, Healer, Mend, Inspire, Taunt,
  Structure, Fades, Hero, Special, Reinforce. Enemy: Shooter, Chanter, Assassin, Elite, Training.
- Bonus keywords: Spears Guard, Bows Hunter, Mauls Swift, Knives Breaker, Bannerman Guard, Skirmishers Flanker,
  Gun Crew Taunt, Hedge-Witch Mend, Wild Spirit Swift.

## Balance after free specials (Claude, 2026-11-29)

With no exhaustion, armies no longer shrink, so: enemies are tougher (wolf-sized foes 48 health and 6.5 damage before
role multipliers, elites 280), waves grow about three times faster within a battle, and bosses from Redhook on have
35% more health. Special moves are weaker: Brace deals less and stuns for 2s (1.5s on bosses), Volley and Great Swing
do half their old damage. First-try wins by the computer player: Captain Vane 84%, Redhook 95%, Father Callow 56%,
Elder Howler 94%, Lurker Matriarch 95%, Many-Eyed Wolf 70%.

## Simulated difficulty (computer player)

| Battle | First claimed | Second | Third or later |
|---|---|---|---|
| Pack Alpha | 100% | 100% | 100% |
| Elder Howler (now 2nd) | 27% | 100% | 100% |
| Lurker Matriarch (now 3rd) | 84% | 77% | 95% |
| Many-Eyed Wolf | 36% | 41% | 58% |

Battle order changed 2026-11-29: the Elder Howler at Gunhill now comes second and the Lurker Matriarch third, so lurkers
appear later in the act. The 35-second lurker wait is gone. The Gunhill and Sunken Field events swapped places with their
battles. The Elder Howler's first-run win rate (27%) has not been retuned yet.

## Not built or not decided

- Equipment, structures, traps, technology, card rarities, card themes, more heroes and hero choice.
- Heroes gaining experience across runs. Further acts and the ending.
- Proposed but not confirmed: route choosing (left unlockable), and an unlock order of units, spells,
  reinforcements, equipment, structures, traps, technology.
- Known weak spots: units crowd around bosses; pinch zoom is untested; on tall desktop windows the field shows a lot
  of sky and ground.
