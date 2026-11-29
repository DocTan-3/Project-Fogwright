# Voxel characters: how they are made (handoff for the peoples)

The approved look is the stylized Hrimfolk man. Every other people starts from how he is built. Everything is on the
`voxel` branch.

## The approved character

- **Source:** `tools/voxel/make_stylized.py` writes `godot/assets/voxel/characters/hrim_stylized.vox`. Run it with
  `python3 tools/voxel/make_stylized.py`. The file opens in MagicaVoxel.
- **Gear samples:** `tools/voxel/make_gear_stylized.py` writes `godot/assets/voxel/gear/hrim_*.vox`: pauldrons, goggles,
  toolbelt, steam tank, and a cyberarm with its chest implant.
- **Test scenes:**
  - `godot/tests/voxel_style.tscn`: the character alone.
  - `godot/tests/voxel_gear.tscn`: three gear loadouts.
  - Run either with `godot --path godot --rendering-driver opengl3 res://tests/<name>.tscn -- out=<png prefix>`.

## Proportions (the user's references, approved)

- **Scale:** voxels are 2.5 cm (`Vox.FINE`). He is 64 voxels (1.6 m) tall, about 4.3 heads.
- **Head:** 14 wide, 13 deep and 15 tall, with bevelled edges.
- **Body:** a short, broad torso with no neck, 20 wide and tapering at the waist. Thick arms with bracers and big fists
  with a thumb. Short, thick legs and big boots with a turned cuff.
- **Shapes:** boxy, with bevelled vertical edges (`rbox()`). Flat colours, with one darker and one lighter tone per material.
- **Face:** drawn voxel by voxel from an ASCII map (`FACE` in `make_stylized.py`), not computed from shapes.
  - The nose, moustache and beard stand out from the face by one voxel.
  - The brows are separate tilted pieces.
- **New peoples:** each people or face is a new map plus a palette, and its proportions change within this style.

## Rules the importer applies (`godot/scripts/voxel/vox.gd`, `Vox.character()`)

- **Part names:** each body part is its own named model in the .vox file:
  - `head` and `torso`;
  - `arm_upper_l`, `arm_lower_l` and `hand_l`, with `_r` for the right;
  - `leg_upper_l`, `leg_lower_l` and `foot_l`, with `_r` for the right.
- **Pivots:** parts pivot at their joints by name, and lower limbs hang from upper ones.
- **Sides:** in MagicaVoxel, x = 0 is the character's right as seen from the front.
- **Gear:** `piece@part` rides on that part, for example `goggles@head` or `tank@torso`. A layer file whose parts take a
  body part's own name replaces that part, as the cyberarm does. One item can cover several parts and slots.
- **Tilts:** `name~x-8z12` gives a part off-grid degrees in game axes. It turns about the end nearest its parent's joint.
  This gives the references' living, off-grid look: the brows, the braid, the pauldrons and the belt tools.
- **Finer parts:** `part#2` is a part at half-size voxels.
- **Rest pose:** `Vox.REST` gives a relaxed stance: arms a little out, fists turned in, feet turned out, head tipped.

## Budget

- **Triangles:** a geared character is about 2,800–3,900 triangles after greedy meshing. Keep peoples in that range.

## The peoples and equipment (character-system branch)

- **Every people, both sexes:** `tools/voxel/make_character.py` writes `godot/assets/voxel/characters/peoples/`:
  `<people>_<sex>.vox` is the base body in its underwear (what the creator shows), `<people>_<sex>_clothes.vox` the
  starting clothes as a layer of replacement parts. The head is `head#2`, at 1.25 cm, carved and painted.
  `build(people, sex, dressed)` also records the body's measurements in `build.frame`.
- **Equipment:** `tools/voxel/make_equipment.py` fits every item to every body from those measurements and writes
  `godot/assets/voxel/gear/<item>/<people>_<sex>.vox` and `godot/data/equipment.json` (slots, layering order, what an
  item hides). `godot/scripts/voxel/equipment.gd` dresses a character: `Equipment.dress(people, sex, items)`.
