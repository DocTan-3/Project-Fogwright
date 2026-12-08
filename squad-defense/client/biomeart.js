// Hand-drawn (vector) look for the biome structures: the Brood Mouth, pods, spore sacs, fire vents and the
// crash-site ring. Top-down, lit from the north like the terrain. References: a termite mound / antlion pit
// (a funnel lip with a dark throat), amanita caps and puffball spore sacs (a swollen sac with a dotted skin),
// volcanic fumaroles (dark throat, crusted rim, glow). Drawn in screen pixels at `s` pixels per tile.

import { hashCell } from '../src/map.js';

export const BIOME_STRUCTS = new Set(['brood_mouth', 'brood_pod', 'hard_pod', 'spore_sac', 'vent']);
const j = (a, b, c) => hashCell(a, b, c);

function blobPath(g, cx, cy, rx, ry, seed, k = 0.14, n = 22) {
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, rr = 1 + k * (j(seed, i % n, 3) - 0.5) * 2;
    const x = cx + Math.cos(a) * rx * rr, y = cy + Math.sin(a) * ry * rr;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
}

export function drawBiomeStructure(g, sx, sy, s, e, t, extra = {}) {
  const seed = (e.id * 7) | 0, hurt = 1 - e.hp / e.maxHp;
  g.save();
  g.translate(sx, sy);
  if (e.type === 'brood_mouth') {
    const R = 1.5 * s, pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + seed);
    // shadow under the lip, then a raised resin rim
    g.fillStyle = 'rgba(0,0,0,0.35)'; blobPath(g, 4, 6, R * 1.25, R * 1.1, seed, 0.1); g.fill();
    const rim = g.createRadialGradient(0, -R * 0.1, R * 0.5, 0, 0, R * 1.3);
    rim.addColorStop(0, '#2a1114'); rim.addColorStop(0.7, '#6b3a36'); rim.addColorStop(1, '#8a5a50');
    g.fillStyle = rim; blobPath(g, 0, 0, R * 1.22, R * 1.12, seed, 0.12); g.fill();
    g.strokeStyle = '#d8cfb8'; g.lineCap = 'round'; // bone spines around the lip, lit on the north side
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + j(seed, i, 5) * 0.3, r0 = R * 1.05, r1 = R * (1.45 + 0.3 * j(seed, i, 6));
      g.lineWidth = Math.max(3, s * 0.17 * (1 - 0.3 * j(seed, i, 7)));
      g.globalAlpha = 0.65 + 0.35 * Math.max(0, -Math.sin(a));
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.92); g.lineTo(Math.cos(a + 0.05) * r1, Math.sin(a + 0.05) * r1 * 0.92); g.stroke();
    }
    g.globalAlpha = 1;
    const th = g.createRadialGradient(0, R * 0.1, 0, 0, 0, R * 0.9);
    th.addColorStop(0, '#050102'); th.addColorStop(0.75, '#14080a'); th.addColorStop(1, '#3a1a1c');
    g.fillStyle = th; blobPath(g, 0, 0, R * 0.88, R * 0.8, seed + 1, 0.18); g.fill();
    g.fillStyle = `rgba(190,70,60,${0.1 + 0.12 * pulse})`; blobPath(g, 0, R * 0.1, R * 0.45, R * 0.35, seed + 2, 0.2); g.fill();
  } else if (e.type === 'brood_pod' || e.type === 'hard_pod') {
    const R = e.r * s * 1.1, hard = e.type === 'hard_pod';
    g.fillStyle = 'rgba(0,0,0,0.35)'; blobPath(g, 3, 4, R, R * 0.9, seed, 0.1); g.fill();
    const gr = g.createRadialGradient(-R * 0.3, -R * 0.4, R * 0.1, 0, 0, R * 1.1);
    gr.addColorStop(0, hard ? '#a89c86' : '#b8806a'); gr.addColorStop(1, hard ? '#4e463c' : '#5a2a2c');
    g.fillStyle = gr; blobPath(g, 0, 0, R, R * 0.92, seed, 0.1); g.fill();
    g.strokeStyle = hard ? '#2c2822' : '#2a1114'; g.lineWidth = 1.5; g.stroke();
    if (hard) { // overlapping plates
      g.strokeStyle = 'rgba(30,26,20,0.7)'; g.lineWidth = 1.4;
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(i * R * 0.45, R * 0.35, R * 0.55, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
      g.beginPath(); g.arc(0, -R * 0.25, R * 0.5, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    } else { // veins and a wet highlight
      g.strokeStyle = 'rgba(90,30,36,0.7)'; g.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) { const a = j(seed, i, 9) * 6.28; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a + 0.8) * R * 0.5, Math.sin(a + 0.8) * R * 0.5, Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.85); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,240,220,0.35)'; g.beginPath(); g.ellipse(-R * 0.3, -R * 0.4, R * 0.28, R * 0.16, -0.5, 0, 7); g.fill();
  } else if (e.type === 'spore_sac') {
    const R = e.r * s * 1.25, bob = 1 + 0.05 * Math.sin(t * 2 + seed);
    g.fillStyle = 'rgba(0,0,0,0.3)'; blobPath(g, 3, 4, R, R * 0.9, seed, 0.1); g.fill();
    g.fillStyle = `rgba(190,230,150,${0.1 + 0.07 * Math.sin(t * 1.5 + seed)})`; g.beginPath(); g.arc(0, 0, R * 1.9, 0, 7); g.fill(); // spore haze
    const gr = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.1);
    gr.addColorStop(0, '#d8f0a0'); gr.addColorStop(0.6, '#86b048'); gr.addColorStop(1, '#3d5a22');
    g.fillStyle = gr; blobPath(g, 0, 0, R * bob, R * 0.92 * bob, seed, 0.08); g.fill();
    g.strokeStyle = '#2a3d16'; g.lineWidth = 1.3; g.stroke();
    g.fillStyle = 'rgba(60,90,30,0.55)';
    for (let i = 0; i < 9; i++) { const a = j(seed, i, 2) * 6.28, d = 0.65 * R * Math.sqrt(j(seed, i, 4)); g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, R * (0.07 + 0.07 * j(seed, i, 8)), 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,230,0.4)'; g.beginPath(); g.ellipse(-R * 0.3, -R * 0.4, R * 0.25, R * 0.14, -0.5, 0, 7); g.fill();
  } else if (e.type === 'vent') {
    const R = 1.2 * s, warn = extra.warn, jet = extra.jet;
    g.fillStyle = 'rgba(0,0,0,0.4)'; blobPath(g, 3, 5, R * 1.15, R * 1.05, seed, 0.1); g.fill();
    const rim = g.createRadialGradient(0, -R * 0.1, R * 0.4, 0, 0, R * 1.2);
    rim.addColorStop(0, '#14110f'); rim.addColorStop(0.75, '#463d36'); rim.addColorStop(1, '#6a5c50');
    g.fillStyle = rim; blobPath(g, 0, 0, R * 1.12, R * 1.02, seed, 0.14); g.fill();
    g.strokeStyle = '#1a1612'; g.lineWidth = 2; g.stroke();
    const glow = jet ? 1 : warn ? 0.55 + 0.4 * Math.sin(t * 14) : 0.25 + 0.1 * Math.sin(t * 2 + seed);
    const th = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.8);
    th.addColorStop(0, `rgba(255,${jet ? 230 : 170},80,${Math.min(1, glow + 0.2)})`); th.addColorStop(0.5, `rgba(255,110,30,${glow})`); th.addColorStop(1, '#14090a');
    g.fillStyle = th; blobPath(g, 0, 0, R * 0.8, R * 0.72, seed + 1, 0.16); g.fill();
    if (jet) { g.fillStyle = 'rgba(255,150,50,0.28)'; g.beginPath(); g.arc(0, 0, extra.jetR * s, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,220,140,0.7)'; g.lineWidth = 3; g.stroke(); }
    else if (warn) { g.strokeStyle = `rgba(255,150,50,${0.4 + 0.3 * Math.sin(t * 14)})`; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.arc(0, 0, extra.jetR * s, 0, 7); g.stroke(); g.setLineDash([]); }
  }
  g.restore();
}

