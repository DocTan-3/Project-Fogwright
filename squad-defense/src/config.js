// All tunable game data in one place. Distances are in tiles, times in ticks (TICK_RATE per second).
// Placeholder names only: no setting or lore yet.

export const TICK_RATE = 20;
export const STRIKE_LEAD = 12; // ticks a strike shell is visible falling (0.6 s) before it hits
export const JET_STRIKES = ['napalm', 'ironfall', 'hailfall']; // Air Wing runs: the GS-1 flies past first, then the ordnance drops
export const JET_DROP = 18; // ticks the jet's own bomb takes to fall (it is released from higher up, so it falls longer)
export const JET_LEAD = 30; // ticks from the jet entering the view to the first hit (the jet is over the target STRIKE_LEAD ticks before it)
export const leadOf = (id) => (JET_STRIKES.includes(id) ? JET_LEAD : STRIKE_LEAD);
export const sec = (s) => Math.round(s * TICK_RATE);

// Mission-start landing: every soldier (bots too) drops in a personal pod. All times in ticks; the sim holds
// the soldier (no input, untargetable) until readyAt, so every client sees the same thing from the state alone.
export const POD_DROP = {
  lead: sec(0.5), fall: sec(1.4), hatch: sec(0.8), step: sec(0.7), // first pod starts after lead; falls; hatch opens; soldier steps out
  gap: sec(0.25), maxSpread: sec(1.5), // pods come down one after another, never more than maxSpread apart in total
  spacing: 3.4, reach: 10, noise: 14, // min tile distance between pods, search radius, tiles bugs hear a landing from
};

export const RULES = {
  mapW: 48,
  mapH: 36,
  defaultPlayerCap: 12, // long-term target; 20 is the stretch goal
  maxPlayerCap: 20,
  squadSize: 4, // milestone 1: one human + three bots
  waves: 8,
  prepTicks: sec(20),
  intermissionTicks: sec(10),
  playerHp: 100,
  botTurn: 0.14, // radians per tick a bot can swing its aim (about 160 degrees a second)
  playerSpeed: 3.2, // tiles per second (was 4.2; heavy kit, Doc 2026-12-08)
  // stamina: hold run (Shift) to sprint; running and exertion drain it, resting refills it
  stamina: 100,
  runSpeedMult: 1.4, // sprint 4.5 tiles/s (was 6.7)
  runDrain: 32, // per second while running
  staminaRegen: 20, // per second
  staminaRegenDelay: sec(0.8), // rest this long after exertion before it refills
  exhaustedUntil: 30, // after hitting 0, cannot run again until back to this
  exertion: { throw: 15, place: 10 },
  playerRadius: 0.35,
  auraRadius: 3.5, // healing aura reach (Lifeline notables, nano-heart)
  // death: a downed player waits, then drops back in by spending one squad reinforcement
  reinforceDelay: sec(5), // old auto drop-in, no longer used
  downTime: sec(15), // a downed player can be revived this long
  gibOverkill: 1.5, // a hit that takes HP below -150% of max HP gibs the player: no body, no revive
  reviveHold: sec(3), reviveRange: 1.8, reviveHp: 0.3,
  // reinforcement beacon -> drop pod from orbit
  pod: { flight: sec(0.8), lock: sec(3), warn: sec(2), radius: 2, dmg: 500, ap: 5, noise: 40, range: 16 },
  reinforcements: (players) => players + 2,
  reinforceWaveBonus: 1, // reinforcements regained per wave cleared
  // extraction: after the last wave, hold the landing zone until the dropship arrives
  extractTicks: sec(40),
  extractRadius: 2.5,
  extractTrickle: sec(1.6), // one bug per this many ticks per 4 players during extraction
  // friendly fire multipliers (1 = full damage); sentries never hit players
  friendlyFire: { bullets: 1, explosions: 1 },
  baseHp: 1200,
  baseHalf: 1.5, // base is a 3x3 block
};

// ---- Scrap: mission loot, picked up, dropped on death, banked on extraction ---------------------------------
// Scrap is not spent in the field. Players pick it up from caches on the map and from elites,
// bosses and nests; a player who goes down drops what they carry; only scrap carried onto the
// dropship is banked. Banked scrap is spent between missions (leveling and the ship hub, later).
// Mission loot: scrap plus the R&D resources. Picked up, dropped when you go down, banked on extraction.
// Data packs (Doc, 2026-12-07): one kind per R&D division, found as optional pickups in missions and banked like resources.
export const PACK_DIVS = ['medical', 'engineers', 'shock', 'marksman', 'explosives', 'air'];
export const packKey = (div) => `pk_${div}`;
export const LOOT_TYPES = ['scrap', 'bio', 'alloy', 'data', ...PACK_DIVS.map(packKey)];
export const zeroLoot = () => Object.fromEntries(LOOT_TYPES.map((k) => [k, 0]));
export const PACKS = { perMission: [2, 3, 4, 5, 6], opPerMission: [3, 4, 5, 6, 7], pickupAmount: 1 }; // by difficulty 1 to 5
export const LOOT = {
  alloyCacheShare: 0.25, // share of map caches that hold alloy instead of scrap (half the amount)
  nest: { bio: 8 }, boss: { bio: 20 }, // on top of SCRAP.dropOnKill
  objective: { sample: { bio: 20 }, nests: { bio: 10 }, uplink: { data: 12 }, terminal: { data: 12 } },
  wall: { alloy: 2 }, tank: { alloy: 3 },
};
export const SCRAP = {
  pickupRadius: 1.0,
  opCaches: 12, opCacheAmount: [8, 20], // operations: caches scattered over the map
  defenseCaches: 5, defenseCacheAmount: [5, 12],
  objectiveBonus: 25, // a cache left at each completed objective
  dropOnKill: { elite: 4, boss: 25, structure: 10 },
};

// Difficulty scales with headcount (bots count, since they fill every empty slot).
export function headcountScale(players) {
  const n = Math.max(1, players);
  return {
    // bug count grows a bit faster than squad size: since bots got careful about friendly fire,
    // big squads focus fire well and need more pressure. Tuned with tools/balance.mjs
    // up to 8 a bit faster than headcount; past 8 slower again, since bosses also multiply
    budget: n <= 4 ? n / 4 : n <= 8 ? (n / 4) * (1 + 0.05 * (n - 4)) : 2.4 * (n / 8) ** 0.7,
    enemyHp: 1 + 0.02 * Math.max(0, n - 4), // a little tougher in big lobbies
    baseHp: (n / 4) ** 0.75, // more defenders, but not proportionally more base
  };
}

