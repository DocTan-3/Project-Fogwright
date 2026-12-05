// The 12-card starter set. All names are placeholders, chosen to be easy to rename later:
// gameplay code refers to cards only by `id`, never by `name`.
//
// Units are in milli-tiles and ticks (20 ticks per second):
//   speed  = milli-tiles moved per tick (50 = 1 tile per second)
//   range  = attack reach, edge to edge (gap between the two units' circles)
//   cooldown = ticks between attacks
//   siege  = Bastion damage dealt when the unit breaks through

export const FACTIONS = {
  a: { name: 'Faction A (Iron Pact)' },
  b: { name: 'Faction B (Wild Clans)' },
  n: { name: 'Neutral' },
};

export const CARD_TYPES = ['unit', 'order', 'buff', 'trap', 'magic'];

export const CARDS = {
  // ---- Units ----
  militia: {
    name: 'Militia', type: 'unit', faction: 'a', cost: 2,
    text: '4 cheap spear fighters. Good at soaking hits.',
    unit: { count: 4, hp: 80, atk: 10, armor: 0, range: 300, cooldown: 20, speed: 70, radius: 400, siege: 1, shape: 'spear' },
  },
  gunners: {
    name: 'Gunners', type: 'unit', faction: 'a', cost: 4,
    text: '3 ranged shooters. Fragile; keep them behind a line.',
    unit: { count: 3, hp: 60, atk: 18, armor: 0, range: 6000, cooldown: 30, speed: 55, radius: 400, siege: 1, shape: 'gun', ranged: true },
  },
  golem: {
    name: 'Golem', type: 'unit', faction: 'a', cost: 6,
    text: 'One huge armoured walker. Slow, hits hard, cracks the Bastion.',
    unit: { count: 1, hp: 800, atk: 45, armor: 6, range: 500, cooldown: 30, speed: 50, radius: 900, siege: 4, shape: 'golem' },
  },
  raiders: {
    name: 'Raiders', type: 'unit', faction: 'b', cost: 3,
    text: '3 fast axe fighters.',
    unit: { count: 3, hp: 100, atk: 16, armor: 1, range: 300, cooldown: 16, speed: 115, radius: 400, siege: 1, shape: 'axe' },
  },
  outriders: {
    name: 'Outriders', type: 'unit', faction: 'b', cost: 3,
    text: '2 very fast riders that hunt ranged units first.',
    unit: { count: 2, hp: 90, atk: 14, armor: 1, range: 300, cooldown: 14, speed: 170, radius: 450, siege: 1, shape: 'rider', huntsRanged: true },
  },
  catapult: {
    name: 'Catapult', type: 'unit', faction: 'b', cost: 5,
    text: 'Long range, slow, splash damage. Shreds groups.',
    unit: { count: 1, hp: 140, atk: 40, armor: 0, range: 10000, cooldown: 60, speed: 50, radius: 600, siege: 2, shape: 'catapult', ranged: true, splash: 1500 },
  },

  // ---- Orders (this battle only, all your units) ----
  hold: {
    name: 'Hold the Line', type: 'order', faction: 'n', cost: 1,
    text: 'For 15 s: +3 armour, and units only advance on enemies within 7 tiles.',
    order: { ticks: 300, armor: 3, holdRange: 7000 },
  },
  charge: {
    name: 'Charge', type: 'order', faction: 'n', cost: 2,
    text: 'For 15 s: +50% speed and +25% attack.',
    order: { ticks: 300, speedPct: 150, atkPct: 125 },
  },

  // ---- Buffs (permanent, one squad already on the field) ----
  plating: {
    name: 'Iron Plating', type: 'buff', faction: 'n', cost: 2,
    text: 'One squad: +3 armour and +25% health, permanently.',
    buff: { armor: 3, hpPct: 125 },
  },
  whetstone: {
    name: 'Whetstone', type: 'buff', faction: 'n', cost: 2,
    text: 'One squad: +30% attack, permanently.',
    buff: { atkPct: 130 },
  },

  // ---- Trap (hidden, in your half, stays until triggered) ----
  mines: {
    name: 'Mines', type: 'trap', faction: 'n', cost: 2,
    text: 'Hidden in your half. Explodes when an enemy steps near: 150 damage around it.',
    trap: { trigger: 1500, radius: 2500, damage: 150 },
  },

  // ---- Magic (one battle, any point) ----
  firestorm: {
    name: 'Firestorm', type: 'magic', faction: 'n', cost: 4,
    text: '2 s into the battle, 100 damage (ignores armour) in a 3-tile circle anywhere.',
    magic: { tick: 40, radius: 3000, damage: 100 },
  },
};

for (const id of Object.keys(CARDS)) CARDS[id].id = id;

export const CARD_IDS = Object.keys(CARDS);
