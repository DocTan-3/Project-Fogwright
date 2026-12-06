import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS, SPAWN, canWalk, route } from '../client/hub.js';

test('the player spawns on a walkable landing pad', () => assert.ok(canWalk(...SPAWN)));
test('every station use-spot is walkable and reachable from the landing bay through the doors', () => {
  for (const s of STATIONS) {
    assert.ok(canWalk(s.x, s.y), `${s.name} use-spot is blocked`);
    const p = route(SPAWN[0], SPAWN[1], s.x, s.y);
    assert.ok(p && p.length, `${s.name} unreachable`);
    const [lx, ly] = p[p.length - 1];
    assert.ok(Math.hypot(lx - s.x, ly - s.y) < 30, `${s.name} route ends short`);
  }
});