// ---- Weapons -------------------------------------------------------------
// dmg per pellet, rate = ticks between shots, mag, reserve (infinite for sidearms),
// reload ticks, range tiles, speed tiles/s, spread (sideways drift per tile), pellets,
// pierce (extra enemies a shot passes through), splash radius. ap: armor penetration, 1 light,
// 2 medium, 3 heavy, 4 anti-tank (see ARMOR below).
// view: [range in tiles, cosine of the cone's half-angle]: the active weapon sets your view cone
// (long and narrow for rifles, short and wide for close weapons). Cosines keep trig out of the sim.
export const WEAPONS = {
  // Primaries ---------------------------------------------------------------------------------
  assault_rifle: { code: 'AR98', nick: 'Vanguard', name: 'AR98 Vanguard', type: 'ar', noise: 14, bullet: 'M', tags: [], ap: 2, view: [15, 0.866], dmg: 15, rate: 3, mag: 30, reserve: 210, reload: sec(1.8), range: 14, speed: 40, spread: 0.04, pellets: 1, pierce: 0, splash: 0 },
  carbine: { code: 'AR54', nick: 'Garrison', name: 'AR54 Garrison', type: 'ar', noise: 13, bullet: 'M', tags: [], ap: 2, view: [15, 0.866], dmg: 16, rate: 3, mag: 30, reserve: 180, reload: sec(1.6), range: 13, speed: 40, spread: 0.05, pellets: 1, pierce: 0, splash: 0 },
  ar_compact: { code: 'AR31', nick: 'Sparrow', name: 'AR31 Sparrow', type: 'ar', noise: 9, bullet: 'S', tags: [], ap: 1, view: [13, 0.866], dmg: 12, rate: 3, mag: 25, reserve: 150, reload: sec(1.4), range: 12, speed: 38, spread: 0.05, pellets: 1, pierce: 0, splash: 0 }, // 450 RPM approved; the 20 Hz tick gives 400
  smg: { code: 'SMG15', nick: 'Trencher', name: 'SMG15 Trencher', type: 'smg', noise: 10, bullet: 'S', tags: [], ap: 1, view: [10, 0.707], dmg: 10, rate: 2, mag: 40, reserve: 240, reload: sec(1.6), range: 10, speed: 36, spread: 0.08, pellets: 1, pierce: 0, splash: 0 },
  smg_quiet: { code: 'SMG9', nick: 'Whisper', name: 'SMG9 Whisper', type: 'smg', noise: 4, bullet: 'S', tags: [], ap: 1, view: [9, 0.707], dmg: 8, rate: 2, mag: 40, reserve: 200, reload: sec(1.6), range: 9, speed: 34, spread: 0.07, pellets: 1, pierce: 0, splash: 0 }, // 550 RPM approved; the tick gives 600
  shotgun: { code: 'SG12', nick: 'Scattergun', name: 'SG12 Scattergun', type: 'shotgun', noise: 20, bullet: 'S', tags: [], ap: 1, view: [9, 0.643], dmg: 13, rate: 14, mag: 8, reserve: 64, reload: sec(0.5), roundReload: sec(0.5), range: 7, speed: 32, spread: 0.22, pellets: 8, pierce: 0, splash: 0 },
  breaching_shotgun: { code: 'SG8', nick: 'Doorkicker', name: 'SG8 Doorkicker', type: 'shotgun', noise: 20, bullet: 'S', tags: [], ap: 3, view: [8, 0.643], dmg: 16, rate: 18, mag: 2, reserve: 30, reload: sec(0.75), roundReload: sec(0.75), range: 5, speed: 30, spread: 0.3, pellets: 9, pierce: 0, splash: 0 },
  lmg: { code: 'LMG20', nick: 'Warhorse', name: 'LMG20 Warhorse', type: 'lmg', noise: 22, bullet: 'M', tags: [], ap: 2, view: [14, 0.866], dmg: 13, rate: 2, mag: 100, reserve: 300, reload: sec(4), range: 13, speed: 38, spread: 0.08, pellets: 1, pierce: 0, splash: 0 },
  flamer: { code: 'SP5', nick: 'Cinder', name: 'SP5 Cinder', type: 'spray', noise: 12, bullet: '', tags: ['incendiary'], ap: 3, view: [8, 0.574], dmg: 5, rate: 1, mag: 120, reserve: 360, reload: sec(3), range: 4.5, speed: 12, spread: 0.2, pellets: 2, pierce: 3, splash: 0 },
  battle_rifle: { code: 'MR31', nick: 'Lancer', name: 'MR31 Lancer', type: 'marksman', noise: 16, bullet: 'M', tags: [], ap: 2, view: [18, 0.906], dmg: 32, rate: 6, mag: 20, reserve: 140, reload: sec(2), range: 16, speed: 44, spread: 0.02, pellets: 1, pierce: 0, splash: 0 },
  marksman_rifle: { code: 'MR44', nick: 'Longview', name: 'MR44 Longview', type: 'marksman', noise: 18, bullet: 'L', tags: [], ap: 3, view: [22, 0.966], dmg: 48, rate: 8, mag: 15, reserve: 90, reload: sec(2), range: 20, speed: 55, spread: 0.01, pellets: 1, pierce: 0, splash: 0 },
  sniper: { code: 'MR90', nick: 'Farsight', name: 'MR90 Farsight', type: 'marksman', noise: 24, bullet: 'L', tags: ['piercing'], bolt: true, ap: 3, view: [28, 0.985], dmg: 100, rate: 30, mag: 5, reserve: 30, reload: sec(2.6), range: 30, speed: 70, spread: 0.005, pellets: 1, pierce: 1, splash: 0 },
  // Melee (no ammo): a swing hits every bug in the arc in front of you. Type `melee` takes its slot from the weapon.
  hammer: { code: 'HM90', nick: 'Pounder', name: 'HM90 Pounder', type: 'melee', slot: 'primary', hands: 2, noise: 16, bullet: '', tags: ['plate-breaker'], melee: { range: 2, cos: 0.5, stagger: sec(0.5) }, ap: 4, view: [8, 0.574], dmg: 90, rate: 30, mag: 1, reserve: 0, infinite: true, reload: 1, range: 2, speed: 1, spread: 0, pellets: 1, pierce: 0, splash: 0 },
  // Secondaries -------------------------------------------------------------------------------
  sidearm: { code: 'PS12', nick: 'Plainsman', name: 'PS12 Plainsman', type: 'pistol', hands: 1, noise: 12, bullet: 'M', tags: [], ap: 1, view: [12, 0.819], dmg: 18, rate: 5, mag: 12, reserve: 0, infinite: true, reload: sec(1.2), range: 12, speed: 38, spread: 0.03, pellets: 1, pierce: 0, splash: 0 },
  magnum: { code: 'RV50', nick: 'Marshal', name: 'RV50 Marshal', type: 'pistol', hands: 1, noise: 16, bullet: 'L', tags: [], ap: 3, view: [14, 0.906], dmg: 50, rate: 12, mag: 6, reserve: 0, infinite: true, reload: sec(2), range: 14, speed: 44, spread: 0.01, pellets: 1, pierce: 0, splash: 0 },
  machine_pistol: { code: 'PS22', nick: 'Hornet', name: 'PS22 Hornet', type: 'pistol', hands: 1, noise: 9, bullet: 'S', tags: [], ap: 1, view: [10, 0.707], dmg: 9, rate: 2, mag: 25, reserve: 0, infinite: true, reload: sec(1.5), range: 10, speed: 36, spread: 0.1, pellets: 1, pierce: 0, splash: 0 },
  syringe: { code: 'PS18', nick: 'Syringe', name: 'PS18 Syringe', type: 'pistol', hands: 1, noise: 3, bullet: 'S', tags: ['heals'], healDart: { heal: 20, perTarget: 100, window: sec(10) }, ap: 1, view: [11, 0.819], dmg: 14, rate: 7, mag: 15, reserve: 60, reload: sec(1.2), range: 11, speed: 36, spread: 0.03, pellets: 1, pierce: 0, splash: 0 }, // heals teammates 20/dart: see sim healDart
  kestrel: { code: 'PS30', nick: 'Kestrel', name: 'PS30 Kestrel', type: 'pistol', hands: 1, noise: 11, bullet: 'S', tags: [], burst: 3, ap: 2, view: [13, 0.819], dmg: 12, rate: 13, burstGap: 1, mag: 18, reserve: 72, reload: sec(1.4), range: 13, speed: 38, spread: 0.03, pellets: 1, pierce: 0, splash: 0 },
  grenade_launcher: { code: 'EX40', nick: 'Thumper', name: 'EX40 Thumper', type: 'explosive', hands: 1, noise: 20, bullet: 'L', tags: ['explosive'], ap: 3, view: [13, 0.819], dmg: 60, rate: 12, mag: 6, reserve: 24, reload: sec(3), range: 12, speed: 14, spread: 0.03, pellets: 1, pierce: 0, splash: 1.6 },
  shield: { code: 'SH100', nick: 'Rampart', name: 'SH100 Rampart', type: 'shield', slot: 'primary', hands: 1, noise: 10, bullet: '', tags: [], shieldDef: { arc: 0.5, hp: 400, recharge: sec(10), move: -0.1 }, ap: 0, view: [8, 0.574], dmg: 0, rate: 30, mag: 1, reserve: 0, infinite: true, reload: 1, range: 1, speed: 1, spread: 0, pellets: 1, pierce: 0, splash: 0 }, // held, always raised while carried; the other hand fires the secondary
  saber: { code: 'SW30', nick: 'Saber', name: 'SW30 Saber', type: 'melee', slot: 'secondary', hands: 1, noise: 4, bullet: '', tags: [], melee: { range: 1.5, cos: 0.26 }, ap: 1, view: [8, 0.574], dmg: 30, rate: 10, mag: 1, reserve: 0, infinite: true, reload: 1, range: 1.5, speed: 1, spread: 0, pellets: 1, pierce: 0, splash: 0 },
  // Support weapons (third slot; for now they replace the secondary until the slot is built) --------
  rocket: { code: 'EX110', nick: 'Pike', name: 'EX110 Pike', type: 'support', noise: 24, bullet: 'XL', tags: ['explosive', 'plate-breaker'], ap: 4, view: [18, 0.906], dmg: 110, rate: 30, mag: 1, reserve: 8, reload: sec(2.5), range: 18, speed: 18, spread: 0, pellets: 1, pierce: 0, splash: 2.0 },
  eat: { code: 'EX1', nick: 'Stub', name: 'EX1 Stub', type: 'support', noise: 24, bullet: 'XL', tags: ['explosive', 'plate-breaker'], ap: 4, view: [18, 0.906], dmg: 130, rate: 30, mag: 1, reserve: 0, reload: sec(1), range: 18, speed: 20, spread: 0, pellets: 1, pierce: 0, splash: 2.0, disposable: true },
  railgun: { code: 'RG150', nick: 'Longbolt', name: 'RG150 Longbolt', type: 'support', noise: 20, bullet: 'L', tags: ['piercing', 'plate-breaker'], ap: 4, view: [24, 0.974], dmg: 250, rate: 40, mag: 5, reserve: 35, reload: sec(0.8), roundReload: sec(0.8), range: 24, speed: 80, spread: 0, pellets: 1, pierce: 6, splash: 0 },
};


