// The ship hub: a walkable top-down deck. Your soldier walks around the ship and each station
// (armory, R&D lab, drop pods, bridge...) opens its menu. Keyboard (WASD/arrows + E), hold or tap
// anywhere to walk toward the finger, tap a station to walk there and open it.
// Drawn in code with canvas paths; the soldier is the same art the mission uses.

import { drawSoldier } from '../art/soldier.js';

export const WORLD = { w: 960, h: 440 };
// Walkable hull (inset from the outer plating)
const WALK = [[52, 78], [98, 58], [756, 50], [884, 134], [928, 220], [884, 306], [756, 390], [98, 382], [52, 362]];
const HULL = [[26, 70], [88, 36], [764, 26], [906, 128], [952, 220], [906, 312], [764, 414], [88, 404], [26, 370]];

// id, where you stand to use it, what it opens, which ship deck (module) lights it
export const STATIONS = [
  { id: 'neural', name: 'Neural Core', hint: 'Skill tree', x: 140, y: 150, go: 'ship:skills', deck: 'neural', block: [100, 84, 80, 42] },
  { id: 'eng', name: 'Engineering', hint: 'Ship upgrades', x: 140, y: 300, go: 'ship:decks', block: [98, 326, 84, 48] },
  { id: 'rnd', name: 'R&D Lab', hint: 'Research gear', x: 330, y: 140, go: 'ship:rnd', deck: 'rnd', block: [276, 80, 108, 36] },
  { id: 'armory', name: 'Armory', hint: 'Weapons and items', x: 330, y: 318, go: 'loadout:weapons', deck: 'armory', block: [276, 340, 108, 36] },
  { id: 'drop', name: 'Drop Pods', hint: 'Deploy', x: 560, y: 150, go: 'deploy', deck: 'drop', block: [496, 64, 128, 48] },
  { id: 'support', name: 'Support Console', hint: 'Support calls', x: 560, y: 318, go: 'loadout:support', deck: 'drop', block: [504, 340, 112, 34] },
  { id: 'bridge', name: 'Bridge', hint: 'Mission planning', x: 800, y: 226, go: 'mission', deck: 'bridge', block: [836, 184, 56, 84] },
  { id: 'quarters', name: 'Quarters', hint: 'Armor and implants', x: 716, y: 328, go: 'loadout:gear', block: [668, 356, 96, 28] },
  { id: 'help', name: 'Info Terminal', hint: 'Controls', x: 716, y: 118, go: 'help', block: [668, 62, 96, 28] },
];
const REACH = 40;

function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const blocked = (x, y) => !inside(WALK, x, y) || STATIONS.some((s) => x > s.block[0] - 8 && x < s.block[0] + s.block[2] + 8 && y > s.block[1] - 8 && y < s.block[1] + s.block[3] + 8);

const path = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const AMBER = '#f2b84b';

