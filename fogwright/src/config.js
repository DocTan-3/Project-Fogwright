// All tunable data for the Fogwright first playable: time, needs, stats, traits, items, structures,
// recipes, places and the night director. Simulation code reads only from here.

export const TICK_RATE = 20; // fixed simulation ticks per real second at 1x
export const HOUR = 300; // ticks per game hour (15 s at 1x)
export const DAY = HOUR * 24;
export const START_HOUR = 7;
export const GOAL_NIGHTS = 5;

// The Fog: thin by day, thick at night. fogAt(hour) returns 0..1.
export const FOG = { day: 0.12, night: 1, rollIn: [18, 21], rollOut: [4, 7] };
export const NIGHT = { start: 20, end: 5 }; // zombies hunt and the director sends hordes
export const VISION = { day: 10, night: 3.6, fireLight: 6, torchLight: 4 };

export const NEEDS = {
  hungerHours: 30, // full to empty
  restHours: 20, // awake time, full to empty
  sleepBedHours: 7, // empty to full in a bed
  sleepGroundHours: 10,
  eatAt: 0.4,
  sleepAt: 0.22,
  nightSleepAt: 0.85, // at night colonists turn in below this
};

// Innate stats, 1..10. Each drives work and decisions.
export const STATS = ['str', 'agi', 'grit', 'wits', 'care'];
export const STAT_INFO = {
  str: { name: 'Strength', short: 'STR', desc: 'Melee damage, chopping and salvage speed, how much they carry.' },
  agi: { name: 'Agility', short: 'AGI', desc: 'Walking speed and dodging bites.' },
  grit: { name: 'Grit', short: 'GRT', desc: 'Courage: how many zombies they will stand against, and how well they shrug off bad moods.' },
  wits: { name: 'Wits', short: 'WIT', desc: 'Aim, building, crafting and finding loot.' },
  care: { name: 'Care', short: 'CAR', desc: 'Cooking, bandaging, and staying to help friends in trouble.' },
};

export const TRAITS = {
  brave: { name: 'Brave', desc: 'Stands and fights when others would run.', fight: 3 },
  coward: { name: 'Skittish', desc: 'Runs from fights early.', fight: -3 },
  nightowl: { name: 'Night owl', desc: 'Sleeps by day, keeps watch at night.' },
  glutton: { name: 'Big eater', desc: 'Gets hungry faster.', hunger: 1.4 },
  tough: { name: 'Tough', desc: 'More health; bites are less likely to break the skin.', hp: 125, bite: 0.7 },
  quick: { name: 'Quick', desc: 'Moves faster.', speed: 1.12 },
  lazy: { name: 'Easygoing', desc: 'Works a little slower, never too stressed.', work: 0.85, mood: 6 },
  hardworker: { name: 'Hard worker', desc: 'Works faster.', work: 1.15 },
  gloomy: { name: 'Gloomy', desc: 'Always a bit down.', mood: -8 },
};

export const STYLES = { cozy: 'Cozy', practical: 'Practical', tough: 'Tough' };

