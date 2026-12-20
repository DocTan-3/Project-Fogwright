// Canvas renderer: polished flat top-down art (soft shadows, outlines, simple shading, walk and
// attack animation, a cached textured ground). Ground, trees, walls, furniture, colonists and the
// dead, then night darkness and the Fog as one overlay with holes cut by fires, torches and each
// colonist's sight. The dead are only drawn where someone (or a light) can see them.

import { ico, icoImg } from './icons.js';
import { STRUCTS, GEAR } from '../src/config.js';
import { FLOOR, ROCK, WALL, TREE, DOOR, hashCell } from '../src/map.js';
import { GROUND } from '../src/gen.js';
import { hourOf, fogOf, darkness, lights, mapSees, visionRadius, weaponOf } from '../src/core.js';

// colour helpers: hex -> lighter/darker hex
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}
const OUTLINE = 'rgba(16,19,24,0.55)';
const GPX = 20; // pixels per tile in the cached ground

const GROUND_COL = ['#5b6845', '#80705a', '#988a74', '#484c50', '#57422f', '#aaa69c'];
const GROUND_VAR = ['#556140', '#796a55', '#91836e', '#43474b', '#513e2c', '#a29e94'];

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const over = document.createElement('canvas');
  const octx = over.getContext('2d');
  const fogSprite = makeFogSprite();
  const fx = []; // short-lived effects
  const atk = new Map(); // entity id -> time of last attack (for lunge animation)
  const groundCache = new WeakMap();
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
      if ((e.type === 'shot' || e.type === 'swing' || e.type === 'swipe') && e.id) atk.set(e.id, performance.now() / 1000);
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
    view0 = view;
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
      if (!p || p.map !== e.map) return { x: e.x, y: e.y, mv: 0 };
      return { x: p.x + (e.x - p.x) * alpha, y: p.y + (e.y - p.y) * alpha, mv: Math.hypot(e.x - p.x, e.y - p.y) > 0.004 ? 1 : 0 };
    };

    // ground (textured once per map, then drawn as one image)
    let gc = groundCache.get(map);
    if (!gc) { gc = makeGround(map); groundCache.set(map, gc); }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(gc, sx(0), sy(0), map.w * T, map.h * T);
    if (map.exit) { // the road out
      ctx.fillStyle = 'rgba(232,176,74,0.25)';
      ctx.fillRect(sx(map.exit.tx - 1), sy(map.exit.ty), T * 3, T);
    }
    // stumps
    if (map.stumps) for (const k of map.stumps) {
      const x = k % map.w, y = (k - x) / map.w;
      if (x < x0 || x > x1 || y < y0 || y > y1 || map.tiles[k] !== FLOOR) continue;
      circle(sx(x + 0.56), sy(y + 0.6), T * 0.19, 'rgba(0,0,0,0.18)');
      circle(sx(x + 0.5), sy(y + 0.5), T * 0.18, '#6e5236');
      circle(sx(x + 0.5), sy(y + 0.5), T * 0.14, '#c19a6b');
      ctx.strokeStyle = 'rgba(110,80,50,0.6)'; ctx.lineWidth = Math.max(0.6, T * 0.02); ctx.beginPath(); ctx.arc(sx(x + 0.5), sy(y + 0.5), T * 0.08, 0, Math.PI * 2); ctx.stroke();
    }

    // nodes on the ground
    for (const n of map.nodes) {
      if (n.tx < x0 - 1 || n.tx > x1 + 1 || n.ty < y0 - 1 || n.ty > y1 + 1) continue;
      drawNode(n, sx(n.tx + 0.5), sy(n.ty + 0.5), T);
    }

    // walls, rocks, doors: cast shadow, a front face where the tile below is open, then the top
    const tileAt = (x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h ? ROCK : map.tiles[y * map.w + x]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = map.tiles[y * map.w + x];
      if (t === WALL || t === ROCK || t === DOOR) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(sx(x + 0.14), sy(y + 0.22), T, T); }
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * map.w + x, t = map.tiles[k];
      const X = sx(x), Y = sy(y);
      if (t === WALL) {
        const built = map.id === 'camp';
        const strong = built && map.structs.some((q) => q.tx === x && q.ty === y && q.kind === 'rwall');
        const maxHp = built ? (strong ? STRUCTS.rwall.hp : STRUCTS.wall.hp) : 140;
        const dmg = map.hp[k] !== undefined ? 1 - map.hp[k] / maxHp : 0;
        const below = tileAt(x, y + 1), face = below !== WALL && below !== DOOR;
        if (built) {
          // a palisade seen from above: packed log ends
          ctx.fillStyle = '#5e4229'; ctx.fillRect(X, Y, T + 0.5, T + 0.5);
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
            const lx = X + T * (0.27 + i * 0.46), ly = Y + T * (0.27 + j * 0.46), lr = T * (0.22 + hashCell(21, x * 2 + i, y * 2 + j) * 0.03);
            circle(lx, ly, lr, '#8d6a45'); circle(lx - lr * 0.12, ly - lr * 0.12, lr * 0.72, '#b48a5c');
            ctx.strokeStyle = 'rgba(94,66,41,0.55)'; ctx.lineWidth = Math.max(0.6, T * 0.02); ctx.beginPath(); ctx.arc(lx - lr * 0.12, ly - lr * 0.12, lr * 0.38, 0, Math.PI * 2); ctx.stroke();
          }
          if (strong) {
            ctx.fillStyle = '#8f979e'; ctx.fillRect(X, Y + T * 0.42, T + 0.5, T * 0.16);
            ctx.fillStyle = '#c3c9ce'; ctx.fillRect(X, Y + T * 0.42, T + 0.5, T * 0.05);
            circle(X + T * 0.2, Y + T * 0.5, T * 0.035, '#5a5f63'); circle(X + T * 0.8, Y + T * 0.5, T * 0.035, '#5a5f63');
          }
          if (face) { ctx.fillStyle = '#4a3320'; ctx.fillRect(X, Y + T, T + 0.5, T * 0.16); ctx.fillStyle = 'rgba(0,0,0,0.2)'; for (let i = 1; i < 4; i++) ctx.fillRect(X + T * i * 0.25, Y + T, Math.max(0.6, T * 0.03), T * 0.16); }
        } else {
          ctx.fillStyle = '#78726a'; ctx.fillRect(X, Y, T + 0.5, T + 0.5);
          ctx.fillStyle = '#948d84'; ctx.fillRect(X + T * 0.06, Y + T * 0.06, T * 0.88, T * 0.88);
          ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(X + T * 0.06, Y + T * 0.06, T * 0.88, T * 0.2);
          if (face) { ctx.fillStyle = '#5a544c'; ctx.fillRect(X, Y + T, T + 0.5, T * 0.18); ctx.fillStyle = 'rgba(30,24,18,0.25)'; ctx.fillRect(X, Y + T * 1.1, T + 0.5, T * 0.08); }
          const gw = hashCell(141, x, y);
          if (gw < 0.25) { ctx.fillStyle = `rgba(35,30,24,${0.12 + gw * 0.4})`; ctx.beginPath(); ctx.ellipse(X + T * hashCell(142, x, y), Y + T * hashCell(143, x, y), T * 0.35, T * 0.22, gw * 9, 0, Math.PI * 2); ctx.fill(); }
          if (gw > 0.94 && map.id !== 'camp') { ctx.fillStyle = 'rgba(90,20,18,0.45)'; ctx.fillRect(X + T * 0.3, Y + T * 0.15, T * 0.08, T * 0.7); ctx.fillRect(X + T * 0.48, Y + T * 0.25, T * 0.06, T * 0.55); }
        }
        if (dmg > 0.3) { ctx.strokeStyle = 'rgba(30,20,10,0.7)'; ctx.lineWidth = Math.max(1, T * 0.05); ctx.beginPath(); ctx.moveTo(sx(x + 0.2), sy(y + 0.2)); ctx.lineTo(sx(x + 0.5), sy(y + 0.55)); ctx.lineTo(sx(x + 0.4), sy(y + 0.85)); if (dmg > 0.6) { ctx.moveTo(sx(x + 0.5), sy(y + 0.55)); ctx.lineTo(sx(x + 0.85), sy(y + 0.4)); } ctx.stroke(); }
      } else if (t === ROCK) {
        const base = map.id === 'camp' ? '#7d8288' : '#6c7178';
        const v = hashCell(23, x, y);
        roundRect(X + T * 0.05, Y + T * 0.08, T * 0.9, T * 0.86, T * 0.3); ctx.fillStyle = shade(base, -0.25); ctx.fill();
        roundRect(X + T * 0.05, Y + T * 0.03, T * 0.9, T * 0.8, T * 0.3); ctx.fillStyle = base; ctx.fill();
        roundRect(X + T * (0.15 + v * 0.1), Y + T * 0.1, T * 0.45, T * 0.28, T * 0.14); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
        if (v > 0.6) { circle(X + T * 0.7, Y + T * 0.62, T * 0.06, 'rgba(0,0,0,0.12)'); }
      } else if (t === DOOR) {
        ctx.fillStyle = '#4a3320'; ctx.fillRect(X, Y, T + 0.5, T + 0.5);
        ctx.fillStyle = '#b5874f'; ctx.fillRect(X + T * 0.1, Y + T * 0.1, T * 0.8, T * 0.8);
        ctx.fillStyle = 'rgba(80,55,30,0.45)'; for (let i = 1; i < 4; i++) ctx.fillRect(X + T * (0.1 + i * 0.2), Y + T * 0.1, Math.max(0.6, T * 0.025), T * 0.8);
        ctx.fillStyle = '#7a5a3a'; ctx.fillRect(X + T * 0.1, Y + T * 0.26, T * 0.8, T * 0.07); ctx.fillRect(X + T * 0.1, Y + T * 0.67, T * 0.8, T * 0.07);
        circle(X + T * 0.74, Y + T * 0.5, T * 0.06, '#e3c07a');
        const below = tileAt(x, y + 1);
        if (below !== WALL && below !== DOOR) { ctx.fillStyle = '#3a2716'; ctx.fillRect(X, Y + T, T + 0.5, T * 0.12); }
      }
    }

    // trees: soft shadow, layered canopy with a rim and a highlight, a gentle sway; some are pines
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (map.tiles[y * map.w + x] !== TREE) continue;
      const v = hashCell(11, x, y), jx = (v - 0.5) * 0.25, jy = (hashCell(12, x, y) - 0.5) * 0.25;
      const cx = sx(x + 0.5 + jx), cy = sy(y + 0.5 + jy), rr = T * (0.55 + v * 0.12);
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(cx + T * 0.18, cy + T * 0.24, rr * 1.02, rr * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (map.tiles[y * map.w + x] !== TREE) continue;
      const v = hashCell(11, x, y), jx = (v - 0.5) * 0.25, jy = (hashCell(12, x, y) - 0.5) * 0.25;
      const sw = Math.sin(now * 0.8 + x * 0.7 + y * 0.3) * T * 0.02;
      const cx = sx(x + 0.5 + jx) + sw, cy = sy(y + 0.5 + jy), rr = T * (0.55 + v * 0.12);
      const pine = hashCell(13, x, y) < 0.28;
      if (pine) {
        const base = v < 0.5 ? '#2b4535' : '#2f4a38';
        for (let L = 0; L < 3; L++) {
          const R2 = rr * (1 - L * 0.28), n = 8;
          ctx.fillStyle = L === 0 ? shade(base, -0.2) : L === 1 ? base : shade(base, 0.15);
          ctx.beginPath();
          for (let i = 0; i <= n * 2; i++) { const an = (i / (n * 2)) * Math.PI * 2 + L * 0.4 + v, rad = i % 2 ? R2 * 0.62 : R2; ctx.lineTo(cx - L * rr * 0.06 + Math.cos(an) * rad, cy - L * rr * 0.08 + Math.sin(an) * rad); }
          ctx.fill();
        }
        circle(cx - rr * 0.2, cy - rr * 0.24, rr * 0.08, '#557158');
      } else {
        const base = v < 0.5 ? '#3a5132' : '#3e5636';
        circle(cx, cy, rr, shade(base, -0.22));
        circle(cx - rr * 0.06, cy - rr * 0.06, rr * 0.9, base);
        for (let i = 0; i < 4; i++) { const an = v * 6 + i * 1.6; circle(cx + Math.cos(an) * rr * 0.42 - rr * 0.08, cy + Math.sin(an) * rr * 0.42 - rr * 0.1, rr * 0.38, shade(base, 0.08)); }
        circle(cx - rr * 0.26, cy - rr * 0.3, rr * 0.4, shade(base, 0.2));
        circle(cx - rr * 0.34, cy - rr * 0.38, rr * 0.16, shade(base, 0.34));
      }
    }

    // props: set dressing that nothing bumps into
    if (map.props) for (const pr of map.props) { if (pr.k !== 'light' && pr.k !== 'line' && map.structs.some((q) => q.built && q.tx === Math.floor(pr.x) && q.ty === Math.floor(pr.y))) continue; drawProp(pr, sx(pr.x), sy(pr.y), T); }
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
      drawZombie(z, sx(p.x), sy(p.y), T, now, view.sel && view.sel.zid === z.id, p.mv, atkPhase(z.id, now));
    }
    // colonists
    for (const c of state.colonists) {
      if (c.map !== view.map || (c.dead)) continue;
      const p = lerpPos(c);
      drawColonist(state, c, sx(p.x), sy(p.y), T * 1.14, now, view.selIds.includes(c.id), p.mv, atkPhase(c.id, now));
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
    // fires glow through the dark
    const dk = darkness(hourOf(state));
    if (dk > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      for (const l of lights(map)) {
        const x = sx(l.x), y = sy(l.y), r = T * (l.fire ? 1.6 : 1.0) * (1 + Math.sin(now * 8 + l.x) * 0.05);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(255,170,80,${0.35 * dk})`); g.addColorStop(1, 'rgba(255,140,50,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      // eyes of hunting dead shine in the dark
      for (const z of state.zombies) {
        if (z.dead || z.map !== view.map || z.state !== 'hunt') continue;
        if (!view.reveal && !mapSees(state, view.map, z.x, z.y)) continue;
        const p = lerpPos(z), a = Math.atan2(z.fy, z.fx), r0 = T * 0.3;
        for (const sg of [0.4, -0.4]) circle(sx(p.x) + Math.cos(a + sg) * r0 * 0.38, sy(p.y) + Math.sin(a + sg) * r0 * 0.38, Math.max(1, r0 * 0.11), `rgba(255,90,70,${0.6 + 0.4 * dk})`);
      }
    }

    // selection labels over the dark
    for (const c of state.colonists) {
      if (c.map !== view.map || c.dead) continue;
      const p = lerpPos(c);
      const sel = view.selIds.includes(c.id);
      if (c.player) { // you: always marked
        const x = sx(p.x), y = sy(p.y) - T * (sel || T >= 30 ? 0.95 : 0.6), r = Math.max(3, T * 0.09);
        ctx.beginPath(); ctx.moveTo(x, y + r * 1.4); ctx.lineTo(x - r, y); ctx.lineTo(x, y - r * 1.4); ctx.lineTo(x + r, y); ctx.closePath();
        ctx.fillStyle = '#f0c24a'; ctx.fill(); ctx.strokeStyle = 'rgba(16,19,24,0.8)'; ctx.lineWidth = 1; ctx.stroke();
      }
      if ((sel || view.labels) && !c.nolabel) label(c.player ? `${c.name.split(' ')[0]} (you)` : c.name.split(' ')[0], sx(p.x), sy(p.y) - T * 0.62, sel);
    }
  }

  function atkPhase(id, now) { const t = atk.get(id); if (t === undefined) return 0; const d = now - t; return d < 0.28 ? Math.sin((d / 0.28) * Math.PI) : 0; }

  function drawNight(state, map, view, ox, oy, T, now, R) {
    const hour = hourOf(state);
    const dark = Math.min(0.92, darkness(hour) * 0.9);
    const fog = fogOf(state);
    const ow = over.width, oh = over.height, s = ow / W;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.globalCompositeOperation = 'source-over';
    octx.clearRect(0, 0, ow, oh);
    octx.fillStyle = `rgba(8,12,22,${dark})`;
    octx.fillRect(0, 0, ow, oh);
    // drifting Fog banks
    const fa = Math.min(0.9, fog * 0.75);
    if (fa > 0.03) {
      octx.globalAlpha = fa;
      const size = T * 9 * s;
      const drift = now * 0.35;
      for (let i = 0; i < 26; i++) {
        const big = i < 10, sz = size * (big ? 1.5 : 0.8), sp = big ? 0.25 : 0.6;
        const wx = ((hashCell(3, i, 1) * map.w + drift * sp * (0.5 + hashCell(4, i, 2))) % (map.w + 8)) - 4;
        const wy = ((hashCell(5, i, 3) * map.h + Math.sin(drift * 0.3 + i) * 2) % (map.h + 8)) - 4;
        octx.globalAlpha = fa * (big ? 0.7 : 1);
        octx.drawImage(fogSprite, (ox + wx * T) * s - sz / 2, (oy + wy * T) * s - sz / 2, sz, sz);
      }
      octx.globalAlpha = 1;
      octx.fillStyle = `rgba(180,192,205,${fog * 0.22})`;
      octx.fillRect(0, 0, ow, oh);
    }
    // interiors: the Fog doesn't come inside. Clear the overlay over indoor floor, then put back a
    // cooler, even dark, with pools of overhead light
    const inside = indoorPath(map);
    if (inside) {
      octx.save(); octx.translate(ox * s, oy * s); octx.scale(T * s, T * s);
      octx.globalCompositeOperation = 'destination-out'; octx.fillStyle = 'rgba(0,0,0,1)'; octx.fill(inside);
      octx.globalCompositeOperation = 'source-over'; octx.fillStyle = `rgba(10,16,26,${0.16 + dark * 0.7})`; octx.fill(inside);
      octx.restore();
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
    if (map.props) for (const pr of map.props) if (pr.k === 'light') hole((ox + pr.x * T) * s, (oy + pr.y * T) * s, pr.r * T * s, 0.85);
    for (const c of state.colonists) if (!c.dead && c.map === view.map) hole((ox + c.x * T) * s, (oy + c.y * T) * s, R * T * s * 1.1, c.asleep ? 0.4 : 0.75);
    octx.globalCompositeOperation = 'source-over';
    // warm tint near fires
    for (const l of lights(map)) if (l.fire) {
      const x = (ox + l.x * T) * s, y = (oy + l.y * T) * s, r = l.r * T * s;
      const g = octx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,170,70,${0.18 * Math.max(0.3, dark + 0.2)})`); g.addColorStop(1, 'rgba(255,170,70,0)');
      octx.fillStyle = g; octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fill();
    }
    // cold overhead light inside
    if (map.props) for (const pr of map.props) if (pr.k === 'light') {
      const x = (ox + pr.x * T) * s, y = (oy + pr.y * T) * s, r = pr.r * T * s;
      const g = octx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(190,220,235,0.10)'); g.addColorStop(1, 'rgba(190,220,235,0)');
      octx.fillStyle = g; octx.beginPath(); octx.arc(x, y, r, 0, Math.PI * 2); octx.fill();
    }
    // a vignette, always: heavier at night
    {
      const vg = octx.createRadialGradient(ow / 2, oh / 2, Math.min(ow, oh) * 0.3, ow / 2, oh / 2, Math.max(ow, oh) * 0.72);
      vg.addColorStop(0, 'rgba(5,8,16,0)'); vg.addColorStop(1, `rgba(5,8,16,${0.3 + dark * 0.4})`);
      octx.fillStyle = vg; octx.fillRect(0, 0, ow, oh);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // colour grade: drain some of the colour out of the world, and cool it a little
    ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = 'rgba(128,128,128,0.32)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(40,55,70,0.07)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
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
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; roundRect(-T * 0.85 + T * 0.1, -T * 0.42 + T * 0.14, T * 1.7, T * 0.84, T * 0.24); ctx.fill();
      for (const [wx, wy] of [[-0.55, -0.44], [0.55, -0.44], [-0.55, 0.36], [0.55, 0.36]]) { ctx.fillStyle = '#232527'; roundRect(T * wx - T * 0.16, T * wy, T * 0.32, T * 0.1, T * 0.04); ctx.fill(); }
      const col = n.color || ['#8a5a44', '#5f7184', '#7c7d5a', '#8c3f3f'][Math.floor(hashCell(81, n.tx, n.ty) * 4)];
      ctx.fillStyle = shade(col, -0.3); roundRect(-T * 0.85, -T * 0.4, T * 1.7, T * 0.8, T * 0.22); ctx.fill();
      ctx.fillStyle = col; roundRect(-T * 0.83, -T * 0.4, T * 1.66, T * 0.72, T * 0.2); ctx.fill();
      ctx.fillStyle = '#3e4a54'; roundRect(-T * 0.38, -T * 0.32, T * 0.82, T * 0.56, T * 0.1); ctx.fill();
      ctx.fillStyle = shade(col, 0.15); roundRect(-T * 0.26, -T * 0.26, T * 0.52, T * 0.44, T * 0.08); ctx.fill();
      ctx.fillStyle = 'rgba(160,190,210,0.35)'; ctx.fillRect(-T * 0.36, -T * 0.3, T * 0.08, T * 0.5); ctx.fillRect(T * 0.34, -T * 0.3, T * 0.08, T * 0.5);
      ctx.fillStyle = 'rgba(90,50,30,0.5)'; ctx.beginPath(); ctx.arc(-T * 0.62, T * 0.05, T * 0.12, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (n.kind === 'junk') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x + T * 0.06, y + T * 0.14, T * 0.42, T * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(x, y); ctx.rotate(hashCell(82, n.tx, n.ty) * 0.6 - 0.3);
      ctx.fillStyle = '#6e737a'; roundRect(-T * 0.34, -T * 0.06, T * 0.38, T * 0.3, T * 0.04); ctx.fill();
      ctx.fillStyle = '#8f949a'; roundRect(-T * 0.34, -T * 0.06, T * 0.38, T * 0.08, T * 0.03); ctx.fill();
      ctx.fillStyle = '#7a6a5a'; roundRect(-T * 0.04, -T * 0.28, T * 0.32, T * 0.32, T * 0.04); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(0.6, T * 0.02); ctx.strokeRect(-T * 0.04, -T * 0.28, T * 0.32, T * 0.32);
      ctx.fillStyle = '#a3a8ae'; ctx.fillRect(-T * 0.2, T * 0.12, T * 0.48, T * 0.08);
      circle(T * 0.22, T * 0.2, T * 0.08, '#2b2d30'); circle(T * 0.22, T * 0.2, T * 0.03, '#8f949a');
      ctx.restore();
    } else if (n.kind === 'bush') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x + T * 0.08, y + T * 0.14, T * 0.42, T * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      circle(x, y, T * 0.4, '#3f6a32');
      for (let i = 0; i < 4; i++) circle(x + Math.cos(i * 1.6 + 0.5) * T * 0.16 - T * 0.04, y + Math.sin(i * 1.6 + 0.5) * T * 0.16 - T * 0.05, T * 0.2, '#4f8040');
      circle(x - T * 0.12, y - T * 0.14, T * 0.12, '#6a9a52');
      if (n.amt > 0) for (let i = 0; i < 5; i++) { const bx = x + Math.cos(i * 1.3) * T * 0.22, by = y + Math.sin(i * 1.3) * T * 0.2; circle(bx, by, T * 0.065, '#a82c3e'); circle(bx - T * 0.02, by - T * 0.02, T * 0.025, '#f08a96'); }
    } else if (n.kind === 'crop') {
      if (n.amt > 0) for (let i = 0; i < 3; i++) { const lx = x - T * 0.25 + i * T * 0.25; ctx.fillStyle = '#4f8f3a'; ctx.beginPath(); ctx.ellipse(lx, y + T * 0.02, T * 0.1, T * 0.22, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#7cc25a'; ctx.beginPath(); ctx.ellipse(lx - T * 0.02, y - T * 0.02, T * 0.05, T * 0.14, 0.3, 0, Math.PI * 2); ctx.fill(); }
    } else if (n.kind === 'container') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x - T * 0.34, y - T * 0.24, T * 0.8, T * 0.66);
      const base = n.searched ? '#6c5f50' : '#9b7a52';
      ctx.fillStyle = shade(base, -0.3); roundRect(x - T * 0.4, y - T * 0.34, T * 0.8, T * 0.68, T * 0.06); ctx.fill();
      ctx.fillStyle = base; roundRect(x - T * 0.36, y - T * 0.31, T * 0.72, T * 0.56, T * 0.05); ctx.fill();
      ctx.fillStyle = shade(base, 0.15); ctx.fillRect(x - T * 0.36, y - T * 0.31, T * 0.72, T * 0.08);
      ctx.fillStyle = shade(base, -0.2); ctx.fillRect(x - T * 0.36, y - T * 0.03, T * 0.72, T * 0.05);
      circle(x, y + T * 0.08, T * 0.04, '#d8c08a');
      if (!n.searched) { circle(x + T * 0.28, y - T * 0.3, T * 0.12, '#1b2027'); circle(x + T * 0.28, y - T * 0.3, T * 0.09, '#e8b04a'); }
    } else if (n.kind === 'grave') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + T * 0.04, y + T * 0.12, T * 0.36, T * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6e4b2f'; ctx.beginPath(); ctx.ellipse(x, y + T * 0.08, T * 0.34, T * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a6a45'; ctx.fillRect(x - T * 0.04, y - T * 0.36, T * 0.08, T * 0.42); ctx.fillRect(x - T * 0.16, y - T * 0.24, T * 0.32, T * 0.07);
      circle(x + T * 0.2, y + T * 0.12, T * 0.05, '#e8d9a0'); circle(x + T * 0.12, y + T * 0.18, T * 0.04, '#e88fa0');
    } else if (n.kind === 'body') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(0.6);
      ctx.fillStyle = 'rgba(110,25,25,0.5)'; ctx.beginPath(); ctx.ellipse(0, 0, T * 0.5, T * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = n.color || '#777'; roundRect(-T * 0.32, -T * 0.15, T * 0.52, T * 0.3, T * 0.1); ctx.fill();
      circle(T * 0.3, 0, T * 0.13, '#cdb79e');
      ctx.restore();
      if (!n.searched) { circle(x + T * 0.3, y - T * 0.3, T * 0.12, '#1b2027'); circle(x + T * 0.3, y - T * 0.3, T * 0.09, '#e8b04a'); }
    }
  }

  function drawStruct(state, s, x, y, T, now) {
    const def = STRUCTS[s.kind];
    if (!s.built) {
      ctx.fillStyle = 'rgba(150,190,215,0.08)'; ctx.fillRect(x + 1, y + 1, T - 2, T - 2);
      ctx.strokeStyle = 'rgba(150,190,215,0.38)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.strokeRect(x + 1.5, y + 1.5, T - 3, T - 3); ctx.setLineDash([]);
      if (s.progress > 0) { ctx.fillStyle = 'rgba(95,179,217,0.8)'; ctx.fillRect(x + 2, y + T - 5, (T - 4) * Math.min(1, s.progress / def.work), 3); }
      if (!s.delivered) { const im = icoImg(s.kind); if (im) { ctx.globalAlpha = 0.35; ctx.drawImage(im, x + T * 0.25, y + T * 0.25, T * 0.5, T * 0.5); ctx.globalAlpha = 1; } }
      return;
    }
    if (def.tile) return;
    const cx = x + T / 2, cy = y + T / 2;
    if (s.kind === 'campfire') {
      circle(cx + T * 0.05, cy + T * 0.08, T * 0.44, 'rgba(0,0,0,0.18)');
      circle(cx, cy, T * 0.3, '#2b221a');
      for (let i = 0; i < 8; i++) { const sx2 = cx + Math.cos(i * 0.785) * T * 0.36, sy2 = cy + Math.sin(i * 0.785) * T * 0.36; circle(sx2, sy2 + T * 0.02, T * 0.11, '#5f646a'); circle(sx2, sy2, T * 0.1, '#8a8f95'); circle(sx2 - T * 0.03, sy2 - T * 0.03, T * 0.04, '#aeb3b8'); }
      ctx.lineCap = 'round'; ctx.lineWidth = T * 0.09;
      for (const a of [0.5, 2.1, 3.7]) { ctx.strokeStyle = '#5a3d22'; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * T * 0.22, cy + Math.sin(a) * T * 0.22); ctx.lineTo(cx - Math.cos(a) * T * 0.08, cy - Math.sin(a) * T * 0.08); ctx.stroke(); }
      ctx.lineCap = 'butt';
      if (s.fuel > 0) {
        const f = 0.8 + Math.sin(now * 12 + s.id) * 0.1 + Math.sin(now * 7) * 0.08;
        for (let i = 0; i < 5; i++) { const a = i * 1.26 + now * 2, rr = T * 0.1 * f; circle(cx + Math.cos(a) * T * 0.08, cy + Math.sin(a) * T * 0.08 - T * 0.02, rr, '#e8622c'); }
        circle(cx, cy - T * 0.03, T * 0.15 * f, '#f6a93b'); circle(cx, cy - T * 0.06, T * 0.08 * f, '#fde59a');
        for (let i = 0; i < 3; i++) { const t2 = (now * 0.9 + i / 3) % 1; circle(cx + Math.sin(now * 3 + i * 2) * T * 0.15, cy - T * 0.15 - t2 * T * 0.7, T * 0.03 * (1 - t2), `rgba(255,200,110,${1 - t2})`); }
      }
      if (s.fuel < 0.25) { const lx = cx + T * 0.42, ly = cy - T * 0.42; circle(lx, ly, T * 0.2, 'rgba(12,14,18,0.85)'); ctx.fillStyle = '#8a6a45'; roundRect(lx - T * 0.13, ly - T * 0.06, T * 0.26, T * 0.12, T * 0.06); ctx.fill(); circle(lx + T * 0.1, ly, T * 0.05, '#c19a6b'); }
    } else if (s.kind === 'torch') {
      circle(cx + T * 0.06, cy + T * 0.1, T * 0.14, 'rgba(0,0,0,0.2)');
      circle(cx, cy, T * 0.12, '#3a2716'); circle(cx, cy, T * 0.09, '#6b4a2e');
      const f = 0.85 + Math.sin(now * 14 + s.id) * 0.15;
      circle(cx, cy - T * 0.05, T * 0.14 * f, '#f6a93b'); circle(cx, cy - T * 0.07, T * 0.07 * f, '#fde59a');
    } else if (s.kind === 'bed') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; roundRect(x + T * 0.16, y + T * 0.12, T * 0.8, T * 0.88, T * 0.08); ctx.fill();
      ctx.fillStyle = '#4e3520'; roundRect(x + T * 0.08, y + T * 0.03, T * 0.84, T * 0.92, T * 0.08); ctx.fill();
      ctx.fillStyle = '#7a5434'; roundRect(x + T * 0.1, y + T * 0.04, T * 0.8, T * 0.86, T * 0.07); ctx.fill();
      ctx.fillStyle = '#efe9dc'; roundRect(x + T * 0.18, y + T * 0.1, T * 0.64, T * 0.22, T * 0.08); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(x + T * 0.18, y + T * 0.25, T * 0.64, T * 0.07);
      ctx.fillStyle = '#4f6f8f'; roundRect(x + T * 0.13, y + T * 0.36, T * 0.74, T * 0.52, T * 0.06); ctx.fill();
      ctx.fillStyle = '#6a8bab'; ctx.fillRect(x + T * 0.13, y + T * 0.36, T * 0.74, T * 0.1);
      ctx.strokeStyle = 'rgba(30,45,60,0.35)'; ctx.lineWidth = Math.max(0.6, T * 0.02); ctx.beginPath(); ctx.moveTo(x + T * 0.3, y + T * 0.5); ctx.lineTo(x + T * 0.7, y + T * 0.78); ctx.stroke();
    } else if (s.kind === 'workbench') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x + T * 0.1, y + T * 0.22, T * 0.94, T * 0.72);
      ctx.fillStyle = '#5a4128'; ctx.fillRect(x + T * 0.02, y + T * 0.14, T * 0.96, T * 0.72);
      ctx.fillStyle = '#8d6a45'; ctx.fillRect(x + T * 0.02, y + T * 0.14, T * 0.96, T * 0.62);
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x + T * 0.02, y + T * 0.14, T * 0.96, T * 0.08);
      ctx.fillStyle = 'rgba(70,50,30,0.35)'; ctx.fillRect(x + T * 0.02, y + T * 0.42, T * 0.96, T * 0.02);
      ctx.fillStyle = '#a8b0b8'; ctx.fillRect(x + T * 0.12, y + T * 0.26, T * 0.32, T * 0.07); ctx.fillStyle = '#5a4128'; ctx.fillRect(x + T * 0.4, y + T * 0.25, T * 0.1, T * 0.09);
      ctx.fillStyle = '#6b4a2e'; ctx.fillRect(x + T * 0.58, y + T * 0.22, T * 0.08, T * 0.36); ctx.fillStyle = '#8f979e'; ctx.fillRect(x + T * 0.54, y + T * 0.22, T * 0.16, T * 0.08);
      circle(x + T * 0.3, y + T * 0.6, T * 0.05, '#c9a24a'); circle(x + T * 0.4, y + T * 0.62, T * 0.035, '#a3a8ae');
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
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; roundRect(x + T * 0.16, y + T * 0.2, T * 0.8, T * 0.76, T * 0.08); ctx.fill();
      ctx.fillStyle = '#356a86'; roundRect(x + T * 0.1, y + T * 0.12, T * 0.8, T * 0.78, T * 0.08); ctx.fill();
      ctx.fillStyle = '#4f8fb0'; roundRect(x + T * 0.1, y + T * 0.12, T * 0.8, T * 0.68, T * 0.08); ctx.fill();
      ctx.fillStyle = '#e9f2f7'; roundRect(x + T * 0.1, y + T * 0.12, T * 0.8, T * 0.24, T * 0.08); ctx.fill();
      ctx.fillStyle = '#c4d3dc'; ctx.fillRect(x + T * 0.36, y + T * 0.3, T * 0.28, T * 0.06);
    } else if (s.kind === 'garden') {
      ctx.fillStyle = '#5a3d26'; roundRect(x + T * 0.06, y + T * 0.08, T * 0.88, T * 0.86, T * 0.1); ctx.fill();
      ctx.fillStyle = '#6e4b2f'; for (let i = 0; i < 3; i++) ctx.fillRect(x + T * 0.12, y + T * (0.18 + i * 0.27), T * 0.76, T * 0.12);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const px = x + T * (0.24 + j * 0.26), py = y + T * (0.22 + i * 0.27), sw = Math.sin(now * 1.5 + i + j) * T * 0.015; circle(px + sw, py, T * 0.08, '#6fb257'); circle(px + sw - T * 0.03, py - T * 0.03, T * 0.035, '#9ad47e'); }
    } else if (s.kind === 'tower') {
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(x + T * 0.62, y + T * 0.66, T * 0.5, T * 0.38, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5e4128'; ctx.lineWidth = Math.max(1.5, T * 0.07);
      for (const [a, b] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) { ctx.beginPath(); ctx.moveTo(x + T * a, y + T * b); ctx.lineTo(x + T * 0.5, y + T * 0.5); ctx.stroke(); }
      ctx.fillStyle = '#a8743f'; roundRect(x + T * 0.14, y + T * 0.08, T * 0.72, T * 0.72, T * 0.06); ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#c08a55'; ctx.fillRect(x + T * 0.2, y + T * 0.14, T * 0.6, T * 0.6);
      ctx.strokeStyle = 'rgba(80,55,30,0.6)'; ctx.lineWidth = 1; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + T * 0.2, y + T * (0.14 + i * 0.15)); ctx.lineTo(x + T * 0.8, y + T * (0.14 + i * 0.15)); ctx.stroke(); }
      circle(x + T * 0.5, y + T * 0.44, T * 0.08, '#ffd36b');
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

  // a top-down person: soft shadow, feet that step, hands that swing, an outlined body and head
  function person(x, y, T, ang, o) {
    const r = T * 0.3, ca = Math.cos(ang), sa = Math.sin(ang), px = -sa, py = ca; // facing and its side
    const lw = Math.max(1, T * 0.035);
    const step = o.mv ? Math.sin(o.phase) : 0;
    const bob = o.mv ? Math.abs(Math.cos(o.phase)) * T * 0.02 : 0;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + T * 0.06, y + T * 0.1, r * 1.05, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    y -= bob;
    // feet
    const miss = o.missing || [];
    const noArm = (sg) => miss.includes(sg === 1 ? 'rarm' : 'larm'), noLeg = (sg) => miss.includes(sg === 1 ? 'rleg' : 'lleg');
    for (const sg of [-1, 1]) {
      if (noLeg(sg)) continue;
      const f = sg * step * r * 0.55;
      const fx2 = x + px * sg * r * 0.38 + ca * (f + r * 0.1), fy2 = y + py * sg * r * 0.38 + sa * (f + r * 0.1);
      ctx.fillStyle = o.shoe; ctx.beginPath(); ctx.ellipse(fx2, fy2, r * 0.26, r * 0.18, ang, 0, Math.PI * 2); ctx.fill();
    }
    // weapon (held in the right hand, thrust forward on attack)
    const lunge = o.atk * r * 0.7;
    const wsg = noArm(1) ? -1 : 1;
    const rhx = x + px * wsg * r * 0.78 + ca * (r * 0.25 - step * r * 0.25 + lunge), rhy = y + py * wsg * r * 0.78 + sa * (r * 0.25 - step * r * 0.25 + lunge);
    if (o.weapon && noArm(-1) && noArm(1)) o = { ...o, weapon: null };
    if (o.weapon) {
      const len = o.weapon.len * r;
      ctx.lineCap = 'round';
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = Math.max(2.5, T * 0.11);
      ctx.beginPath(); ctx.moveTo(rhx, rhy); ctx.lineTo(rhx + ca * len, rhy + sa * len); ctx.stroke();
      ctx.strokeStyle = o.weapon.col; ctx.lineWidth = Math.max(1.6, T * 0.07);
      ctx.beginPath(); ctx.moveTo(rhx, rhy); ctx.lineTo(rhx + ca * len, rhy + sa * len); ctx.stroke();
      if (o.weapon.tip) { ctx.strokeStyle = o.weapon.tip; ctx.beginPath(); ctx.moveTo(rhx + ca * len * 0.6, rhy + sa * len * 0.6); ctx.lineTo(rhx + ca * len, rhy + sa * len); ctx.stroke(); }
      ctx.lineCap = 'butt';
    }
    // body (shoulders wide across the facing)
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.72, r * 1.02, ang, 0, Math.PI * 2);
    const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    g.addColorStop(0, shade(o.body, 0.18)); g.addColorStop(1, shade(o.body, -0.22));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = lw; ctx.stroke();
    if (o.pack) { ctx.fillStyle = shade(o.pack, -0.1); ctx.beginPath(); ctx.ellipse(x - ca * r * 0.55, y - sa * r * 0.55, r * 0.34, r * 0.5, ang, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    // hands
    for (const sg of [-1, 1]) {
      const sw = sg === 1 ? 0 : step * r * 0.3;
      let hx = x + px * sg * r * 0.78 + ca * (r * 0.25 + sw), hy = y + py * sg * r * 0.78 + sa * (r * 0.25 + sw);
      if (noArm(sg)) {
        // a bandaged stump at the shoulder, a spot of blood coming through
        const sx2 = x + px * sg * r * 0.7, sy2 = y + py * sg * r * 0.7;
        ctx.beginPath(); ctx.ellipse(sx2, sy2, r * 0.3, r * 0.24, ang, 0, Math.PI * 2); ctx.fillStyle = '#e6e0d2'; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(sx2 + px * sg * r * 0.06, sy2 + py * sg * r * 0.06, r * 0.11, 0, Math.PI * 2); ctx.fillStyle = '#9b2a22'; ctx.fill();
        continue;
      }
      if (sg === wsg) { hx = rhx; hy = rhy; }
      if (o.reach) { hx = x + px * sg * r * 0.5 + ca * r * (1.1 + o.atk * 0.5); hy = y + py * sg * r * 0.5 + sa * r * (1.1 + o.atk * 0.5); }
      ctx.beginPath(); ctx.arc(hx, hy, r * 0.2, 0, Math.PI * 2); ctx.fillStyle = o.skin; ctx.fill(); ctx.stroke();
      if (noLeg(-1) || noLeg(1)) { if (sg === (noLeg(1) ? 1 : -1)) { /* a crutch under the arm on the missing side */ ctx.lineCap = 'round'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = Math.max(2.2, T * 0.09); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + ca * r * 0.5 + px * sg * r * 0.25, hy + sa * r * 0.5 + py * sg * r * 0.25); ctx.stroke(); ctx.strokeStyle = '#a8743f'; ctx.lineWidth = Math.max(1.4, T * 0.055); ctx.stroke(); ctx.lineCap = 'butt'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = lw; } }
    }
    // head
    const hx = x + ca * r * 0.12, hy = y + sa * r * 0.12;
    ctx.beginPath(); ctx.arc(hx, hy, r * 0.52, 0, Math.PI * 2);
    const hg = ctx.createRadialGradient(hx - r * 0.2, hy - r * 0.2, r * 0.05, hx, hy, r * 0.55);
    hg.addColorStop(0, shade(o.skin, 0.15)); hg.addColorStop(1, shade(o.skin, -0.15));
    ctx.fillStyle = hg; ctx.fill(); ctx.stroke();
    return { hx, hy, r, ca, sa };
  }

  function weaponLook(kind) {
    if (!kind) return null;
    const k = kind, g = GEAR[k];
    if (g.ranged) return { len: k === 'shotgun' ? 1.7 : k === 'crossbow' ? 1.4 : 1.1, col: '#2a2d31', tip: k === 'crossbow' ? '#8a6a45' : null };
    if (k === 'axe') return { len: 1.8, col: '#7a5a3a', tip: '#c3c9ce' };
    if (k === 'machete' || k === 'knife') return { len: k === 'knife' ? 1.0 : 1.6, col: '#5a4128', tip: '#d4d9de' };
    if (k === 'spear') return { len: 2.4, col: '#8d6a45', tip: '#c3c9ce' };
    if (k === 'pipe') return { len: 1.7, col: '#8f979e' };
    if (k === 'baton') return { len: 1.5, col: '#22262b' };
    return { len: 1.8, col: '#a07a4a', tip: k === 'club' ? '#8f979e' : null };
  }

  function badge(k, x, y, r, now) {
    const pulse = k === 'bite' || k === 'flee' ? 1 + Math.sin(now * 6) * 0.08 : 1;
    r *= pulse;
    circle(x, y, r + 1.2, 'rgba(12,14,18,0.85)');
    const col = { flee: '#e8b04a', bite: '#d8483a', hurt: '#e0675a', sick: '#8fbf6a', grief: '#7fa6d9', low: '#9a9fb8', hungry: '#d9a35a' }[k];
    circle(x, y, r, col);
    ctx.fillStyle = '#14171c'; ctx.strokeStyle = '#14171c'; ctx.lineWidth = Math.max(1, r * 0.22); ctx.lineCap = 'round';
    if (k === 'hurt' || k === 'bite') { ctx.fillRect(x - r * 0.15, y - r * 0.55, r * 0.3, r * 1.1); ctx.fillRect(x - r * 0.55, y - r * 0.15, r * 1.1, r * 0.3); if (k === 'bite') { ctx.fillStyle = '#f3d2cd'; for (const sx2 of [-0.45, 0, 0.45]) { ctx.beginPath(); ctx.moveTo(x + r * sx2 - r * 0.12, y + r * 0.55); ctx.lineTo(x + r * sx2, y + r * 0.85); ctx.lineTo(x + r * sx2 + r * 0.12, y + r * 0.55); ctx.fill(); } } }
    else if (k === 'flee') { ctx.fillRect(x - r * 0.13, y - r * 0.6, r * 0.26, r * 0.75); ctx.beginPath(); ctx.arc(x, y + r * 0.45, r * 0.15, 0, Math.PI * 2); ctx.fill(); }
    else if (k === 'sick') { ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.bezierCurveTo(x - r * 0.25, y - r * 0.5, x, y + r * 0.5, x + r * 0.25, y); ctx.bezierCurveTo(x + r * 0.35, y - r * 0.2, x + r * 0.45, y - r * 0.2, x + r * 0.55, y); ctx.stroke(); }
    else if (k === 'grief') { ctx.beginPath(); ctx.moveTo(x, y - r * 0.6); ctx.bezierCurveTo(x + r * 0.55, y, x + r * 0.45, y + r * 0.6, x, y + r * 0.6); ctx.bezierCurveTo(x - r * 0.45, y + r * 0.6, x - r * 0.55, y, x, y - r * 0.6); ctx.fill(); }
    else if (k === 'low') { for (const [dx, dy, rr] of [[-0.3, 0.08, 0.3], [0.05, -0.12, 0.36], [0.35, 0.1, 0.27]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2); ctx.fill(); } ctx.fillRect(x - r * 0.55, y + r * 0.05, r * 1.1, r * 0.3); }
    else if (k === 'hungry') { ctx.beginPath(); ctx.arc(x, y - r * 0.05, r * 0.55, 0, Math.PI); ctx.fill(); ctx.fillRect(x - r * 0.65, y - r * 0.12, r * 1.3, r * 0.16); }
    ctx.lineCap = 'butt';
  }

  // indoor floor as one path (tile units), cached per map
  const indoorCache = new WeakMap();
  let view0 = {};
  function indoorPath(map) {
    if (indoorCache.has(map)) return indoorCache.get(map);
    let path = null;
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      const f = map.floor[y * map.w + x];
      if (f !== GROUND.tile && f !== GROUND.indoor) continue;
      if (!path) path = new Path2D();
      path.rect(x - 0.02, y - 0.02, 1.04, 1.04);
    }
    indoorCache.set(map, path); return path;
  }

  function drawProp(p, x, y, T) {
    if (p.k === 'light') return;
    ctx.save(); ctx.translate(x, y);
    const rr = (x2, y2, w, h, r, col) => { ctx.fillStyle = col; roundRect(x2, y2, w, h, r); ctx.fill(); };
    if (p.k === 'hbed') {
      // a hospital bed: steel frame, mattress, pillow at the wall end, sheet thrown back
      if (p.side === 1) ctx.scale(-1, 1);
      rr(-T * 0.42, -T * 0.36, T * 0.9, T * 0.78, T * 0.06, 'rgba(0,0,0,0.22)');
      rr(-T * 0.48, -T * 0.4, T * 0.92, T * 0.76, T * 0.07, '#8e959c');
      rr(-T * 0.44, -T * 0.36, T * 0.84, T * 0.68, T * 0.06, '#d9dcd8');
      rr(-T * 0.42, -T * 0.3, T * 0.22, T * 0.56, T * 0.06, '#f1f1ec');
      ctx.fillStyle = p.mess > 0.5 ? '#8fa9b8' : '#9fb7a8'; ctx.beginPath(); ctx.moveTo(-T * 0.12, -T * 0.34); ctx.lineTo(T * 0.38, -T * 0.34); ctx.lineTo(T * 0.38, T * 0.3); ctx.lineTo(p.mess > 0.7 ? T * 0.05 : -T * 0.12, T * 0.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-T * 0.12, -T * 0.34, T * 0.04, T * 0.64);
      ctx.strokeStyle = '#5f666d'; ctx.lineWidth = Math.max(1, T * 0.04); ctx.beginPath(); ctx.moveTo(T * 0.44, -T * 0.4); ctx.lineTo(T * 0.44, T * 0.36); ctx.stroke();
      if (p.mess > 0.85) { ctx.fillStyle = 'rgba(95,20,18,0.55)'; ctx.beginPath(); ctx.ellipse(T * 0.12, T * 0.02, T * 0.14, T * 0.1, 0.5, 0, Math.PI * 2); ctx.fill(); }
    } else if (p.k === 'iv') {
      circle(T * 0.04, T * 0.05, T * 0.1, 'rgba(0,0,0,0.2)');
      circle(0, 0, T * 0.09, '#6d747b'); circle(0, 0, T * 0.04, '#aab1b7');
      rr(-T * 0.07, -T * 0.2, T * 0.14, T * 0.16, T * 0.04, 'rgba(210,230,235,0.85)');
    } else if (p.k === 'curtain') {
      const len = T * (0.45 + (p.open || 0) * 0.45);
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = T * 0.1; ctx.beginPath(); ctx.moveTo(0, T * 0.04); ctx.lineTo(-p.side * len, T * 0.04); ctx.stroke();
      ctx.strokeStyle = '#8fb3a5'; ctx.lineWidth = T * 0.08; ctx.setLineDash([T * 0.09, T * 0.03]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-p.side * len, 0); ctx.stroke(); ctx.setLineDash([]);
    } else if (p.k === 'monitor') {
      rr(-T * 0.13, -T * 0.1, T * 0.26, T * 0.2, T * 0.03, '#2b3035');
      rr(-T * 0.1, -T * 0.07, T * 0.2, T * 0.12, T * 0.02, '#0f1a14');
      ctx.strokeStyle = '#4fd28a'; ctx.lineWidth = Math.max(0.8, T * 0.02); ctx.beginPath(); ctx.moveTo(-T * 0.09, 0); ctx.lineTo(-T * 0.03, 0); ctx.lineTo(-T * 0.01, -T * 0.05); ctx.lineTo(T * 0.02, T * 0.03); ctx.lineTo(T * 0.04, 0); ctx.lineTo(T * 0.09, 0); ctx.stroke();
    } else if (p.k === 'cart') {
      rr(-T * 0.26, -T * 0.18, T * 0.56, T * 0.4, T * 0.05, 'rgba(0,0,0,0.2)');
      rr(-T * 0.3, -T * 0.22, T * 0.56, T * 0.4, T * 0.05, '#b9bfc4');
      rr(-T * 0.26, -T * 0.18, T * 0.48, T * 0.14, T * 0.03, '#d26a5c');
      rr(-T * 0.26, T * 0.0, T * 0.48, T * 0.12, T * 0.03, '#8aa3b4');
    } else if (p.k === 'desk') {
      rr(-T * 0.36, -T * 0.22, T * 0.76, T * 0.48, T * 0.04, 'rgba(0,0,0,0.2)');
      rr(-T * 0.4, -T * 0.26, T * 0.76, T * 0.46, T * 0.04, '#6b5440');
      rr(-T * 0.3, -T * 0.2, T * 0.22, T * 0.16, T * 0.02, '#e9e6dc'); rr(T * 0.05, -T * 0.2, T * 0.22, T * 0.14, T * 0.02, '#2d3237');
    } else if (p.k === 'chair') {
      ctx.rotate(p.rot || 0); rr(-T * 0.14, -T * 0.14, T * 0.28, T * 0.28, T * 0.06, '#3d454d'); rr(-T * 0.14, -T * 0.2, T * 0.28, T * 0.08, T * 0.03, '#2b3137');
    } else if (p.k === 'station') {
      rr(-T * 1.1, -T * 0.42, T * 2.3, T * 0.94, T * 0.1, 'rgba(0,0,0,0.22)');
      rr(-T * 1.15, -T * 0.46, T * 2.3, T * 0.9, T * 0.1, '#7d6a56');
      rr(-T * 1.05, -T * 0.36, T * 2.1, T * 0.3, T * 0.06, '#d9d4c6');
      rr(-T * 0.7, -T * 0.32, T * 0.36, T * 0.22, T * 0.03, '#2d3237'); rr(T * 0.2, -T * 0.3, T * 0.3, T * 0.2, T * 0.02, '#ece8dc');
      circle(T * 0.75, -T * 0.2, T * 0.06, '#c0392b');
    } else if (p.k === 'gurney') {
      ctx.rotate(p.rot || 0);
      rr(-T * 0.32, -T * 0.62, T * 0.68, T * 1.28, T * 0.06, 'rgba(0,0,0,0.2)');
      rr(-T * 0.36, -T * 0.66, T * 0.68, T * 1.26, T * 0.06, '#9aa1a8');
      rr(-T * 0.3, -T * 0.6, T * 0.56, T * 1.14, T * 0.05, '#e5e7e3');
      ctx.fillStyle = 'rgba(95,20,18,0.5)'; ctx.beginPath(); ctx.ellipse(T * 0.02, T * 0.1, T * 0.16, T * 0.24, 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (p.k === 'car') {
      // the car someone sleeps in: dull paint, a blanket in the back window, one flat tyre
      ctx.rotate(p.rot || 0);
      rr(-T * 0.95, -T * 0.48, T * 2, T * 1.02, T * 0.24, 'rgba(0,0,0,0.25)');
      for (const [wx, wy] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.42], [0.6, 0.42]]) rr(T * wx - T * 0.18, T * wy, T * 0.36, T * 0.1, T * 0.04, '#1e2023');
      rr(-T * 1, -T * 0.46, T * 2, T * 0.94, T * 0.24, '#5b6b6e');
      rr(-T * 0.45, -T * 0.38, T * 0.95, T * 0.78, T * 0.14, '#3b4547');
      rr(-T * 0.4, -T * 0.33, T * 0.38, T * 0.68, T * 0.08, '#8a5a44');
      rr(T * 0.55, -T * 0.4, T * 0.4, T * 0.82, T * 0.12, '#6a7a7d');
      ctx.fillStyle = 'rgba(120,60,40,0.35)'; ctx.fillRect(-T * 0.9, T * 0.1, T * 0.4, T * 0.1);
    } else if (p.k === 'tarp') {
      rr(-T * 1.05, -T * 0.75, T * 2.2, T * 1.6, T * 0.06, 'rgba(0,0,0,0.25)');
      ctx.fillStyle = '#3f5f7a'; ctx.beginPath(); ctx.moveTo(-T * 1.1, -T * 0.8); ctx.lineTo(T * 1.1, -T * 0.7); ctx.lineTo(T * 1.0, T * 0.8); ctx.lineTo(-T * 1.05, T * 0.75); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = T * 0.05; ctx.beginPath(); ctx.moveTo(-T * 1.08, 0); ctx.lineTo(T * 1.05, T * 0.05); ctx.stroke();
      for (const [cx2, cy2] of [[-1.1, -0.8], [1.1, -0.7], [1, 0.8], [-1.05, 0.75]]) circle(T * cx2, T * cy2, T * 0.06, '#c9b27a');
    } else if (p.k === 'crate') {
      ctx.rotate(p.rot || 0);
      rr(-T * 0.26, -T * 0.22, T * 0.56, T * 0.5, T * 0.04, 'rgba(0,0,0,0.22)');
      rr(-T * 0.3, -T * 0.26, T * 0.56, T * 0.5, T * 0.04, '#7a5a3a');
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = Math.max(1, T * 0.04); ctx.strokeRect(-T * 0.26, -T * 0.22, T * 0.48, T * 0.42); ctx.beginPath(); ctx.moveTo(-T * 0.26, -T * 0.22); ctx.lineTo(T * 0.22, T * 0.2); ctx.stroke();
    } else if (p.k === 'line') {
      ctx.restore(); ctx.save();
      const x2 = x + (p.x2 - p.x) * T, y2 = y + (p.y2 - p.y) * T;
      ctx.strokeStyle = 'rgba(30,30,30,0.6)'; ctx.lineWidth = Math.max(0.8, T * 0.025); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + x2) / 2, (y + y2) / 2 + T * 0.25, x2, y2); ctx.stroke();
      circle(x, y, T * 0.08, '#5a4028'); circle(x2, y2, T * 0.08, '#5a4028');
      const cols = ['#8a8f99', '#a8463a', '#3d5a80', '#c9b27a'];
      for (let i = 1; i <= 4; i++) { const t = i / 5, lx = x + (x2 - x) * t, ly = y + (y2 - y) * t + Math.sin(t * Math.PI) * T * 0.2; ctx.fillStyle = cols[i - 1]; ctx.fillRect(lx - T * 0.12, ly, T * 0.24, T * 0.3); }
    } else if (p.k === 'jerry') {
      rr(-T * 0.14, -T * 0.2, T * 0.3, T * 0.4, T * 0.04, 'rgba(0,0,0,0.2)');
      rr(-T * 0.17, -T * 0.23, T * 0.3, T * 0.4, T * 0.04, '#9a3a2e'); rr(-T * 0.08, -T * 0.3, T * 0.12, T * 0.08, T * 0.02, '#3a3a3a');
    } else if (p.k === 'tyres') {
      for (const [dx2, dy2] of [[0, 0], [0.35, 0.15], [0.1, 0.38]]) { circle(T * dx2 + T * 0.04, T * dy2 + T * 0.05, T * 0.26, 'rgba(0,0,0,0.2)'); circle(T * dx2, T * dy2, T * 0.25, '#232527'); circle(T * dx2, T * dy2, T * 0.11, '#4a4e52'); }
    } else if (p.k === 'log') {
      ctx.rotate(p.rot || 0);
      rr(-T * 0.42, -T * 0.1, T * 0.88, T * 0.26, T * 0.12, 'rgba(0,0,0,0.2)');
      rr(-T * 0.45, -T * 0.13, T * 0.88, T * 0.24, T * 0.12, '#6b4f36'); circle(T * 0.4, -T * 0.01, T * 0.11, '#a07e58');
    } else if (p.k === 'bay') {
      ctx.fillStyle = 'rgba(225,222,200,0.35)'; ctx.fillRect(-T * 0.03, -T * 1, T * 0.06, T * 2);
    } else if (p.k === 'ambulance') {
      rr(-T * 1.15, -T * 0.5, T * 2.4, T * 1.1, T * 0.12, 'rgba(0,0,0,0.25)');
      rr(-T * 1.2, -T * 0.55, T * 2.3, T * 1.05, T * 0.12, '#e6e4dc');
      rr(T * 0.55, -T * 0.5, T * 0.5, T * 0.95, T * 0.08, '#a9c3cf');
      ctx.fillStyle = '#c0392b'; ctx.fillRect(-T * 1.2, -T * 0.08, T * 1.75, T * 0.14);
      ctx.fillRect(-T * 0.55, -T * 0.4, T * 0.12, T * 0.4); ctx.fillRect(-T * 0.69, -T * 0.26, T * 0.4, T * 0.12);
      rr(T * 0.1, -T * 0.6, T * 0.3, T * 0.12, T * 0.04, '#3b6fd1');
    }
    ctx.restore();
  }

  function drawColonist(state, c, x, y, T, now, sel, mv = 0, atkA = 0) {
    const r = T * 0.3;
    if (sel) {
      ctx.strokeStyle = 'rgba(232,176,74,0.35)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#e8b04a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.stroke();
    }
    if (c.asleep) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x + T * 0.05, y + T * 0.08, r * 1.2, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.shirt; ctx.beginPath(); ctx.ellipse(x, y + r * 0.2, r * 1.1, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = Math.max(1, T * 0.035); ctx.stroke();
      ctx.beginPath(); ctx.arc(x - r * 0.75, y, r * 0.5, 0, Math.PI * 2); ctx.fillStyle = c.skin; ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.hair; ctx.beginPath(); ctx.arc(x - r * 0.85, y, r * 0.42, Math.PI * 0.5, Math.PI * 1.5); ctx.fill();
      ctx.fillStyle = '#cfe3ff'; ctx.font = `700 ${Math.max(9, T * 0.32)}px system-ui`; ctx.textAlign = 'center';
      const zt = (now * 0.6) % 1;
      if (c.nolabel) return;
      ctx.globalAlpha = 1 - zt; ctx.fillText('z', x + r * (0.8 + zt * 0.4), y - r * (1 + zt * 1.2)); ctx.globalAlpha = 1;
      return;
    }
    const ang = Math.atan2(c.fy, c.fx);
    const look = CAST_LOOK[c.cast];
    const body = look ? look.body : c.gear.body ? bodyColor(c.gear.body.kind, c.shirt) : c.shirt;
    const p = person(x, y, T, ang, { mv, phase: now * 11 + c.id, atk: atkA, body, skin: c.skin, shoe: '#2b2622', weapon: weaponLook(c.gear.weapon && c.gear.weapon.kind), pack: c.map !== 'camp' ? '#6b5a3e' : null, missing: c.missing });
    // what makes each of them recognisable from above
    if (look) {
      const sa2 = p.sa, ca2 = p.ca, px2 = -sa2, py2 = ca2;
      if (look.mark === 'badge') { circle(x + px2 * r * 0.38 + ca2 * r * 0.25, y + py2 * r * 0.38 + sa2 * r * 0.25, Math.max(1.4, r * 0.13), '#e8c25a'); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(0.8, r * 0.06); ctx.beginPath(); ctx.moveTo(x - px2 * r * 0.6, y - py2 * r * 0.6); ctx.lineTo(x + px2 * r * 0.6, y + py2 * r * 0.6); ctx.stroke(); }
      if (look.mark === 'scrubs') { ctx.strokeStyle = '#e9ecef'; ctx.lineWidth = Math.max(1, r * 0.09); ctx.beginPath(); ctx.moveTo(x - px2 * r * 0.3 + ca2 * r * 0.2, y - py2 * r * 0.3 + sa2 * r * 0.2); ctx.lineTo(x + ca2 * r * 0.55, y + sa2 * r * 0.55); ctx.lineTo(x + px2 * r * 0.3 + ca2 * r * 0.2, y + py2 * r * 0.3 + sa2 * r * 0.2); ctx.stroke(); circle(x + ca2 * r * 0.58, y + sa2 * r * 0.58, Math.max(1.4, r * 0.12), '#e9ecef'); }
      if (look.mark === 'hood') { ctx.fillStyle = shade(look.body, -0.25); ctx.beginPath(); ctx.arc(p.hx - ca2 * r * 0.25, p.hy - sa2 * r * 0.25, r * 0.5, ang + Math.PI - 1.2, ang + Math.PI + 1.2); ctx.fill(); }
      if (look.mark === 'band') { const wx2 = x - px2 * r * 0.78 + ca2 * r * 0.25, wy2 = y - py2 * r * 0.78 + sa2 * r * 0.25; ctx.strokeStyle = '#f2f4f5'; ctx.lineWidth = Math.max(1, r * 0.1); ctx.beginPath(); ctx.arc(wx2, wy2, r * 0.22, 0, Math.PI * 2); ctx.stroke(); }
    }
    // hair / headwear
    const hx = p.hx - p.ca * r * 0.1, hy = p.hy - p.sa * r * 0.1;
    if (look && look.mark === 'helmet' && !c.gear.head) { ctx.beginPath(); ctx.arc(hx, hy, r * 0.54, 0, Math.PI * 2); ctx.fillStyle = '#e9ecef'; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = Math.max(1, T * 0.035); ctx.stroke(); ctx.fillStyle = '#c8553d'; ctx.beginPath(); ctx.arc(hx, hy, r * 0.54, ang - 0.5, ang + 0.5); ctx.lineTo(hx, hy); ctx.fill(); ctx.fillStyle = 'rgba(40,50,60,0.75)'; ctx.beginPath(); ctx.arc(p.hx + p.ca * r * 0.22, p.hy + p.sa * r * 0.22, r * 0.34, ang - 0.9, ang + 0.9); ctx.fill(); }
    else if (look && look.mark === 'hood' && !c.gear.head) { ctx.beginPath(); ctx.arc(hx, hy, r * 0.54, ang + Math.PI - 2.1, ang + Math.PI + 2.1); ctx.fillStyle = look.body; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = Math.max(1, T * 0.035); ctx.stroke(); }
    else
    if (c.gear.head) {
      const k = c.gear.head.kind, col = k === 'helmet' ? '#2f3a48' : k === 'beanie' ? '#a84a3a' : '#3d5a80';
      ctx.beginPath(); ctx.arc(hx, hy, r * 0.5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = Math.max(1, T * 0.035); ctx.stroke();
      circle(hx - r * 0.15, hy - r * 0.18, r * 0.16, shade(col, 0.25));
      if (k === 'cap') { ctx.fillStyle = '#2f4766'; ctx.beginPath(); ctx.arc(p.hx + p.ca * r * 0.42, p.hy + p.sa * r * 0.42, r * 0.28, ang - 1.3, ang + 1.3); ctx.fill(); }
      if (k === 'helmet') { ctx.fillStyle = 'rgba(160,200,230,0.5)'; ctx.beginPath(); ctx.arc(p.hx + p.ca * r * 0.2, p.hy + p.sa * r * 0.2, r * 0.38, ang - 0.9, ang + 0.9); ctx.fill(); }
    } else {
      ctx.fillStyle = c.hair; ctx.beginPath(); ctx.arc(hx, hy, r * 0.52, ang + Math.PI - 1.5 - c.hairStyle * 0.2, ang + Math.PI + 1.5 + c.hairStyle * 0.2); ctx.fill();
      circle(hx - p.ca * r * 0.2 - r * 0.1, hy - p.sa * r * 0.2 - r * 0.12, r * 0.12, shade(c.hair, 0.25));
    }
    // squad dot
    if (c.squad) { const sq = state.squads.find((s2) => s2.id === c.squad); if (sq) circle(x + r * 0.95, y - r * 0.95, Math.max(3, T * 0.08), '#1b2027'); if (sq) circle(x + r * 0.95, y - r * 0.95, Math.max(2.2, T * 0.06), sq.color); }
    // status badges over the head: what is wrong, at a glance
    const now2 = state.tick;
    const badges = [];
    if (c.job && c.job.type === 'flee') badges.push('flee');
    if (c.infected || c.patient) badges.push('bite');
    else if (c.hp < c.maxHp * 0.6 || Object.keys(c.parts || {}).some((k) => c.parts[k] > 8 && !(c.missing || []).includes(k))) badges.push('hurt');
    if (c.illness) badges.push('sick');
    if (c.grief && c.grief.until > now2) badges.push('grief');
    else if (c.mood < 30) badges.push('low');
    if (c.food < 0.2) badges.push('hungry');
    if (badges.length && T >= 14 && (sel || badges.some((k) => k === 'bite' || k === 'flee') || T >= 34)) {
      const br = Math.max(5.5, T * 0.17), gap = br * 2.2, by = y - r * 1.75 - (sel || view0.labels ? T * 0.36 : 0);
      badges.slice(0, 3).forEach((k, i, arr) => badge(k, x + (i - (arr.length - 1) / 2) * gap, by, br, now));
    }
    // health
    if (c.hp < c.maxHp) { const w2 = T * 0.7; ctx.fillStyle = 'rgba(0,0,0,0.6)'; roundRect(x - w2 / 2 - 1, y + r * 1.35 - 1, w2 + 2, 5, 2); ctx.fill(); ctx.fillStyle = c.hp > c.maxHp * 0.5 ? '#7cc47f' : c.hp > c.maxHp * 0.25 ? '#e8b04a' : '#e0675a'; ctx.fillRect(x - w2 / 2, y + r * 1.35, w2 * Math.max(0, c.hp / c.maxHp), 3); }
    if (c.carry) { const col = c.carry.res.wood ? '#8d6a45' : c.carry.res.scrap ? '#a3a8ae' : '#c9a24a'; ctx.fillStyle = shade(col, -0.3); roundRect(x - r * 0.42, y - r * 0.42, r * 0.84, r * 0.84, r * 0.12); ctx.fill(); ctx.fillStyle = col; roundRect(x - r * 0.38, y - r * 0.42, r * 0.76, r * 0.7, r * 0.1); ctx.fill(); }
  }

  function drawZombie(z, x, y, T, now, sel, mv = 0, atkA = 0) {
    const zero = z.kind === 'zero';
    if (zero) {
      T *= 1.45; // patient zero: bigger, in a hospital gown, with a sick red haze
      if (!z.dead) { const g = ctx.createRadialGradient(x, y, 0, x, y, T * 0.9); g.addColorStop(0, 'rgba(200,40,40,0.28)'); g.addColorStop(1, 'rgba(200,40,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, T * 0.9, 0, Math.PI * 2); ctx.fill(); }
    }
    const r = T * 0.3;
    if (z.dead) {
      ctx.fillStyle = 'rgba(75,18,16,0.6)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r * 1.05, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4f5a46'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.9, r * 0.55, 0.4, 0, Math.PI * 2); ctx.fill();
      circle(x + Math.cos(0.4) * r * 0.8, y + Math.sin(0.4) * r * 0.8, r * 0.38, '#8a967a');
      return;
    }
    const ang = Math.atan2(z.fy, z.fx) + Math.sin(now * 2.2 + z.id) * 0.12;
    const body = zero ? '#d9d4c7' : z.kind === 'cop' ? '#33415a' : z.kind === 'turned' ? (z.color || '#6f7d62') : ['#6f7d62', '#6a5f55', '#5d6878', '#7a6a4f'][z.id % 4];
    const p = person(x, y, T, ang, { mv: mv || z.state === 'wander' ? 1 : 0, phase: now * (z.state === 'hunt' ? 7 : 3.5) + z.id, atk: atkA, body, skin: '#8c9479', shoe: '#2e2a26', reach: true });
    // torn clothes and wounds
    ctx.fillStyle = 'rgba(90,25,25,0.55)'; circle(x - p.sa * r * 0.3 + p.ca * r * 0.1, y + p.ca * r * 0.3 + p.sa * r * 0.1, r * 0.14, 'rgba(110,30,30,0.6)');
    circle(p.hx - p.ca * r * 0.15, p.hy - p.sa * r * 0.15, r * 0.3, 'rgba(70,80,60,0.45)');
    // blood down the front, and around the mouth
    circle(x + p.ca * r * 0.35 + p.sa * r * 0.2, y + p.sa * r * 0.35 - p.ca * r * 0.2, r * 0.22, 'rgba(105,22,20,0.65)');
    circle(x + p.ca * r * 0.5, y + p.sa * r * 0.5, r * 0.12, 'rgba(105,22,20,0.55)');
    circle(p.hx + p.ca * r * 0.38, p.hy + p.sa * r * 0.38, r * 0.14, 'rgba(95,18,16,0.75)');
    if (zero) { ctx.strokeStyle = '#9fb7c9'; ctx.lineWidth = Math.max(1, T * 0.03); ctx.beginPath(); ctx.moveTo(x - p.sa * r * 0.6, y + p.ca * r * 0.6); ctx.lineTo(x + p.sa * r * 0.6, y - p.ca * r * 0.6); ctx.stroke(); }
    if (z.kind === 'cop') { ctx.beginPath(); ctx.arc(p.hx - p.ca * r * 0.08, p.hy - p.sa * r * 0.08, r * 0.46, 0, Math.PI * 2); ctx.fillStyle = '#1f2836'; ctx.fill(); }
    if (z.state === 'hunt') { for (const sg of [0.4, -0.4]) circle(p.hx + Math.cos(ang + sg) * r * 0.3, p.hy + Math.sin(ang + sg) * r * 0.3, Math.max(1, r * 0.1), '#ff5a4a'); }
    else { for (const sg of [0.4, -0.4]) circle(p.hx + Math.cos(ang + sg) * r * 0.3, p.hy + Math.sin(ang + sg) * r * 0.3, Math.max(0.8, r * 0.07), '#2a2f25'); }
    if (z.state === 'dormant') { ctx.fillStyle = 'rgba(200,210,190,0.7)'; ctx.font = `${Math.max(8, T * 0.28)}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('…', x, y - r * 1.2); }
    if (z.hp < z.maxHp) { const w2 = T * 0.6; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w2 / 2 - 1, y + r * 1.3 - 1, w2 + 2, 4.5); ctx.fillStyle = '#c75d4c'; ctx.fillRect(x - w2 / 2, y + r * 1.3, w2 * Math.max(0, z.hp / z.maxHp), 2.5); }
    if (sel) { ctx.strokeStyle = '#e0675a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.stroke(); }
  }

  return { resize, draw, addEvents, get size() { return { W, H }; } };
}

// The ground, painted once per map: per-tile colour variation, soft rounded edges where dirt and
// soil meet grass, and small details (tufts, flowers, pebbles, cracks, planks, tiles).
function makeGround(map) {
  const c = document.createElement('canvas');
  c.width = map.w * GPX; c.height = map.h * GPX;
  const g = c.getContext('2d');
  const P = GPX;
  const fl = (x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h ? -1 : map.floor[y * map.w + x]);
  // base tiles
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const f = fl(x, y), v = hashCell(7, x, y);
    g.fillStyle = shade(GROUND_COL[f], (v - 0.5) * 0.04);
    g.fillRect(x * P, y * P, P, P);
  }
  // soft organic edges: dirt and soil spill a little into grass as blobs
  for (const f of [GROUND.dirt, GROUND.soil]) for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (fl(x, y) !== f) continue;
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => fl(x + dx, y + dy) === GROUND.grass);
    if (!edge) continue;
    for (let i = 0; i < 3; i++) {
      const a = hashCell(31 + i, x, y) * Math.PI * 2, d = P * 0.2;
      g.fillStyle = shade(GROUND_COL[f], (hashCell(7, x, y) - 0.5) * 0.04);
      g.beginPath(); g.arc(x * P + P / 2 + Math.cos(a) * d, y * P + P / 2 + Math.sin(a) * d, P * (0.36 + hashCell(34 + i, x, y) * 0.08), 0, Math.PI * 2); g.fill();
    }
  }
  // grass softens back over the hard square corners of dirt
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (fl(x, y) !== GROUND.grass) continue;
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => { const q = fl(x + dx, y + dy); return q === GROUND.dirt || q === GROUND.soil; }).length;
    if (near < 2) continue;
    g.fillStyle = GROUND_COL[GROUND.grass];
    g.beginPath(); g.arc(x * P + P / 2, y * P + P / 2, P * 0.42, 0, Math.PI * 2); g.fill();
  }
  // details
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const f = fl(x, y), X = x * P, Y = y * P, v = hashCell(41, x, y), w = hashCell(42, x, y);
    if (f === GROUND.grass) {
      // darker and lighter patches
      if (v < 0.07) { g.fillStyle = 'rgba(40,70,30,0.07)'; g.beginPath(); g.arc(X + P * w, Y + P * v * 3, P * 0.6, 0, Math.PI * 2); g.fill(); }
      if (v > 0.93) { g.fillStyle = 'rgba(190,220,140,0.05)'; g.beginPath(); g.arc(X + P * w, Y + P * (v - 0.5), P * 0.5, 0, Math.PI * 2); g.fill(); }
      // tufts
      const n = Math.floor(hashCell(43, x, y) * 3);
      for (let i = 0; i < n; i++) {
        const tx = X + P * hashCell(44 + i, x, y), ty = Y + P * hashCell(47 + i, x, y);
        g.strokeStyle = i % 2 ? 'rgba(118,135,88,0.85)' : 'rgba(68,86,52,0.8)'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(tx - 2, ty - 3); g.lineTo(tx, ty + 1); g.lineTo(tx + 2, ty - 3); g.moveTo(tx, ty + 1); g.lineTo(tx, ty - 4); g.stroke();
      }
      if (hashCell(50, x, y) > 0.992) { const fx = X + P * w, fy = Y + P * v; g.fillStyle = hashCell(51, x, y) > 0.5 ? '#cfc8a0' : '#c9cad0'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(fx + Math.cos(i * 2.1) * 2.5, fy + Math.sin(i * 2.1) * 2.5, 1.3, 0, Math.PI * 2); g.fill(); } }
    } else if (f === GROUND.dirt) {
      if (v > 0.55) { g.fillStyle = 'rgba(70,50,30,0.25)'; g.beginPath(); g.arc(X + P * w, Y + P * hashCell(52, x, y), 1.4, 0, Math.PI * 2); g.fill(); }
      if (v > 0.8) { g.fillStyle = 'rgba(210,190,160,0.5)'; g.beginPath(); g.arc(X + P * hashCell(53, x, y), Y + P * w, 1.6, 0, Math.PI * 2); g.fill(); }
      
    } else if (f === GROUND.asphalt) {
      for (let i = 0; i < 4; i++) { g.fillStyle = hashCell(60 + i, x, y) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)'; g.fillRect(X + P * hashCell(64 + i, x, y), Y + P * hashCell(68 + i, x, y), 1.5, 1.5); }
      if (v > 0.9) { g.strokeStyle = 'rgba(20,20,20,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X + P * 0.1, Y + P * w); g.lineTo(X + P * 0.5, Y + P * (w * 0.5 + 0.2)); g.lineTo(X + P * 0.9, Y + P * hashCell(72, x, y)); g.stroke(); }
      if (fl(x, y - 1) !== GROUND.asphalt || fl(x, y + 1) !== GROUND.asphalt) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(X, fl(x, y - 1) !== GROUND.asphalt ? Y : Y + P - 2, P, 2); }
    } else if (f === GROUND.indoor) {
      g.fillStyle = 'rgba(90,60,35,0.14)';
      for (let r = 0; r < 4; r++) { g.fillRect(X, Y + r * P / 4, P, 1); g.fillRect(X + ((r * 7 + x * 5) % 4) * P / 4, Y + r * P / 4, 1, P / 4); }
    } else if (f === GROUND.tile) {
      g.strokeStyle = 'rgba(0,0,0,0.1)'; g.lineWidth = 1; g.strokeRect(X + 0.5, Y + 0.5, P / 2, P / 2); g.strokeRect(X + P / 2 + 0.5, Y + P / 2 + 0.5, P / 2 - 1, P / 2 - 1);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(X + 1, Y + 1, P / 2 - 2, 2);
    } else if (f === GROUND.soil) {
      g.fillStyle = 'rgba(40,25,15,0.25)'; g.fillRect(X, Y + P * 0.15, P, P * 0.14); g.fillRect(X, Y + P * 0.65, P, P * 0.14);
      g.fillStyle = 'rgba(160,120,85,0.25)'; g.fillRect(X, Y + P * 0.3, P, P * 0.06); g.fillRect(X, Y + P * 0.8, P, P * 0.06);
    }
  }
  // grime: stains, litter, old blood and water damage. The world ended a while ago.
  const camp = map.id === 'camp';
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const f = fl(x, y), X = x * P, Y = y * P;
    const a = hashCell(91, x, y), b = hashCell(92, x, y), c2 = hashCell(93, x, y), d = hashCell(94, x, y);
    const hard = f === GROUND.asphalt || f === GROUND.tile || f === GROUND.indoor;
    if (a < 0.07) { g.fillStyle = `rgba(22,18,14,${0.08 + b * 0.1})`; g.beginPath(); g.ellipse(X + P * b, Y + P * c2, P * (0.25 + d * 0.35), P * (0.18 + b * 0.25), d * 3, 0, Math.PI * 2); g.fill(); }
    if (hard && b < 0.06) { // litter: paper, a can, broken glass
      g.save(); g.translate(X + P * c2, Y + P * d); g.rotate(a * 6);
      if (d < 0.5) { g.fillStyle = 'rgba(205,200,186,0.7)'; g.fillRect(-P * 0.12, -P * 0.08, P * 0.24, P * 0.16); g.fillStyle = 'rgba(60,60,60,0.25)'; g.fillRect(-P * 0.08, -P * 0.03, P * 0.16, 1); }
      else if (d < 0.8) { g.fillStyle = 'rgba(150,40,35,0.8)'; g.fillRect(-P * 0.09, -P * 0.05, P * 0.18, P * 0.1); g.fillStyle = 'rgba(200,200,200,0.6)'; g.fillRect(P * 0.06, -P * 0.05, P * 0.03, P * 0.1); }
      else { g.fillStyle = 'rgba(200,225,230,0.55)'; for (let i = 0; i < 4; i++) g.fillRect((hashCell(95 + i, x, y) - 0.5) * P * 0.4, (hashCell(99 + i, x, y) - 0.5) * P * 0.4, 1.5, 1.5); }
      g.restore();
    }
    const bloodP = camp ? 0.004 : hard ? 0.03 : 0.012;
    if (c2 < bloodP) { // an old blood stain, sometimes dragged
      const bx = X + P * a, by = Y + P * b;
      g.fillStyle = 'rgba(88,20,18,0.5)'; g.beginPath(); g.ellipse(bx, by, P * (0.25 + d * 0.25), P * (0.18 + a * 0.2), d * 4, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 6; i++) { const ang = hashCell(110 + i, x, y) * 6.28, rr = P * (0.3 + hashCell(120 + i, x, y) * 0.4); g.beginPath(); g.arc(bx + Math.cos(ang) * rr, by + Math.sin(ang) * rr, 0.8 + hashCell(130 + i, x, y) * 1.4, 0, Math.PI * 2); g.fill(); }
      if (d > 0.6) { g.strokeStyle = 'rgba(80,18,16,0.32)'; g.lineWidth = P * 0.14; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + (a - 0.5) * P * 2.4, by + (b - 0.2) * P * 2.4); g.stroke(); g.lineCap = 'butt'; }
    }
    if ((f === GROUND.tile || f === GROUND.indoor) && d < 0.05) { g.strokeStyle = 'rgba(110,92,58,0.16)'; g.lineWidth = 1.5; g.beginPath(); g.arc(X + P * a, Y + P * b, P * (0.3 + c2 * 0.4), 0, Math.PI * 2); g.stroke(); g.fillStyle = 'rgba(110,92,58,0.07)'; g.fill(); }
    if (f === GROUND.tile && a > 0.92) { g.strokeStyle = 'rgba(30,30,30,0.3)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(X + P * b, Y); g.lineTo(X + P * (b * 0.6 + 0.2), Y + P * 0.5); g.lineTo(X + P * c2, Y + P); g.stroke(); }
  }
  return c;
}

// each of the cast has a look you can pick out from above
const CAST_LOOK = {
  joel: { body: '#2f3a58', mark: 'badge' },
  ines: { body: '#3f8f8a', mark: 'scrubs' },
  rey: { body: '#c8553d', mark: 'helmet' },
  pia: { body: '#d9b23f', mark: 'hood' },
  you: { body: '#6f7a84', mark: 'band' },
};
function bodyColor(kind, shirt) {
  return { hoodie: '#7a5ea7', jacket: '#8a6a3a', overalls: '#3f6aa0', raincoat: '#d9b23f', vest: '#2f3a48', scrapvest: '#7d8288' }[kind] || shirt;
}

export function icon(kind, px = 18) { return ico(kind, px); }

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
  g.fillStyle = CAST_LOOK[c.cast] ? CAST_LOOK[c.cast].body : c.gear.body ? bodyColor(c.gear.body.kind, c.shirt) : c.shirt;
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
