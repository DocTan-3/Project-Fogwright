# Squad Defense: R&D divisions (design draft)

Bug faction only. Independent of the ship-hub UI. Design only, no code changes.
Labels: **[Decided]** is in PROGRESSION.md. **[Built]** is in `src/progression.js` today. **[Proposal]** is my guess, for Doc Tan to accept or change. **[Open]** needs a call.

## 1. What a division is (decided)

- A themed gear collection, like a Helldivers warbond, earned with mission resources and never bought with money. [Decided]
- Divisions are gear themes, not support colors. One division mixes weapons, armor and calls of several helmet colors. Your tree branch and helmet light come from what you equip. [Decided]
- Pages open in order. Page 1 of every division opens at level 2. Each page has a minimum level. [Decided]
- Built rules: page levels 2 / 8 / 15; a page opens when you own half the previous page; page cost is scrap plus the division's main resource (40+15, 90+35, 160+70). [Built]
- Basic Issue is free: Assault Rifle, Sidearm, Frag, cadet armor and helmet. No calls at level 1. [Decided]

## 2. What the data says today

| Division | Main resource | Items per page | Total |
| --- | --- | --- | --- |
| Field Medical Corps | bio | 4 / 3 / 2 | 9 |
| Combat Engineers | alloy | 3 / 4 / 4 | 11 |
| Shock Trooper | alloy | 3 / 4 / 1 | 8 |
| Marksman | data | 3 / 2 / 2 | 7 |
| Explosives | bio | 2 / 2 / 1 | 5 |
| Air Wing | data | 2 / 1 / 0 | 3 |
| Armored | alloy | locked (after the ship hub milestone) | 0 |

Gaps this exposes:
1. **Pages stop at level 15, but the cap is 60 and tiers recommend levels up to 55.** After level 15 nothing new unlocks except tree points. This is the biggest pacing hole.
2. **Pages are thin.** The design says 6 to 8 items a page; built pages hold 0 to 4. Air Wing has 3 items total and an empty page 3. Explosives has 5.
3. **Page cost is the same for every division and every item.** A Flamethrower and a Carbine cost the same share of a page. Cost is per page, not per item. [Open: is that the intent?]
4. **Resource pairing.** Alloy feeds Engineers and Shock, bio feeds Medical and Explosives, data feeds Marksman and Air Wing. Nothing drains scrap alone, and Armored will drain alloy and data on top. Mission loot is bio from nests, bosses and sample objectives; data from uplink and terminal objectives only; alloy from walls and tanks (2 to 3 each) and some caches. Data is the scarcest, and it gates two divisions and cybernetics, so Marksman and Air Wing will feel slowest. [Built loot values; pacing is my read.]
5. **Armor and helmet sets are named for tree branches, not divisions.** Marksman hands out the "Logistics rig" and "Logistics cap", which reads wrong. The armor perks are also uneven: Strike Command armor has -10 health.
6. **Items named in the design but missing from code:** revive drone, medic backpack, tool backpack, riot shield backpack, UAV vision drone, special ammo drops, strafing run, precision strike, orbital barrage, recon flyover, Anvil Turret in the design table. Several need a **backpack slot** that does not exist yet. [Open]
7. **No green (medical) support call exists.** Green is "Lifeline", but the only healing is the Med Kit item and the blue Care Crate / Field Repair. The revive drone is the planned green call.

## 3. Division identities [Proposal]

Each division gets one sentence of identity, one playstyle verb, and a rule of thumb for what belongs in it. The test for any new item: does it fit the verb?

| Division | Verb | Identity | Belongs here | Does not belong here |
| --- | --- | --- | --- | --- |
| **Field Medical Corps** | Sustain | The squad doesn't die. You carry the team through mistakes. | Healing, revives, ammo and supply, forgiving mid-range rifles, armor with healing perks | Heavy damage dealers |
| **Combat Engineers** | Hold | Pick a spot and make the bugs pay for it. Slow and positional. | Sentries, barricades, tar, mines of the swarm kind, SMG and machine pistol (you fight near your stuff) | Anti-armor burst |
| **Shock Trooper** | Push | Get in close and be the wall. High risk, high pay. | Shotgun, LMG, flamer, breaching shotgun, magnum, heavy armor, riot shield | Anything long range |
| **Marksman** | See | Win with range, information and clean shots on weak spots. | Marksman rifle, battle rifle, hawk eyes, UAV, special ammo, the Railgun call | Area damage |
| **Explosives** | Burst | Kill armor and clumps in one big moment, then wait. | Rockets, grenade launcher, minefield, anti-tank mines, later the backpack launcher | Sustained fire |
| **Air Wing** | Call | Your support calls are the weapon. Teamplay and timing. | Napalm, strafing run, precision strike, orbital barrage, recon flyover, cooldown-themed helmets | Personal guns |
| **Armored** | Ride | Be the vehicle. Locked until after the ship hub. | Mech, walker, transport | n/a |