// Gear. slot: weapon | body | head. Weapons: dmg per hit, cd seconds, range tiles, ranged uses ammo.
export const GEAR = {
  knife: { name: 'Kitchen knife', slot: 'weapon', dmg: 15, cd: 0.8, range: 1.1, power: 1.5 },
  bat: { name: 'Baseball bat', slot: 'weapon', dmg: 18, cd: 1.1, range: 1.2, power: 2 },
  pipe: { name: 'Lead pipe', slot: 'weapon', dmg: 17, cd: 1.0, range: 1.2, power: 2 },
  club: { name: 'Spiked club', slot: 'weapon', dmg: 21, cd: 1.1, range: 1.2, power: 2.5 },
  baton: { name: 'Police baton', slot: 'weapon', dmg: 16, cd: 0.8, range: 1.1, power: 2.2 },
  syringe: { name: 'Syringe kit', cost: { gadgets: 1, medicine: 1 }, work: 200, res: { syringe: 1 }, research: 'serum' },
  machete: { name: 'Scrap machete', slot: 'weapon', dmg: 25, cd: 0.9, range: 1.2, power: 3 },
  spear: { name: 'Wooden spear', slot: 'weapon', dmg: 15, cd: 1.0, range: 1.6, power: 1.8 },
  axe: { name: 'Fire axe', slot: 'weapon', dmg: 28, cd: 1.2, range: 1.3, power: 3, chop: 1.6 },
  pistol: { name: 'Pistol', slot: 'weapon', dmg: 30, cd: 0.7, range: 7, ranged: true, power: 3.5, noise: 16 },
  shotgun: { name: 'Shotgun', slot: 'weapon', dmg: 55, cd: 1.3, range: 5, ranged: true, power: 4.5, noise: 22 },
  crossbow: { name: 'Crossbow', slot: 'weapon', dmg: 34, cd: 1.6, range: 6, ranged: true, power: 3.2, noise: 3, ammo: 'bolts' },
  hoodie: { name: 'Hoodie', slot: 'body', armor: 0.04, warmth: 2, style: 'cozy' },
  jacket: { name: 'Work jacket', slot: 'body', armor: 0.1, warmth: 3, style: 'practical' },
  overalls: { name: 'Overalls', slot: 'body', armor: 0.08, warmth: 2, style: 'practical', work: 1.05 },
  raincoat: { name: 'Raincoat', slot: 'body', armor: 0.03, warmth: 2, style: 'practical' },
  vest: { name: 'Police vest', slot: 'body', armor: 0.3, warmth: 1, style: 'tough' },
  padded: { name: 'Padded jacket', slot: 'body', armor: 0.12, warmth: 3, style: 'cozy' },
  scrapvest: { name: 'Scrap vest', slot: 'body', armor: 0.22, warmth: 1, style: 'tough' },
  cap: { name: 'Cap', slot: 'head', armor: 0.02, warmth: 0, style: 'practical' },
  beanie: { name: 'Beanie', slot: 'head', armor: 0, warmth: 1, style: 'cozy' },
  helmet: { name: 'Riot helmet', slot: 'head', armor: 0.15, warmth: 0, style: 'tough' },
};
// Body parts. hp = how much damage the part takes before it stops working; w = how often hits land there.
// Limbs can be amputated to stop a bite's infection; a head or torso bite can't be saved.
export const PARTS = {
  head: { name: 'Head', hp: 30, w: 0.08, limb: false },
  torso: { name: 'Torso', hp: 60, w: 0.26, limb: false },
  larm: { name: 'Left arm', hp: 35, w: 0.17, limb: true },
  rarm: { name: 'Right arm', hp: 35, w: 0.17, limb: true },
  lleg: { name: 'Left leg', hp: 40, w: 0.16, limb: true },
  rleg: { name: 'Right leg', hp: 40, w: 0.16, limb: true },
};
export const PART_HEAL_PER_HOUR = { awake: 2, asleep: 5 };

export const UNARMED = { name: 'Fists', dmg: 8, cd: 0.9, range: 1, power: 0 };

// Camp stock (counted resources). Food kinds in eating order.
export const RES = {
  wood: { name: 'Wood' }, scrap: { name: 'Scrap' }, cans: { name: 'Canned food', food: 0.6 },
  meal: { name: 'Meals', food: 0.9, mood: 5 }, veg: { name: 'Vegetables', food: 0.3 },
  bandage: { name: 'Bandages' }, medicine: { name: 'Medicine' }, cloth: { name: 'Cloth' }, ammo: { name: 'Ammo' }, bolts: { name: 'Bolts' },
  // scavenged stuff: carried home whole, broken down at the salvage bench into base materials
  gadgets: { name: 'Broken gadgets', one: 'broken gadget', salvage: { scrap: 2 } },
  oldclothes: { name: 'Old clothes', one: 'old clothes', salvage: { cloth: 2 } },
  furniture: { name: 'Broken furniture', one: 'broken furniture', salvage: { wood: 3 } },
  carparts: { name: 'Car parts', one: 'car part', salvage: { scrap: 3 } },
  syringe: { name: 'Syringe kits', one: 'syringe kit' },
};
export const SALVAGE_KEYS = Object.keys(RES).filter((k) => RES[k].salvage);
export const BREAK_WORK = 90;
// what a spare piece of gear breaks down into
export function gearSalvage(kind) {
  const r = Object.values(RECIPES).find((q) => q.gear === kind);
  if (r) { const o = {}; for (const [k, v] of Object.entries(r.cost)) o[k] = Math.max(1, Math.floor(v / 2)); return o; }
  const g = GEAR[kind];
  if (g.slot === 'weapon') return g.ranged ? { scrap: 3 } : { scrap: 1, wood: 1 };
  if (g.slot === 'head') return g.armor > 0.1 ? { scrap: 2 } : { cloth: 1 };
  return g.armor > 0.15 ? { scrap: 2, cloth: 1 } : { cloth: 2 };
}
// Food that goes bad: share of the stock lost per day (a cool box slows it).
export const SPOIL = { veg: 0.22, meal: 0.3, coolbox: 0.3 };

