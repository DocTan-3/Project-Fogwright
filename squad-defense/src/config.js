// All tunable game data in one place. Distances are in tiles, times in ticks (TICK_RATE per second).
// Placeholder names only: no setting or lore yet.

export const TICK_RATE = 20;
export const sec = (s) => Math.round(s * TICK_RATE);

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
  playerSpeed: 4.2, // tiles per second
  // stamina: hold run (Shift) to sprint; running and exertion drain it, resting refills it
  stamina: 100,
  runSpeedMult: 1.6,
  runDrain: 22, // per second while running
  staminaRegen: 25, // per second
  staminaRegenDelay: sec(0.8), // rest this long after exertion before it refills
  exhaustedUntil: 30, // after hitting 0, cannot run again until back to this
  exertion: { throw: 15, place: 10 },
  playerRadius: 0.35,
  // death: a downed player waits, then drops back in by spending one squad reinforcement
  reinforceDelay: sec(5),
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
  startScrap: 70,
  waveClearScrap: 25,
  placeRange: 2.5,
  maxDevicesPerPlayer: 10,
};

// Difficulty scales with headcount (bots count, since they fill every empty slot).
export function headcountScale(players) {
  const n = Math.max(1, players);
  return {
    // bug count grows a bit slower than squad size: big squads trip over each other
    // (friendly fire, crowded lanes), tuned with tools/balance.mjs
    budget: n <= 4 ? n / 4 : 1 + 0.65 * ((n - 4) / 4),
    enemyHp: 1 + 0.02 * Math.max(0, n - 4), // a little tougher in big lobbies
    baseHp: (n / 4) ** 0.75, // more defenders, but not proportionally more base
  };
}

// ---- Weapons -------------------------------------------------------------
// dmg per pellet, rate = ticks between shots, mag, reserve (infinite for sidearms),
// reload ticks, range tiles, speed tiles/s, spread (sideways drift per tile), pellets,
// pierce (extra enemies a shot passes through), splash radius.
export const WEAPONS = {
  assault_rifle: { name: 'Assault Rifle', dmg: 15, rate: 3, mag: 30, reserve: 210, reload: sec(1.8), range: 14, speed: 40, spread: 0.04, pellets: 1, pierce: 0, splash: 0 },
  battle_rifle: { name: 'Battle Rifle', dmg: 32, rate: 6, mag: 20, reserve: 140, reload: sec(2), range: 16, speed: 44, spread: 0.02, pellets: 1, pierce: 1, splash: 0 },
  carbine: { name: 'Service Carbine', dmg: 13, rate: 3, mag: 30, reserve: 180, reload: sec(1.6), range: 13, speed: 40, spread: 0.05, pellets: 1, pierce: 0, splash: 0 },
  marksman_rifle: { name: 'Marksman Rifle', dmg: 48, rate: 8, mag: 15, reserve: 90, reload: sec(2), range: 20, speed: 55, spread: 0.01, pellets: 1, pierce: 2, splash: 0 },
  smg: { name: 'SMG', dmg: 10, rate: 2, mag: 40, reserve: 240, reload: sec(1.6), range: 10, speed: 36, spread: 0.08, pellets: 1, pierce: 0, splash: 0 },
  shotgun: { name: 'Combat Shotgun', dmg: 13, rate: 14, mag: 8, reserve: 64, reload: sec(2.5), range: 7, speed: 32, spread: 0.22, pellets: 8, pierce: 0, splash: 0 },
  lmg: { name: 'LMG', dmg: 13, rate: 2, mag: 100, reserve: 300, reload: sec(4), range: 13, speed: 38, spread: 0.08, pellets: 1, pierce: 0, splash: 0 },
  flamer: { name: 'Flamethrower', dmg: 5, rate: 1, mag: 120, reserve: 360, reload: sec(3), range: 4.5, speed: 12, spread: 0.2, pellets: 2, pierce: 3, splash: 0 },
  breaching_shotgun: { name: 'Breaching Shotgun', dmg: 16, rate: 18, mag: 2, reserve: 30, reload: sec(1.5), range: 5, speed: 30, spread: 0.3, pellets: 9, pierce: 0, splash: 0 },
  sidearm: { name: 'Sidearm', dmg: 18, rate: 5, mag: 12, reserve: 0, infinite: true, reload: sec(1.2), range: 12, speed: 38, spread: 0.03, pellets: 1, pierce: 0, splash: 0 },
  magnum: { name: 'Magnum', dmg: 50, rate: 12, mag: 6, reserve: 0, infinite: true, reload: sec(2), range: 14, speed: 44, spread: 0.01, pellets: 1, pierce: 1, splash: 0 },
  machine_pistol: { name: 'Machine Pistol', dmg: 9, rate: 2, mag: 25, reserve: 0, infinite: true, reload: sec(1.5), range: 10, speed: 36, spread: 0.1, pellets: 1, pierce: 0, splash: 0 },
  rocket: { name: 'Rocket Launcher', dmg: 110, rate: 30, mag: 1, reserve: 8, reload: sec(2.5), range: 18, speed: 18, spread: 0, pellets: 1, pierce: 0, splash: 2.0 },
  grenade_launcher: { name: 'Grenade Launcher', dmg: 60, rate: 12, mag: 6, reserve: 24, reload: sec(3), range: 12, speed: 14, spread: 0.03, pellets: 1, pierce: 0, splash: 1.6 },
  // reserved for a later fifth class (Headhunter)
  railgun: { name: 'Railgun', dmg: 150, rate: 30, mag: 5, reserve: 35, reload: sec(2.5), range: 24, speed: 80, spread: 0, pellets: 1, pierce: 6, splash: 0 },
};

