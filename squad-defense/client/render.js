// Canvas renderer: reads the simulation state and draws flat shapes. Never changes the state.
// `prev` holds last-tick positions by id so motion can be interpolated between 20 Hz ticks.
// Defense maps fit the screen; operation maps scroll with a camera that follows you.
// The darkness outside your squad's view cones is drawn here from the same rules as src/vision.js;
// bugs outside the squad's sight are not drawn at all.

import { DEVICES, ENEMIES, OPS, RULES, STRATAGEMS, VISION, WEAPONS } from '../src/config.js';
import { drawSoldier, GAME_WEAPON_ART } from '../art/soldier.js';
import { drawBug } from '../art/bugs.js';
import { drawCreep, drawStructure } from '../art/base.js';
import { armorOf } from '../src/armor.js';
import { blocksShot, heightAt } from '../src/map.js';
import { visibleEnemyIds } from '../src/vision.js';
import { buildMiniTerrain, buildTerrain } from './terrain.js';
import { createGore } from './gore.js';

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
  skitter: '#d8b36a', warrior: '#e0524f', spitter: '#7bd64a', ravager: '#a8683a', broodmother: '#b04fd8', nest: '#8a3f6e',
  elite: '#ffd34d', base: '#2f6f8f', baseInner: '#8fd3ff', hive: '#6e2a2a',
};
const TERRAIN_PX = 32;