// ---- Impact (Doc, 2026-12-07) -----------------------------------------------------------------
// Every hit shoves the bug back a little and can make it flinch. Base values per weapon TYPE (each gun gets its own
// feel later): push = tiles slid per hit before the bug's mass; stagger = ticks the bug stops to flinch (only when
// a hit is at least `min` damage, so a spray of tiny hits does not freeze anything). A blast pushes from its centre.
// Bugs resist by weight: mass 1 slides fully, 0 is immovable. Armor 3+ on the hit plate shrugs it all off.
export const IMPACT = {
  ar: { push: 0.12, stagger: 0, min: 0 }, smg: { push: 0.06, stagger: 0, min: 0 }, lmg: { push: 0.09, stagger: 0, min: 0 },
  shotgun: { push: 0.3, stagger: sec(0.35), min: 0 }, // per pellet: a full volley slams a bug back several tiles
  marksman: { push: 0.45, stagger: sec(0.4), min: 20 }, pistol: { push: 0.15, stagger: 0, min: 0 },
  spray: { push: 0.02, stagger: 0, min: 0 }, explosive: { push: 1.6, stagger: sec(0.6), min: 0 }, support: { push: 2.0, stagger: sec(0.8), min: 0 },
  melee: { push: 1.2, stagger: sec(0.5), min: 0 }, blast: { push: 1.4, stagger: sec(0.5), min: 0 },
  maxSlide: 2.5, // most distance a bug can have queued to slide, in tiles
  decay: 0.7, // slide speed kept each tick
};
export const IMPACT_MASS = { skitter: 1.3, warrior: 1, spitter: 0.9, ravager: 0.25, broodmother: 0 };

// ---- Weapon slots ----------------------------------------------------------------
// Types (Doc, 2026-12-06): primaries are AR, SMG, Explosive, Shotgun, LMG, Marksman, Spray and Melee;
// secondaries are Pistol (revolvers and machine pistols included), Melee and Explosive; support
// weapons (rocket, railgun, disposable tube) are a third tier. Melee and the held shield are not built yet.
export const WEAPON_TYPES = {
  ar: { name: 'Assault Rifle', slot: 'primary' }, smg: { name: 'SMG', slot: 'primary' }, shotgun: { name: 'Shotgun', slot: 'primary' },
  lmg: { name: 'LMG', slot: 'primary' }, marksman: { name: 'Marksman', slot: 'primary' }, spray: { name: 'Spray', slot: 'primary' },
  shield: { name: 'Shield', slot: 'primary' }, pistol: { name: 'Pistol', slot: 'secondary' }, melee: { name: 'Melee', slot: 'primary' }, explosive: { name: 'Explosive', slot: 'secondary' }, support: { name: 'Support weapon', slot: 'support' },
};
const slotIds = (slot) => Object.keys(WEAPONS).filter((id) => (WEAPONS[id].slot ?? WEAPON_TYPES[WEAPONS[id].type].slot) === slot);
export const PRIMARIES = slotIds('primary');
export const SECONDARIES = slotIds('secondary');
export const SUPPORT_WEAPONS = slotIds('support');
// Old saves and the sim's pickup rule still let support weapons sit in the secondary slot.

// ---- Player modifiers ------------------------------------------------------------
// The passive tree, armor, helmet and cybernetics boil down to these plain numbers (see
// src/progression.js statsFor). Multipliers are fractions (+0.04 = 4%), flat values add.
// Players created without mods get DEFAULT_MODS: the 4 support slots of the old prototype.
export const DEFAULT_MODS = { supportSlots: 4, itemSlots: 2 };
export const MOD_CAPS = { armor: 0.5, cd: 0.6, spread: 0.8 };

