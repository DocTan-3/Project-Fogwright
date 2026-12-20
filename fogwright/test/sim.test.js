import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, serialize, deserialize, applyCommand } from '../src/sim.js';
import { HOUR, GEAR } from '../src/config.js';
import { hourOf, isNight } from '../src/core.js';
import { generateSite } from '../src/gen.js';
import { reachable, walkable } from '../src/map.js';
import { autopilot } from '../tools/autopilot.mjs';

const run = (s, ticks, ap) => { for (let i = 0; i < ticks && !s.over; i++) step(s, ap ? ap(s) : s.dec.pending ? [{ type: 'decide', i: -1 }] : []); return s; };

test('same seed and commands give the same game', () => {
  const a = createGame({ seed: 'det' }), b = createGame({ seed: 'det' });
  run(a, HOUR * 20, autopilot(a)); run(b, HOUR * 20, autopilot(b));
  assert.equal(serialize(a), serialize(b));
});

test('save and load round trip continues identically', () => {
  const a = createGame({ seed: 'save' });
  const ap = autopilot(a);
  run(a, HOUR * 6, ap);
  const b = deserialize(serialize(a));
  run(a, HOUR * 6); run(b, HOUR * 6);
  assert.equal(serialize(a), serialize(b));
});

test('four survivors (you among them) with stats, a trait and clothes', () => {
  const s = createGame({ seed: 'start' });
  assert.equal(s.colonists.length, 4);
  assert.equal(s.colonists.filter((c) => c.player).length, 1);
  for (const c of s.colonists) {
    for (const k of ['str', 'agi', 'grit', 'wits', 'care']) assert.ok(c.stats[k] >= 1 && c.stats[k] <= 10);
    assert.ok(c.trait);
    assert.ok(c.gear.body, 'everyone starts dressed');
  }
});

test('colonists build blueprints and gather on their own', () => {
  const s = createGame({ seed: 'build' });
  const camp = s.maps.camp;
  const fire = camp.structs.find((x) => x.kind === 'campfire');
  applyCommand(s, { type: 'build', kind: 'bed', tiles: [[fire.tx + 2, fire.ty + 3]] });
  applyCommand(s, { type: 'build', kind: 'wall', tiles: [[fire.tx - 3, fire.ty - 3], [fire.tx - 2, fire.ty - 3]] });
  run(s, HOUR * 6);
  assert.equal(camp.structs.filter((x) => !x.built).length, 0, 'all blueprints built');
  assert.ok(s.stock.wood > 0);
});

test('the Fog brings waves at night', () => {
  const s = createGame({ seed: 'night' });
  run(s, HOUR * 15, autopilot(s));
  assert.ok(isNight(s));
  assert.ok(s.zombies.filter((z) => z.map === 'camp').length >= 2);
});

test('force-wear locks the slot; colonists otherwise pick better gear', () => {
  const s = createGame({ seed: 'wear' });
  s.gear.push({ uid: 9001, kind: 'vest' });
  const c = s.colonists[0];
  applyCommand(s, { type: 'wear', id: c.id, uid: 9001 });
  run(s, HOUR * 1);
  assert.equal(c.gear.body.kind, 'vest');
  assert.equal(c.forced.body, true);
  // an unforced colonist takes a clearly better weapon from the stockpile
  s.gear.push({ uid: 9002, kind: 'machete' });
  run(s, HOUR * 1);
  assert.ok(s.colonists.some((q) => q.gear.weapon && q.gear.weapon.kind === 'machete'));
});

test('a party travels to a place, searches it and comes home with loot; camp keeps running', () => {
  const s = createGame({ seed: 'trip' });
  const ids = s.colonists.slice(0, 2).map((c) => c.id);
  applyCommand(s, { type: 'send', ids, dest: 'house' });
  let reached = false;
  for (let i = 0; i < HOUR * 14 && !s.over; i++) {
    step(s, s.dec.pending ? [{ type: 'decide', i: -1 }] : []);
    if (s.colonists.some((c) => c.map === 'house')) reached = true;
  }
  assert.ok(reached, 'reached the house');
  assert.ok(s.maps.house.nodes.some((n) => n.kind === 'container' && n.searched), 'searched something');
  const home = s.colonists.filter((c) => ids.includes(c.id) && !c.dead);
  assert.ok(home.every((c) => c.map === 'camp' || c.map === null), 'heading or back home');
});

