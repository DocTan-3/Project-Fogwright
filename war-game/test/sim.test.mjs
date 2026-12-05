import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRng, nextU32, randInt } from '../src/rng.js';
import { isqrt } from '../src/fixed.js';
import { hashState } from '../src/hash.js';
import { CARDS, CARD_IDS, CARD_TYPES } from '../src/cards.js';
import {
  createMatch, submitPlan, startBattle, stepBattle, finishBattle, playRound, replayMatch,
  getPlayerView, deployZone,
} from '../src/sim.js';
import { playBotMatch, randomDeck } from '../src/botmatch.js';

const ALL = [...CARD_IDS];
const DECK = ['militia', 'gunners', 'golem', 'raiders', 'outriders', 'catapult', 'hold', 'charge'];

/** A match where both players hold exactly `hand` and have `supply`. */
function rigged(hand0, hand1, supply = 20, config = {}) {
  const s = createMatch({ seed: 7, decks: [ALL, ALL], config });
  s.players[0].hand = [...hand0];
  s.players[1].hand = [...hand1];
  s.players[0].supply = supply;
  s.players[1].supply = supply;
  return s;
}

function runBattle(s) {
  startBattle(s);
  const events = [];
  while (!s.battle.done) events.push(...stepBattle(s));
  return events;
}

test('card set: 12 cards, every type present, ids match keys', () => {
  assert.equal(CARD_IDS.length, 12);
  for (const t of CARD_TYPES) assert.ok(CARD_IDS.some((id) => CARDS[id].type === t), t);
  for (const id of CARD_IDS) assert.equal(CARDS[id].id, id);
  assert.equal(CARD_IDS.filter((id) => CARDS[id].type === 'unit').length, 6);
});

test('rng is deterministic and integer', () => {
  const a = createRng(123), b = createRng(123);
  for (let i = 0; i < 1000; i++) {
    const x = nextU32(a);
    assert.equal(x, nextU32(b));
    assert.ok(Number.isInteger(x) && x >= 0 && x < 2 ** 32);
  }
  const r = createRng(5);
  for (let i = 0; i < 1000; i++) { const v = randInt(r, 7); assert.ok(v >= 0 && v < 7); }
});

test('isqrt is exact floor sqrt', () => {
  for (let n = 0; n < 5000; n++) {
    const r = isqrt(n);
    assert.ok(r * r <= n && (r + 1) * (r + 1) > n, `n=${n}`);
  }
  for (const n of [2 ** 31, 999999999, 4000000000, 2 ** 40 + 17]) {
    const r = isqrt(n);
    assert.ok(r * r <= n && (r + 1) * (r + 1) > n, `n=${n}`);
  }
});

test('simulation source never uses Math.random or float trig', () => {
  for (const f of readdirSync(new URL('../src/', import.meta.url))) {
    const src = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''); // ignore comments
    assert.ok(!/Math\.random/.test(src), `${f} uses Math.random`);
    assert.ok(!/Math\.(sin|cos|atan2|sqrt|hypot|pow)\b/.test(src), `${f} uses float maths`);
  }
});

test('same seed and decks give the same match, bit for bit', () => {
  const decks = [DECK, ['militia', 'raiders', 'outriders', 'mines', 'firestorm', 'plating', 'whetstone', 'golem']];
  const a = playBotMatch({ seed: 42, decks });
  const b = playBotMatch({ seed: 42, decks });
  assert.equal(hashState(a), hashState(b));
  assert.equal(a.winner, b.winner);
  assert.deepEqual(a.bastion, b.bastion);
});

test('different seeds give different matches', () => {
  const hashes = new Set();
  for (let seed = 1; seed <= 10; seed++) hashes.add(hashState(playBotMatch({ seed, decks: [DECK, DECK] })));
  assert.ok(hashes.size >= 9, `only ${hashes.size} distinct outcomes`);
});

test('a recorded match replays to the same final state', () => {
  const decks = [DECK, randomDeck(createRng(3))];
  const a = playBotMatch({ seed: 99, decks });
  const b = replayMatch({ seed: 99, decks, config: {}, history: a.history });
  assert.equal(hashState(b), hashState(a));
  assert.equal(b.winner, a.winner);
});

test('every bot match ends within the round limit and positions stay integer', () => {
  const meta = createRng(2024);
  for (let m = 0; m < 40; m++) {
    const s = playBotMatch({ seed: nextU32(meta), decks: [randomDeck(meta), randomDeck(meta)] });
    assert.ok(s.winner === 0 || s.winner === 1 || s.winner === 'draw');
    assert.ok(s.round <= 10);
    for (const u of s.units) assert.ok(Number.isInteger(u.x) && Number.isInteger(u.y) && Number.isInteger(u.hp));
  }
});