// ---- Static scenery (drawn once per size) ----------------------------------------------
function drawStatic(c) {
  // space
  const sp = c.createLinearGradient(0, 0, 0, WORLD.h); sp.addColorStop(0, '#06080c'); sp.addColorStop(1, '#0d1118');
  c.fillStyle = sp; c.fillRect(-40, -40, WORLD.w + 80, WORLD.h + 80);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i++) { c.fillStyle = `rgba(220,230,255,${0.2 + rnd() * 0.6})`; c.fillRect(rnd() * (WORLD.w + 60) - 30, rnd() * (WORLD.h + 60) - 30, rnd() < 0.1 ? 2 : 1, 1.5); }
  const pl = c.createRadialGradient(150, 520, 40, 150, 520, 230); pl.addColorStop(0, '#6b3b2a'); pl.addColorStop(0.8, '#2a1812'); pl.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = pl; c.beginPath(); c.arc(150, 520, 230, 0, 7); c.fill();
  // hull plating
  path(c, HULL); c.fillStyle = '#2a3138'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#4b5560'; c.stroke();
  // engines
  for (const y of [110, 220, 330]) { const g = c.createLinearGradient(26, 0, -14, 0); g.addColorStop(0, '#ffb347'); g.addColorStop(1, 'rgba(255,90,30,0)'); c.fillStyle = g; c.fillRect(-14, y - 14, 42, 28); c.fillStyle = '#39424b'; c.fillRect(20, y - 18, 12, 36); }
  // deck floor
  path(c, WALK); c.fillStyle = '#1b2025'; c.fill();
  c.save(); path(c, WALK); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.045)'; c.lineWidth = 1;
  for (let x = 60; x < WORLD.w; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, WORLD.h); c.stroke(); }
  for (let y = 40; y < WORLD.h; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(WORLD.w, y); c.stroke(); }
  // zone floors
  const zone = (x, y, w, h, tint) => { c.fillStyle = tint; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(255,255,255,0.09)'; c.strokeRect(x + 0.5, y + 0.5, w, h); };
  zone(70, 70, 150, 130, 'rgba(90,120,170,0.10)'); zone(70, 270, 150, 112, 'rgba(240,140,60,0.08)');
  zone(250, 62, 160, 110, 'rgba(70,160,150,0.10)'); zone(250, 290, 160, 100, 'rgba(160,160,170,0.08)');
  zone(470, 50, 190, 150, 'rgba(242,184,75,0.07)'); zone(470, 290, 190, 100, 'rgba(120,150,200,0.07)');
  zone(670, 50, 120, 70, 'rgba(255,255,255,0.04)'); zone(670, 300, 120, 82, 'rgba(255,255,255,0.04)'); zone(790, 150, 130, 140, 'rgba(120,200,230,0.07)');
  // central walkway markings
  c.strokeStyle = 'rgba(242,184,75,0.28)'; c.lineWidth = 2; c.setLineDash([14, 12]);
  c.beginPath(); c.moveTo(70, 226); c.lineTo(800, 226); c.stroke(); c.setLineDash([]);
  // hazard stripes on the drop bay edge
  c.save(); c.beginPath(); c.rect(470, 196, 190, 8); c.clip();
  for (let x = 450; x < 680; x += 16) { c.fillStyle = '#e0a93a'; c.beginPath(); c.moveTo(x, 204); c.lineTo(x + 8, 204); c.lineTo(x + 16, 196); c.lineTo(x + 8, 196); c.fill(); }
  c.restore();
  c.restore();
  // bulkhead doorframes between zones
  c.strokeStyle = '#3c454e'; c.lineWidth = 4;
  for (const x of [232, 440, 676]) { c.beginPath(); c.moveTo(x, 62); c.lineTo(x, 186); c.moveTo(x, 266); c.lineTo(x, 388); c.stroke(); }
  // painted zone names
  c.fillStyle = 'rgba(255,255,255,0.10)'; c.font = '700 13px system-ui, sans-serif'; c.textAlign = 'center';
  [['AFT', 145, 226], ['LABS', 330, 226], ['DROP BAY', 565, 244], ['FORE', 735, 226]].forEach(([t, x, y]) => c.fillText(t, x, y + 22));
  for (const s of STATIONS) furniture(c, s);
}

const box = (c, x, y, w, h, fill, edge = '#5a6570') => { c.fillStyle = fill; c.fillRect(x, y, w, h); c.strokeStyle = edge; c.lineWidth = 1.5; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(x + 1, y + 1, w - 2, 3); };
const screen = (c, x, y, w, h, col) => { c.fillStyle = '#06090c'; c.fillRect(x, y, w, h); c.fillStyle = col; c.globalAlpha = 0.85; for (let i = 3; i < h - 2; i += 4) c.fillRect(x + 2, y + i, (w - 4) * (0.35 + ((i * 7) % 10) / 16), 1.4); c.globalAlpha = 1; };