// ---- ground ---------------------------------------------------------------------------------
// target ground colour (at mid brightness) and how strongly it replaces the Dustlands tone
export const BIOME_TINT = {
  dust: { c: [112, 88, 70], s: 0 },
  hive: { c: [112, 52, 56], s: 0.82 },
  marsh: { c: [72, 112, 96], s: 0.78 },
  ash: { c: [150, 148, 140], s: 0.85 },
  rift: { c: [62, 54, 50], s: 0.9 },
};

// per-tile ground detail for a biome (drawn over the tinted ground, in tile units)
export function drawBiomeTile(g, map, x, y, biome, jit) {
  if (map.mud && map.mud[y * map.w + x]) { // mud pool: a dark wet patch with a lighter rim
    const cx = x + 0.5, cy = y + 0.5;
    g.fillStyle = 'rgba(18,34,30,0.62)'; g.beginPath(); g.ellipse(cx, cy, 0.62, 0.55, jit(201, x, y) * 3, 0, 7); g.fill();
    g.strokeStyle = 'rgba(140,175,150,0.22)'; g.lineWidth = 0.05; g.beginPath(); g.ellipse(cx, cy - 0.03, 0.58, 0.5, jit(201, x, y) * 3, 3.6, 5.6); g.stroke();
    return;
  }
  if (biome === 'hive') {
    if (jit(210, x, y) < 0.09) { // a resin ridge: dark groove with a lit lip on the north side
      const qx = x + jit(211, x, y), qy = y + jit(212, x, y), a = jit(213, x, y) * 3.14, l = 0.7 + 0.8 * jit(214, x, y);
      const ex = qx + Math.cos(a) * l, ey = qy + Math.sin(a) * l, mx = (qx + ex) / 2 + Math.sin(a) * 0.25, my = (qy + ey) / 2 - Math.cos(a) * 0.25;
      g.lineCap = 'round'; g.strokeStyle = 'rgba(25,8,10,0.55)'; g.lineWidth = 0.2; g.beginPath(); g.moveTo(qx, qy); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      g.strokeStyle = 'rgba(190,120,105,0.45)'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(qx, qy - 0.1); g.quadraticCurveTo(mx, my - 0.1, ex, ey - 0.1); g.stroke();
    }
    if (jit(215, x, y) < 0.02) { // an egg cluster
      const qx = x + jit(216, x, y), qy = y + jit(217, x, y);
      for (let i = 0; i < 4; i++) { const ex = qx + (jit(218 + i, x, y) - 0.5) * 0.45, ey = qy + (jit(222 + i, x, y) - 0.5) * 0.4; g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(ex + 0.04, ey + 0.05, 0.11, 0.09, 0, 0, 7); g.fill(); g.fillStyle = '#c9b89a'; g.beginPath(); g.ellipse(ex, ey, 0.1, 0.085, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,250,235,0.55)'; g.beginPath(); g.arc(ex - 0.03, ey - 0.03, 0.03, 0, 7); g.fill(); }
    }
  } else if (biome === 'marsh') {
    if (jit(230, x, y) < 0.06) { // small caps and moss
      const qx = x + jit(231, x, y), qy = y + jit(232, x, y), r = 0.09 + 0.08 * jit(233, x, y);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(qx + 0.04, qy + 0.05, r, r * 0.8, 0, 0, 7); g.fill();
      g.fillStyle = jit(234, x, y) < 0.5 ? '#7a4a80' : '#c9d27a'; g.beginPath(); g.ellipse(qx, qy, r, r * 0.85, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(qx - r * 0.3, qy - r * 0.3, r * 0.3, 0, 7); g.fill();
    }
  } else if (biome === 'ash') {
    if (jit(240, x, y) < 0.09) { // crust cracks (polygon ground) and wind streaks
      g.strokeStyle = 'rgba(50,48,42,0.38)'; g.lineWidth = 0.03; g.lineCap = 'round'; g.beginPath();
      let px = x + jit(241, x, y), py = y + jit(242, x, y); g.moveTo(px, py);
      for (let i = 0; i < 3; i++) { px += (jit(243 + i, x, y) - 0.35) * 0.6; py += (jit(247 + i, x, y) - 0.5) * 0.6; g.lineTo(px, py); }
      g.stroke();
    }
    if (jit(250, x, y) < 0.04) { const qx = x + jit(251, x, y), qy = y + jit(252, x, y); g.strokeStyle = 'rgba(235,232,222,0.2)'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx + 0.9, qy + 0.1); g.stroke(); }
  } else if (biome === 'rift') {
    if (jit(260, x, y) < 0.018) { // a glowing crack (light only): a long wandering line, sometimes forked
      let px = x + jit(261, x, y), py = y + jit(262, x, y), a = jit(269, x, y) * 6.28; const pts = [[px, py]];
      for (let i = 0; i < 7; i++) { a += (jit(263 + (i % 4), x + i, y) - 0.5) * 0.9; px += Math.cos(a) * 0.55; py += Math.sin(a) * 0.55; pts.push([px, py]); }
      const path = (arr) => { g.beginPath(); arr.forEach(([qx, qy], i) => (i ? g.lineTo(qx, qy) : g.moveTo(qx, qy))); g.stroke(); };
      g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,110,30,0.28)'; g.lineWidth = 0.2; path(pts); g.strokeStyle = '#ff9a3a'; g.lineWidth = 0.045; path(pts);
      const f = pts.slice(3); f.push([f[f.length - 1][0] + Math.cos(a + 1) * 0.6, f[f.length - 1][1] + Math.sin(a + 1) * 0.6]); g.lineWidth = 0.03; path(f);
    }
  }
}