test('plans are validated: hand, supply, zones, one order', () => {
  const s = rigged(['militia', 'golem', 'hold', 'charge'], [], 7);
  const z = deployZone(s, 0);
  const { accepted, errors } = submitPlan(s, 0, {
    actions: [
      { card: 'catapult', x: 8000, y: 2000 },        // not in hand
      { card: 'militia', x: 8000, y: 20000 },        // outside deploy zone
      { card: 'militia', x: 8000, y: z.y1 - 1000 },  // ok, 2 supply
      { card: 'golem', x: 8000, y: 2000 },           // 6 > 5 left
      { card: 'hold' },                              // ok
      { card: 'charge' },                            // second order
      { card: 'militia', x: 1000, y: 1000 },         // already played
      { card: 'golem', x: 1.5, y: 2 },               // non-integer
    ],
  });
  assert.deepEqual(accepted.map((a) => a.card), ['militia', 'hold']);
  assert.equal(errors.length, 6);
  assert.equal(s.players[0].supply, 4);
  assert.throws(() => submitPlan(s, 0, { actions: [] }), /already/);
});

test('units are placed as squads and survivors carry over, healed, to their spots', () => {
  const s = rigged(['golem'], ['militia']);
  submitPlan(s, 0, { actions: [{ card: 'golem', x: 8000, y: 4000 }] });
  submitPlan(s, 1, { actions: [{ card: 'militia', x: 8000, y: 26000 }] });
  runBattle(s);
  const golem = s.units.find((u) => u.card === 'golem');
  assert.ok(golem.alive);
  assert.ok(s.units.filter((u) => u.card === 'militia').every((u) => !u.alive), 'golem should beat 4 militia');
  finishBattle(s);
  assert.equal(s.round, 2);
  assert.equal(s.units.length, 1);
  assert.equal(s.units[0].hp, s.units[0].maxHp);
  assert.deepEqual([s.units[0].x, s.units[0].y], [8000, 4000]);
});

test('breaking through damages the enemy Bastion by siege value', () => {
  const s = rigged(['golem'], []);
  submitPlan(s, 0, { actions: [{ card: 'golem', x: 8000, y: 4000 }] });
  const events = runBattle(s);
  assert.ok(events.some((e) => e.type === 'breach'));
  assert.equal(s.bastion[1], 40 - CARDS.golem.unit.siege);
  assert.equal(s.bastion[0], 40);
});

test('armour reduces damage but every hit does at least 1', () => {
  const s = rigged(['militia'], ['golem', 'plating', 'plating']);
  submitPlan(s, 1, { actions: [{ card: 'golem', x: 8000, y: 26000 }] });
  submitPlan(s, 0, { actions: [] });
  runBattle(s); finishBattle(s);
  // Round 2: plate the golem twice is impossible (one copy in hand), so give armour directly.
  const g = s.units.find((u) => u.card === 'golem');
  g.armor = 50;
  s.players[0].hand = ['militia']; s.players[1].hand = [];
  submitPlan(s, 0, { actions: [{ card: 'militia', x: 8000, y: 4000 }] });
  submitPlan(s, 1, { actions: [] });
  startBattle(s);
  let minHit = Infinity;
  while (!s.battle.done && g.alive) {
    const before = g.hp;
    stepBattle(s);
    if (g.hp < before) minHit = Math.min(minHit, before - g.hp);
  }
  assert.equal(minHit, 1);
});

test('buffs are permanent on the chosen squad only', () => {
  const s = rigged(['militia', 'militia'], []);
  s.players[0].hand = ['militia', 'raiders'];
  submitPlan(s, 0, { actions: [{ card: 'militia', x: 4000, y: 2000 }, { card: 'raiders', x: 12000, y: 2000 }] });
  submitPlan(s, 1, { actions: [] });
  runBattle(s); finishBattle(s);
  const militiaSquad = s.units.find((u) => u.card === 'militia').squad;
  s.players[0].hand = ['plating', 'whetstone'];
  s.players[0].supply = 10;
  submitPlan(s, 0, { actions: [{ card: 'plating', squad: militiaSquad }, { card: 'whetstone', squad: militiaSquad }] });
  submitPlan(s, 1, { actions: [] });
  startBattle(s);
  for (const u of s.units) {
    if (u.card === 'militia') { assert.equal(u.armor, 3); assert.equal(u.maxHp, 100); assert.equal(u.atk, 13); }
    else { assert.equal(u.armor, 1); assert.equal(u.atk, 16); }
  }
  finishBattle(s);
  assert.equal(s.units.find((u) => u.card === 'militia').atk, 13, 'buff carries over');
});

