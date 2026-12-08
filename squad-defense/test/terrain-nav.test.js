import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpMap } from '../src/opmap.js';
import { FS } from '../src/map.js';
import { buildSquad } from '../src/mission.js';
import { createMission, step } from '../src/sim.js';

const SIZES = [[96, 72], [144, 108], [192, 144]]; // small, medium, large maps (difficulty 1 to 3)

test('every open tile is connected to the drop, in the tiles and in the fine mask, at every map size', () => {
  for (const [w, h] of SIZES) for (const seed of ['n1', 'n2', 'n3', 'n4']) {
    const m = generateOpMap(seed, { w, h });
    const seen = new Uint8Array(w * h);
    const st = [Math.floor(m.drop.y) * w + Math.floor(m.drop.x)];
    seen[st[0]] = 1;
    for (let q = 0; q < st.length; q++) {
      const k = st[q];
      for (const d of [1, -1, w, -w]) { const n = k + d; if (m.tiles[n] !== 1 && !seen[n]) { seen[n] = 1; st.push(n); } }
    }
    for (let k = 0; k < w * h; k++) if (m.tiles[k] === 0) assert.ok(seen[k], `${seed} ${w}x${h}: open tile ${k % w},${Math.floor(k / w)} is cut off`);
    // the same in the fine mask, for something 3 cells wide (a bug's body)
    const FW = w * FS, FH = h * FS;
    const open = (cx, cy) => {
      if (cx < 1 || cy < 1 || cx >= FW - 1 || cy >= FH - 1) return false;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (m.fine[(cy + j) * FW + cx + i]) return false;
      return true;
    };
    const cs = new Uint8Array(FW * FH), q2 = [Math.floor(m.drop.y * FS) * FW + Math.floor(m.drop.x * FS)];
    cs[q2[0]] = 1;
    for (let q = 0; q < q2.length; q++) {
      const k = q2[q];
      for (const d of [1, -1, FW, -FW]) { const n = k + d; if (!cs[n] && open(n % FW, Math.floor(n / FW))) { cs[n] = 1; q2.push(n); } }
    }
    for (let k = 0; k < w * h; k++) if (m.tiles[k] === 0) { const x = k % w, y = Math.floor(k / w); assert.ok(cs[(y * FS + 2) * FW + x * FS + 2], `${seed} ${w}x${h}: tile ${x},${y} is open but a bug cannot reach it through the fine mask`); }
  }
});

// a bug that is hunting but does not move for 5 seconds, with nobody near, is stuck
test('no bug gets stuck in simulated missions', () => {
  const stuck = [];
  for (const seed of ['a1', 'b2', 'c3', 'd4']) {
    const s = createMission({ pods: false, seed, mode: 'op', players: buildSquad(seed, 4) });
    const hist = new Map();
    for (let t = 0; t < 2400; t++) {
      step(s, {});
      if (t % 20) continue;
      if (!s.players.some((p) => p.alive)) break;
      for (const e of s.enemies) {
        if (e.dead || e.fly || e.type === 'nest' || e.biomeSide || (e.ai && e.ai.mode !== 'hunt')) continue; // guards hold their spot on purpose
        let h = hist.get(e);
        if (!h) { h = { x: e.x, y: e.y, t }; hist.set(e, h); }
        if (Math.hypot(e.x - h.x, e.y - h.y) > 0.6) { h.x = e.x; h.y = e.y; h.t = t; continue; }
        if (t - h.t < 100 || e.stunUntil > s.tick) continue;
        const reachR = e.type === 'spitter' ? 8 : 3; // spitters stand and shoot from range
        const near = s.players.some((p) => p.alive && Math.hypot(p.x - e.x, p.y - e.y) < reachR) || s.devices.some((d) => Math.hypot(d.tx + 0.5 - e.x, d.ty + 0.5 - e.y) < 3);
        if (!near) { stuck.push(`${seed} ${e.type} at ${e.x.toFixed(1)},${e.y.toFixed(1)} t=${t / 20}s`); h.t = t + 1e9; }
      }
    }
  }
  assert.deepEqual(stuck, []);
});

test('missions take a map size, and everything works on bigger maps', () => {
  for (const [w, h] of [[96, 72], [192, 144]]) {
    const s = createMission({ pods: false, seed: 'size', mode: 'op', mapW: w, mapH: h, players: buildSquad('size', 4) });
    assert.equal(s.map.w, w); assert.equal(s.map.h, h);
    for (let t = 0; t < 200; t++) step(s, {});
    assert.ok(s.players.every((p) => p.x > 0 && p.x < w && p.y > 0 && p.y < h));
  }
});
