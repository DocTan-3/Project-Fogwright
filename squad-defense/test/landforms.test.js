import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOOR, ROCK, reachable } from '../src/map.js';
import { generateOpMap, openMask, LEDGE } from '../src/opmap.js';
import { Z } from '../src/landforms.js';
import { FACTION_SETS, registerFaction } from '../src/props.js';

const gen = (seed, w, h, o = {}) => generateOpMap(seed, { w, h, biomes: 3, objectives: 3, ...o });
function flood(m, k0) {
  const seen = new Uint8Array(m.w * m.h), q = [k0]; seen[k0] = 1;
  for (let i = 0; i < q.length; i++) { const k = q[i], x = k % m.w; for (const n of [x + 1 < m.w ? k + 1 : -1, x > 0 ? k - 1 : -1, k + m.w, k - m.w]) if (n >= 0 && n < m.w * m.h && !seen[n] && m.tiles[n] === FLOOR) { seen[n] = 1; q.push(n); } }
  return seen;
}

test('landforms: big maps hold every landform, deterministically', () => {
  const m = gen('lf1', 320, 240);
  const count = [0, 0, 0, 0, 0];
  for (const z of m.zone) count[z]++;
  for (const id of [Z.field, Z.mesa, Z.range, Z.canyon]) assert.ok(count[id] > 800, `zone ${id} too small: ${count[id]}`);
  assert.deepEqual(gen('lf1', 320, 240).tiles, m.tiles);
  assert.equal(JSON.stringify(gen('lf1', 320, 240).props), JSON.stringify(m.props));
});

test('landforms: places stay reachable at every size, with props on', () => {
  for (const [w, h] of [[144, 108], [192, 144], [240, 180], [320, 240]]) for (const seed of ['a', 'b', 'c']) {
    const m = gen(seed, w, h);
    const from = [Math.floor(m.drop.x), Math.floor(m.drop.y)];
    for (const p of [m.extract, ...m.objectives]) assert.ok(reachable(m, ...from, Math.floor(p.x), Math.floor(p.y)), `${seed} ${w}x${h}: ${p.type ?? 'extract'} unreachable`);
    for (const pad of m.pads) assert.ok(reachable(m, ...from, Math.floor(pad.x), Math.floor(pad.y)), `${seed} ${w}x${h}: pad unreachable`);
  }
});

test('props: solid parts never cut ground off, never sit on ramps, pads or places', () => {
  for (const seed of ['a', 'b', 'c', 'd']) {
    const withP = gen(seed, 240, 180), without = gen(seed, 240, 180, { props: false });
    const solidK = new Set();
    for (const p of withP.props) if (p.solid) { const [x0, y0, sw, sh] = p.solid; for (let y = y0; y < y0 + sh; y++) for (let x = x0; x < x0 + sw; x++) { solidK.add(y * withP.w + x); assert.ok(!withP.ramp[y * withP.w + x]); assert.equal(without.tiles[y * withP.w + x], FLOOR, 'a solid prop replaced something that was not open ground'); } }
    assert.ok(solidK.size > 0, 'expected solid props');
    // every tile the squad could reach before is still reachable (except the tiles props now fill)
    const k0 = Math.floor(without.drop.y) * without.w + Math.floor(without.drop.x);
    const a = flood(without, k0), b = flood(withP, k0);
    for (let k = 0; k < a.length; k++) if (a[k] && !solidK.has(k)) assert.ok(b[k], `${seed}: tile ${k} cut off by props`);
    for (const pad of withP.pads) for (const k of solidK) { const x = k % withP.w, y = (k - x) / withP.w; assert.ok(!(Math.abs(x + 0.5 - pad.x) < pad.w / 2 && Math.abs(y + 0.5 - pad.y) < pad.h / 2), 'prop on a landing pad'); }
    for (const p of withP.props) { assert.ok(p.x > 0 && p.y > 0 && p.x < withP.w && p.y < withP.h); }
  }
});

test('props: a faction set decides the props, and an unknown faction gets none', () => {
  assert.ok(FACTION_SETS.bugs.structures.length >= 4 && FACTION_SETS.bugs.decor.length >= 6);
  assert.ok(gen('f1', 144, 108, { faction: 'nobody' }).props.every((p) => p.k === 'crag'), 'an unknown faction only gets landform crags');
  registerFaction('testers', { name: 'T', decor: [{ kind: 'husk', per: 20, zones: ['field', 'rolling', 'mesa'], cluster: [2, 3], spread: 3, size: [1, 1] }], structures: [] });
  const m = gen('f1', 144, 108, { faction: 'testers' });
  assert.ok(m.props.length > 0 && m.props.every((p) => p.k === 'husk' || p.k === 'crag'));
  delete FACTION_SETS.testers;
});

test('landforms keep the ledge rules: plateaus, gaps and the strips between two ledges are at least 7 tiles wide', () => {
  const FS = 4;
  for (const [seed, w, h] of [['lf2', 240, 180], ['lf3', 320, 240], ['lf4', 192, 144]]) {
    const m = gen(seed, w, h);
    const FW = m.w * FS, FH = m.h * FS, r = (LEDGE.minWidth * FS) / 2 * 0.8, edge = 3 * FS;
    const masks = [];
    for (let l = 1; l <= 3; l++) { const a = new Uint8Array(FW * FH), b = new Uint8Array(FW * FH); for (let i = 0; i < a.length; i++) { a[i] = m.fineLvl[i] >= l ? 1 : 0; b[i] = 1 - a[i]; } masks.push(['plateau', l, a], ['gap', l, b]); }
    for (const l of [1, 2]) { const a = new Uint8Array(FW * FH); for (let i = 0; i < a.length; i++) a[i] = m.fineLvl[i] === l ? 1 : 0; masks.push(['strip', l, a]); }
    for (const [name, l, a] of masks) {
      const o = openMask(a, FW, FH, r);
      let bad = 0, total = 0;
      for (let i = 0; i < a.length; i++) { const cx = i % FW, cy = (i - cx) / FW; if (cx < edge || cy < edge || cx >= FW - edge || cy >= FH - edge) continue; if (a[i]) total++; if (a[i] !== o[i]) bad++; }
      assert.ok(bad <= Math.max(400, total * (name === 'strip' ? 0.05 : 0.02)), `${seed}: ${bad} of ${total} cells of ${name} ${l} are narrower than ${LEDGE.minWidth} tiles`);
    }
  }
});
