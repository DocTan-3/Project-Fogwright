// Canvas renderer: reads the simulation state and draws flat shapes. Never changes the state.
// `prev` holds last-tick positions by id so motion can be interpolated between 20 Hz ticks.

import { CLASSES, DEVICES, RULES } from '../src/config.js';

const COLORS = {
  floor: '#1a1d18', grid: '#20241e', rock: '#3b4036', rockTop: '#4a5044',
  base: '#2f6f8f', baseInner: '#8fd3ff', hive: '#6e2a2a',
  shot: '#ffe58a', spit: '#9cff57', extract: '#58f0a0',
  skitter: '#d8b36a', warrior: '#e0524f', spitter: '#7bd64a', ravager: '#a8683a', broodmother: '#b04fd8',
  elite: '#ffd34d',
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const fx = []; // short-lived visual effects from sim events
  let scale = 20, ox = 0, oy = 0;

  function resize(state) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = 48, bottom = 62; // keep the map clear of the HUD bars
    scale = Math.min(w / state.map.w, (h - top - bottom) / state.map.h);
    ox = (w - state.map.w * scale) / 2; oy = top + (h - top - bottom - state.map.h * scale) / 2;
  }

  const toScreen = (x, y) => [ox + x * scale, oy + y * scale];
  const toWorld = (sx, sy) => [(sx - ox) / scale, (sy - oy) / scale];

  function addEvents(state) {
    for (const e of state.events) {
      if (e.type === 'boom') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#ff9a3c' });
      else if (e.type === 'kill') fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 10, color: COLORS[e.enemy] || '#fff' });
      else if (e.type === 'place') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0.8, t: 0, life: 8, color: '#9fe' });
      else if (e.type === 'call') fx.push({ kind: 'beacon', x: e.x, y: e.y, t: 0, life: 40, color: e.strat === 'napalm' ? '#ff5a3c' : '#5ad1ff' });
      else if (e.type === 'reinforce') fx.push({ kind: 'ring', x: e.x, y: e.y, r: 1.4, t: 0, life: 16, color: '#7fd0ff' });
      else if (e.type === 'heal' || e.type === 'resupply') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#7dff9a' });
      else if (e.type === 'ammo') fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 14, color: '#ffe58a' });
      else if (e.type === 'player_down') fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 16, color: '#fff' });
      else if (e.type === 'device_lost') fx.push({ kind: 'burst', x: e.x, y: e.y, t: 0, life: 12, color: '#aaa' });
    }
  }

  function draw(state, prev, alpha, view) {
    resize(state);
    const lerp = (ent) => {
      const p = prev.get(ent.id);
      if (!p) return [ent.x, ent.y];
      return [p[0] + (ent.x - p[0]) * alpha, p[1] + (ent.y - p[1]) * alpha];
    };
    const W = canvas.clientWidth, H = canvas.clientHeight;
    ctx.fillStyle = '#0d0f0c';
    ctx.fillRect(0, 0, W, H);
    drawMap(state);
    drawZones(state, view);
    for (const d of state.devices) drawDevice(state, d);
    for (const e of state.enemies) drawEnemy(e, lerp(e));
    for (const p of state.players) drawPlayer(state, p, lerpPlayer(prev, p, alpha), view);
    for (const s of state.shots) drawShot(s, lerp(s));
    drawFx();
    drawCursor(state, view);
  }

  function lerpPlayer(prev, p, alpha) {
    const q = prev.get(`p${p.id}`);
    if (!q) return [p.x, p.y];
    return [q[0] + (p.x - q[0]) * alpha, q[1] + (p.y - q[1]) * alpha];
  }

  function drawMap(state) {
    const { map } = state;
    ctx.fillStyle = COLORS.floor;
    ctx.fillRect(ox, oy, map.w * scale, map.h * scale);
    ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= map.w; x += 2) { ctx.moveTo(ox + x * scale, oy); ctx.lineTo(ox + x * scale, oy + map.h * scale); }
    for (let y = 0; y <= map.h; y += 2) { ctx.moveTo(ox, oy + y * scale); ctx.lineTo(ox + map.w * scale, oy + y * scale); }
    ctx.stroke();
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      if (!map.tiles[y * map.w + x]) continue;
      const [sx, sy] = toScreen(x, y);
      ctx.fillStyle = COLORS.rock; ctx.fillRect(sx, sy, scale + 0.5, scale + 0.5);
      if (y > 0 && !map.tiles[(y - 1) * map.w + x]) { ctx.fillStyle = COLORS.rockTop; ctx.fillRect(sx, sy, scale + 0.5, scale * 0.22); }
    }
    // hives (spawn points)
    const waveIdx = state.phase === 'wave' ? state.waveIndex - 1 : Math.min(state.waveIndex, state.waves.length - 1);
    const active = new Set(state.waves[waveIdx].activeSpawns);
    const pulse = 0.5 + 0.5 * Math.sin(state.tick / 4);
    state.map.spawns.forEach((s, i) => {
      const [sx, sy] = toScreen(s.x, s.y);
      ctx.fillStyle = COLORS.hive; circle(sx, sy, scale * 1.3); ctx.fill();
      ctx.strokeStyle = active.has(i) && state.phase !== 'extract' ? `rgba(255,80,60,${0.4 + pulse * 0.6})` : '#3b1a1a';
      ctx.lineWidth = 3; circle(sx, sy, scale * 1.6); ctx.stroke();
    });
    // base
    const b = state.base;
    const [bx, by] = toScreen(b.x - RULES.baseHalf, b.y - RULES.baseHalf);
    const bs = RULES.baseHalf * 2 * scale;
    ctx.fillStyle = COLORS.base; ctx.fillRect(bx, by, bs, bs);
    ctx.fillStyle = COLORS.baseInner; ctx.fillRect(bx + bs * 0.3, by + bs * 0.3, bs * 0.4, bs * 0.4);
    ctx.strokeStyle = '#cfefff'; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bs, bs);
    bar(bx, by - 8, bs, 5, b.hp / b.maxHp, '#5ad1ff');
  }

  function drawZones(state, view) {
    const ex = state.extract;
    if (state.phase === 'extract' || (view.showExtract)) {
      const [sx, sy] = toScreen(ex.x, ex.y);
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = COLORS.extract; ctx.lineWidth = 2;
      circle(sx, sy, ex.r * scale); ctx.stroke();
      ctx.setLineDash([]);
      if (ex.calledAt) {
        const f = Math.min(1, (state.tick - ex.calledAt) / (ex.arriveAt - ex.calledAt));
        ctx.fillStyle = 'rgba(88,240,160,0.15)'; circle(sx, sy, ex.r * scale * f); ctx.fill();
      }
    }
    for (const d of state.devices) {
      if (d.type !== 'tar') continue;
      const [sx, sy] = toScreen(d.x, d.y);
      ctx.fillStyle = 'rgba(70,30,90,0.55)'; circle(sx, sy, DEVICES.tar.radius * scale); ctx.fill();
    }
  }

  function drawDevice(state, d) {
    const [sx, sy] = toScreen(d.x, d.y);
    const s = scale;
    if (d.type === 'turret' || d.type === 'heavy_sentry') {
      const big = d.type === 'heavy_sentry';
      ctx.fillStyle = big ? '#6c7a89' : '#8a96a3';
      const h = s * (big ? 0.48 : 0.38);
      ctx.fillRect(sx - h, sy - h, h * 2, h * 2);
      ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = big ? 4 : 3;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + d.fx * s * 0.7, sy + d.fy * s * 0.7); ctx.stroke();
    } else if (d.type === 'mine') {
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath(); ctx.moveTo(sx, sy - s * 0.22); ctx.lineTo(sx + s * 0.22, sy); ctx.lineTo(sx, sy + s * 0.22); ctx.lineTo(sx - s * 0.22, sy); ctx.fill();
    } else if (d.type === 'barricade') {
      ctx.fillStyle = '#7a5a3a'; ctx.fillRect(sx - s * 0.48, sy - s * 0.48, s * 0.96, s * 0.96);
      ctx.strokeStyle = '#b58a5a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx - s * 0.4, sy - s * 0.4); ctx.lineTo(sx + s * 0.4, sy + s * 0.4); ctx.moveTo(sx + s * 0.4, sy - s * 0.4); ctx.lineTo(sx - s * 0.4, sy + s * 0.4); ctx.stroke();
    }
    if (d.type !== 'tar' && d.type !== 'mine' && d.hp < d.maxHp) bar(sx - s * 0.45, sy - s * 0.65, s * 0.9, 3, d.hp / d.maxHp, '#ccc');
  }

  function drawEnemy(e, [x, y]) {
    const [sx, sy] = toScreen(x, y);
    const r = e.r * scale;
    ctx.fillStyle = COLORS[e.type] || '#f0f';
    const sides = { skitter: 3, warrior: 0, spitter: 4, ravager: 6, broodmother: 8 }[e.type] ?? 0;
    if (sides === 0) circle(sx, sy, r); else poly(sx, sy, r, sides, e.id * 0.7);
    ctx.fill();
    if (e.elite || e.type === 'broodmother') { ctx.strokeStyle = COLORS.elite; ctx.lineWidth = 2; ctx.stroke(); }
    if (e.hp < e.maxHp) bar(sx - r, sy - r - 5, r * 2, 3, e.hp / e.maxHp, '#ff6b5a');
  }

  function drawPlayer(state, p, [x, y], view) {
    const [sx, sy] = toScreen(x, y);
    const r = RULES.playerRadius * scale;
    const c = CLASSES[p.cls].color;
    if (!p.alive) {
      ctx.strokeStyle = c; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx - r, sy - r); ctx.lineTo(sx + r, sy + r); ctx.moveTo(sx + r, sy - r); ctx.lineTo(sx - r, sy + r); ctx.stroke();
      return;
    }
    if (p.id === view.humanId) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1;
      circle(sx, sy, RULES.placeRange * scale); ctx.stroke();
    }
    ctx.fillStyle = c; circle(sx, sy, r * 1.15); ctx.fill();
    ctx.strokeStyle = p.id === view.humanId ? '#fff' : '#111'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx + p.fx * r * 0.6, sy + p.fy * r * 0.6); ctx.lineTo(sx + p.fx * r * 1.9, sy + p.fy * r * 1.9); ctx.stroke();
    bar(sx - r * 1.3, sy - r * 2.1, r * 2.6, 3, p.hp / p.maxHp, '#7dff9a');
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.id === view.humanId ? 'YOU' : CLASSES[p.cls].name, sx, sy + r * 2.9);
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
      ctx.globalAlpha = 1 - k;
      if (f.kind === 'ring') { ctx.strokeStyle = f.color; ctx.lineWidth = 3; circle(sx, sy, f.r * scale * (0.4 + 0.6 * k)); ctx.stroke(); }
      else if (f.kind === 'burst') {
        ctx.fillStyle = f.color;
        for (let j = 0; j < 6; j++) { const a = j * 1.047 + f.x; ctx.fillRect(sx + Math.cos(a) * k * scale * 0.8 - 1.5, sy + Math.sin(a) * k * scale * 0.8 - 1.5, 3, 3); }
      } else if (f.kind === 'beacon') {
        ctx.strokeStyle = f.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - scale * 6 * (1 - k)); ctx.stroke();
        circle(sx, sy, scale * 0.5); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawCursor(state, view) {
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

  return { draw, addEvents, toWorld, resize };
}

