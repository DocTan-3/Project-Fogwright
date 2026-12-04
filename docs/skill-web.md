# The skill web: regions and nodes (reviewed with Doc Tan 2026-11-29; numbers still placeholders)

First pass at the actual nodes. Built on design.md *The skill web* (decided): one PoE-style web with Albion-style
mastery by use; one shared centre; five wedges (Combat, Crafting, Gathering, Utility, Magic); small nodes (stats),
notables (strong perks) and rare keystones (rule changes); every owned node always on; nodes that change the same
mechanic exclude each other; levels give points, no cap; expensive respec NPC.

What nodes may do (decided): stats, armour proficiencies, movement, path moves, **extra choices in a gear item's skill
pool**, and **modifiers to gear skills**. Active combat skills still come from gear (weapons, cybernetics, belt tools).

Names are working names. Numbers are placeholders.

**2026-12-04:** the game is now Albion-like (design.md, Direction change). Whether dodge, block and parry stay as their own buttons, and whether progression stays levels plus node points, are open again. The Guard and Movement regions, the dodge forms, and "each level gives points" may change once those are decided.

## Size and shape (proposal)

- **About 500 nodes** at launch *(decided 2026-11-29)*: roughly 400 small, 90 notables, 15 or more keystones (many relic-locked). All regions kept. Room to grow with each homeland.
- Each **region** is a cluster of about 15 to 25 nodes: small nodes leading to 2 to 4 notables, and at most one keystone
  at its outer edge.
- **Rings by distance:** near the centre, general stats; the middle ring, the regions below; the outer ring, keystones
  and the strongest notables. Regions that sit side by side share a few bridge nodes (blades next to defence, guns next
  to the Tinkerer craft), which is how hybrid builds form.

## The centre (freefolk)

Everyone starts here. Small nodes for health, stamina, energy, carry weight and XP gain. Six short spokes lead out to
the wedges, so no wedge is more than a few points away.

## Combat wedge *(all regions decided 2026-11-29)*