function furniture(c, s) {
  const [bx, by, bw, bh] = s.block;
  if (s.id === 'neural') {
    box(c, bx, by, bw, bh, '#2c3540');
    const g = c.createLinearGradient(0, by, 0, by + bh); g.addColorStop(0, '#5fa8d8'); g.addColorStop(1, '#1d4966');
    c.fillStyle = g; c.beginPath(); c.roundRect(bx + 10, by + 6, bw - 20, bh - 12, 12); c.fill(); c.strokeStyle = '#a8dcf5'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = '#7a8a96'; c.lineWidth = 2; for (const dx of [18, 40, 62]) { c.beginPath(); c.moveTo(bx + dx, by); c.quadraticCurveTo(bx + dx + 6, by - 14, bx + dx - 4, by - 22); c.stroke(); }
  } else if (s.id === 'eng') {
    box(c, bx, by, bw, bh, '#2a2e33');
    const cx = bx + bw / 2, cy = by + bh / 2;
    for (const [r, col] of [[22, '#4a2a14'], [15, '#a8501e'], [8, '#ffb347']]) { c.fillStyle = col; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill(); }
    c.strokeStyle = '#5a6570'; c.lineWidth = 3; c.beginPath(); c.moveTo(bx, cy); c.lineTo(bx - 24, cy); c.moveTo(bx + bw, cy); c.lineTo(bx + bw + 24, cy); c.stroke();
  } else if (s.id === 'rnd') {
    box(c, bx, by, bw, bh, '#2f3a40');
    [0, 1, 2].forEach((i) => screen(c, bx + 8 + i * 34, by + 6, 28, 20, '#62e0c0'));
    c.fillStyle = '#9cff57'; [bx + 6, bx + 40, bx + 74].forEach((x) => { c.beginPath(); c.arc(x + 8, by + bh + 8, 5, 0, 7); c.fill(); });
  } else if (s.id === 'armory') {
    box(c, bx, by, bw, bh, '#33363a');
    for (let i = 0; i < 6; i++) { c.fillStyle = '#15181b'; c.fillRect(bx + 8 + i * 16, by + 5, 9, 26); c.fillStyle = '#7d8790'; c.fillRect(bx + 11 + i * 16, by + 3, 3, 30); }
    box(c, bx - 40, by + 2, 24, 28, '#47432f', '#7a7448'); box(c, bx + bw + 16, by + 2, 24, 28, '#47432f', '#7a7448');
  } else if (s.id === 'drop') {
    box(c, bx - 10, by - 6, bw + 20, bh + 8, '#252b31');
    for (let i = 0; i < 3; i++) {
      const px = bx + 6 + i * 42;
      const g = c.createLinearGradient(px, 0, px + 30, 0); g.addColorStop(0, '#6a747d'); g.addColorStop(0.5, '#a6b0b8'); g.addColorStop(1, '#5a646d');
      c.fillStyle = g; c.beginPath(); c.roundRect(px, by - 2, 30, bh, [4, 4, 14, 14]); c.fill(); c.strokeStyle = '#2a3036'; c.lineWidth = 1.5; c.stroke();
      c.strokeStyle = '#e0a93a'; c.lineWidth = 2; c.beginPath(); c.moveTo(px + 8, by + 26); c.lineTo(px + 15, by + 18); c.lineTo(px + 22, by + 26); c.stroke();
    }
    box(c, s.x - 18, s.y + 10, 36, 14, '#2e353c'); screen(c, s.x - 14, s.y + 12, 28, 10, AMBER);
  } else if (s.id === 'support') {
    box(c, bx, by, bw, bh, '#2c333b');
    ['#4fe07a', '#ff4a3a', '#ffd23a', '#b46cff', '#4fb2ff'].forEach((col, i) => { c.fillStyle = col; c.globalAlpha = 0.9; c.fillRect(bx + 10 + i * 20, by + 9, 14, 16); c.globalAlpha = 1; });
  } else if (s.id === 'bridge') {
    box(c, bx, by, bw, bh, '#1b2d36', '#5ec0d8');
    c.strokeStyle = 'rgba(120,220,240,0.45)'; c.lineWidth = 1;
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(bx + 4, by + i * 20); c.lineTo(bx + bw - 4, by + i * 20); c.stroke(); }
    c.beginPath(); c.moveTo(bx + 20, by + 6); c.lineTo(bx + 20, by + bh - 6); c.moveTo(bx + 38, by + 6); c.lineTo(bx + 38, by + bh - 6); c.stroke();
    c.fillStyle = AMBER; c.beginPath(); c.arc(bx + 30, by + 34, 3, 0, 7); c.fill(); c.fillStyle = '#ff6b5a'; c.beginPath(); c.arc(bx + 40, by + 58, 2.5, 0, 7); c.fill();
    // nose window
    c.fillStyle = '#0a1620'; c.beginPath(); c.moveTo(900, 168); c.lineTo(924, 200); c.lineTo(924, 240); c.lineTo(900, 272); c.closePath(); c.fill(); c.strokeStyle = '#5ec0d8'; c.lineWidth = 2; c.stroke();
  } else if (s.id === 'quarters') {
    box(c, bx, by, bw, bh, '#30363c');
    for (let i = 0; i < 6; i++) { c.strokeStyle = '#161a1e'; c.lineWidth = 1.5; c.strokeRect(bx + 4 + i * 15, by + 4, 12, bh - 8); c.fillStyle = '#8a949c'; c.fillRect(bx + 13 + i * 15, by + 12, 2, 5); }
  } else if (s.id === 'help') {
    box(c, bx, by, bw, bh, '#2c333b'); screen(c, bx + 8, by + 5, bw - 16, bh - 12, '#9fb0a0');
  }
}

