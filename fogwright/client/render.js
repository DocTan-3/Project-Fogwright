// Canvas renderer: clean flat top-down shapes. Ground, trees, walls, furniture, colonists and the
// dead, then night darkness and the Fog as one overlay with holes cut by fires, torches and each
// colonist's sight. The dead are only drawn where someone (or a light) can see them.

import { STRUCTS, GEAR } from '../src/config.js';
import { FLOOR, ROCK, WALL, TREE, DOOR, hashCell } from '../src/map.js';
import { GROUND } from '../src/gen.js';
import { hourOf, fogOf, darkness, lights, mapSees, visionRadius, weaponOf } from '../src/core.js';

const GROUND_COL = ['#6e8c4c', '#9a7b55', '#b49f80', '#575c61', '#6b4f36', '#c7c1b3'];
const GROUND_VAR = ['#67844a', '#937450', '#ac9879', '#52575c', '#64492f', '#bfb9ab'];

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const over = document.createElement('canvas');
  const octx = over.getContext('2d');
  const fogSprite = makeFogSprite();
  const fx = []; // short-lived effects
  let W = 0, H = 0, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    over.width = Math.round(W / 2); over.height = Math.round(H / 2);
  }

  function addEvents(state, events, mapId) {
    for (const e of events) {
      if (e.map !== mapId) continue;
      if (e.type === 'shot') fx.push({ k: 'shot', x: e.x, y: e.y, tx: e.tx, ty: e.ty, t: 0, life: 0.12, hit: e.hit });
      else if (e.type === 'swing') fx.push({ k: 'swing', x: e.x, y: e.y, tx: e.tx, ty: e.ty, t: 0, life: 0.18 });
      else if (e.type === 'hit') fx.push({ k: 'splat', x: e.x, y: e.y, t: 0, life: 0.35 });
      else if (e.type === 'hurt') fx.push({ k: 'hurt', x: e.x, y: e.y, t: 0, life: 0.4 });
      else if (e.type === 'zkill') fx.push({ k: 'kill', x: e.x, y: e.y, t: 0, life: 0.6 });
      else if (e.type === 'bash' || e.type === 'chop' || e.type === 'build' || e.type === 'salvage') fx.push({ k: 'chips', x: e.x, y: e.y, t: 0, life: 0.35, c: e.type === 'salvage' ? '#b8bcc2' : e.type === 'bash' ? '#c9a27a' : '#d8b98a', seed: Math.random() * 100 });
      else if (e.type === 'trap') fx.push({ k: 'splat', x: e.x, y: e.y, t: 0, life: 0.5 });
      else if (e.type === 'wallBroken') fx.push({ k: 'dust', x: e.x, y: e.y, t: 0, life: 0.8 });
    }
    if (fx.length > 200) fx.splice(0, fx.length - 200);
  }

  function draw(state, view, dt, alpha, prev) {
    const map = state.maps[view.map];
    if (!map) return;
    const cam = view.cam;
    const T = cam.z; // CSS px per tile
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1b2027';
    ctx.fillRect(0, 0, W, H);
    const ox = W / 2 - cam.x * T, oy = H / 2 - cam.y * T;
    const sx = (x) => ox + x * T, sy = (y) => oy + y * T;
    const x0 = Math.max(0, Math.floor(-ox / T) - 1), y0 = Math.max(0, Math.floor(-oy / T) - 1);
    const x1 = Math.min(map.w - 1, Math.ceil((W - ox) / T) + 1), y1 = Math.min(map.h - 1, Math.ceil((H - oy) / T) + 1);
    const now = performance.now() / 1000;
    const lerpPos = (e) => {
      const p = prev && prev.get(e.id);
      if (!p || p.map !== e.map) return { x: e.x, y: e.y };
      return { x: p.x + (e.x - p.x) * alpha, y: p.y + (e.y - p.y) * alpha };
    };

    // ground
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * map.w + x;
      const f = map.floor[k];
      const v = hashCell(7, x, y);
      ctx.fillStyle = v < 0.5 ? GROUND_COL[f] : GROUND_VAR[f];
      ctx.fillRect(sx(x), sy(y), T + 0.6, T + 0.6);
      if (f === GROUND.grass && v > 0.86) { ctx.fillStyle = '#7d9a58'; ctx.fillRect(sx(x + 0.3), sy(y + 0.55), T * 0.08, T * 0.18); ctx.fillRect(sx(x + 0.42), sy(y + 0.5), T * 0.08, T * 0.22); }
      if (f === GROUND.indoor) { ctx.fillStyle = 'rgba(0,0,0,0.06)'; ctx.fillRect(sx(x), sy(y + 0.48), T, T * 0.05); }
      if (f === GROUND.tile) { ctx.strokeStyle = 'rgba(0,0,0,0.07)'; ctx.lineWidth = 1; ctx.strokeRect(sx(x) + 0.5, sy(y) + 0.5, T - 1, T - 1); }
      if (f === GROUND.soil) { ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(sx(x), sy(y + 0.2), T, T * 0.12); ctx.fillRect(sx(x), sy(y + 0.7), T, T * 0.12); }
    }
    if (map.exit) { // the road out
      ctx.fillStyle = 'rgba(232,176,74,0.25)';
      ctx.fillRect(sx(map.exit.tx - 1), sy(map.exit.ty), T * 3, T);
    }
    // stumps
    if (map.stumps) for (const k of map.stumps) {
      const x = k % map.w, y = (k - x) / map.w;
      if (x < x0 || x > x1 || y < y0 || y > y1 || map.tiles[k] !== FLOOR) continue;
      circle(sx(x + 0.5), sy(y + 0.5), T * 0.16, '#8a6a45');
      circle(sx(x + 0.5), sy(y + 0.5), T * 0.09, '#b08d62');
    }

    // nodes on the ground
    for (const n of map.nodes) {
      if (n.tx < x0 - 1 || n.tx > x1 + 1 || n.ty < y0 - 1 || n.ty > y1 + 1) continue;
      drawNode(n, sx(n.tx + 0.5), sy(n.ty + 0.5), T);
    }

    // walls, rocks, doors (shadow pass then tops)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = map.tiles[y * map.w + x];
      if (t === WALL || t === ROCK) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(sx(x + 0.12), sy(y + 0.18), T, T); }
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * map.w + x, t = map.tiles[k];
      if (t === WALL) {
        const built = map.id === 'camp';
        const strong = built && map.structs.some((q) => q.tx === x && q.ty === y && q.kind === 'rwall');
        const maxHp = built ? (map.structs.some((q) => q.tx === x && q.ty === y && q.kind === 'rwall') ? STRUCTS.rwall.hp : STRUCTS.wall.hp) : 140;
        const dmg = map.hp[k] !== undefined ? 1 - map.hp[k] / maxHp : 0;
        if (built) {
          ctx.fillStyle = '#7a5a3a'; ctx.fillRect(sx(x), sy(y), T + 0.5, T + 0.5);
          ctx.fillStyle = '#8d6a45';
          ctx.fillRect(sx(x) + T * 0.08, sy(y) + T * 0.1, T * 0.84, T * 0.22);
          ctx.fillRect(sx(x) + T * 0.08, sy(y) + T * 0.42, T * 0.84, T * 0.22);
          ctx.fillRect(sx(x) + T * 0.08, sy(y) + T * 0.74, T * 0.84, T * 0.18);
          if (strong) { ctx.fillStyle = '#9aa1a8'; ctx.fillRect(sx(x), sy(y) + T * 0.3, T + 0.5, T * 0.12); ctx.fillRect(sx(x), sy(y) + T * 0.62, T + 0.5, T * 0.12); }
        } else {
          ctx.fillStyle = '#8b847a'; ctx.fillRect(sx(x), sy(y), T + 0.5, T + 0.5);
          ctx.fillStyle = '#9a938a'; ctx.fillRect(sx(x) + 1, sy(y) + 1, T - 2, T * 0.4);
        }
        if (dmg > 0.3) { ctx.strokeStyle = 'rgba(30,20,10,0.6)'; ctx.lineWidth = Math.max(1, T * 0.05); ctx.beginPath(); ctx.moveTo(sx(x + 0.2), sy(y + 0.2)); ctx.lineTo(sx(x + 0.5), sy(y + 0.55)); ctx.lineTo(sx(x + 0.4), sy(y + 0.85)); if (dmg > 0.6) { ctx.moveTo(sx(x + 0.5), sy(y + 0.55)); ctx.lineTo(sx(x + 0.85), sy(y + 0.4)); } ctx.stroke(); }
      } else if (t === ROCK) {
        ctx.fillStyle = map.id === 'camp' ? '#7d8288' : '#6c7178';
        roundRect(sx(x) + T * 0.06, sy(y) + T * 0.06, T * 0.88, T * 0.88, T * 0.25); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(sx(x) + T * 0.16, sy(y) + T * 0.12, T * 0.5, T * 0.3, T * 0.12); ctx.fill();
      } else if (t === DOOR) {
        ctx.fillStyle = '#5a4128'; ctx.fillRect(sx(x), sy(y), T + 0.5, T + 0.5);
        ctx.fillStyle = '#b5874f'; ctx.fillRect(sx(x) + T * 0.12, sy(y) + T * 0.12, T * 0.76, T * 0.76);
        circle(sx(x + 0.7), sy(y + 0.5), T * 0.06, '#3a2a18');
      }
    }

    // trees (canopies overlap a little, so they read as forest)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (map.tiles[y * map.w + x] !== TREE) continue;
      const v = hashCell(11, x, y), jx = (v - 0.5) * 0.25, jy = (hashCell(12, x, y) - 0.5) * 0.25;
      const cx = sx(x + 0.5 + jx), cy = sy(y + 0.5 + jy), rr = T * (0.55 + v * 0.12);
      circle(cx + T * 0.12, cy + T * 0.16, rr, 'rgba(0,0,0,0.22)');
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (map.tiles[y * map.w + x] !== TREE) continue;
      const v = hashCell(11, x, y), jx = (v - 0.5) * 0.25, jy = (hashCell(12, x, y) - 0.5) * 0.25;
      const cx = sx(x + 0.5 + jx), cy = sy(y + 0.5 + jy), rr = T * (0.55 + v * 0.12);
      circle(cx, cy, rr, v < 0.5 ? '#3c6634' : '#41703a');
      circle(cx - rr * 0.25, cy - rr * 0.28, rr * 0.55, v < 0.5 ? '#4a7a3f' : '#518547');
    }

    // structures
    for (const s of map.structs) {
      if (s.tx < x0 - 1 || s.tx > x1 + 1 || s.ty < y0 - 1 || s.ty > y1 + 1) continue;
      drawStruct(state, s, sx(s.tx), sy(s.ty), T, now);
    }

    // the dead (only what can be seen)
    const R = visionRadius(state);
    for (const z of state.zombies) {
      if (z.map !== view.map) continue;
      const p = lerpPos(z);
      if (p.x < x0 - 1 || p.x > x1 + 2 || p.y < y0 - 1 || p.y > y1 + 2) continue;
      if (!view.reveal && !mapSees(state, view.map, z.x, z.y)) continue;
      drawZombie(z, sx(p.x), sy(p.y), T, now, view.sel && view.sel.zid === z.id);
    }
    // colonists
    for (const c of state.colonists) {
      if (c.map !== view.map || (c.dead)) continue;
      const p = lerpPos(c);
      drawColonist(state, c, sx(p.x), sy(p.y), T, now, view.selIds.includes(c.id));
    }
    // hold markers
    for (const c of state.colonists) if (!c.dead && c.order && c.order.type === 'hold' && c.order.map === view.map && view.selIds.includes(c.id)) {
      ctx.strokeStyle = 'rgba(232,176,74,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx(c.order.x), sy(c.order.y), T * 0.32, 0, Math.PI * 2); ctx.stroke();
    }

    // effects
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.t += dt;
      if (f.t > f.life) { fx.splice(i, 1); continue; }
      const a = 1 - f.t / f.life;
      if (f.k === 'shot') { ctx.strokeStyle = `rgba(255,236,170,${a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx(f.x), sy(f.y)); ctx.lineTo(sx(f.tx), sy(f.ty)); ctx.stroke(); circle(sx(f.x), sy(f.y), T * 0.18 * a, `rgba(255,220,120,${a})`); }
      else if (f.k === 'swing') { const ang = Math.atan2(f.ty - f.y, f.tx - f.x); ctx.strokeStyle = `rgba(255,255,255,${a * 0.8})`; ctx.lineWidth = Math.max(1.5, T * 0.07); ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), T * 0.55, ang - 0.8 + (1 - a) * 0.6, ang + 0.2 + (1 - a) * 0.6); ctx.stroke(); }
      else if (f.k === 'splat') { circle(sx(f.x), sy(f.y), T * (0.15 + (1 - a) * 0.2), `rgba(120,30,30,${a * 0.8})`); }
      else if (f.k === 'hurt') { circle(sx(f.x), sy(f.y), T * (0.2 + (1 - a) * 0.3), `rgba(230,60,50,${a * 0.6})`); }
      else if (f.k === 'kill') { circle(sx(f.x), sy(f.y), T * 0.35, `rgba(70,40,40,${a * 0.6})`); }
      else if (f.k === 'chips') { for (let j = 0; j < 4; j++) { const an = f.seed + j * 1.7, d = (1 - a) * T * 0.5; ctx.fillStyle = f.c; ctx.globalAlpha = a; ctx.fillRect(sx(f.x) + Math.cos(an) * d, sy(f.y) + Math.sin(an) * d - (1 - a) * T * 0.2, T * 0.08, T * 0.08); ctx.globalAlpha = 1; } }
      else if (f.k === 'dust') { circle(sx(f.x), sy(f.y), T * (0.4 + (1 - a) * 0.6), `rgba(180,170,150,${a * 0.5})`); }
    }

    // build preview
    if (view.preview) for (const p of view.preview) {
      ctx.fillStyle = p.ok ? 'rgba(95,179,217,0.35)' : 'rgba(224,103,90,0.35)';
      ctx.fillRect(sx(p.tx), sy(p.ty), T, T);
    }

    // night and the Fog
    drawNight(state, map, view, ox, oy, T, now, R);

    // selection labels over the dark
    for (const c of state.colonists) {
      if (c.map !== view.map || c.dead) continue;
      const p = lerpPos(c);
      const sel = view.selIds.includes(c.id);
      if (sel || T >= 30) label(c.name.split(' ')[0], sx(p.x), sy(p.y) - T * 0.62, sel);
    }
  }

  function drawNight(state, map, view, ox, oy, T, now, R) {
    const hour = hourOf(state);
    const dark = darkness(hour) * 0.8;
    const fog = fogOf(state);
    const ow = over.width, oh = over.height, s = ow / W;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.globalCompositeOperation = 'source-over';
    octx.clearRect(0, 0, ow, oh);
    octx.fillStyle = `rgba(8,12,22,${dark})`;
    octx.fillRect(0, 0, ow, oh);
    // drifting Fog banks
    const fa = Math.min(0.85, fog * 0.6);
    if (fa > 0.03) {
      octx.globalAlpha = fa;
      const size = T * 9 * s;
      const drift = now * 0.35;
      for (let i = 0; i < 18; i++) {
        const wx = ((hashCell(3, i, 1) * map.w + drift * (0.5 + hashCell(4, i, 2))) % (map.w + 8)) - 4;
        const wy = ((hashCell(5, i, 3) * map.h + Math.sin(drift * 0.3 + i) * 2) % (map.h + 8)) - 4;
        octx.drawImage(fogSprite, (ox + wx * T) * s - size / 2, (oy + wy * T) * s - size / 2, size, size);
      }
      octx.globalAlpha = 1;
      octx.fillStyle = `rgba(180,192,205,${fog * 0.22})`;
      octx.fillRect(0, 0, ow, oh);
    }
    // light and sight cut holes
    octx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a = 1) => {
      const g = octx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.85})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = g; octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fill();
    };
    for (const l of lights(map)) {
      const flick = l.fire ? 1 + Math.sin(now * 9 + l.x) * 0.03 + Math.sin(now * 23) * 0.02 : 1;
      hole((ox + l.x * T) * s, (oy + l.y * T) * s, l.r * T * s * flick, 1);
    }
    for (const c of state.colonists) if (!c.dead && c.map === view.map) hole((ox + c.x * T) * s, (oy + c.y * T) * s, R * T * s * 1.1, c.asleep ? 0.4 : 0.75);
    octx.globalCompositeOperation = 'source-over';
    // warm tint near fires
    for (const l of lights(map)) if (l.fire) {
      const x = (ox + l.x * T) * s, y = (oy + l.y * T) * s, r = l.r * T * s;
      const g = octx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,170,70,${0.18 * Math.max(0.3, dark + 0.2)})`); g.addColorStop(1, 'rgba(255,170,70,0)');
      octx.fillStyle = g; octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(over, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---- pieces ----
  function circle(x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2); ctx.fill(); }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function label(text, x, y, sel) {
    ctx.font = `600 ${sel ? 12 : 11}px system-ui, sans-serif`;
    const w = ctx.measureText(text).width + 10;
    ctx.fillStyle = sel ? 'rgba(232,176,74,0.95)' : 'rgba(20,24,30,0.75)';
    roundRect(x - w / 2, y - 9, w, 16, 8); ctx.fill();
    ctx.fillStyle = sel ? '#1b1b1b' : '#e9ecef';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - 1);
  }

  function drawNode(n, x, y, T) {
    if (n.kind === 'wreck') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(n.rot || 0);
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; roundRect(-T * 0.85 + 3, -T * 0.42 + 4, T * 1.7, T * 0.84, T * 0.2); ctx.fill();
      ctx.fillStyle = '#8a5a44'; roundRect(-T * 0.85, -T * 0.42, T * 1.7, T * 0.84, T * 0.2); ctx.fill();
      ctx.fillStyle = '#5d6a73'; roundRect(-T * 0.35, -T * 0.32, T * 0.7, T * 0.64, T * 0.1); ctx.fill();
      ctx.fillStyle = '#6b4535'; ctx.fillRect(-T * 0.75, -T * 0.1, T * 0.2, T * 0.2);
      ctx.restore();
    } else if (n.kind === 'junk') {
      circle(x, y + T * 0.05, T * 0.38, 'rgba(0,0,0,0.15)');
      ctx.fillStyle = '#8f949a'; ctx.fillRect(x - T * 0.3, y - T * 0.1, T * 0.35, T * 0.25);
      ctx.fillStyle = '#7a6a5a'; ctx.fillRect(x - T * 0.05, y - T * 0.25, T * 0.3, T * 0.3);
      ctx.fillStyle = '#a3a8ae'; ctx.fillRect(x - T * 0.2, y + T * 0.05, T * 0.45, T * 0.12);
    } else if (n.kind === 'bush') {
      circle(x, y, T * 0.4, '#4c7a3c'); circle(x - T * 0.1, y - T * 0.1, T * 0.22, '#5a8a46');
      if (n.amt > 0) for (let i = 0; i < 5; i++) circle(x + Math.cos(i * 1.3) * T * 0.22, y + Math.sin(i * 1.3) * T * 0.2, T * 0.06, '#c0394b');
    } else if (n.kind === 'crop') {
      if (n.amt > 0) for (let i = 0; i < 3; i++) { ctx.fillStyle = '#6fae4a'; ctx.beginPath(); ctx.ellipse(x - T * 0.25 + i * T * 0.25, y, T * 0.09, T * 0.2, 0.3, 0, Math.PI * 2); ctx.fill(); }
    } else if (n.kind === 'container') {
      ctx.fillStyle = n.searched ? '#6c5f50' : '#9b7a52'; ctx.fillRect(x - T * 0.38, y - T * 0.32, T * 0.76, T * 0.64);
      ctx.fillStyle = n.searched ? '#5a4f43' : '#7d6142'; ctx.fillRect(x - T * 0.38, y - T * 0.04, T * 0.76, T * 0.06);
      if (!n.searched) circle(x + T * 0.24, y - T * 0.26, T * 0.09, '#e8b04a');
    } else if (n.kind === 'body') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(0.6);
      ctx.fillStyle = 'rgba(110,25,25,0.5)'; ctx.beginPath(); ctx.ellipse(0, 0, T * 0.5, T * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = n.color || '#777'; ctx.fillRect(-T * 0.3, -T * 0.14, T * 0.5, T * 0.28);
      circle(T * 0.3, 0, T * 0.13, '#cdb79e');
      ctx.restore();
      if (!n.searched) circle(x + T * 0.3, y - T * 0.3, T * 0.09, '#e8b04a');
    }
  }

  function drawStruct(state, s, x, y, T, now) {
    const def = STRUCTS[s.kind];
    if (!s.built) {
      ctx.fillStyle = 'rgba(95,179,217,0.22)'; ctx.fillRect(x + 1, y + 1, T - 2, T - 2);
      ctx.strokeStyle = 'rgba(95,179,217,0.9)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.strokeRect(x + 1.5, y + 1.5, T - 3, T - 3); ctx.setLineDash([]);
      if (s.progress > 0) { ctx.fillStyle = 'rgba(95,179,217,0.8)'; ctx.fillRect(x + 2, y + T - 5, (T - 4) * Math.min(1, s.progress / def.work), 3); }
      if (!s.delivered) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = `${Math.max(8, T * 0.32)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(icon(s.kind), x + T / 2, y + T / 2); }
      return;
    }
    if (def.tile) return;
    const cx = x + T / 2, cy = y + T / 2;
    if (s.kind === 'campfire') {
      for (let i = 0; i < 7; i++) circle(cx + Math.cos(i * 0.9) * T * 0.34, cy + Math.sin(i * 0.9) * T * 0.34, T * 0.1, '#8a8f95');
      circle(cx, cy, T * 0.24, '#3a2a1c');
      if (s.fuel > 0) {
        const f = 0.8 + Math.sin(now * 12 + s.id) * 0.1 + Math.sin(now * 7) * 0.08;
        circle(cx, cy, T * 0.24 * f, '#e8622c'); circle(cx, cy - T * 0.03, T * 0.15 * f, '#f6a93b'); circle(cx, cy - T * 0.05, T * 0.07 * f, '#fde59a');
      }
      if (s.fuel < 0.25) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = `${Math.max(8, T * 0.3)}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('🪵', cx + T * 0.4, cy - T * 0.4); }
    } else if (s.kind === 'torch') {
      circle(cx, cy, T * 0.1, '#5a4128');
      const f = 0.85 + Math.sin(now * 14 + s.id) * 0.15;
      circle(cx, cy - T * 0.05, T * 0.14 * f, '#f6a93b'); circle(cx, cy - T * 0.07, T * 0.07 * f, '#fde59a');
    } else if (s.kind === 'bed') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + T * 0.14, y + T * 0.1, T * 0.8, T * 0.86);
      ctx.fillStyle = '#6b4a2e'; ctx.fillRect(x + T * 0.1, y + T * 0.04, T * 0.8, T * 0.88);
      ctx.fillStyle = '#e9e4d8'; ctx.fillRect(x + T * 0.18, y + T * 0.1, T * 0.64, T * 0.2);
      ctx.fillStyle = '#4f6f8f'; ctx.fillRect(x + T * 0.14, y + T * 0.36, T * 0.72, T * 0.52);
    } else if (s.kind === 'workbench') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + T * 0.08, y + T * 0.2, T * 0.94, T * 0.7);
      ctx.fillStyle = '#8d6a45'; ctx.fillRect(x + T * 0.02, y + T * 0.14, T * 0.96, T * 0.68);
      ctx.fillStyle = '#a8b0b8'; ctx.fillRect(x + T * 0.15, y + T * 0.28, T * 0.3, T * 0.08);
      ctx.fillStyle = '#5a4128'; ctx.fillRect(x + T * 0.55, y + T * 0.24, T * 0.08, T * 0.36);
      if (s.bills && s.bills.length) circle(x + T * 0.85, y + T * 0.2, T * 0.1, '#e8b04a');
    } else if (s.kind === 'salvage') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + T * 0.08, y + T * 0.2, T * 0.94, T * 0.7);
      ctx.fillStyle = '#6f6a5e'; ctx.fillRect(x + T * 0.02, y + T * 0.14, T * 0.96, T * 0.68);
      ctx.fillStyle = '#b07a3a'; ctx.fillRect(x + T * 0.12, y + T * 0.24, T * 0.28, T * 0.2);
      ctx.fillStyle = '#8f979e'; ctx.fillRect(x + T * 0.5, y + T * 0.3, T * 0.36, T * 0.1);
      circle(x + T * 0.68, y + T * 0.6, T * 0.12, '#a8b0b8'); circle(x + T * 0.68, y + T * 0.6, T * 0.04, '#5a5f63');
    } else if (s.kind === 'trap') {
      ctx.fillStyle = 'rgba(60,40,25,0.5)'; ctx.fillRect(x + T * 0.1, y + T * 0.1, T * 0.8, T * 0.8);
      ctx.fillStyle = '#b8bec4';
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const px = x + T * (0.22 + i * 0.28), py = y + T * (0.22 + j * 0.28); ctx.beginPath(); ctx.moveTo(px, py - T * 0.1); ctx.lineTo(px + T * 0.07, py + T * 0.06); ctx.lineTo(px - T * 0.07, py + T * 0.06); ctx.fill(); }
    } else if (s.kind === 'coolbox') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + T * 0.14, y + T * 0.18, T * 0.8, T * 0.76);
      ctx.fillStyle = '#4f8fb0'; ctx.fillRect(x + T * 0.1, y + T * 0.12, T * 0.8, T * 0.76);
      ctx.fillStyle = '#e9f2f7'; ctx.fillRect(x + T * 0.1, y + T * 0.12, T * 0.8, T * 0.22);
    } else if (s.kind === 'stockpile') {
      ctx.strokeStyle = 'rgba(232,176,74,0.6)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
      ctx.strokeRect(x - T + 2, y - T + 2, T * 3 - 4, T * 3 - 4); ctx.setLineDash([]);
      const st = state.stock;
      const crate = (dx, dy, col, n) => { if (n <= 0) return; ctx.fillStyle = col; ctx.fillRect(x + dx * T + T * 0.1, y + dy * T + T * 0.1, T * 0.8, T * 0.8); ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(x + dx * T + T * 0.1, y + dy * T + T * 0.45, T * 0.8, T * 0.08); };
      crate(-1, -1, '#9b7a52', st.wood); crate(0, -1, '#9aa1a8', st.scrap); crate(1, -1, '#c9a24a', st.cans + st.meal + st.veg);
      crate(-1, 0, '#d9d4c7', st.bandage); crate(1, 0, '#6b7a5a', state.gear.length); crate(0, 0, '#7a6a52', 1);
      if (st.wood > 0) for (let i = 0; i < Math.min(4, Math.ceil(st.wood / 8)); i++) { ctx.fillStyle = '#7a5a3a'; ctx.fillRect(x - T + T * 0.18, y - T + T * (0.2 + i * 0.16), T * 0.64, T * 0.1); }
    }
    if (s.hp < def.hp && s.kind !== 'stockpile') { ctx.fillStyle = '#e0675a'; ctx.fillRect(x + 2, y - 3, (T - 4) * Math.max(0, s.hp / def.hp), 2); }
  }

  function drawColonist(state, c, x, y, T, now, sel) {
    const r = T * 0.3;
    if (sel) { ctx.strokeStyle = '#e8b04a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, Math.PI * 2); ctx.stroke(); }
    circle(x + 1.5, y + 2.5, r * 1.05, 'rgba(0,0,0,0.25)');
    if (c.asleep) {
      ctx.fillStyle = c.shirt; ctx.beginPath(); ctx.ellipse(x, y + r * 0.2, r * 1.1, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      circle(x - r * 0.75, y, r * 0.5, c.skin);
      ctx.fillStyle = '#cfe3ff'; ctx.font = `700 ${Math.max(9, T * 0.32)}px system-ui`; ctx.textAlign = 'center';
      ctx.fillText('z', x + r * 0.9, y - r * (1.1 + Math.sin(now * 2) * 0.15));
      return;
    }
    const ang = Math.atan2(c.fy, c.fx);
    const body = c.gear.body ? bodyColor(c.gear.body.kind, c.shirt) : c.shirt;
    // weapon
    const w = weaponOf(c);
    if (c.gear.weapon) {
      ctx.strokeStyle = w.ranged ? '#2a2d31' : c.gear.weapon.kind === 'axe' || c.gear.weapon.kind === 'machete' ? '#b8bec4' : '#8a6a45';
      ctx.lineWidth = Math.max(2, T * 0.09);
      ctx.beginPath(); ctx.moveTo(x + Math.cos(ang + 0.6) * r * 0.8, y + Math.sin(ang + 0.6) * r * 0.8);
      ctx.lineTo(x + Math.cos(ang + 0.25) * r * (w.ranged ? 1.6 : 1.9), y + Math.sin(ang + 0.25) * r * (w.ranged ? 1.6 : 1.9)); ctx.stroke();
    }
    // shoulders / body
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(x, y, r * 0.75, r * 1.05, ang, 0, Math.PI * 2); ctx.fill();
    // head
    circle(x + Math.cos(ang) * r * 0.1, y + Math.sin(ang) * r * 0.1, r * 0.55, c.skin);
    // hair / headwear
    const hx = x - Math.cos(ang) * r * 0.12, hy = y - Math.sin(ang) * r * 0.12;
    if (c.gear.head) {
      const k = c.gear.head.kind;
      circle(hx, hy, r * 0.5, k === 'helmet' ? '#2f3a48' : k === 'beanie' ? '#a84a3a' : '#3d5a80');
      if (k === 'cap') { ctx.fillStyle = '#3d5a80'; ctx.beginPath(); ctx.arc(x + Math.cos(ang) * r * 0.45, y + Math.sin(ang) * r * 0.45, r * 0.28, ang - 1.2, ang + 1.2); ctx.fill(); }
    } else {
      ctx.fillStyle = c.hair; ctx.beginPath(); ctx.arc(hx, hy, r * 0.5, ang + Math.PI - 1.4 - c.hairStyle * 0.2, ang + Math.PI + 1.4 + c.hairStyle * 0.2); ctx.fill();
    }
    // squad dot
    if (c.squad) { const sq = state.squads.find((s) => s.id === c.squad); circle(x + r * 0.95, y - r * 0.95, Math.max(2.5, T * 0.07), sq.color); }
    // status
    let mark = null;
    if (c.job && c.job.type === 'flee') mark = '!';
    else if (c.infected) mark = '✚';
    else if (c.patient) mark = '✚';
    if (mark) { ctx.fillStyle = mark === '!' ? '#e8b04a' : '#e0675a'; ctx.font = `800 ${Math.max(10, T * 0.38)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(mark, x - r * 1.1, y - r * 1.1); }
    // health
    if (c.hp < c.maxHp) { const w2 = T * 0.7; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - w2 / 2, y + r * 1.35, w2, 3); ctx.fillStyle = c.hp > c.maxHp * 0.5 ? '#7cc47f' : c.hp > c.maxHp * 0.25 ? '#e8b04a' : '#e0675a'; ctx.fillRect(x - w2 / 2, y + r * 1.35, w2 * Math.max(0, c.hp / c.maxHp), 3); }
    if (c.carry) { ctx.fillStyle = c.carry.res.wood ? '#8d6a45' : c.carry.res.scrap ? '#a3a8ae' : '#c9a24a'; ctx.fillRect(x - r * 0.4, y - r * 0.4, r * 0.8, r * 0.8); }
  }

  function drawZombie(z, x, y, T, now, sel) {
    const r = T * 0.3;
    if (z.dead) {
      ctx.fillStyle = 'rgba(80,30,30,0.45)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 0.8, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5b6650'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.9, r * 0.55, 0.4, 0, Math.PI * 2); ctx.fill();
      return;
    }
    const ang = Math.atan2(z.fy, z.fx);
    const sway = Math.sin(now * 4 + z.id) * 0.15;
    circle(x + 1.5, y + 2.5, r, 'rgba(0,0,0,0.25)');
    const body = z.kind === 'cop' ? '#33415a' : z.kind === 'turned' ? (z.color || '#6f7d62') : '#6f7d62';
    // arms reaching
    ctx.strokeStyle = '#8f9c7c'; ctx.lineWidth = Math.max(2, T * 0.09);
    for (const sgn of [-1, 1]) { ctx.beginPath(); const a = ang + sgn * 0.55; ctx.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); ctx.lineTo(x + Math.cos(ang + sgn * (0.25 + sway)) * r * 1.6, y + Math.sin(ang + sgn * (0.25 + sway)) * r * 1.6); ctx.stroke(); }
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(x, y, r * 0.75, r * 1.0, ang, 0, Math.PI * 2); ctx.fill();
    circle(x + Math.cos(ang) * r * 0.1, y + Math.sin(ang) * r * 0.1, r * 0.5, '#9aa785');
    if (z.state === 'hunt') { circle(x + Math.cos(ang + 0.4) * r * 0.38, y + Math.sin(ang + 0.4) * r * 0.38, Math.max(1, r * 0.1), '#ff5a4a'); circle(x + Math.cos(ang - 0.4) * r * 0.38, y + Math.sin(ang - 0.4) * r * 0.38, Math.max(1, r * 0.1), '#ff5a4a'); }
    if (z.state === 'dormant') { ctx.fillStyle = 'rgba(200,210,190,0.7)'; ctx.font = `${Math.max(8, T * 0.28)}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('…', x, y - r * 1.2); }
    if (z.hp < z.maxHp) { const w2 = T * 0.6; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - w2 / 2, y + r * 1.3, w2, 2.5); ctx.fillStyle = '#c75d4c'; ctx.fillRect(x - w2 / 2, y + r * 1.3, w2 * Math.max(0, z.hp / z.maxHp), 2.5); }
    if (sel) { ctx.strokeStyle = '#e0675a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.stroke(); }
  }

  return { resize, draw, addEvents, get size() { return { W, H }; } };
}

function bodyColor(kind, shirt) {
  return { hoodie: '#7a5ea7', jacket: '#8a6a3a', overalls: '#3f6aa0', raincoat: '#d9b23f', vest: '#2f3a48', scrapvest: '#7d8288' }[kind] || shirt;
}

export function icon(kind) {
  return { wall: '🧱', door: '🚪', campfire: '🔥', torch: '🕯️', bed: '🛏️', workbench: '🛠️', salvage: '🪚', stockpile: '📦', rwall: '🧱', trap: '📌', coolbox: '🧊' }[kind] || '?';
}

function makeFogSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(205,214,224,0.9)'); grad.addColorStop(0.5, 'rgba(195,205,216,0.45)'); grad.addColorStop(1, 'rgba(190,200,210,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return c;
}

// A little face for the people bar.
export function drawAvatar(canvas, c) {
  const g = canvas.getContext('2d');
  const s = canvas.width;
  g.clearRect(0, 0, s, s);
  g.fillStyle = '#2c3540'; g.fillRect(0, 0, s, s);
  g.fillStyle = c.gear.body ? bodyColor(c.gear.body.kind, c.shirt) : c.shirt;
  g.beginPath(); g.ellipse(s / 2, s * 1.02, s * 0.42, s * 0.36, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = c.skin; g.beginPath(); g.arc(s / 2, s * 0.46, s * 0.24, 0, Math.PI * 2); g.fill();
  if (c.gear.head) {
    const k = c.gear.head.kind;
    g.fillStyle = k === 'helmet' ? '#2f3a48' : k === 'beanie' ? '#a84a3a' : '#3d5a80';
    g.beginPath(); g.arc(s / 2, s * 0.42, s * 0.25, Math.PI, 0); g.fill();
    if (k === 'cap') g.fillRect(s * 0.5, s * 0.38, s * 0.32, s * 0.06);
  } else {
    g.fillStyle = c.hair; g.beginPath(); g.arc(s / 2, s * 0.42, s * 0.25, Math.PI * (1.02 - c.hairStyle * 0.05), Math.PI * (2 + c.hairStyle * 0.05)); g.fill();
  }
  g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(s * 0.42, s * 0.48, s * 0.025, 0, Math.PI * 2); g.arc(s * 0.58, s * 0.48, s * 0.025, 0, Math.PI * 2); g.fill();
}
