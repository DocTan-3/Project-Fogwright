// Progression: XP and levels, ranks, support slots, the passive tree, R&D divisions and gear.
// Pure data and functions over a plain-JSON profile. The simulation never reads the profile:
// at mission start the client (later the server) turns it into a validated loadout plus plain
// modifiers with `buildFor(profile, choice)`, and passes those to createMission.
//
// Decisions behind this file are in PROGRESSION.md (Doc, 2026-12-06).

import { ATTACHMENTS, BACKPACKS, PACK_DIVS, packKey, zeroLoot, ITEMS, PERKS, PRIMARIES, SECONDARIES, STRATAGEMS, SUPPORT_WEAPONS, TIERS, WEAPONS } from './config.js';
import { makeRng, randInt, randPick } from './rng.js';

// ---- Levels and ranks -----------------------------------------------------------------
export const MAX_LEVEL = 60;
export const SUPPORT_SLOT_LEVELS = [2, 5, 10, 15, 20]; // one support call slot opens at each
export const XP = { mission: 50, objective: 100, extracted: 150, perThreat: 10, perWave: 30, side: 60 };
// XP needed to go from `level` to level + 1. Level 20 takes about 60 missions, level 60 about 250.
export function xpToNext(level) { return Math.min(2000, 250 + 80 * level); }
export const RANKS = [
  'Cadet', 'Private', 'Private First Class', 'Lance Corporal', 'Corporal', 'Sergeant', 'Staff Sergeant',
  'Sergeant First Class', 'Master Sergeant', 'First Sergeant', 'Warrant Officer', 'Lieutenant', 'Captain', 'Major', 'Colonel',
];
export function rankFor(level) { return RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 4))]; }
export function supportSlotsFor(level) { return SUPPORT_SLOT_LEVELS.filter((l) => level >= l).length; }
export function pointsFor(level) { return level - 1; }

// ---- Resources --------------------------------------------------------------------------
const DIV_SHORT = { medical: 'Medical', engineers: 'Engineer', shock: 'Shock', marksman: 'Marksman', explosives: 'Explosives', air: 'Air Wing' };
export const RESOURCES = {
  scrap: { name: 'Scrap', color: '#e8c86a' },
  bio: { name: 'Bio-samples', color: '#9cff57' },
  alloy: { name: 'Alloy', color: '#b4c4d4' },
  data: { name: 'Data cores', color: '#62d6ff' },
  ...Object.fromEntries(PACK_DIVS.map((d) => [packKey(d), { name: `${DIV_SHORT[d]} data packs`, color: '#ffb340', pack: true }])),
};
export const RESOURCE_IDS = Object.keys(RESOURCES);
export const RESPEC_COST = 15; // scrap per refunded tree node (Doc's pick); the Neural Core module lowers it

// ---- Ship modules ----------------------------------------------------------------------
// Six decks, each upgraded Mk I to V with data cores (Doc, 2026-12-06: a flagship that grows with its crew).
// profile.ship holds the owned tier of each deck. Perks are small and per tier.
export const SHIP_DECK_IDS = ['bridge', 'armory', 'rnd', 'neural', 'drop', 'armament', 'barracks'];
export const MODULE_LEVELS = [2, 8, 16, 28, 40]; // character level needed for Mk I..V
export const MODULE_COST = [10, 25, 45, 70, 100]; // data cores for Mk I..V
export const MODULE_PERKS = {
  bridge: { text: (t) => `+${t * 5}% XP from missions` },
  armory: { text: (t) => (t < 2 ? 'Better racks. Mk II and every second mark after add +1 use to every backup item.' : `+${Math.floor(t / 2)} use on every backup item`) },
  rnd: { text: (t) => `${t * 5}% cheaper research` },
  neural: { text: (t) => `Skill refunds cost ${RESPEC_COST - 3 * t} scrap` },
  drop: { text: (t) => `${t * 3}% shorter support call cooldowns` },
  // The Gun Deck (id 'armament'): hull turrets and ship guns. Ship-based support calls (Guard Orbit, Air Wing jet strikes)
  // scale with this deck, not the Hangar (Doc, 2026-12-06): +10% damage and area per Mk above I.
  barracks: { text: (t) => `Garrison Drop lands ${3 + t} troopers (${['', '2 rifles, SMG, medic', '+1 rifle', '+1 SMG', '+1 rifle', '+1 medic'][t]})` },
  armament: { text: (t) => `${t < 2 ? 'Base damage' : `+${(t - 1) * 10}% damage`} on ship-based support calls, ${[1, 3, 5, 7, 9, 11][t]} of 11 hull turrets online` },
};
export const shipTier = (profile, deck) => profile.ship?.[deck] ?? 0;
export function respecCost(profile) { return RESPEC_COST - 3 * shipTier(profile, 'neural'); }
export function xpBonus(profile) { return 0.05 * shipTier(profile, 'bridge'); }
// Multiplier that ship-based support calls (Guard Orbit, Air Wing jet strikes) read for damage and for area: 1.00 up to Mk I, +10% per Mk above I (1.40 at Mk V).
export function armamentMult(profile) { return 1 + 0.1 * Math.max(0, shipTier(profile, 'armament') - 1); }
export function canUpgradeModule(profile, deck) {
  const t = shipTier(profile, deck);
  return t < 5 && profile.level >= MODULE_LEVELS[t] && (profile.bank.data ?? 0) >= MODULE_COST[t];
}
export function upgradeModule(profile, deck) {
  if (!canUpgradeModule(profile, deck)) return false;
  profile.bank.data -= MODULE_COST[shipTier(profile, deck)];
  profile.ship[deck] = shipTier(profile, deck) + 1;
  return true;
}
function shipMods(profile) {
  const m = {};
  const cd = 0.03 * shipTier(profile, 'drop');
  if (cd) for (const k of ['cd_medical', 'cd_antiarmor', 'cd_defense', 'cd_strike', 'cd_supply', 'cd_garrison']) m[k] = cd;
  const bk = shipTier(profile, 'barracks');
  if (bk) m.barracks = bk;
  const am = armamentMult(profile) - 1;
  if (am) m.armament = am;
  const ic = Math.floor(shipTier(profile, 'armory') / 2);
  if (ic) m.itemCharges = ic;
  return m;
}

