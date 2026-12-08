// Galaxies, planets, High Command orders and the ship's scanner. Pure and deterministic: the same planet
// seed always gives the same planet, and the site report is read from the map the mission will really use.
//
// Design (Doc Tan, 2026-12-08): galaxy -> planet -> a short chain of 2-3 missions. High Command orders open
// galaxies and are the only planets that remember what you did. The scanner makes random, fresh planets
// (15 s cooldown, no cost) for grinding. The report shown before launch is partial: a better Bridge deck
// reveals the rarer features. Bugs only.

import { generateOpMap } from './opmap.js';
import { BIOME_IDS, OPS, difficultyLevel } from './config.js';
import { makeRng, rand, randInt, randPick } from './rng.js';
import { shipTier } from './progression.js';

export const SCAN_COOLDOWN_MS = 15000;
export const RARE_REVEAL_BRIDGE_TIER = 3; // Bridge Mk III shows rare features on scanned planets
export const CHAIN_BONUS = 0.25; // extra reward on the last mission of a cleared chain (proposed)
export const REWARD_BONUS = [0, 0.15, 0.35, 0.6, 1.0]; // by difficulty 1 to 5 (proposed)

// Placeholder names, Doc to replace. type picks the drawn shape of the galaxy.
export const GALAXIES = [
  { id: 'aldenmoor', name: 'Aldenmoor', type: 'spiral', open: true },
  { id: 'caravel', name: 'Caravel', type: 'barred', open: false },
  { id: 'hesperon', name: 'Hesperon', type: 'ring', open: false },
  { id: 'dunmarrow', name: 'Dunmarrow', type: 'irregular', open: false },
];

// Mission kinds a chain can hold. 'op' = operation on a big map, 'defense' = hold the base.
export const CHAIN_KINDS = {
  hold: { mode: 'defense', name: 'Hold the base', icon: 'hold' },
  op: { mode: 'op', name: 'Operation', icon: 'uplink' },
  nests: { mode: 'op', name: 'Nest hunt', icon: 'nest' },
};

// Campaign planets. Names are old-world places from High Command; each order opens one more galaxy.
export const ORDERS = [
  { id: 'relief-calder', galaxy: 'aldenmoor', name: 'Relief of Calder', planet: { id: 'calder', name: 'Calder', biomes: [], seed: 'cal-der-1', pos: [0.28, 0.28] }, chain: ['hold', 'op', 'nests'], unlocks: 'caravel' },
  { id: 'wexford-sweep', galaxy: 'aldenmoor', name: 'Wexford Sweep', planet: { id: 'wexford', name: 'Wexford', biomes: ['marsh'], seed: 'wex-ford-1', pos: [0.62, 0.22] }, chain: ['op', 'op'], unlocks: 'hesperon', after: 'relief-calder' },
  { id: 'dunmore-breach', galaxy: 'caravel', name: 'Dunmore Breach', planet: { id: 'dunmore', name: 'Dunmore', biomes: ['hive'], seed: 'dun-more-1', pos: [0.36, 0.58] }, chain: ['hold', 'op', 'nests'], unlocks: 'dunmarrow' },
];

export function emptyCampaign() { return { done: [], progress: {}, scanned: [], named: {} }; }

export function galaxyOpen(campaign, id) {
  const g = GALAXIES.find((x) => x.id === id);
  if (!g) return false;
  if (g.open) return true;
  return ORDERS.some((o) => o.unlocks === id && campaign.done.includes(o.id));
}

// Orders offered in a galaxy: not done, and the order they follow (if any) is done.
export function ordersIn(campaign, galaxyId) {
  return ORDERS.filter((o) => o.galaxy === galaxyId && !campaign.done.includes(o.id) && (!o.after || campaign.done.includes(o.after)));
}

// A planet is a plain object { id, name, kind, biomes, seed, chain, galaxy, pos, order? }.
export function orderPlanet(order) {
  const p = order.planet;
  return { id: p.id, name: p.name, kind: 'campaign', galaxy: order.galaxy, biomes: p.biomes, seed: p.seed, chain: order.chain.slice(), pos: p.pos, order: order.id, orderName: order.name };
}

// A scanned planet: random but fully fixed by its seed. Starts with a catalogue code, not a name.
export function scanPlanet(scanSeed, galaxyId) {
  const r = makeRng(`scan:${scanSeed}`);
  const code = `K-${String(100 + randInt(r, 900)).padStart(3, '0')}${randInt(r, 10)}`;
  const nBio = rand(r) < 0.4 ? 0 : rand(r) < 0.75 ? 1 : 2;
  const pool = BIOME_IDS.filter((b) => b !== 'dust');
  const biomes = [];
  while (biomes.length < nBio) { const b = randPick(r, pool); if (!biomes.includes(b)) biomes.push(b); }
  const len = rand(r) < 0.5 ? 2 : 3;
  const chain = [];
  for (let i = 0; i < len; i++) chain.push(i === 0 && rand(r) < 0.35 ? 'hold' : i === len - 1 && rand(r) < 0.5 ? 'nests' : 'op');
  return { id: `scan-${scanSeed}`, name: code, kind: 'scanned', galaxy: galaxyId, biomes, seed: `scan-${scanSeed}`, chain, pos: [0.12 + 0.76 * rand(r), 0.15 + 0.7 * rand(r)] };
}

