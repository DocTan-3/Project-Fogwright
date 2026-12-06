// Convenience layer: build a squad (one human or none, bots fill the rest) and run a mission
// headless. The simulation itself is in sim.js; this file only wires bots and inputs together.

import { makeRng, randPick } from './rng.js';
import { BOT_NAMES, PERSONALITY_IDS, RULES } from './config.js';
import { botBuild } from './progression.js';
import { createMission, step } from './sim.js';
import { makeInputs } from './bots.js';

// Bots join at the squad's level (the human's, or `level` for an all-bot squad) with a preset
// build for that level: the gear a player of that level could have and tree points along one or
// two favourite branches. Level 15 is the default: 4 support slots, like the early prototype.
export const DEFAULT_BOT_LEVEL = 15;

// human: { loadout, mods, look, level, name } from progression.buildFor, or null
export function buildSquad(seed, size = RULES.squadSize, human = null, level = null) {
  const r = makeRng(`squad:${seed}`);
  const lvl = level ?? human?.level ?? DEFAULT_BOT_LEVEL;
  const players = [];
  if (human) players.push({ loadout: human.loadout, mods: human.mods, look: human.look, level: human.level, bot: false, name: human.name ?? 'You' });
  while (players.length < size) {
    const personality = randPick(r, PERSONALITY_IDS);
    const name = BOT_NAMES[(players.length * 7 + Math.floor(r.s % 97)) % BOT_NAMES.length];
    const b = botBuild(`${seed}:${players.length}`, lvl);
    players.push({ ...b, bot: true, name, personality });
  }
  return players;
}

export function runMission(opts) {
  const state = createMission(opts);
  while (!state.result) step(state, makeInputs(state));
  return state;
}

// What the profile needs to know about one player's mission: feeds progression.applyMission.
// Loot is whatever this player still carries; applyMission only banks it if they extracted.
export function missionSummary(state, player) {
  return {
    result: state.result,
    extracted: !!player.extracted,
    objectivesDone: state.op ? state.op.objectives.filter((o) => o.done).length : 0,
    threat: state.op ? state.op.heat : 0,
    waves: state.op ? 0 : state.waveIndex,
    sides: state.sides ? state.sides.done : 0,
    loot: { ...player.loot },
  };
}
