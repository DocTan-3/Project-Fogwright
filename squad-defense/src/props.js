// Props and structures for operation maps, one set per enemy faction.
//
// A faction set says what the ground of that faction's land looks like: decor (visual only, you walk over it) and
// structures (set pieces with solid parts: you walk round them, shots stop at them). The generator
// (placeProps) is faction-blind: it reads the set it is given, places things by landform zone and biome,
// keeps every solid part clear of ramps, pads, places and each other, and writes map.props. The client draws
// map.props baked into the terrain chunks (client/propart.js), switching on the prop kind, so adding a faction
// means adding a set here and its kinds there.
//
//   registerFaction('bots', { name, decor: [...], structures: [...] })
//
// decor entry:      { kind, per, zones, biomes?, cluster: [min, max], spread, size: [min, max] }
//   per = how many clusters per 10 000 tiles of map; zones/biomes filter where a cluster may start.
// structure entry:  { id, per, zones, biomes?, flat, build(rng) -> { radius, parts: [{ kind, dx, dy, a?, s?, solid? }] } }
//   per = how many per 10 000 tiles. A part with solid: { w, h } turns the tiles under it into rock
//   (w x h tiles from its centre, default 1 x 1); its sprite must cover exactly that.
// Solid parts are only placed where the ring of tiles around them is open ground, and never within 2 tiles of
// another solid part, so props can never wall anyone off from anything.

import { makeRng, rand, randInt } from './rng.js';
import { FLOOR, ROCK } from './map.js';
import { BIOME_IDS } from './config.js';
import { Z, vnoise } from './landforms.js';
import { hashSeed } from './rng.js';

const TAU = Math.PI * 2;
const range = (r, a, b) => a + rand(r) * (b - a);

export const FACTION_SETS = {};
export function registerFaction(id, set) { FACTION_SETS[id] = set; }

// ---- Bugs -------------------------------------------------------------------------------------------------
// Real-world references: cathedral termite mounds (tall fluted spires), antlion larva pits (conical sand pits),
// cicada exuviae (split amber shells), burrow entrances with excavated collars, and the rib arches of large
// skeletons. Names stay original.
const spireArc = (r) => { // a curved palisade of resin spires with 3 tile gaps: cover without a wall
  const n = 4 + randInt(r, 4), curve = range(r, -0.28, 0.28), a0 = rand(r) * TAU, parts = [];
  for (let i = 0; i < n; i++) {
    const t = i - (n - 1) / 2, ang = t * curve;
    parts.push({ kind: 'spire', dx: Math.cos(a0 + ang) * t * 3.1 - Math.sin(a0) * 0, dy: Math.sin(a0 + ang) * t * 3.1, a: rand(r) * TAU, s: range(r, 0.85, 1.15), solid: { w: 1, h: 1 } });
  }
  // rotate the arc as a whole
  const ca = Math.cos(a0), sa = Math.sin(a0);
  for (const p of parts) { const t = (parts.indexOf(p) - (n - 1) / 2), bow = t * t * curve * 1.6; p.dx = t * 3.1 * ca - bow * sa; p.dy = t * 3.1 * sa + bow * ca; }
  return { radius: n * 1.7, parts };
};

