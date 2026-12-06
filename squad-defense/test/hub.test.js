import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS, SPAWN, canWalk, route, DOORS, BLOCKS, ROOMS, MUSTER } from '../client/hub.js';

const hit = (a, b) => a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1];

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

test('every door has a clear approach on both sides, with no furniture in front of it', () => {
  for (const d of DOORS) {
    const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
    for (const side of [-1, 1]) {
      const zone = d.v ? [side > 0 ? cx + 4 : cx - 114, cy - 50, 110, 100] : [cx - 50, side > 0 ? cy + 4 : cy - 114, 100, 110];
      for (const b of BLOCKS) assert.ok(!hit(zone, b), `door at ${Math.round(cx)},${Math.round(cy)} is blocked by furniture at ${b.map(Math.round)}`);
    }
  }
});
test('furniture stays inside its room and does not pile up on other furniture', () => {
  const rooms = [...Object.values(ROOMS).map((o) => o.r), MUSTER];
  for (const b of BLOCKS) assert.ok(rooms.some((r) => b[0] >= r[0] && b[1] >= r[1] && b[0] + b[2] <= r[0] + r[2] && b[1] + b[3] <= r[1] + r[3]), `furniture ${b.map(Math.round)} leaves its room`);
  for (let i = 0; i < BLOCKS.length; i++) for (let j = i + 1; j < BLOCKS.length; j++) {
    const a = BLOCKS[i], b = BLOCKS[j], ow = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), oh = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
    assert.ok(!(ow > 6 && oh > 6), `furniture overlaps: ${a.map(Math.round)} and ${b.map(Math.round)}`);
  }
});
