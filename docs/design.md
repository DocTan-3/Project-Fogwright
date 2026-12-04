# Fogwright — Game Design Document

2026-11-22 · @Dev Tan · aligned with the lore and core mechanics on 2026-11-28

## Direction change, 2026-12-04 *(read first)*

Doc Tan moved Fogwright to an **Albion-like** game. Where this section and older text below disagree, this section wins.

**Decided:**
- **Engine:** back to **three.js** in the browser (away from Godot).
- **Look:** **grim painted** low-poly: painted textures, a muted soot-and-rust palette, heavy shadow. It replaces the voxel look (the voxel sections below are kept for reference only).
- **Camera:** a **fixed angle**, zoom only, no rotation.
- **Characters:** "mid way" proportions (slightly big head, hands and gear). Customisation (face, hair, beard, body, gear) must stay clearly visible from the fixed camera.
- **Gear:** modular on the existing slot design; armour pieces **replace** the body region they cover.
- **Buildings:** code-built shells plus hand-made props; most are exterior-only, with interiors only where they matter. Dense tree lines hide the edges of scenes.
- **PC controls:** **right-click to move**; skills on hotkeys **1234567890 QWER ASDF ZXCV** and so on, starting with **QWER + 1234**.
- **Combat is the most important aspect:** skill shots, animations, red ground indicators, effects.
- **Belt tools:** two consumable sockets, locked during a fight.
- **Aiming** *(decided 2026-12-04)*: **both, per skill**. Most skills fire toward the mouse cursor (skill shots can miss; red ground indicators matter); a few (heals, buffs) snap to the ally or enemy under the cursor.
- **Targeting and casting** *(decided 2026-12-04)*: like Albion, **left-clicking an enemy targets it**, and **Space auto-attacks** the target when within range. Skills are **skill shots like Dota or LoL**: pressing the skill key shows its indicator, and **left-click confirms** the cast.
- **Defence keys** *(decided 2026-12-04)*: **dodge** is its own mappable skill, default **F**. **Block** is **D**; a **parry** is the same key, timed. Both are **quick cast**: pressing them dodges or blocks toward the cursor at once (no indicator step). The dodge forms and Guard nodes in the skill web still apply.
- **Progression** *(kept, 2026-12-04)*: character levels from all XP give skill web points, and Albion-style **mastery by use** per item line unlocks higher gear tiers.
- **Mobile controls** *(decided 2026-12-04)*: Albion mobile style: a left joystick moves, tap an enemy to target, an attack button, about 6 skill buttons dragged to aim (a quick tap casts at the target), dodge and block buttons, and the page switcher.

All of the open control questions from this change are now answered.


The dodge, block and parry stay (F and D), so the skill web's Guard and Movement nodes still apply.

## Overview

Fogwright is a lightweight, cross-platform co-op RPG where a small group of friends, chosen by fading gods, push back a magical Fog with inventions first and grace as a rare gift.

**Pitch:** In the year 312 of the Third Age, the gods are fading and a Fog made of godless magic creeps over the world. You escape the fall of your village, are claimed by a god, and with your friends retake the frontier, rediscover lost crafts and slowly uncover who is really draining the world. Every spell you cast feeds the Fog.

**Design pillars**

1.  **Build together, depend on each other.** Crafts are interlocking, so no player can do everything alone.

2.  **Find it, then make it.** Recipes for gear and machines come from ruins, trainers and experimenting, so exploring and crafting feed each other.

3.  **The world pushes back.** The Fog, surges, Breaches and the gods' Grace generate stories without a script.

4.  **Light enough to run anywhere.** A browser link works on PC, Mac, phone and tablet, with small downloads and modest hardware.

**Influences**

| Game            | What we take                                                        |
|-----------------|---------------------------------------------------------------------|
| Valheim         | Co-op survival, biomes that get harder with distance, base building |
| RimWorld        | Settlers with needs and moods, events that create stories           |
| Albion Online   | The build is the gear, skill mastery, randomized dungeons          |
| Ragnarok Online | A persistent shared world, social progression                       |
| Skyrim          | Open exploration, a landmark on the horizon to aim for              |

**Players:** 2 to 16 friends on one persistent server, which keeps running between sessions. Built for groups that play a few evenings a week, not for thousands of strangers. Co-op first; PvP is opt-in only (duels and arenas), and the server already decides all game state, so it can be added without a rewrite.

## Setting

The world is the broken continent of Erde in **312 TA**, the 312th year of the Third Age. The full history is in lore.md; in short:

- **Three ages.** The first-age empire, the Concord, ruled all of Erde under many gods until the gods' war broke it and Aldrath, head of the Gods, split the land apart. In the second age the gods banned magic for all but a few chosen, and endless wars bred the Fog. The Third Age began when Merrith, the kindest god, gave herself to the Fog to thin it.

- **The Fog.** Godless magic that pools, sours and remembers what it touches. It is thinnest near Aldrath's sealed city at the centre and thickest at the Sundering, the world's broken edge. It is the main threat and the reason the world is dangerous.

- **The land now.** Twelve fading gods each keep a small circle clear round their cities. Outside them, frontier villages called freeholds are falling one by one, and ruins of three ages are everywhere, full of relics.

- **The players.** Freefolk who survive the fall of Farhallow, guided by Merrith's thread to be claimed by a god. Everyone can fight and craft without magic; grace is a mysterious bonus.

- **The goal on the horizon.** Aumenor, the Concord's shattered capital, sunk in the Sundering. What happens there is still open.

**Tone:** high fantasy on the surface, grimdark underneath. The world first looks like a medieval high-tech high fantasy: grand cities around their gods, proud peoples, steam and brass progress, and chosen heroes guided by a kind goddess. The story then peels it back layer by layer to reveal a grimdark reality: a betrayer at the head of the Gods, gods fading and hiding, protectors devoured by the Fog. Visually the game starts bright and grand, and darkness creeps in as the story goes on. The land itself shows the gods' power: areas near the gods and their cities are colourful, tended and alive; toward the Fog at the world's boundaries, colour drains away and the land turns bleak, untamed and overgrown, more relic and ruin than civilization. As a god fades during the story, colour retreats from their lands. The world was once peaceful and is now forgotten: players piece its history together slowly from ruins, inscriptions, relics, the writings of lost peoples, and the warps nobody understands. The full history is in the lore document. The sky is a single procedural dome rather than image skyboxes: a moving sun, clouds, stars and moons, clear and blue near the gods and washed grey toward the Fog, ready for weather later (three moons, which are lore and sky only). Mounts, from horses to larger beasts, are planned, so roads and city streets are built wide for riders. Prototypes use placeholder buildings and props; each people's architectural style is important and will be designed in a later art pass, once the systems settle.

## Core loop

Each session, players head out from a city or their warp space, bring back resources and knowledge, and turn them into gear and inventions that let them reach farther.

**Session loop (30 to 90 minutes)**

1.  **Check in.** See what happened while you were away: Fog movement, events, the market, the gods' Grace.

2.  **Plan.** Decide as a group what to build or where to go.

3.  **Venture out.** Gather, scavenge ruins, hunt, push into the Fog edge, or dive into a Breach before it collapses.

4.  **Return.** Carry loot home before night or a storm rolls in.

5.  **Build and invent.** Combine parts into new machines, upgrade gear and the warp space, and spend new skill points.

6.  **Defend.** Hold off Fog surges at night with walls, turrets and traps.

**Long-term loop (weeks)**

- Move up through the tech eras, from rope and timber to arcane engines.

- Push the Fog back and build outposts linked by roads, then rail carts.

- Rediscover all six crafts.

- Follow the story's trail of clues toward the truth about Aldrath, and toward Aumenor.

The loop runs on distance: the farther from Aldrath's centre, the richer the loot and the thicker the Fog. One in-game day lasts **one hour** of real time, so a session usually sees one venture out and one night.

## The opening: the fall of Farhallow

The tutorial is the story. Players begin as freefolk in Farhallow, a village on the far coast outside any god's circle, on the evening the Fog takes it. Each beat teaches something without instructions on screen: a calm late afternoon (moving, the camera, talking, picking things up); the Fog rolling in at dusk as colour drains away (sprinting, danger); the first weapon, grabbed in the panic, picked up and equipped (picking up, the equipment screen, equipping); a Fog-warped animal (the first fight, with that weapon); a half-changed neighbour (the grimdark moment, once); a huge shape glimpsed tearing down the gate (running, never fighting); the escape through fires to the last ship (following others, using the surroundings); the crossing as the Fog thins and colour returns; and arrival at Hollin's Cross at dawn, with Aldrath's glow on the horizon, where the game opens. If the player falls, Merrith's touch lifts them up once: safety that is also the first sign they are chosen. It is built beat by beat, each polished before the next: the village at peace first, then the Fog's arrival, then movement and the first enemy, and so on.