export function createRenderer(canvas, mini) {
  const ctx = canvas.getContext('2d');
  const mctx = mini ? mini.getContext('2d') : null;
  const gore = createGore();
  let lastDraw = 0;
  const fx = []; // short-lived visual effects from sim events
  const fog = document.createElement('canvas');
  const fctx = fog.getContext('2d');
  let scale = 20, ox = 0, oy = 0, W = 0, H = 0;
  let terrain = null, miniTerrain = null, terrainFor = null;
  const cam = { x: 0, y: 0, ready: false };
  const pendingCalls = new Map(); // call id -> call, to open a pod when it lands
  const lastPos = new Map(); // player id -> [x, y] at the last tick, for walk poses
  const now = () => performance.now() / 1000;
  let state0 = null;

  function layout(state, focus) {
    const dpr = window.devicePixelRatio || 1;
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      fog.width = canvas.width; fog.height = canvas.height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = 48, bottom = 62;
    if (state.mode === 'op') {
      scale = Math.max(18, Math.min(40, Math.min(W, H - top - bottom) / 24));
      const tx = focus ? focus.x : state.map.drop.x, ty = focus ? focus.y : state.map.drop.y;
      if (!cam.ready) { cam.x = tx; cam.y = ty; cam.ready = true; }
      cam.x += (tx - cam.x) * 0.18; cam.y += (ty - cam.y) * 0.18;
      const halfW = W / 2 / scale, halfH = (H - top - bottom) / 2 / scale;
      const cx = Math.max(halfW, Math.min(state.map.w - halfW, cam.x));
      const cy = Math.max(halfH, Math.min(state.map.h - halfH, cam.y));
      ox = W / 2 - cx * scale; oy = top + (H - top - bottom) / 2 - cy * scale;
    } else {
      scale = Math.min(W / state.map.w, (H - top - bottom) / state.map.h);
      ox = (W - state.map.w * scale) / 2; oy = top + (H - top - bottom - state.map.h * scale) / 2;
    }
  }

  const toScreen = (x, y) => [ox + x * scale, oy + y * scale];
  const toWorld = (sx, sy) => [(sx - ox) / scale, (sy - oy) / scale];
  const onScreen = (x, y, pad = 2) => { const [sx, sy] = toScreen(x, y); return sx > -pad * scale && sy > -pad * scale && sx < W + pad * scale && sy < H + pad * scale; };

  function reset() { gore.clear(); cam.ready = false; fx.length = 0; terrainFor = null; pendingCalls.clear(); lastPos.clear(); }

  function addEvents(state) {
    gore.addEvents(state.events);
    for (const e of state.events) {
      if (e.type === 'deflect') fx.push({ kind: 'spark', x: e.x, y: e.y, t: 0, life: 6, color: '#e8eef5' });
      else if (e.type === 'scrap') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.7, t: 0, life: 10, color: LOOT_COLORS[e.res]?.[0] ?? '#e8c86a' });
      else if (e.type === 'drop') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1.2, t: 0, life: 14, color: '#ffd27a' });
      else if (e.type === 'boom') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#ff9a3c' });
      else if (e.type === 'tank_boom') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 3.2, t: 0, life: 20, color: '#ff5a2a' });
      else if (e.type === 'kill') { if (!gore.enabled()) fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 10, color: COLORS[e.enemy] || '#fff' }); }
      else if (e.type === 'place') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.8, t: 0, life: 8, color: '#9fe' });
      else if (e.type === 'reinforce') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1.4, t: 0, life: 16, color: '#7fd0ff' });
      else if (e.type === 'heal' || e.type === 'resupply') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#7dff9a' });
      else if (e.type === 'ammo') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#ffe58a' });
      else if (e.type === 'player_down') fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 16, color: '#fff' });
      else if (e.type === 'device_lost' || e.type === 'wall_down') fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 12, color: '#aaa' });
      else if (e.type === 'breach_warn') fx.push({ kind: 'warn', x: e.x, y: e.y, t: 0, life: OPS.breachWarn + 10, color: '#ff4a3a' });
      else if (e.type === 'breach') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 2.5, t: 0, life: 18, color: '#ff4a3a' });
    }
  }

  function draw(state, prev, alpha, view) {
    if (terrainFor !== state.map) {
      terrain = buildTerrain(state.map, TERRAIN_PX);
      miniTerrain = buildMiniTerrain(state.map);
      terrainFor = state.map;
      gore.setMap(state.map);
    }
    const me = state.players.find((p) => p.id === view.humanId);
    const lerpP = (p) => { const q = prev.get(`p${p.id}`); return q ? [q[0] + (p.x - q[0]) * alpha, q[1] + (p.y - q[1]) * alpha] : [p.x, p.y]; };
    const live = me && me.alive ? me : state.players.find((p) => p.alive);
    const focus = live ? { x: lerpP(live)[0], y: lerpP(live)[1] } : null;
    layout(state, focus);
    const lerp = (ent) => {
      const p = prev.get(ent.id);
      return p ? [p[0] + (ent.x - p[0]) * alpha, p[1] + (ent.y - p[1]) * alpha] : [ent.x, ent.y];
    };
    ctx.fillStyle = '#0b0d0a';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(terrain, ox, oy, state.map.w * scale, state.map.h * scale);
    const tNow = performance.now();
    gore.update(view.paused ? 0 : Math.min(0.05, (tNow - lastDraw) / 1000));
    lastDraw = tNow;
    const V = { ox, oy, scale, W, H };
    gore.drawGround(ctx, V);
    gore.drawRest(ctx, V);
    drawWalls(state);
    if (state.base) drawBase(state);
    drawZones(state);
    for (const t of state.props) if (onScreen(t.x, t.y)) drawTank(t);
    for (const d of state.devices) if (onScreen(d.x, d.y)) drawDevice(d);
    drawCalls(state);
    for (const k of state.pickups) if (onScreen(k.x, k.y)) drawPickup(k);
    const seen = visibleEnemyIds(state, me ? me.squad : 1);
    for (const e of state.enemies) if (seen.has(e.id) && onScreen(e.x, e.y)) drawEnemy(e, lerp(e));
    state0 = state;
    for (const p of state.players) drawPlayer(p, lerpP(p), view);
    gore.drawAir(ctx, V);
    for (const s of state.shots) if (onScreen(s.x, s.y)) drawShot(s, lerp(s));
    drawFx();
    drawFog(state, me, lerpP);
    drawCursor(view);
    if (mctx) drawMini(state, view, seen);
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

  function zoneRing(x, y, r, color, progress, dashed = true) {
    const [sx, sy] = toScreen(x, y);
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
    if (exOpen) {
      const f = ex.calledAt ? Math.min(1, (state.tick - ex.calledAt) / (ex.arriveAt - ex.calledAt)) : 0;
      const [sx, sy] = toScreen(ex.x, ex.y);
      if (onScreen(ex.x, ex.y, 5)) drawStructure(ctx, sx, sy, ex.r * 2 * scale, { kind: 'extraction', t, active: !!ex.calledAt, progress: f || null });
      zoneRing(ex.x, ex.y, ex.r, COLORS.extract, f);
      ctx.fillStyle = COLORS.extract; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('EXTRACTION', sx, sy - ex.r * scale - 8);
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
    const facing = Math.atan2(d.fy || 0, d.fx || 1);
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
      if (c.type !== 'napalm' && left <= fall) drawStructure(ctx, sx, sy, art(70), { kind: 'droppod', stage: 'falling', progress: 1 - left / fall, t });
      else drawStructure(ctx, sx, sy, art(52), { kind: 'beacon', t, progress: 1 - left / def.delay });
    }
    for (const [id, c] of pendingCalls) {
      if (live.has(id)) continue;
      pendingCalls.delete(id);
      if (c.type !== 'napalm') fx.push({ kind: 'pod', x: c.x, y: c.y, t: 0, life: 50 });
    }
  }

  // scrap: a little pile of shards, bigger for bigger caches; support weapons: a crate with a stripe
  function drawPickup(k) {
    const [sx, sy] = toScreen(k.x, k.y);
    const s = scale;
    if (k.kind === 'loot') {
    const tint = LOOT_COLORS[k.res] ?? LOOT_COLORS.scrap;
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
      ctx.fillText(WEAPONS[k.weapon].name.toUpperCase(), sx, sy - s * 0.6);
    }
  }

  function drawEnemy(e, [x, y]) {
    const [sx, sy] = toScreen(x, y);
    const r = e.r * scale;
    const pose = e.type === 'nest' ? 'spawn' : e.cd > 0 && e.cd > ENEMIES[e.type].rate - 6 ? 'attack' : 'walk';
    if (e.type === 'nest') drawCreep(ctx, sx, sy, r * 4.5, { seed: e.id, t: now() });
    drawBug(ctx, sx, sy, r * 2 * 2.1, { kind: e.type, pose, facing: Math.atan2(e.fy || 0, e.fx || 1), t: now() + e.id * 0.37, elite: e.elite, hp: e.hp / e.maxHp, seed: e.id });
    if (e.elite || e.type === 'broodmother') { ctx.strokeStyle = 'rgba(255,211,77,0.55)'; ctx.lineWidth = 1.5; circle(sx, sy, r * 1.25); ctx.stroke(); }
    drawArmor(e, sx, sy, r);
    if (e.hp < e.maxHp) bar(sx - r, sy - r - 5, r * 2, 3, e.hp / e.maxHp, '#ff6b5a');
  }

  // armor plates: an arc per side, thicker for heavier armor; the bare rear shows as a gap
  function drawArmor(e, sx, sy, r) {
    const def = ENEMIES[e.type];
    if (!def.armor || !def.turn) return;
    const a = Math.atan2(e.fy, e.fx);
    const plates = [[armorOf(e, 0), -1.05, 1.05], [armorOf(e, 1), 1.05, 2.1], [armorOf(e, 1), -2.1, -1.05], [armorOf(e, 2), 2.1, 4.18]];
    ctx.lineCap = 'butt';
    for (const [lv, a0, a1] of plates) {
      if (!lv) continue;
      ctx.strokeStyle = ARMOR_COLORS[Math.min(lv, 4)];
      ctx.globalAlpha = 0.55; ctx.lineWidth = 0.4 + lv * 0.5;
      ctx.beginPath(); ctx.arc(sx, sy, r * 1.15 + 1 + lv * 0.6, a + a0 + 0.08, a + a1 - 0.08); ctx.stroke();
    }
    ctx.globalAlpha = 1;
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

  function drawPlayer(p, [x, y], view) {
    if (!onScreen(x, y)) return;
    const [sx, sy] = toScreen(x, y);
    const r = RULES.playerRadius * scale;
    const [pose, progress] = playerPose(p, x, y);
    if (p.extracted) return;
    if (!p.alive && state0 && state0.tick - p.downAt > 100) return; // the body clears once the reinforcement is called
    const g = p.guns[p.slot];
    drawSoldier(ctx, sx, sy, r * 2 * 2.1, {
      cls: 'cadet',
      helmet: p.look?.helmet, armor: p.look?.armor, backpack: p.look?.backpack ?? 'none',
      weapon: GAME_WEAPON_ART[g.id] ?? 'rifle',
      pose, progress,
      facing: Math.atan2(p.fy, p.fx),
      t: now() + p.id * 0.37,
      loadout: p.strats.map((st) => STRATAGEMS[st.id].role).filter(Boolean),
    });
    if (!p.alive) return;
    if (p.id === view.humanId) { const cy = sy - r * 3.3; ctx.fillStyle = '#ffe58a'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx - 4, cy - 5); ctx.lineTo(sx + 4, cy - 5); ctx.lineTo(sx, cy); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    if (p.carrying) drawStructure(ctx, sx, sy - r * 2.8, art(26), { kind: 'sample', t: now() });
    bar(sx - r * 1.3, sy - r * 2.3, r * 2.6, 3, p.hp / p.maxHp, '#7dff9a');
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

  function drawFx() {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.t++;
      if (f.t > f.life) { fx.splice(i, 1); continue; }
      const k = f.t / f.life;
      const [sx, sy] = toScreen(f.x, f.y);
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
    ctx.drawImage(fog, 0, 0);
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
        if (blocksShot(state.map, Math.floor(x + dx * d), Math.floor(y + dy * d), top)) break;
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

  // ---- minimap ------------------------------------------------------------------------------
  function drawMini(state, view, seen) {
    const mw = mini.clientWidth, mh = mini.clientHeight;
    if (!mw) return;
    const dpr = window.devicePixelRatio || 1;
    if (mini.width !== Math.round(mw * dpr)) { mini.width = Math.round(mw * dpr); mini.height = Math.round(mh * dpr); }
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = Math.min(mw / state.map.w, mh / state.map.h);
    const mx = (x) => x * k, my = (y) => y * k;
    mctx.imageSmoothingEnabled = false;
    mctx.clearRect(0, 0, mw, mh);
    mctx.drawImage(miniTerrain, 0, 0, state.map.w * k, state.map.h * k);
    const dot = (x, y, r, color) => { mctx.fillStyle = color; mctx.beginPath(); mctx.arc(mx(x), my(y), r, 0, Math.PI * 2); mctx.fill(); };
    if (state.op) {
      for (const o of state.op.objectives) {
        const at = o.type === 'sample' ? o.item : o;
        dot(at.x, at.y, 4, o.done ? '#5a6a55' : '#ffd34d');
      }
      for (const b of state.op.breaches) dot(b.x, b.y, 4, '#ff4a3a');
      dot(state.extract.x, state.extract.y, 4, COLORS.extract);
    } else if (state.base) dot(state.base.x, state.base.y, 4, COLORS.baseInner);
    for (const e of state.enemies) if (seen.has(e.id)) dot(e.x, e.y, e.type === 'nest' ? 3 : 1.3, '#ff6b5a');
    for (const p of state.players) if (p.alive) dot(p.x, p.y, p.id === view.humanId ? 3 : 2, p.id === view.humanId ? '#58f0a0' : '#9fb0a0');
    if (state.mode === 'op') {
      const [x0, y0] = toWorld(0, 48), [x1, y1] = toWorld(W, H - 62);
      mctx.strokeStyle = 'rgba(255,255,255,0.5)'; mctx.lineWidth = 1;
      mctx.strokeRect(mx(x0), my(y0), (x1 - x0) * k, (y1 - y0) * k);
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

  return { draw, addEvents, toWorld, reset, gore };
}