Playstyle spread: Medical and Engineers are defensive; Shock is aggressive; Marksman is ranged and informational; Explosives and Air Wing are burst. Between them every helmet color has at least one home.

### Helmet color coverage [Proposal, from the current data]

| Color | Role | Where its calls live |
| --- | --- | --- |
| Green (medical) | Medic | Medical (revive drone, planned) |
| Red (anti-armor) | Anti-armor | Explosives (rockets, anti-tank mines), Marksman (Railgun), Engineers (Skewer Turret) |
| Yellow (sentries, mines) | Holding ground | Engineers (most), Explosives (minefield) |
| Purple (strikes) | Airstrikes | Air Wing only |
| Blue (supply, recon) | Supply and recon | Medical (Care Crate, Field Repair), Marksman (UAV, special ammo), Air Wing (recon flyover) |

This is consistent with "divisions are not colors". Two worries: purple lives in only one division, so Strike players must invest in Air Wing; and Skewer Turret (red) sits in Engineers, which is fine as a deliberate crossover.

## 4. Per-division detail [Proposal]

Items marked **(new)** are guesses beyond the current code. Page 4 and later are described in section 5.

### Field Medical Corps (bio)
- Page 1: Med Kit, Care Crate, Service Carbine, Ammo Pack [Built]
- Page 2: Lifeline field armor, Lifeline helmet, Field Repair [Built]; add a **revive drone** (green) **(new)**
- Page 3: Nano-heart, Full-visor helmet [Built]; add a **medic backpack** (more med kit charges) **(new)**
- Pacing: the easiest division to get into, since bio comes from nests and sample runs. It makes new squads survive.

### Combat Engineers (alloy)
- Page 1: Picket Gun, Barricade Drop, SMG [Built]
- Page 2: Burner Turret, Tar Pit, Machine Pistol, Bulwark heavy plate [Built]
- Page 3: Skewer Turret, Anvil Turret Drop, Spine brace, Bulwark helmet [Built]; add a **tool backpack** (faster call cooldown) **(new)**
- Pacing: the biggest division (11 items) and an easy first pick. Picket Gun is the first call a new player buys.

### Shock Trooper (alloy)
- Page 1: Combat Shotgun, LMG, Magnum [Built]
- Page 2: Flamethrower, Breaching Shotgun, Breacher plate, Breacher helmet [Built]
- Page 3: Sprint legs [Built]; add a **riot shield backpack** and a **heavy assault armor** **(new)**
- Pacing: weapons come early, armor later. Page 3 is nearly empty today.

### Marksman (data)
- Page 1: Battle Rifle, Marksman Rifle, plus an armor [Built: "Logistics rig", rename or move it]
- Page 2: Hawk eyes, helmet [Built]; add **armor-piercing and incendiary ammo drops** (blue) and the **UAV** (blue) **(new)**
- Page 3: Railgun Drop, Stabilizer arms [Built]
- Pacing: slow, since data only comes from terminal and uplink objectives. Consider letting it also pay out of scrap-heavy caches.

### Explosives (bio)
- Page 1: Disposable Rockets, Mine Spread [Built]
- Page 2: Grenade Launcher, Armor-Breaker Mines [Built]
- Page 3: Rocket Launcher with backpack reload [Built, single item]; add a **backpack slot**, a **cluster grenade** and **demolition armor** **(new)**
- Pacing: the thinnest division. It is the answer to armored bugs, so it matters at higher tiers.

### Air Wing (data)
- Page 1: Burn Run, Strike Command light armor [Built]
- Page 2: Strike Command helmet [Built]; add **strafing run** (purple) and **recon flyover** (blue) **(new)**
- Page 3: **precision strike** and **orbital barrage** **(new)**; empty today
- Pacing: slowest to fill. Its calls are charge-based, so cooldown and charge perks in the tree matter most here.

