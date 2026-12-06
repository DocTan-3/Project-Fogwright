import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSquad } from '../src/mission.js';
import { createMission, step } from '../src/sim.js';
import { solidAt } from '../src/map.js';

// Runs real missions (bots and bugs, every enemy type that spawns) and watches every mover: nobody may stand
// inside rock or a cliff, and nobody may change height level except on a ramp tile (what the art shows as a slope).
test('movers never end up inside rock and only change level on ramps', () => {
  for (const seed of ['m1', 'm2', 'm3']) {
    const s = createMission({ seed, mode: 'op', players: buildSquad(seed, 4) });
    const m = s.map;
    const last = new Map();
    let moved = 0;
    for (let t = 0; t < 2400; t++) {
      step(s, {});
      for (const e of [...s.players, ...s.enemies]) {
        if (e.dead || e.hp <= 0 || e.fly) continue;
        const tx = Math.floor(e.x), ty = Math.floor(e.y), k = ty * m.w + tx;
        assert.ok(!solidAt(m, e.x, e.y), `${seed} t${t}: ${e.type ?? 'player'} ${e.id} stands inside rock at ${e.x.toFixed(2)},${e.y.toFixed(2)}`);
        const prev = last.get(e);
        if (prev !== undefined && prev.k !== k && Math.hypot(prev.x - e.x, prev.y - e.y) < 1.5) { // a longer jump is a drop, respawn or teleport, not walking
          moved++;
          if (m.height[prev.k] !== m.height[k]) assert.ok(m.ramp[prev.k] || m.ramp[k], `${seed} t${t}: ${e.type ?? 'player'} changed level off a ramp at ${tx},${ty}`);
        }
        last.set(e, { k, x: e.x, y: e.y });
      }
    }
    assert.ok(moved > 50, `${seed}: nothing moved`);
  }
});