- **Tests:** `godot/tests/voxel_peoples.tscn` (the lineup, face close-ups; `clothes=1` for the starting clothes) and
  `godot/tests/voxel_equipment.tscn` (every armour tier on five bodies).
- **Rules learnt:** keep colours within real reflectance (sRGB about 200 at most for pale skin); give the test sun a
  shadow bias or flat voxel faces show acne; carve faces with whole features (sockets, jaw, lips), since single-voxel
  steps read as creases.

## Not settled yet

- **Face presets (started):** `make_character.py` `FACE` lists the face options (eyes, spacing, nose, mouth, brows,
  scar, expression, hair, beard (None is clean-shaven), hair and eye colour) and `PRESETS` six faces per people and sex, for
  all eight peoples. Preset 0 is the base body's own face; presets 1 to 5 are written as head-only layers to
  `peoples/faces/<people>_<sex>_<k>.vox`, their names to `godot/data/faces.json`. A layer with a `head` replaces the
  base head and everything riding on it (`Vox.character`); `Equipment.dress(..., face)` puts it under any helm.
  `godot/tests/voxel_faces.tscn -- people=<people>` renders the presets. Sliders (height and bulk within each people's
  range, skin tone) are still to do.
- **Hair and beards are their own choices:** heads are always bald; each hair and beard style is a separate layer,
  `peoples/hair/<people>_<sex>_<style>.vox` and `peoples/beard/<people>_m_<style>.vox` (shaved and clean-shaven have
  none), shells grown one fine voxel out over the head plus the hanging pieces. Hair, beards and brows are written in
  key colours (`HAIR_KEYS`, `Vox.HAIR_KEYS`) and painted with the chosen colour when loaded. Layers replace by group
  (`group()` / `Vox.group()`: face, hair, beard). `Equipment.dress(..., look={hair, beard, hair_col})`, defaults from
  the face preset in `godot/data/faces.json` (which also lists each people's styles and hair colours). Hides match a
  piece name or `name*`. `godot/tests/voxel_hair.tscn -- people=<people>` shows every style and colour.
- **Wayfolk common iron set (weapons.md set 2):** `IRON` and `iron_shape()` in `make_equipment.py`, items `iron_<kind>`:
  sword, axe, mace, hammer, dagger, greatsword, greataxe, warhammer, spear, bow (one bow: short and long differ only in
  their damage to speed ratio), heavy crossbow, shield, tower shield. Cut by Doc Tan: buckler, hand crossbow (pistols cover
  it), halberd, glaive, wand and staff (no caster foci; magic is rare: runes, consumables, tools and relics). Blades thin to
  one-voxel edges and long points. Off-hand pieces (`weapon_off@hand_l`) ride the left hand; new
  stances `shield` and `bow` (off-hand stances win for the left arm). Carried: one-handers at the left hip, long ones
  across the back, the shield on the back, the tower shield on the back. `godot/tests/voxel_weapons.tscn` renders them
  drawn and carried with a ground check. Not yet: two-handers held in both hands (they use the one-hand grip), and sharing one weapon model across bodies (each weapon is still written per body, about 5 MB for the set).
- **Body sliders (the user's choice: scaled in the game, not regenerated):** `Vox.shape(root, height, bulk)`, each -1
  to 1: height stretches legs, torso and arms by up to 6%, bulk thickens or slims them by up to 12%. Heights above the
  ground scale too, so the feet stay down; the head keeps its size, gear riding on a part scales with it, weapons keep
  theirs. `Equipment.dress(..., face, height, bulk)` applies it. `godot/tests/voxel_bodies.tscn -- people=<people>`
  shows the slider corners bare and in heavy armour with a spear, and prints GROUND FAIL / FLOAT FAIL.
- **Each people looks its own (the user's rule):** `SIGNATURE` gives every people its brow style (Hrimfolk shaped and
  heavy, Ruadhan high arches, Aurelan level, Zarhim joined, Ilvari fine, Ferrin a bushy shelf, Penitent none) and marks
  (kohl, pointed ears, a high bridge, hollow eyes, rosy cheeks, freckles); `STYLES` its own hair and beards (Ruadhan
  manes and drooping moustaches, Aurelan topknots, bobs and goatees, Zarhim tails, Ilvari sleek, Ferrin forked beards,
  Penitent shorn). The Wayfolk are the plain ones, and that is their signature. Presets must use their people's styles
  (the generator asserts it).
- **Aurelans are eastern** (Doc Tan, 2026-11-29): a steam-engineering people with mixed East Asian cues, not one culture. Almond eyes (`almond` extra), straight nose, warm tan skin, black to dark brown hair (topknot, bob, bun, long, crop). Starter clothes: a black wrap jacket crossed left over right with a red lapel, red sash knotted at the left hip, wide trimmed sleeves (`wrap`/`trim` in PEOPLES). Refs: /mnt/project-files/voxel-kit/refs/ref_east_steam_*.jpg, ref_aurelan_warrior.jpg.
- **Animation:** none yet. Parts are rigid and pivot at joints, and animation adds to the rest pose (`get_meta("rest")`).
- **Metrics:** a 1.6 m stylized character, against the research's 1.8 m person and 2.4 m door. The current proposal is
  doors of about 2.2 × 1.4 m for the WoW camera.

## Handoff: where the character work stands

**Branches:** `character-system` (this work, branched from `voxel`); design decisions are on `main` (`docs/design.md`
Character pipeline and Equipment, `docs/weapons.md`). The paused Farhallow Skyrim-scale plan is on
`farhallow-skyrim-scale` (its game checker not yet run).

**Done**
- Generator for all eight peoples, both sexes (`make_character.py`): builds, colours, marks, carved 1.25 cm heads,
  women's proportions, base bodies in underwear plus a starting-clothes layer, body measurements in `build.frame`.
- Equipment as recipes fitted to every body (`make_equipment.py`, `godot/scripts/voxel/equipment.gd`,
  `godot/data/equipment.json`): five armour tiers, colossus arms and gauntlets (they are the weapon: they take both
  hands), automated back arms (welder's arm, scorpion tail, mist sprayer, twin pepperboxes), a basic common item in every slot.
- Farhallow tools (hatchet, fisher's spear, smith's hammer, the old blade, boat hook, cleaver, pitchfork) in hand and
  carried; two idle stances (weapons put away; drawn, by weapon class); polearms carried low with the haft through the
  fist and the wrist aiming it.
- Checks: `tests/voxel_equipment.tscn` prints `GROUND FAIL` for anything below the ground (clean now);
  `tests/voxel_polearm.tscn` for polearm grips; `tests/voxel_peoples.tscn` for the lineup and faces.

**Rendering here:** the test scenes need a display: start `Xvfb :99 -screen 0 2400x1000x24 &` and run Godot with
`DISPLAY=:99`. Godot rewrites `godot/project.godot` when run; restore it (`git checkout godot/project.godot`).

**Next, in the order discussed**
1. The character builder: about 6 face presets per people and sex (eyes, nose, mouth, brows, expression, marks) and
   sliders within each people's range.
2. The rest of the weapon list: the Wayfolk common iron set (every type), then fist weapons, harpoon and grapple guns,
   mechanical melee (epic and up).
3. Off-hand items (shields, tower shields) so the off hand has something to hold in the drawn stance.
4. Rebuild the approved Hrimfolk (`make_stylized.py`) from the generator; its skin is too bright for the game's light.
5. Later: trim triangles (the basics outfit is about 8,000; over budget, accepted for now); animate back arms (the
   importer needs pieces chained off other pieces); the design doc's slot table should say colossus pieces fill the
   hands (weapons.md already does).

### Bow at rest and ammunition (2026-11-28)

- A drawn bow at rest uses hold E (Doc Tan's side sketch): the left arm hangs straight and the bow lies level through the fist, running front to back beside the hip, its riser centred in the fist, the string on top and tilted in toward the leg. `Equipment.BOW_REF` and `bow_pose` hold it; `tests/bow_poses.tscn` renders holds side by side. The older holds (A-D, F-H, and "" for the low-across one) stay as options.
- **Ammunition slot** (`ammo`) on the belt, so a knapsack or anything else on the back can still be worn:
  - `quiver` (bows): a side quiver (Doc Tan's references). It hangs on two straps from the belt at the right hip, just outside the hanging arm, and slants from a wide studded mouth in front down to a narrow foot behind, with the arrows standing forward and up.
  - `bolt_case` (crossbows): a stiff iron-cornered box with its lid open and the bolts standing in a row.
  - `bullet_pouch` (guns): a cartridge box with a brass badge, a shot bag and a powder flask.

### Tiers (2026-11-28)

- **One version per tier first** (Doc Tan): five tiers, one per rarity step. T1 common is the Wayfolk iron set. T2 uncommon adds contrast trim and brass fittings. T3 rare adds tooled leather, rivets and small brass fittings. T4 epic adds working parts such as gauges, pipes and a glowing vial. T5 legendary glows; motion comes later. The item list doc tracks what exists.
- `TIERS` and `TIERED` in `make_equipment.py` set which types get tiers. Items are named `<type>_t2` .. `<type>_t5`, and `iron_<type>` stays as T1.
- **Axes and greataxes** are done too (`axe_tier`, `AXES`): flaring bits with a convex edge, a beard on the single axe, a back spike from T3; T2 brass langets, T3 iron-ringed dark haft and rivets, T4 a vial in the eye feeding a pipe to a gauge, T5 runes, eye and top crystals.
- **Maces** are done too (`blunt_tier`, `BLUNT`): flanges grow by tier (6, then 8 with a top spike, black round a potion core, gilt round an arc core with a crystal).
- **Hammers and warhammers** follow Doc Tan's T4 reference at every tier (`hammer_line`): a long double-faced head with vented ends, a strap round the middle and a bracket below. T1 iron, T2 steel with a brass strap and langets, T3 vents and an iron diamond bracket, T4 ivory with black vents, a copper strap inlaid teal, a gilt filigree bracket and a tasselled pommel, T5 gilt-edged with glowing vents, an outer wing and crystals.
- **Spears** (`spear_tier`): T2 steel leaf and brass socket, T3 longer leaf with a fuller, parrying wings and a butt spike, T4 black leaf, vial socket, pipe and gauge, T5 blued leaf with arc runes, gilt wings and a crystal butt.
- **Bows** (`bow_tier`): T2 a brass-fitted ash recurve, T3 a horn-bellied composite with ivory tips and an arrow shelf, T4 a compound bow on a black riser with brass cams, cables, a sight pin and a stabiliser, T5 a blued recurve with gilt inlay, arc runes, crystal tips and a glowing string.
- **Crossbows** (`crossbow_tier`): T2 a brass-fitted steel prod with a stirrup, T3 recurved prod, riveted stock, windlass and a loaded bolt, T4 a black skeleton stock with pulley wheels, cables, a steam cylinder, a gauge and a scope, T5 blued and gilt with a recurved gilt prod, crystal tips, a glowing string and bolt. Drawn, a crossbow is held level in both hands at the waist, pointing across to the left (stance `crossbow`, `Equipment._hold_crossbow`, after Doc Tan's references).
- **Pistols** (`pistol_shape`, all five tiers): T1 a scrap pipe pistol lashed to a block with a smouldering match, T2 a flintlock with walnut stock and brass furniture, T3 a six-barrel pepperbox, T4 a Ferrin steam pistol (finned barrel, copper tank, gauge, valve, vial), T5 an arcane pistol with a crystal cylinder and glowing runes. Bigger barrels (round, 5 voxels) and longer grips. Drawn, the grip runs through the fist and the muzzle points down at the ground (iron_shape turns the pistol frame for the hand); carried in a holster at the right hip. `tests/voxel_tiers` now also shoots a right-side view.
- **Rifles** (the one long gun; muskets were merged into it, since both are long-range single-target guns): T1 a cracked matchlock musket with a smouldering match and a mended butt, T2 a flintlock musket with brass furniture and a sling (both from `musket_shape`), then from `rifle_shape` T3 a Ferrin breech-loader with a steel receiver, loading lever and sling, T4 a Ferrin steam rifle with a copper coil, pressure bottle, gauge, long brass scope and folded bipod, T5 an arcane rifle with a crystal chamber, rune rail, crystal-lensed scope and muzzle crystal. Drawn across the body in both hands (stance `longgun`); `Equipment._reach_left` searches the left arm's shoulder and elbow angles so the left fist lands on the fore-stock; carried slung across the back.
- **Blunderbusses** (`blunderbuss_shape`, all five tiers): the short-range, heavy-hitting long gun, a short barrel flaring to a wide bell. T1 a scrap nail blunderbuss (wire-bound pipe, riveted bell with nails in the mouth, a match), T2 a flintlock with a brass bell, T3 an all-brass blunderbuss with engraving, a folding spring bayonet and a patch box, T4 a Ferrin steam scattergun (pressure bottle, finned barrel, gauge, valve, vent ports), T5 an arcane blunderbuss with a crystal breech, runes and gilt prongs round a glowing mouth. Held and carried like the rifle.
- **Power gauntlets** (`power_gauntlets`, all five tiers; items `iron_power_gauntlets`, `power_gauntlets_t2`..`t5`): the only fist weapon, worn on both hands (wrists, hands, main and off hand), replacing forearm and hand, each tier standing further out of the arm. The knuckle plate sits on the fist's striking end. T1 iron-splinted leather with an iron knuckle plate, T2 steel with a brass-trimmed piston down the outer forearm, T3 riveted steel lames, twin pistons, a wrist gauge and brass knuckle spikes, T4 a Ferrin steam gauntlet (copper boiler canister, pipes to the knuckles, glowing vents, a gauge), T5 an arcane gauntlet of blued plate in gilt frames with a crystal core, rune strips and glowing knuckle studs. Drawn in stance `fists` (both fists up in front, a loose guard); the same when carried.
- **Off hands** (all five tiers): shields (`shield_tier`) T2 a painted, quartered round shield with a steel rim, brass boss and stud ring, T3 a steel-faced heater shield with a riveted border, raised spine and ivory chevron, T4 a Ferrin steam shield (twisted iris plates, a copper boiler boss with a gauge, glowing radial vents), T5 an arcane blued shield with a gilt rim and rays, a rune ring and a crystal boss. Tower shields (`tower_tier`) T2 planks with steel bands, brass studs and a red stripe, T3 a riveted steel pavise with a peaked crown, vision slit and spiked foot, T4 a Ferrin steam pavise with copper side pipes, gauge, glowing vent slits and swept side wings, T5 an arcane wall of blued steel in gilt with a rune column and a crown crystal. The parrying dagger (`parry_tier`, items `iron_parrying_dagger`, `parrying_dagger_t2`..`t5`; held in the left hand, stance `parry`, sheathed at the right hip): T1 an iron main gauche with long straight quillons and a side ring, T2 steel with swept brass quillons and a shell guard, T3 a sword-breaker with a comb on its back edge and a knuckle bow, T4 a Ferrin trident dagger with sprung side blades, T5 an arcane dagger with a glowing fuller, a gilt sail guard and a crystal pommel.
- **Ammunition holders** (`ammo_tier`, T1-T3; items `quiver_t2`, `bolt_case_t3`, ...; render `tests/ammo_tiers.tscn`): built on the T1 pieces. Quiver T2 lighter leather with a red band and a steel-capped foot, T3 dark tooled leather with gilt studs, a fur-trimmed mouth, a gilt foot and a side pocket for a spare string. Bolt case T2 with steel bands and a brass tally plate, T3 plated in blackened steel with gilt rivets, a second rank of bolts and a cocking hook. Bullet pouch T2 with a second cartridge box, a steel-capped flask and a priming wire, T3 tooled black leather with a gilt badge and a bandolier of brass-capped cartridges along the belt.
- **Armour sets for the open tiers** (`armour_set`, `NEW_SETS`; sets `light_t3` .. `heavy_t5` in equipment.json; render `tests/armour_sets.tscn -- sets=... [people= sex=]`): mostly the older pieces recoloured (`rc`) for the tier's materials with the tier's parts added, plus new helms (`helm_shell`, `kettle_helm`, `sallet`, `leather_cap`), `half_mask`, `eye_goggles`, `studded`, `mail`, `chest_core` and `bracer_line`. Light T3 Ranger's tooled leathers (leather cowl and half mask, tooled jerkin, studded pads, long bracers), T4 Fogrunner's oilskins (respirator and goggles, black oilskin coat with a bandolier of vials, a gauge on the left bracer), T5 Shadeweave (blued hood with runes, coat with a glowing hem, rune wraps). Medium T1 Militia jack (leather cap, padded jack), T2 Studded leather (studded cap and jerkin, leather spaulders), T4 Mechanist's harness (goggles and mask, black brigandine with a glowing chest core, cogged steel pauldrons), T5 Runeguard brigandine (blued sallet, arcane core, blued pauldrons). Heavy T1 Scrap mail (kettle hat, mail shirt and sleeves, iron splints), T2 Steel half-plate (sallet, steel breastplate and arms without the pistons), T5 Arcane full plate (crowned blued helm, arcane core, glowing joints).
- Belt tools (consumables, two sockets at the front of the left hip: `<tool>` in `socket_1`, `<tool>_2` in `socket_2`; two types at a time, locked during a fight): `tonic_injector` (heal over time), `smelling_salts` (faster revive), `antidote_atomiser` (cleanse poison and Fog sickness in a cone), `smoke_bomb` (enemies lose track).
- Gathering tools (TOOLS, carried at the hip, drawn in the right fist): `hatchet`, `pickaxe` (ore), `sickle` (herbs), `skinning_knife` (hide); no fishing rod for now (Doc Tan). `warp_pouch` (slot `pouch`, right front hip): everyone's inventory, a leather satchel with a gate-shaped brass clasp and blue warp light leaking from its seams; items, and later mounts and exosuits, are drawn out of it in a blue warp flash.
- **Cybernetics are one of a kind** (Doc Tan, 2026-11-29): no tiers, each its own look and skill, chosen with Doc Tan one at a time. `harpoon_cannon` (right shoulder): the whaler's swivel gun, a squat iron barrel on a swivel yoke bolted to a shoulder plate out past the head, a barbed harpoon loaded, a rope drum with a brass crank on the shoulder blade, the rope run to the harpoon's eye, a harness across chest and back. Skill: harpoon a foe and reel it in; a big foe reels you to it instead. `grapple_bracer` (left wrist): the climber's claw bracer, riveted iron plates over the forearm with a padded cuff, a launch tube down the outer side with a folded three-claw hook at the wrist, a cable spool with a ratchet gear and crank, a trigger ring under the wrist. Skill: hook a ledge or beam and swing or climb to it; let go mid-swing to fling. Some cybernetics are cosmetic only (body-part skins, no skill). Render any item with `tests/item_views.tscn -- items=a,b [side=l]`.
  - `spyglass_eye` (right eye; skill: spot - zoom while aiming, mark a target for allies): socket plate, three-section brass telescope with a lens, focusing wheel, red marking lamp, cable to the ear.
  - Iron jaws with respirators (mouth, hide the beard; `cyber_jaw(style)`): `fog_filter_jaw` (purge: clear and resist poison, gas, Fog; twin copper canisters), `bellows_jaw` (war cry taunt; brass speaking horn, leather bellows), `furnace_jaw` (flame breath cone; vented fire grille, blue pilot light).
  - Skull plates with lens arrays (head, passive buffs, no skill; `skull_plate(style)`): `survey_crown` (accuracy; brass cap, lens band, ring track of lenses), `seers_lattice` (critical rate; ivory circlet, gilt lattice and crossing strips, arc brow lens), `surgeons_plate` (armour; iron over the right half of the scalp, stitched scar, temple lenses).
  - Hearts (take the chest armour slot, so no chest armour with them; a plate over the heart, follows the chest surface; `furnace_heart(style)`): `steam_heart` (vent: steam knockback; copper boiler, gauge, red-wheeled valves), `arc_heart` (second wind: survive a killing blow / rise from downed, long cooldown; caged arc crystal on blued plate), `ember_heart` (cosmetic; small brass plate, glowing core, pipes over the ribs).
  - Cyber legs (both legs, take the legs slot only and come with mechanical feet; boots or spring heels go on over them, layered after (order 0); `cyber_legs(style)`): `sprinter_legs` (dash; slim steel struts, coil spring and piston behind the knee), `stomper_legs` (quake ground slam; heavy plated iron, hydraulic shin rams, red hoses, wide feet), `strider_legs` (passive: faster run, no knockdown or slow; brass struts, gyroscope rings at the knees, clawed feet).
  - Spring heels (heels slot, ride on any foot: flesh, boots or cyber legs; `spring_heels(style)`): `jumpers_heels` (double jump; iron cage, open copper coil), `pouncers_heels` (charged jump, fall damage much reduced; tight steel spring, brass catch, ratchet), `featherfall_heels` (passive: no fall damage; brass, leather bellows damper, valve). Boots and sabatons hide the cyber legs' feet (`cyberfoot`) and shins (`cybershin`) where they cover them.
  - Automated back arms (back slot; they act on their own in a fight; `auto_arm(head)`, one mount + slim jointed arm over the left shoulder, finer voxels): `welders_arm` (mender: repairs your drones and sentries; torch with blue flame, sparks, visor, gas bottle and hose). Also `mist_sprayer_arm` (heals the most hurt ally), `douser_arm` (clears burning and poison), `cartridge_wheel_arm` (reloads guns), `bolt_crank_arm` (winds crossbows), `scorpion_tail` (stings and poisons the nearest enemy), `pepperbox_arm` (quick light shots at the nearest enemy); each has a `_right` copy on `back_arm_r`. The lantern arm was cut (players carry their lantern) and the old generic arms (claw, saw, bulwark, cannons) are retired.
  - Sides: every cyber arm has a mirrored `_left` copy (slots arm/wrist/hand per side) and every back arm a mirrored `_right` copy (slots back_arm_l / back_arm_r), via `mirrored(fn)`; two different arms of each kind can be worn. equipment.gd SLOT_SIDES makes pair slots (hands, wrists, arms, shoulders, eyes) clash with one-sided gear. `mist_sprayer_arm` (medic: heals the most hurt ally; copper nozzle, green mist, tonic bottle).
  - Cyber arms (cosmetic, right arm, still hold weapons; thinner than a flesh arm, openly mechanical): `veteran_iron_arm`, `clockwork_arm`, `ferrin_piston_arm`, `arcane_bone_arm` (`cyber_arm(style)`): shoulder socket, struts and piston, elbow drum, twin forearm rods, wrist collar, slim jointed fist. The upper arm and forearm base parts become two hidden voxels at their top corners (inside the socket housings) so the joints stay put; the hand keeps a small hidden core.
- **Swords, greatswords and daggers** are done (`blade_tier`, one design scaled to each blade by `BLADES`):
  - T2: bright steel with a brass guard whose tips sweep down, a brass-wired grip and a brass pommel.
  - T3: a broader blade with a wide fuller, a riveted guard with langets, a tooled grip and a wheel pommel.
  - T4: a blackened blade with a copper pipe up the fuller, fed by a glowing vial in the guard, plus a gauge and a valve pommel.
  - T5: blued steel with glowing runes down the fuller, gilt wings round an arcane crystal and a crystal pommel.
- `godot/tests/voxel_tiers.tscn -- type=sword` renders one type at every tier: drawn, close up, carried, and the weapons alone on a rack. It also runs the ground check.
- Glow is only colour so far. There is no emissive material yet.