## Crafts

Crafts are regions of the one skill tree. Each player grows into one or two, so a group of four covers most needs but still has to trade. Basic items (bandages, torches, a campfire) can be made anywhere; everything else needs a station (forge, workbench, loom).

**Nine crafts** *(decided 2026-11-29; full table in [crafting.md](crafting.md))*: **Smith** (melee weapons, tools, metal parts), **Gunwright** (guns, bows, crossbows, ammunition), **Leatherworker** (light and medium armour, quivers, packs, belts), **Armourer** (heavy armour, shields), **Tinkerer** (cybernetics; turrets, sentries and drones; mechanical mounts), **Shipwright** (boats for travel and cargo), **Alchemist** (potions, medicine, brews), **Cook** (food buffs, survival items, lamp oil) and **Relicwright** (relics, runes, warp bags, lanterns, trinkets, enchantments). Crafting blends WoW (crafts as professions) and Albion (mastery per item line, grown by crafting it); anyone can gather and craft T1, higher tiers need the craft's web region and mastery. **Rigs** are a special system for later.

**Progression:** crafts level up by doing the work. New techniques are unlocked by finding schematic fragments in ruins, so exploring and crafting feed each other.

**Solo or small groups:** NPC services in cities, and the global market, fill missing crafts, so two players are still viable.

### Combat

*(2026-12-04: action aim and the aiming below are OPEN again; see Direction change.)* Combat is **action aim** everywhere *(decided 2026-11-28)*: swings, shots and spells go where you aim, and hits are physical. There is no tab-target mode. Mobile controls follow Wild Rift and Mobile Legends.

- **Aiming:** on PC, WASD moves and the mouse aims a crosshair; left click attacks. On phones and tablets, the basic attack has a light auto-aim toward the enemy in front, and skills aim by press and drag with a ground indicator, released to cast (a quick tap casts straight ahead).

- **Skills:** each skill has a **cooldown** and costs from a pool (energy for skills, stamina for defence). Where skills come from is set out under *Moves, the bar and defence* below; the five in the prototype are placeholders for testing the controls, not designed skills.

- **Enemies:** levels rise with distance from camp, more spawn at night, and elites use telegraphed attacks marked on the ground.

- **Roles and threat:** tank, support and damage are soft roles that come from gear. Enemies keep a **threat** table, so a tank can hold them off the group *(decided)*.

- **Tanks** *(decided 2026-11-28)*: taunts force normal enemies onto the tank for a few seconds; bosses and elites only gain threat and resist repeated taunts. A tank lives on both a heavy-gear base (health, armour, resistances) and tank skills on cooldown (short walls, guards, damage cuts). **Protecting yourself and protecting others are different builds**: guarding an ally, intercepting hits and raising shield walls are their own nodes, placed close to the self-protection nodes in the web.

- **Support** *(decided 2026-11-28)*: there is **no healing weapon family**. Heals come from drones, sentries, back arms and tool-belt items, and **snap to the ally you aim near**; area heals are aimed circles. A skill node lets you **throw potions at allies**. Buffs, cleanses (poison, burn, Fog effects), shields and faster revives are each their own node clusters, and a support picks a mix.

- **Downed, not dead** *(decided)*: at 0 health a player falls and slowly bleeds out. Any ally can revive them by holding a button; supports with revive nodes do it faster. Bleeding out is death (gear durability loss).

- **No friendly fire:** attacks pass through party members and other players *(decided)*.

- **PvP is opt-in only:** duel requests and arena events. The open world stays safe *(decided)*.

- **Loot:** creatures drop Fog shards and gear by rarity (common, uncommon, rare, epic, and the one-of-a-kind legendaries in weapons.md), with item power and stats. Gear can be equipped or salvaged into shards.

- **Quests** *(decided 2026-11-28)*: each player has their **own story progress**, but big moments (freeing Vael, Grace shifts) happen **once for the whole server**. Side quests come from **marked quest givers** and town **notice boards**; most board jobs are simple, a few start long questlines. Chains lead outward, ending in dungeons and elites. Some quests offer **small choices** (a side or an outcome) that change rewards and standing, not the world. A few **optional daily** board jobs give a small bonus. The tracked quest shows a **mark on the top compass** and an area on the map.

- **Layout:** landscape only on phones and tablets. Building has its own mode with its own controls.

#### Moves, the bar and defence

Decided with the user; items marked *(proposal)* are still open.

- **Gear gives the skills** *(decided 2026-11-28)*: weapons, cybernetic implants and the tools on the belt each give active skills, for damage, support and tank builds alike. A weapon's moves depend on its rarity (weapons.md): a common weapon only attacks, and rarer ones add traits and active moves that suit their type, such as a gun with a dash-reload or a sword with a magic slash. Later, trinkets, relics and magic rings add more special moves. Armour gives none: it gives protection, stats and passives. Because the build is the gear, gear is what players trade (the player economy, later).

- **The skill tree gives movement and changes how moves work.** It does **both** *(decided)*: nodes unlock extra choices in each gear item's skill pool, and modify how those skills behave. Movement modifiers and the moves that come with them (dashing instead of a dodge roll, a leap, a slide) are skill-tree nodes. Most other nodes are modifiers rather than new buttons: reload while dashing, a wider slash, a second charge. Gear and the tree shape the same move, so two players with the same sword can fight differently. The tree also gives stats, armour proficiencies and the path moves.

- **No weapon switching** *(decided 2026-11-29)*: one weapon loadout in hand, no swap button or second weapon set; it would add buttons and raise the skill floor too much on mobile. Nodes never rely on swapping.
- **Every character has the basic verbs:** move, a basic attack, a dodge, a block and a parry. The dodge is a roll by default; skill-tree nodes can turn it into a dash or a blink.

- **Block and parry share one button.** Held, it blocks: damage is reduced (35% gets through). Pressed just before a hit lands (a fifth of a second), it parries: only 5% gets through and the attacker reels, but a parry drains three times the stamina of a block. Only melee weapons can parry; with any other weapon a timed press is a block. Blocking without the stamina for it breaks the guard and staggers. *(Numbers from the first playable, to tune.)*

- **Stamina and energy.** Stamina pays for defence (dodge, block, parry) and recovers quickly once no defence is used; energy pays for skills. *(decided 2026-11-28: two pools)*

- **Paths and gods' magic** add their own moves: a path's utility (Lanternbearers push back the Fog, Ironclads become cover) and, once claimed, the god's magic.

- **The bar** *(decided 2026-11-28)*: on PC a large bar (10 to 12 slots), with extra rows that can be added. On phones and tablets about six buttons arced around Attack, plus the page switcher to a second page of six. Dodge and block/parry have their own buttons beside Attack, outside the pages.

- **Energy:** one energy pool for everyone and a cooldown on each skill, plus one quirk per weapon family:
  - **Guns** hold one shot or a few and must reload (and the tree can make a reload part of a dash).
  - **Heavy melee** builds momentum while it keeps hitting, and loses it when it stops.
  - **Bows** reward a longer draw. There is **one bow** item: each bow sets its own damage-to-speed ratio, so there is no separate shortbow and longbow *(decided 2026-11-28)*.
  - **No caster weapons** *(decided 2026-11-28)*: staves and wands are removed, and halberds and glaives too. Mages are very rare. The magic most players can touch is in **runes, consumables, tools and relics**, never common fireballs; using it spends Fog shards and raises Fog pressure, as the lore says magic does. A god's chosen gain quiet god magic through the Magic wedge.

- **Defence: telegraphs, and the build decides.** Enemy attacks are telegraphed on the ground, coloured by kind, and each kind has a natural counter: dodge the unblockable, parry the undodgeable, step out of what is too wide for either. The kinds come from the animations we have (the Quaternius libraries; tools/assets/INVENTORY.md):

  | Kind | Animations | Natural counter |
  | --- | --- | --- |
  | Strike | jab, a single sword cut, the zombie scratch | anything: block, parry, dodge |
  | Combo | the sword combo, jab and cross | block or parry (it cannot be dodged) |
  | Heavy blow | the heavy combo, the hook | dodge (unblockable; it knocks you down) |
  | Charge | the sword dash, the shield dash | dodge or step aside (unblockable; it knocks you down) |
  | Shield bash | the shield strike | parry (it cannot be dodged; it stuns) |
  | Projectile | the overhand throw, a spell, a pistol shot | dodge, step aside or block (no parry) |
 Every defence works, but only for a character who builds toward it: perks change the rules, so with the right node an unblockable attack becomes blockable, or a dodge goes through what it normally cannot. Without those perks, a character answers each attack with its natural counter.