// ---- Classes -------------------------------------------------------------
// Lite classes: the class decides which main and secondary weapons you can carry, plus one
// small passive perk. Devices, backup items and stratagems stay open to every class.
export const CLASSES = {
  assault: {
    name: 'Assault', color: '#4fa3ff', primary: ['assault_rifle', 'battle_rifle'], secondary: ['magnum', 'grenade_launcher'],
    perk: { reloadMult: 0.75, extraFrag: 1 }, perkText: 'Reloads 25% faster, +1 frag grenade.', blurb: 'Steady all-round firepower.',
  },
  vanguard: {
    name: 'Vanguard', color: '#ffb347', primary: ['lmg', 'flamer'], secondary: ['rocket', 'breaching_shotgun'],
    perk: { maxHp: 150 }, perkText: '150 health instead of 100.', blurb: 'Front line. Holds lanes and kills big targets.',
  },
  engineer: {
    name: 'Engineer', color: '#5ee08a', primary: ['smg', 'shotgun'], secondary: ['sidearm', 'machine_pistol'],
    perk: { deviceCostMult: 0.75, deviceHpMult: 1.5, turretRangeBonus: 1 }, perkText: 'Devices cost 25% less, have 50% more health, turrets +1 range.', blurb: 'Builds the defence.',
  },
  medic: {
    name: 'Combat Medic', color: '#ff6b8a', primary: ['carbine', 'marksman_rifle'], secondary: ['sidearm', 'machine_pistol'],
    perk: { auraRegen: 3, auraRadius: 3.5, medkitMult: 1.5 }, perkText: 'Squadmates within 3.5 tiles regain 3 health/s. Med kits heal 50% more.', blurb: 'Keeps the squad standing.',
  },
};
export const CLASS_IDS = Object.keys(CLASSES);

// ---- Devices (classless, placed in the world, cost scrap) -----------------
export const DEVICES = {
  turret: { name: 'Sentry Turret', cost: 40, hp: 120, range: 7, dmg: 9, rate: 5, speed: 36, spread: 0.05, blocks: true },
  mine: { name: 'Mine', cost: 15, hp: 30, trigger: 0.7, dmg: 90, splash: 2.0, blocks: false },
  barricade: { name: 'Barricade', cost: 10, hp: 260, blocks: true },
  tar: { name: 'Tar Pit', cost: 20, hp: 9999, radius: 1.3, slow: 0.45, blocks: false },
  // only created by the Heavy Sentry stratagem
  heavy_sentry: { name: 'Heavy Sentry', cost: 0, hp: 400, range: 9, dmg: 20, rate: 2, speed: 40, spread: 0.06, blocks: true, callOnly: true },
};
export const DEVICE_IDS = Object.keys(DEVICES).filter((id) => !DEVICES[id].callOnly);