registerFaction('bugs', {
  name: 'Bugs',
  decor: [
    { kind: 'bones', per: 2.2, zones: ['field', 'rolling', 'canyon'], biomes: ['dust', 'ash', 'marsh', 'rift'], cluster: [1, 3], spread: 5, size: [0.8, 1.3] },
    { kind: 'husk', per: 1.6, zones: ['field', 'rolling', 'mesa'], biomes: ['dust', 'hive', 'ash'], cluster: [4, 12], spread: 7, size: [0.8, 1.2] },
    { kind: 'burrow', per: 2, zones: ['field', 'rolling', 'mesa'], biomes: ['dust', 'hive', 'ash', 'marsh'], cluster: [3, 7], spread: 6, size: [0.8, 1.2] },
    { kind: 'pit', per: 2.5, zones: ['field', 'rolling'], biomes: ['dust', 'ash'], cluster: [1, 4], spread: 7, size: [0.9, 1.5] },
    { kind: 'trail', per: 3.5, zones: ['field', 'rolling', 'canyon'], cluster: [1, 1], spread: 0, size: [14, 34] },
    { kind: 'eggs', per: 5, zones: ['rolling', 'mesa', 'field'], biomes: ['hive'], cluster: [3, 8], spread: 5, size: [0.8, 1.2] },
    { kind: 'rubble', per: 6, zones: ['canyon', 'range', 'mesa', 'rolling'], biomes: ['rift', 'ash', 'dust'], cluster: [4, 10], spread: 5, size: [0.7, 1.3] },
    { kind: 'slick', per: 4, zones: ['rolling', 'field'], biomes: ['marsh', 'hive'], cluster: [1, 3], spread: 4, size: [0.9, 1.5] },
  ],
  structures: [
    { id: 'colony', per: 1.6, zones: ['field', 'rolling', 'mesa'], flat: 5, build(r) {
      const parts = [{ kind: 'mound', dx: 0, dy: 0, a: rand(r) * TAU, s: 1, solid: { w: 3, h: 3 }, big: true }];
      const nSat = 3 + randInt(r, 4);
      for (let i = 0; i < nSat; i++) { const ang = (i / nSat) * TAU + rand(r) * 0.6, d = range(r, 4.2, 6.4); parts.push({ kind: 'mound', dx: Math.cos(ang) * d, dy: Math.sin(ang) * d, a: rand(r) * TAU, s: range(r, 0.8, 1), solid: i % 2 ? { w: 2, h: 2 } : { w: 1, h: 1 } }); }
      for (let i = 0; i < 7; i++) { const ang = rand(r) * TAU, d = range(r, 3.2, 8.5); parts.push({ kind: 'burrow', dx: Math.cos(ang) * d, dy: Math.sin(ang) * d, a: rand(r) * TAU, s: range(r, 0.8, 1.1) }); }
      for (let i = 0; i < 4; i++) { const ang = rand(r) * TAU, d = range(r, 5, 9); parts.push({ kind: 'husk', dx: Math.cos(ang) * d, dy: Math.sin(ang) * d, a: rand(r) * TAU, s: 1 }); }
      return { radius: 9, parts };
    } },
    { id: 'carcass', per: 1.3, zones: ['field', 'rolling', 'canyon'], flat: 4, build(r) {
      const a = rand(r) * TAU, ca = Math.cos(a), sa = Math.sin(a), parts = [];
      parts.push({ kind: 'carapace', dx: 0, dy: 0, a, s: 1, solid: { w: 2, h: 2 }, big: true });
      for (let i = 0; i < 6; i++) { const t = (i - 2.5) * 1.7; parts.push({ kind: 'rib', dx: ca * t + sa * 0, dy: sa * t, a: a + Math.PI / 2, s: range(r, 0.85, 1.2) }); }
      parts.push({ kind: 'bones', dx: -ca * 5, dy: -sa * 5, a: rand(r) * TAU, s: 1 });
      return { radius: 7, parts };
    } },
    { id: 'palisade', per: 2.2, zones: ['field', 'rolling', 'mesa'], flat: 2, build: spireArc },
    { id: 'antlion', per: 1.2, zones: ['field', 'rolling'], biomes: ['dust', 'ash'], flat: 4, build(r) {
      const parts = [], n = 3 + randInt(r, 3);
      for (let i = 0; i < n; i++) { const ang = rand(r) * TAU, d = i ? range(r, 2.4, 5) : 0; parts.push({ kind: 'pit', dx: Math.cos(ang) * d, dy: Math.sin(ang) * d, a: rand(r) * TAU, s: range(r, 1, 1.5) }); }
      return { radius: 7, parts };
    } },
    { id: 'hivespire', per: 1.5, zones: ['rolling', 'field', 'mesa'], biomes: ['hive'], flat: 3, build(r) {
      const parts = [{ kind: 'spire', dx: 0, dy: 0, a: rand(r) * TAU, s: 1.4, solid: { w: 2, h: 2 }, big: true }];
      for (let i = 0; i < 5; i++) { const ang = (i / 5) * TAU + rand(r) * 0.5, d = range(r, 3.5, 5); parts.push({ kind: 'eggs', dx: Math.cos(ang) * d, dy: Math.sin(ang) * d, a: rand(r) * TAU, s: 1 }); }
      return { radius: 6, parts };
    } },
  ],
});