// stains under set pieces and spawners (scorch, goo, crater lip), drawn per chunk
export function drawBiomeStains(g, map, tx0, ty0, tw, th) {
  const inChunk = (q, r) => q.x > tx0 - r && q.x < tx0 + tw + r && q.y > ty0 - r && q.y < ty0 + th + r;
  const glow = (x, y, r, c0, c1) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  for (const q of map.spawners || []) {
    if (!inChunk(q, 6)) continue;
    if (q.type === 'brood_mouth') glow(q.x, q.y, 5.5, 'rgba(20,6,8,0.75)', 'rgba(20,6,8,0)');
    else if (q.type === 'vent') glow(q.x, q.y, 3.4, 'rgba(10,8,6,0.8)', 'rgba(10,8,6,0)');
    else if (q.type === 'spore_sac') glow(q.x, q.y, 2.6, 'rgba(30,50,20,0.55)', 'rgba(30,50,20,0)');
    else glow(q.x, q.y, 2.2, 'rgba(25,8,10,0.5)', 'rgba(25,8,10,0)');
  }
  for (const s of map.salvage || []) { // crash site: a long scorch trail and plates
    if (!inChunk(s, 12)) continue;
    g.save(); g.translate(s.x, s.y - 2); g.rotate(-0.3); g.fillStyle = 'rgba(30,26,22,0.4)'; g.beginPath(); g.ellipse(-4, 0, 9, 2.4, 0, 0, 7); g.fill(); g.restore();
    // a tail fin and an engine ring lying beside the hull (decor; you can walk over them)
    g.save(); g.translate(s.x + 4.2, s.y - 3.2); g.rotate(0.5);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.moveTo(0.2, 0.3); g.lineTo(3.2, 0.9); g.lineTo(2.2, 2.0); g.lineTo(-0.3, 1.2); g.fill();
    g.fillStyle = '#4b5560'; g.strokeStyle = '#1d242b'; g.lineWidth = 0.06; g.beginPath(); g.moveTo(0, 0); g.lineTo(3, 0.6); g.lineTo(2.1, 1.7); g.lineTo(-0.4, 0.9); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#8b97a3'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0.5 + i * 0.6, 0.45 + i * 0.12, 0.05, 0, 7); g.fill(); }
    g.fillStyle = '#c9d6e0'; g.globalAlpha = 0.5; g.fillRect(0.1, 0.1, 2.6, 0.12); g.globalAlpha = 1; g.restore();
    g.save(); g.translate(s.x - 4.8, s.y + 2.2); g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(0.12, 0.18, 1.1, 0.95, 0, 0, 7); g.fill();
    g.fillStyle = '#3a424b'; g.strokeStyle = '#161b20'; g.lineWidth = 0.07; g.beginPath(); g.ellipse(0, 0, 1.05, 0.9, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#14100e'; g.beginPath(); g.ellipse(0, 0, 0.62, 0.52, 0, 0, 7); g.fill(); g.strokeStyle = '#8b97a3'; g.lineWidth = 0.04; g.beginPath(); g.ellipse(0, 0, 0.8, 0.7, 0, 3.6, 5.5); g.stroke(); g.restore();
    for (let i = 0; i < 7; i++) { // scattered plates and crates
      const a = i * 2.4, d = 2.5 + 3.2 * hashCell(77, i, Math.floor(s.x)), px = s.x + Math.cos(a) * d, py = s.y - 1.5 + Math.sin(a) * d * 0.7;
      g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-0.28, -0.2, 0.62, 0.45);
      g.fillStyle = i % 3 ? '#4b5560' : '#7b6a4a'; g.fillRect(-0.3, -0.22, 0.6, 0.44); g.strokeStyle = '#1d242b'; g.lineWidth = 0.04; g.strokeRect(-0.3, -0.22, 0.6, 0.44); g.restore();
    }
  }
}

