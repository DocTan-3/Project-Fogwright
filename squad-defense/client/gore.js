// Gore: directional blood paint, lasting corpses and flying body parts. Look-only, like the rest of
// the renderer: it reads the sim's 'hit', 'kill' and 'boom' events and never touches the state.
//
// How it stays cheap with a dozen players and hundreds of bugs:
//  - Splatter is painted as vector shapes (teardrops, tapered smears, blobs) into one offscreen
//    "ground" canvas per map. Once painted it costs nothing per frame except one drawImage of the
//    visible part, however much blood is on the map.
//  - Corpses are blitted from a small cache of pre-drawn dead-bug sprites. Past a cap (per level) the
//    oldest corpses are flattened into the ground canvas instead of being deleted, so they persist
//    for the whole mission at a fixed cost.
//  - Gibs fly from a capped pool, bounce, then rest; the oldest resting ones are flattened the same way.
//  - Painting is budgeted per frame, so a big explosion cannot stall a frame.
//
// Levels: off (nothing, the old puff only), low (kills only, small caps), high (hits, kills, gibs, trails).

import { ENEMIES } from '../src/config.js';
import { SCHEMES, drawBug, GAME_BUG_ART } from '../art/bugs.js';
import { heightAt, solidAt } from '../src/map.js';

const TAU = Math.PI * 2;
const PPT = 40; // pixels per tile in the cached corpse sprites
const BUCKETS = 12; // facings a corpse sprite is cached at
const SCHEME = SCHEMES.rust;

export const GORE_LEVELS = {
  off: { on: false },
  low: { on: true, gpx: 10, corpses: 90, gibs: 28, restGibs: 140, hitSplat: false, spray: 0.55, gibMul: 0.5, trails: false, budget: 160 },
  high: { on: true, gpx: 16, corpses: 260, gibs: 90, restGibs: 520, hitSplat: true, spray: 1, gibMul: 1, trails: true, budget: 420 },
};