test('every place map has reachable doors and containers', () => {
  for (const t of ['house', 'gas', 'farm', 'pharmacy', 'police']) {
    const m = generateSite('seedx', t);
    const ex = m.exit;
    const cont = m.nodes.filter((n) => n.kind === 'container');
    assert.ok(cont.length >= 2, `${t} has containers`);
    const ok = cont.filter((n) => reachable(m, ex.tx, ex.ty - 1, n.tx, n.ty)).length;
    assert.equal(ok, cont.length, `${t}: ${ok}/${cont.length} containers reachable`);
  }
});

test('hits land on body parts, which slow and weaken a colonist and heal over time', async () => {
  const { hurtColonist, speedOf, workMult } = await import('../src/core.js');
  const s = createGame({ seed: 'parts' });
  const c = s.colonists[0];
  c.stats.agi = 0; // no dodging for the test
  const v0 = speedOf(s, c), w0 = workMult(c, 'str');
  c.parts.lleg = 40; c.parts.rleg = 30; c.parts.larm = 30;
  assert.ok(speedOf(s, c) < v0 * 0.8, 'hurt legs slow them down');
  assert.ok(workMult(c, 'str') < w0, 'hurt arms slow their work');
  const before = { ...c.parts };
  for (let i = 0; i < 5; i++) hurtColonist(s, c, 5, null);
  assert.ok(Object.keys(c.parts).some((p) => c.parts[p] > before[p]) || c.dead, 'a hit raised some part damage');
  const total = () => Object.values(c.parts).reduce((a, b) => a + b, 0);
  const t0 = total();
  run(s, HOUR * 3);
  assert.ok(c.dead || total() < t0, 'wounds heal');
});

test('amputation saves a colonist bitten on a limb', () => {
  const s = createGame({ seed: 'amp' });
  const c = s.colonists[0];
  c.infected = { part: 'larm', at: 0, turnAt: HOUR * 10 };
  applyCommand(s, { type: 'amputate', id: c.id });
  run(s, HOUR * 4);
  assert.equal(c.infected, null);
  assert.ok(c.missing.includes('larm'));
  assert.equal(c.parts.larm, 35);
  assert.ok(!c.dead);
});

test('keep-in-stock orders queue crafting on their own until the goal is met', () => {
  const s = createGame({ seed: 'keep' });
  const fire = s.maps.camp.structs.find((q) => q.kind === 'campfire');
  const wb = { ...JSON.parse(JSON.stringify(fire)), id: 7777, kind: 'workbench', tx: fire.tx + 3, built: true, bills: [], hp: 200 };
  s.maps.camp.structs.push(wb);
  s.stock.cloth = 10;
  applyCommand(s, { type: 'keep', recipe: 'bandage', value: 6 });
  run(s, HOUR * 8);
  assert.ok(s.stock.bandage >= 6 || s.stock.bandage + wb.bills.filter((b) => b === 'bandage').length * 2 >= 6, `bandages ${s.stock.bandage}`);
  assert.ok(s.stock.bandage <= 8, 'does not over-craft');
});

test('the salvage bench breaks scavenged stuff and queued gear into base materials', () => {
  const s = createGame({ seed: 'salv' });
  const fire = s.maps.camp.structs.find((q) => q.kind === 'campfire');
  const b = { ...JSON.parse(JSON.stringify(fire)), id: 7778, kind: 'salvage', tx: fire.tx - 3, built: true, queue: [], auto: true, hp: 90 };
  s.maps.camp.structs.push(b);
  s.stock.oldclothes = 2; s.stock.gadgets = 0; s.stock.cloth = 0;
  s.gear.push({ uid: 9100, kind: 'hoodie' });
  applyCommand(s, { type: 'breakgear', sid: b.id, uid: 9100 });
  run(s, HOUR * 6);
  assert.equal(s.stock.oldclothes, 0);
  assert.ok(!s.gear.some((g) => g.uid === 9100), 'hoodie broken down');
  assert.ok(s.stock.cloth >= 4, `cloth ${s.stock.cloth}`);
});

