import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, STRATAGEMS, ITEMS } from '../src/config.js';
import {
  BASIC_ISSUE, CYBER_PARTS, DIVISIONS, MAX_LEVEL, RESPEC_COST, TREE, TREE_BY_ID, allocate, applyMission, available, botBuild,
  buildFor, canAllocate, fixProfile, gearName, newProfile, openCyberSlots, pageOpen, refund, research, statsFor, supportSlotsFor, xpToNext,
} from '../src/progression.js';
import { BUG_ARMOR } from '../art/bugs.js';
import { ENEMIES } from '../src/config.js';
import { createMission } from '../src/sim.js';

test('a level 1 cadet has basic issue only and no support slots', () => {
  const p = newProfile();
  const av = available(p);
  assert.deepEqual(av.primary, ['assault_rifle', 'carbine']);
  assert.deepEqual(av.secondary, ['sidearm']);
  assert.deepEqual(av.items, ['frag']);
  assert.deepEqual(av.stratagems, ['guard_orbit'], 'Guard Orbit is a default call for everyone');
  const b = buildFor(p, { stratagems: ['napalm'] });
  assert.equal(b.mods.supportSlots, 0);
  assert.deepEqual(b.loadout.stratagems, []);
  createMission({ seed: 'l1', players: [b] }); // the sim accepts it
});

test('support slots open at levels 2, 5, 10, 15 and 20 only', () => {
  const got = [1, 2, 4, 5, 9, 10, 15, 19, 20, 60].map(supportSlotsFor);
  assert.deepEqual(got, [0, 1, 1, 2, 2, 3, 4, 4, 5, 5]);
});

test('the tree: about 200 nodes, connected, five branches, cybernetic slots far out', () => {
  assert.ok(TREE.length >= 190 && TREE.length <= 210, `${TREE.length} nodes`);
  const seen = new Set(['start']); const todo = ['start'];
  while (todo.length) for (const l of TREE_BY_ID[todo.pop()].links) if (!seen.has(l)) { seen.add(l); todo.push(l); }
  assert.equal(seen.size, TREE.length, 'every node reachable from the start');
  assert.equal(TREE.filter((n) => n.cyberSlot).length, 5);
  for (const n of TREE) for (const l of n.links) assert.ok(TREE_BY_ID[l].links.includes(n.id), 'links go both ways');
});

test('points: one per level after 1, only next to taken nodes; refunds cost scrap and keep the tree connected', () => {
  const p = newProfile();
  assert.equal(canAllocate(p, 'lifeline_gate'), false, 'level 1 has no points');
  p.level = 4;
  assert.ok(allocate(p, 'lifeline_gate'));
  assert.equal(allocate(p, 'lifeline_1_5'), false, 'not adjacent');
  assert.ok(allocate(p, 'lifeline_1_0'));
  assert.ok(allocate(p, 'lifeline_1_1'));
  assert.equal(allocate(p, 'lifeline_1_2'), false, 'out of points');
  assert.equal(refund(p, 'lifeline_1_1'), false, 'no scrap');
  p.bank.scrap = RESPEC_COST * 2;
  assert.equal(refund(p, 'lifeline_gate'), false, 'would cut the tree');
  assert.ok(refund(p, 'lifeline_1_1'));
  assert.equal(p.bank.scrap, RESPEC_COST);
  const mods = statsFor(p);
  assert.ok(mods.healDone > 0, 'lifeline nodes power up healing');
});

test('XP: missions level you up, losses keep XP but lose loot', () => {
  const p = newProfile();
  const r = applyMission(p, { result: 'lose', extracted: false, objectivesDone: 2, threat: 3, loot: { scrap: 40 } });
  assert.ok(r.xp > 0);
  assert.equal(p.bank.scrap, 0, 'carried loot lost');
  applyMission(p, { result: 'win', extracted: true, objectivesDone: 3, threat: 5, loot: { scrap: 50, bio: 10 } });
  assert.equal(p.bank.scrap, 50);
  assert.equal(p.bank.bio, 10);
  assert.ok(p.level >= 2);
  let total = 0; for (let l = 1; l < MAX_LEVEL; l++) total += xpToNext(l);
  assert.ok(total / 600 > 150 && total / 600 < 400, 'level 60 is a long grind (150-400 good missions)');
});

test('R&D: pages open in order by level and purchases; research spends resources', () => {
  const p = newProfile();
  const med = DIVISIONS.find((d) => d.id === 'medical');
  assert.equal(pageOpen(p, med, 0), false, 'level 1 sees no pages');
  p.level = 2; p.bank = { scrap: 1000, bio: 1000, alloy: 1000, data: 1000 };
  assert.ok(pageOpen(p, med, 0));
  assert.ok(research(p, 'i:medkit'));
  assert.equal(research(p, 'a:lifeline'), false, 'page 2 locked');
  p.level = 8;
  assert.equal(pageOpen(p, med, 1), false, 'needs half of page 1 owned');
  assert.ok(research(p, 's:resupply'));
  assert.equal(pageOpen(p, med, 1), false, 'two of seven is not half');
  assert.ok(research(p, 'w:syringe'));
  assert.ok(research(p, 'a:medicVest'));
  assert.ok(pageOpen(p, med, 1), 'four of seven is half');
  assert.ok(available(p).stratagems.includes('resupply'));
  assert.ok(p.bank.scrap < 1000 && p.bank.bio < 1000);
});

test('every weapon, support call, item, armor and cybernetic part can be unlocked somewhere', () => {
  const all = new Set([...BASIC_ISSUE, ...DIVISIONS.flatMap((d) => d.pages.flat())]);
  for (const w of Object.keys(WEAPONS)) if (!['eat', 'railgun'].includes(w)) assert.ok(all.has(`w:${w}`), w);
  for (const s of Object.keys(STRATAGEMS)) if (!STRATAGEMS[s].deck) assert.ok(all.has(`s:${s}`), s); // Gun Deck calls unlock with the deck
  for (const i of Object.keys(ITEMS)) assert.ok(all.has(`i:${i}`), i);
  for (const c of Object.keys(CYBER_PARTS)) assert.ok(all.has(`c:${c}`), c);
  for (const g of all) assert.ok(gearName(g));
});

test('cybernetic parts only work in a slot opened on the tree', () => {
  const p = newProfile();
  p.gear.cyber.legs = 'sprint_legs';
  assert.ok(!(statsFor(p).run > 0));
  p.tree.push('cyber_legs');
  assert.deepEqual(openCyberSlots(p), ['legs']);
  assert.ok(statsFor(p).run > 0);
});

test('bots get a preset build for their level; old profiles load', () => {
  const b1 = botBuild('a', 1), b20 = botBuild('a', 20);
  assert.equal(b1.loadout.stratagems.length, 0);
  assert.equal(b20.loadout.stratagems.length, 5);
  assert.deepEqual(botBuild('a', 20), b20, 'deterministic');
  const p = fixProfile({ level: 999, tree: ['start', 'nope'], bank: { scrap: 5 } });
  assert.equal(p.level, MAX_LEVEL);
  assert.deepEqual(p.tree, ['start']);
  assert.equal(p.bank.bio, 0);
});

test('art armor values match the game armor', () => {
  for (const [id, e] of Object.entries(ENEMIES)) {
    const a = BUG_ARMOR[id];
    assert.ok(a, id);
    assert.deepEqual([a.front, a.side, a.rear], e.armor, id);
  }
});