// Illness. Deadly ones are a race: severity climbs, immunity climbs faster with bed rest and medicine.
export const ILLS = {
  poison: { name: 'Food poisoning', hours: 10, work: 0.6, mood: -8, deadly: false, desc: 'From raw or bad food. Passes in about half a day.' },
  cough: { name: 'Fog cough', sev: 1 / 44, imm: 1 / 34, work: 0.7, mood: -6, deadly: true, desc: 'Caught sleeping or standing out in the night Fog without light or warm clothes.' },
  woundrot: { name: 'Infected wound', sev: 1 / 34, imm: 1 / 36, work: 0.75, mood: -8, deadly: true, desc: 'A bad wound left without a bandage.' },
};
export const ILL_CHANCE = { rawVeg: 0.06, meal: 0.01, fogPerHour: 0.03, woundPerHour: 0.04 };
export const FOOD_ORDER = ['meal', 'cans', 'veg'];

// Structures. cost in stock, work in ticks at speed 1, hp for things zombies can smash.
export const STRUCTS = {
  wall: { name: 'Wall', cost: { wood: 2 }, work: 70, hp: 160, tile: 'wall', desc: 'Blocks zombies until they smash through.' },
  door: { name: 'Door', cost: { wood: 3 }, work: 90, hp: 110, tile: 'door', desc: 'Colonists pass, zombies must break it.' },
  campfire: { name: 'Campfire', cost: { wood: 3 }, work: 110, hp: 80, light: 6, desc: 'Light and warmth in the Fog. Cook meals here. Burns wood.' },
  torch: { name: 'Torch post', cost: { wood: 2 }, work: 50, hp: 40, light: 4, desc: 'A little light against the Fog.' },
  bed: { name: 'Bed', cost: { wood: 4, scrap: 1 }, work: 150, hp: 60, desc: 'Better sleep than the ground.' },
  salvage: { name: 'Salvage bench', cost: { wood: 5 }, work: 150, hp: 90, desc: 'Breaks scavenged stuff and spare gear down into wood, scrap and cloth.' },
  workbench: { name: 'Workbench', cost: { wood: 5, scrap: 4 }, work: 240, hp: 100, desc: 'Craft weapons, armor and medicine, and research new things.' },
  rwall: { name: 'Strong wall', cost: { wood: 2, scrap: 2 }, work: 110, hp: 340, tile: 'wall', research: 'walls2', desc: 'A wall braced with scrap. Twice as tough.' },
  trap: { name: 'Spike trap', cost: { wood: 3, scrap: 2 }, work: 90, hp: 60, research: 'traps', uses: 4, trapDmg: 32, desc: 'Hurts the dead that step on it. Breaks after a few.' },
  coolbox: { name: 'Cool box', cost: { wood: 3, scrap: 3 }, work: 140, hp: 60, research: 'coolbox', desc: 'Food in camp spoils much slower.' },
  garden: { name: 'Garden plot', cost: { wood: 3 }, work: 120, hp: 40, unlock: 'garden', desc: 'Grows a vegetable every few hours.' },
  tower: { name: 'Watchtower', cost: { wood: 8, scrap: 2 }, work: 260, hp: 150, research: 'tower', light: 5, desc: 'Light and a long view over the Fog.' },
  stockpile: { name: 'Stockpile', cost: {}, work: 0, hp: 9999, desc: 'Where the camp keeps its things.', fixed: true },
};
export const BUILD_MENU = ['wall', 'door', 'campfire', 'torch', 'bed', 'salvage', 'workbench', 'rwall', 'trap', 'coolbox'];