test('decisions: a countdown brings cards, the sim waits for an answer, choices change the camp', () => {
  const s = createGame({ seed: 'dec' });
  for (let i = 0; i < HOUR && !s.dec.pending; i++) step(s, []);
  assert.equal(s.dec.pending && s.dec.pending.id, 'firstday');
  const t = s.tick;
  step(s, []); step(s, []);
  assert.equal(s.tick, t, 'the sim waits while a decision is pending');
  step(s, [{ type: 'decide', i: 0 }]);
  assert.ok(s.maps.camp.structs.filter((q) => q.kind === 'wall').length > 20, 'the wall ring was planned');
  assert.equal(s.dec.pending, null);
  // more cards keep coming over a day, each with options that have pros and cons
  const seen = new Set();
  const ap = autopilot(s);
  for (let i = 0; i < HOUR * 24 && !s.over; i++) { if (s.dec.pending) { seen.add(s.dec.pending.id); for (const o of s.dec.pending.options) assert.ok(o.pros.length && o.cons.length, `${s.dec.pending.id} option has pros and cons`); } step(s, ap(s)); }
  assert.ok(seen.size >= 3, `several kinds of decisions: ${[...seen]}`);
});

test('a bite raises a small decision, and amputating from it works', () => {
  const s = createGame({ seed: 'bite' });
  run(s, 10);
  const c = s.colonists[0];
  s.dec.pending = null; s.dec.next = s.tick + HOUR * 99;
  c.infected = { part: 'larm', at: s.tick, turnAt: s.tick + HOUR * 16 };
  s.dec.raised.push({ id: 'bitten', p: { cid: c.id, name: 'X', where: 'left arm', limb: true } });
  step(s, []);
  assert.equal(s.dec.pending.id, 'bitten');
  step(s, [{ type: 'decide', i: 0 }]);
  assert.equal(c.patient, true);
});

test('a survivor bitten away from camp gets the amputation there, and the squad waits for it', () => {
  const s = createGame({ seed: 'awayamp' });
  const [a, b] = s.colonists;
  applyCommand(s, { type: 'send', ids: [a.id, b.id], dest: 'house' });
  let t = 0;
  while (t++ < HOUR * 30 && !(a.map === 'house' && b.map === 'house')) step(s, s.dec.pending ? [{ type: 'decide', i: -1 }] : []);
  assert.equal(a.map, 'house', 'squad arrived');
  s.zombies = s.zombies.filter((z) => z.map !== 'house');
  a.infected = { part: 'larm', at: s.tick, turnAt: s.tick + HOUR * 10 };
  applyCommand(s, { type: 'amputate', id: a.id });
  run(s, HOUR * 3);
  assert.equal(a.infected, null, 'surgery happened');
  assert.ok(a.missing.includes('larm'));
  assert.ok(!a.dead);
});

