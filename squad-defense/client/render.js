// Canvas renderer: reads the simulation state and draws flat shapes. Never changes the state.
// `prev` holds last-tick positions by id so motion can be interpolated between 20 Hz ticks.
// Defense maps fit the screen; operation maps scroll with a camera that follows you.
// The darkness outside your squad's view cones is drawn here from the same rules as src/vision.js;
// bugs outside the squad's sight are not drawn at all.

import { BACKPACKS, DEVICES, ENEMIES, ITEMS, OPS, RULES, STRATAGEMS, STRIKE_LEAD, JET_DROP, TICK_RATE, VISION, WEAPONS } from '../src/config.js';
import { drawSoldier, GAME_WEAPON_ART } from '../art/soldier.js';
import { drawBug, bugCycle, GAME_BUG_ART } from '../art/bugs.js';
import { LEVELS } from './quality.js';
import { drawCreep, drawStructure } from '../art/base.js';
import { armorOf } from '../src/armor.js';
import { blocksShotAt, heightAt, solidAt } from '../src/map.js';
import { viewCone, visibleEnemyIds } from '../src/vision.js';
import { buildMiniTerrain, buildTerrain } from './terrain.js';
import { createGore } from './gore.js';
import { BIOME_STRUCTS, drawBiomeStructure } from './biomeart.js';
import { BIOME_RULES, PLATE, POD_DROP } from '../src/config.js';
import { drawDroppedBomb, drawFallingShell, drawJetFlyby, jetPose } from './shellfall.js';
import { drawJet, drawCarrier } from '../art/props.js';
import { drawTrooper } from '../art/trooper.js';
import { carrierPose } from '../src/garrison.js';
const TAU = Math.PI * 2;

// [body, barrel, half size in tiles, barrel width]
const SENTRY_LOOK = {
  turret: ['#8a96a3', '#dfe7ee', 0.38, 3],
  heavy_sentry: ['#6c7a89', '#dfe7ee', 0.48, 4],
  rocket_sentry: ['#7a8a6a', '#ffd27a', 0.42, 5],
  flame_sentry: ['#8a6a5a', '#ff8a3c', 0.4, 4],
};
// loot tint pairs by resource (pickups are kind 'loot' with a res)
const LOOT_COLORS = { scrap: ['#e8c86a', '#c9a24a'], bio: ['#9cff57', '#6fc23a'], alloy: ['#b4c4d4', '#8296a8'], data: ['#62d6ff', '#3a9cc4'] };
const ARMOR_COLORS = [null, '#8a9399', '#b4bcc2', '#dfe5ea', '#ffffff'];
const COLORS = {
  shot: '#ffe58a', spit: '#9cff57', extract: '#58f0a0',
  skitter: '#d8b36a', warrior: '#e0524f', spitter: '#7bd64a', ravager: '#a8683a', plated_warrior: '#c0624a', stalker: '#e8d890', bile_spitter: '#a8c84a', bulwark: '#7a5a3a', broodmother: '#b04fd8', nest: '#8a3f6e',
  elite: '#ffd34d', base: '#2f6f8f', baseInner: '#8fd3ff', hive: '#6e2a2a',
};