export const RECIPES = {
  spear: { name: 'Wooden spear', cost: { wood: 2 }, work: 160, gear: 'spear' },
  club: { name: 'Spiked club', cost: { wood: 3, scrap: 1 }, work: 260, gear: 'club' },
  bandage: { name: 'Bandages ×2', cost: { cloth: 2 }, work: 120, res: { bandage: 2 } },
  padded: { name: 'Padded jacket', cost: { cloth: 4 }, work: 300, gear: 'padded' },
  crossbow: { name: 'Crossbow', cost: { wood: 3, scrap: 4 }, work: 420, gear: 'crossbow', research: 'crossbow' },
  bolts: { name: 'Bolts ×6', cost: { wood: 2, scrap: 1 }, work: 140, res: { bolts: 6 }, research: 'crossbow' },
  medicine: { name: 'Herbal medicine', cost: { veg: 2, cloth: 1 }, work: 220, res: { medicine: 1 }, research: 'medicine' },
  machete: { name: 'Scrap machete', cost: { scrap: 5 }, work: 320, gear: 'machete' },
  scrapvest: { name: 'Scrap vest', cost: { scrap: 6 }, work: 360, gear: 'scrapvest' },
};

// Research at the workbench: pay the cost to start, then a survivor with good Wits works it out.
export const RESEARCH = {
  walls2: { name: 'Strong walls', cost: { scrap: 4 }, work: 600, desc: 'Walls braced with scrap, twice as tough.' },
  traps: { name: 'Spike traps', cost: { wood: 2, scrap: 3 }, work: 520, desc: 'Traps that hurt the dead.' },
  coolbox: { name: 'Cool box', cost: { scrap: 4 }, work: 480, desc: 'Keeps food from spoiling so fast.' },
  medicine: { name: 'Herbal medicine', cost: { veg: 3, cloth: 1 }, work: 560, desc: 'Brew medicine for illness from vegetables and cloth.' },
  crossbow: { name: 'Crossbows', cost: { wood: 2, scrap: 5 }, work: 700, desc: 'A quiet ranged weapon and its bolts.' },
  tower: { name: 'Watchtower', cost: { wood: 3, scrap: 2 }, work: 500, desc: 'A tall lookout with a lamp at the edge of camp.' },
  serum: { name: 'Syringe kits', cost: { gadgets: 1, medicine: 1 }, work: 450, needs: 'serum', desc: 'Sterile kits for drawing blood safely. Needed for patient zero.' },
  cure: { name: 'The cure', cost: { medicine: 3, gadgets: 3 }, work: 1600, needs: 'cure', desc: 'Turn patient zero\'s blood into a cure. A long, careful job.' },
};
// The main story. Keepsakes are things you wake up holding after the loop resets: once found, they
// come back with you and open new choices.
export const KEEPSAKES = {
  frequency: { name: "Varga's frequency", desc: 'A radio frequency scrawled on your palm. Dr. Varga is listening on it.' },
  file: { name: 'Patient zero\'s file', desc: 'Elias Brandt, moved to the Kessel quarantine station. You remember every page.' },
  keycard: { name: 'Quarantine keycard', desc: 'An army keycard for the Kessel lab doors.' },
  sample: { name: 'Vial of blood', desc: 'Patient zero\'s blood, still warm. It should not be here, but it is.' },
};
export const ACTS = [
  { n: 'I', name: 'Static', goal: 'Find a working radio and listen for survivors.' },
  { n: 'II', name: "St. Bram's", goal: "Find patient zero's file at St. Bram's hospital." },
  { n: 'III', name: 'Kessel', goal: 'Reach the Kessel quarantine station and patient zero.' },
  { n: 'IV', name: 'The cure', goal: 'Research the cure at the workbench, and stay alive until it is done.' },
];