// giant caps of the Fungal Marsh grove (solid, drawn over the cap tiles)
export function drawCaps(g, map, tx0, ty0, tw, th) {
  for (const c of map.caps || []) {
    if (c.x < tx0 - 2 || c.x > tx0 + tw + 2 || c.y < ty0 - 2 || c.y > ty0 + th + 2) continue;
    const R = 1.05, seed = Math.floor(c.x * 3 + c.y * 7);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(c.x + 0.14, c.y + 0.2, R, R * 0.92, 0, 0, 7); g.fill();
    const gr = g.createRadialGradient(c.x - 0.3, c.y - 0.35, 0.1, c.x, c.y, R * 1.05);
    gr.addColorStop(0, '#a066a8'); gr.addColorStop(0.65, '#6a3f6f'); gr.addColorStop(1, '#3a2040');
    g.fillStyle = gr; g.beginPath(); g.ellipse(c.x, c.y, R, R * 0.92, 0, 0, 7); g.fill();
    g.strokeStyle = '#2a1630'; g.lineWidth = 0.06; g.stroke();
    g.strokeStyle = 'rgba(235,205,240,0.5)'; g.lineWidth = 0.035;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.beginPath(); g.moveTo(c.x + Math.cos(a) * 0.25, c.y + Math.sin(a) * 0.22); g.lineTo(c.x + Math.cos(a) * R * 0.92, c.y + Math.sin(a) * R * 0.85); g.stroke(); }
    g.fillStyle = '#e8d0ee'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(c.x + Math.cos(seed + i * 1.1) * R * 0.55, c.y + Math.sin(seed + i * 1.1) * R * 0.5, 0.06, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(c.x - 0.3, c.y - 0.4, 0.28, 0.14, -0.5, 0, 7); g.fill();
  }
}