// ---- Deployables (dropped in by support calls, never built) -----------------
// triggerRole: an anti-tank mine ignores the swarm and only goes off under bigger bugs.
export const DEVICES = {
  turret: { name: 'Picket Gun', ap: 3, hp: 250, range: 16, dmg: 16, rate: 2, speed: 40, spread: 0.05, blocks: true }, // approved as a manned gun; automatic until manning is built
  rocket_sentry: { name: 'Anvil Turret', role: 'antiarmor', ap: 4, hp: 300, range: 18, dmg: 80, rate: sec(1.5), speed: 40, spread: 0.02, splash: 0, prefersArmor: true, blocks: true },
  flame_sentry: { name: 'Burner Turret', role: 'defense', ap: 2, hp: 200, range: 6, dmg: 10, rate: 4, speed: 14, spread: 0.25, blocks: true },
  heavy_sentry: { name: 'Heavy Sentry', ap: 3, hp: 400, range: 9, dmg: 20, rate: 2, speed: 40, spread: 0.06, blocks: true },
  mine: { name: 'Mine', ap: 3, hp: 30, trigger: 1.0, dmg: 120, splash: 3.0, blocks: false },
  at_mine: { name: 'Plate-Cracker Mine', ap: 4, hp: 60, trigger: 1.0, dmg: 260, splash: 1.0, blocks: false, ignoreSwarm: true },
  barricade: { name: 'Barricade', hp: 260, blocks: true },
  tar: { name: 'Tar Pit', hp: 9999, radius: 1.3, slow: 0.45, blocks: false },
  // objective structure in operations: upload terminal the squad must defend
  terminal: { name: 'Uplink Terminal', hp: 900, blocks: true, objective: true },
};

// ---- Backup items (classless, limited charges) ----------------------------
export const ITEMS = {
  frag: { name: 'Frag Grenade', ap: 3, charges: 3, range: 8, fuse: sec(1), dmg: 90, splash: 2.2 },
  medkit: { name: 'Med Kit', charges: 2, heal: 60, radius: 2.5 },
  ammo: { name: 'Ammo Pack', charges: 2, radius: 2.5 },
  // Throwables (approved 2026-12-06). throw: what happens where it lands, after `fuse` ticks.
  stun: { name: 'Stun Grenade', throw: 'stun', charges: 3, range: 8, fuse: sec(0.8), radius: 6, stun: sec(3), noise: 20 }, // not armor 3+
  foam: { name: 'Foam Charge', throw: 'foam', charges: 2, range: 10, fuse: sec(1), hp: 150, life: sec(8), noise: 8 }, // blocks a 3 tile line
  mend: { name: 'Mend Canister', throw: 'mend', charges: 2, range: 10, fuse: sec(1), radius: 1.5, heal: 8, life: sec(6), noise: 6 }, // 8 health a second
  cluster: { name: 'Cluster Pod', throw: 'cluster', charges: 2, range: 9, fuse: sec(1.2), bomblets: 5, spread: 2, dmg: 35, splash: 1.0, ap: 2, noise: 18 },
  haze: { name: 'Haze Canister', throw: 'haze', charges: 2, range: 9, fuse: sec(1), radius: 5, life: sec(10), noise: 6 }, // hallucinogen; see sim zones
  decoy: { name: 'Echo Decoy', throw: 'decoy', charges: 2, range: 14, fuse: 0, radius: 30, life: sec(8), noise: 30 }, // draws bugs; see sim zones
};

// ---- Backpacks (one slot; approved 2026-12-06) ------------------------------------------------------
// mods feed the same modifier bag as armor and perks. Effects that need the sim are marked in `effect`.
export const BACKPACKS = {
  none: { name: 'No backpack', mods: {} },
  lookout: { name: 'Lookout Pack', division: 'marksman', mods: {}, effect: 'lookout' }, // standing still 1 s: view cone +7 tiles, spread -20%
  tool_rig: { name: 'Tool Rig', division: 'engineers', mods: { cd_all: 0.15, deviceHp: 0.1, move: -0.03 }, effect: 'tool_rig' },
  triage: { name: 'Triage Pack', division: 'medical', mods: { healDone: 0.15 }, effect: 'triage' },
  reload_rig: { name: 'Reload Rig', division: 'explosives', mods: {}, effect: 'reload_rig' }, // a Pike only has spare rockets with this worn
  wing: { name: 'Wing Pack', division: 'air', mods: {}, effect: 'boost' }, // space: boost 6 tiles in 0.6 s, 8 s recharge
  heron: { name: 'Heron Pack', division: 'medical', mods: {}, effect: 'drone' }, // drone: not built yet
};
export const BACKPACK_IDS = Object.keys(BACKPACKS);
export const ITEM_IDS = Object.keys(ITEMS);

