import test from 'node:test';
import assert from 'node:assert/strict';
import { testMission, quiet } from './helpers.js';
import { spawnEnemy, damageEnemy } from '../src/sim.js';
import { heightAt } from '../src/map.js';
import * as sim from '../src/sim.js';

// put a bug 4 tiles east of an open spot, shoot it from the west with a given gun, return how far it slid
function slide(type, gun, hp = 1e6, seed = 'imp1') {
  const s = testMission(seed); quiet(s);
  const p = s.players[0];
  spawnEnemy(s, type, { x: p.x + 4, y: p.y }, 1, false);
  const e = s.enemies[0]; e.hp = e.maxHp = hp; e.stunUntil = 0; e.x = p.x + 4; e.y = p.y; e.fx = -1; e.fy = 0;
  const x0 = e.x, y0 = e.y;
  damageEnemy(s, e, 15, 1, 'gun', false, { ap: 2, x: p.x, y: p.y, kind: gun });
  const stun = (e.stunUntil ?? 0) > s.tick;
  for (let i = 0; i < 40; i++) { const k = e.stunUntil; e.stunUntil = 0; sim.__slide?.(s, e); e.stunUntil = k; }
  return { d: Math.hypot(e.x - x0, e.y - y0), dx: e.x - x0, stun, e };
}

test('impact: shotgun shoves harder than an SMG; bugs slide away from the shooter', () => {
  const sg = slide('warrior', 'shotgun'), smg = slide('warrior', 'smg');
  assert.ok(sg.dx > smg.dx && smg.dx > 0, `shotgun ${sg.dx} smg ${smg.dx}`);
  assert.ok(sg.stun && !smg.stun, 'shotgun flinches, SMG only nudges');
});

test('impact: heavy bugs barely move, armor 3+ and bosses ignore it', () => {
  const w = slide('warrior', 'shotgun'), r = slide('ravager', 'shotgun'), b = slide('broodmother', 'shotgun');
  assert.ok(r.dx < w.dx * 0.4, `ravager ${r.dx} vs warrior ${w.dx}`);
  assert.equal(b.dx, 0);
  assert.equal(b.stun, false);
});

test('impact: a slide never leaves the height level or enters solid ground', () => {
  for (const seed of ['imp1', 'imp2', 'imp3']) {
    const s = testMission(seed); quiet(s);
    for (let i = 0; i < 40; i++) {
      const p = s.players[0];
      spawnEnemy(s, 'skitter', { x: p.x + 1 + (i % 7), y: p.y + (i % 5) - 2 }, 1, false);
      const e = s.enemies[s.enemies.length - 1];
      const h0 = heightAt(s.map, e.x, e.y);
      damageEnemy(s, e, 5, 1, 'gun', false, { ap: 1, x: e.x - 3 * Math.cos(i), y: e.y - 3 * Math.sin(i), kind: 'marksman_rifle' });
      for (let t = 0; t < 30; t++) sim.__slide(s, e);
      assert.ok(Math.abs(heightAt(s.map, e.x, e.y) - h0) <= 0.3, 'stayed on its level');
    }
  }
});

test('plates wear: hits break armor levels one at a time, heavy weapons faster, stripped sides take full damage', () => {
  const mk = () => { const s = testMission('plate'); quiet(s); const p = s.players[0]; spawnEnemy(s, 'ravager', { x: p.x + 4, y: p.y }, 1, false); const e = s.enemies[0]; e.hp = e.maxHp = 1e6; e.fx = -1; e.fy = 0; return [s, e, p]; };
  const hitN = (s, e, p, kind, ap, dmg, n) => { for (let i = 0; i < n; i++) damageEnemy(s, e, dmg, 1, 'gun', false, { ap, x: p.x, y: p.y, kind }); };
  const [s, e, p] = mk(); // ravager: front armor 2
  assert.equal(e.lost[0], 0);
  const events = []; hitN(s, e, p, 'assault_rifle', 2, 15, 60);
  assert.ok(e.lost[0] >= 1 && e.lost[0] <= 2, 'front plate wore down');
  assert.ok(s.events.some((ev) => ev.type === 'plate' && ev.side === 0));
  const [s2, e2, p2] = mk(); hitN(s2, e2, p2, 'hammer', 4, 90, 1);
  assert.equal(e2.lost[0], 1, 'one level per hit at most');
  hitN(s2, e2, p2, 'hammer', 4, 90, 1);
  assert.equal(e2.lost[0], 2);
  const hp0 = e2.hp; hitN(s2, e2, p2, 'assault_rifle', 1, 10, 1);
  assert.ok(hp0 - e2.hp > 9, 'stripped front takes full damage from a light round');
});