// ---- Modifiers ------------------------------------------------------------------------
// Every tree node, armor, helmet and cybernetic part is a bag of these. Multipliers add up as
// percentages (two +4% nodes give 1.08), flat values add.
export const MOD_TEXT = {
  move: (v) => `${pct(v)} move speed`, run: (v) => `${pct(v)} sprint speed`, stamina: (v) => `${pct(v)} stamina`,
  regen: (v) => `${pct(v)} stamina regen`, reload: (v) => `${pct(v)} reload speed`, spread: (v) => `${pct(-v)} weapon spread`,
  hp: (v) => `+${v} max health`, armor: (v) => `${pct(v)} damage resistance`, healRecv: (v) => `${pct(v)} healing received`,
  healDone: (v) => `${pct(v)} healing done`, deviceLife: (v) => `${pct(v)} sentry and tar duration`,
  deviceHp: (v) => `${pct(v)} deployable health`, blast: (v) => `${pct(v)} strike blast radius`, rear: (v) => `${pct(v)} weak-spot damage`,
  view: (v) => `${pct(v)} view range`, carry: (v) => `${pct(v)} speed while carrying the sample`, aura: (v) => `squadmates near you regain ${v} health/s`,
  cd_medical: (v) => `${pct(-v)} medical call cooldown`, cd_antiarmor: (v) => `${pct(-v)} anti-armor call cooldown`,
  cd_defense: (v) => `${pct(-v)} sentry and mine call cooldown`, cd_strike: (v) => `${pct(-v)} airstrike cooldown`, cd_supply: (v) => `${pct(-v)} supply call cooldown`,
  cd_all: (v) => `${pct(-v)} support call cooldowns`, charges: (v) => `+${v} charge on charge-based calls`, mines: (v) => `+${v} mines per minefield`, frag: (v) => `+${v} frag grenades`,
  itemCharges: (v) => `+${v} use on every backup item`, itemSlots: (v) => `+${v} backup item slot`, berserk: () => 'up to +40% damage as your health falls, healing received halved',
};
function pct(v) { return `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`; }
export function modText(mods) { return Object.entries(mods).map(([k, v]) => (MOD_TEXT[k] ? MOD_TEXT[k](v) : `${k} ${v}`)).join(', '); }
function addMods(into, mods) { for (const [k, v] of Object.entries(mods)) into[k] = (into[k] ?? 0) + v; return into; }