// Scanner: one scan per cooldown. Returns the next scan seed or null while cooling down.
export function canScan(now, lastScanAt) { return now - lastScanAt >= SCAN_COOLDOWN_MS; }
export function scanLeftMs(now, lastScanAt) { return Math.max(0, SCAN_COOLDOWN_MS - (now - lastScanAt)); }

// All planets the player can pick in a galaxy: open orders, completed campaign planets (fresh, no memory
// beyond liberated), and scanned planets for this galaxy.
export function planetsIn(campaign, galaxyId) {
  if (!galaxyOpen(campaign, galaxyId)) return [];
  const list = ordersIn(campaign, galaxyId).map(orderPlanet);
  for (const s of campaign.scanned) if (s.galaxy === galaxyId) list.push(scanPlanet(s.seed, galaxyId));
  return list;
}

// ---- Missions of a chain ----------------------------------------------------------------------------------
export function chainStep(planet, index) {
  const kind = CHAIN_KINDS[planet.chain[index]];
  return { index, kind: planet.chain[index], name: kind.name, mode: kind.mode, icon: kind.icon, seed: `${planet.seed}:${index}` };
}

// The createMission options of one chain step at a difficulty. The report below builds its map from the
// same numbers, so what you are told is what you land on.
export function missionOpts(planet, index, difficulty) {
  const step = chainStep(planet, index);
  const level = difficultyLevel(difficulty);
  const lv = OPS.levels[level];
  const only = planet.biomes.slice(0, Math.max(0, lv.biomes - 1));
  return { seed: step.seed, mode: step.mode, difficulty: level, biomeOnly: only, lv, step };
}

// ---- Site report ------------------------------------------------------------------------------------------
// Features read from the real map. rare ones are hidden on scanned planets until the Bridge is Mk III.
const FEATURES = [
  { id: 'cliffs', name: 'Cliff lines', icon: 'cliff', rare: false },
  { id: 'vents', name: 'Fire vents', icon: 'vent', rare: true },
  { id: 'broodMouth', name: 'Brood mouth', icon: 'mouth', rare: true },
  { id: 'pods', name: 'Brood pods', icon: 'mouth', rare: false },
  { id: 'sacs', name: 'Spore sacs', icon: 'nest', rare: false },
  { id: 'crash', name: 'Crash site', icon: 'pin', rare: true },
  { id: 'mud', name: 'Mud flats', icon: 'geyser', rare: false },
];

export function featuresOfMap(map) {
  const count = (type) => (map.spawners || []).filter((s) => s.type === type).length;
  let cliffTiles = 0, mud = 0;
  for (let i = 0; i < map.cliff.length; i++) if (map.cliff[i]) cliffTiles++;
  if (map.mud) for (let i = 0; i < map.mud.length; i++) if (map.mud[i]) mud++;
  const n = {
    cliffs: cliffTiles > 40 ? 1 : 0,
    vents: count('vent'),
    broodMouth: count('brood_mouth'),
    pods: count('brood_pod') + count('hard_pod'),
    sacs: count('spore_sac'),
    crash: (map.salvage || []).length,
    mud: mud > 60 ? 1 : 0,
  };
  return FEATURES.filter((f) => n[f.id] > 0).map((f) => ({ ...f, count: n[f.id] }));
}

// Report for one chain step: { features: [{...feature, shown, confidence}], hidden, biomes, size }.
// Campaign planets come with a High Command briefing: everything shown, confirmed. Scanned planets show
// common features as "probable"; rare ones appear only with a Bridge Mk III or better.
export function siteReport(planet, index, difficulty, profile = null) {
  const o = missionOpts(planet, index, difficulty);
  if (o.step.mode !== 'op') return { features: [], hidden: 0, biomes: ['dust'], size: null, note: 'Defense: no map report' };
  const map = generateOpMap(o.seed, { w: o.lv.w, h: o.lv.h, objectives: o.lv.objectives, biomes: o.lv.biomes, only: o.biomeOnly });
  const all = featuresOfMap(map);
  const tier = profile ? shipTier(profile, 'bridge') : 0;
  const briefed = planet.kind === 'campaign';
  const features = [];
  let hidden = 0;
  for (const f of all) {
    if (f.rare && !briefed && tier < RARE_REVEAL_BRIDGE_TIER) { hidden++; continue; }
    features.push({ ...f, confidence: briefed ? 'confirmed' : 'probable' });
  }
  return { features, hidden, biomes: map.biomeNames, size: [o.lv.w, o.lv.h] };
}

// Reward multiplier for the mission just finished: difficulty ladder, plus the chain bonus on the last step.
export function rewardMult(difficulty, isLastOfChain, chainCleared) {
  return 1 + REWARD_BONUS[difficultyLevel(difficulty) - 1] + (isLastOfChain && chainCleared ? CHAIN_BONUS : 0);
}

// ---- Campaign progress ------------------------------------------------------------------------------------
// Campaign planets remember their chain step; scanned planets never do. Returns the new status.
export function recordMission(campaign, planet, index, won) {
  if (!won) return { chainDone: false, next: index };
  const last = index >= planet.chain.length - 1;
  if (planet.kind === 'campaign') {
    campaign.progress[planet.order] = last ? planet.chain.length : index + 1;
    if (last && !campaign.done.includes(planet.order)) campaign.done.push(planet.order);
  }
  return { chainDone: last, next: last ? index : index + 1 };
}
export function chainProgress(campaign, planet) {
  return planet.kind === 'campaign' ? Math.min(planet.chain.length - 1, campaign.progress[planet.order] ?? 0) : 0;
}
