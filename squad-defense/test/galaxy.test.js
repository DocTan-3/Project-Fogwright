import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GALAXIES, ORDERS, emptyCampaign, galaxyOpen, ordersIn, planetsIn, orderPlanet, scanPlanet, canScan, scanLeftMs, SCAN_COOLDOWN_MS,
  siteReport, missionOpts, featuresOfMap, rewardMult, recordMission, chainProgress, RARE_REVEAL_BRIDGE_TIER,
} from '../src/galaxy.js';
import { createMission } from '../src/sim.js';
import { newProfile } from '../src/progression.js';
import { buildSquad } from '../src/mission.js';

test('only the first galaxy is open; High Command orders open the others', () => {
  const c = emptyCampaign();
  assert.deepEqual(GALAXIES.filter((g) => galaxyOpen(c, g.id)).map((g) => g.id), ['aldenmoor']);
  assert.deepEqual(planetsIn(c, 'caravel'), []);
  c.done.push('relief-calder');
  assert.ok(galaxyOpen(c, 'caravel'));
  assert.equal(planetsIn(c, 'caravel')[0].name, 'Dunmore');
});

test('orders come in sequence and a done order is not offered again', () => {
  const c = emptyCampaign();
  assert.deepEqual(ordersIn(c, 'aldenmoor').map((o) => o.id), ['relief-calder']);
  c.done.push('relief-calder');
  assert.deepEqual(ordersIn(c, 'aldenmoor').map((o) => o.id), ['wexford-sweep']);
});

test('a scanned planet is fixed by its seed and starts with a catalogue code', () => {
  const a = scanPlanet('seed-1', 'aldenmoor'), b = scanPlanet('seed-1', 'aldenmoor'), c = scanPlanet('seed-2', 'aldenmoor');
  assert.deepEqual(a, b);
  assert.notEqual(a.seed, c.seed);
  assert.match(a.name, /^K-\d{4}$/);
  assert.ok(a.chain.length >= 2 && a.chain.length <= 3);
  for (const bio of a.biomes) assert.notEqual(bio, 'dust');
});

test('the scanner has a 15 second cooldown', () => {
  assert.equal(SCAN_COOLDOWN_MS, 15000);
  assert.ok(!canScan(14999, 0));
  assert.ok(canScan(15000, 0));
  assert.equal(scanLeftMs(5000, 0), 10000);
});

test('the site report matches the map the mission really builds', () => {
  const p = orderPlanet(ORDERS[1]); // Wexford, marsh
  const level = 2;
  const idx = p.chain.findIndex((k) => k === 'op');
  const rep = siteReport(p, idx, level);
  const o = missionOpts(p, idx, level);
  const players = buildSquad(o.seed, 4, null);
  const st = createMission({ seed: o.seed, mode: o.mode, difficulty: o.difficulty, players, biomeOnly: o.biomeOnly });
  assert.deepEqual(rep.features.map((f) => f.id), featuresOfMap(st.map).map((f) => f.id), 'a briefed report lists every feature of the real map');
  assert.deepEqual(rep.biomes, st.map.biomeNames);
  assert.ok(rep.features.some((f) => f.id === 'sacs'), 'a marsh planet has spore sacs');
  assert.ok(rep.features.every((f) => f.confidence === 'confirmed'), 'campaign planets are briefed');
});

test('scanned planets hide rare features until the Bridge is Mk III', () => {
  let planet;
  for (let i = 0; i < 200 && !planet; i++) { const p = scanPlanet(`t${i}`, 'aldenmoor'); if (p.biomes.includes('hive') && p.chain.includes('op')) planet = p; }
  assert.ok(planet);
  const idx = planet.chain.indexOf('op');
  const low = siteReport(planet, idx, 2, newProfile());
  assert.ok(!low.features.some((f) => f.rare));
  assert.ok(low.features.every((f) => f.confidence === 'probable'));
  const hi = newProfile(); hi.ship = { bridge: RARE_REVEAL_BRIDGE_TIER };
  const high = siteReport(planet, idx, 2, hi);
  assert.ok(high.features.some((f) => f.id === 'broodMouth'), 'Mk III shows the brood mouth');
});

test('difficulty pays a bonus and a cleared chain adds more on its last mission', () => {
  assert.equal(rewardMult(1, false, false), 1);
  assert.equal(rewardMult(5, false, false), 2);
  assert.equal(rewardMult(2, true, true), 1 + 0.15 + 0.25);
  assert.equal(rewardMult(2, true, false), 1.15);
});

test('only campaign planets remember progress', () => {
  const c = emptyCampaign();
  const cal = orderPlanet(ORDERS[0]);
  assert.deepEqual(recordMission(c, cal, 0, true), { chainDone: false, next: 1 });
  assert.equal(chainProgress(c, cal), 1);
  recordMission(c, cal, 1, true);
  const done = recordMission(c, cal, 2, true);
  assert.ok(done.chainDone);
  assert.ok(c.done.includes('relief-calder'));
  const s = scanPlanet('x', 'aldenmoor');
  recordMission(c, s, 0, true); recordMission(c, s, 1, true);
  assert.equal(chainProgress(c, s), 0);
  assert.equal(Object.keys(c.progress).length, 1);
  // a loss does not move the chain
  const w = orderPlanet(ORDERS[1]);
  assert.deepEqual(recordMission(c, w, 0, false), { chainDone: false, next: 0 });
});