// ichor per bug: [main, dark edge, wet highlight]
const ICHOR = {
  skitter: ['#6f9a32', '#2f4a17', '#a9cf6c'],
  warrior: ['#5a8a28', '#253f11', '#9ccb5c'],
  spitter: ['#93a826', '#434c10', '#c6d462'],
  ravager: ['#476b22', '#1f3510', '#7fae46'],
  plated_warrior: ['#5a8a28', '#253f11', '#9ccb5c'],
  stalker: ['#6f9a32', '#2f4a17', '#a9cf6c'],
  bile_spitter: ['#93a826', '#434c10', '#c6d462'],
  bulwark: ['#476b22', '#1f3510', '#7fae46'],
  broodmother: ['#a35fd6', '#4a2468', '#e0b0ff'],
  nest: ['#b0507f', '#5a2040', '#ffb0d6'],
};
// human blood
const RED = ['#a8262a', '#4a0e10', '#e8685c'];
const SOOT = ['rgba(26,18,12,0.7)', 'rgba(12,8,5,0.8)'];
const OUTLINE = 'rgba(14,5,2,0.85)';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function createGore() {
  let level = 'high';
  let cfg = GORE_LEVELS.high;
  let map = null, layer = null, gctx = null, gpx = 16;
  // The ground layer is a big canvas (a 240x180 map at 16 px/tile is 44 MB). It is only allocated, and only blitted,
  // once something has actually been painted on it. `g` is a stand-in that allocates it on first use.
  const gBound = new Map();
  const g = new Proxy({}, {
    get(_, k) { ensureLayer(); const v = gctx[k]; if (typeof v !== 'function') return v; let f = gBound.get(k); if (!f) { f = v.bind(gctx); gBound.set(k, f); } return f; },
    set(_, k, v) { ensureLayer(); gctx[k] = v; return true; },
  });
  const live = () => !!map && cfg.on;
  const rnd = mulberry(20260101);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  const corpses = []; // lying corpses and the ones still sliding
  const rest = []; // resting gibs
  const air = []; // gibs in flight
  const sprites = new Map();
  let budget = 0;
  let trailClock = 0;

  const ichorOf = (type) => (type === 'player' ? RED : ICHOR[type] || ICHOR.skitter);

  // Elevation rules: blood falls but does not climb. A drop only lands on ground at or below the
  // height it was shed from, and never inside rock (a cliff face stops it).
  let srcH = 0;
  const hAt = (x, y) => (map ? heightAt(map, x, y) : 0);
  const lands = (x, y) => !map || (!solidAt(map, x, y) && hAt(x, y) <= srcH);
  // how far a straight run from (x,y) along (dx,dy) gets before blood is blocked, in tiles
  function reach(x, y, dx, dy, max) {
    let d = 0;
    for (; d < max; d += 0.15) if (!lands(x + dx * (d + 0.15), y + dy * (d + 0.15))) break;
    return d;
  }

  // ---- ground layer -----------------------------------------------------------------------
  function ensureLayer() { if (!layer) makeLayer(null, true); }
  function makeLayer(oldLayer, force = false) {
    layer = null; gctx = null; gBound.clear();
    if (!map || !cfg.on) return;
    gpx = cfg.gpx;
    if (!oldLayer && !force) return; // nothing painted yet: allocate when the first blood lands
    const c = document.createElement('canvas');
    c.width = Math.ceil(map.w * gpx); c.height = Math.ceil(map.h * gpx);
    const ctx = c.getContext('2d');
    if (oldLayer) ctx.drawImage(oldLayer, 0, 0, c.width, c.height);
    layer = c; gctx = ctx;
    ctx.setTransform(gpx, 0, 0, gpx, 0, 0); // draw in tile units
  }

  function setMap(m) { map = m; corpses.length = rest.length = air.length = 0; makeLayer(null); }
  function setLevel(name) {
    if (!GORE_LEVELS[name]) return;
    const oldGpx = cfg.gpx;
    level = name; cfg = GORE_LEVELS[name];
    if (!cfg.on) { layer = null; gctx = null; gBound.clear(); corpses.length = rest.length = air.length = 0; return; }
    if (layer && oldGpx !== cfg.gpx) makeLayer(layer);
  }
  const getLevel = () => level;
  const enabled = () => cfg.on;

  // ---- paint primitives (tile units, into the ground layer) -----------------------------------
  function blob(x, y, r, rough, col, n = 9) {
    const pts = [];
    const a0 = rnd() * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; const rr = r * (1 - rough / 2 + rnd() * rough); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
    g.beginPath();
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let m = mid(pts[n - 1], pts[0]);
    g.moveTo(m[0], m[1]);
    for (let i = 0; i < n; i++) { const nx = mid(pts[i], pts[(i + 1) % n]); g.quadraticCurveTo(pts[i][0], pts[i][1], nx[0], nx[1]); }
    g.closePath();
    g.fillStyle = col; g.fill();
  }
  // a drop with a thin tail trailing back toward where it came from
  function drop(x, y, ang, len, w, col) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const tx = x - ca * len, ty = y - sa * len;
    const px = -sa, py = ca;
    g.beginPath();
    g.moveTo(tx, ty);
    g.quadraticCurveTo(x - ca * len * 0.45 + px * w * 0.55, y - sa * len * 0.45 + py * w * 0.55, x + px * w, y + py * w);
    g.arc(x, y, w, ang + Math.PI / 2, ang - Math.PI / 2, true);
    g.quadraticCurveTo(x - ca * len * 0.45 - px * w * 0.55, y - sa * len * 0.45 - py * w * 0.55, tx, ty);
    g.closePath();
    g.fillStyle = col; g.fill();
  }
  // tapered stripe from (x0,y0) to (x1,y1): wide at the start, narrow at the end
  function smear(x0, y0, x1, y1, w0, w1, col) {
    const a = Math.atan2(y1 - y0, x1 - x0), px = -Math.sin(a), py = Math.cos(a);
    g.beginPath();
    g.moveTo(x0 + px * w0, y0 + py * w0);
    g.quadraticCurveTo((x0 + x1) / 2 + px * (w0 + w1) * 0.35, (y0 + y1) / 2 + py * (w0 + w1) * 0.35, x1 + px * w1, y1 + py * w1);
    g.lineTo(x1 - px * w1, y1 - py * w1);
    g.quadraticCurveTo((x0 + x1) / 2 - px * (w0 + w1) * 0.35, (y0 + y1) / 2 - py * (w0 + w1) * 0.35, x0 - px * w0, y0 - py * w0);
    g.arc(x0, y0, w0, a - Math.PI / 2, a + Math.PI / 2, true);
    g.closePath();
    g.fillStyle = col; g.fill();
  }
  // wet two-tone paint: dark edge, main body, a highlight fleck
  function wetDrop(x, y, ang, len, w, ich, glint = true) {
    drop(x, y, ang, len, w, ich[1]);
    if (w > 0.028) drop(x, y, ang, len * 0.85, w * 0.66, ich[0]);
    if (glint && w > 0.05) { g.fillStyle = ich[2]; g.globalAlpha = 0.7; g.beginPath(); g.arc(x + Math.cos(ang) * w * 0.15 - w * 0.2, y + Math.sin(ang) * w * 0.15 - w * 0.25, w * 0.22, 0, TAU); g.fill(); g.globalAlpha = 1; }
  }
  function wetBlob(x, y, r, ich, rough = 0.5) {
    blob(x, y, r, rough, ich[1]);
    blob(x + (rnd() - 0.5) * r * 0.1, y + (rnd() - 0.5) * r * 0.1, r * 0.78, rough * 0.8, ich[0]);
    if (r > 0.18) { g.globalAlpha = 0.55; blob(x - r * 0.22, y - r * 0.25, r * 0.22, 0.4, ich[2], 6); g.globalAlpha = 1; }
  }
  function wetSmear(x0, y0, x1, y1, w0, w1, ich) {
    smear(x0, y0, x1, y1, w0, w1, ich[1]);
    smear(x0, y0, x1, y1, w0 * 0.62, w1 * 0.5, ich[0]);
  }

  // ---- splatter by damage type ------------------------------------------------------------------
  // d: the sim event ({ x, y, dx, dy, kind, dmg, max, enemy }); lethal: the bug died
  function splatter(d, lethal) {
    const ich = ichorOf(d.enemy);
    const u = ENEMIES[d.enemy]?.radius ?? 0.4;
    srcH = hAt(d.x, d.y);
    // shooting off a ledge: the spray carries further because the ground falls away
    const down = map && hAt(d.x + d.dx * 1.6, d.y + d.dy * 1.6) < srcH && !solidAt(map, d.x + d.dx * 1.6, d.y + d.dy * 1.6) ? 1.4 : 1;
    d = { ...d, dmg: d.dmg * down };
    const ratio = Math.max(0.05, d.dmg / d.max);
    const k = Math.min(3, ratio) * cfg.spray;
    const dir = Math.atan2(d.dy, d.dx);
    const cost = (n) => { budget -= n; };
    const fan = (n, spread, reach, w0, backN = 2) => {
      for (let i = 0; i < n; i++) {
        const a = dir + gauss() * spread;
        const dist = reach * Math.pow(rnd(), 1.5) + u * 0.5;
        const w = w0 * (0.4 + rnd() * 0.8) * (1.15 - 0.6 * Math.min(1, dist / (reach + u)));
        const x = d.x + Math.cos(a) * dist, y = d.y + Math.sin(a) * dist;
        if (!lands(x, y)) continue;
        wetDrop(x, y, a, Math.min(dist * 0.9, w * (2 + rnd() * 3.5)), w, ich, w > 0.05);
        // the odd flick trails a thin line back to the wound
        if (rnd() < 0.3 && dist > u * 1.5) smear(d.x + Math.cos(a) * u * 0.4, d.y + Math.sin(a) * u * 0.4, x - Math.cos(a) * w, y - Math.sin(a) * w, w * 0.18, w * 0.1, ich[1]);
      }
      // back-spatter: a few tiny drops thrown out the way the shot came from
      for (let i = 0; i < backN; i++) { const a = dir + Math.PI + gauss() * 0.7; const dist = u * (0.5 + rnd() * 0.9); if (!lands(d.x + Math.cos(a) * dist, d.y + Math.sin(a) * dist)) continue; wetDrop(d.x + Math.cos(a) * dist, d.y + Math.sin(a) * dist, a, 0.04, 0.018 + rnd() * 0.02, ich, false); }
    };
    const kind = d.kind;
    if (kind === 'flamer') {
      // fire chars rather than sprays: a soot smudge, a little ichor only when it dies
      if (lethal || rnd() < 0.12) { blob(d.x, d.y, u * (0.5 + rnd() * 0.5), 0.6, SOOT[0], 7); cost(2); }
      if (lethal) { blob(d.x + d.dx * u * 0.4, d.y + d.dy * u * 0.4, u * 0.7, 0.6, ich[1], 8); wetBlob(d.x, d.y, u * 0.45, ich, 0.6); cost(4); }
      return;
    }
    if (kind === 'blast') {
      const n = Math.round((8 + 8 * Math.min(2, k)) * (lethal ? 1.3 : 0.6));
      for (let i = 0; i < n; i++) {
        const a = (rnd() < 0.55 ? dir + gauss() * 0.9 : rnd() * TAU);
        const dist = u * 0.6 + (1.0 + 2.6 * k) * Math.pow(rnd(), 1.3);
        const w = (0.035 + rnd() * 0.07) * (1 + k * 0.3);
        if (!lands(d.x + Math.cos(a) * dist, d.y + Math.sin(a) * dist)) continue;
        wetDrop(d.x + Math.cos(a) * dist, d.y + Math.sin(a) * dist, a, rnd() < 0.4 ? 0.01 : Math.min(dist * 0.8, w * (1.6 + rnd() * 2.2)), w, ich);
      }
      cost(n);
      if (lethal) {
        const r = u * (1.0 + 0.35 * Math.min(3, ratio));
        wetBlob(d.x + d.dx * u * 0.4, d.y + d.dy * u * 0.4, r, ich, 0.7);
        for (let i = 0; i < 3; i++) wetSmear(d.x, d.y, d.x + Math.cos(dir + gauss() * 0.8) * r * (1.4 + rnd()), d.y + Math.sin(dir + gauss() * 0.8) * r * (1.4 + rnd()), u * 0.22, 0.01, ich);
        cost(12);
      }
      return;
    }
    if (kind === 'shotgun' || kind === 'breaching_shotgun') {
      // many tiny pellets: a wide fine mist of small drops
      const n = Math.round((lethal ? 16 : 5) * (0.6 + 0.4 * Math.min(2, k)));
      fan(n, kind === 'shotgun' ? 0.55 : 0.8, u * (lethal ? 3.8 : 1.8) * (0.8 + 0.3 * k), 0.032, 3);
      cost(n + 4);
    } else if (kind === 'railgun' || kind === 'marksman_rifle' || kind === 'battle_rifle') {
      // through-and-through: a long narrow line of beaded drops past the bug
      const len = (kind === 'railgun' ? 9 : kind === 'marksman_rifle' ? 6 : 4) * (0.6 + 0.4 * Math.min(2, k));
      const beads = lethal ? 11 : 6;
      for (let i = 0; i < beads; i++) {
        const t = Math.pow((i + rnd() * 0.6) / beads, 1.3);
        const a = dir + gauss() * 0.04;
        const dist = u + t * len;
        const w = (0.075 - t * 0.04) * (0.6 + rnd() * 0.7);
        if (!lands(d.x + Math.cos(a) * dist, d.y + Math.sin(a) * dist)) continue;
        wetDrop(d.x + Math.cos(a) * dist, d.y + Math.sin(a) * dist, a, w * 2.6, Math.max(0.018, w), ich, i < 3);
      }
      smear(d.x, d.y, d.x + Math.cos(dir) * len * 0.45, d.y + Math.sin(dir) * len * 0.45, 0.05 + 0.03 * k, 0.008, ich[1]);
      cost(beads + 3);
      fan(2, 0.5, u * 1.4, 0.03, 2);
    } else {
      // rifles, SMGs, sidearms and turrets: a forward fan, wider and longer the harder the hit
      const n = Math.round((lethal ? 8 : 3) + 3 * k);
      fan(Math.min(16, n), 0.3 + 0.1 * k, u * (1.2 + 1.8 * k) * (lethal ? 1.5 : 1), 0.05 + 0.02 * k, lethal ? 3 : 2);
      cost(n + 3);
    }
    if (lethal) {
      const r = u * (0.85 + 0.3 * Math.min(2, ratio));
      wetBlob(d.x + d.dx * u * 0.25, d.y + d.dy * u * 0.25, r, ich, 0.55);
      cost(5);
    } else if (rnd() < 0.5) {
      wetBlob(d.x, d.y, u * (0.18 + 0.1 * Math.min(2, k)), ich, 0.6); cost(3);
    }
  }

  function scorch(x, y, r) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(10,7,4,0.5)'); grad.addColorStop(0.6, 'rgba(14,9,5,0.3)'); grad.addColorStop(1, 'rgba(14,9,5,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    for (let i = 0; i < 9; i++) { const a = rnd() * TAU; smear(x, y, x + Math.cos(a) * r * (0.9 + rnd() * 0.5), y + Math.sin(a) * r * (0.9 + rnd() * 0.5), 0.07, 0.01, 'rgba(12,8,5,0.35)'); }
    budget -= 10;
  }

  // ---- corpse sprites ---------------------------------------------------------------------------
  function corpseSprite(type, bucket, variant, burnt) {
    const key = `${type}|${bucket}|${variant}|${burnt ? 1 : 0}`;
    let s = sprites.get(key);
    if (s) return s;
    const u = ENEMIES[type]?.radius ?? 0.4;
    const size = u * 2 * 2.1 * PPT;
    const dim = Math.ceil(size * 1.9);
    const c = document.createElement('canvas'); c.width = c.height = dim;
    const x = c.getContext('2d');
    drawBug(x, dim / 2, dim / 2, size, { kind: GAME_BUG_ART[type] ?? type, pose: 'dead', facing: ((bucket + 0.5) / BUCKETS) * TAU, t: 0, seed: variant * 7 + 3, hp: 0 });
    // a dead bug is duller and flatter than a live one
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = burnt ? 'rgba(14,9,6,0.62)' : 'rgba(20,12,6,0.26)';
    x.fillRect(0, 0, dim, dim);
    x.globalCompositeOperation = 'source-over';
    s = { c, tiles: dim / PPT };
    sprites.set(key, s);
    return s;
  }

  function drawCorpseTo(ctx, cp, px, py, tilePx) {
    const s = corpseSprite(cp.type, cp.bucket, cp.variant, cp.burnt);
    const w = s.tiles * tilePx;
    ctx.drawImage(s.c, px - w / 2, py - w / 2, w, w);
  }

  function bakeCorpse(cp) { if (!live()) return; const s = corpseSprite(cp.type, cp.bucket, cp.variant, cp.burnt); g.drawImage(s.c, cp.x - s.tiles / 2, cp.y - s.tiles / 2, s.tiles, s.tiles); }

  // ---- gibs ------------------------------------------------------------------------------------
  // look of each part: leg, claw, plate, chunk (flesh)
  function drawGibShape(ctx, gb, sx, sy, tilePx, lift = 0) {
    const sz = gb.size;
    ctx.save();
    ctx.translate(sx, sy - lift);
    ctx.rotate(gb.rot);
    ctx.scale(tilePx * sz, tilePx * sz);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const ich = gb.ich;
    if (gb.shape === 'leg') {
      const L = gb.len;
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.17;
      ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.lineTo(0, -0.06 * gb.bend); ctx.lineTo(L / 2, 0.04); ctx.stroke();
      ctx.strokeStyle = SCHEME.shell; ctx.lineWidth = 0.11;
      ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.lineTo(0, -0.06 * gb.bend); ctx.stroke();
      ctx.strokeStyle = SCHEME.plate; ctx.lineWidth = 0.08;
      ctx.beginPath(); ctx.lineTo(0, -0.06 * gb.bend); ctx.lineTo(L / 2, 0.04); ctx.stroke();
      ctx.fillStyle = SCHEME.joint; ctx.beginPath(); ctx.arc(0, -0.06 * gb.bend, 0.06, 0, TAU); ctx.fill();
      ctx.fillStyle = SCHEME.claw; ctx.beginPath(); ctx.moveTo(L / 2, 0.04); ctx.lineTo(L / 2 + 0.12, 0.09); ctx.lineTo(L / 2 + 0.01, 0.0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = ich[0]; ctx.beginPath(); ctx.arc(-L / 2, 0, 0.065, 0, TAU); ctx.fill(); // torn end
    } else if (gb.shape === 'claw') {
      ctx.fillStyle = SCHEME.shell; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.05;
      ctx.beginPath(); ctx.arc(-0.12, 0, 0.1, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = SCHEME.claw;
      ctx.beginPath(); ctx.moveTo(-0.08, -0.07); ctx.quadraticCurveTo(0.16, -0.16, 0.3, 0.06); ctx.quadraticCurveTo(0.1, -0.02, -0.08, 0.07); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ich[0]; ctx.beginPath(); ctx.arc(-0.2, 0, 0.045, 0, TAU); ctx.fill();
    } else if (gb.shape === 'plate') {
      ctx.fillStyle = gb.alt ? SCHEME.plate : SCHEME.shell; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.05;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + gb.r1 * 0.5; const r = 0.15 + 0.07 * Math.sin(i * 2.3 + gb.r2 * 6); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.9); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,180,0.28)'; ctx.lineWidth = 0.035;
      ctx.beginPath(); ctx.arc(0, 0, 0.1, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke();
      ctx.fillStyle = ich[1]; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(0.1, 0.03, 0.045, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    } else {
      // chunk of flesh: pale underside, wet ichor, a darker rim
      ctx.fillStyle = ich[1]; ctx.beginPath();
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; const r = 0.13 + 0.05 * Math.sin(i * 3.1 + gb.r2 * 5); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = gb.alt ? SCHEME.under : ich[0]; ctx.beginPath(); ctx.arc(-0.01, 0, 0.085, 0, TAU); ctx.fill();
      ctx.fillStyle = ich[2]; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(-0.04, -0.04, 0.03, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function makeGib(d, u, i, total, power) {
    const shape = ['leg', 'leg', 'claw', 'plate', 'chunk', 'chunk'][Math.floor(rnd() * 6)];
    const blast = d.kind === 'blast';
    const a = blast ? (rnd() < 0.5 ? Math.atan2(d.dy, d.dx) + gauss() * 0.9 : rnd() * TAU) : Math.atan2(d.dy, d.dx) + gauss() * 0.55;
    const sp = (2.5 + rnd() * 5.5) * (0.7 + 0.35 * power);
    return {
      shape, x: d.x, y: d.y, z: 0.15 + rnd() * 0.25,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 4 + rnd() * 5 * (0.7 + 0.2 * power),
      rot: rnd() * TAU, spin: (rnd() - 0.5) * 22, size: Math.max(0.8, u * 2) * (0.75 + rnd() * 0.5),
      len: 0.55 + rnd() * 0.35, bend: rnd() < 0.5 ? -1 : 1, alt: rnd() < 0.5, r1: rnd(), r2: rnd(),
      ich: ichorOf(d.enemy), bounces: 0, trail: 0, gh: hAt(d.x, d.y),
    };
  }

  function stampLanding(gb, big) {
    if (!live() || budget <= 0) return;
    const a = Math.atan2(gb.vy, gb.vx);
    const sp = Math.hypot(gb.vx, gb.vy);
    const r = (big ? 0.12 : 0.07) * gb.size * 1.4;
    wetBlob(gb.x, gb.y, r, gb.ich, 0.6);
    if (sp > 0.8) {
      wetSmear(gb.x, gb.y, gb.x + Math.cos(a) * Math.min(0.9, sp * 0.12), gb.y + Math.sin(a) * Math.min(0.9, sp * 0.12), r * 0.8, 0.012, gb.ich);
      for (let i = 0; i < (big ? 3 : 1); i++) { const aa = a + gauss() * 0.5; const dist = 0.15 + rnd() * 0.5; wetDrop(gb.x + Math.cos(aa) * dist, gb.y + Math.sin(aa) * dist, aa, 0.05, 0.02 + rnd() * 0.02, gb.ich, false); }
    }
    budget -= big ? 8 : 4;
  }

  function settleGib(gb) {
    stampLanding(gb, true);
    rest.push({ ...gb, z: 0 });
    if (rest.length > cfg.restGibs) {
      const old = rest.splice(0, rest.length - cfg.restGibs);
      if (live()) for (const o of old) drawGibShape(g, o, o.x, o.y, 1);
    }
  }

  // ---- events ------------------------------------------------------------------------------------
  function addEvents(events) {
    if (!live()) return;
    // blasts first so their soot lies under the blood
    for (const e of events) if (e.type === 'boom' && e.r > 0.5) scorch(e.x, e.y, e.r * 0.95);
    for (const e of events) {
      if (e.type === 'hit') {
        if (!cfg.hitSplat || budget < 0) continue;
        if (e.kind === 'flamer' && rnd() > 0.15) continue; // a flame hits every tick; most leave nothing
        splatter(e, false);
      } else if (e.type === 'kill') onKill(e);
      else if (e.type === 'player_hit') playerBlood(e);
      else if (e.type === 'player_down') playerDown(e);
      else if (e.type === 'player_gib') playerGib(e);
    }
  }

  // soldiers bleed red: a small splash per hit, a pool when they go down (no direction in the event)
  function playerBlood(e) {
    if (budget < 0) return;
    srcH = hAt(e.x, e.y);
    const ich = RED;
    const k = Math.min(2, e.dmg / 25);
    const n = 2 + Math.round(4 * k);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, dist = 0.5 + rnd() * 0.8 * (0.6 + k);
      const x = e.x + Math.cos(a) * dist, y = e.y + Math.sin(a) * dist;
      if (lands(x, y)) wetDrop(x, y, a, 0.1, 0.03 + rnd() * 0.03, ich, false);
    }
    budget -= n;
    if (rnd() < 0.6) wetBlob(e.x + gauss() * 0.3, e.y + gauss() * 0.3, 0.12 + 0.08 * k, ich, 0.6);
  }
  // too much overkill: nothing whole is left. A huge burst of heavy gibs and a wide red pool.
  function playerGib(e) {
    srcH = hAt(e.x, e.y);
    const power = Math.min(3, e.dmg / e.max);
    for (let i = 0; i < 18; i++) {
      const g0 = makeGib({ x: e.x, y: e.y, dx: Math.cos(i), dy: Math.sin(i), kind: 'blast', enemy: 'player' }, 0.45, i, 18, power);
      g0.vz *= 1.25; g0.shape = ['leg', 'chunk', 'chunk', 'plate'][i & 3];
      if (air.length >= cfg.gibs) stampLanding({ ...g0, x: e.x + gauss() * 0.6, y: e.y + gauss() * 0.6 }, true); else air.push(g0);
    }
    wetBlob(e.x, e.y, 1.5, RED, 0.8);
    for (let i = 0; i < 9; i++) { const a = rnd() * TAU, dd = 0.5 + rnd() * 1.6; wetBlob(e.x + Math.cos(a) * dd, e.y + Math.sin(a) * dd, 0.3 + rnd() * 0.35, RED, 0.7); }
    for (let i = 0; i < 40; i++) { const a = rnd() * TAU, dist = 0.6 + rnd() * 2.8; const x = e.x + Math.cos(a) * dist, y = e.y + Math.sin(a) * dist; if (lands(x, y)) wetDrop(x, y, a, 0.1, 0.03 + rnd() * 0.04, RED); }
    budget -= 60;
  }
  function playerDown(e) {
    srcH = hAt(e.x, e.y);
    wetBlob(e.x, e.y, 0.85, RED, 0.7);
    for (let i = 0; i < 14; i++) { const a = rnd() * TAU, dist = 0.7 + rnd() * 1.4; const x = e.x + Math.cos(a) * dist, y = e.y + Math.sin(a) * dist; if (lands(x, y)) wetDrop(x, y, a, 0.1, 0.03 + rnd() * 0.03, RED); }
  }

  function onKill(e) {
    const def = ENEMIES[e.enemy];
    if (!def) return;
    srcH = hAt(e.x, e.y);
    const u = def.radius;
    const ratio = e.dmg / e.max;
    const structure = def.role === 'structure';
    if (budget > -200) splatter(e, true);
    const burnt = e.kind === 'flamer';
    const blast = e.kind === 'blast';
    // how many parts fly off: heavy overkill, explosions and shotguns up close
    const brutal = blast || ratio >= 1.6 || ((e.kind === 'shotgun' || e.kind === 'breaching_shotgun') && ratio >= 1.1);
    const mangled = !structure && (ratio >= 3.2 || (blast && ratio >= 1.8));
    if (brutal && !burnt) {
      const power = Math.min(3, ratio);
      const big = def.role === 'boss' ? 3 : def.role === 'structure' ? 2.2 : def.role === 'heavy' ? 1.6 : 1;
      let n = Math.round((2 + power * 1.4) * big * cfg.gibMul);
      n = Math.max(1, Math.min(structure ? 12 : 10, n));
      for (let i = 0; i < n; i++) {
        if (air.length >= cfg.gibs) { stampLanding({ ...makeGib(e, u, i, n, power), x: e.x + gauss() * u, y: e.y + gauss() * u }, true); continue; }
        air.push(makeGib(e, u, i, n, power));
      }
    }
    if (structure || mangled) {
      // nothing whole left: the ground takes the rest
      if (live() && budget > -200) { const ich = ichorOf(e.enemy); wetBlob(e.x, e.y, u * 1.2, ich, 0.7); for (let i = 0; i < 5; i++) { const a = rnd() * TAU, dd = u * (0.4 + rnd() * 1.1); wetBlob(e.x + Math.cos(a) * dd, e.y + Math.sin(a) * dd, u * 0.3, ich, 0.6); } }
      return;
    }
    // the corpse: pushed along the hit, further the harder it was hit
    const heavy = def.role === 'boss' ? 0.2 : def.role === 'heavy' ? 0.45 : 1;
    let slide = Math.min(2.6, (0.15 + 0.55 * Math.min(4, ratio)) * heavy * (blast ? 1.5 : 1)) * (u / 0.4) ** 0.5;
    let dx = e.dx, dy = e.dy;
    if (blast) slide *= 1.2;
    let tx = e.x, ty = e.y;
    for (let s = 0.1; s <= slide; s += 0.1) { const nx = e.x + dx * s, ny = e.y + dy * s; if (solidAt(map, nx, ny) || hAt(nx, ny) !== srcH) break; tx = nx; ty = ny; }
    const dist = Math.hypot(tx - e.x, ty - e.y);
    if (live() && dist > 0.2 && budget > -200) wetSmear(e.x, e.y, tx, ty, u * 0.55, u * 0.3, ichorOf(e.enemy));
    const ang = Math.atan2(e.fy, e.fx) + (rnd() - 0.5) * 0.9 + (blast ? (rnd() - 0.5) * 2 : 0);
    const bucket = ((Math.floor(((ang % TAU) + TAU) % TAU / TAU * BUCKETS)) % BUCKETS);
    corpses.push({ type: e.enemy, x: tx, y: ty, x0: e.x, y0: e.y, t: 0, dur: 0.12 + dist * 0.12, bucket, variant: rnd() < 0.5 ? 0 : 1, burnt, spin: 0 });
    if (corpses.length > cfg.corpses) {
      const old = corpses.splice(0, corpses.length - cfg.corpses);
      for (const o of old) bakeCorpse(o);
    }
  }

  // ---- per-frame --------------------------------------------------------------------------------
  function update(dt) {
    budget = cfg.budget || 0;
    if (!cfg.on || dt <= 0) return;
    dt = Math.min(dt, 0.05);
    for (const c of corpses) if (c.t < c.dur) c.t += dt;
    for (let i = air.length - 1; i >= 0; i--) {
      const gb = air[i];
      gb.vz -= 26 * dt;
      let nx = gb.x + gb.vx * dt, ny = gb.y + gb.vy * dt;
      // rock and higher ground stop a gib unless it is flying well above the ledge
      const blocked = (tx, ty) => solidAt(map, tx, ty) || (hAt(tx, ty) > gb.gh && gb.z < 0.5 * (hAt(tx, ty) - gb.gh) + 0.2);
      if (map && blocked(nx, gb.y)) { gb.vx *= -0.4; nx = gb.x; }
      if (map && blocked(gb.x, ny)) { gb.vy *= -0.4; ny = gb.y; }
      if (map) { const nh = hAt(nx, ny); if (nh < gb.gh) { gb.z += 0.5 * (gb.gh - nh); gb.gh = nh; } else if (nh > gb.gh) gb.gh = nh; }
      gb.x = nx; gb.y = ny; gb.z += gb.vz * dt; gb.rot += gb.spin * dt;
      if (cfg.trails && gb.z > 0.1 && live()) {
        gb.trail -= dt;
        if (gb.trail <= 0 && budget > 0) { gb.trail = 0.045; const a = Math.atan2(gb.vy, gb.vx); wetDrop(gb.x + gauss() * 0.05, gb.y + gauss() * 0.05, a, 0.05, 0.016 + rnd() * 0.02, gb.ich, false); budget -= 1; }
      }
      if (gb.z <= 0) {
        gb.z = 0;
        if (gb.vz < -2.2 && gb.bounces < 3) {
          gb.bounces++;
          stampLanding(gb, false);
          gb.vz = -gb.vz * 0.4; gb.vx *= 0.6; gb.vy *= 0.6; gb.spin *= 0.55;
        } else { settleGib(gb); air.splice(i, 1); }
      }
    }
  }

  // draws the part of the ground canvas that is on screen
  function drawGround(ctx, V) {
    if (!layer) return;
    const x0 = Math.max(0, Math.floor((0 - V.ox) / V.scale)), y0 = Math.max(0, Math.floor((0 - V.oy) / V.scale));
    const x1 = Math.min(map.w, Math.ceil((V.W - V.ox) / V.scale)), y1 = Math.min(map.h, Math.ceil((V.H - V.oy) / V.scale));
    if (x1 <= x0 || y1 <= y0) return;
    ctx.drawImage(layer, x0 * gpx, y0 * gpx, (x1 - x0) * gpx, (y1 - y0) * gpx, V.ox + x0 * V.scale, V.oy + y0 * V.scale, (x1 - x0) * V.scale, (y1 - y0) * V.scale);
  }

  // corpses and resting parts lie on the ground, under the living
  function drawRest(ctx, V) {
    if (!cfg.on) return;
    const m = 3 * V.scale;
    for (const gb of rest) {
      const sx = V.ox + gb.x * V.scale, sy = V.oy + gb.y * V.scale;
      if (sx < -m || sy < -m || sx > V.W + m || sy > V.H + m) continue;
      drawGibShape(ctx, gb, sx, sy, V.scale);
    }
    for (const c of corpses) {
      const k = c.t >= c.dur ? 1 : c.t / c.dur;
      const e = 1 - (1 - k) * (1 - k);
      const x = c.x0 + (c.x - c.x0) * e, y = c.y0 + (c.y - c.y0) * e;
      const sx = V.ox + x * V.scale, sy = V.oy + y * V.scale;
      if (sx < -m * 2 || sy < -m * 2 || sx > V.W + m * 2 || sy > V.H + m * 2) continue;
      drawCorpseTo(ctx, c, sx, sy, V.scale);
    }
  }

  // flying parts, above everything on the ground
  function drawAir(ctx, V) {
    if (!cfg.on) return;
    for (const gb of air) {
      const sx = V.ox + gb.x * V.scale, sy = V.oy + gb.y * V.scale;
      if (sx < -V.scale * 3 || sy < -V.scale * 3 || sx > V.W + V.scale * 3 || sy > V.H + V.scale * 3) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(sx + 2, sy + 2, V.scale * 0.14 * gb.size, V.scale * 0.09 * gb.size, 0, 0, TAU); ctx.fill();
      drawGibShape(ctx, gb, sx, sy, V.scale * (1 + Math.min(0.5, gb.z * 0.14)), gb.z * V.scale * 0.55);
    }
  }

  function stats() { return { corpses: corpses.length, rest: rest.length, air: air.length }; }

  return { setMap, setLevel, getLevel, enabled, addEvents, update, drawGround, drawRest, drawAir, stats, clear: () => { corpses.length = rest.length = air.length = 0; makeLayer(null); } };
}
