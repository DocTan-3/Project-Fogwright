import test from 'node:test';
import assert from 'node:assert/strict';
import { POD_DROP } from '../src/config.js';
import { buildSquad } from '../src/mission.js';
import { createMission, damagePlayer, inPod, spawnEnemy, step } from '../src/sim.js';
import { heightAt, solidAt } from '../src/map.js';

const make = (seed, n, mode = 'op') => createMission({ seed, mode, players: buildSquad(seed, n, { level: 15 }) });

test('every soldier gets their own pod on open ground, spread apart, same height as the start', () => {
  for (const [seed, mode] of [['pod-a', 'op'], ['pod-b', 'op'], ['pod-c', 'defense']]) {
    const s = make(seed, 8, mode), spots = s.players.map((p) => p.pod);
    assert.ok(spots.every(Boolean));
    for (let i = 0; i < spots.length; i++) {
      assert.ok(!solidAt(s.map, spots[i].x, spots[i].y), 'not in rock');
      assert.equal(heightAt(s.map, spots[i].x, spots[i].y), heightAt(s.map, s.players[0].pod.x, s.players[0].pod.y));
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y) >= POD_DROP.spacing - 1e-9, 'pods keep their distance');
    }
  }
});

test('the landing is deterministic and the whole squad is out within about five seconds', () => {
  const a = make('pod-d', 12), b = make('pod-d', 12);
  assert.deepEqual(a.players.map((p) => p.pod), b.players.map((p) => p.pod));
  assert.ok(Math.max(...a.players.map((p) => p.pod.readyAt)) <= 5.5 * 20);
});

test('inside the pod you cannot move, shoot or be hurt; afterwards you can', () => {
  const s = make('pod-e', 2), p = s.players[0], x0 = p.x, y0 = p.y;
  step(s, { [p.id]: { mx: 1, fire: true } });
  assert.ok(inPod(s, p));
  assert.equal(p.x, x0); assert.equal(p.y, y0);
  damagePlayer(s, p, 50);
  assert.equal(p.hp, p.maxHp);
  while (inPod(s, p)) step(s, {});
  const hp = p.hp; damagePlayer(s, p, 10);
  assert.ok(p.hp < hp);
});

test('events mark fall, impact, hatch and exit once each; skipping lands your own pod at once', () => {
  const s = make('pod-f', 3), seen = [];
  for (let i = 0; i < 160; i++) { step(s, {}); for (const e of s.events) if (e.id === 1 && e.type.startsWith('pod_')) seen.push(e.type); }
  assert.deepEqual(seen, ['pod_fall', 'pod_land', 'pod_open', 'pod_out']);
  const k = make('pod-f', 3);
  step(k, {}); step(k, { 1: { skip: true } });
  step(k, {});
  assert.ok(!inPod(k, k.players[0]));
  assert.ok(inPod(k, k.players[1]), 'only the skipper is out');
});

test('a landing crushes bugs under it but never hurts squadmates', () => {
  const s = make('pod-g', 3), q = s.players[1].pod;
  while (s.tick < q.dropAt - 1) step(s, {});
  spawnEnemy(s, 'skitter', { x: q.x, y: q.y }, 1);
  const bug = s.enemies[s.enemies.length - 1];
  step(s, {});
  assert.ok(bug.dead || bug.hp <= 0, 'the bug under the pod is crushed');
  assert.ok(s.players.every((p) => p.hp === p.maxHp));
});