export const JOBS = {
  chop: { work: 110, yield: 4 },
  salvage: { work: 150, yield: 3 },
  cook: { work: 110 },
  refuel: { work: 30, per: 0.5 },
  tend: { work: 90, heal: 30 },
  amputate: { work: HOUR, }, // one game hour
  search: { work: 70 },
  harvest: { work: 60, yield: 2 },
};
export const FIRE_BURN_HOURS = 12; // a full campfire lasts this long
export const DEFAULT_TARGETS = { wood: 30, scrap: 15, meal: 4 };

export const COMBAT = {
  colonistHp: 100,
  speed: 2.3, // tiles per second at agility 5
  fleeSpeed: 1.15,
  courage: 5, // fight when courage score >= this
  infectHours: 16, // bite to turning
  biteChance: 0.02,
  ampStatLoss: { arm: 0.3, leg: 0.3 },
  regenPerHourAsleep: 4,
};

export const ZERO = { hp: 480, dmg: 13, armor: 0.25, speed: 0.75 };
export const ZOMBIE = {
  hp: 50, dmg: 7, cd: 1.3, range: 0.85,
  speedDay: 0.85, speedNight: 1.5,
  sightDay: 6, sightNight: 9,
  wallDps: 9, // damage per second to walls and doors
};

// World map: the camp and the places a squad can scavenge. x, y on a 0..100 board; hours of travel = dist.
export const PLACES = {
  house: { name: 'Suburban house', at: 'the suburban house', icon: 'house', x: 30, y: 62, hours: 2, zombies: 4, danger: 1, loot: 'Food, clothes, cloth, a weapon or two' },
  gas: { name: 'Gas station', at: 'the gas station', icon: 'gas', x: 72, y: 66, hours: 2, zombies: 5, danger: 1, loot: 'Snacks, scrap, tools' },
  farm: { name: 'Hollis farm', at: 'Hollis farm', icon: 'farm', x: 16, y: 30, hours: 3, zombies: 5, danger: 2, loot: 'Vegetables, wood, an axe' },
  pharmacy: { name: 'Pharmacy', at: 'the pharmacy', icon: 'pharmacy', x: 66, y: 34, hours: 3, zombies: 7, danger: 2, loot: 'Bandages, medicine, cloth' },
  hospital: { name: "St. Bram's hospital", at: "St. Bram's", icon: 'hospital', x: 90, y: 48, hours: 4, zombies: 12, danger: 3, loot: 'Medicine, bandages, gadgets, patient records' },
  quarantine: { name: 'Kessel quarantine station', at: 'Kessel station', icon: 'quarantine', x: 12, y: 8, hours: 6, zombies: 12, danger: 5, loot: 'Patient zero, lab supplies' },
  checkpoint: { name: 'Army checkpoint', at: 'the army checkpoint', icon: 'checkpoint', x: 84, y: 16, hours: 5, zombies: 12, danger: 4, loot: 'Rifles, ammo, armor, rations' },
  relay: { name: 'Ridge Road relay tower', at: 'the relay tower', icon: 'relay', x: 62, y: 52, hours: 3, zombies: 4, danger: 2, loot: 'A radio room, whatever Varga kept' },
  police: { name: 'Police station', at: 'the police station', icon: 'police', x: 46, y: 14, hours: 4, zombies: 10, danger: 3, loot: 'Guns, ammo, vests, helmets' },
};
export const CAMP_POS = { x: 48, y: 84 };