// ---- The passive tree -----------------------------------------------------------------
// One tree for everyone: a free start node in the center, a short exit into each of the five
// branches, three lanes of 12 nodes per branch (cross-linked every third node), notables every
// fourth node, trade-off keystones where two neighbouring branches meet, and a cybernetic slot
// keystone at the end of each branch's middle lane. 196 nodes; level 60 gives 59 points.
export const BRANCHES = [
  { id: 'lifeline', name: 'Lifeline', role: 'medical', color: '#4fe07a',
    small: [{ healDone: 0.04 }, { hp: 3 }, { healRecv: 0.05 }, { cd_medical: 0.04 }, { regen: 0.05 }],
    notables: [
      ['Field Dressing', { healDone: 0.15, healRecv: 0.1 }], ['Thick Skin', { hp: 12, armor: 0.04 }], ['Second Wind', { regen: 0.25, stamina: 0.1 }],
      ['Triage', { healDone: 0.2, itemCharges: 1 }], ['Combat Lifesaver', { aura: 2 }], ['Hardened', { hp: 15, healRecv: 0.1 }],
      ['Medevac Drills', { cd_medical: 0.15, cd_supply: 0.1 }], ['Iron Constitution', { hp: 20, armor: 0.05 }], ['Guardian Angel', { aura: 2, healDone: 0.1 }],
    ] },
  { id: 'breacher', name: 'Breacher', role: 'antiarmor', color: '#ff4a3a',
    small: [{ cd_antiarmor: 0.04 }, { rear: 0.03 }, { reload: 0.03 }, { armor: 0.02 }, { spread: 0.03 }],
    notables: [
      ['Flanker', { rear: 0.12, move: 0.03 }], ['Tube Drills', { cd_antiarmor: 0.12, reload: 0.06 }], ['Plate Breaker', { rear: 0.15 }],
      ['Steady Hands', { spread: 0.15 }], ['Heavy Ordnance', { cd_antiarmor: 0.15 }], ['Close Quarters', { armor: 0.06, reload: 0.06 }],
      ['Weak Spot', { rear: 0.2 }], ['Rapid Reload', { reload: 0.15 }], ['Tank Hunter', { cd_antiarmor: 0.15, rear: 0.1 }],
    ] },
  { id: 'bulwark', name: 'Bulwark', role: 'defense', color: '#ffd23a',
    small: [{ deviceLife: 0.05 }, { deviceHp: 0.05 }, { cd_defense: 0.04 }, { hp: 3 }, { armor: 0.02 }],
    notables: [
      ['Dug In', { deviceHp: 0.2, armor: 0.03 }], ['Overwatch', { deviceLife: 0.2 }], ['Deep Field', { mines: 2 }],
      ['Quick Deploy', { cd_defense: 0.15 }], ['Reinforced Plating', { deviceHp: 0.25 }], ['Hold the Line', { hp: 15, armor: 0.04 }],
      ['Long Watch', { deviceLife: 0.25 }], ['Minelayer', { mines: 2, cd_defense: 0.05 }], ['Fortress', { deviceHp: 0.2, deviceLife: 0.15 }],
    ] },
  { id: 'strike', name: 'Strike Command', role: 'strike', color: '#b46cff',
    small: [{ cd_strike: 0.04 }, { blast: 0.04 }, { spread: 0.03 }, { view: 0.03 }, { reload: 0.03 }],
    notables: [
      ['Danger Close', { blast: 0.12, armor: 0.03 }], ['Fire Mission', { cd_strike: 0.15 }], ['Spotter', { view: 0.12 }],
      ['Wide Bracket', { blast: 0.15 }], ['Extra Payload', { charges: 1 }], ['Forward Observer', { view: 0.12, cd_strike: 0.05 }],
      ['Saturation', { blast: 0.2 }], ['Priority Target', { cd_strike: 0.15 }], ['Carpet', { blast: 0.15, charges: 1 }],
    ] },
  { id: 'logistics', name: 'Logistics', role: 'supply', color: '#4fb2ff',
    small: [{ move: 0.02 }, { stamina: 0.05 }, { reload: 0.03 }, { cd_supply: 0.04 }, { run: 0.03 }],
    notables: [
      ['Pack Mule', { carry: 0.15, stamina: 0.1 }], ['Quartermaster', { itemCharges: 1 }], ['Fleet Foot', { move: 0.06, run: 0.06 }],
      ['Supply Chain', { cd_supply: 0.15 }], ['Marathon', { stamina: 0.2, regen: 0.15 }], ['Recon Uplink', { view: 0.1 }],
      ['Bandolier', { frag: 2 }], ['Runner', { move: 0.06, run: 0.08 }], ['Logistics Officer', { cd_supply: 0.15, itemCharges: 1 }],
    ] },
];
// Trade-off keystones where neighbouring branches meet (branch i and i + 1)
const MEET_KEYSTONES = [
  ['Berserker', { berserk: 1 }, 'Damage rises as your health falls; healing received is halved.'],
  ['Extra Backup Slot', { itemSlots: 1 }, 'Carry one more backup item.'],
  ['Payload Specialist', { charges: 1, cd_defense: 0.05 }, 'More charges and faster deploys.'],
  ['Grenadier', { frag: 3 }, 'Carry three more frag grenades.'],
  ['Medic Runner', { move: 0.05, healDone: 0.15 }, 'Faster, and heals harder.'],
];
// Cybernetic slot keystones at the end of each branch's middle lane: the part goes in from R&D
export const CYBER_SLOTS = {
  heart: { name: 'Heart implant slot', branch: 'lifeline' },
  arms: { name: 'Arm implant slot', branch: 'breacher' },
  spine: { name: 'Spine implant slot', branch: 'bulwark' },
  eyes: { name: 'Eye implant slot', branch: 'strike' },
  legs: { name: 'Leg implant slot', branch: 'logistics' },
};

function buildTree() {
  const nodes = [];
  const add = (n) => { n.links = []; nodes.push(n); return n; };
  const link = (a, b) => { a.links.push(b.id); b.links.push(a.id); };
  const at = (r, a) => [Math.round(r * Math.cos(a) * 100) / 100, Math.round(r * Math.sin(a) * 100) / 100];
  const lane_at = (r, a, lat) => [Math.round((r * Math.cos(a) - lat * Math.sin(a)) * 100) / 100, Math.round((r * Math.sin(a) + lat * Math.cos(a)) * 100) / 100];
  const start = add({ id: 'start', kind: 'start', name: 'Cadet', mods: {}, x: 0, y: 0 });
  const LANES = [-1.4, 0, 1.4], LEN = 12; // lanes sit side by side in map units, so nodes never crowd
  const lanes = [];
  BRANCHES.forEach((b, bi) => {
    const ang = -Math.PI / 2 + bi * (Math.PI * 2 / BRANCHES.length);
    const [gx, gy] = at(1.9, ang);
    const gate = add({ id: `${b.id}_gate`, kind: 'small', branch: b.id, name: `${b.name} path`, mods: b.small[0], x: gx, y: gy });
    link(start, gate);
    let notable = 0;
    lanes[bi] = LANES.map((off, li) => {
      const lane = [];
      for (let k = 0; k < LEN; k++) {
        const r = 3.2 + k * 1.15;
        const [x, y] = lane_at(r, ang, off * Math.min(1, (k + 1.5) / 2.5));
        const isNotable = k % 4 === 3;
        const mods = isNotable ? b.notables[notable % b.notables.length][1] : b.small[(k + li * 2) % b.small.length];
        const name = isNotable ? b.notables[notable++ % b.notables.length][0] : `${b.name} training`;
        const n = add({ id: `${b.id}_${li}_${k}`, kind: isNotable ? 'notable' : 'small', branch: b.id, name, mods, x, y });
        link(k === 0 ? gate : lane[k - 1], n);
        lane.push(n);
      }
      return lane;
    });
    for (const k of [2, 5, 8, 11]) { link(lanes[bi][0][k], lanes[bi][1][k]); link(lanes[bi][1][k], lanes[bi][2][k]); }
    const slot = Object.keys(CYBER_SLOTS).find((s) => CYBER_SLOTS[s].branch === b.id);
    const [cx, cy] = at(3.2 + LEN * 1.15 + 1.2, ang);
    const cyber = add({ id: `cyber_${slot}`, kind: 'keystone', branch: b.id, name: CYBER_SLOTS[slot].name, mods: {}, cyberSlot: slot, text: `Opens the ${slot} slot for a cybernetic part from R&D.`, x: cx, y: cy });
    link(lanes[bi][1][LEN - 1], cyber);
  });
  BRANCHES.forEach((b, bi) => {
    const nb = (bi + 1) % BRANCHES.length;
    const ang = -Math.PI / 2 + (bi + 0.5) * (Math.PI * 2 / BRANCHES.length);
    const [x, y] = at(3.2 + (LEN - 1) * 1.15 + 1.4, ang);
    const [name, mods, text] = MEET_KEYSTONES[bi];
    const ks = add({ id: `keystone_${bi}`, kind: 'keystone', branch: null, name, mods, text, x, y });
    link(lanes[bi][2][LEN - 1], ks); link(lanes[nb][0][LEN - 1], ks);
  });
  return nodes;
}
export const TREE = buildTree();
export const TREE_BY_ID = Object.fromEntries(TREE.map((n) => [n.id, n]));