// ---- Support calls (classless "stratagems") ----------------------------------
// Everything that helps the squad is called in: nothing is built with scrap. Two kinds: utility
// calls on a cooldown, and strong calls with limited charges per mission (plus a short cooldown).
// deploy: drops that many devices of that type in a pattern (life = how long they last, 0 = until
// destroyed). weapon: drops a support weapon; picking it up replaces your secondary.
export const STRATAGEMS = {
  resupply: { name: 'Supply Pod', role: 'supply', kind: 'utility', cooldown: sec(45), delay: sec(2), range: 12, heal: 50, radius: 3 },
  repair: { name: 'Field Repair', role: 'supply', kind: 'utility', cooldown: sec(60), delay: sec(1), range: 999, healPct: 0.12 },
  gun_sentry: { name: 'Picket Gun', role: 'defense', kind: 'charge', charges: 3, cooldown: sec(90), delay: sec(3), range: 12, deploy: { type: 'turret', count: 1, life: sec(60) } },
  rocket_sentry: { name: 'Anvil Turret', role: 'defense', kind: 'charge', charges: 2, cooldown: sec(120), delay: sec(4), range: 12, deploy: { type: 'rocket_sentry', count: 1, life: sec(60) } },
  flame_sentry: { name: 'Burner Turret', role: 'defense', kind: 'charge', charges: 2, cooldown: sec(100), delay: sec(3), range: 12, deploy: { type: 'flame_sentry', count: 1, life: sec(50) } },
  minefield: { name: 'Mine Spread', role: 'defense', kind: 'charge', charges: 3, cooldown: sec(110), delay: sec(2), range: 14, deploy: { type: 'mine', count: 12, life: sec(60), pattern: 'field' } },
  at_mines: { name: 'Plate-Cracker Mines', role: 'antiarmor', kind: 'charge', charges: 2, cooldown: sec(120), delay: sec(2), range: 14, deploy: { type: 'at_mine', count: 6, life: sec(60), pattern: 'field' } },
  barricades: { name: 'Barricade Drop', role: 'defense', kind: 'utility', cooldown: sec(45), delay: sec(1.5), range: 10, deploy: { type: 'barricade', count: 3, life: 0, pattern: 'line' } },
  tar_pit: { name: 'Tar Pit', role: 'defense', kind: 'utility', cooldown: sec(50), delay: sec(1.5), range: 14, deploy: { type: 'tar', count: 1, life: sec(45) } },
  rocket_drop: { name: 'Disposable Rockets', role: 'antiarmor', kind: 'utility', cooldown: sec(70), delay: sec(2), range: 6, weapon: 'eat', count: 2 },
  railgun_drop: { name: 'Longbolt Drop', role: 'antiarmor', kind: 'utility', cooldown: sec(180), delay: sec(2), range: 6, weapon: 'railgun' },
  // Air Wing jet strikes (the ship's GS-1) and Gun Deck calls are `strike` calls: the sim reads `strike` (see runStrike).
  // Burn Run keeps the id 'napalm'. All hurt squadmates except Guard Orbit. Scaled by the Gun Deck (armament) mod.
  napalm: { name: 'Burn Run', role: 'strike', ap: 3, kind: 'charge', charges: 3, cooldown: sec(100), delay: sec(3), range: 22, noise: 18, strike: { kind: 'barrage', shape: 'line', length: 20, shells: 10, over: sec(2), splash: 2.0, dmg: 50, ap: 3 } },
  ironfall: { name: 'Ironfall', role: 'strike', ap: 4, kind: 'charge', charges: 2, cooldown: sec(140), delay: sec(5), range: 22, noise: 60, strike: { kind: 'blasts', blasts: [{ r: 6, dmg: 120 }, { r: 2.5, dmg: 280 }], ap: 4 } }, // 400 at the centre falling to 120 at the edge
  hailfall: { name: 'Hailfall', role: 'strike', ap: 2, kind: 'charge', charges: 3, cooldown: sec(120), delay: sec(4), range: 22, noise: 40, strike: { kind: 'barrage', shape: 'circle', radius: 9, shells: 24, over: sec(3), splash: 2, dmg: 45, ap: 2 } },
  guard_orbit: { name: 'Guard Orbit', role: 'strike', ap: 1, kind: 'charge', charges: 3, cooldown: sec(130), delay: sec(4), range: 22, noise: 22, deck: 1, strike: { kind: 'barrage', shape: 'circle', radius: 12, shells: 45, over: sec(15), splash: 0.9, dmg: 12, ap: 1, safe: true } }, // cannon orbit; no friendly fire
  rolling_salvo: { name: 'Rolling Salvo', role: 'strike', ap: 3, kind: 'charge', charges: 2, cooldown: sec(150), delay: sec(6), range: 22, noise: 50, deck: 2, strike: { kind: 'barrage', shape: 'line', length: 24, shells: 12, over: sec(10), splash: 3, dmg: 90, ap: 3 } },
  skybolt: { name: 'Skybolt', role: 'strike', ap: 2, kind: 'charge', charges: 3, cooldown: sec(110), delay: sec(4), range: 22, noise: 40, deck: 3, strike: { kind: 'bolt', dmg: 150, chain: 12, reach: 4, falloff: 0.1, stun: sec(2), ap: 2 } },
  sunsweep: { name: 'Sunsweep', role: 'strike', ap: 4, kind: 'charge', charges: 2, cooldown: sec(150), delay: sec(6), range: 22, noise: 45, deck: 4, strike: { kind: 'barrage', shape: 'line', length: 20, shells: 16, over: sec(8), splash: 1.5, dmg: 35, ap: 4 } }, // 3 tile beam: 70 a second
  sundering_volley: { name: 'Sundering Volley', role: 'strike', ap: 4, kind: 'charge', charges: 1, cooldown: sec(240), delay: sec(8), range: 22, noise: 80, deck: 5, strike: { kind: 'barrage', shape: 'circle', radius: 5, shells: 5, over: sec(3), splash: 3.5, dmg: 300, ap: 4 } },
  care_crate: { name: 'Care Crate', role: 'medical', kind: 'charge', charges: 2, cooldown: sec(130), delay: sec(4), range: 12, noise: 10, crate: { life: sec(60), takes: 3, heal: 30, hp: 200 } },
  sentry_drop: { name: 'Heavy Sentry Drop', role: 'defense', kind: 'charge', charges: 2, cooldown: sec(10), delay: sec(2), range: 16, deploy: { type: 'heavy_sentry', count: 1, life: sec(40) } },
};
// Support weapons and backpacks arrive by call (Doc, 2026-12-07): nothing is carried at the start of a mission.
// The Pike comes with the Reload Rig it needs; each backpack is its own call and takes its own ring slot.
STRATAGEMS.pike_drop = { name: 'Pike Drop', role: 'antiarmor', kind: 'utility', cooldown: sec(180), delay: sec(2), range: 6, weapon: 'rocket', pack: 'reload_rig', needs: 'w:rocket' };
STRATAGEMS.railgun_drop.needs = 'w:railgun';
const PACK_ROLE = { lookout: 'supply', tool_rig: 'defense', triage: 'medical', reload_rig: 'antiarmor', wing: 'supply', heron: 'medical' };
for (const [id, b] of Object.entries(BACKPACKS)) if (id !== 'none') STRATAGEMS[`pack_${id}`] = { name: b.name, role: PACK_ROLE[id] ?? 'supply', kind: 'utility', cooldown: sec(120), delay: sec(2), range: 8, pack: id, needs: `b:${id}` };
// Garrison Drop (Doc, 2026-12-07): ONE call. The TC-1 troop carrier lands on a flat pad and puts out cannon-fodder
// troopers; the squad grows with the Barracks deck (Mk I: 2 rifles, SMG, medic; then +rifle, +SMG, +rifle, +medic).
// They are not soldiers like the players: low health, poor aim, no cover play, and they leave after a short tour.
STRATAGEMS.garrison_drop = { name: 'Garrison Drop', role: 'garrison', kind: 'utility', cooldown: sec(150), delay: sec(6), range: 22, noise: 8, garrison: true, needs: 'g:barracks' };
export const GARRISON = {
  comp: ['ar', 'ar', 'smg', 'medic', 'ar', 'smg', 'ar', 'medic'], // the squad is the first 3 + Barracks Mk of these
  hp: 35, hpPerMk: 0.08, speed: 3.8, radius: 0.35, stay: sec(120), cap: 12, // alive on the whole map at once
  follow: 4.5, leash: 9, sight: 11, spreadMult: 1.6, burst: 10, reloadTicks: sec(1.6), // shoot ten, then a slow reload
  guns: { ar: 'carbine', smg: 'smg' },
  medic: { range: 5, hps: 3, sidearmDmg: 9, sidearmRate: 8, sidearmRange: 8 },
  flight: { approach: sec(5), settle: sec(1.5), unloadGap: 8, lift: sec(1.5), leave: sec(4), speed: 60 },
};
export const STRATAGEM_IDS = Object.keys(STRATAGEMS);

export const LOADOUT_SLOTS = { items: 2, stratagems: 4 };

