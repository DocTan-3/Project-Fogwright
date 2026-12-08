import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, STRATAGEMS, ITEMS } from '../src/config.js';
import { gearCost, openPage,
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
  createMission({ pods: false, seed: 'l1', players: [b] }); // the sim accepts it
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

test('R&D: pages open with data packs and level; research spends resources and packs', () => {
  const p = newProfile();
  const med = DIVISIONS.find((d) => d.id === 'medical');
  assert.equal(pageOpen(p, med, 0), false, 'level 1 sees no pages');
  p.level = 2; p.bank = { ...p.bank, scrap: 1000, bio: 1000, alloy: 1000, data: 1000 };
  assert.ok(pageOpen(p, med, 0));
  assert.ok(research(p, 'i:medkit'));
  assert.deepEqual(gearCost(med, 0, null, 'i:medkit'), { scrap: 30, bio: 10 }, 'page 1 items are price tier 1');
  assert.equal(research(p, 'a:lifeline'), false, 'page 2 locked');
  p.level = 8;
  assert.equal(pageOpen(p, med, 1), false, 'page 2 needs its data packs');
  assert.equal(openPage(p, med, 1), false, 'no packs yet');
  p.bank.pk_medical = 7;
  assert.ok(openPage(p, med, 1));
  assert.equal(p.bank.pk_medical, 2, 'page 2 costs 5 packs');
  assert.ok(pageOpen(p, med, 1));
  assert.ok(research(p, 's:resupply'));
  assert.ok(available(p).stratagems.includes('resupply'));
  assert.ok(p.bank.scrap < 1000 && p.bank.bio < 1000);
});

test('price tiers: pack items and the crown cost data packs, tight choke and foregrip are tier 2', () => {
  const sh = DIVISIONS.find((d) => d.id === 'shock'), eng = DIVISIONS.find((d) => d.id === 'engineers');
  assert.deepEqual(gearCost(sh, 2, null, 'w:breaching_shotgun'), { scrap: 120, alloy: 50, pk_shock: 3 });
  assert.deepEqual(gearCost(sh, 2, null, 'w:shield'), { scrap: 120, alloy: 50 }, 'not a pack item');
  assert.deepEqual(gearCost(sh, 3, null, 'w:hammer'), { scrap: 250, alloy: 100, pk_shock: 6 });
  assert.deepEqual(gearCost(sh, 1, null, 'x:tight_choke'), { scrap: 60, alloy: 25 });
  assert.deepEqual(gearCost(eng, 1, null, 'x:angled_foregrip'), { scrap: 60, alloy: 25 });
});

test('every weapon, support call, item, armor and cybernetic part can be unlocked somewhere', () => {
  const all = new Set([...BASIC_ISSUE, ...DIVISIONS.flatMap((d) => d.pages.flat())]);
  for (const w of Object.keys(WEAPONS)) if (!['eat', 'railgun'].includes(w)) assert.ok(all.has(`w:${w}`), w);
  for (const s of Object.keys(STRATAGEMS)) if (!STRATAGEMS[s].deck && !STRATAGEMS[s].needs) assert.ok(all.has(`s:${s}`), s); // Gun Deck calls unlock with the deck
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

test('nothing is carried at the start; backpack and support weapon calls drop pickups and equip on contact', async () => {
  const { createMission, step } = await import('../src/sim.js');
  const { buildFor } = await import('../src/progression.js');
  const p = newProfile(); p.level = 20;
  p.owned.push('b:wing', 'w:rocket', 'b:reload_rig');
  const b = buildFor(p, { support: 'rocket', backpack: 'wing' });
  assert.equal(b.loadout.support, null); assert.equal(b.loadout.backpack, 'none');
  const av = available(p).stratagems;
  assert.ok(av.includes('pack_wing') && av.includes('pike_drop'));
  const st = createMission({ pods: false, seed: 7, players: [{ loadout: { ...b.loadout, stratagems: ['pack_wing', 'pike_drop'] }, mods: b.mods, look: b.look }] });
  const h = st.players[0];
  assert.equal(h.backpack, 'none'); assert.equal(h.guns[2], null);
  step(st, { [h.id]: { strat: { slot: 0, x: h.x + 2, y: h.y } } });
  for (let i = 0; i < 100; i++) step(st, {});
  assert.ok(st.pickups.some((k) => k.kind === 'pack' && k.pack === 'wing'), 'wing pack landed');
  h.x = st.pickups.find((k) => k.kind === 'pack').x; h.y = st.pickups.find((k) => k.kind === 'pack').y;
  assert.equal(st.pickups.find((k) => k.kind === 'pack').owner, h.id, 'the caller has first claim for 10 s');
  step(st, {});
  assert.equal(h.backpack, 'wing'); assert.equal(h.look.backpack, 'wing');
});

test('missions scatter data packs for every division type and they bank on extraction', async () => {
  const { createMission } = await import('../src/sim.js');
  const st = createMission({ pods: false, seed: 3, players: [{}] });
  const packs = st.pickups.filter((k) => k.kind === 'loot' && k.res.startsWith('pk_'));
  assert.ok(packs.length >= 2, 'some packs on the map');
  const pr = newProfile(); pr.level = 5;
  applyMission(pr, { result: 'win', extracted: true, loot: { pk_air: 2, scrap: 10 } });
  assert.equal(pr.bank.pk_air, 2);
});