export function nodeText(n) { return n.text ?? modText(n.mods); }

// Can `id` be taken given the taken set? (next to a taken node, points left)
export function canAllocate(profile, id) {
  const n = TREE_BY_ID[id];
  if (!n || profile.tree.includes(id)) return false;
  if (profile.tree.length - 1 >= pointsFor(profile.level)) return false;
  return n.links.some((l) => profile.tree.includes(l));
}
// Refunding keeps every other taken node connected to the start
export function canRefund(profile, id) {
  if (id === 'start' || !profile.tree.includes(id)) return false;
  if ((profile.bank.scrap ?? 0) < respecCost(profile)) return false;
  const left = new Set(profile.tree.filter((x) => x !== id));
  const seen = new Set(['start']); const todo = ['start'];
  while (todo.length) for (const l of TREE_BY_ID[todo.pop()].links) if (left.has(l) && !seen.has(l)) { seen.add(l); todo.push(l); }
  return seen.size === left.size;
}
export function allocate(profile, id) { if (!canAllocate(profile, id)) return false; profile.tree.push(id); return true; }
export function refund(profile, id) {
  if (!canRefund(profile, id)) return false;
  profile.tree = profile.tree.filter((x) => x !== id);
  profile.bank.scrap -= respecCost(profile);
  return true;
}

// ---- Gear: armor, helmets, cybernetic parts ---------------------------------------------
// Looks are separate from stats (transmog): `look` is the art id drawn, `mods` the perk.
export const ARMORS = {
  cadet: { name: 'Cadet plate carrier', look: 'cadet', mods: {} },
  lifeline: { name: 'Lifeline field armor', look: 'lifeline', mods: { healRecv: 0.15, move: 0.02 } },
  breacher: { name: 'Breacher assault plate', look: 'breacher', mods: { armor: 0.08, move: -0.03 } },
  bulwark: { name: 'Bulwark heavy plate', look: 'bulwark', mods: { hp: 25, move: -0.05 } },
  strike: { name: 'Strike Command light armor', look: 'strike', mods: { move: 0.05, hp: -10 } },
  logistics: { name: 'Logistics load-bearing rig', look: 'logistics', mods: { itemCharges: 1 } },
};
export const HELMETS = {
  cadet: { name: 'Cadet issue helmet', look: 'cadet', mods: {} },
  pilot: { name: 'Full-visor helmet', look: 'pilot', mods: { view: 0.05 } },
  lifeline: { name: 'Lifeline helmet', look: 'lifeline', mods: { healDone: 0.08 } },
  breacher: { name: 'Breacher helmet', look: 'breacher', mods: { armor: 0.03 } },
  bulwark: { name: 'Bulwark helmet', look: 'bulwark', mods: { hp: 8 } },
  strike: { name: 'Strike Command helmet', look: 'strike', mods: { cd_strike: 0.06 } },
  logistics: { name: 'Logistics cap', look: 'logistics', mods: { stamina: 0.08 } },
};
// Division armor (Doc: armor has NO effects; weight class only, plus its look). light -10 HP +5% speed, medium 0, heavy +25 HP -8% speed.
// Footstep noise (4 / 8 / 14 tiles) is not simulated yet; each entry records it in `steps` for when it is.
const WEIGHT = { light: { mods: { hp: -10, move: 0.05 }, steps: 4 }, medium: { mods: {}, steps: 8 }, heavy: { mods: { hp: 25, move: -0.08 }, steps: 14 } };
const DIV_ARMOR = [
  ['medicVest', 'Medic Vest', 'light', 'triageCap', 'Triage Cap'], ['surgeon', "Surgeon's Coat", 'medium', 'surgeonHelm', "Surgeon's Helm"],
  ['fortifier', 'Fortifier Plate', 'medium', 'hardhatMk', 'Hardhat Mk'], ['forge', 'Forge Frame', 'heavy', 'forgeCowl', 'Forge Cowl'],
  ['breacherPlate', 'Breacher Plate', 'medium', 'bulwarkHelm', 'Bulwark Helm'], ['juggernaut', 'Juggernaut Suit', 'heavy', 'juggernautVisor', 'Juggernaut Visor'],
  ['ghillie', 'Ghillie Wrap', 'light', 'spotterHood', 'Spotter Hood'],
  ['blastPlate', 'Blast Plate', 'medium', 'blastCap', 'Blast Cap'], ['ordnance', 'Ordnance Suit', 'heavy', 'ordnanceHelm', 'Ordnance Helm'],
  ['skyrunner', 'Skyrunner Flight Suit', 'light', 'skyrunnerVisor', 'Skyrunner Visor'],
];
for (const [id, name, w, hid, hname] of DIV_ARMOR) {
  ARMORS[id] = { name, look: id, weight: w, steps: WEIGHT[w].steps, mods: { ...WEIGHT[w].mods } };
  HELMETS[hid] = { name: hname, look: hid, weight: w, mods: {} };
}
export const CYBER_PARTS = {
  nano_heart: { name: 'Nano-heart', slot: 'heart', mods: { aura: 1, healRecv: 0.15 }, text: 'Slow health regen for you and squadmates close by; more healing received.' },
  stabilizer_arms: { name: 'Stabilizer arms', slot: 'arms', mods: { spread: 0.25, reload: 0.15 } },
  spine_brace: { name: 'Spine brace', slot: 'spine', mods: { stamina: 0.3, carry: 0.15, hp: 10 } },
  hawk_eyes: { name: 'Hawk eyes', slot: 'eyes', mods: { view: 0.2, rear: 0.1 } },
  sprint_legs: { name: 'Sprint legs', slot: 'legs', mods: { move: 0.1, run: 0.15 } },
};