test('options you cannot pay for are locked, and the deck respects keepsakes from the last loop', () => {
  const s = createGame({ seed: 'lock', loop: 2, keepsakes: ['frequency', 'file'], memories: ['kessel_road'] });
  assert.equal(s.story.loop, 2);
  assert.ok(s.dec.unlocks.includes('place:quarantine'), 'the file and the remembered road open Kessel from day 1');
  assert.ok(!createGame({ seed: 'lock', keepsakes: ['file'] }).dec.unlocks.includes('place:quarantine'), 'without the road, you have to find a way');
  s.stock.medicine = 0;
  s.dec.raised.push({ id: 'sick', p: { cid: s.colonists[0].id, name: 'Test', ill: 'cough' } });
  s.colonists[0].illness = { kind: 'cough', sev: 0.2, imm: 0.1 };
  let t = 0;
  while (t++ < HOUR * 8 && !(s.dec.pending && s.dec.pending.id === 'sick')) step(s, s.dec.pending ? [{ type: 'decide', i: -1 }] : []);
  const pd = s.dec.pending;
  assert.ok(pd && pd.id === 'sick', 'sickness decision raised');
  assert.ok(!pd.options.some((o) => o.cost && o.cost.medicine), 'with no medicine, the medicine choice is not shown');
  assert.ok(pd.options.every((o) => !o.lock), 'no locked choices are shown');
  const before = s.stock.medicine;
  step(s, [{ type: 'decide', i: 0 }]);
  assert.equal(s.stock.medicine, before);
});

test('with the blood, a workbench and the supplies, the cure can be made and ends the loop', () => {
  const s = createGame({ seed: 'cure', loop: 3, keepsakes: ['frequency', 'file', 'keycard', 'sample'] });
  assert.ok(s.dec.unlocks.includes('cure'));
  const fire = s.maps.camp.structs.find((q) => q.kind === 'campfire');
  s.maps.camp.structs.push({ ...JSON.parse(JSON.stringify(fire)), id: 7790, kind: 'workbench', tx: fire.tx + 3, built: true, bills: [], hp: 200 });
  s.stock.medicine = 5; s.stock.gadgets = 5;
  s.dir.nextWander = 1e12;
  let t = 0;
  while (t++ < HOUR * 4 && !(s.dec.pending && s.dec.pending.id === 'cureStart')) step(s, s.dec.pending ? [{ type: 'decide', i: -1 }] : []);
  assert.equal(s.dec.pending && s.dec.pending.id, 'cureStart');
  step(s, [{ type: 'decide', i: 0 }]);
  assert.equal(s.research.current, 'cure');
  assert.equal(s.stock.medicine, 2);
  const events = [];
  for (let i = 0; i < HOUR * 40 && !s.over; i++) { step(s, s.dec.pending ? [{ type: 'decide', i: -1 }] : []); for (const z of s.zombies) z.hp = 0; events.push(...s.events.filter((e) => e.type === 'cured')); }
  assert.equal(s.over, 'cured');
  assert.equal(events.length, 1);
});

test('the same cast every story: Joel, Ines and Rey, with their ties', () => {
  const a = createGame({ seed: 'castA' }), b = createGame({ seed: 'castB' });
  assert.deepEqual(a.colonists.map((c) => c.name), ['Joel Hale', 'Ines Santos', 'Rey Santos', 'Alex']);
  assert.equal(createGame({ seed: 'n', playerName: 'Mika' }).colonists[3].name, 'Mika');
  assert.deepEqual(b.colonists.map((c) => c.name), a.colonists.map((c) => c.name));
  assert.ok(a.colonists.every((c) => c.past && c.past.lost));
});

test('a death is mourned: last words, and grief by how much each survivor loved them', () => {
  const s = createGame({ seed: 'grief' });
  const [joel, ines, rey] = s.colonists;
  s.dec.next = 1e12;
  rey.hp = -1; rey.dead = true; rey.diedAt = s.tick;
  step(s, []);
  assert.equal(s.dec.pending && s.dec.pending.id, 'lastWords');
  assert.match(s.dec.pending.text, /Ate/);
  const gi = ines.thoughts.find((t) => t.key === 'griefOf' + rey.id), gj = joel.thoughts.find((t) => t.key === 'griefOf' + rey.id);
  assert.ok(gi && gi.val < -30, 'his sister is devastated');
  assert.ok(ines.grief, 'grief slows her down');
  assert.ok(!gj || gj.val > gi.val, 'Joel, his rival, much less so');
});