// ---- corner ledges ------------------------------------------------------------------------------------
// Where a ledge turns sharply the generator marks a corner (map.corners). An outer corner (a plateau corner
// sticking out) gets a stone buttress that catches the light on its north-west side; an inner corner (a notch)
// gets a dark gusset in the angle and a fan of fallen rocks at the foot. Light and shadow are neutral
// transparencies over the tinted ground, so they suit every biome. Cliff and collision are unchanged.
export function drawCorners(g, map, tx0, ty0, tw, th, lit) {
  for (const c of map.corners || []) {
    if (c.x < tx0 - 2 || c.x > tx0 + tw + 2 || c.y < ty0 - 2 || c.y > ty0 + th + 2) continue;
    const seed = Math.floor(c.x * 5 + c.y * 11), nx = -c.dy, ny = c.dx; // d = toward the high side, n = along the ledge
    if (c.kind === 'outer') {
            // a rock spur: the cliff face thickens into a buttress at the corner and runs out onto the low ground,
      // tapering, dark body with a lit north edge and strata lines across it, same palette as the cliff itself
      const P = (a, t) => [c.x + c.dx * a + nx * t, c.y + c.dy * a + ny * t];
      const poly = [P(0.55, -0.62), P(0.55, 0.62), P(-0.3, 0.55), P(-1.15, 0.18), P(-1.3, -0.1), P(-1.1, -0.3), P(-0.3, -0.55)];
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); poly.forEach(([X, Y], i) => (i ? g.lineTo(X + 0.12, Y + 0.22) : g.moveTo(X + 0.12, Y + 0.22))); g.closePath(); g.fill();
      const A = P(0.55, 0), B = P(-1.3, 0), gr = g.createLinearGradient(A[0], A[1], B[0], B[1]);
      gr.addColorStop(0, lit[Math.min(3, c.lvl)]); gr.addColorStop(0.3, '#5a4738'); gr.addColorStop(1, '#2a1f18');
      g.fillStyle = gr; g.beginPath(); poly.forEach(([X, Y], i) => (i ? g.lineTo(X, Y) : g.moveTo(X, Y))); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(20,12,8,0.85)'; g.lineWidth = 0.05; g.lineJoin = 'round'; g.stroke();
      g.strokeStyle = 'rgba(20,12,8,0.45)'; g.lineWidth = 0.03; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) { const a0 = 0.25 - i * 0.4, w0 = 0.5 - i * 0.1, [X0, Y0] = P(a0, -w0), [X1, Y1] = P(a0 - 0.05, w0); g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X1, Y1); g.stroke(); }
    } else {
      const qx = c.x + c.dx * 0.25, qy = c.y + c.dy * 0.25;
      const gr = g.createRadialGradient(qx, qy, 0.05, qx, qy, 1.25);
      gr.addColorStop(0, 'rgba(8,4,2,0.62)'); gr.addColorStop(1, 'rgba(8,4,2,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(qx, qy, 1.25, 0, 7); g.fill();
      for (let i = 0; i < 6; i++) { // fallen rocks fanned out at the foot
        const t = (i - 2.5) * 0.36, d = 0.8 + 0.5 * j(seed, i, 2), rx = c.x - c.dx * d + nx * t * 1.1, ry = c.y - c.dy * d + ny * t * 1.1, r = 0.07 + 0.09 * j(seed, i, 3);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(rx + 0.04, ry + 0.06, r, r * 0.8, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(120,100,84,0.85)'; g.beginPath(); g.ellipse(rx, ry, r, r * 0.8, j(seed, i, 4) * 3, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,240,215,0.3)'; g.beginPath(); g.arc(rx - r * 0.3, ry - r * 0.3, r * 0.35, 0, 7); g.fill();
      }
    }
  }
}
