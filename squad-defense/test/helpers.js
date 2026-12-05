import { buildSquad } from '../src/mission.js';
import { createMission } from '../src/sim.js';

// A mission with one human (player 1) and bots, for tests that drive player 1 by hand.
export function testMission(seed = 'test', cls = 'assault', loadout, size = 4) {
  return createMission({ seed, players: buildSquad(seed, size, { cls, loadout }) });
}

// skip the build timer and clear the map of bugs so a test controls everything
export function quiet(state) {
  state.phaseEndsAt = 1e9;
  state.enemies = [];
}