// ---- Enemies (sci-fi bug war) ------------------------------------------------
// role: swarm (rushes), melee, ranged (stands and spits), heavy (hunts devices), boss
// armor: [front, side, rear]. turn: how fast a bug swings round to face where it is going or what
// it attacks (share of the gap closed per tick); slow turners are the ones worth flanking.
export const ENEMIES = {
  skitter: { name: 'Skitterling', armor: [0, 0, 0], turn: 0.3, role: 'swarm', hp: 30, speed: 3.2, radius: 0.3, dmg: 6, rate: 10, cost: 1, firstWave: 1 },
  warrior: { name: 'Warrior Bug', armor: [1, 0, 0], turn: 0.2, role: 'melee', hp: 80, speed: 1.8, radius: 0.42, dmg: 12, rate: 16, cost: 2, firstWave: 1 },
  spitter: { name: 'Acid Spitter', armor: [0, 0, 0], turn: 0.25, role: 'ranged', hp: 60, speed: 1.6, radius: 0.4, dmg: 10, rate: 30, range: 6, shotSpeed: 10, cost: 3, firstWave: 3 },
  ravager: { name: 'Ravager', armor: [2, 1, 0], turn: 0.1, role: 'heavy', hp: 420, speed: 1.1, radius: 0.7, dmg: 40, rate: 30, cost: 8, firstWave: 4, deviceMult: 2 },
  // New types for higher difficulties (Doc: difficulty adds or swaps bug types, never makes one stronger).
  // Art is a stand-in for now (see GAME_BUG_ART in art/bugs.js).
  plated_warrior: { name: 'Plated Warrior', armor: [2, 1, 0], turn: 0.2, role: 'melee', hp: 100, speed: 1.7, radius: 0.44, dmg: 14, rate: 16, cost: 3, firstWave: 5 },
  stalker: { name: 'Stalker', armor: [0, 0, 0], turn: 0.35, role: 'melee', hp: 55, speed: 2.7, radius: 0.34, dmg: 12, rate: 12, cost: 3, firstWave: 4 },
  bile_spitter: { name: 'Bile Spitter', armor: [1, 0, 0], turn: 0.22, role: 'ranged', hp: 70, speed: 1.4, radius: 0.42, dmg: 12, rate: 34, range: 8, shotSpeed: 9, cost: 4, firstWave: 5, deviceMult: 2 },
  bulwark: { name: 'Bulwark Bug', armor: [3, 2, 1], turn: 0.08, role: 'heavy', hp: 600, speed: 0.9, radius: 0.75, dmg: 45, rate: 34, cost: 10, firstWave: 7, deviceMult: 2 },
  // nests are structures: they never move and spawn bugs while the squad is near; explosives hurt double
  nest: { name: 'Bug Nest', armor: [2, 2, 2], turn: 0, role: 'structure', hp: 700, speed: 0, radius: 0.9, dmg: 0, rate: 1, cost: 0, firstWave: 99, explosiveMult: 2, brood: { types: ['skitter', 'warrior', 'warrior', 'spitter'], count: 2, every: sec(7), range: 22 } },
  // biome spawners (structures). A "mouth" shrugs off every bullet: only a blast closes it, and a grenade-sized
  // blast (under 3 tiles) has to land inside it. Small pods and sacs die to bullets; hardened ones (armor 2) need armor piercing 3+ for full damage.
  brood_mouth: { name: 'Brood Mouth', armor: [0, 0, 0], turn: 0, role: 'structure', mouth: true, hp: 240, speed: 0, radius: 1.5, dmg: 0, rate: 1, cost: 0, firstWave: 99, brood: { types: ['skitter', 'skitter', 'warrior', 'warrior', 'spitter'], count: 2, every: sec(9), range: 20 } },
  brood_pod: { name: 'Brood Pod', armor: [1, 1, 1], turn: 0, role: 'structure', hp: 120, speed: 0, radius: 0.6, dmg: 0, rate: 1, cost: 0, firstWave: 99, brood: { types: ['skitter', 'skitter', 'warrior'], count: 1, every: sec(10), range: 14 } },
  hard_pod: { name: 'Hardened Pod', armor: [2, 2, 2], turn: 0, role: 'structure', hp: 160, speed: 0, radius: 0.65, dmg: 0, rate: 1, cost: 0, firstWave: 99, brood: { types: ['warrior', 'warrior', 'skitter'], count: 1, every: sec(10), range: 14 } },
  spore_sac: { name: 'Spore Sac', armor: [0, 0, 0], turn: 0, role: 'structure', hp: 110, speed: 0, radius: 0.6, dmg: 0, rate: 1, cost: 0, firstWave: 99, brood: { types: ['skitter', 'skitter', 'spitter'], count: 1, every: sec(10), range: 14 } },
  vent: { name: 'Fire Vent', armor: [0, 0, 0], turn: 0, role: 'structure', mouth: true, hp: 240, speed: 0, radius: 1.2, dmg: 0, rate: 1, cost: 0, firstWave: 99, brood: null },
  broodmother: { name: 'Broodmother', armor: [3, 2, 1], turn: 0.06, role: 'boss', hp: 1800, speed: 0.8, radius: 1.3, dmg: 60, rate: 30, cost: 0, firstWave: 99, deviceMult: 2, brood: { type: 'skitter', count: 3, every: sec(6) } },
};
export const ENEMY_IDS = Object.keys(ENEMIES).filter((id) => ENEMIES[id].role !== 'boss' && ENEMIES[id].role !== 'structure');

// Plate armor. A hit lands on the front, side or rear plate depending on where it comes
// from relative to the way the bug faces. Penetration above the plate's armor does full damage,
// equal does equalMult, below bounces off. Rear hits are weak spots and do rearBonus extra.
// Blasts compare against the side plate (they wrap around). Elites get +1 front armor.
export const ARMOR = { equalMult: 0.6, rearBonus: 1.25, frontCos: 0.5, rearCos: -0.5, eliteFront: 1 };

// Plate damage (Doc, 2026-12-07): plates wear down and break off one armor level at a time, front or side or rear
// by where the hits land. Each level holds `hp` plate points. A hit that penetrates (ap >= plate) chips `chip` of its
// damage; a bounced hit only `bounce`. Weapons tagged plate-breaker (hammer, Pike, Stub, Longbolt) do `breaker` times
// that; blasts hit the side plate for `blast` times. One level breaks per hit at most. A stripped side takes full damage.
export const PLATE = { hp: 60, chip: 0.35, bounce: 0.1, breaker: 3, blast: 1.5 };

// Elite variants: any non-swarm bug can roll elite; tougher, bigger, worth more.
export const ELITE = { hp: 2.5, dmg: 1.5, radius: 1.2, chancePerWave: 0.025 };

export const WAVE_THEMES = {
  mixed: { skitter: 3, warrior: 4, spitter: 2, ravager: 1 },
  swarm: { skitter: 8, warrior: 2, spitter: 1, ravager: 0.3 },
  siege: { skitter: 1, warrior: 3, spitter: 2, ravager: 3 },
  artillery: { skitter: 2, warrior: 2, spitter: 5, ravager: 1 },
};

// Impossible odds: the waves are meant to overwhelm a squad that only shoots. Winning takes
// stratagems, building and teamwork. Bots win roughly a third of the time (tools/balance.mjs).
export const WAVE_PRESSURE = 0.8;

export function waveBudget(wave) {
  // wave is 1-based
  return (20 + 12 * wave + 2 * wave * wave) * WAVE_PRESSURE;
}

// ---- Vision ------------------------------------------------------------------------
// Every player sees a small circle all around plus the cone of their active weapon (view above).
// Squad vision is shared: anything one squadmate sees, the squad sees. Rock, cliffs and walls block
// sight. Sentries see their own range. Bugs use their own simple senses, not cones.
export const VISION = { around: 3.5, shared: true };