### Armored (alloy and data)
Stays locked and empty until after the ship hub milestone. Keep it on the list so the shape of the hub (a tab per division) does not change later.

## 5. Pacing [Proposal; the numbers are guesses to tune]

- Today page levels are 2 / 8 / 15. Proposal: add **page 4 at level 25, page 5 at level 35, page 6 at level 45**, so unlocks keep coming past level 15 and match the tier curve (Challenging at 10, Extreme at 20, Impossible at 36, Helldive at 45). Pages 4 to 6 are mostly new items, upgraded variants and cosmetics.
- Variants instead of power creep (weapons keep fixed stats): later pages can hold *sidegrades* such as a heavy-barrel version of a rifle that trades rate of fire for damage.
- Cost: raise page cost per page (as built) and also add a modest per-item multiplier, so rare items such as the Railgun or the backpack launcher cost more than a Med Kit. [Open]
- Entry order for a new player: Medical or Engineers first (cheap resources, forgiving), Shock and Marksman at levels 8 to 15, Explosives and Air Wing as the resource-hungry specialties.
- Income is unknown. We have no data on how much a mission pays per resource. Before locking costs, the balance runner should report average loot per mission by tier. [Open]

## 6. Open questions for Doc Tan

1. **Pages after level 15.** Do you want pages 4 to 6 as proposed, or one big endgame page per division at level 30?
2. **Item cost.** Per page (as built), or per item with rarity multipliers?
3. **Backpack slot.** Do you want one? Medic, tool, riot shield and the reloadable launcher all assume it. It could also be one of the tree keystone slots.
4. **Armor sets and divisions.** Should each division own its armor and helmet sets by name (Medical armor, Shock armor, and so on) instead of the branch names, or should sets keep the branch names?
5. **Purple.** Air Wing is the only home of strikes. Is that fine, or should Explosives also get one strike call?
6. **Resource pairing.** Keep two divisions per resource, or give each division a signature resource? Data looks like the bottleneck.
7. **Division progress reward.** Should finishing a division (all pages) give a cosmetic, a title, or a perk? Warbonds usually do.
8. **Which weapon tier belongs to which division.** E.g. should the Service Carbine be a Medical item at all, or move to Basic Issue?

## 7. Noise suppression and armor tiers (Doc Tan, 2026-12-06)

**Decided by Doc Tan:** every armor set has its own name, independent of tree branch names but themed to its division. Each division has light, medium and heavy sets, each separately named (a light medic set, a medium and a heavy one). Noise suppression is something R&D provides specializations for.

**Not in code yet.** The game has no noise or alarm system today (no code mentions it), so everything below is a [Proposal] on top of the planned mechanic: each shot raises alarm by distance.

### How suppression could work [Proposal]
- Each weapon has a **noise radius**. A shot alerts bugs inside it. Suppression shrinks the radius, so fewer nests and patrols wake.
- Suppression is a **specialization**: a weapon mod or ammo type from R&D, not a stat on every gun.
- **Tradeoff** so it is never strictly better: a suppressed weapon loses some damage and range (about -10% damage and -15% range as a first guess), and fire from flamers, launchers and strikes cannot be suppressed.
- Loud tools stay loud on purpose: Explosives and Air Wing are the "wake everything up" divisions.

### Where it lives [Proposal]
| Division | Suppression offering |
| --- | --- |
| **Marksman** (main home) | Suppressed marksman and battle rifles; a sound-dampening ammo drop (blue) |
| **Field Medical Corps** | Quiet carbine variant; light "quiet step" armor |
| **Combat Engineers** | Suppressed SMG and machine pistol; quiet sentries that do not draw attention |
| **Shock Trooper** | None: loud by design |
| **Explosives / Air Wing** | None: loudest divisions |

### Armor tiers [Proposal]
Each division gets light, medium and heavy sets with their own names (names are open). Heavier armor means more health and armor but slower and louder footsteps; lighter armor is faster and quieter. So noise could also come from armor, not only guns.

### New open questions
9. Do footsteps and movement make noise, or only shots?
10. Should suppression be a weapon mod on any gun you own, or a separate gun in its own division?
11. Should noise affect only waking bugs (stealth), or also set the pace of the escalating swarm?

