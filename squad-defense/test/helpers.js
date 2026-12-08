import { DEFAULT_MODS } from '../src/config.js';
import { buildSquad } from '../src/mission.js';
import { createMission } from '../src/sim.js';

// A mission with one human (player 1) and bots, for tests that drive player 1 by hand.
// mods: player 1's modifiers on top of DEFAULT_MODS (4 support slots, 2 item slots)
export function testMission(seed = 'test', mods = null, loadout, size = 4) {
  return createMission({ pods: false, seed, players: buildSquad(seed, size, { loadout, mods: { ...DEFAULT_MODS, ...(mods || {}) }, level: 15 }) });
}

// skip the build timer and clear the map of bugs so a test controls everything
export function quiet(state) {
  state.phaseEndsAt = 1e9;
  state.enemies = [];
}
