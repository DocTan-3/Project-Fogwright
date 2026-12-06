import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProfile, saveProfile, loadChoice, saveChoice } from '../client/profile.js';
import { applyMission, newProfile } from '../src/progression.js';
import { buildSquad, missionSummary, runMission } from '../src/mission.js';
import { buildFor } from '../src/progression.js';

const fakeStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('the profile survives a save and load, and bad data falls back to a new cadet', () => {
  const st = fakeStorage();
  assert.equal(loadProfile(st).level, 1);
  const p = newProfile(); p.level = 7; p.bank.scrap = 33;
  saveProfile(p, st);
  const back = loadProfile(st);
  assert.equal(back.level, 7);
  assert.equal(back.bank.scrap, 33);
  st.setItem('squad-defense-profile', '{not json');
  assert.equal(loadProfile(st).level, 1);
  assert.equal(loadProfile({ getItem() { throw new Error('blocked'); } }).level, 1);
});

test('loadout choices keep their defaults and saved values', () => {
  const st = fakeStorage();
  assert.deepEqual(loadChoice({ size: 4 }, st), { size: 4 });
  saveChoice({ size: 8 }, st);
  assert.equal(loadChoice({ size: 4 }, st).size, 8);
});

test('a played mission turns into profile XP and banked loot', () => {
  const profile = newProfile();
  const build = buildFor(profile, {});
  const state = runMission({ seed: 'ship-loop', mode: 'defense', players: buildSquad('ship-loop', 4, { ...build, name: 'You' }) });
  const human = state.players[0];
  const sum = missionSummary(state, human);
  assert.equal(sum.result, state.result);
  assert.equal(sum.extracted, human.extracted);
  const res = applyMission(profile, sum);
  assert.ok(res.xp >= 50, 'a played mission always gives XP');
  assert.equal(profile.missions, 1);
});