// ---- Operations (big-map missions) -----------------------------------------------------
export const OPS = {
  mapW: 144,
  mapH: 108,
  timeLimit: sec(25 * 60),
  objectives: 3, // picked from OBJECTIVE_TYPES by seed
  nests: 3,
  uplink: { radius: 3, need: sec(90) },
  terminal: { radius: 2.2, need: sec(90), resetHpPct: 0.4 },
  extract: { radius: 3, ticks: sec(45) },
  sample: { speedMult: 0.85 },
  tank: { hp: 50, radius: 0.45, dmg: 140, splash: 2.8, count: 26 },
  wallHp: 160,
  // spawn director: "heat" rises with time and with every objective the squad touches
  heatEvery: sec(3 * 60),
  heatMax: 10,
  ambientEvery: sec(4),
  ambientCap: (heat) => 3 + 1.5 * heat, // roaming bugs near the squad, per 4 players
  ambientGroup: (heat) => 2 + Math.floor(heat / 3),
  breachEvery: (heat) => Math.max(sec(25), sec(75) - sec(5) * heat),
  defendBreachEvery: sec(16), // while holding the uplink, defending the terminal or extracting
  breachBudget: (heat) => 6 + 3 * heat, // in bug cost units, per 4 players
  breachWarn: sec(2),
  despawnDist: 52,
  reinforcePerObjective: 1,
  reinforcements: 20, // for the whole squad, per mission
  blob: { from: 6, perExtra: 0.05, radius: 12 }, // +5% bugs per player past 6 bunched together
  // Five difficulties (Doc, 2026-12-08). Rule: a bug type is NEVER stronger on a higher level. A level changes
  // how many bugs and spawners there are, which bug types appear, objectives, and the squad's resources
  // (reinforcements, ammo, time, extraction hold). Map sizes are placeholders until the map generator is reworked.
  levels: {
    1: { name: 'Frontier', w: 144, h: 108, objectives: 2, time: sec(20 * 60), packs: 12, patrols: 4, scale: 0.8, biomes: 2, reinforcements: 24, heatEvery: sec(180), extractTicks: sec(40) },
    2: { name: 'Contested', w: 192, h: 144, objectives: 3, time: sec(25 * 60), packs: 20, patrols: 6, scale: 1.0, biomes: 3, reinforcements: 20, heatEvery: sec(162), extractTicks: sec(50) },
    3: { name: 'Overrun', w: 240, h: 180, objectives: 3, time: sec(30 * 60), packs: 26, patrols: 8, scale: 1.2, biomes: 4, reinforcements: 14, heatEvery: sec(138), extractTicks: sec(60) },
    4: { name: 'Scorched', w: 264, h: 198, objectives: 4, time: sec(32 * 60), packs: 30, patrols: 11, scale: 1.4, biomes: 4, reinforcements: 10, heatEvery: sec(120), extractTicks: sec(75) },
    5: { name: 'Last Light', w: 288, h: 216, objectives: 5, time: sec(34 * 60), packs: 34, patrols: 15, scale: 1.7, biomes: 4, reinforcements: 6, heatEvery: sec(96), extractTicks: sec(90) },
  },
};
export const DIFFICULTY_COUNT = 5;
// Which bugs appear on a level: [type, weight]. A level adds types or swaps one for another; stats never change.
export function levelRoster(level, heat, breach) {
  const w = [['skitter', breach ? 3 : 5], ['warrior', 4]];
  if (heat >= 2) w.push(['spitter', 2 + heat * 0.2]);
  if (level >= 2 && heat >= 3) w.push(['ravager', 0.8 + heat * 0.15]);
  if (level >= 3 && heat >= 2) w.push(['stalker', 1 + heat * 0.15]);
  if (level >= 4 && heat >= 3) w.push(['bulwark', 0.4 + heat * 0.12 + (level >= 5 ? 0.8 : 0)]);
  return w;
}
// swaps applied after the pick: [from, to, chance by level 1..5]
export const LEVEL_SWAPS = [
  ['warrior', 'plated_warrior', [0, 0, 0.5, 0.7, 0.9]],
  ['spitter', 'bile_spitter', [0, 0, 0, 1, 1]],
  ['skitter', 'stalker', [0, 0, 0, 0, 0.25]],
];
export const DIFFICULTY_NAMES = Object.fromEntries(Object.entries(OPS.levels).map(([k, v]) => [k, v.name]));
// Hold the base by level: map size, waves, base toughness, optional side objectives. Boss health is the same everywhere.
export const DEFENSE_LEVELS = {
  1: { w: 48, h: 36, waves: 8, budget: 0.65, ready: 3, boss: 1, baseHp: 1.6, outposts: 0, turrets: 0 },
  2: { w: 72, h: 54, waves: 9, budget: 0.95, ready: 2, boss: 1, baseHp: 1.9, outposts: 2, turrets: 3 },
  3: { w: 96, h: 72, waves: 10, budget: 1.1, ready: 1, boss: 1, baseHp: 2.3, outposts: 3, turrets: 5 },
  4: { w: 108, h: 80, waves: 11, budget: 1.3, ready: 1, boss: 1, baseHp: 2.3, outposts: 4, turrets: 5 },
  5: { w: 120, h: 90, waves: 12, budget: 1.5, ready: 0, boss: 1, baseHp: 2.3, outposts: 5, turrets: 5 },
};
// old saved settings used words; 1 to 5 are the real values now
export function difficultyLevel(d) {
  const n = { easy: 1, normal: 2, hard: 3 }[d] ?? Number(d);
  return n >= 1 && n <= 5 ? Math.round(n) : 2;
}
// Largest map sizes (Doc, 2026-12-08): everyday missions top out at 400 x 300; only a ground invasion mission gets 512 x 384.
export const MAP_SIZES = { max: { w: 400, h: 300 }, invasion: { w: 512, h: 384 } };
export const OBJECTIVE_TYPES = ['nests', 'uplink', 'terminal', 'sample'];
export const OBJECTIVE_NAMES = { nests: 'Destroy the bug nests', uplink: 'Hold the uplink', terminal: 'Upload from the terminal', sample: 'Retrieve the sample', extract: 'Extract' };

// ---- Bot personalities ------------------------------------------------------------------
// Each trait is 0..1. aggression: pushes toward bugs instead of kiting. cohesion: how close it
// sticks to the squad. caution: how early it backs off and heals when hurt. builder: how eagerly it
// calls in sentries, mines and barricades. support: how readily it heals and resupplies others. calls: how
// trigger-happy it is with stratagems. discipline: how careful it is about friendly fire.
export const PERSONALITIES = {
  steady: { name: 'Steady', aggression: 0.5, cohesion: 0.7, caution: 0.5, builder: 0.5, support: 0.5, calls: 0.5, discipline: 0.9 },
  hothead: { name: 'Hothead', aggression: 0.95, cohesion: 0.3, caution: 0.1, builder: 0.2, support: 0.2, calls: 0.9, discipline: 0.4 },
  careful: { name: 'Careful', aggression: 0.2, cohesion: 0.9, caution: 0.9, builder: 0.6, support: 0.6, calls: 0.3, discipline: 1 },
  tinkerer: { name: 'Tinkerer', aggression: 0.35, cohesion: 0.6, caution: 0.6, builder: 1, support: 0.4, calls: 0.5, discipline: 0.85 },
  guardian: { name: 'Guardian', aggression: 0.45, cohesion: 1, caution: 0.5, builder: 0.4, support: 1, calls: 0.5, discipline: 0.95 },
  lone_wolf: { name: 'Lone Wolf', aggression: 0.75, cohesion: 0.1, caution: 0.35, builder: 0.3, support: 0.15, calls: 0.7, discipline: 0.7 },
};
export const PERSONALITY_IDS = Object.keys(PERSONALITIES);
export const BOT_NAMES = ['Hawk', 'Moss', 'Rook', 'Juno', 'Vega', 'Pike', 'Cass', 'Bram', 'Nyx', 'Tarn', 'Iris', 'Odin', 'Wren', 'Kade', 'Lux', 'Sable', 'Flint', 'Echo', 'Rhea'];