// ---- R&D divisions ------------------------------------------------------------------------
// Themed gear collections, earned with mission resources (never bought with money). Pages open
// in order, like pages of an unlock book: a page opens once you own half of the page before it and reach its level.
// Three pages (levels 2 / 8 / 15) plus one crowning unlock (level 25) per division (Doc, 2026-12-06).
export const PAGE_LEVELS = [2, 8, 15, 25];
// Prices (Doc, 2026-12-07): no rarity labels, just a price tier per item. Tier 3 and 4 items marked "pack" also cost data packs.
export const PRICE_TIERS = [{ scrap: 30, extra: 10, packs: 0 }, { scrap: 60, extra: 25, packs: 0 }, { scrap: 120, extra: 50, packs: 3 }, { scrap: 250, extra: 100, packs: 6 }];
export const PAGE_PACKS = [0, 5, 12, 22]; // packs to open each page; page 1 is free
// Items that cost packs on top of their price (the "pack" items of PAGE-LAYOUT.md).
export const PACK_ITEMS = ['w:breaching_shotgun', 'w:flamer', 'a:juggernaut', 'w:sniper', 'w:smg_quiet', 'a:forge', 'w:eat', 's:at_mines', 'a:ordnance', 's:hailfall'];
export const SPECIAL_TIER = { 'x:tight_choke': 1, 'x:angled_foregrip': 1 };
export function priceTier(gid, page) { return SPECIAL_TIER[gid] ?? Math.min(page, 3); }
export const BASIC_ISSUE = ['w:assault_rifle', 'w:carbine', 'w:sidearm', 'i:frag', 'a:cadet', 'h:cadet'];
export const DIVISIONS = [
  { id: 'medical', name: 'Field Medical Corps', theme: 'Keeping the squad alive', res: 'bio',
    pages: [['w:syringe', 'a:medicVest', 'h:triageCap', 'b:triage', 'i:medkit', 's:resupply', 'i:ammo'], ['w:ar_compact', 'i:mend', 's:care_crate', 's:repair', 'p:adrenaline_link'], ['a:surgeon', 'h:surgeonHelm', 'c:nano_heart', 'h:pilot', 'x:hushcap', 'p:second_chance'], ['b:heron']] },
  { id: 'engineers', name: 'Combat Engineers', theme: 'Holding ground', res: 'alloy',
    pages: [['w:smg', 'a:fortifier', 'h:hardhatMk'], ['w:machine_pistol', 'x:angled_foregrip', 'i:foam', 's:gun_sentry', 's:flame_sentry'], ['w:smg_quiet', 'b:tool_rig', 'a:forge', 'h:forgeCowl', 'c:spine_brace', 's:barricades', 's:tar_pit', 's:sentry_drop', 'p:quick_hands', 'p:fieldworks'], ['s:rocket_sentry']] },
  { id: 'shock', name: 'Shock Trooper Division', theme: 'Front-line assault', res: 'alloy',
    pages: [['w:saber', 'w:shotgun', 'i:stun', 'h:bulwarkHelm'], ['a:breacherPlate', 'w:magnum', 'w:lmg', 'x:tight_choke'], ['w:breaching_shotgun', 'w:flamer', 'a:juggernaut', 'h:juggernautVisor', 'c:sprint_legs', 'w:shield', 'p:close_quarters', 'p:pack_tactics'], ['w:hammer']] },
  { id: 'marksman', name: 'Marksman Division', theme: 'Precision and vision', res: 'data',
    pages: [['w:battle_rifle', 'a:ghillie', 'b:lookout', 'h:spotterHood'], ['w:marksman_rifle', 'i:decoy', 'c:hawk_eyes', 'p:smooth_bolt'], ['w:sniper', 's:railgun_drop', 'c:stabilizer_arms', 'x:eagle_scope', 'x:steady_bipod', 'p:heavy_trace'], ['w:railgun']] },
  { id: 'explosives', name: 'Explosives Division', theme: 'Blowing things up', res: 'bio',
    pages: [['w:grenade_launcher', 'b:reload_rig', 'h:blastCap', 's:rocket_drop'], ['a:blastPlate', 'i:cluster', 's:minefield'], ['w:eat', 's:at_mines', 'a:ordnance', 'h:ordnanceHelm', 'p:safe_fuse', 'p:clear_zone'], ['w:rocket']] },
  { id: 'air', name: 'Air Wing', theme: 'Calls from above', res: 'data',
    pages: [['w:kestrel', 'a:skyrunner', 'h:skyrunnerVisor', 'x:skyline_comp'], ['i:haze', 'b:wing', 's:napalm', 'p:clear_head'], ['s:hailfall', 'x:quickdraw_mag', 'p:aerial_survey'], ['s:ironfall']] },
  { id: 'armored', name: 'Armored Division', theme: 'Vehicles and mechs (after the ship hub milestone)', res: 'alloy', pages: [[], [], [], []], locked: true },
];
// Finishing a division's crowning unlock earns a title (names follow the crown item; Doc can rename them).
export const CROWN_TITLES = { 'w:hammer': 'Hammerhand', 'w:railgun': 'Longbolt Ace', 's:rocket_sentry': 'Anvil Warden', 'w:rocket': 'Pike Master', 'b:heron': 'Heron Medic', 's:ironfall': 'Ironfall Caller' };
const KIND = { p: 'perk', x: 'attachment', w: 'weapon', s: 'support', i: 'item', a: 'armor', h: 'helmet', c: 'cyber', b: 'backpack' };
export function gearName(gid) {
  const [k, id] = gid.split(':');
  return k === 'p' ? PERKS[id].name : k === 'x' ? ATTACHMENTS[id].name : k === 'b' ? BACKPACKS[id].name : k === 'w' ? WEAPONS[id].name : k === 's' ? STRATAGEMS[id].name : k === 'i' ? ITEMS[id].name : k === 'a' ? ARMORS[id].name : k === 'h' ? HELMETS[id].name : CYBER_PARTS[id].name;
}
export function gearKind(gid) { return KIND[gid.split(':')[0]]; }
// What one item costs: scrap + the division's resource, plus that division's data packs where it needs them.
export function gearCost(div, page, profile = null, gid = null) {
  const c = PRICE_TIERS[priceTier(gid, page)];
  const base = div.res === 'scrap' ? { scrap: c.scrap + c.extra } : { scrap: c.scrap, [div.res]: c.extra };
  const k = 1 - 0.05 * (profile ? shipTier(profile, 'rnd') : 0);
  const out = Object.fromEntries(Object.entries(base).map(([r, v]) => [r, Math.ceil(v * k)]));
  if (c.packs && (page >= 3 || PACK_ITEMS.includes(gid))) out[packKey(div.id)] = c.packs;
  return out;
}
// Opening a page costs the division's data packs (Doc, 2026-12-07); level still gates it.
export function pageCost(div, page) { return PAGE_PACKS[page] ? { [packKey(div.id)]: PAGE_PACKS[page] } : {}; }
export function pageUnlocked(profile, div, page) { return page === 0 || !!profile.pages?.[`${div.id}:${page}`]; }
export function canOpenPage(profile, div, page) {
  if (div.locked || page === 0 || pageUnlocked(profile, div, page) || profile.level < PAGE_LEVELS[page]) return false;
  return Object.entries(pageCost(div, page)).every(([r, v]) => (profile.bank[r] ?? 0) >= v);
}
export function openPage(profile, div, page) {
  if (!canOpenPage(profile, div, page)) return false;
  for (const [r, v] of Object.entries(pageCost(div, page))) profile.bank[r] -= v;
  (profile.pages ||= {})[`${div.id}:${page}`] = true;
  return true;
}
export function pageOpen(profile, div, page) {
  if (div.locked) return false;
  if (profile.level < PAGE_LEVELS[page]) return false;
  return pageUnlocked(profile, div, page);
}
export function findGear(gid) {
  for (const div of DIVISIONS) for (let p = 0; p < div.pages.length; p++) if (div.pages[p].includes(gid)) return { div, page: p };
  return null;
}
export function canResearch(profile, gid) {
  if (profile.owned.includes(gid)) return false;
  const f = findGear(gid);
  if (!f || !pageOpen(profile, f.div, f.page)) return false;
  const cost = gearCost(f.div, f.page, profile, gid);
  return Object.entries(cost).every(([r, v]) => (profile.bank[r] ?? 0) >= v);
}
export function research(profile, gid) {
  if (!canResearch(profile, gid)) return false;
  const f = findGear(gid);
  for (const [r, v] of Object.entries(gearCost(f.div, f.page, profile, gid))) profile.bank[r] -= v;
  profile.owned.push(gid);
  return true;
}
// Gun Deck calls unlock with the deck's Mk (Doc, 2026-12-06): Guard Orbit at Mk I (a default for every player), then Rolling Salvo, Skybolt, Sunsweep, Sundering Volley.
export const DECK_CALLS = Object.keys(STRATAGEMS).filter((s) => STRATAGEMS[s].deck);
export function owns(profile, gid) {
  if (gid === 'g:barracks') return shipTier(profile, 'barracks') >= 1; // Garrison Drop comes with the Barracks deck
  if (gid.startsWith('s:') && STRATAGEMS[gid.slice(2)]?.deck) { const d = STRATAGEMS[gid.slice(2)].deck; return d === 1 || shipTier(profile, 'armament') >= d; }
  return BASIC_ISSUE.includes(gid) || profile.owned.includes(gid);
}

