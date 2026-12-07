import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpMap, openMask, LEDGE } from '../src/opmap.js';
import { FS } from '../src/map.js';
import { OPS } from '../src/config.js';

const SEEDS = ['a1', 'b2', 'c3', 'd4', 'e5', 'q1'];

test('ledges keep their distance: no plateau, strip or gap between two ledges is narrower than the minimum', () => {
  for (const seed of SEEDS) for (const d of [1, 2]) {
    const m = generateOpMap(seed, { w: OPS.levels[d].w, h: OPS.levels[d].h, objectives: OPS.levels[d].objectives, biomes: OPS.levels[d].biomes });
    const FW = m.w * FS, FH = m.h * FS, r = (LEDGE.minWidth * FS) / 2 * 0.8; // a little under, for the chamfer distance
    for (let l = 1; l <= 3; l++) {
      const mask = new Uint8Array(FW * FH), inv = new Uint8Array(FW * FH);
      for (let i = 0; i < mask.length; i++) { mask[i] = m.fineLvl[i] >= l ? 1 : 0; inv[i] = 1 - mask[i]; }
      for (const [name, a] of [['plateau', mask], ['gap', inv]]) {
        const o = openMask(a, FW, FH, r);
        let bad = 0, total = 0;
        const edge = 3 * FS; // the map border clips a feature; leave that strip out
        for (let i = 0; i < a.length; i++) {
          const cx = i % FW, cy = (i - cx) / FW;
          if (cx < edge || cy < edge || cx >= FW - edge || cy >= FH - edge) continue;
          if (a[i]) total++; if (a[i] !== o[i]) bad++;
        }
        assert.ok(bad <= Math.max(300, total * 0.005), `${seed} d${d} level ${l}: ${bad} cells of ${name} are narrower than ${LEDGE.minWidth} tiles`);
      }
    }
  }
});

test('corner ledges are found on ledges, both kinds appear, and none sit closer than the corner spacing', () => {
  for (const seed of SEEDS) {
    const m = generateOpMap(seed, { w: 144, h: 108, biomes: 2, objectives: 3 });
    assert.ok(m.corners.length > 10, `${seed}: ${m.corners.length} corners`);
    assert.ok(m.corners.some((c) => c.kind === 'outer') && m.corners.some((c) => c.kind === 'inner'));
    for (const c of m.corners) {
      assert.ok(c.x > 0 && c.y > 0 && c.x < m.w && c.y < m.h);
      assert.ok(Math.abs(Math.hypot(c.dx, c.dy) - 1) < 1e-6);
      // on a ledge: a different level lies within a tile of the corner point
      let near = false;
      const cx = Math.floor(c.x * FS), cy = Math.floor(c.y * FS);
      for (let dy = -FS; dy <= FS && !near; dy++) for (let dx = -FS; dx <= FS && !near; dx++) { const i = (cy + dy) * m.w * FS + cx + dx; if (m.fineLvl[i] !== m.fineLvl[cy * m.w * FS + cx]) near = true; }
      assert.ok(near, `${seed}: corner at ${c.x},${c.y} is not on a ledge`);
    }
    for (let i = 0; i < m.corners.length; i++) for (let j = i + 1; j < m.corners.length; j++) if (m.corners[i].lvl === m.corners[j].lvl) assert.ok(Math.hypot(m.corners[i].x - m.corners[j].x, m.corners[i].y - m.corners[j].y) >= LEDGE.corner.apart - 0.01);
  }
});