test('traps are hidden from the enemy, trigger once, and persist until triggered', () => {
  const s = rigged(['mines'], []);
  submitPlan(s, 0, { actions: [{ card: 'mines', x: 8000, y: 10000 }] });
  submitPlan(s, 1, { actions: [] });
  runBattle(s); finishBattle(s);
  assert.equal(getPlayerView(s, 0).traps.length, 1);
  assert.equal(getPlayerView(s, 1).traps.length, 0, 'enemy cannot see the trap');
  // Next round the enemy walks into it.
  s.players[1].hand = ['raiders']; s.players[1].supply = 10;
  submitPlan(s, 0, { actions: [] });
  submitPlan(s, 1, { actions: [{ card: 'raiders', x: 8000, y: 26000 }] });
  const events = runBattle(s);
  assert.equal(events.filter((e) => e.type === 'trap').length, 1);
  assert.ok(s.units.filter((u) => u.card === 'raiders').every((u) => !u.alive), '150 damage kills 100 hp raiders');
  assert.equal(getPlayerView(s, 1).traps.length, 1, 'triggered trap is revealed');
});

test('magic hits enemies in its radius on its tick, ignoring armour', () => {
  const s = rigged(['firestorm'], ['golem']);
  submitPlan(s, 0, { actions: [{ card: 'firestorm', x: 8000, y: 26000 }] });
  submitPlan(s, 1, { actions: [{ card: 'golem', x: 8000, y: 26000 }] });
  startBattle(s);
  const g = s.units[0];
  let spellTick = -1;
  while (!s.battle.done) {
    const ev = stepBattle(s);
    if (ev.some((e) => e.type === 'spell')) { spellTick = s.battle.tick - 1; break; }
  }
  assert.equal(spellTick, CARDS.firestorm.magic.tick);
  assert.equal(g.hp, CARDS.golem.unit.hp - 100);
});

test('hold the line keeps units back; charge makes them faster', () => {
  const posAfter = (order) => {
    const s = rigged(order ? ['raiders', order] : ['raiders'], []);
    submitPlan(s, 0, { actions: [{ card: 'raiders', x: 8000, y: 2000 }, ...(order ? [{ card: order }] : [])] });
    submitPlan(s, 1, { actions: [] });
    startBattle(s);
    for (let i = 0; i < 100; i++) stepBattle(s);
    return s.units[0].y;
  };
  const base = posAfter(null);
  assert.equal(posAfter('hold'), 2000);
  assert.ok(posAfter('charge') > base);
});

test('player view hides enemy hand and supply', () => {
  const s = createMatch({ seed: 1, decks: [DECK, DECK] });
  const v = getPlayerView(s, 0);
  assert.equal(v.me.hand.length, 4);
  const json = JSON.stringify(v);
  assert.ok(!json.includes('drawPile":['), 'no draw order');
  assert.equal(v.players[1].hand, undefined);
  assert.equal(v.players[1].supply, undefined);
});

test('2v2 runs on the same rules, deterministically', () => {
  const decks = [DECK, DECK, DECK, DECK];
  const a = playBotMatch({ seed: 5, decks, config: { teamSize: 2 } });
  const b = playBotMatch({ seed: 5, decks, config: { teamSize: 2 } });
  assert.equal(hashState(a), hashState(b));
  assert.equal(a.bastion.length, 2);
  assert.ok(a.players.every((p, i) => p.team === (i < 2 ? 0 : 1)));
  assert.notDeepEqual(deployZone(a, 0), deployZone(a, 1));
});

test('mirrored armies fight symmetrically (no first-strike bias from unit ids)', () => {
  for (const card of ['militia', 'raiders', 'gunners', 'golem', 'catapult', 'outriders']) {
    const s = rigged([card], [card]);
    submitPlan(s, 0, { actions: [{ card, x: 8000, y: 4000 }] });
    submitPlan(s, 1, { actions: [{ card, x: 8000, y: 26000 }] });
    startBattle(s);
    for (let i = 0; i < 400 && !s.battle.done; i++) {
      stepBattle(s);
      const hp = (team) => s.units.filter((u) => u.team === team).map((u) => u.hp).sort((a, b) => a - b);
      assert.deepEqual(hp(0), hp(1), `${card} at tick ${s.battle.tick}`);
    }
  }
});
