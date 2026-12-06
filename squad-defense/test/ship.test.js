import test from 'node:test';
import assert from 'node:assert/strict';
import { newProfile, applyMission, allocate, research } from '../src/progression.js';
import { DECKS, DECK_MAX, shipStatus } from '../src/ship.js';

test('a new cadet ship has the bridge and armory online, everything else offline', () => {
  const s = shipStatus(newProfile());
  const by = Object.fromEntries(s.decks.map((d) => [d.id, d]));
  assert.equal(s.decks.length, DECKS.length);
  assert.equal(by.bridge.tier, 1);
  assert.equal(by.armory.tier, 1);
  for (const id of ['rnd', 'neural', 'drop']) assert.equal(by[id].tier, 0, id);
  assert.equal(by.rnd.mk, 'Offline');
});

test('decks grow with level, training and research, and stop at the top tier', () => {
  const p = newProfile();
  p.level = 20;
  p.bank.scrap = 500; p.bank.bio = 500;
  assert.ok(allocate(p, 'lifeline_gate'));
  assert.ok(research(p, 'i:medkit'));
  const by = Object.fromEntries(shipStatus(p).decks.map((d) => [d.id, d]));
  assert.equal(by.bridge.tier, 3);
  assert.equal(by.drop.tier, 5);
  assert.equal(by.neural.tier, 1);
  assert.equal(by.rnd.tier, 1);
  assert.ok(by.rnd.next > by.rnd.value);
  p.level = 60;
  for (const d of shipStatus(p).decks) assert.ok(d.tier <= DECK_MAX);
});

test('missions level the ship up through the profile', () => {
  const p = newProfile();
  for (let i = 0; i < 12; i++) applyMission(p, { result: 'win', extracted: true, objectivesDone: 3, threat: 5, waves: 0 });
  assert.ok(shipStatus(p).total > 2);
});