// ---- Profile -----------------------------------------------------------------------------
export function newProfile() {
  return {
    v: 1, level: 1, xp: 0, tree: ['start'], bank: zeroLoot(), pages: {}, owned: [],
    gear: { armor: 'cadet', helmet: 'cadet', look: { armor: 'cadet', helmet: 'cadet' }, cyber: {} },
    ship: { bridge: 0, armory: 0, rnd: 0, neural: 0, drop: 0, armament: 0, barracks: 0 }, shipName: 'SES Vanguard',
    missions: 0, wins: 0,
  };
}
export function fixProfile(p) {
  const base = newProfile();
  const out = { ...base, ...(p || {}) };
  out.bank = { ...base.bank, ...(out.bank || {}) };
  out.pages = { ...(out.pages || {}) };
  out.gear = { ...base.gear, ...(out.gear || {}), look: { ...base.gear.look, ...(out.gear?.look || {}) }, cyber: { ...(out.gear?.cyber || {}) } };
  out.ship = Object.fromEntries(SHIP_DECK_IDS.map((d) => [d, Math.max(0, Math.min(5, (out.ship?.[d] | 0)))]));
  out.shipName = String(out.shipName || base.shipName).slice(0, 24);
  out.level = Math.max(1, Math.min(MAX_LEVEL, out.level | 0 || 1));
  out.tree = (out.tree || ['start']).filter((id) => TREE_BY_ID[id]);
  if (!out.tree.includes('start')) out.tree.unshift('start');
  out.owned = (out.owned || []).filter((g) => findGear(g));
  for (const g of out.owned) { const f = findGear(g); if (f && f.page > 0) out.pages[`${f.div.id}:${f.page}`] = true; } // older saves: pages you already shop from stay open
  return out;
}
// Test mode profile: level cap, every research owned, every ship deck maxed, plenty of everything.
export function testProfile() {
  const p = newProfile();
  p.level = MAX_LEVEL; p.xp = 0; p.shipName = 'TEST SHIP';
  p.bank = Object.fromEntries(Object.keys(zeroLoot()).map((k) => [k, 99999]));
  for (const d of DIVISIONS) d.pages.forEach((_, i) => { p.pages[`${d.id}:${i}`] = true; });
  p.ship = Object.fromEntries(SHIP_DECK_IDS.map((d) => [d, 5]));
  p.tree = TREE.map((n) => n.id);
  p.owned = DIVISIONS.flatMap((d) => d.pages.flat());
  return p;
}
export function openCyberSlots(profile) { return profile.tree.filter((id) => TREE_BY_ID[id].cyberSlot).map((id) => TREE_BY_ID[id].cyberSlot); }