## 8. Decisions so far from Doc Tan (2026-12-06) [Decided]

| Question | Decision |
| --- | --- |
| Pages after level 15 | Pages 4 to 6, at levels 25, 35 and 45 |
| Pricing | Per item with rarity, not per page |
| Backpack slot | Yes, a base slot everyone has (packs come from divisions) |
| Armor naming | Every set has its own name, independent of tree branches but themed to its division; light, medium and heavy sets per division, each separately named |
| Strike calls | Air support is purple and lives in Air Wing, with several types |
| Suppression | Separate suppressed guns, not a mod on any gun; R&D provides specializations |
| Resources | All resources stay in use (scrap, bio, alloy). Data is replaced by per-division **data packs** |
| Data packs | Each division has its own pack. Packs spawn inside procedurally generated missions as **optional pickups**, and are banked only on extraction like other loot. You farm missions for resources but have to find the right packs |

Ideas floated and not chosen: a mission-end drop of "a sure division plus a few random others". The in-mission optional pickup replaces it, but the sure-plus-random idea could set which divisions' packs the map generator favors. [Open]

### What this changes [Proposal]
- Marksman and Air Wing no longer wait on scarce data; they need their own packs instead. That also fixes the data bottleneck I flagged.
- Pack gates probably sit on pages, or on flagship items, so the rare pack gates the rare item. [Open]
- Each pack is an optional objective: a risk-and-reward choice during a mission (a detour, noise, carrying it out). That fits the carry-it-or-lose-it loot rule.

### Pack and cost rules [Decided, 2026-12-06]
- **Unlocking a page needs data packs** of that division.
- **General items** cost resources only (scrap plus the division's resource), priced per item with rarity.
- **Specialized items** (for example the Railgun, the backpack launcher, suppressed guns, orbital barrage) need data packs as well as resources.
- **Noise:** all movement makes noise, not only shots. Heavy armor and sprinting are louder, light armor is quieter. [Decided]
- Open details: how many packs a page needs, and whether higher pages need more. [Open]

### Last answers [Decided, 2026-12-06]
- **Finishing a division** gives a cosmetic and a title, no power.
- **Service Carbine** moves to Basic Issue (free), so Medical page 1 needs a new item.
- **Strike calls:** Air Wing only, purple, several types.

### Still open
- How many packs a page needs, and whether higher pages cost more.
- Which packs the map generator favors (the "sure division plus a few random" idea).
- Noise numbers (radius per weapon and armor tier, and the suppression damage and range cost) are first guesses.
- Names for the light, medium and heavy armor sets in each division.
- Item lists for pages 4 to 6, and what the backpack items do exactly.

## 9. Unlocking whole divisions (Doc Tan, 2026-12-06)
- A new R&D division (a covert, quiet-play division is being considered) exists with its own pages, unlockables and theme.
- **Unlocking a new division needs a separate kind of data pack** that only drops in higher-difficulty missions or themed missions. This is different from the per-division packs that unlock pages. [Decided]
- Open: which divisions need an access pack (only new ones, or all but the starting ones); the pack's name; which tiers and themed missions drop it.

## 10. Scope update (Doc Tan, 2026-12-06)
- **No new division yet.** Improve the existing six first; there is no art yet. The covert division and the division access pack are parked ideas.
- Divisions also hold: **throwables, backpacks, cosmetic armors, helmets and choosable perks**, not only guns and calls.

Choosable perks (decided 2026-12-06): one perk is picked before each mission from the unlocked ones, like a booster. Perks are unlocked in divisions. Open: how many perk slots, and whether perks stack with tree nodes.

Armor rule (decided 2026-12-06): armor sets have no named effects. Armor is a weight class (light, medium, heavy) that sets health, move speed and footstep noise, plus its look. Special effects come only from the choosable perks. Lighter armor is quieter; heavier armor is louder.

A division does not need all three armor weight classes (decided 2026-12-06). Each division carries the classes that fit its theme; the rest can come from other divisions.

Two kinds of choosable perks (decided 2026-12-06): a **personal** perk that helps only you, and a **team** perk that helps the whole squad. Steady Breath is a personal perk. Open: whether you pick one of each before a mission, and whether a squad can stack the same team perk.

Team perk stacking (decided 2026-12-06): each player picks a team perk, but the same team perk from two players counts once, so squads diversify.