// ---- Generator ----------------------------------------------------------------------------------------------
export function placeProps(map, seed, { faction = 'bugs', padSites = [], places = [] } = {}) {
  const set = FACTION_SETS[faction];
  map.props = [];
  const { w, h, tiles, height } = map, N = w * h, r = makeRng(`props:${seed}:${faction}`);
  const solidGrid = new Uint8Array(N); // placed solid parts, for spacing
  // (crags below belong to the landform, not the faction)
  if (!set) { addCrags(); return map.props; }
  function addCrags() {
  if (map.massifTiles) {
    for (const k of map.massifTiles) {
      if (tiles[k] !== ROCK || map.cliff[k] || solidGrid[k]) continue;
      const x = k % w, y = (k - x) / w;
      let inner = 0; // interior of the massif gets bigger crags than its rim
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = (y + dy) * w + x + dx; if (q >= 0 && q < N && tiles[q] === ROCK && !map.cliff[q]) inner++; }
      const big = inner / 25;
      map.props.push({ k: 'crag', x: Math.round((x + 0.5 + (rand(r) - 0.5) * 0.5) * 100) / 100, y: Math.round((y + 0.5 + (rand(r) - 0.5) * 0.5) * 100) / 100, a: rand(r) * TAU, s: Math.round(range(r, 0.8, 1.2) * (0.9 + big * 1.1) * 100) / 100, v: randInt(r, 1000) });
    }
  }
  }
  const patchSeed = hashSeed(`patch:${seed}`);
  const patchy = (x, y, min) => vnoise(patchSeed, x, y, 16) > min; // decor gathers in patches and leaves bare ground between
  const zoneId = (name) => Z[name];
  const zk = (k) => map.zone ? map.zone[k] : Z.rolling;
  const inPad = (x, y, m) => padSites.some((q) => Math.abs(x - q.x) <= q.rect.hw + m && Math.abs(y - q.y) <= q.rect.hh + m);
  const nearPlace = (x, y) => places.some((p) => !p.rect && Math.hypot(p.x - x, p.y - y) < 8);
  const ok1 = (x, y) => x > 2 && y > 2 && x < w - 3 && y < h - 3 && tiles[y * w + x] === FLOOR && !map.ramp[y * w + x] && !map.mud[y * w + x] && !inPad(x, y, 1) && !nearPlace(x, y);
  const nextToSpawner = (x, y) => (map.spawners || []).some((q) => Math.hypot(q.x - x, q.y - y) < 4) || (map.salvage || []).some((q) => Math.hypot(q.x - x, q.y - y) < 8) || (map.objectives || []).some((q) => Math.hypot(q.x - x, q.y - y) < 9) || Math.hypot(map.extract.x - x, map.extract.y - y) < 9 || Math.hypot(map.drop.x - x, map.drop.y - y) < 10 || (map.tanks || []).some((q) => Math.hypot(q.x - x, q.y - y) < 3) || (map.objectives || []).some((o) => (o.nests || []).some((q) => Math.hypot(q.x - x, q.y - y) < 3));
  const biomeOk = (def, k) => !def.biomes || def.biomes.includes(BIOME_IDS[map.biome[k]]);
  const zoneOk = (def, k) => def.zones.some((z) => zoneId(z) === zk(k));
  // may a solid rectangle (w x h tiles, top-left tile x0,y0) go here? Its whole 1-tile ring must be open ground
  // at the same height, no ramp, and no other solid within 2 tiles.
  const solidFits = (x0, y0, sw, sh) => {
    const lvl = height[y0 * w + x0];
    for (let y = y0 - 1; y <= y0 + sh; y++) for (let x = x0 - 1; x <= x0 + sw; x++) {
      if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) return false;
      const k = y * w + x;
      if (tiles[k] !== FLOOR || map.ramp[k] || height[k] !== lvl || map.mud[k]) return false;
    }
    for (let y = y0 - 3; y <= y0 + sh + 2; y++) for (let x = x0 - 3; x <= x0 + sw + 2; x++) if (x >= 0 && y >= 0 && x < w && y < h && solidGrid[y * w + x]) return false;
    return !inPad(x0, y0, 2) && !inPad(x0 + sw, y0 + sh, 2) && !nextToSpawner(x0 + sw / 2, y0 + sh / 2);
  };
  const putSolid = (x0, y0, sw, sh) => { for (let y = y0; y < y0 + sh; y++) for (let x = x0; x < x0 + sw; x++) { tiles[y * w + x] = ROCK; solidGrid[y * w + x] = 1; } };
  const tryTiles = (count, fn) => { for (let t = 0; t < count; t++) { const x = 3 + randInt(r, w - 6), y = 3 + randInt(r, h - 6); if (fn(x, y)) return true; } return false; };

  // structures first (they need the flat, open ground); solids first so decor can avoid them
  for (const def of set.structures || []) {
    const want = Math.round((def.per * N) / 10000);
    let made = 0;
    for (let t = 0; t < want * 60 && made < want; t++) {
      const x = 4 + randInt(r, w - 8), y = 4 + randInt(r, h - 8), k = y * w + x;
      if (!zoneOk(def, k) || !biomeOk(def, k) || !ok1(x, y)) continue;
      const rr = makeRng(`s:${seed}:${def.id}:${t}`);
      const built = def.build(rr);
      // flat site: the same height all round within the radius, mostly open
      let flat = true, open = 0, tot = 0;
      for (let a = 0; a < 16 && flat; a++) for (const f of [0.5, 1]) { const px = Math.round(x + Math.cos(a * TAU / 16) * built.radius * f), py = Math.round(y + Math.sin(a * TAU / 16) * built.radius * f); if (px < 3 || py < 3 || px >= w - 3 || py >= h - 3) { flat = false; break; } const kk = py * w + px; if (height[kk] !== height[k] || map.ramp[kk]) { flat = false; break; } tot++; if (tiles[kk] === FLOOR) open++; }
      if (!flat || open < tot * 0.85) continue;
      // every solid part must fit (parts that don't fit are dropped; if the big centre piece is lost, skip)
      const fitted = [];
      let lost = false;
      for (const p of built.parts) {
        const px = x + p.dx, py = y + p.dy;
        if (p.solid) {
          const sw = p.solid.w, sh = p.solid.h, x0 = Math.round(px - sw / 2), y0 = Math.round(py - sh / 2);
          if (!solidFits(x0, y0, sw, sh)) { if (p.big) { lost = true; break; } continue; }
          putSolid(x0, y0, sw, sh); // placed immediately so later parts see it
          fitted.push({ k: p.kind, x: x0 + sw / 2, y: y0 + sh / 2, a: p.a ?? 0, s: p.s ?? 1, v: randInt(rr, 1000), solid: [x0, y0, sw, sh], set: def.id });
        } else {
          const qx = Math.floor(px), qy = Math.floor(py);
          if (!ok1(qx, qy) || solidGrid[qy * w + qx]) continue;
          fitted.push({ k: p.kind, x: px, y: py, a: p.a ?? 0, s: p.s ?? 1, v: randInt(rr, 1000), set: def.id });
        }
      }
      if (lost) { for (const q of fitted) if (q.solid) { const [x0, y0, sw, sh] = q.solid; for (let yy = y0; yy < y0 + sh; yy++) for (let xx = x0; xx < x0 + sw; xx++) { tiles[yy * w + xx] = FLOOR; solidGrid[yy * w + xx] = 0; } } continue; }
      for (const q of fitted) map.props.push(q);
      made++;
    }
  }

  // decor clusters
  for (const def of set.decor || []) {
    const want = Math.round((def.per * N) / 10000);
    let made = 0;
    for (let t = 0; t < want * 120 && made < want; t++) {
      const x = 3 + randInt(r, w - 6), y = 3 + randInt(r, h - 6), k = y * w + x;
      if (!ok1(x, y) || solidGrid[k] || !zoneOk(def, k) || !biomeOk(def, k) || (def.kind !== 'trail' && !patchy(x, y, def.patch ?? 0.5))) continue;
      const n = def.cluster[0] + randInt(r, def.cluster[1] - def.cluster[0] + 1);
      if (def.kind === 'trail') { // a long gouge trail: a wandering line of points (the art connects them)
        const len = range(r, def.size[0], def.size[1]); let a = rand(r) * TAU, px = x + 0.5, py = y + 0.5;
        const pts = [];
        for (let d = 0; d < len; d += 1.4) {
          a += (rand(r) - 0.5) * 0.35; px += Math.cos(a) * 1.4; py += Math.sin(a) * 1.4;
          const qx = Math.floor(px), qy = Math.floor(py);
          if (qx < 3 || qy < 3 || qx >= w - 3 || qy >= h - 3 || tiles[qy * w + qx] !== FLOOR || map.ramp[qy * w + qx]) break;
          pts.push([Math.round(px * 10) / 10, Math.round(py * 10) / 10]);
        }
        if (pts.length < 6) continue;
        map.props.push({ k: 'trail', x: pts[0][0], y: pts[0][1], a: 0, s: 1, v: randInt(r, 1000), pts });
        made++; continue;
      }
      let any = false;
      for (let i = 0; i < n; i++) {
        const ang = rand(r) * TAU, d = def.spread * Math.sqrt(rand(r)), px = x + 0.5 + Math.cos(ang) * d, py = y + 0.5 + Math.sin(ang) * d;
        const qx = Math.floor(px), qy = Math.floor(py);
        if (!ok1(qx, qy) || solidGrid[qy * w + qx] || height[qy * w + qx] !== height[k]) continue;
        map.props.push({ k: def.kind, x: Math.round(px * 100) / 100, y: Math.round(py * 100) / 100, a: rand(r) * TAU, s: range(r, def.size[0], def.size[1]), v: randInt(r, 1000), set: null });
        any = true;
      }
      if (any) made++;
    }
  }
  addCrags();
  map.props.sort((a, b) => a.y - b.y);
  return map.props;
}