// Loot tables per place: [thing, weight]. Things are RES keys (with count range) or GEAR keys.
export const LOOT = {
  house: [['cans', 5, 1, 3], ['bandage', 2, 1, 2], ['oldclothes', 2.5, 1, 2], ['gadgets', 2, 1, 2], ['furniture', 1.5, 1, 2], ['medicine', 0.5, 1, 1], ['hoodie', 1.2], ['jacket', 1], ['beanie', 1], ['cap', 1], ['knife', 1.4], ['bat', 1], ['wood', 2, 2, 4]],
  gas: [['cans', 6, 1, 3], ['carparts', 4, 1, 3], ['gadgets', 1, 1, 2], ['cloth', 1, 1, 2], ['pipe', 1.3], ['cap', 1], ['raincoat', 1], ['bandage', 1, 1, 1], ['ammo', 0.6, 3, 6]],
  farm: [['veg', 7, 2, 4], ['wood', 3, 3, 5], ['oldclothes', 1.5, 1, 2], ['furniture', 1, 1, 2], ['cans', 2, 1, 2], ['overalls', 1.4], ['axe', 1], ['beanie', 1], ['shotgun', 0.25], ['ammo', 0.6, 2, 5]],
  pharmacy: [['bandage', 6, 1, 3], ['medicine', 4, 1, 2], ['cloth', 1.5, 1, 2], ['cans', 3, 1, 2], ['hoodie', 0.8], ['gadgets', 1.5, 1, 2], ['cap', 0.6]],
  hospital: [['medicine', 4, 1, 2], ['bandage', 5, 1, 3], ['gadgets', 3, 1, 2], ['oldclothes', 2, 1, 2], ['cloth', 2, 1, 2], ['cans', 1.5, 1, 2], ['hoodie', 0.6]],
  relay: [['medicine', 3, 1, 2], ['gadgets', 3, 1, 2], ['cans', 2, 1, 2], ['bandage', 1.5, 1, 2]],
  quarantine: [['medicine', 4, 1, 2], ['gadgets', 3, 1, 3], ['ammo', 2, 3, 6], ['vest', 1], ['helmet', 1], ['bandage', 2, 1, 2]],
  checkpoint: [['ammo', 5, 5, 10], ['cans', 4, 2, 4], ['medicine', 2, 1, 2], ['bandage', 2, 2, 3], ['vest', 1.6], ['helmet', 1.6], ['shotgun', 0.8], ['pistol', 1], ['carparts', 2, 1, 3], ['cloth', 1, 2, 3]],
  police: [['ammo', 5, 4, 8], ['medicine', 0.8, 1, 1], ['pistol', 1.6], ['vest', 1.6], ['helmet', 1.4], ['baton', 1.6], ['shotgun', 0.6], ['bandage', 1.5, 1, 2], ['cans', 1.5, 1, 2], ['gadgets', 1, 1, 2]],
};

// Night director (camp): hordes come out of the Fog after dark; scale with the night number.
export const DIRECTOR = {
  waves: (n) => 1 + Math.ceil(n / 2.5), // waves per night
  size: (n) => 1 + Math.round(n * 0.8), // zombies per wave (plus a little randomness)
  firstWaveHour: 20.5,
  waveGapHours: [1.2, 2.4],
  dayWanderEveryHours: [5, 9], // a lone wanderer drifts into camp now and then by day
  siteNightEveryHours: [1, 2], // on a scavenging site after dark, more come from the Fog
  heatPerGunshot: 0.15, // gunfire makes the next wave bigger
};

export const NAMES = ['Mara', 'Joel', 'Rosa', 'Teo', 'Ana', 'Ben', 'Lito', 'Ines', 'Dane', 'Pia', 'Rey', 'Nora', 'Sol', 'Kai', 'Liza', 'Marco', 'Jun', 'Elle', 'Ash', 'Bea', 'Cruz', 'Dina', 'Gabe', 'Hana'];
export const SURNAMES = ['Reyes', 'Holt', 'Santos', 'Vance', 'Cruz', 'Okafor', 'Lindqvist', 'Moreno', 'Tan', 'Price', 'Abara', 'Kim', 'Duarte', 'Hale'];
export const SKIN = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#ffdbac'];
export const HAIR = ['#2b1d14', '#4a2f1b', '#7a4b26', '#c99a5b', '#e6cf8b', '#1a1a1a', '#8a3b1d', '#9a9a9a'];
export const SHIRT = ['#4f7cac', '#c75d4c', '#5e8c5a', '#d9a441', '#7b5ea7', '#3f8f8f'];