- **Perks that change the rules** (first set): iron guard (heavy blows and charges can be blocked), slip (a dodge also slips through combos and bashes), deflect (a melee parry also turns projectiles), steady guard (blocks cost less stamina), dash (the dodge becomes a dash), dash reload (a dodge reloads a gun).

- **PC keys** *(decided 2026-12-04, replaces the old WASD set)*: right-click moves; skills on 1234567890 QWER ASDF ZXCV, starting with QWER + 1234. Dodge F, block/parry D (quick cast toward the cursor); left-click an enemy to target, Space auto-attacks.

- **Open:** the numbers; how many moves each rarity gives; clips still missing (a bow draw, two-handed weapons, a parry of its own).

#### Summons and mounts *(decided 2026-11-28)*

- **Summons** come from gear and skills: drones, sentries and turrets that attack or support. They last until destroyed. The summon cap starts at **0** and skill nodes raise it, so summoners pick the class that has it or build toward it.
- **Taming is for mounts only**; there are no fighting pets. Some mounts are **built**, which needs deeper specialisation.
- **Mounts are for travel.** Personal skills are off in the saddle, but some mounts have their own special moves, like Albion. A mount has its own health: when it runs out you are dismounted and it goes on a cooldown.
- A mount is **equipped as an item** (a gear slot and weight, mounted after a short cast) and can be **traded or sold**.

### Skill tree, paths and gods

There are no classes. Every character can fight and craft completely without the Gods; who you are comes from where you grow in the skill tree. Players start as freefolk in Farhallow and arrive at Hollin's Cross after its fall.