// ---- Backup items (classless, limited charges) ----------------------------
export const ITEMS = {
  frag: { name: 'Frag Grenade', charges: 3, range: 8, fuse: sec(1), dmg: 90, splash: 2.2 },
  medkit: { name: 'Med Kit', charges: 2, heal: 60, radius: 2.5 },
  ammo: { name: 'Ammo Pack', charges: 2, radius: 2.5 },
};
export const ITEM_IDS = Object.keys(ITEMS);

// ---- Stratagems (classless calls) -----------------------------------------
// Two kinds: utility calls on a cooldown, and strong calls with limited charges per mission
// (plus a short cooldown so charges cannot all land at once).
export const STRATAGEMS = {
  resupply: { name: 'Supply Pod', kind: 'utility', cooldown: sec(45), delay: sec(2), range: 12, heal: 50, radius: 3 },
  repair: { name: 'Field Repair', kind: 'utility', cooldown: sec(60), delay: sec(1), range: 999, healPct: 0.12 },
  napalm: { name: 'Napalm Strike', kind: 'charge', charges: 3, cooldown: sec(8), delay: sec(1.5), range: 22, dmg: 220, splash: 3.5 },
  sentry_drop: { name: 'Heavy Sentry Drop', kind: 'charge', charges: 2, cooldown: sec(10), delay: sec(2), range: 16, life: sec(40) },
};
export const STRATAGEM_IDS = Object.keys(STRATAGEMS);

export const LOADOUT_SLOTS = { devices: 2, items: 2, stratagems: 2 };

// ---- Enemies (sci-fi bug war) ------------------------------------------------
// role: swarm (rushes), melee, ranged (stands and spits), heavy (hunts devices), boss
export const ENEMIES = {
  skitter: { name: 'Skitterling', role: 'swarm', hp: 30, speed: 3.2, radius: 0.3, dmg: 6, rate: 10, cost: 1, scrap: 1, firstWave: 1 },
  warrior: { name: 'Warrior Bug', role: 'melee', hp: 80, speed: 1.8, radius: 0.42, dmg: 12, rate: 16, cost: 2, scrap: 2, firstWave: 1 },
  spitter: { name: 'Acid Spitter', role: 'ranged', hp: 60, speed: 1.6, radius: 0.4, dmg: 10, rate: 30, range: 6, shotSpeed: 10, cost: 3, scrap: 3, firstWave: 3 },
  ravager: { name: 'Ravager', role: 'heavy', hp: 420, speed: 1.1, radius: 0.7, dmg: 40, rate: 30, cost: 8, scrap: 8, firstWave: 4, deviceMult: 2 },
  broodmother: { name: 'Broodmother', role: 'boss', hp: 1800, speed: 0.8, radius: 1.3, dmg: 60, rate: 30, cost: 0, scrap: 60, firstWave: 99, deviceMult: 2, brood: { type: 'skitter', count: 3, every: sec(6) } },
};
export const ENEMY_IDS = Object.keys(ENEMIES).filter((id) => ENEMIES[id].role !== 'boss');

// Elite variants: any non-swarm bug can roll elite; tougher, bigger, worth more.
export const ELITE = { hp: 2.5, dmg: 1.5, radius: 1.2, scrap: 3, chancePerWave: 0.025 };

export const WAVE_THEMES = {
  mixed: { skitter: 3, warrior: 4, spitter: 2, ravager: 1 },
  swarm: { skitter: 8, warrior: 2, spitter: 1, ravager: 0.3 },
  siege: { skitter: 1, warrior: 3, spitter: 2, ravager: 3 },
  artillery: { skitter: 2, warrior: 2, spitter: 5, ravager: 1 },
};

export function waveBudget(wave) {
  // wave is 1-based
  return 20 + 12 * wave + 2 * wave * wave;
}
