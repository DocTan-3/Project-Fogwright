import test from 'node:test';
import assert from 'node:assert/strict';
import { newProfile, fixProfile, applyMission, buildFor, statsFor, upgradeModule, canUpgradeModule, armamentMult, research, canResearch, allocate, refund, respecCost, MODULE_COST } from '../src/progression.js';
import { DECK_MAX, shipStatus } from '../src/ship.js';

test('a new ship has every deck offline and the name is editable data', () => {
  const p = newProfile();
  const s = shipStatus(p);
  assert.ok(s.decks.every((d) => d.tier === 0 && d.mk === 'Offline'));
  assert.equal(s.name, 'SES Vanguard');
  p.shipName = 'The Anvil';
  assert.equal(shipStatus(fixProfile(p)).name, 'The Anvil');
  assert.equal(fixProfile({ shipName: 'x'.repeat(60) }).shipName.length, 24);
});

test('modules cost data cores and a level; blocked reasons are shown', () => {
  const p = newProfile();
  assert.equal(canUpgradeModule(p, 'bridge'), false);
  assert.equal(shipStatus(p).decks[0].blocked, 'reach level 2');
  p.level = 2;
  assert.match(shipStatus(p).decks[0].blocked, /data cores/);
  p.bank.data = MODULE_COST[0] + MODULE_COST[1];
  assert.ok(upgradeModule(p, 'bridge'));
  assert.equal(p.bank.data, MODULE_COST[1]);
  assert.equal(upgradeModule(p, 'bridge'), false, 'Mk II needs level 8');
  p.level = 60; p.bank.data = 1000;
  for (let i = 0; i < 9; i++) upgradeModule(p, 'bridge');
  assert.equal(p.ship.bridge, DECK_MAX);
  assert.equal(shipStatus(p).decks[0].nextPerk, null);
});

test('module perks reach the sim mods, XP, research and respec costs', () => {
  const p = newProfile();
  p.level = 40; p.bank.data = 5000; p.bank.scrap = 1000; p.bank.bio = 1000;
  for (const d of ['bridge', 'armory', 'rnd', 'neural', 'drop']) for (let i = 0; i < 5; i++) assert.ok(upgradeModule(p, d), `${d} ${i}`);
  const m = statsFor(p);
  assert.ok(Math.abs(m.cd_strike - 0.15) < 1e-9);
  assert.equal(m.itemCharges, 2);
  assert.equal(respecCost(p), 0);
  const before = newProfile(); before.level = 40;
  const xp = applyMission(p, { result: 'win', extracted: true }).xp;
  const base = applyMission(before, { result: 'win', extracted: true }).xp;
  assert.ok(xp > base);
  p.bank = { scrap: 100, bio: 100, alloy: 0, data: 0 };
  assert.ok(canResearch(p, 'i:medkit'));
  research(p, 'i:medkit');
  assert.equal(p.bank.scrap, 100 - Math.ceil(30 * 0.75));
  assert.ok(buildFor(p, {}).mods.cd_medical > 0);
});

test('the Gun Deck is a ship deck that ship-based support calls read: +10% damage and area per Mk above I', () => {
  const p = newProfile(); p.level = 40; p.bank.data = 1000;
  assert.ok(shipStatus(p).decks.some((d) => d.id === 'armament' && d.name === 'Gun Deck'));
  assert.equal(armamentMult(p), 1);
  upgradeModule(p, 'armament'); assert.equal(armamentMult(p), 1);
  upgradeModule(p, 'armament'); assert.ok(Math.abs(armamentMult(p) - 1.1) < 1e-9);
  for (let i = 0; i < 3; i++) upgradeModule(p, 'armament');
  assert.ok(Math.abs(armamentMult(p) - 1.4) < 1e-9);
  assert.equal(fixProfile({ ship: { armament: 9 } }).ship.armament, 5);
});
