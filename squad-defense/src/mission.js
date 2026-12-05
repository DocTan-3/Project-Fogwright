// Convenience layer: build a squad (one human or none, bots fill the rest) and run a mission
// headless. The simulation itself is in sim.js; this file only wires bots and inputs together.

import { makeRng, randPick } from './rng.js';
import { BOT_NAMES, CLASS_IDS, PERSONALITY_IDS, RULES } from './config.js';
import { createMission, randomLoadout, step } from './sim.js';
import { makeInputs } from './bots.js';

// Squad of `size`: the human (if any) first, then bots cycling through the classes the squad
// has fewest of, so a 4-player squad always has one of each class.
export function buildSquad(seed, size = RULES.squadSize, human = null) {
  const r = makeRng(`squad:${seed}`);
  const players = [];
  if (human) players.push({ cls: human.cls, loadout: human.loadout, bot: false, name: human.name ?? 'You' });
  while (players.length < size) {
    const counts = Object.fromEntries(CLASS_IDS.map((c) => [c, players.filter((p) => p.cls === c).length]));
    const min = Math.min(...Object.values(counts));
    const cls = randPick(r, CLASS_IDS.filter((c) => counts[c] === min));
    const personality = randPick(r, PERSONALITY_IDS);
    const name = BOT_NAMES[(players.length * 7 + Math.floor(r.s % 97)) % BOT_NAMES.length];
    players.push({ cls, loadout: randomLoadout(r, cls), bot: true, name, personality });
  }
  return players;
}

export function runMission(opts) {
  const state = createMission(opts);
  while (!state.result) step(state, makeInputs(state));
  return state;
}