**Levels** *(decided 2026-11-28)*: characters have levels with **no cap** (each comes slower), earned by **experience from everything you do** (fighting, gathering, crafting, quests, discovery), and each level gives **node points** for the one large skill tree; that is the progression. Horizontal progression (breadth of the tree, gear, gods' magic) stays worthwhile. **Mobility:** everyone has the basic moves (move, sprint, jump, swim, the dodge); advanced mobility (dash, leap, slide, climbing) comes from tree nodes.

| Layer       | What it gives                                                             | Where it comes from                 |
|-------------|---------------------------------------------------------------------------|-------------------------------------|
| Skills      | How you fight and craft: weapons, armour, inventions, trades              | The skill tree, earned by doing     |
| Paths       | Oaths you can swear, each with striking utility that changes how you play | Regions of the skill tree           |
| Gods' magic | A mysterious bonus that shapes both combat and crafting                   | Being claimed by a god              |
| Relics      | Reverse-engineered devices of old that any adventurer can use             | Found, bought or crafted, like gear |

**Paths** *(updated 2026-11-29, skill-web.md)*. Every character can enter every path; with no level cap, a character can eventually walk them all. Working names: Engineer, Technomancer (both through the Mind's Fork), Delver, Ironclad, Lanternbearer, Beastbinder, Warpwalker. Engineers deploy drones and sentries; Technomancers run one relic-cored construct; Delvers read ruins and open Breaches; Ironclads pilot rigs (later); Lanternbearers push back the Fog around their group; Beastbinders tame and ride mounts; Warpwalkers extend warp craft. (Fogstalker and Sapper removed.)

**Gods.** Being claimed by a god does not decide your role. It grants a **starting node** in that god's region of the skill tree, placed far from the other gods' regions; every player can eventually walk the tree to other gods' magic too *(decided 2026-11-28)*. Claiming also gives a seat in that god's city (a warp bind and favour), not a new home. Aldrath claims no one. Magic is mysterious and a bonus, not a tool for everyday use.

**Entering a path.** Each path begins with a starter quest. Paths carry no vows.

**Relics.**

- **Warp bag:** the inventory. Easily reproduced, so every adventurer has one. It holds a limited amount at first and grows as it is upgraded.

- **Warp bracelet:** found later; opens a personal warp space. This is where players build their homes and bases, invite friends, and later host guild members.

**Building in the open world.** Some open-world areas are buildable, for camps at dungeon entrances and outposts at the frontier. These are never permanent: regular world events, such as monsters attacking settlements or dungeon entrances leaking creatures, can kill everyone there and let the monsters destroy what players built. This keeps the world from filling with clutter and gives defending a camp real stakes. Anything a player wants to keep belongs in their warp space, which events cannot reach.

### The skill web *(decided 2026-11-28)*

- **Shape: one big web**, like Path of Exile's passive tree, joined with **Albion-style mastery** (below).
- **One centre for all.** Every character starts at the shared freefolk centre and grows outward. Nothing is truly locked; choices open footholds.
- **Starting nodes.** At creation a player picks **one path and one craft** (the old classes); each grants a node or two that change a mechanic, as a head start, not a lock.
- **Five wedges.** The web is cut into wedges running from the centre to the edge: **Combat, Crafting, Gathering, Utility** (the paths), and a separate **Magic** wedge holding the gods' regions.
- **The Magic wedge** stays shut until a god claims you. Claiming opens your god's foothold there, far from the other gods' regions, and from it you can walk to any other god's magic. Aldrath has no region; Vael's region is hidden until he is freed.
- **Node kinds:** **small** nodes (stats), **notables** (strong perks or moves) and rare **keystones** that change a rule (the dodge becomes a dash, blocks can stop heavy blows).
- **Every node you own is always active**; there are no loadout limits. **Exclusive nodes:** nodes that change the same mechanic (the dodge becoming a dash or a blink) exclude each other; taking one blocks the others until a respec.
- **Points:** each level gives node points; there is no level cap.
- **Mastery by use:** weapon, armour, gathering and craft lines also gain mastery as you use them, Albion-style. Any tier of gear can be equipped, but it works weaker below the mastery it needs, and mastery adds small bonuses to that line.
- **Respec:** at a dedicated respec NPC, and expensive.

- **One big tree.** Paths and crafts are regions of the tree. Nodes grant stats, armour proficiencies, movement moves, path moves and modifiers to the moves weapons give (see *Moves, the bar and defence*).

- **Hybrid builds.** Walking the tree toward a neighbouring craft unlocks its abilities and armor, so a Tinkerer can path into plate, or a Smith into gadgets.

- **Wear everything, eventually.** Enough points let any build use every armor tier. Balance is tuned later; this is the intent, not final numbers.

- **Respecs** are done at a dedicated respec NPC and are expensive (marks, never real money).

| Armor tier                                                               | Arrives in      | Crafts nearest to it        | Trade-offs                                              |
|--------------------------------------------------------------------------|-----------------|-----------------------------|---------------------------------------------------------|
| Light (cloth, leather, single mechanical pieces)                         | Rope and timber | All                         | Fast, quiet, low protection                             |
| Medium (reinforced leather, one mechanical arm or shoulder)              | Gear and water  | Warden, Tinkerer, Herbalist | Balanced; asymmetric builds start here                  |
| Heavy (brass and leather, powered back slot such as a jetpack or boiler) | Steam           | Smith, Warden               | Strong but needs fuel for powered parts                 |
| Plate (full metal shell, exposed mechanical joints)                      | Steam           | Smith                       | Highest armor, slow, loud, hot                          |
| Rig (a powered suit you climb into)                                      | Arcane engine   | Tinkerer (rigs: a special system for later) | An invention, not armor: its own body, fuel and repairs |

Armor tiers follow the tech eras, because brass suits and firearms need foundries and boilers the group builds first.

## Inventions and crafting *(decided 2026-11-28)*

Inventions are **normal recipes**: each machine (a crossbow turret, an automatic sawmill, a grappling hook) is its own recipe, like any weapon or armour. There are no part slots.

- **Learning recipes:** the basics are known from the start; better recipes come from schematics found in ruins, from trainers, and from experimenting at a station.
- **Making an item:** pick a recipe at a station, choose which materials fill it, and a short timer runs; several can be queued. Basics (bandages, torches, a campfire) can be made anywhere.
- **Materials:** one refining step: raw to refined (ore to ingot, hide to leather, log to plank), then refined into items.
- **Quality is fixed by the recipe:** the same recipe always makes the same item. Some recipes make higher-tier items, and **some legendary items can only be crafted**. Legendary recipes are locked behind each craft's relic-locked **master keystone** (skill-web.md; decided 2026-11-29).
- **Maker's name:** a crafted item shows who made it in its tooltip.
- **Repair and salvage:** Smiths repair durability (lost on death); unwanted gear salvages into some materials and Fog shards.
- **Stations:** cities have public forges, benches and looms for a small fee; players build their own in their warp space.
- **Cybernetic implants** are not worn when found or crafted: an NPC fits them, or a player with the fitting skill node.
- **Players can do NPCs' work:** some skill nodes let a player do what an NPC does (repairs, fitting implants and the like) out in the field, so players can run businesses for each other on trust.

### Tech eras

1.  **Rope and timber:** hand tools, palisades, snares, hand-cranked devices.

2.  **Gear and water:** waterwheels, cranes, crossbow turrets, the first conveyors.

3.  **Steam:** boilers, steam hammers, rail carts to outposts, diving suits for flooded ruins.

4.  **Arcane engine:** relic cores power the strongest machines, and every one draws the Fog toward where it runs.

## The Fog

The Fog is the world's pressure system: it grows with distance, time and magic use, and players push it back with machines and wardens.

**What feeds it**

- Distance from Aldrath and the gods: thinnest in Aldrath's heartland and around each god's city, thicker and more dangerous toward the far coasts and the Sundering at the world's edge. It weakens life itself there: poorer harvests, sicklier herds, harder winters.

- Night and storms: surges roll in and press against walls.

- Magic: each spell and running arcane engine adds to a Fog pressure value for the region, which raises surge strength and frequency.

**What it does**

- Corrupts animals into Fog-touched creatures, stronger and stranger the deeper you go.

- Takes people over years: the Greyed are NPCs and settlers, never players. Players have **no Fog exposure meter** *(decided 2026-11-28)*; instead, from density 3 up, a lantern of high enough tier is needed to enter at all, so better lanterns open the deeper Fog.

- Hides the map and blocks travel until cleared.

**How players fight it**

- Fog lanterns and warding pylons (inventions) hold clear zones around outposts and roads.

- Wardens can push the edge back during expeditions.

- Clearing a ruin's heart removes Fog from that region permanently, which is the main milestone of territory progress.

**Night and lanterns.** At night the Fog strengthens and monsters grow stronger, by an amount that depends on the region: mild near the gods' cities, brutal near the Sundering. Players need lanterns to feel safe. Every adventurer carries one; its light pushes the Fog back a little and weakens monsters inside it. Lanternbearers' lanterns light the whole group and reach farther. Lanterns burn lamp oil, which is easy to craft: a relic-made **rendering still** turns organic materials (fish, fat, meat, hide) into oil, so a hunt can refuel you in the wilds *(decided 2026-11-28)*. Lanterns upgrade by **tier only**: each tier is a new lantern you craft *(decided 2026-11-28)*.

**The compass** *(decided 2026-11-28)*: a Skyrim-style compass strip across the top of the screen shows directions, quest and place markers, and Merrith's thread as a gold mark toward the next claiming site.

**The choice it creates:** magic is a shortcut with a cost. A group can rush with runes and arcane engines, but its home will face much harder nights.

## World generation

Terrain and biomes are generated from a seed, but places, regions and cities are authored to fit the game's lore. The server stores the authored places plus what players change; clients generate the rest locally.

**Generated versus authored:** the generator supplies the ground: terrain shape, biomes, vegetation, rocks and minor ruins. Everything with a name is authored: regions, cities, landmarks, roads, ship routes and dungeons, placed and designed according to the lore. Authored places are laid onto the generated land, which is shaped around them (flattened for a city, carved for a river crossing, raised for a sea cliff).

- **Chunks.** The world is split into 32 × 32 tile chunks generated on demand as players approach. Every client generates the same chunk from the seed and chunk coordinates.

- **Terrain.** Layered noise for height, moisture and temperature produces biomes. Rivers trace downhill from mountains, which matters because waterwheels need them.

- **Biomes by region, danger by distance.** Each homeland has its own climate (see Geography): cold in the north, hot in the south, temperate in the east, volcanic in the west, forested in the west of the main continent. Danger and the Fog rise with distance from Aldrath: lowest in its heartland, rising toward each region's far coast, highest in the Sundering. Noise bends the bands so they feel natural.

- **Ruins.** Placed by a second seeded pass, built from room templates assembled by rules (towers, vaults, aqueduct segments, villas). Loot tables depend on biome and ruin type, and ruins respawn their lesser loot over time so the world doesn't run dry.

- **Settlers and encounters.** Survivor camps, traders and hostile groups are placed by seed but tracked by the server once players meet them.

- **Changes.** A placed wall, a felled tree, or a cleared ruin is stored as an edit against the generated chunk. The world on disk is the seed plus a list of edits per chunk.

**Determinism rule:** all generation uses a seeded random generator and integer or fixed-step math, never `Math.random()`, so every device produces exactly the same world.

**World size:** the **main continent alone is about 20 km across** *(decided 2026-11-28)*, similar to Valheim; the other homelands add their own land when they open. It is bounded by an impassable wall of Fog at the edge. Only the area around each player is ever built or simulated, so size does not cost performance. Because players can travel up to 10 km from the center, the client uses a floating origin, re-centring the world on the player every few kilometres, to avoid jitter from limited graphics precision.

### Cities

Cities must feel like cities: hundreds of buildings across 500 m to 1 km, not a village of twenty houses. Windhelm and Solitude are style references: dense, vertical, and built into dramatic geography.

- **The gods' cities:** Aldrath's outer city, by far the greatest city of the third age and the trade hub where all players meet, and each people's hometown, smaller and harder-pressed the farther it lies from Aldrath, each with its god and a warp at its heart: Hollin's Cross (the starter port), Skarvhold, Solmere, Ashforge, Qaraseth and Dun Brannoch (working names; see the lore). Launch can begin with Aldrath's outer city and one neighbouring domain, opening the others in later updates.

- **Ruined cities of the old empire:** huge, Fog-filled and half-collapsed exploration zones, with persistent dungeons under their towers.

- **The shattered capital:** the largest city, and the endgame.

**What makes them feel big:** districts with their own character (smiths' quarter, market, docks, temple, slums), buildings of three or four floors, towers, bridges and walkable walls, a skyline visible from far away, and crowds of traders, guards and townsfolk.

**How they stay light:**

| Technique                                   | Purpose                                                                                          |
|---------------------------------------------|--------------------------------------------------------------------------------------------------|
| Generated layout with hand-placed landmarks | Roads, plots and buildings from rules and a modular kit; gates, markets and keeps placed by hand |
| Modular buildings merged into single meshes | Hundreds of buildings at low draw cost                                                           |
| Distance levels of detail                   | Simplified distant buildings; the skyline still reads from kilometres away                       |
| Narrow streets and walls block the view     | Only a slice of the city is drawn at once                                                        |
| Interiors only where they matter            | Shops, inns, guild halls and quest locations open; most houses stay closed                       |
| Ambient crowds near the player only         | Background townsfolk are cheap; important NPCs are always simulated                              |

### Geography

The land must feel real at scale: mountains that feel like mountains, seas that feel like seas.

**World layout (follows the lore).** Continents and isles, like World of Warcraft's (the main continent about 20 km across, the others added later), with natural coastlines (old cliffs and chasms still show where Erde tore apart):

- **The main continent** holds Aldrath's heartland at its centre: the outer city, by far the biggest city, and Hollin's Cross, the starter port about 2.5 km south, where ship routes leave. The Redwold's forested hills (the Ruadhan) lie in its west, and Farhallow, the village where the game begins, on its far coast. Three godless **frontier regions** fill the rest *(decided 2026-11-28)*: **the Greying Coast** (fallen freeholds around Farhallow, the thickest Fog), **the Old Front** (a second-age battlefield between the heartland and the Redwold) and **Ostrevan** (a Concord city torn in two by the split of Erde, half on a cliff and half fallen into the chasm below, the big exploration zone with persistent dungeons). Working names.
- **Playable at launch** *(decided 2026-11-28)*: the main continent only. The other homelands open in later updates, reached by ship. Until then, each god is reached through a **shrine in its people's quarter of Aldrath**, where claiming trials end and the god's seat stands.
- **Fast travel** *(decided 2026-11-28)*: **warps between cities only** (Aldrath, Hollin's Cross, Dun Brannoch at launch). The frontier is reached by mount or on foot. Waystones in the wild are respawn points after death, not travel points; Hollin's chosen keep their Waystone recall as god magic.
- **Lantern roads** *(decided 2026-11-28)*: roads from the heartland into the frontier are lined with pusher lamps kept by the Vigil. On the road the Fog stays thin; off it, density rises. Dark stretches of lamps are events and board jobs.
- **The other homelands:** the Rimeholds on the northern continent (fjords, glaciers, high peaks, a mountain spine with Animari ruins), the Sere's deserts on the southern continent, the Aurelan Isles in the east and the volcanic Slag Isles in the west.
- **Life weakens with distance from Aldrath:** thinner harvests, sicklier herds, shorter seasons and thicker Fog toward the world's edge, so the hometowns are smaller and specialised, and food flows outward while ores, furs, timber, spices and relics flow inward. Each people fares differently (see the lore's table of hometowns).
- **The Sundering** lies beyond the outer coasts: no man's land where the Fog thickens into the wall at the world's edge. The Last Bastion faces it from the north, and the Forsaken landed on the southern continent's far coast.

A first sketch from the lore is in `docs/references/world-sketch-v2.png`; placements the lore marks as proposals are still open.

**Mountains**

- Peaks of roughly 500 to 800 m above the sea, in ranges with ridges, passes, cliffs and valleys.

- A snow line, colder nights and harsher weather with altitude.

- Steep slopes that take real effort, cliff paths, and inventions such as grappling hooks for climbing.

- Distant terrain drawn in simplified form so peaks stay on the horizon kilometres away.

**Oceans and seas**

- Rolling waves, colour shifting from shallows to deep water, shore foam and a true horizon.

- Storms, deep water that can drown you, and creatures beneath.

### Ships

Ships travel like the boats in World of Warcraft: they really sail.

- Scheduled ships sail real routes between ports in a few minutes, with the coast passing by.

- Players walk the deck, talk and fight on board; jumping overboard means swimming.

- The server sails the ship, so everyone aboard sees the same voyage.

- Player-built boats from the **Shipwright**, for travel and cargo; ship combat later *(decided 2026-11-29)*.

**Tech notes:** terrain detail by distance (near terrain detailed, far terrain simplified), an ocean surface with moving waves, and ships as moving platforms that carry players with them.

### Beyond the Fog (post-launch expansion)

Location expansions come after launch. The first priority is a playable game with a playable world. One planned expansion: past the Fog wall at the edge of the world lie endless generated Fog realms, fractured lands each built from a seed, for deep expeditions, rare materials and the pride of reaching far-out realms. The core island stays the authored heart of the game.

## Dungeons

The world has two kinds of dungeon: persistent dungeons fixed in the open world and shared by everyone, and Breaches that open temporarily and are private to the group that enters.

|               | Persistent dungeons                                                                                                 | Breaches                                       |
|---------------|---------------------------------------------------------------------------------------------------------------------|------------------------------------------------|
| Where         | Fixed places: under major ruins, the broken tower, old mines and vaults                                             | Open anywhere near heavy Fog, then vanish      |
| Layout        | Generated once from the world seed, then hand-tuned; the same for everyone                                          | Generated fresh from room templates every time |
| Who is inside | Shared: anyone on the server can enter, and groups can meet                                                         | Private instance for the group that entered    |
| What persists | Opened doors, levers, shortcuts, cleared floors (enemies return on a timer), outposts players build at the entrance | Nothing after it closes                        |
| Purpose       | Long-term goals, deep multi-floor delves, landmarks worth returning to                                              | Quick sessions, fresh loot, Fog pushback       |

### Persistent dungeons

- Each region has 1 to 3, placed by the world generator at its biggest ruins, so they become known landmarks for the group.

- Several floors deep, getting harder with depth. Deeper floors unlock with inventions (a crank lift, a diving suit for flooded levels).

- Progress is shared and permanent: a shortcut one player opens stays open for everyone, and the group can build a camp at a dungeon's mouth.

- Floors are cleared, then slowly retaken by the Fog: enemies and lesser loot return over a few days, while boss relics are one-time finds.

- The broken tower near camp is the first persistent dungeon and the natural tutorial.

**Scope:** these reuse the Breach room pieces and enemy set, plus saving dungeon state on the server. They belong in M4 alongside Breaches.

### Breaches

Breaches are temporary, generated dungeons that open in the overworld when the Fog swells, inspired by Albion Online's randomized dungeons.

The overworld stays persistent and shared. Breaches are private instances for the group that enters, generated fresh each time and reset afterward, so loot never runs out.

| Feature  | How it works                                                                                                                                                |
|----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Spawning | Breaches open near Fog-heavy areas and stay open for a few hours of real time or until cleared. A lookout skill or relic reveals them on the map.     |
| Tiers *(decided 2026-11-29)* | **T1 to T5**, matching gear tiers and Fog density: a T4 Breach opens in Fog density 4 and needs a lantern that can enter it. Deeper Fog, higher tiers, better relics. |
| Layout *(lore decided 2026-11-29)* | Breaches are **Fog memories** of places from every age (Concord archive, Ford Wars trench, Animari machine hall, drowned chapel, fallen freehold): hand-made room templates per theme stitched together by rules, ending in a boss chamber |
| Size *(decided 2026-11-29)* | One kind of Breach that **scales to who enters** (1 to 6 players): enemy health, numbers and loot scale with the group |
| Run length *(decided 2026-11-29)* | Grows with tier: about 10 minutes at T1 up to about 40 at T5 |
| Enemies *(decided 2026-11-29)* | **Echoes** (Fog shapes of the people and machines of the remembered place: trench soldiers, archive wardens, Animari machines) mixed with Fog creatures. The boss is the memory's strongest echo. |
| Story Breaches *(decided 2026-11-29)* | Some old-world retellings are authored, fixed **story Breaches** tied to the main story (no timer or collapse); other retellings use other forms. |
| Maps *(decided 2026-11-29)* | Map fragments drop in Breaches and ruins; only **Delvers** can join them into a **Breach map** (a skill web node), which opens a Breach of its tier where you choose. Maps are tradeable. |
| Entry *(decided 2026-11-29)* | Most Breaches open on their own and anyone can enter. Some are **sealed**: a Delver (skill web) or a costly key opens them, with better loot. **Breach maps** open one where you choose. |
| Collapse *(decided 2026-11-29)* | When the timer runs out the Breach collapses: anyone inside is thrown out at the entrance and keeps everything, but an unopened boss chest is lost. |
| Rewards *(decided 2026-11-29)* | Mainly **relics, relic cores, rare crafting materials and Breach maps**; gear comes mostly from crafting. A few **Fog-warped weapons** (Breach-only, about T3) drop too, each with its own Fog-themed skill and no drawback. |

**Fogwright twists**

- Casting magic inside a Breach raises its danger live, so the magic-versus-machines choice matters underground too.

- Inventions open alternate routes: a grappling hook reaches a high ledge, and a crank lift raises a flooded gate.

- Clearing a gold Breach pushes the Fog back in that region for a while, so dungeons feed overworld progress.

- Co-op at launch. PvP is opt-in only (duels and arenas); rival scavenger NPCs give Breaches their rivals.

**Scope:** an entrance spawn system, a room-stitching generator, instance servers, groups and a starting set of 15 to 25 room templates. Room templates are small layouts of code-built pieces, so download size barely changes.

## Economy and trade *(decided 2026-11-28)*

- One coin, the mark. One **global market**: listings are world-wide and slowly spread to other cities. Local stock
  is bought instantly; stock from elsewhere is imported and takes time.
- Posting costs a **listing fee**; sales pay a **tax**.
- **NPC merchants** sell their own, weaker stock at supply-and-demand prices. Always available, often dearer;
  late-game player crafts beat them by far.
- **Regional prices** follow local supply (food cheap near Aldrath, raw goods cheap where they come from).
- Goods have weight and the warp limit grows over time, so early bulk goods travel by cart, mount or ship.
- Players trade face to face through a **trade window**. A later skill node gives a **vending stall**: one per
  player, trading districts only, keeps selling a few hours after logout.

## Survival and homes

Survival is detailed enough to create stories but simple enough to read at a glance on a phone.

**Player needs** *(decided 2026-11-28)*: none to maintain. There are no hunger, warmth or rest meters; **food gives timed buffs** (more health, stamina, regen).

**Health:** one health bar, no wounds per body part. Bleeds, burns and stuns are short combat effects. Health comes back by slow natural regen, which food speeds up a lot.

**Death:** you keep everything you carry and wake at your god's seat or the last waystone you prayed at. Your **equipped gear loses durability**, repaired by Smiths. A hardcore server option makes death permanent for that character.

**Inventory:** a grid of stacking slots with a weight limit, held in the warp bag; upgrades add slots and weight. **Gathering** spots (trees, ore, herbs) are shared by everyone and respawn on a timer. **Loot** is free for all: whoever picks a drop up first keeps it.

**Homes:** each player's home, storage, trophies and own stations live in their **warp space**, which nothing can reach. Its size and weight limit grow over time.

**Freeholds, settlers and the event director: dropped for now** *(decided 2026-11-28)*. There is no shared player base out in the world. Freeholds stay in the lore as the frontier villages that are falling to the Fog (and as ruins and quest places), but players do not own or build them. Settlers with traits and moods, and the event director that attacked a base, are parked with them; the Fog, surges and Breaches still challenge players out in the world. They can come back later as a guild feature.

## Art and audio

The look is simple low-poly 3D, built mostly in code, so buildings feel grand and worn gear shows on the character while the game stays light. Prototype 1 ([Fogwright Prototype](https://claude.ai/artifact/UdQogHruyFvnyrzd4UwbkK)) shows the style.

**Visual style**

- An angled third-person camera that players can rotate and zoom; walls fade when they block the view.

- Flat-shaded low-poly models. Terrain, trees, rocks and ruins are generated from palettes and shape rules, not modeled one by one.

- Characters are shaped from two shared base bodies and dressed by the equipment system, so gear fits and moves seamlessly on every people (see Character pipeline and Equipment). The world stays generated in code.

- Inventions are drawn by assembling their parts in 3D, so a new combination needs no new art.

- Buildings use grid snapping with fixed floor heights, so multi-floor halls and towers are possible without free-placement complexity.

- Muted natural colors. The Fog is real distance fog that thickens and turns violet farther from camp, and is the main source of atmosphere.

- Day and night lighting with warm lantern and forge light, which helps sell cities and camps as safe places.

### Architecture

Architecture is diverse because of each people's culture and its level of technology. The reference set shows the range: chunky, hand-painted timber houses with overhanging upper floors, curved slate or clay-tile roofs, crooked chimneys and lanterns; workshops with boilers, copper pipes, gears and cranes bolted onto their sides; tall stacked buildings that grow upward with towers, balconies and tanks; steep A-frame halls with carved, riveted beams; and, in the greatest cities, glass-and-iron arcades on dark, rain-slick streets.

| People               | Style direction (proposal)                                                                                                                                                                                                                                                                              |
|----------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Wayfolk | Timber-framed houses, jettied upper floors, tiled roofs, flower boxes; small boilers and pipes added on |
| Aurelans *(decided 2026-11-29)* | Eastern steam: tiered halls with curved, layered tiled roofs and upturned eaves, red-lacquered posts and balconies, paper lanterns, brass boilers and copper stacks on the roofs, pipes along the eaves                                                                                                                                                                                                 |
| Hrimfolk             | Steep A-frame longhalls of dark timber with carved, riveted beams, horn and antler ornaments                                                                                                                                                                                                            |
| Ferrin               | Stone and iron, heavy and squat, furnaces, chimneys, gears and pipework everywhere                                                                                                                                                                                                                      |
| Zarhim               | Sandstone with flat roofs, arches, awnings and courtyards                                                                                                                                                                                                                                               |
| Ruadhan              | Round timber halls and hill forts woven into the forest                                                                                                                                                                                                                                                 |
| Ilvari               | Elegant, glass-and-brass workshops with blue accents and arcane machinery                                                                                                                                                                                                                               |
| Aldrath's outer city | Western European castle walls, round towers and gatehouse; urban Victorian housing (brick and stone rowhouses, bay windows, steep or mansard roofs, chimneys, wrought-iron balconies); medieval cobblestone streets; very light steampunk accents such as gas lamps, clocks, the odd pipe or steam vent |

Technology level shows on the buildings: frontier villages are mostly timber and stone with a few machines; great cities are layered with pipes, boilers, cranes and glass. The current prototype uses painted facades per style as placeholders; full modular building kits come in the art pass.

**Your direction for the cities:** Western European castles for the walls, a more urban Victorian style for the housing, medieval stone streets, and only very light steampunk imagery. The walls read as far older than the city that grew inside them.

### Voxel buildings and interiors

*(Superseded 2026-12-04 by the grim painted three.js look; kept for reference.)*

These were chosen on 2026-11-28 for the voxel art direction, which is on the `voxel` branch. For voxel art they supersede the
person and door metrics in `docs/research/skyrim-scenes.md` (a 1.8 m person, 1.2 x 2.4 m doors). The realistic bodies keep theirs.

**Interiors (chosen): Skyrim-level, under a mixed plan.**

- Ground-level buildings are true-size and seamless in the open world: you open the door and walk in, with no loading screen.
- Spaces bigger than their shell (deep cellars, delves, great halls) go below ground, or behind a gate into their own instance.
- The Farhallow prologue is a private instance, because the Fog takes the village for every new player. Afterwards the ruin is
  part of the open world.
- Indoors the camera's zoom is capped to the room, and the upper floors and roof are cut away while you are under them.
- Doors remember whether they are open. Furniture is fixed for now.

**Sizes (chosen), for the 1.6 m stylized people and the WoW-style camera:**

| Metric | Size | In 10 cm voxels |
| --- | --- | --- |
| Building module (wall bay, floor tile) | 2 x 2 m | 20 x 20 |
| Standard door | 2.2 m tall x 1.4 m wide (some doors are larger: gates, halls, barns) | 22 x 14 |
| Wall thickness | 0.3 m | 3 |
| Window, sill to head | 0.9 to 1.9 m | 10 tall |
| Storey, houses and upper floors | 3.0 m floor to floor | 30 |
| Storey, inn taprooms and halls | 4.4 m floor to floor (22 even stair risers) | 44 |
| Stair | 0.2 m rise, 0.3 m tread, 1.4 m wide | 2 x 3, 14 wide |
| Narrowest path or corridor | 1.6 m | 16 |
| Plinth over the ground | 0.5 m (one ground-kit step) | 5 |

**The building kit.** Fogwright's own voxel pieces, generated as `.vox` files by a script, are assembled on the 2 m grid
and merged into one mesh per material per floor, with box collision. A building stays under about 25,000 triangles and
8 draw calls, with at most 2 lights per room, so a browser build can still draw a whole village. The inn (the Gull &
Lantern, 16 x 12 m) is built first, as the test of walking in with the camera. The plan is
[Fogwright voxel building kit: plan (inn first)](https://claude.ai/artifact/SCRmEZaBvNDowucFbip9Rt).

### Character pipeline

*(Superseded 2026-12-04 by the grim painted three.js look; kept for reference.)*

Characters are voxel models in the approved stylized look: a big head, a short broad body with no neck, thick arms
with big fists, short sturdy legs, flat colours with a darker and a lighter tone. Every character, player or NPC, is
generated from its people, its sex and its sliders, so any item fits any character and nothing clips or floats.
The handoff details are in `docs/voxel-characters.md` on the voxel branches.

- **Voxels:** 2.5 cm for the body and gear; the head is a finer part at 1.25 cm, the same size with four times the
  detail on the face. Each body part is its own named model (head, torso, upper and lower arms, hands, upper and lower
  legs, feet), pivoting at its joint; animation adds to a relaxed rest pose.
- **Generated, not modelled:** `tools/voxel/make_character.py` builds every people and both sexes from a few numbers
  (leg, torso and arm lengths, torso width and depth, limb thickness), so builds differ in bulk as well as height. All
  of them fit the standard door (about 2.2 x 1.4 m): the Hrimfolk tallest at 1.6 m, the Ferrin short and the broadest.
- **Women:** narrower shoulders, full hips, a defined waist, a bust, slimmer arms, smaller hands and feet, narrower
  heads with a softer jaw and lashes, and legs as long as the men's.
- **Faces carved and painted:** eyes with lid, iris, pupil and catch-light set in sockets under the brow; a shaped nose
  with nostrils; lips and mouth corners. Expressions (stern, grim, calm, a smile) come from the brows' tilt and the
  mouth's corners. Marks are voxels too: Hrimfolk knotwork, Ilvari ink, Ferrin soot and burns, Penitent scars.
- **Colours:** within real reflectance (pale skin no brighter than about 60%), so nothing flares under the sun.
- **Base body in underwear:** the base body wears undyed wool drawers (and a breast band for women) with bare feet,
  as the creator shows it, every mark visible. The starting clothes are a layer, like any equipment.
- **Budget:** about 2,600 to 4,200 triangles for a dressed character and 4,000 to 7,000 in full armour, after merging
  same-coloured faces; one material for everything (vertex colours).

### Equipment

Equipment works like World of Warcraft's: every piece shows on the character, some is painted onto the body and some is built around it, and a fixed layering order makes pieces from different sets combine cleanly. A character wears two layers: a **wardrobe** of everyday clothes that is only for looks, and **gear** over it that carries the stats. The more special slots unlock as you progress.

**Wardrobe (looks only).** Shirt, lower (trousers, breeches, skirts and layered skirts), socks (stockings, leg warmers) and shoes. Wardrobe pieces are collected: crafted, bought, found and given as quest rewards. A character with no gear still looks dressed in their own everyday clothes, and an NPC's wardrobe gives them character while their gear shows their job. Earrings are wardrobe too.

**Gear slots (stats)**

| Slot | Item types | Available |
| --- | --- | --- |
| Head | Hats, hoods, caps, helmets | From the start |
| Eyes | Goggles, monocles, visors, eyepatches | From the start |
| Mouth | Respirators, Fog masks, scarves, pipes | From the start |
| Shoulders (left and right) | Pads, pauldrons, vial-pauldrons; an item is a pair or a single side, and two different singles can be mixed | Unlocked with progress |
| Arms (left and right) | Armguards, armbands, tool sleeves | From the start |
| Chest | Waistcoats, corsets, jerkins, gambesons, mail, brigandines | From the start |
| Coat | Long coats, greatcoats, trench coats, robes, tabards | From the start |
| Wrists | Bracers | From the start |
| Hands | Gloves, gauntlets | From the start |
| Waist | Belts, tool belts, belt stacks, sashes; each belt has sockets (hips and back) for pouches, tools, weapons and, later, relics | From the start; sockets unlock with progress |
| Legs | Light (reinforced trousers, chaps) to heavy (greaves, plate legs, armoured skirts) | From the start |
| Feet | Boots; they replace wardrobe shoes | From the start |
| Ammunition *(decided 2026-11-28)* | Quivers for bows, bolt quivers for crossbows, bullet pouches for guns; worn at the **back of the belt**, so back items can still be worn | From the start |
| Back | Utility items: jetpack, boiler, glider frame, canister pack, Fog lantern, packs, cloaks, back arms | Skill-gated: what you can wear depends on your skills |
| Trinkets | Two rings and a necklace; not shown on the character for now | From the start |
| Main and off hand | Weapons and tools, held or carried on the body | From the start |
| Rig | A powered suit you climb into; it replaces the body rather than being worn | Arcane engine era |

**Items that fill more than one slot**, like a two-handed weapon taking both hands:

- **Heavy armour and plate** are split like WoW's: a chest piece and a legs piece. The chest piece fills chest and coat; plate covers the wardrobe completely. Heavy chests come in versions with a built-in tabard or coat skirt, since nothing goes over them. Plate skirts and tassets come from the legs piece or from a belt (a war belt with tassets), as WoW's belts and leggings carry the hip plates.
- **Robes** sit in the coat slot and hide the legs; the legs slot still counts for stats.
- **Full helms** fill head, eyes and mouth and are the strongest (as in Ragnarok Online); others fill head and eyes, or head alone.
- **Mechanical arms** always come as a pair: they fill the shoulders, arms, wrists and hands on both sides and replace the gloves. Whether one arm or both look mechanical is a cosmetic choice of the item. The heaviest, the colossus arms, go over any chest piece (see *How it's made*).
- **The canister gauntlet** fills hands and wrists. **A cowl mantle** fills head and shoulders.

**Covering and layering.** Each gear item either *replaces* what is under it (reinforced trousers take the wardrobe lower's place, boots take the shoes, heavy armour takes the shirt) or *overlays* it (chaps, greaves and tassets go over trousers or a skirt; waistcoats and corsets over the shirt). The order from the inside out is fixed: skin, wardrobe, chest, coat, belt, shoulders, back. A slot blocked by another item shows greyed out, linked to the item that blocks it. Robes and long coats drop the boot tops beneath them, and headgear removes the hair it covers.

**Straps and beards.** Harnesses, cross straps and bandoliers are not items: they appear only as part of a piece of armour, as cosmetic detail. Beards and braids show over the chest only with select gear (open collars, some breastplates); other gear covers them, and a full helm covers the beard completely.

**Weapons on the body.** Weapons are carried where it makes sense for the weapon: daggers at the hip, boot or small of the back; one-handed swords, axes, maces and hammers at the hip; pistols in a thigh or hip holster; two-handed weapons, polearms and bows across the back; rifles and crossbows slung from the shoulder; shields on the back or forearm. Hip weapons hang from the belt's sockets. When a back utility item takes the back, two-handers move to a hip sling or clip onto the item if it has mounts (a jetpack with rifle clips), and casters keep their staff in hand.

**Rarity shows on the item.** Common gear is plain cloth and simple stitching; uncommon adds contrast trim and brass buttons; rare adds tooled leather, rivets and small brass fittings; epic adds working parts (gauges, small pipes, faintly glowing vials); legendary glows and moves.

**Sets and makers.** Each craft has its own set look for now, with unique set looks later:

| Craft | Silhouette | Materials and details | Signature piece |
| --- | --- | --- | --- |
| Tinkerer | Waistcoat, rolled sleeves, tool belt | Brass fittings, goggles, small gauges, coloured glass | Canister gauntlet or canister pack |
| Millwright | Sturdy work clothes, apron, heavy gloves | Canvas, rope, wooden toggles, cogs as buttons | Rope coil on the shoulder, toolbox on the back |
| Smith | Leather apron, a short sleeve, heavy boots | Scorched leather, rivets, chain | One big gauntlet, a hammer on the belt |
| Relicwright | Long coat or robe, high collar | Dark wool, etched symbols, glowing relic cores | Vial-pauldrons with tubes to the back |
| Herbalist | Layered skirt or wrap, satchels, rolled sleeves | Linen, dried herbs, glass phials, cork | A belt stack of pouches and jars |
| Warden | Trench or hooded coat, cape | Waxed leather, fur trim, buckled straps | A lantern on the belt, a cowl mantle |

Crafted items show who made them by name in the tooltip *(decided 2026-11-28)*, and each craft has its own finishing style (a Tinkerer's boots get brass eyelets, a Smith's get iron toe caps). There are no items limited to one people for now.

**Later:** dyes as items, restyling gear to look like other gear (transmog), and Fog wear on clothing.

**How it's made (voxels)**

*(Superseded 2026-12-04 by the grim painted three.js look; kept for reference.)*

- **Items are recipes, not models.** Each item is a short program (`tools/voxel/make_equipment.py`) that reads a
  body's measurements (shoulders, waist, hips, limb boxes, the head's box) and builds itself to fit it. One item fits
  every people and both sexes, the Ferrin's short limbs and the Ilvari's long ones alike. It is written per body as a
  layer file.
- **Covering pieces replace the body part under them**, the way WoW swaps body sections for armour-shaped ones
  (its geosets): a breastplate replaces the torso, boots the feet and shins, gauntlets the hands. Nothing is left
  underneath to poke through.
- **Rigid pieces ride a part:** pauldrons on the upper arms, a helm or goggles on the head, a boiler or a lantern on
  the torso. They move with it.
- **A fixed order from the inside out** decides which layer wins where two would take the same part: the body, the
  wardrobe, legs and feet, chest, coat, arms, belt, shoulders, back, head, eyes and mouth, then a rig.
- **Items hide what they cover:** a full helm hides the hair and the hanging beard and braid; a hood tucks the hair in.
- **Slots are checked:** two items may not take the same slot. `godot/scripts/voxel/equipment.gd` dresses a character
  from `data/equipment.json` (each item's slots, order and what it hides) and refuses a clash.

**The armour tiers as built** (`godot/tests/voxel_equipment.tscn` shows each on five very different bodies):

| Tier | Set | Pieces |
| --- | --- | --- |
| Light | Warden's leathers | A hood and capelet, a laced jerkin with a fur collar, bracers, tall boots, a belt with a pouch and a lantern |
| Medium | Tinkerer's brigandine | Goggles, a riveted brigandine, one mechanical pauldron with a cog (asymmetric), the canister gauntlet, a tool belt |
| Heavy | Steamwright's brass | A respirator, a brass cuirass with a pressure gauge, pauldrons on fur with a gauge and a pipe, a boiler with a glowing firebox and a chimney, greaves with glowing knee cores, work gloves |
| Plate | Ironclad | A full helm with an eye slit and a crest, a ridged breastplate with a fauld, plate arms with exposed pistons, gauntlets, plate legs with tassets, sabatons |
| Rig | Arcane engine rig | An exosuit you climb into: it replaces the body with its frame and lifts the pilot 25 cm; a glowing arcane core, an engine with exhaust stacks, a roll cage, clamp hands; still inside the door (at most 2.0 x 1.25 m) |

**Back arms.** A mechanical arm worn in the back slot, mounted on a pack or on an iron spine down the back. It rises
over the left shoulder, high above the head, and arcs forward, its joints cogs with glowing cores, so the weapon hand
stays free. It gives one action of its own, like any back item: a **utility** arm grabs, carries and repairs at arm's
length (a claw, here holding a potion); a **combat** arm strikes alongside your weapon (a guarded saw), or, at its
largest, two arms spread from a tall mast and each fires a triple-barrelled cannon; a **defence** arm swings a
shield before your chest so your hands stay on the weapon, two-handers included. Two-handers then hang at the hip,
as with any back item.

**Colossus gauntlets** are the colossus arms from the elbow down only: huge plated forearms and fists in blued steel
and brass, a glowing gem at the wrist, filling the wrist and hand slots and leaving the upper arms and sleeves seen.

**Mechanical arms over any tier.** The heaviest cybernetics are arms, not suits: the colossus arms (huge bronze arms
with domed shoulders, a round port, red hoses, corrugated cables to the neck and brass-capped fists hanging low) fill
the shoulder, arm, wrist and hand slots and go over anything, even light leathers or a uniform coat. The contrast of a
light outfit with the heaviest arms is a look we want.

**Visual language:** big forms (helmets, shoulder plates, tanks, boilers) are built; rivets, seams and wear are voxels of a darker or lighter tone. Glowing accents (furnace cores, gauges, lenses) mark powered gear and read clearly at a distance. Each armour tier gets a clearly different silhouette, from a slim coat to a full plate shell.

**NPCs.** Not every NPC needs full detail, but every one needs personality.

| Tier | Who | Detail |
| --- | --- | --- |
| Hero | Players, named and quest NPCs | The full system, unique pieces, detailed faces |
| Townsfolk | Guards, merchants, smiths, innkeepers | Outfits generated from their people, trade and wealth, plus one signature item |
| Crowd | Background passers-by | Painted outfits, at most one built piece, a cheaper body at a distance |

Clothes carry personality: wealth shows in fabric, trim and jewellery; tidiness in wear, dirt and patches; trade in aprons, tools and uniforms; and each people has its own style palette (Hrimfolk furs and lacing, Aurelan layered robes and sashes over brass-buckled work gear, Ferrin leather aprons and brass, Zarhim layered wraps, Ilvari fitted coats over blue ink, Ruadhan cloaks and woven patterns, Wayfolk a mix of everything). A signature item, such as a red scarf, a pipe or a mended hat, keeps faces in the crowd memorable.

**The NPC system.** Every townsperson is generated from a seed, so a crowd costs nothing to store and the same person returns the same way:

- **Who:** a people, a sex, a height and build within that people's range, their colouring, and a name in their people's own sound (Norse for the Hrimfolk, Persian for the Zarhim, Gaelic for the Ruadhan, and so on).
- **Trade:** one of twelve so far (city watch, smith, merchant, farmer, porter, sailor, noble, priest, scholar, innkeeper, beggar, hunter). A trade sets the outfit choices for each slot, the belt and what hangs from it, and a range of wealth, wear and dirt.
- **Their people's style:** each people swaps in its own pieces and colours (Ferrin aprons, Zarhim wraps and head wraps, Hrimfolk fur, Ilvari coats, Ruadhan plaid). The city watch wears Aldrath's red and gold.
- **Wealth:** poorer folk wear hessian and worn linen with patches, frayed hems and dirt; the rich wear velvet and jacquard.
- **A signature item:** a hat (sometimes feathered), a scarf, an earring or a walking stick, so faces in a crowd stay memorable.
- **Temperament:** cheerful, gruff, nervous, proud, weary, curious, stern or dreamy. It sets their posture, how often and how far they glance about, the tilt of their head, how they sway and how fast they walk, and the lines they say.

**Colours, not textures.** Every voxel carries one colour from a small palette, baked into the mesh: there is no texture sheet. Rarity, dyes and wear are palette swaps and patterns of voxels; recolouring a tunic is swapping one entry.

**References:** the armour reference set covers all five tiers. Designs are original, inspired by the references, never copies of another artist's work.

**Audio**

- Sound effects generated in code with the Web Audio API (hammering, gears, crossbow twang, footsteps).

- Ambient layers by biome, plus a low drone that rises when the Fog is close.

- A few short music tracks as compressed files, streamed after load so they don't slow startup.

**Readability rules:** every interactable object has a distinct silhouette, and the game must be playable on a 6-inch phone screen.

## Tech plan

The game is a web app first, wrapped for desktop and mobile stores later, with a target under 10 MB to install and smooth on a mid-range phone.

**Client**

- TypeScript, rendering with three.js (WebGL, about 170 KB compressed). No game engine and no physics engine; collision uses simple shapes against the terrain height.

- Runs in any modern browser. It is installable as a Progressive Web App (PWA) for an app-like icon and offline asset caching.

- Wrapped with Tauri for Windows, Mac and Linux (installers of a few MB, using the system's web view) and Capacitor for iOS and Android.

- Input works with mouse and keyboard, touch (virtual stick, drag to look, pinch to zoom), and gamepad.

- Phone performance: low poly counts, Fog to limit draw distance, chunk streaming, and a quality setting.

- Simple 3D is estimated to add about 30 to 50% development time over 2D, almost all of it in building, art and animation.

**Server**

- Node.js or Bun with WebSockets, one process per world, authoritative over all game state.

- Breaches run as separate short-lived instances, started when a group enters and shut down after everyone leaves.

- SQLite for persistence: the world seed, chunk edits, players and invention discoveries. Breaches store nothing after they close.

- Shared TypeScript code between client and server for world generation and game rules.

- Hosting: a \$5 to \$10 per month VPS per server for one group. Friends can also self-host.

**Netcode**

- The server simulates at 20 ticks per second and sends only what changed nearby.

- Clients predict their own movement and smoothly interpolate everyone else.

- The world itself is never sent; only chunk edits and entity state are.

**Size and performance budgets**

| Item                                        | Budget        |
|---------------------------------------------|---------------|
| First load in the browser (code + core art) | Under 3 MB    |
| Desktop installer (Tauri)                   | Under 10 MB   |
| Mobile app (Capacitor)                      | Under 25 MB   |
| Network per player while playing            | Under 10 KB/s |
| Frame rate on a mid-range phone             | 60 fps        |
| Players per server                          | 16            |

## Milestones

The first playable build (M1) is two friends building a shelter together in a generated world over the internet; everything after it is layered on top.

*[Diagram: roadmap · 5 milestones and their gates. It lives in the online doc and does not export to Markdown.]*

Each milestone ends with a gate the group plays, and the next one only starts once that gate feels right. Prototype v0.2 now covers M0 and the single-player half of M1: harvesting, crafting, grid building and day-night survival, saved as edits on the seed. Next is the multiplayer server.

**M1 first playable: in scope**

- Seeded, chunked world with three biomes (meadow, forest, marsh) and rivers

- 2 to 8 players connect by link, see and chat with each other

- Walk, chop trees, mine rocks, carry resources

- Place and remove walls, floors and a campfire

- Everything saved on the server and still there next session

- Mouse and keyboard only

**Out of scope until later:** combat, the Fog, crafts, inventions, settlers, dungeons, hand-made characters, touch controls and store builds.

## Open questions and risks

**Open questions**

- Is Fogwright the name, or a working title?

- Does grid-based building feel good on a phone in 3D? Prototype 2 answers this.

- Write the world lore: regions, cities, factions and history, which the authored places are built from.


- When do firearms arrive: with steam, or only with arcane engines?

- Can a character be in several worlds or servers, or is each world self-contained?

- Should magic be fully playable as a main path, or mostly a risky late-game tool?

- A separate private repository for the game, since this one holds Valheim files and must stay private.

**Risks**

| Risk               | Why it matters                                               | Mitigation                                                                |
|--------------------|--------------------------------------------------------------|---------------------------------------------------------------------------|
| Scope creep        | Six crafts, the Fog and inventions add up to a lot           | Ship each milestone as something playable, cut features before polish     |
| Generated sameness | Noise-based worlds get repetitive                            | Hand-authored ruin rooms and landmarks mixed into generation              |
| Netcode feel       | Laggy movement ruins combat                                  | Client-side prediction from M1, tested over real internet early           |
| Touch controls     | Building and inventing UIs are hard on phones                | Design UI for touch from M2, not as a late port                           |
| Offline simulation | Players may come back to bad news                            | Offline mode never destroys or kills, only creates news and small changes |
| Hosting and ops    | Someone has to run the server                                | One-command self-host plus a cheap VPS guide                              |