// Turn the profile (tree, gear) into the plain modifiers the simulation reads.
export function statsFor(profile) {
  const mods = {};
  for (const id of profile.tree) addMods(mods, TREE_BY_ID[id].mods);
  if (ARMORS[profile.gear.armor]) addMods(mods, ARMORS[profile.gear.armor].mods);
  if (HELMETS[profile.gear.helmet]) addMods(mods, HELMETS[profile.gear.helmet].mods);
  const slots = openCyberSlots(profile);
  for (const [slot, part] of Object.entries(profile.gear.cyber || {})) if (slots.includes(slot) && CYBER_PARTS[part]?.slot === slot) addMods(mods, CYBER_PARTS[part].mods);
  addMods(mods, shipMods(profile));
  mods.footstep = ARMORS[profile.gear.armor]?.steps ?? 8;
  mods.supportSlots = supportSlotsFor(profile.level);
  mods.itemSlots = 2 + (mods.itemSlots ?? 0);
  return mods;
}

// What the player can pick in the loadout screen right now.
export function available(profile) {
  const has = (g) => owns(profile, g);
  return {
    primary: PRIMARIES.filter((w) => has(`w:${w}`)),
    secondary: SECONDARIES.filter((w) => has(`w:${w}`)),
    support: SUPPORT_WEAPONS.filter((w) => has(`w:${w}`)),
    items: Object.keys(ITEMS).filter((i) => has(`i:${i}`)),
    backpack: Object.keys(BACKPACKS).filter((b) => b !== 'none' && has(`b:${b}`)),
    stratagems: Object.keys(STRATAGEMS).filter((s) => has(`s:${s}`) || (STRATAGEMS[s].needs && has(STRATAGEMS[s].needs))),
    armor: Object.keys(ARMORS).filter((a) => has(`a:${a}`)),
    helmet: Object.keys(HELMETS).filter((h) => has(`h:${h}`)),
    cyber: Object.keys(CYBER_PARTS).filter((c) => has(`c:${c}`)),
    perk: Object.keys(PERKS).filter((k) => PERKS[k].kind === 'personal' && has(`p:${k}`)),
    teamPerk: Object.keys(PERKS).filter((k) => PERKS[k].kind === 'team' && has(`p:${k}`)),
    attachment: Object.keys(ATTACHMENTS).filter((k) => has(`x:${k}`)),
    title: Object.entries(CROWN_TITLES).filter(([g]) => has(g)).map(([, t]) => t),
  };
}