export function createRenderer(canvas, mini) {
  const ctx = canvas.getContext('2d');
  const mctx = mini ? mini.getContext('2d') : null;
  const gore = createGore();
  let lastDraw = 0;
  const flinch = new Map(); // bug id -> last hit (look-only): a short recoil kick and white flash
  const FLINCH_MS = 160;
  const fx = []; // short-lived visual effects from sim events
  const fog = document.createElement('canvas');
  const fctx = fog.getContext('2d');
  let scale = 20, ox = 0, oy = 0, W = 0, H = 0;
  let Q = LEVELS.high, qName = 'high', effDpr = 1, miniFrame = 0;
  function setQuality(name) { if (!LEVELS[name]) return; qName = name; Q = LEVELS[name]; effDpr = 0; spriteCache.clear(); spriteBytes = 0; if (fx.length > Q.fxCap) fx.splice(0, fx.length - Q.fxCap); }
  let terrain = null, miniTerrain = null, terrainFor = null;
  const cam = { x: 0, y: 0, ready: false };
  // Prototype: operation-map zoom follows the active weapon's view range (perks via mods.view).
  // Add ?fixedzoom to the URL to get the old constant zoom back.
  const ZOOM = { enabled: !/fixedzoom/.test(location.search), fill: 0.75, minHalf: 9, maxHalf: 20, ease: 0.06 };
  let zoomHalf = 12; // visible half-height in tiles, eased
  let shake = null;
  const pendingCalls = new Map(); // call id -> call, to open a pod when it lands
  const lastPos = new Map(); // player id -> [x, y] at the last tick, for walk poses
  const now = () => performance.now() / 1000;
  let state0 = null;

  function layout(state, focus, viewRange) {
    const dpr = Math.min(window.devicePixelRatio || 1, Q.dprCap);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      fog.width = Math.max(2, Math.round(canvas.width * Q.fog)); fog.height = Math.max(2, Math.round(canvas.height * Q.fog));
      if (dpr !== effDpr) { effDpr = dpr; spriteCache.clear(); spriteBytes = 0; }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.setTransform(dpr * Q.fog, 0, 0, dpr * Q.fog, 0, 0);
    const top = 48, bottom = 62;
    {
      if (ZOOM.enabled && viewRange) {
        const want = Math.max(ZOOM.minHalf, Math.min(ZOOM.maxHalf, viewRange * ZOOM.fill));
        zoomHalf += (want - zoomHalf) * ZOOM.ease;
      } else zoomHalf = 12;
      const viewH = H - top - bottom;
      scale = ZOOM.enabled ? Math.max(14, Math.min(48, Math.min(W / 1.6, viewH) / (2 * zoomHalf))) : Math.max(18, Math.min(40, Math.min(W, viewH) / 24));
      const home = state.map.drop || state.base || { x: state.map.w / 2, y: state.map.h / 2 };
      const tx = focus ? focus.x : home.x, ty = focus ? focus.y : home.y;
      if (!cam.ready) { cam.x = tx; cam.y = ty; cam.ready = true; }
      cam.x += (tx - cam.x) * 0.18; cam.y += (ty - cam.y) * 0.18;
      const halfW = W / 2 / scale, halfH = (H - top - bottom) / 2 / scale;
      // a map smaller than the view (Hold the base) stays centred instead of sticking to a corner
      const cx = state.map.w <= 2 * halfW ? state.map.w / 2 : Math.max(halfW, Math.min(state.map.w - halfW, cam.x));
      const cy = state.map.h <= 2 * halfH ? state.map.h / 2 : Math.max(halfH, Math.min(state.map.h - halfH, cam.y));
      ox = W / 2 - cx * scale; oy = top + (H - top - bottom) / 2 - cy * scale;
    }
  }

  if (shake && performance.now() < shake.until) { const m = shake.mag * (shake.until - performance.now()) / 260; ox += (Math.random() - 0.5) * 2 * m; oy += (Math.random() - 0.5) * 2 * m; }
  const toScreen = (x, y) => [ox + x * scale, oy + y * scale];
  const toWorld = (sx, sy) => [(sx - ox) / scale, (sy - oy) / scale];
  const onScreen = (x, y, pad = 2) => { const [sx, sy] = toScreen(x, y); return sx > -pad * scale && sy > -pad * scale && sx < W + pad * scale && sy < H + pad * scale; };

  function reset() { gore.clear(); pings.clear(); lastSweep = null; exploredFor = null; cam.ready = false; fx.length = 0; terrainFor = null; pendingCalls.clear(); lastPos.clear(); flinch.clear(); }

  function addEvents(state) {
    gore.addEvents(state.events);
    for (const e of state.events) {
      if (e.type === 'hit' && e.id != null) flinch.set(e.id, { t: performance.now(), dx: e.dx, dy: e.dy, mag: Math.min(1, 0.35 + e.dmg / 60) });
      if (e.type === 'pod_land') { // dust ring, flash and a short shake scaled by distance from the camera
        fx.push({ kind: 'ring', x: e.x, y: e.y, r: 3.2, t: 0, life: 18, color: '#d9c7a0' }); fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1.6, t: 0, life: 10, color: '#fff2c8' });
        for (let j = 0; j < 10; j++) { const a = j * 0.628 + (e.x % 1); fx.push({ kind: 'dust', x: e.x, y: e.y, vx: Math.cos(a), vy: Math.sin(a), t: 0, life: 26 + (j % 3) * 6 }); }
        const d = Math.hypot(e.x - cam.x, e.y - cam.y); if (d < 16) shake = { mag: (1 - d / 16) * 7, until: performance.now() + 260 };
      }
      if (e.type === 'plate') { const n = 5 + (e.lv === 0 ? 2 : 0); for (let j = 0; j < n; j++) { const a = Math.atan2(-e.dy, -e.dx) + (Math.random() - 0.5) * 1.6, sp = 2 + Math.random() * 3; fx.push({ kind: 'shard', x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 0.9, sz: 0.12 + Math.random() * 0.14, t: 0, life: 22 + Math.random() * 12, color: j % 2 ? '#8a5a43' : '#b07a5e' }); } fx.push({ kind: 'spark', x: e.x, y: e.y, t: 0, life: 6, color: '#ffe0a0' }); }
      else if (e.type === 'deflect') fx.push({ kind: 'spark', x: e.x, y: e.y, t: 0, life: 6, color: '#e8eef5' });
      else if (e.type === 'scrap') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.7, t: 0, life: 10, color: LOOT_COLORS[e.res]?.[0] ?? (e.res?.startsWith('pk_') ? '#ffb340' : '#e8c86a') });
      else if (e.type === 'drop') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1.2, t: 0, life: 14, color: '#ffd27a' });
      else if (e.type === 'boom') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#ff9a3c' });
      else if (e.type === 'tank_boom') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 3.2, t: 0, life: 20, color: '#ff5a2a' });
      else if (e.type === 'kill') { if (!gore.enabled()) fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 10, color: COLORS[e.enemy] || '#fff' }); }
      else if (e.type === 'place') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.8, t: 0, life: 8, color: '#9fe' });
      else if (e.type === 'reinforce') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1.4, t: 0, life: 16, color: '#7fd0ff' });
      else if (e.type === 'heal' || e.type === 'resupply') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#7dff9a' });
      else if (e.type === 'ammo') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#ffe58a' });
      else if (e.type === 'trooper_out') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.6, t: 0, life: 8, color: '#ff8a1f' });
      else if (e.type === 'trooper_down') fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 10, color: '#7b8996' });
      else if (e.type === 'trooper_leave') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.9, t: 0, life: 10, color: '#ff8a1f' });
      else if (e.type === 'beacon_land') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1, t: 0, life: 12, color: '#ffffff' });
      else if (e.type === 'revive') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1.6, t: 0, life: 18, color: '#7dff9a' });
      else if (e.type === 'pod_impact') { fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r * 1.6, t: 0, life: 22, color: '#ffd27a' }); fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#ffffff' }); fx.push({ kind: 'pod', x: e.x, y: e.y, t: 0, life: 50 }); }
      else if (e.type === 'player_down') fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 16, color: '#fff' });
      else if (e.type === 'device_lost' || e.type === 'wall_down') fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 12, color: '#aaa' });
      else if (e.type === 'breach_warn') fx.push({ kind: 'warn', x: e.x, y: e.y, t: 0, life: OPS.breachWarn + 10, color: '#ff4a3a' });
      else if (e.type === 'breach') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 2.5, t: 0, life: 18, color: '#ff4a3a' });
    }
    if (fx.length > Q.fxCap) fx.splice(0, fx.length - Q.fxCap);
  }

  // ?prof=1: per-section draw time (ms, averaged), read from globalThis.SD_PROF
  const PROF = /[?&]prof=1/.test(location.search);
  let lapT = 0;
  const lap = (n) => { if (/flush=1/.test(location.search)) ctx.getImageData(0, 0, 1, 1); const t = performance.now(), P = (globalThis.SD_PROF ||= {}); P[n] = (P[n] || 0) + (t - lapT); lapT = t; };
  let state_ = null;
  function draw(state, prev, alpha, view) {
    state_ = state;
    if (PROF) lapT = performance.now();
    if (terrainFor !== state.map) {
      terrain = buildTerrain(state.map);
      miniTerrain = buildMiniTerrain(state.map);
      terrainFor = state.map;
      gore.setMap(state.map);
    }
    const me = state.players.find((p) => p.id === view.humanId);
    const lerpP = (p) => { const q = prev.get(`p${p.id}`); return q ? [q[0] + (p.x - q[0]) * alpha, q[1] + (p.y - q[1]) * alpha] : [p.x, p.y]; };
    const live = me && me.alive ? me : state.players.find((p) => p.alive);
    const focus = live ? { x: lerpP(live)[0], y: lerpP(live)[1] } : null;
    const viewRange = live ? viewCone(live).range : 0;
    layout(state, focus, viewRange);
    const lerp = (ent) => {
      const p = prev.get(ent.id);
      return p ? [p[0] + (ent.x - p[0]) * alpha, p[1] + (ent.y - p[1]) * alpha] : [ent.x, ent.y];
    };
    if (PROF) lap('start');
    ctx.fillStyle = '#0b0d0a';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    terrain.draw(ctx, ox, oy, scale, W, H, effDpr || 1);
    if (PROF) lap('terrain');
    const tNow = performance.now();
    if (PROF) lap('terrainTail');
    gore.update(view.paused ? 0 : Math.min(0.05, (tNow - lastDraw) / 1000));
    lastDraw = tNow;
    if (PROF) lap('goreUpdate');
    const V = { ox, oy, scale, W, H };
    gore.drawGround(ctx, V);
    if (PROF) lap('goreGround');
    gore.drawRest(ctx, V);
    if (PROF) lap('goreRest');
    drawWalls(state);
    if (PROF) lap('walls');
    if (state.base) drawBase(state);
    drawZones(state);
    if (PROF) lap('zones');
    drawThrown(state, me);
    if (PROF) lap('thrown');
    for (const t of state.props) if (onScreen(t.x, t.y)) drawTank(t);
    if (PROF) lap('props');
    for (const d of state.devices) if (onScreen(d.x, d.y)) { if (d.dormant) { ctx.save(); ctx.globalAlpha = 0.45; drawDevice(d); ctx.restore(); drawDerelict(d); } else drawDevice(d); }
    if (PROF) lap('devices');
    drawCalls(state);
    if (PROF) lap('calls');
    drawBeacons(state);
    for (const k of state.pickups) if (onScreen(k.x, k.y)) drawPickup(k);
    if (PROF) lap('pickups');
    const seen = visibleEnemyIds(state, me ? me.squad : 1);
    useSprites = FORCE_SPRITES === '1' || (FORCE_SPRITES !== '0' && (Q.sprites === 'always' || (Q.sprites === 'swarm' && onScreenBugs(state, seen) > 24)));
    if (PROF) lap('vision');
    for (const e of state.enemies) if (seen.has(e.id) && onScreen(e.x, e.y)) drawEnemy(e, lerp(e));
    if (PROF) lap('enemies');
    state0 = state;
    drawPods(state, view);
    for (const p of state.players) drawPlayer(p, lerpP(p), view);
    if (PROF) lap('players');
    for (const t of state.troopers || []) if (onScreen(t.x, t.y)) drawGarrisonTrooper(t, lerp(t));
    for (const p of state.players) if (p.drone) drawDrone(p.drone);
    for (const cr of state.carriers || []) drawCarrierCraft(cr, state);
    gore.drawAir(ctx, V);
    if (PROF) lap('goreAir');
    for (const s of state.shots) if (onScreen(s.x, s.y)) drawShot(s, lerp(s));
    if (PROF) lap('shots');
    drawFx();
    if (PROF) lap('fx');
    drawFalling(state, view);
    if (PROF) lap('falling');
    drawFog(state, me, lerpP);
    if (PROF) lap('fog');
    for (const z of state.zones) if (z.kind === 'barrage' && z.jet) drawJetFlyby(ctx, drawJet, toScreen, z.jet, state.tick + jetFrac, scale, 'air');
    if (PROF) lap('jets');
    drawCursor(view);
    if (PROF) lap('cursor');
    if (live) focusAt = lerpP(live);
    if (!explored || explored.length !== state.map.w * state.map.h || terrainFor !== exploredFor) { setupExplored(state); exploredFor = terrainFor; }
    markExplored(state, me ? me.squad : 1);
    if (PROF) lap('explore');
    if (mctx && (mapT > 0 || mapOpen || ++miniFrame % Q.miniEvery === 0)) drawMini(state, view, seen);
    if (PROF) lap('minimap');
  }

  // ---- world ---------------------------------------------------------------------------
  // art size factor: world.html draws at about 48 px per soldier; the game soldier is r * 2 * 2.1
  const art = (px) => px * (RULES.playerRadius * 2 * 2.1 * scale) / 48;

  function drawWalls(state) {
    const { map } = state;
    const [x0, y0] = toWorld(0, 0), [x1, y1] = toWorld(W, H);
    const wall = (x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h && map.tiles[y * map.w + x] === 2;
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(map.h - 1, Math.floor(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(map.w - 1, Math.floor(x1)); x++) {
        if (!wall(x, y)) continue;
        const [sx, sy] = toScreen(x + 0.5, y + 0.5);
        const hp = state.wallHp[y * map.w + x];
        drawStructure(ctx, sx, sy, scale, { kind: 'wall', hp: hp ? Math.min(1, hp / 200) : 1, seed: x * 31 + y, links: { n: wall(x, y - 1), e: wall(x + 1, y), s: wall(x, y + 1), w: wall(x - 1, y) } });
      }
    }
  }

  function drawBase(state) {
    const b = state.base;
    const t = now();
    state.map.spawns.forEach((sp, i) => {
      const [sx, sy] = toScreen(sp.x, sp.y);
      const waveIdx = state.phase === 'wave' ? state.waveIndex - 1 : Math.min(state.waveIndex, state.waves.length - 1);
      const active = state.waves[waveIdx].activeSpawns.includes(i) && state.phase !== 'extract';
      drawCreep(ctx, sx, sy, scale * 3.6, { seed: i + 3, t });
      drawBug(ctx, sx, sy, scale * 2.2, { kind: 'nest', pose: active ? 'spawn' : 'idle', t: t + i, seed: i });
      if (active) { ctx.strokeStyle = `rgba(255,80,60,${0.5 + 0.5 * Math.sin(state.tick / 4)})`; ctx.lineWidth = 3; circle(sx, sy, scale * 1.8); ctx.stroke(); }
    });
    const [cx, cy] = toScreen(b.x, b.y);
    const bs = RULES.baseHalf * 2 * scale;
    drawStructure(ctx, cx, cy, bs * 1.15, { kind: 'hq', t, hp: b.hp / b.maxHp });
    bar(cx - bs / 2, cy - bs / 2 - 10, bs, 5, b.hp / b.maxHp, '#5ad1ff');
  }

  // a derelict turret: dark, with a repair ring while someone works on it
  function drawDerelict(d) {
    const [sx, sy] = toScreen(d.x, d.y);
    ctx.strokeStyle = 'rgba(255,211,77,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
    circle(sx, sy, 0.95 * scale); ctx.stroke(); ctx.setLineDash([]);
    if (d.repairBy) { ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(sx, sy, 1.15 * scale, -Math.PI / 2, -Math.PI / 2 + Math.min(1, d.repair / (3 * 20)) * Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#ffd34d'; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(d.repairBy ? 'REPAIRING' : 'DERELICT TURRET', sx, sy - 1.25 * scale);
  }
  function drawSides(state) {
    for (const sv of state.biomes?.salvage || []) {
      if (!onScreen(sv.x, sv.y, sv.r + 3)) continue;
      const [sx, sy] = toScreen(sv.x, sv.y);
      const col = sv.done ? '#58f0a0' : '#c9d6e0';
      zoneRing(sv.x, sv.y, sv.r, col, sv.done ? 1 : sv.progress / BIOME_RULES.salvage.need);
      ctx.fillStyle = col; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(sv.done ? 'SALVAGED' : 'WRECK', sx, sy - sv.r * scale - 10);
    }
    if (!state.sides) return;
    for (const o of state.sides.outposts) {
      if (!onScreen(o.x, o.y, o.r + 3)) continue;
      const [sx, sy] = toScreen(o.x, o.y);
      const col = o.done ? '#58f0a0' : '#ffd34d';
      zoneRing(o.x, o.y, o.r, col, o.done ? 1 : o.progress / (12 * 20));
      ctx.fillStyle = col; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(o.done ? 'OUTPOST HELD' : 'OUTPOST', sx, sy - o.r * scale - 10);
      ctx.fillRect(sx - 2, sy - 7, 4, 14); ctx.fillRect(sx - 7, sy - 2, 14, 4);
    }
  }
  function zoneRing(x, y, r, color, progress, dashed = true) {
    const [sx, sy] = toScreen(x, y);
    const rr = r * scale + 12;
    if (sx + rr < 0 || sy + rr < 0 || sx - rr > W || sy - rr > H) return; // ring entirely off screen: skip the stroke
    if (dashed) ctx.setLineDash([6, 6]);
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    circle(sx, sy, r * scale); ctx.stroke();
    ctx.setLineDash([]);
    if (progress > 0) {
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(sx, sy, r * scale + 4, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2); ctx.stroke();
    }
  }

  function drawZones(state) {
    const ex = state.extract;
    const t = now();
    const exOpen = state.mode === 'op' ? true : state.phase === 'extract';
    for (const d of state.devices) {
      if (d.type !== 'tar' || !onScreen(d.x, d.y)) continue;
      const [sx, sy] = toScreen(d.x, d.y);
      drawStructure(ctx, sx, sy, DEVICES.tar.radius * 2.2 * scale, { kind: 'tar', t, seed: d.id });
    }
    drawSides(state);
    if (exOpen) {
      const f = ex.calledAt ? Math.min(1, (state.tick - ex.calledAt) / (ex.arriveAt - ex.calledAt)) : 0;
      const [sx, sy] = toScreen(ex.x, ex.y);
      if (onScreen(ex.x, ex.y, 5)) drawStructure(ctx, sx, sy, ex.r * 2 * scale, { kind: 'extraction', t, active: !!ex.calledAt, progress: f || null });
      zoneRing(ex.x, ex.y, ex.r, COLORS.extract, f);
      if (onScreen(ex.x, ex.y, ex.r + 3)) {
      ctx.fillStyle = COLORS.extract; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('EXTRACTION', sx, sy - ex.r * scale - 8);
      }
    }
    if (state.op) for (const o of state.op.objectives) {
      const col = o.done ? '#5a6a55' : '#ffd34d';
      if (o.type === 'uplink') {
        const [sx, sy] = toScreen(o.x, o.y);
        if (onScreen(o.x, o.y, 5)) drawStructure(ctx, sx, sy, art(110), { kind: 'uplink', t, active: o.progress > 0 && !o.done, progress: o.done ? 1 : o.progress / o.need });
        zoneRing(o.x, o.y, o.r, col, o.progress / o.need);
      } else if (o.type === 'terminal') {
        zoneRing(o.x, o.y, o.r, col, o.progress / o.need);
      } else if (o.type === 'sample' && !o.done && !o.carrier) {
        const [sx, sy] = toScreen(o.item.x, o.item.y);
        drawStructure(ctx, sx, sy, art(44), { kind: 'sample', t, facing: 0.4 });
      } else if (o.type === 'nests' && !o.done) {
        zoneRing(o.x, o.y, 5.5, 'rgba(255,211,77,0.35)', 0);
      }
    }
    // small edge arrows for places the squad already found (never for ones it has not seen)
    if (state.op) {
      const pts = state.op.objectives.filter((o) => !o.done && o.touched).map((o) => ({ x: o.item ? o.item.x : o.x, y: o.item ? o.item.y : o.y, col: '#ffd34d' }));
      if (state.op.objectives.every((o) => o.done)) pts.push({ x: ex.x, y: ex.y, col: COLORS.extract });
      for (const q of pts) edgeArrow(q.x, q.y, q.col);
    }
  }
  function edgeArrow(x, y, col) {
    if (onScreen(x, y, 1)) return;
    const [sx, sy] = toScreen(x, y);
    const cx = W / 2, cy = H / 2, dx = sx - cx, dy = sy - cy, m = 34;
    const k = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
    const px = cx + dx * k, py = cy + dy * k, a = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.globalAlpha = 0.75; ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Thrown items on the ground: canister with a fuse blink, then the cloud, decoy rings or mend glow.
  function drawThrown(state, me) {
    const t = now() / 1000;
    for (const n of state.noises || []) { // faint rings where noise is going out (yours only, so the HUD is not a mess)
      if (!me || Math.hypot(n.x - me.x, n.y - me.y) > 1.5 || !onScreen(n.x, n.y, n.r)) continue;
      const [nx, ny] = toScreen(n.x, n.y), f = Math.min(1, (n.until - state.tick) / 40);
      ctx.strokeStyle = `rgba(255,220,120,${0.22 * f})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(nx, ny, n.r * scale, 0, TAU); ctx.stroke();
    }
    for (const z of state.zones) {
      if (z.kind || !onScreen(z.x, z.y, 12)) continue;
      const def = ITEMS[z.item]; if (!def) continue;
      const [sx, sy] = toScreen(z.x, z.y), k = scale / 20;
      if (z.armed && (z.item === 'haze' || z.item === 'mend')) {
        const col = z.item === 'haze' ? [150, 90, 200] : [90, 210, 130], R = def.radius * scale;
        const life = Math.min(1, (z.until - state.tick) / 20);
        for (let i = 0; i < 7; i++) {
          const a = t * (0.35 + i * 0.05) + i * 2.4, rr = R * (0.35 + 0.25 * ((i * 37) % 5) / 5);
          const cx = sx + Math.cos(a) * rr * 0.6, cy = sy + Math.sin(a) * rr * 0.6, pr = R * (0.55 + 0.1 * Math.sin(t + i));
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, pr);
          g.addColorStop(0, `rgba(${col},${0.28 * life})`); g.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, pr, 0, TAU); ctx.fill();
        }
        if (z.item === 'haze') { ctx.strokeStyle = 'rgba(190,140,230,0.35)'; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
      }
      if (z.item === 'decoy' && z.armed) {
        for (let i = 0; i < 3; i++) { const f = ((t * 0.8 + i / 3) % 1); ctx.strokeStyle = `rgba(255,190,70,${0.6 * (1 - f)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, (6 + f * 40) * k, 0, TAU); ctx.stroke(); }
      }
      if (z.item === 'foam') continue; // the barricade is a device
      // the canister itself
      const col = { haze: '#8a5fb0', mend: '#4fbf7a', decoy: '#d9a03a', stun: '#d8d8c8', cluster: '#b8573a' }[z.item] || '#aaa';
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(sx + 1, sy + 3 * k, 5 * k, 2 * k, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3d4247'; ctx.fillRect(sx - 3 * k, sy - 4 * k, 6 * k, 8 * k);
      ctx.fillStyle = col; ctx.fillRect(sx - 3 * k, sy - 1.5 * k, 6 * k, 3 * k);
      if (!z.armed && Math.floor(t * 8) % 2 === 0) { ctx.fillStyle = '#ff4030'; ctx.beginPath(); ctx.arc(sx, sy - 5 * k, 1.5 * k, 0, TAU); ctx.fill(); }
    }
  }

  function drawTank(k) {
    const [sx, sy] = toScreen(k.x, k.y);
    drawStructure(ctx, sx, sy, k.r * 2.4 * scale, { kind: 'tank', t: now(), hp: k.hp / OPS.tank.hp, seed: k.id });
    if (k.hp < OPS.tank.hp) bar(sx - k.r * scale, sy - k.r * scale - 5, k.r * 2 * scale, 3, k.hp / OPS.tank.hp, '#ff9a3c');
  }

  const SENTRY_WEAPON = { turret: 'gun', rocket_sentry: 'rocket', flame_sentry: 'flame' };
  function drawDevice(d) {
    if (d.type === 'tar') return; // drawn under everything in drawZones
    const [sx, sy] = toScreen(d.x, d.y);
    const t = now() + d.id * 0.13;
    const hp = d.hp / d.maxHp;
    const facing = Math.atan2(d.fy ?? 0, d.fx ?? 1);
    const firing = d.cd > 0 && DEVICES[d.type].rate && d.cd > DEVICES[d.type].rate - 3;
    if (SENTRY_WEAPON[d.type]) drawStructure(ctx, sx, sy, art(50), { kind: 'sentry', weapon: SENTRY_WEAPON[d.type], facing, firing, t, hp, seed: d.id });
    else if (d.type === 'heavy_sentry') drawStructure(ctx, sx, sy, art(58), { kind: 'heavy_sentry', facing, firing, t, hp, seed: d.id });
    else if (d.type === 'terminal') drawStructure(ctx, sx, sy, art(64), { kind: 'terminal', t, hp, active: true, seed: d.id });
    else if (d.type === 'mine') drawStructure(ctx, sx, sy, art(22), { kind: 'mine', t, seed: d.id });
    else if (d.type === 'at_mine') drawStructure(ctx, sx, sy, art(32), { kind: 'at_mine', t, seed: d.id });
    else if (d.type === 'barricade') drawStructure(ctx, sx, sy, scale * 1.35, { kind: 'barricade', facing: facing + Math.PI / 2, t, hp, seed: d.id });
    if (d.type !== 'mine' && d.type !== 'at_mine' && d.hp < d.maxHp) bar(sx - scale * 0.45, sy - scale * 0.8, scale * 0.9, 3, hp, d.type === 'terminal' ? '#9fe0ff' : '#ccc');
  }

  // called-in support: a blinking beacon while the pod is inbound, the pod falling in the last
  // half second, then the petals opening (renderer-only, after the call lands)
  function drawCalls(state) {
    const t = now();
    const live = new Set();
    for (const c of state.calls) {
      live.add(c.id);
      pendingCalls.set(c.id, c);
      if (!onScreen(c.x, c.y)) continue;
      const [sx, sy] = toScreen(c.x, c.y);
      const def = STRATAGEMS[c.type];
      const left = c.at - state.tick;
      const fall = 10;
      if (def.role !== 'strike' && def.role !== 'garrison' && left <= fall) drawStructure(ctx, sx, sy, art(70), { kind: 'droppod', stage: 'falling', progress: 1 - left / fall, t });
      else drawStructure(ctx, sx, sy, art(52), { kind: 'beacon', t, progress: 1 - left / def.delay });
    }
    for (const [id, c] of pendingCalls) {
      if (live.has(id)) continue;
      pendingCalls.delete(id);
      if (STRATAGEMS[c.type]?.role !== 'strike' && STRATAGEMS[c.type]?.role !== 'garrison') fx.push({ kind: 'pod', x: c.x, y: c.y, t: 0, life: 50 });
    }
  }

  // Mission-start drop pods, drawn from the state alone (so every client sees the same thing): a pulsing
  // landing ring, the capsule falling with a fire trail, the impact, hiss, hatch petals, and the empty pod
  // left on the ground for a while. The soldier is drawn by drawPlayer once the petals are open.
  function drawPods(state, view) {
    const t = now(), tk = state.tick, D = POD_DROP;
    for (const p of state.players) {
      const q = p.pod;
      if (!q || tk > q.readyAt + 420 || !onScreen(q.x, q.y, 6)) continue;
      const [sx, sy] = toScreen(q.x, q.y);
      if (tk < q.fallAt) { // landing mark
        ctx.strokeStyle = 'rgba(255,190,80,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); circle(sx, sy, 1.5 * scale); ctx.stroke(); ctx.setLineDash([]);
        continue;
      }
      if (tk < q.dropAt) {
        const k = (tk - q.fallAt) / (q.dropAt - q.fallAt);
        // ground: the pod's shadow tightens and darkens as it comes in, with the warning ring
        ctx.strokeStyle = `rgba(255,170,60,${0.35 + 0.4 * k})`; ctx.lineWidth = 2; circle(sx, sy, (1.9 - 0.5 * k) * scale); ctx.stroke();
        ctx.fillStyle = `rgba(0,0,0,${0.12 + 0.4 * k})`; circle(sx, sy, (1.9 - 0.9 * k) * scale); ctx.fill();
        // sky: the capsule drops in from up and to the left, big at first, with a re-entry plume behind it
        const hgt = Math.pow(1 - k, 1.6), px = sx - hgt * scale * 7, py = sy - hgt * scale * 11, z = 1 + hgt * 0.9;
        { // re-entry plume: a tapered flame streak (white-hot at the capsule) with a smoke tail behind it
          const dl = Math.hypot(0.64, 1), dx = -0.64 / dl, dy = -1 / dl, nx = -dy, ny = dx, L = scale * 7.5 * (1 + hgt), w0 = scale * 0.85 * z;
          const tx = px + dx * L, ty = py + dy * L, gr = ctx.createLinearGradient(px, py, tx, ty);
          gr.addColorStop(0, 'rgba(255,248,215,0.95)'); gr.addColorStop(0.25, 'rgba(255,170,60,0.85)'); gr.addColorStop(0.7, 'rgba(230,80,30,0.4)'); gr.addColorStop(1, 'rgba(120,50,30,0)');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(px + nx * w0, py + ny * w0); ctx.quadraticCurveTo(px + dx * L * 0.5 + nx * w0 * 0.9, py + dy * L * 0.5 + ny * w0 * 0.9, tx, ty); ctx.quadraticCurveTo(px + dx * L * 0.5 - nx * w0 * 0.9, py + dy * L * 0.5 - ny * w0 * 0.9, px - nx * w0, py - ny * w0); ctx.closePath(); ctx.fill();
          for (let i = 1; i <= 7; i++) { const f = i / 7; ctx.fillStyle = `rgba(80,72,66,${0.38 * (1 - f)})`; circle(px + dx * L * (0.55 + f * 0.75) + nx * Math.sin(i * 2.1) * scale * 0.3, py + dy * L * (0.55 + f * 0.75) + ny * Math.sin(i * 2.1) * scale * 0.3, scale * (0.3 + f * 0.5)); ctx.fill(); }
        }
        ctx.fillStyle = `rgba(255,200,120,${0.25 + 0.5 * k})`; circle(px, py, scale * 1.05 * z); ctx.fill(); // heat glow
        drawStructure(ctx, px, py, art(70) * z, { kind: 'droppod', stage: 'landed', t, hot: 0.4 + 0.6 * k, burn: k > 0.72 ? Math.min(1, (k - 0.72) / 0.18) : 0 });
        if (k > 0.8) { ctx.fillStyle = `rgba(255,240,200,${(k - 0.8) * 3})`; circle(sx, sy, scale * 0.9); ctx.fill(); } // retro-burn flash at touchdown
        continue;
      }
      const age = tk - q.dropAt;
      const fade = tk > q.readyAt + 360 ? 1 - (tk - q.readyAt - 360) / 60 : 1;
      ctx.globalAlpha = Math.max(0, fade);
      if (tk < q.openAt) drawStructure(ctx, sx, sy, art(70), { kind: 'droppod', stage: 'landed', t });
      else drawStructure(ctx, sx, sy, art(70), { kind: 'droppod', stage: 'open', progress: Math.min(1, (tk - q.openAt) / (D.step * 0.8)), t });
      // steam from the vents while the capsule cools, before the hatch goes
      if (tk < q.openAt + 6) for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + 0.4, r0 = 0.5 + ((t * 0.9 + i * 0.37) % 1) * 1.5, al = 0.4 * (1 - ((t * 0.9 + i * 0.37) % 1)) * Math.min(1, age / 4);
        ctx.fillStyle = `rgba(235,240,240,${al})`; circle(sx + Math.cos(a) * r0 * scale, sy + Math.sin(a) * r0 * scale - ((t * 0.9 + i * 0.37) % 1) * scale * 0.6, scale * (0.16 + 0.2 * ((t * 0.9 + i * 0.37) % 1))); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // reinforcement beacons: a white beacon where it landed, then a red warning circle and the falling pod
  function drawBeacons(state) {
    const t = now(), P = RULES.pod;
    for (const b of state.beacons || []) {
      if (!onScreen(b.x, b.y)) continue;
      const [sx, sy] = toScreen(b.x, b.y);
      if (state.tick < b.landAt) { // in flight: a small arc from the thrower
        const k = 1 - (b.landAt - state.tick) / P.flight, x = b.fromX + (b.x - b.fromX) * k, y = b.fromY + (b.y - b.fromY) * k;
        const [fx0, fy0] = toScreen(x, y);
        ctx.fillStyle = '#fff'; circle(fx0, fy0 - Math.sin(k * Math.PI) * scale * 1.6, scale * 0.12); ctx.fill();
        continue;
      }
      const left = b.hitAt - state.tick;
      if (state.tick >= b.podAt) {
        ctx.fillStyle = 'rgba(255,60,40,0.18)'; circle(sx, sy, P.radius * scale); ctx.fill();
        ctx.strokeStyle = '#ff4a3a'; ctx.lineWidth = 2; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 14); circle(sx, sy, P.radius * scale); ctx.stroke(); ctx.globalAlpha = 1;
        drawStructure(ctx, sx, sy, art(70), { kind: 'droppod', stage: 'falling', progress: 1 - left / P.warn, t });
      } else drawStructure(ctx, sx, sy, art(52), { kind: 'beacon', t, progress: 1 - (b.podAt - state.tick) / P.lock });
    }
  }

  // scrap: a little pile of shards, bigger for bigger caches; support weapons: a crate with a stripe
  function drawPickup(k) {
    const [sx, sy] = toScreen(k.x, k.y);
    const s = scale;
    if (k.kind === 'loot') {
    const tint = LOOT_COLORS[k.res] ?? (k.res.startsWith('pk_') ? ['#ffb340', '#d98a1c'] : LOOT_COLORS.scrap);
      const n = Math.min(5, 1 + Math.floor(k.amount / 6));
      const pulse = 0.85 + 0.15 * Math.sin(performance.now() / 250 + k.id);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; circle(sx + 2, sy + 3, s * 0.3); ctx.fill();
      for (let i = 0; i < n; i++) {
        const ox = ((i * 37) % 7 - 3) * s * 0.07, oy = ((i * 53) % 5 - 2) * s * 0.07;
        ctx.fillStyle = i % 2 ? tint[1] : tint[0];
        poly(sx + ox, sy + oy, s * 0.16 * pulse, 4, i + k.id); ctx.fill();
      }
    } else {
      drawStructure(ctx, sx, sy, art(30), { kind: 'crate', t: now(), seed: k.id });
      ctx.fillStyle = '#ffd27a'; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText((k.kind === 'pack' ? BACKPACKS[k.pack].name : WEAPONS[k.weapon].name).toUpperCase(), sx, sy - s * 0.6);
    }
  }


  // Cached bugs: each look (kind x facing x gait frame x variant x damage) is drawn once into a small canvas, then stamped.
  // Facing is snapped to 16 steps and the leftover angle is applied as a rotation, so turning stays smooth.
  const SP = { FACES: 16, FRAMES: 8, V: 2, MAX_BYTES: 28 * 1048576 };
  const spriteCache = new Map();
  let spriteBytes = 0;
  const FORCE_SPRITES = new URLSearchParams(location.search).get('sprites');
  let useSprites = false;
  // armor state for the art: [front, side, rear] after breakage, and which plates are cracked
  function armorState(e) {
    if (!e.lost) return null;
    const arm = [0, 1, 2].map((s) => armorOf(e, s)), worn = [0, 1, 2].map((s) => (arm[s] > 0 && e.armHp[s] < PLATE.hp * 0.5 ? 1 : 0));
    return { arm, worn, key: arm.join('') + worn.join('') };
  }
  function drawBugCached(sx, sy, size, e, pose, facing) {
    const dpr = effDpr || 1, TWO_PI = Math.PI * 2;
    const sb = Math.pow(1.12, Math.round(Math.log(size) / Math.log(1.12))); // size bucket, so zooming does not flood the cache
    const half = e.type === 'spitter' ? 0.95 : 0.7; // measured: no bug art reaches past 0.9 x size from its centre
    const side = Math.max(8, Math.ceil(2 * half * sb * dpr));
    const step = TWO_PI / SP.FACES, fb = ((Math.round(facing / step) % SP.FACES) + SP.FACES) % SP.FACES;
    const period = bugCycle(e.type, pose);
    const fr = Math.floor((((now() / period) + e.id * 0.37) % 1) * SP.FRAMES);
    const hpb = e.hp / e.maxHp > 0.5 ? 1 : 0;
    const as = armorState(e);
    const key = `${e.type}|${e.elite ? 1 : 0}|${as ? as.key : ''}|${pose}|${fb}|${fr}|${e.id % SP.V}|${hpb}|${Math.round(Math.log(sb) / Math.log(1.12))}|${dpr}`;
    let c = spriteCache.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = side;
      drawBug(c.getContext('2d'), side / 2, side / 2, sb * dpr, { kind: GAME_BUG_ART[e.type] ?? e.type, pose, facing: fb * step, t: (fr / SP.FRAMES) * period, elite: e.elite, hp: hpb ? 1 : 0.4, seed: e.id % SP.V, arm: as?.arm, worn: as?.worn });
      spriteCache.set(key, c); spriteBytes += side * side * 4;
      if (spriteBytes > SP.MAX_BYTES) { // drop the oldest quarter
        let n = Math.ceil(spriteCache.size / 4);
        for (const [k, v] of spriteCache) { if (n-- <= 0) break; spriteBytes -= v.width * v.height * 4; spriteCache.delete(k); }
      }
    }
    const w = (side / dpr) * (size / sb);
    const resid = facing - fb * step;
    if (Math.abs(resid) > 0.01 && Math.abs(resid) < 1) { ctx.save(); ctx.translate(sx, sy); ctx.rotate(resid); ctx.drawImage(c, -w / 2, -w / 2, w, w); ctx.restore(); }
    else ctx.drawImage(c, sx - w / 2, sy - w / 2, w, w);
  }
  function onScreenBugs(state, seen) { let n = 0; for (const e of state.enemies) if (seen.has(e.id) && onScreen(e.x, e.y)) n++; return n; }
  function drawEnemy(e, [x, y]) {
    let fl = flinch.get(e.id), kick = 0;
    if (fl) { const a = (performance.now() - fl.t) / FLINCH_MS; if (a >= 1) { flinch.delete(e.id); fl = null; } else { kick = (1 - a) * fl.mag; x += fl.dx * 0.18 * kick; y += fl.dy * 0.18 * kick; } }
    const [sx, sy] = toScreen(x, y);
    const r = e.r * scale;
    if (BIOME_STRUCTS.has(e.type)) {
      const v = e.type === 'vent' && state_.biomes ? state_.biomes.vents.find((q) => q.id === e.id) : null;
      drawBiomeStructure(ctx, sx, sy, scale, e, now(), v ? { warn: v.warned, jet: v.last != null && state_.tick - v.last < 10, jetR: BIOME_RULES.ventRadius } : {});
      if (e.hp < e.maxHp) bar(sx - r, sy - r - 5, r * 2, 3, e.hp / e.maxHp, '#ff6b5a');
      return;
    }
    const pose = e.type === 'nest' ? 'spawn' : e.cd > 0 && e.cd > ENEMIES[e.type].rate - 6 ? 'attack' : 'walk';
    if (e.type === 'nest') drawCreep(ctx, sx, sy, r * 4.5, { seed: e.id, t: now() });
    const size = r * 2 * 2.1, facing = Math.atan2(e.fy || 0, e.fx || 1);
    if (useSprites && e.type !== 'nest') drawBugCached(sx, sy, size, e, pose, facing);
    else drawBug(ctx, sx, sy, size, { kind: GAME_BUG_ART[e.type] ?? e.type, pose, facing, t: now() + e.id * 0.37, elite: e.elite, hp: e.hp / e.maxHp, seed: e.id, arm: armorState(e)?.arm, worn: armorState(e)?.worn });
    if (e.elite || e.type === 'broodmother') { ctx.strokeStyle = 'rgba(255,211,77,0.55)'; ctx.lineWidth = 1.5; circle(sx, sy, r * 1.25); ctx.stroke(); }
    if (kick > 0 && e.type !== 'nest') { ctx.globalAlpha = Math.min(0.55, kick * 0.6); ctx.fillStyle = '#fff'; circle(sx, sy, r * (1 + kick * 0.15)); ctx.fill(); ctx.globalAlpha = 1; }
    if (e.hp < e.maxHp) bar(sx - r, sy - r - 5, r * 2, 3, e.hp / e.maxHp, '#ff6b5a');
  }

  function playerPose(p, x, y) {
    const lp = lastPos.get(p.id);
    lastPos.set(p.id, [x, y]);
    const moving = lp && Math.hypot(x - lp[0], y - lp[1]) > 0.004;
    const g = p.guns[p.slot];
    const w = WEAPONS[g.id];
    if (!p.alive) return ['downed', null];
    if (g.reloadLeft > 0) return ['reload', 1 - g.reloadLeft / w.reload];
    if (g.cd > 0 && g.cd > w.rate - 3) return ['fire', null];
    if (p.running) return ['run', null];
    return [moving ? 'walk' : 'idle', null];
  }

  // Garrison troopers: small, generic infantry (art/trooper.js), clearly not one of the squad's big soldiers
  function drawGarrisonTrooper(t, [x, y]) {
    const [sx, sy] = toScreen(x, y);
    const size = RULES.playerRadius * 2 * 2.1 * scale * 0.78;
    const ph = (state0 ? state0.tick : 0) * 0.5 + t.id;
    drawTrooper(ctx, sx, sy + (t.pose === 'walk' ? Math.sin(ph) * 0.6 : 0), size, { role: t.kind, facing: Math.atan2(t.fy, t.fx) });
    if (t.hp < t.maxHp) bar(sx - scale * 0.4, sy - scale * 0.75, scale * 0.8, 2.5, t.hp / t.maxHp, '#ff8a1f');
    if (t.kind === 'medic' && t.healing && state0) { // thin green line to the patient
      const tgt = state0.players.find((q) => q.id === t.healing) || (state0.troopers || []).find((q) => q.id === t.healing);
      if (tgt) { const [tx, ty] = toScreen(tgt.x, tgt.y); ctx.strokeStyle = 'rgba(125,255,154,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke(); }
    }
  }

  // The TC-1 troop carrier (art/props.js): flies in along the pad's long axis, lands, drops its ramp, lifts off again
  function drawCarrierCraft(cr, state) {
    const P = carrierPose(cr, state.tick + jetFrac);
    if (P.stage === 'gone') return;
    const along = P.along, x = cr.x + cr.hx * along, y = cr.y + cr.hy * along;
    if (!onScreen(x, y, 14)) return;
    const [sx, sy] = toScreen(x, y);
    const k = (12.4 * scale) / 540 * (1 + 0.28 * P.lift); // ~12 tiles long on the ground; closer to the lens when high
    ctx.save();
    ctx.translate(sx, sy); ctx.rotate(Math.atan2(cr.hy, cr.hx)); ctx.scale(k, k);
    if (P.lift > 0.02) { ctx.save(); ctx.translate(18 * P.lift * 4, 26 * P.lift * 4); ctx.globalAlpha = 0.34 - 0.12 * P.lift; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.roundRect(-250, -105, 500, 210, 30); ctx.fill(); ctx.restore(); }
    ctx.translate(-270, -125);
    drawCarrier(ctx, state.tick / TICK_RATE, { ramp: P.ramp, lift: 0.3 + P.lift * 0.7, spin: 4 + 14 * P.lift + 8 });
    ctx.restore();
  }

  function drawDrone(d) {
    if (!onScreen(d.x, d.y)) return;
    const [sx, sy] = toScreen(d.x, d.y), k = scale / 20, t = (state0 ? state0.tick : 0) * 0.9;
    ctx.save(); ctx.translate(sx, sy);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 10 * k, 6 * k, 2.5 * k, 0, 0, TAU); ctx.fill();
    ctx.translate(0, -8 * k);
    for (const a of [0.8, 2.4, 4.0, 5.5]) { ctx.save(); ctx.rotate(a); ctx.fillStyle = '#cfd4d2'; ctx.fillRect(4 * k, -0.8 * k, 5 * k, 1.6 * k); ctx.rotate(-a);
      ctx.strokeStyle = 'rgba(220,230,230,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 8 * k, Math.sin(a) * 8 * k, 3.5 * k, 3.5 * k * Math.abs(Math.sin(t + a)), 0, 0, TAU); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = '#eef0ee'; ctx.beginPath(); ctx.arc(0, 0, 4 * k, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d33a2c'; ctx.fillRect(-1 * k, -2.5 * k, 2 * k, 5 * k); ctx.fillRect(-2.5 * k, -1 * k, 5 * k, 2 * k);
    ctx.restore();
  }

  // helmet light ring: one role colour per equipped support call, dark segments for the empty slots (max 5)
  function lightRing(p) {
    const slots = Math.max(p.strats.length, Math.min(5, p.mods?.supportSlots ?? p.strats.length));
    const out = p.strats.map((st) => STRATAGEMS[st.id].role || null);
    while (out.length < slots) out.push(null);
    return out.slice(0, 5);
  }

  function drawPlayer(p, [x, y], view) {
    if (!onScreen(x, y)) return;
    const [sx, sy] = toScreen(x, y);
    const r = RULES.playerRadius * scale;
    const [pose, progress] = playerPose(p, x, y);
    if (p.extracted) return;
    if (p.pod && state0 && state0.tick < p.pod.openAt + POD_DROP.step * 0.35) return; // still inside the capsule
    if (!p.alive && p.gibbed) return; // nothing whole left: the gore layer drew the pieces
    const downed = !p.alive && state0 && state0.tick < p.downAt + RULES.downTime;
    if (downed) { // 15 s revive window: a ring that drains amber to red, and the reviver's progress in green
      const left = (p.downAt + RULES.downTime - state0.tick) / RULES.downTime;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; circle(sx, sy, r * 1.9); ctx.stroke();
      ctx.strokeStyle = left > 0.35 ? '#ffb340' : '#ff4a3a';
      ctx.beginPath(); ctx.arc(sx, sy, r * 1.9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
      const rv = state0.players.find((q) => q.reviving === p.id);
      if (rv) { ctx.strokeStyle = '#7dff9a'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, rv.reviveWork / RULES.reviveHold)); ctx.stroke(); }
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(r * 0.9)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(String(Math.ceil((p.downAt + RULES.downTime - state0.tick) / 20)), sx, sy - r * 2.2); ctx.textAlign = 'start';
    } else if (!p.alive) { // dead: a body and a white reinforcement marker
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); circle(sx, sy, r * 1.6); ctx.stroke(); ctx.setLineDash([]);
    }
    const g = p.guns[p.slot];
    drawSoldier(ctx, sx, sy, r * 2 * 2.1, {
      cls: 'cadet',
      helmet: p.look?.helmet, armor: p.look?.armor, backpack: p.look?.backpack ?? 'none',
      weapon: GAME_WEAPON_ART[g.id] ?? 'rifle',
      pose, progress, droneOut: !!p.drone, boosting: !!(state0 && p.boostUntil > state0.tick),
      facing: Math.atan2(p.fy, p.fx),
      t: now() + p.id * 0.37,
      loadout: lightRing(p),
    });
    if (!p.alive) return;
    if (p.shield) { // held shield: a bright 120 degree arc in front while it holds, a dim dashed one while it recharges
      const f = Math.atan2(p.fy, p.fx), up = p.shield.hp > 0, k = Math.max(0, p.shield.hp) / 400;
      ctx.save(); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(sx, sy, r * 2.2, f - Math.PI / 3, f + Math.PI / 3);
      ctx.strokeStyle = 'rgba(10,12,12,0.7)'; ctx.lineWidth = 6; ctx.stroke();
      if (up) { ctx.strokeStyle = `rgba(255,${Math.round(150 + 80 * k)},70,${0.5 + 0.5 * k})`; ctx.lineWidth = 3.5; ctx.stroke(); }
      else { ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(160,170,170,0.45)'; ctx.lineWidth = 2.5; ctx.stroke(); }
      ctx.restore();
    }
    if (p.id === view.humanId) { const cy = sy - r * 3.3; ctx.fillStyle = '#ffe58a'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx - 4, cy - 5); ctx.lineTo(sx + 4, cy - 5); ctx.lineTo(sx, cy); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    if (p.carrying) drawStructure(ctx, sx, sy - r * 2.8, art(26), { kind: 'sample', t: now() });
    bar(sx - r * 1.3, sy - r * 2.3, r * 2.6, 3, p.hp / p.maxHp, '#7dff9a');
    if (view.speakerId && p.id === view.speakerId) { // a teammate is talking: a small amber radio mark above the health bar
      const t = now() / 1000, mx = sx, my = sy - r * 2.9;
      ctx.save(); ctx.fillStyle = 'rgba(14,17,18,0.85)'; ctx.strokeStyle = '#ffb340'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(mx - 9, my - 5, 18, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffb340';
      for (let i = 0; i < 3; i++) { const h = 2 + 5 * (0.5 + 0.5 * Math.sin(t * 12 + i * 1.7)); ctx.fillRect(mx - 5 + i * 4, my + 3 - h, 2, h); }
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.id === view.humanId ? 'YOU' : p.name, sx, sy + r * 3.1);
  }

  function drawShot(s, [x, y]) {
    const [sx, sy] = toScreen(x, y);
    if (s.splash) {
      ctx.fillStyle = s.kind === 'frag' ? '#c8c8c8' : '#ffb347'; circle(sx, sy, scale * 0.16); ctx.fill();
      return;
    }
    ctx.strokeStyle = s.team === 'e' ? COLORS.spit : s.kind === 'flamer' ? '#ff8a3c' : COLORS.shot;
    ctx.lineWidth = s.team === 'e' ? 4 : 2;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - s.vx * scale * 0.8, sy - s.vy * scale * 0.8); ctx.stroke();
  }

  // strike shells in flight: the shell's last STRIKE_LEAD ticks, seen falling from the lens to the ground
  let lastTick = -1, lastTickMs = 0, jetFrac = 0;
  function drawFalling(state, view) {
    const ms = performance.now();
    if (state.tick !== lastTick) { lastTick = state.tick; lastTickMs = ms; }
    const frac = jetFrac = Math.min(1, (ms - lastTickMs) / (1000 / TICK_RATE)) * (view.paused ? 0 : 1);
    const tickF = state.tick + frac;
    for (const z of state.zones) {
      if (z.kind !== 'barrage') continue;
      if (z.jet) drawJetFlyby(ctx, drawJet, toScreen, z.jet, tickF, scale, 'ground');
      for (const sh of z.shells) {
        const left = sh.at - state.tick - frac, jetDrop = z.jet && sh === z.shells[0], span = jetDrop ? JET_DROP : STRIKE_LEAD;
        if (sh.done || left <= 0 || left > span || !onScreen(sh.x, sh.y)) continue;
        const [sx, sy] = toScreen(sh.x, sh.y);
        const p = 1 - left / span, splash = sh.blasts ? sh.blasts[0].r : z.splash;
        if (jetDrop) { // the jet's own drop: leaves the belly at the jet's position and falls to the target
          const J = jetPose(z.jet, sh.at - JET_DROP, scale), [ox, oy] = toScreen(J.x, J.y);
          drawDroppedBomb(ctx, ox, oy, sx, sy, scale, z.strat, p, splash);
        } else drawFallingShell(ctx, sx, sy, scale, z.strat, p, splash, z.jet ? 0.3 : 1); // the rest of a barrage: submunitions
      }
    }
  }

  function drawFx() {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.t++;
      if (f.t > f.life) { fx.splice(i, 1); continue; }
      const k = f.t / f.life;
      const [sx, sy] = toScreen(f.x, f.y);
      const m = Math.max(f.r || 0, 8) * scale + 20; // effects fully off screen still age, but are not drawn
      if (sx < -m || sy < -m || sx > W + m || sy > H + m) continue;
      if (f.kind === 'dust') { // soft ground dust pushed out by the landing
        ctx.globalAlpha = 0.5 * (1 - k); ctx.fillStyle = '#b8a888';
        circle(sx + f.vx * k * scale * 2.4, sy + f.vy * k * scale * 2.4, scale * (0.35 + 0.7 * k)); ctx.fill(); ctx.globalAlpha = 1; continue;
      }
      if (f.kind === 'pod') {
        ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
        drawStructure(ctx, sx, sy, art(70), { kind: 'droppod', stage: 'open', progress: Math.min(1, k * 2.5), t: now() });
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalAlpha = f.kind === 'warn' ? 0.5 + 0.5 * Math.sin(f.t / 2) : 1 - k;
      if (f.kind === 'ring') { ctx.strokeStyle = f.color; ctx.lineWidth = 3; circle(sx, sy, f.r * scale * (0.4 + 0.6 * k)); ctx.stroke(); }
      else if (f.kind === 'warn') { ctx.fillStyle = 'rgba(255,60,40,0.25)'; circle(sx, sy, 2.2 * scale); ctx.fill(); ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.stroke(); }
      else if (f.kind === 'burst') {
        ctx.fillStyle = f.color;
        for (let j = 0; j < 6; j++) { const a = j * 1.047 + f.x; ctx.fillRect(sx + Math.cos(a) * k * scale * 0.8 - 1.5, sy + Math.sin(a) * k * scale * 0.8 - 1.5, 3, 3); }
      } else if (f.kind === 'shard') {
        const d = (1 - Math.pow(1 - Math.min(1, k * 1.4), 2)); // fly out fast, then settle
        const px = sx + f.vx * d * scale * 0.22, py = sy + f.vy * d * scale * 0.22, a = f.rot + f.spin * f.t, s = f.sz * scale;
        ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.fillStyle = f.color; ctx.strokeStyle = 'rgba(10,6,4,0.85)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(-s, -s * 0.5); ctx.lineTo(s, -s * 0.7); ctx.lineTo(s * 0.7, s * 0.6); ctx.lineTo(-s * 0.6, s * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      } else if (f.kind === 'spark') {
        ctx.strokeStyle = f.color; ctx.lineWidth = 1.5;
        for (let j = 0; j < 4; j++) { const a = j * 1.571 + f.x * 3; const d0 = k * scale * 0.15, d1 = d0 + scale * 0.22; ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * d0, sy + Math.sin(a) * d0); ctx.lineTo(sx + Math.cos(a) * d1, sy + Math.sin(a) * d1); ctx.stroke(); }
      } else if (f.kind === 'beacon') {
        ctx.strokeStyle = f.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - scale * 6 * (1 - k)); ctx.stroke();
        circle(sx, sy, scale * 0.5); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---- vision ------------------------------------------------------------------------------
  // Darkness everywhere except what the squad sees: each member's cone (from the active weapon)
  // and small all-around circle, ray-cast against solid tiles, plus sentry ranges.
  function drawFog(state, me, lerpP) {
    if (globalThis.SD_NOFOG) return; // gore lab only: F toggles the darkness
    fctx.globalCompositeOperation = 'source-over';
    fctx.clearRect(0, 0, W, H);
    fctx.fillStyle = 'rgba(4,6,4,0.66)';
    fctx.fillRect(0, 0, W, H);
    fctx.globalCompositeOperation = 'destination-out';
    fctx.fillStyle = '#000';
    const squad = me ? me.squad : 1;
    for (const p of state.players) {
      if (!p.alive || p.squad !== squad) continue;
      const [x, y] = lerpP(p);
      const [range, cosHalf] = WEAPONS[p.guns[p.slot].id].view;
      const a = Math.atan2(p.fy, p.fx), half = Math.acos(cosHalf);
      cast(state, x, y, a - Math.PI, a + Math.PI, VISION.around, 40);
      cast(state, x, y, a - half, a + half, range, 48);
    }
    for (const d of state.devices) if (d.range && onScreen(d.x, d.y, d.range)) cast(state, d.x, d.y, -Math.PI, Math.PI, d.range, 40);
    fctx.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(fog, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function cast(state, x, y, a0, a1, range, rays) {
    const [sx, sy] = toScreen(x, y);
    fctx.beginPath();
    fctx.moveTo(sx, sy);
    for (let i = 0; i <= rays; i++) {
      const a = a0 + ((a1 - a0) * i) / rays;
      const dx = Math.cos(a), dy = Math.sin(a);
      let d = 0.2;
      const top = Math.max(heightAt(state.map, x, y), 0);
      while (d < range) {
        if (blocksShotAt(state.map, x + dx * d, y + dy * d, top)) break;
        d += 0.2;
      }
      d = Math.min(range, d + 0.35);
      fctx.lineTo(sx + dx * d * scale, sy + dy * d * scale);
    }
    fctx.closePath();
    fctx.fill();
  }

  function drawCursor(view) {
    if (!view.mouse) return;
    const [mx, my] = toScreen(view.mouse.x, view.mouse.y);
    const tx = Math.floor(view.mouse.x), ty = Math.floor(view.mouse.y);
    if (view.placeOk !== undefined) {
      const [sx, sy] = toScreen(tx, ty);
      ctx.strokeStyle = view.placeOk ? 'rgba(120,255,160,0.5)' : 'rgba(255,90,90,0.35)';
      ctx.lineWidth = 1.5; ctx.strokeRect(sx + 1, sy + 1, scale - 2, scale - 2);
    }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mx - 8, my); ctx.lineTo(mx - 3, my); ctx.moveTo(mx + 3, my); ctx.lineTo(mx + 8, my);
    ctx.moveTo(mx, my - 8); ctx.lineTo(mx, my - 3); ctx.moveTo(mx, my + 3); ctx.lineTo(mx, my + 8);
    ctx.stroke();
  }

  // ---- radar minimap + full map (M) ----------------------------------------------------------
  // Prototype rules (my guesses, tune in MAP_RULES): the minimap is a round radar centred on you that
  // shows bugs within RADAR_RANGE tiles even in the dark (client-only; the sim's sight is unchanged).
  // Press M for the whole map: only explored ground is drawn. Defend missions start fully explored.
  // Operation objectives show on the map once found (touched) or done; extraction shows once all are done.
  const MAP_RULES = { radarRange: 24, preExplored: (state) => state.mode !== 'op', objectives: 'found' };
  const SWEEP_MS = 1800, pings = new Map(); let lastSweep = null;
  let exploredFor = null, explored = null, cover = null, coverCtx = null, mapOpen = false, mapT = 0, focusAt = [0, 0];

  function setupExplored(state) {
    const { w, h } = state.map;
    explored = new Uint8Array(w * h);
    cover = document.createElement('canvas'); cover.width = w; cover.height = h;
    coverCtx = cover.getContext('2d');
    coverCtx.fillStyle = 'rgba(5,7,5,1)'; coverCtx.fillRect(0, 0, w, h);
  }
  function mark(state, x, y) {
    const tx = Math.floor(x), ty = Math.floor(y), { w, h } = state.map;
    if (tx < 0 || ty < 0 || tx >= w || ty >= h || explored[ty * w + tx]) return;
    explored[ty * w + tx] = 1; coverCtx.clearRect(tx, ty, 1, 1);
  }
  let surveyed = false;
  function markExplored(state, squad) {
    if (MAP_RULES.preExplored(state)) return;
    if (state.survey && !surveyed) { // Aerial Survey: the circle round the drop is scouted at the start
      surveyed = true;
      const sv = state.survey;
      for (let dy = -sv.r; dy <= sv.r; dy++) for (let dx = -sv.r; dx <= sv.r; dx++) if (dx * dx + dy * dy <= sv.r * sv.r) mark(state, sv.x + dx + 0.5, sv.y + dy + 0.5);
    }
    for (const p of state.players) {
      if (!p.alive || p.squad !== squad) continue;
      const a = Math.atan2(p.fy, p.fx), half = Math.acos(WEAPONS[p.guns[p.slot].id].view[1]);
      const range = viewCone(p).range;
      const ray = (ang, len) => {
        const dx = Math.cos(ang), dy = Math.sin(ang);
        for (let d = 0; d <= len; d += 0.5) {
          const x = p.x + dx * d, y = p.y + dy * d;
          mark(state, x, y);
          if (solidAt(state.map, x, y)) break;
        }
      };
      for (let i = 0; i < 36; i++) ray((i / 36) * Math.PI * 2, VISION.around);
      for (let i = 0; i <= 64; i++) ray(a - half + (2 * half * i) / 64, range);
    }
  }
  const objShown = (o) => MAP_RULES.objectives === 'always' || o.done || o.touched;
  const knownTile = (state, x, y) => MAP_RULES.preExplored(state) || !!explored[Math.floor(y) * state.map.w + Math.floor(x)];

  // draw blips in tile units into ctx2d (already transformed so 1 unit = 1 tile); px = pixel size in tiles
  function mapMarkers(c, state, view, seen, px, radarRange, at) {
    const dot = (x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r * px, 0, Math.PI * 2); c.fill(); };
    const inR = (x, y) => !radarRange || Math.hypot(x - at[0], y - at[1]) <= radarRange;
    if (state.op) {
      for (const o of state.op.objectives) {
        const q = o.type === 'sample' ? o.item : o;
        if (objShown(o) && inR(q.x, q.y)) dot(q.x, q.y, 4, o.done ? '#5a6a55' : '#ffd34d');
      }
      for (const b of state.op.breaches) if (inR(b.x, b.y)) dot(b.x, b.y, 4, '#ff4a3a');
      if (state.op.objectives.every((o) => o.done) && inR(state.extract.x, state.extract.y)) dot(state.extract.x, state.extract.y, 4, COLORS.extract);
    } else if (state.base) {
      dot(state.base.x, state.base.y, 4, COLORS.baseInner);
      if (state.sides) for (const o of state.sides.outposts) dot(o.x, o.y, 3, o.done ? '#58f0a0' : '#ffd34d');
    }
    if (radarRange) {
      // radar blips: only where the sweep last passed, fading until it comes round again
      const t = performance.now();
      for (const [id, g] of pings) {
        const a = 1 - (t - g.t) / SWEEP_MS;
        if (a <= 0) { pings.delete(id); continue; }
        c.globalAlpha = a; dot(g.x, g.y, g.nest ? 3.2 : 1.6, '#ff6b5a');
      }
      c.globalAlpha = 1;
    } else {
      for (const e of state.enemies) if (!e.dead && seen.has(e.id)) dot(e.x, e.y, e.type === 'nest' ? 3.2 : 1.6, '#ff6b5a');
    }
    for (const p of state.players) if (p.alive) dot(p.x, p.y, p.id === view.humanId ? 3.4 : 2.4, p.id === view.humanId ? '#58f0a0' : '#9fb0a0');
  }

  // One map element: the corner radar grows into the full map when M is pressed (mapT 0 -> 1).
  function drawMini(state, view, seen) {
    mapT += ((mapOpen ? 1 : 0) - mapT) * 0.18;
    if (Math.abs((mapOpen ? 1 : 0) - mapT) < 0.004) mapT = mapOpen ? 1 : 0;
    const t = mapT, iw = window.innerWidth, ih = window.innerHeight;
    const { w, h } = state.map, R = MAP_RULES.radarRange;
    const fullK = Math.max(2, Math.min((iw - 40) / w, (ih - 120) / h));
    const sw0 = 176, sh0 = 176, fw = Math.round(w * fullK), fh = Math.round(h * fullK);
    const mw = Math.round(sw0 + (fw - sw0) * t), mh = Math.round(sh0 + (fh - sh0) * t);
    mini.style.width = `${mw}px`; mini.style.height = `${mh}px`;
    mini.style.left = `${Math.round(iw - 8 - sw0 + ((iw - mw) / 2 - (iw - 8 - sw0)) * t)}px`;
    mini.style.top = `${Math.round(8 + ((ih - mh) / 2 - 8) * t)}px`;
    mini.style.right = 'auto';
    mini.style.background = t > 0 ? `rgba(0,0,0,${0.5 + 0.4 * t})` : 'transparent';
    const dpr = window.devicePixelRatio || 1;
    if (mini.width !== Math.round(mw * dpr) || mini.height !== Math.round(mh * dpr)) { mini.width = Math.round(mw * dpr); mini.height = Math.round(mh * dpr); }
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.clearRect(0, 0, mw, mh);
    // visible width in tiles and centre, both blend from the radar to the whole map
    const radarW = (2 * R * mw) / Math.min(mw, mh);
    const Wt = radarW + (w - radarW) * t, k = mw / Wt;
    const cx = focusAt[0] + (w / 2 - focusAt[0]) * t, cy = focusAt[1] + (h / 2 - focusAt[1]) * t;
    const rad = (Math.min(mw, mh) / 2 - 1) * (1 - t);
    mctx.save();
    mctx.beginPath();
    if (t >= 1) mctx.rect(0, 0, mw, mh); else mctx.roundRect(1, 1, mw - 2, mh - 2, rad);
    mctx.clip();
    mctx.fillStyle = '#050805'; mctx.fillRect(0, 0, mw, mh);
    mctx.translate(mw / 2, mh / 2); mctx.scale(k, k); mctx.translate(-cx, -cy);
    mctx.imageSmoothingEnabled = false;
    mctx.drawImage(miniTerrain, 0, 0, w, h);
    if (cover && !MAP_RULES.preExplored(state)) mctx.drawImage(cover, 0, 0, w, h);
    const TAU = Math.PI * 2, tNow = performance.now();
    const sw = ((tNow / SWEEP_MS) % 1) * TAU;
    if (lastSweep !== null) {
      const span = (sw - lastSweep + TAU) % TAU; // arc swept since the last frame
      for (const e of state.enemies) {
        if (e.dead) continue;
        const dx = e.x - focusAt[0], dy = e.y - focusAt[1];
        if (dx * dx + dy * dy > R * R) continue;
        const rel = (Math.atan2(dy, dx) - lastSweep + TAU * 2) % TAU;
        if (rel <= span) pings.set(e.id, { x: e.x, y: e.y, t: tNow, nest: e.type === 'nest' });
      }
    }
    lastSweep = sw;
    // radar pings while closed; bugs the squad can see while the whole map is open
    mapMarkers(mctx, state, view, seen, 1 / k, t < 0.5 ? R : 0, focusAt);
    if (t < 0.5) {
      mctx.lineWidth = 1 / k;
      for (let i = 0; i < 8; i++) {
        const a = sw - i * 0.06;
        mctx.strokeStyle = `rgba(120,255,160,${(0.45 - i * 0.05) * (1 - 2 * t)})`;
        mctx.beginPath(); mctx.moveTo(focusAt[0], focusAt[1]); mctx.lineTo(focusAt[0] + Math.cos(a) * R, focusAt[1] + Math.sin(a) * R); mctx.stroke();
      }
    }
    mctx.restore();
    mctx.strokeStyle = `rgba(120,255,160,${0.5})`; mctx.lineWidth = 1.5;
    mctx.beginPath();
    if (t >= 1) mctx.rect(0.5, 0.5, mw - 1, mh - 1); else mctx.roundRect(1, 1, mw - 2, mh - 2, rad);
    mctx.stroke();
    if (t > 0.9) {
      mctx.fillStyle = '#9c9'; mctx.font = '12px monospace';
      mctx.fillText(MAP_RULES.preExplored(state) ? 'Surveyed ground  ·  M to close' : 'Explored ground only  ·  M to close', 8, mh - 8);
    }
  }

  function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2); }
  function poly(x, y, r, n, rot) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
    ctx.closePath();
  }
  function bar(x, y, w, h, f, color) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, f)), h);
  }

  return { setQuality, getQuality: () => qName, spriteStats: () => ({ count: spriteCache.size, mb: +(spriteBytes / 1048576).toFixed(1) }), draw, addEvents, toWorld, toScreen, reset, toggleMap: () => { mapOpen = !mapOpen; }, gore };
}