| Region | Covers | Notables (examples) | Keystone |
| --- | --- | --- | --- |
| **Blades** | Swords, daggers, parrying daggers | **Riposte** (a parry gives a free counter-cut), **Bleeding Edge** (cuts bleed), **Backstab** (daggers crit from behind), **Off-hand Flurry** (a parrying dagger in the off hand adds a quick stab after each sword combo) *(region decided 2026-11-29)* | **Duelist**: parry window doubled, but held blocks let more through |
| **Heavy arms** | Axes, maces, hammers, greatswords, greataxes, warhammers | **Keep Swinging** (momentum fades slower), **Sunder** (hits strip armour), **Cleave** (swings hit a second target), **Crush** (maces and hammers stun more), **Hew** (axes cut through shields) *(region decided 2026-11-29)* | **Juggernaut**: cannot be staggered mid-swing, but the dodge costs double |
| **Spear** | Spears | **Reach** (longer thrusts), **Brace** (set the spear to stop a charge), **Impale** (pin an enemy briefly) *(region decided 2026-11-29)* | **Phalanx**: a spear can be used one-handed with a shield |
| **Bows** | Bows | **Long Draw** (more damage at full draw), **Quickshot** (faster partial draws), **Pinning Arrow** (slows) *(region decided 2026-11-29)* | **Deadeye**: full-draw shots never miss their aim point, but you cannot move while drawing |
| **Crossbows** | Crossbows | **Crank Master** (faster reloads), **Heavy Bolts** (knockback), **Spare Bolt** (a second shot loaded) *(region decided 2026-11-29)* | **Siege Bolt**: every bolt pierces and hits much harder, but reloads take twice as long |
| **Guns** | Pistols, rifles, blunderbusses | **Dash Reload** (a dodge reloads), **Steady Aim** (standing still tightens spread), **Choke** (blunderbuss cone narrower, longer), **Fan Fire** (hold attack with a pistol to empty it in a fast, looser burst) *(region decided 2026-11-29)* | **Powder Fiend**: every reload throws a small blast, but reloads cost energy |
| **Power gauntlets** | Power gauntlets | **Overcharge** (hold to charge a punch), **Grapple Throw** (grab and throw a small enemy), **Shockwave** (a charged punch into the ground knocks back nearby enemies) *(region decided 2026-11-29)* | **Piston Heart**: every 4th hit is a free Overcharge, but you cannot block |
| **Guard** (protect yourself) | Block, parry, dodge, armour | The rule-changers from design.md: **Iron Guard** (block heavy blows and charges), **Slip** (dodge through combos and bashes), **Deflect** (melee parries turn projectiles), **Steady Guard** (cheaper blocks) *(region decided 2026-11-29)* | **Unshaken** *(relic-locked)*: no dodge at all, but blocks cost no stamina while above half health |
| **Protector** (protect others) | Taunts, guards, intercepts; sits beside Guard | **Challenger** (taunts last longer), **Interpose** (take part of a nearby ally's damage), **Guardian's Leap** (jump to an ally), **Shield Wall** (allies behind your shield take less), **Bulwark** (stand still to become cover for allies; moved from Ironclad), **Brace for Impact** (brace to shrug off a big hit; moved from Ironclad) *(region decided 2026-11-29)* | **Sworn Shield** *(relic-locked: an oath-relic tied to Adam's bridge)*: bond one party member (controls decided later); all damage they take is split with you. With no party member bonded, you take 20% less damage instead *(decided 2026-11-29)* |
| **Support** | Heals, buffs, cleanses, shields, revives | **Steady Hands** (heals snap from farther), **Potion Toss** (throw potions at allies; decided), **Cleanse** (heals also clear poison, burn, Fog effects), **Barrier** (overheal becomes a shield), **Field Medic** (revive faster) *(region decided 2026-11-29)* | **Lifeline**: you cannot be downed while an ally you healed in the last 5 s stands. Solo fallback: with no party, you can **revive yourself** when downed (on a long cooldown) |
| **Engineer** (summons) | Drones, sentries, turrets | **Drone Bay** (+1 summon cap; several of these, since the cap starts at 0), **Sentry Hardening**, **Overclock** (summons hit harder, last shorter), **Medic Drone** (drones heal allies they fly near) *(region decided 2026-11-29)* | **Swarm**: +2 cap, each summon weaker |
| **Technomancer** (the construct) | One big construct powered by an appraised relic core | **Core Fitting** (fit stronger cores), **Second Hands** (the construct gathers beside you), **Role Frames** (switch the construct between fighter, guard and mender frames) *(region decided 2026-11-29)* | **Steed Frame** *(relic-locked)*: after a cast, the construct reshapes into a mount, far sturdier than standard mounts |
| **Movement** | Advanced mobility | **Dash**, **Leap**, **Slide**, **Climb** (all decided as nodes); small nodes for **stamina efficiency** (moves and dodges cost less stamina) *(region decided 2026-11-29)* | **Unburdened**: armour weight never slows you or raises dodge cost, but stamina refills more slowly in anything heavier than light armour. Also exclusive dodge forms *(decided 2026-11-29)*: the default **Roll**, **Dash** (fast, far), **Sidestep** (short, cheap, keep your aim) or **Blink** (needs a **warp relic**); one only |
| **Armour training** | Light, medium, heavy | Proficiencies: wear heavier armour without its slow, plus small bonuses per weight; no notables *(region decided 2026-11-29)* | **Subdermal Armour** *(relic-locked; decided 2026-11-29)*: gain armour that scales with how many cybernetics you have fitted, raising durability for any build |

## Crafting wedge

One region per craft (nine; crafting.md). Each region: small nodes for less material, faster timers and better
salvage in that craft, then notables. **Every craft has a field-service notable** (decided: nodes let players do what
NPCs do, in the field):

| Craft | Field service | Other notables (examples) |
| --- | --- | --- |
| Smith | **Field Repair** (repair weapons anywhere) | **Thrifty Forge** (fewer ingots), **Parts Maker** (other crafts' metal parts cheaper) |
| Gunwright | **Ammo Press** (make ammunition anywhere) | **True Bore** (crafted guns spread less) |
| Leatherworker | **Mender** (repair light and medium armour anywhere) | **Tanner** (better leather from hides) |
| Armourer | **Refit** (repair heavy armour and shields anywhere) | **Heavy Hands** (plate costs fewer ingots) |
| Tinkerer | **Implant Surgeon** (fit cybernetics for others; decided) | **Scrap Savant** (more parts from scrap), sub-branches for cybernetics, summons, mechanical mounts |
| Shipwright | **Hull Patch** (repair ships at sea) | **Shipshape** (ships carry more cargo) |
| Alchemist | **Field Still** (brew potions without a station) | **Potent** (potions last longer) |
| Cook | **Camp Kitchen** (cook full meals at a campfire) | **Hearty** (food buffs last longer) |
| Relicwright | **Field Enchant** (enchant gear anywhere) | **Appraiser** (identify relics and whether they are safe as cores; no licensing step) *(wedge decided 2026-11-29)* |

**Keystones: a master keystone per craft** *(decided 2026-11-29; replaces the shared Specialist)*: each craft has its
own master keystone, **relic-locked** behind a master's relic earned at the end of that craft's questline. It unlocks the
craft's **legendary recipes** (legendary crafts are locked this way), so true masters are rare and worth trading with.

## Gathering wedge *(decided 2026-11-29)*

Regions: **Logging, Mining, Herbalism, Skinning, Fishing, Salvage, Farming** (crops in your warp-space home; pairs with Maelis). No keystone. Small nodes for yield and speed. Notables:
**Prospector** (nearby spots show on the compass), **Rare Find** (chance of a rarer material), **Pack Mule** (more
carry weight while gathering), **Careful Hands** (salvage keeps relic fragments intact). Gathering mastery by use
unlocks higher-tier spots (decided).

## Utility wedge: the paths *(all decided 2026-11-29)*

*(2026-11-29: Fogstalker and Sapper paths removed.)*

The eight working paths, updated to fit what has been decided since (freeholds dropped, magic rare, fast travel only
between cities, taming for mounts only):

| Path | Utility | Notables (examples) | Keystone |
| --- | --- | --- | --- |
| **Lanternbearer** | Pushes back the Fog round the group | **Wide Light**, **Long Burn** (oil lasts longer), **Fogward** (the group treats Fog as one density lower) | **Beacon** *(decided 2026-11-29)*: your lantern is a group lantern of one tier higher, but Fog creatures target you first |
| **Ironclad** *(decided 2026-11-29)* | The rig path: rig pilot nodes, designed when rigs are (a system for later). Not a starting pick until rigs exist | | |
| **Beastbinder** | Mounts (taming is for mounts only) | **Tamer** (tame faster), **Rider** (mount moves cost less), **Sure Footing** (mounts climb steeper) *(decided 2026-11-29)* | |
| **Warpwalker** | Warp craft (no new fast travel) | **Deep Pockets** (warp bag holds more), **Anchor** (a party respawn point in the wild, one at a time), **Reach Home** (open your warp space's storage briefly in the field) *(decided 2026-11-29)* | |
| **Engineer** *(was Tinker)* | Deploys inventions anywhere | Shares the Combat wedge's Engineer region (summons) | |
| **Technomancer** | One construct | Shares the Combat wedge's Technomancer region | |
| **Delver** *(decided 2026-11-29)* | Reads ruins, opens Breaches | **Old Tongue** (read Concord inscriptions), **Relic Sense** (relic fragments show on the compass), **Lockwork** (open Concord and Ford Wars doors), **Breach Sense** (Breaches show on the map), **Cartographer** (join map fragments into Breach maps; only Delvers can), **Breachbreaker** (open Breaches faster and more easily; Breaches, the Albion-style spawning dungeons, still need fleshing out) | |

Also in Utility: **Trader** nodes (lower listing fees and tax, the **vending stall** node; decided) and **Wayfarer**
nodes (swim, sprint, carry weight).

## Magic wedge

The gods' regions as drafted in mechanics-proposals.md (*Gods' magic*): a passive for each claimed god, then 5 to 8
nodes of quiet active moves and modifiers. Shut until claimed; Aldrath has none; Vael's is hidden until freed. Maelis's
freehold bonus is now a warp-space home bonus (decided 2026-11-29).

## Starting nodes (path and craft at creation)

Each pick grants one or two mechanic-changing nodes (decided):

| Pick | Starting node |
| --- | --- |
| Lanternbearer | Wide Light |
| Beastbinder | Tamer (and a T1 mount at Hollin's Cross) |
| Warpwalker | Deep Pockets |
| Engineer | Drone Bay (first summon). Would-be technomancers also start here *(decided 2026-11-29)*: the Mind's Fork opens after the first relic core quest |
| Delver | Old Tongue |
| Each craft | Its field-service notable at a weak rank |

## The Mind's Fork *(decided 2026-11-29)*

Engineers and technomancers branch from one **decision node**, the **Mind's Fork**. Taking one side locks the other.

- **Engineer side:** many small summons (drones, sentries, turrets). No construct.
- **Technomancer side:** one **construct**, powered by an appraised relic core (technomancy of the Claimed, see lore.md Magic).
  It acts almost like another player: it can gather, fight, and fill different roles in a party. It takes so much of the
  technomancer's mind that they cannot run any engineer summons.
- Everyone starts on the Engineer side; the fork opens after the **first relic core quest** (no Technomancer pick at creation).
- Switching sides uses the normal respec (the expensive respec NPC, design.md).
- The construct **takes a party slot** *(decided 2026-11-29)*: it counts as a party member, so it can be tuned close to a player's strength. Great for solo players and small groups.

## Relic locks *(decided 2026-11-29)*

The strongest nodes are **locked behind relics** from specific quests and quest dungeons: you can only take the node once
you own (or have fitted) the relic. Points alone are not enough.

- **Blink** dodge: needs a warp relic.
- **Advanced technomancy** (stronger constructs, bigger cores): needs a core from a quest dungeon.
- More to come: most keystones and some notables should get a relic lock, each tied to a quest.

## The back socket *(decided 2026-11-29)*

The first dungeon, reached by the first quest after claiming (just past the tutorial), rewards an installable **back socket**, a cybernetic port for back arms. It gives every new
player a reason to take the **Back Socket** node (fit and power a back arm) as one of their first nodes, and to fit
their first back arm.