// The mission build: loadout (clamped to what is owned and to the slots), modifiers, looks.
export function buildFor(profile, choice) {
  const av = available(profile);
  const mods = statsFor(profile);
  const pick = (v, list) => (list.includes(v) ? v : list[0]);
  const uniq = (list, allowed, n) => [...new Set((list || []).filter((x) => allowed.includes(x)))].slice(0, n);
  const loadout = {
    primary: pick(choice?.primary, av.primary),
    secondary: pick(choice?.secondary, av.secondary),
    support: null, // support weapons and backpacks arrive by call (Doc, 2026-12-07)
    backpack: 'none',
    items: uniq(choice?.items, av.items, mods.itemSlots),
    stratagems: uniq(choice?.stratagems, av.stratagems, mods.supportSlots),
    perk: av.perk.includes(choice?.perk) ? choice.perk : null,
    teamPerk: av.teamPerk.includes(choice?.teamPerk) ? choice.teamPerk : null,
    attach: {},
  };
  for (const slot of ['primary', 'secondary']) {
    const type = WEAPONS[loadout[slot]].type, seen = new Set(), list = [];
    for (const id of choice?.attach?.[slot] || []) {
      const a = ATTACHMENTS[id];
      if (a && av.attachment.includes(id) && a.types.includes(type) && !seen.has(a.slot)) { seen.add(a.slot); list.push(id); }
    }
    if (list.length) loadout.attach[slot] = list;
  }
  if (loadout.primary === 'shield' && WEAPONS[loadout.secondary].hands !== 1) loadout.secondary = av.secondary.find((w) => WEAPONS[w].hands === 1) ?? 'sidearm'; // a held shield leaves one hand
  if (!loadout.items.length) loadout.items = av.items.slice(0, mods.itemSlots);
  addMods(mods, BACKPACKS[loadout.backpack].mods);
  const look = { helmet: profile.gear.look.helmet, armor: profile.gear.look.armor, backpack: loadout.backpack, title: av.title.includes(profile.gear.title) ? profile.gear.title : '' };
  return { loadout, mods, look, level: profile.level };
}

// ---- After a mission ------------------------------------------------------------------------
// summary: { result, extracted (this player), objectivesDone, threat, waves, loot: {scrap, bio...} }
// A loss keeps its XP; loot only counts when this player extracted.
export function missionXp(summary) {
  let xp = XP.mission + XP.objective * (summary.objectivesDone ?? 0) + XP.perThreat * (summary.threat ?? 0) + XP.perWave * (summary.waves ?? 0) + XP.side * (summary.sides ?? 0);
  if (summary.extracted) xp += XP.extracted;
  return xp;
}
export function applyMission(profile, summary, rewardMult = 1) {
  const xp = Math.round(missionXp(summary) * (1 + xpBonus(profile)) * rewardMult);
  const before = profile.level;
  profile.xp += xp;
  while (profile.level < MAX_LEVEL && profile.xp >= xpToNext(profile.level)) { profile.xp -= xpToNext(profile.level); profile.level++; }
  if (profile.level >= MAX_LEVEL) profile.xp = 0;
  const banked = {};
  if (summary.extracted) for (const r of RESOURCE_IDS) { const v = Math.round((summary.loot?.[r] ?? 0) * rewardMult); if (v) { profile.bank[r] += v; banked[r] = v; } }
  profile.missions++;
  if (summary.result === 'win') profile.wins++;
  return { xp, levelsGained: profile.level - before, banked, newSlots: supportSlotsFor(profile.level) - supportSlotsFor(before) };
}

// ---- Bots ---------------------------------------------------------------------------------
// Bots join at a level with a preset build: the gear of every division page open at that level,
// and tree points walked along one or two branches they favour.
export function botProfile(seed, level) {
  const r = makeRng(`bot:${seed}`);
  const p = newProfile();
  p.level = level;
  for (const div of DIVISIONS) div.pages.forEach((page, i) => { if (!div.locked && level >= PAGE_LEVELS[i]) { p.owned.push(...page); p.pages[`${div.id}:${i}`] = true; } });
  const fav = [randPick(r, BRANCHES).id];
  if (rand01(r) < 0.5) fav.push(randPick(r, BRANCHES).id);
  let guard = 0;
  while (p.tree.length - 1 < pointsFor(level) && guard++ < 500) {
    const options = TREE.filter((n) => canAllocate(p, n.id));
    if (!options.length) break;
    const liked = options.filter((n) => fav.includes(n.branch) || n.kind === 'keystone');
    const pool = liked.length ? liked : options;
    pool.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    allocate(p, pool[randInt(r, Math.min(3, pool.length))].id);
  }
  const av = available(p);
  p.gear.armor = randPick(r, av.armor); p.gear.helmet = randPick(r, av.helmet);
  p.gear.look = { armor: p.gear.armor, helmet: p.gear.helmet };
  for (const slot of openCyberSlots(p)) { const part = av.cyber.find((c) => CYBER_PARTS[c].slot === slot); if (part) p.gear.cyber[slot] = part; }
  return p;
}
function rand01(r) { return randInt(r, 1000) / 1000; }
export function botBuild(seed, level) {
  const r = makeRng(`botgear:${seed}`);
  const p = botProfile(seed, level);
  const av = available(p);
  const mods = statsFor(p);
  const shuffled = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = randInt(r, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return buildFor(p, {
    primary: randPick(r, av.primary), secondary: randPick(r, av.secondary),
    items: shuffled(av.items).slice(0, mods.itemSlots), stratagems: shuffled(av.stratagems).slice(0, mods.supportSlots),
  });
}

// ---- Difficulty tiers ------------------------------------------------------------------------
// Real power growth needs the bugs to grow too. Each tier recommends a level; higher tiers scale
// the swarm's budgets and health. Tuned so a squad at the recommended level wins about a quarter.
export function recommendedTier(level) { let t = 0; TIERS.forEach((x, i) => { if (level >= x.level) t = i; }); return t; }