test('a memory from another loop opens a new option', () => {
  const s = createGame({ seed: 'mem', loop: 1, memories: ['pia_bite'] });
  s.dec.flags.piaMet = false;
  s.dec.queue.push({ id: 'stranger', p: { name: 'Pia', cast: 'pia', trait: 'nightowl', bitten: true } });
  step(s, []);
  const pd = s.dec.pending;
  assert.equal(pd.id, 'stranger');
  const i = pd.options.findIndex((o) => o.memory === 'pia_bite');
  assert.ok(i >= 0, 'the remembered option is there');
  step(s, [{ type: 'decide', i }]);
  const pia = s.colonists.find((c) => c.cast === 'pia');
  assert.ok(pia && pia.infected && pia.infected.part === 'larm', 'the bite is found in time');
  const none = createGame({ seed: 'mem' });
  none.dec.queue.push({ id: 'stranger', p: { name: 'Pia', cast: 'pia', trait: 'nightowl', bitten: true } });
  step(none, []);
  assert.ok(!none.dec.pending.options.some((o) => o.memory), 'not on the first loop');
});

test('your death sends you back: the loop ends the run even with others alive', () => {
  const s = createGame({ seed: 'medie' });
  const me = s.colonists.find((c) => c.player);
  me.hp = -1; me.dead = true;
  step(s, []);
  assert.equal(s.over, 'lose');
  assert.ok(s.colonists.some((c) => !c.dead && !c.player));
});

test('dead ends: the bridge is out, and you remember it next loop', () => {
  const s = createGame({ seed: 'route', keepsakes: ['frequency', 'file'] });
  s.dec.next = 1e12;
  s.dec.queue.push({ id: 'kesselRoute', p: {} });
  step(s, []);
  assert.equal(s.dec.pending.id, 'kesselRoute');
  step(s, [{ type: 'decide', i: 0 }]);
  s.dec.next = s.tick + HOUR * 9.5;
  for (let i = 0; i < HOUR * 30 && !(s.dec.pending && s.dec.pending.id === 'routeBack'); i++) step(s, s.dec.pending ? [{ type: 'decide', i: -1 }] : []);
  assert.equal(s.dec.pending && s.dec.pending.id, 'routeBack');
  step(s, [{ type: 'decide', i: 0 }]);
  assert.ok(s.story.memories.includes('bridge_out'));
  const t = createGame({ seed: 'route2', keepsakes: ['frequency', 'file'], memories: ['bridge_out'] });
  t.dec.queue.push({ id: 'kesselRoute', p: {} });
  step(t, []);
  assert.ok(!t.dec.pending.options.some((o) => /bridge/i.test(o.label)), 'the bridge you remember is gone from the choices');
});

test('memories learned this loop do not show as "from another loop" until you wake', async () => {
  const { remember, remembers } = await import('../src/decisions.js');
  const s = createGame({ seed: 'fresh-mem' });
  remember(s, 'joel_secret');
  assert.ok(s.story.memories.includes('joel_secret'));
  assert.equal(remembers(s, 'joel_secret'), false);
  const t = createGame({ seed: 'fresh-mem', loop: 1, memories: s.story.memories });
  assert.equal(remembers(t, 'joel_secret'), true);
});

test('a survivor who walks off in the story is actually away from the fire, then comes back', async () => {
  const { walkAway } = await import('../src/decisions.js');
  const s = createGame({ seed: 'walk' });
  const ines = s.colonists.find((c) => c.cast === 'ines');
  walkAway(s, ines, 4);
  assert.equal(ines.order.type, 'hold');
  const f = s.maps.camp.structs.find((q) => q.kind === 'campfire');
  for (let i = 0; i < HOUR * 2; i++) { s.dec.pending = null; s.dec.next = s.tick + HOUR * 99; step(s, []); }
  if (!ines.dead) assert.ok(Math.hypot(ines.x - f.tx, ines.y - f.ty) > 4, 'Ines is out past the light');
  for (let i = 0; i < HOUR * 3; i++) { s.dec.pending = null; s.dec.next = s.tick + HOUR * 99; step(s, []); }
  assert.equal(ines.order, null);
});