// ---- The live hub ------------------------------------------------------------------------
export function createHub(canvas, opts) {
  const ctx = canvas.getContext('2d');
  const bg = document.createElement('canvas');
  let W = 0, H = 0, dpr = 1, k = 1, ox = 0, oy = 0;
  const me = { x: 200, y: 226, face: 0, walk: 0 };
  const keys = new Set();
  let target = null, autoOpen = null, holding = false, near = null, running = false, paused = false, last = 0, tClock = 0;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = W * dpr; canvas.height = H * dpr;
    k = Math.min(W / WORLD.w, H / WORLD.h); ox = (W - WORLD.w * k) / 2; oy = (H - WORLD.h * k) / 2;
    bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext('2d'); b.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    b.fillStyle = '#06080c'; b.fillRect(-ox / k, -oy / k, W / k, H / k);
    drawStatic(b);
  }
  const toWorld = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k]; };

  function stationAt(x, y) { return STATIONS.find((s) => x > s.block[0] - 18 && x < s.block[0] + s.block[2] + 18 && y > s.block[1] - 30 && y < s.block[1] + s.block[3] + 26); }
  function nearest() {
    let best = null, bd = REACH;
    for (const s of STATIONS) { const d = Math.hypot(s.x - me.x, s.y - me.y); if (d < bd) { best = s; bd = d; } }
    return best;
  }
  function open(s) { target = null; autoOpen = null; holding = false; opts.onOpen(s.go, s); }

  function update(dt) {
    let vx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    let vy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (vx || vy) { target = null; autoOpen = null; }
    else if (target) {
      const dx = target[0] - me.x, dy = target[1] - me.y, d = Math.hypot(dx, dy);
      if (d < 4) { target = null; } else { vx = dx / d; vy = dy / d; }
    }
    const len = Math.hypot(vx, vy);
    const moving = len > 0;
    if (moving) {
      vx /= len; vy /= len;
      const sp = 140 * dt;
      const nx = me.x + vx * sp, ny = me.y + vy * sp;
      let moved = false;
      if (!blocked(nx, me.y)) { me.x = nx; moved = true; }
      if (!blocked(me.x, ny)) { me.y = ny; moved = true; }
      if (!moved) target = null;
      let da = Math.atan2(vy, vx) - me.face; da = Math.atan2(Math.sin(da), Math.cos(da));
      me.face += da * Math.min(1, dt * 12);
    }
    me.walk = moving ? 1 : 0;
    near = nearest();
    if (autoOpen && near === autoOpen) open(autoOpen);
    opts.onNear(near);
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; tClock += dt;
    if (!paused) update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    const st = opts.getStatus();
    const tier = (s) => (s.deck ? st.decks.find((d) => d.id === s.deck)?.tier ?? 0 : null);
    for (const s of STATIONS) {
      const t = tier(s);
      const hot = near === s || autoOpen === s;
      // glow
      const g = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, 56);
      g.addColorStop(0, hot ? 'rgba(242,184,75,0.40)' : t === 0 ? 'rgba(120,130,140,0.10)' : 'rgba(242,184,75,0.16)'); g.addColorStop(1, 'rgba(242,184,75,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, 56, 0, 7); ctx.fill();
      // use-spot ring
      ctx.strokeStyle = hot ? AMBER : 'rgba(255,255,255,0.22)'; ctx.lineWidth = hot ? 2.5 : 1.5; ctx.setLineDash(hot ? [] : [4, 4]);
      ctx.beginPath(); ctx.arc(s.x, s.y, 15 + (hot ? Math.sin(tClock * 6) * 1.5 : 0), 0, 7); ctx.stroke(); ctx.setLineDash([]);
      // label and tier lights
      ctx.textAlign = 'center'; ctx.font = '700 11px system-ui, sans-serif';
      const ly = s.block[1] < s.y ? s.block[1] - 8 : s.block[1] + s.block[3] + 14;
      const lx = s.block[0] + s.block[2] / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(s.name.toUpperCase(), lx + 1, ly + 1);
      ctx.fillStyle = hot ? '#fff' : t === 0 ? '#8a949c' : '#dfe4e8'; ctx.fillText(s.name.toUpperCase(), lx, ly);
      if (t !== null) for (let i = 0; i < 5; i++) { ctx.fillStyle = i < t ? AMBER : '#2c343b'; ctx.fillRect(lx - 17 + i * 7, ly + (s.block[1] < s.y ? -17 : 4), 5, 3); }
    }
    const look = opts.getLook();
    // soldier shadow-less: the art draws its own
    drawSoldier(ctx, me.x, me.y, 46, { cls: 'cadet', helmet: look.helmet, armor: look.armor, backpack: 'none', weapon: look.weapon, pose: me.walk ? 'walk' : 'idle', facing: me.face, t: tClock, loadout: look.loadout });
    if (target && !autoOpen) { ctx.strokeStyle = 'rgba(242,184,75,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(target[0], target[1], 6 + Math.sin(tClock * 8), 0, 7); ctx.stroke(); }
  }

  // ---- input ----
  const onKey = (e) => {
    if (!running || paused || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) { keys.add(key); e.preventDefault(); }
    else if ((key === 'e' || key === 'enter' || key === ' ') && near) { e.preventDefault(); open(near); }
  };
  const onKeyUp = (e) => keys.delete(e.key.toLowerCase());
  addEventListener('keydown', onKey); addEventListener('keyup', onKeyUp); addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => {
    if (paused) return;
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = toWorld(e);
    const s = stationAt(x, y);
    holding = true;
    if (s) { autoOpen = s; target = [s.x, s.y]; } else { autoOpen = null; target = [x, y]; }
    if (s && Math.hypot(s.x - me.x, s.y - me.y) < REACH) open(s);
  });
  canvas.addEventListener('pointermove', (e) => { if (holding && !autoOpen && !paused) target = toWorld(e); });
  const rel = () => { holding = false; };
  canvas.addEventListener('pointerup', rel); canvas.addEventListener('pointercancel', rel);
  addEventListener('resize', () => { if (running) resize(); });

  return {
    start() { if (running) { paused = false; return; } running = true; paused = false; resize(); last = performance.now(); requestAnimationFrame(frame); },
    stop() { running = false; },
    pause(v) { paused = v; keys.clear(); target = null; autoOpen = null; if (!v) last = performance.now(); },
    refresh() { if (running) resize(); },
    openNear() { if (near) open(near); },
    me,
  };
}