// ---- Perks (approved 2026-12-06): one personal and one team perk per loadout ---------------------------
// Team perks count once per squad: it is enough that one squadmate brings them. Effects live in sim.js.
export const PERKS = {
  close_quarters: { name: 'Close Quarters', kind: 'personal', division: 'shock', text: '+20% damage on bugs within 4 tiles, all your weapons.' },
  smooth_bolt: { name: 'Smooth Bolt', kind: 'personal', division: 'marksman', text: 'Bolt cycle 35% faster. Other Marksman guns fire 8% faster.' },
  quick_hands: { name: 'Quick Hands', kind: 'personal', division: 'engineers', text: 'Your support calls land 30% sooner.' },
  adrenaline_link: { name: 'Adrenaline Link', kind: 'personal', division: 'medical', text: 'Healing a squadmate: +20% speed for 5 s. Reviving one: +30% for 8 s.' },
  safe_fuse: { name: 'Safe Fuse', kind: 'personal', division: 'explosives', text: 'Your explosions hurt you 50% less and your splash is 20% bigger.' },
  clear_head: { name: 'Clear Head', kind: 'personal', division: 'air', text: 'No bug within 8 tiles: +6% speed.' },
  pack_tactics: { name: 'Pack Tactics', kind: 'team', division: 'shock', text: 'Squad: +10% damage while within 6 tiles of another squadmate.' },
  heavy_trace: { name: 'Heavy Trace', kind: 'team', division: 'marksman', text: 'Squad: armor 3+ bugs you have seen stay marked through fog until they die.' },
  fieldworks: { name: 'Fieldworks', kind: 'team', division: 'engineers', text: 'Squad: deployables +20% health and +15% duration.' },
  second_chance: { name: 'Second Chance', kind: 'team', division: 'medical', text: 'Squad: revives return 60% health (not 30%); the first revive is twice as fast.' },
  clear_zone: { name: 'Clear Zone', kind: 'team', division: 'explosives', text: 'Squad: friendly explosion damage -25%.' },
  aerial_survey: { name: 'Aerial Survey', kind: 'team', division: 'air', text: 'Squad: a 45 tile circle round the drop is scouted on the map at the start.' },
};
export const PERK_IDS = Object.keys(PERKS);

// ---- Weapon attachments (approved 2026-12-06): optional sidegrades, one per slot ---------------------
// mods are multipliers/adders applied to a copy of the gun; `types` are the weapon types they fit.
export const ATTACHMENTS = {
  eagle_scope: { code: 'LR4', name: 'Eagle Scope', slot: 'optic', types: ['marksman', 'ar'], division: 'marksman', mods: { view: 4, range: 1.1, aim: 0.05 }, text: 'View +4 tiles, range +10%. -5% move speed while aiming.' },
  steady_bipod: { code: 'BP6', name: 'Steady Bipod', slot: 'grip', types: ['marksman', 'lmg'], division: 'marksman', mods: { still: 0.3, carry: 0.1 }, text: 'Standing still 1 s: spread -30%. -10% move speed while carried.' },
  skyline_comp: { code: 'MZ3', name: 'Skyline Compensator', slot: 'muzzle', types: ['ar', 'smg', 'pistol'], division: 'air', mods: { spread: 0.8, noise: 2 }, text: 'Spread -20%, noise +2.' },
  quickdraw_mag: { code: 'MG5', name: 'Quickdraw Mag', slot: 'magazine', types: ['ar', 'smg', 'pistol', 'marksman'], division: 'air', mods: { reload: 0.75, mag: 0.8 }, text: 'Reload -25%, magazine -20% (same total rounds).' },
  tight_choke: { code: 'SG2', name: 'Tight Choke', slot: 'muzzle', types: ['shotgun'], division: 'shock', mods: { spread: 0.65, range: 1.2, rate: 1.05 }, text: 'Spread -35%, range +20%, fire rate -5%.' },
  angled_foregrip: { code: 'GR3', name: 'Angled Foregrip', slot: 'grip', types: ['ar', 'smg'], division: 'engineers', mods: { spread: 0.85, reload: 1.1, carry: 0.03 }, text: 'Spread -15%, reload 10% slower, move speed -3% while carried.' },
  hushcap: { code: 'SU7', name: 'Hushcap Suppressor', slot: 'muzzle', types: ['ar', 'smg', 'pistol'], division: 'medical', mods: { noiseMult: 0.4, range: 0.85, dmg: 0.95 }, text: 'Noise -60%, range -15%, damage -5%.' },
};
export const ATTACHMENT_IDS = Object.keys(ATTACHMENTS);

// The gun as equipped: base stats with its attachments folded in (cached; the sim, vision and HUD all read this).
const ATT_CACHE = new Map();
export function weaponFor(id, att) {
  const base = WEAPONS[id];
  if (!att || !att.length) return base;
  const key = id + '|' + att.join(',');
  let w = ATT_CACHE.get(key);
  if (w) return w;
  w = { ...base, view: base.view.slice() };
  for (const a of att) {
    const m = ATTACHMENTS[a]?.mods; if (!m) continue;
    if (m.view) w.view[0] += m.view;
    if (m.range) w.range = Math.round(w.range * m.range * 100) / 100;
    if (m.spread) w.spread = w.spread * m.spread;
    if (m.noise) w.noise += m.noise;
    if (m.noiseMult) w.noise = Math.round(w.noise * m.noiseMult);
    if (m.reload) { w.reload = Math.max(1, Math.round(w.reload * m.reload)); if (w.roundReload) w.roundReload = Math.max(1, Math.round(w.roundReload * m.reload)); }
    if (m.mag) { const nm = Math.max(1, Math.round(w.mag * m.mag)); w.reserve += w.mag - nm; w.mag = nm; }
    if (m.dmg) w.dmg = w.dmg * m.dmg;
    if (m.rate) w.rate = Math.round(w.rate * m.rate);
    if (m.still) w.still = m.still;
    if (m.carry) w.carry = m.carry;
    if (m.aim) w.aim = m.aim;
  }
  ATT_CACHE.set(key, w);
  return w;
}

// ---- Biomes (operation maps) -------------------------------------------------------------
// Several biomes sit on one map (Dustlands always holds the drop zone). Each has a ground palette, a terrain
// tilt, a set piece and its own side objectives (see src/biomes.js).
export const BIOMES = {
  dust: { name: 'Dustlands', set: 'yard' },
  hive: { name: 'Hive Scar', set: 'crater' },
  marsh: { name: 'Fungal Marsh', set: 'grove', mudSlow: 0.15 },
  ash: { name: 'Ash Flats', set: 'crash' },
  rift: { name: 'Basalt Rift', set: 'vents' },
};
export const BIOME_IDS = ['dust', 'hive', 'marsh', 'ash', 'rift'];
export const BIOME_RULES = {
  ventEvery: sec(6), ventWarn: sec(1), ventDmg: 25, ventRadius: 1.9, ventJetTiles: 1.7,
  salvage: { radius: 3.4, need: sec(14), scrap: 90 },
  mouthBlastMin: 3, mouthMinDmg: 40, // blasts smaller than this must land inside a mouth
};
// Dustlands side objectives per difficulty on operation maps (outposts, derelict turrets to repair)
export const SIDES_OP = { 1: { outposts: 1, turrets: 1 }, 2: { outposts: 2, turrets: 2 }, 3: { outposts: 3, turrets: 3 }, 4: { outposts: 4, turrets: 3 }, 5: { outposts: 5, turrets: 3 } };

// pick a swap for a rolled bug type on a level (rnd is a 0..1 roller)
export function swapForLevel(type, level, rnd) {
  for (const [from, to, chance] of LEVEL_SWAPS) if (type === from && chance[level - 1] > 0 && rnd() < chance[level - 1]) return to;
  return type;
}
