// Prop art: draws map.props (src/props.js) into a terrain chunk, in tile units, light from the north-west like the
// rest of the terrain. Props are baked into the chunk canvas, so they cost nothing per frame.
//
// References (named per the art rule; names and shapes are our own):
//  - mound:    cathedral termite mounds, a tall fluted clay spire with ridged flanks and vent holes near the top
//  - spire:    a resin-and-chitin column, glossy and spiralled, with drips at the foot (hive structure)
//  - carapace: the cast-off head shell of something large, split open, mandibles still attached
//  - rib:      the rib arch of a big skeleton lying half sunk in the ground
//  - husk:     a cicada exuvia: an amber shell split along the back, legs curled up
//  - burrow:   an excavated entrance with a collar of spoil, scuffed around the lip
//  - pit:      an antlion funnel: a cone of loose soil, steep at the rim, dark at the point
//  - trail:    the furrow of something heavy: a dark groove between two spoil ridges, with claw scrapes
// To add a faction, add its kinds to ART below; unknown kinds draw nothing.

import { hashCell } from '../src/map.js';

const CT = 12; // must match terrain.js
const idx = new WeakMap(); // map -> Map(chunk key -> props touching that chunk)

function indexOf(map) {
  let m = idx.get(map);
  if (m) return m;
  m = new Map();
  const add = (cx, cy, p) => { const k = cx + ',' + cy; let a = m.get(k); if (!a) m.set(k, a = []); if (a[a.length - 1] !== p) a.push(p); };
  for (const p of map.props || []) {
    const r = p.k === 'trail' ? 0 : 5;
    let x0 = p.x - r, x1 = p.x + r, y0 = p.y - r, y1 = p.y + r;
    if (p.pts) for (const [x, y] of p.pts) { x0 = Math.min(x0, x - 1); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y - 1); y1 = Math.max(y1, y + 1); }
    for (let cy = Math.max(0, Math.floor(y0 / CT)); cy <= Math.floor(y1 / CT); cy++) for (let cx = Math.max(0, Math.floor(x0 / CT)); cx <= Math.floor(x1 / CT); cx++) add(cx, cy, p);
  }
  idx.set(map, m);
  return m;
}

const J = (p, i) => hashCell(p.v + 101 * i, i * 7 + 3, p.v | 0); // 0..1, stable per prop
const shadowEll = (g, x, y, rx, ry, rot = 0, a = 0.32) => { g.fillStyle = `rgba(0,0,0,${a})`; g.beginPath(); g.ellipse(x + 0.13, y + 0.2, rx, ry, rot, 0, 7); g.fill(); };
const lit = (g, x, y, r0, r1, c0, c1, c2) => { const gr = g.createRadialGradient(x - r1 * 0.3, y - r1 * 0.35, r0, x, y, r1); gr.addColorStop(0, c0); gr.addColorStop(0.6, c1); gr.addColorStop(1, c2); return gr; };

const ART = {
  // ---- solid ----
  mound(g, p) {
    const fw = p.solid ? Math.max(p.solid[2], p.solid[3]) : 1, R = fw * 0.5 * 1.04 + 0.12;
    const { x, y } = p;
    // a tall thing: a long shadow thrown to the south-east
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.moveTo(x - R * 0.7, y + R * 0.3); g.lineTo(x + R * 0.5, y - R * 0.6); g.lineTo(x + R * 1.9, y + R * 0.9); g.lineTo(x + R * 0.6, y + R * 1.25); g.closePath(); g.fill();
    shadowEll(g, x, y, R * 1.02, R * 0.96, 0, 0.36);
    // base skirt: spoil spilling out at the foot
    g.fillStyle = '#5d4331'; g.beginPath();
    const n = 18;
    for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283, rr = R * (0.97 + 0.07 * J(p, i % 9)); const lobe = 1 + 0.07 * Math.sin(a * 5 + p.v) + 0.04 * Math.sin(a * 9); const px = x + Math.cos(a) * rr * lobe, py = y + Math.sin(a) * rr * 0.96 * lobe; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath(); g.fill();
    g.fillStyle = lit(g, x, y, 0.05, R, '#d2a878', '#a47a52', '#4e3828'); g.beginPath(); g.arc(x, y, R * 0.9, 0, 7); g.fill();
    // fluted ridges: curved ribs running from the crown to the foot
    const ribs = 10 + Math.round(fw * 3);
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * 6.283 + J(p, 20 + i) * 0.2, sw = 0.22;
      g.strokeStyle = 'rgba(40,24,14,0.55)'; g.lineWidth = R * 0.05; g.lineCap = 'round'; g.beginPath();
      g.moveTo(x + Math.cos(a) * R * 0.18, y + Math.sin(a) * R * 0.18);
      g.quadraticCurveTo(x + Math.cos(a + sw) * R * 0.6, y + Math.sin(a + sw) * R * 0.6, x + Math.cos(a + sw * 0.5) * R * 0.9, y + Math.sin(a + sw * 0.5) * R * 0.9); g.stroke();
      const lx = Math.cos(a + 1.5708), ly = Math.sin(a + 1.5708), facing = -(Math.cos(a) * 0.6 + Math.sin(a) * 0.8); // lit on the north-west flank
      if (facing > 0) { g.strokeStyle = `rgba(255,230,190,${0.32 * facing})`; g.lineWidth = R * 0.03; g.beginPath(); g.moveTo(x + Math.cos(a) * R * 0.2 - lx * R * 0.025, y + Math.sin(a) * R * 0.2 - ly * R * 0.025); g.quadraticCurveTo(x + Math.cos(a + sw) * R * 0.6 - lx * R * 0.025, y + Math.sin(a + sw) * R * 0.6 - ly * R * 0.025, x + Math.cos(a + sw * 0.5) * R * 0.88, y + Math.sin(a + sw * 0.5) * R * 0.88); g.stroke(); }
    }
    // crown: a dark vent and a lit lip
    g.fillStyle = 'rgba(20,10,6,0.85)'; g.beginPath(); g.ellipse(x - R * 0.02, y - R * 0.02, R * 0.16, R * 0.13, 0.4, 0, 7); g.fill();
    g.strokeStyle = 'rgba(240,205,160,0.6)'; g.lineWidth = R * 0.03; g.beginPath(); g.ellipse(x - R * 0.02, y - R * 0.02, R * 0.19, R * 0.16, 0.4, 3.5, 5.6); g.stroke();
    // side vent holes
    for (let i = 0; i < 3 + (fw > 2 ? 3 : 0); i++) { const a = J(p, 40 + i) * 6.283, d = R * (0.35 + 0.35 * J(p, 50 + i)); g.fillStyle = 'rgba(25,12,8,0.7)'; g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, R * 0.05, R * 0.04, a, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(30,18,10,0.9)'; g.lineWidth = 0.05; g.beginPath(); g.arc(x, y, R * 0.9, 0, 7); g.stroke();
  },
  spire(g, p) {
    const s = p.s, big = p.solid && p.solid[2] > 1, R = (big ? 0.98 : 0.52) * Math.min(1.2, s);
    const { x, y } = p;
    shadowEll(g, x, y, R * 1.05, R, 0, 0.36);
    // spilled resin at the foot
    g.fillStyle = '#3a1a1c'; g.beginPath();
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * 6.283, rr = R * (1.02 + 0.2 * J(p, i % 6)); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath(); g.fill();
    g.fillStyle = lit(g, x, y, 0.02, R, '#e0a090', '#8a3f40', '#2d1214'); g.beginPath(); g.arc(x, y, R * 0.92, 0, 7); g.fill();
    // spiral ridges climbing the column
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = 'rgba(30,8,10,0.55)'; g.lineWidth = R * 0.07; g.beginPath();
      for (let t = 0; t <= 1; t += 0.1) { const a = i * 1.571 + t * 2.4 + p.a, rr = R * (0.9 - 0.75 * t); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; t ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
    }
    g.fillStyle = 'rgba(255,225,210,0.55)'; g.beginPath(); g.ellipse(x - R * 0.28, y - R * 0.33, R * 0.2, R * 0.1, -0.7, 0, 7); g.fill();
    g.fillStyle = '#1c0a0c'; g.beginPath(); g.arc(x, y, R * 0.07, 0, 7); g.fill();
    g.strokeStyle = 'rgba(20,6,8,0.9)'; g.lineWidth = 0.05; g.beginPath(); g.arc(x, y, R * 0.92, 0, 7); g.stroke();
  },
  carapace(g, p) {
    const { x, y } = p, a = p.a, ca = Math.cos(a), sa = Math.sin(a), R = 1.12;
    const P = (u, v) => [x + ca * u - sa * v, y + sa * u + ca * v];
    shadowEll(g, x, y, R * 1.05, R * 0.95, 0, 0.38);
    // the head shell: a long dome, split along the middle
    const dome = (c0, c1, c2, sc) => { g.fillStyle = lit(g, x, y, 0.05, R, c0, c1, c2); g.beginPath(); for (let i = 0; i <= 24; i++) { const t = (i / 24) * 6.283, u = Math.cos(t) * R * 1.05 * sc, v = Math.sin(t) * R * 0.78 * sc * (1 - 0.15 * Math.cos(t)); const [px, py] = P(u, v); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.fill(); };
    dome('#d9c08a', '#9b7d4c', '#3f2f1d', 1);
    g.strokeStyle = 'rgba(25,16,8,0.9)'; g.lineWidth = 0.06; g.stroke();
    // plate seams
    g.strokeStyle = 'rgba(30,20,10,0.6)'; g.lineWidth = 0.04;
    for (const u of [-0.55, -0.1, 0.4]) { const [x0, y0] = P(u, -0.62 * Math.sqrt(1 - (u / 1.1) ** 2)), [x1, y1] = P(u, 0.62 * Math.sqrt(1 - (u / 1.1) ** 2)); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(...P(u + 0.12, 0), x1, y1); g.stroke(); }
    // the split: a dark gap down the back where the beast crawled out
    g.fillStyle = '#1a0f09'; g.beginPath(); { const pts = [[-0.9, 0.02], [-0.3, -0.13], [0.5, -0.1], [0.95, 0.03], [0.4, 0.14], [-0.35, 0.12]]; pts.forEach(([u, v], i) => { const [px, py] = P(u, v); i ? g.lineTo(px, py) : g.moveTo(px, py); }); } g.closePath(); g.fill();
    // mandibles curling off the front: two hooks, mirrored across the shell's axis
    g.lineCap = 'round';
    for (const sd of [-1, 1]) {
      const a0 = P(0.95, sd * 0.22), c0 = P(1.7, sd * 0.7), e0 = P(1.95, sd * 0.1);
      for (const [col, wd] of [['#6b5230', 0.17], ['#d6bd88', 0.06]]) { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(a0[0], a0[1]); g.quadraticCurveTo(c0[0], c0[1], e0[0], e0[1]); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,240,205,0.4)'; g.beginPath(); { const [px, py] = P(-0.2, -0.5); g.ellipse(px, py, 0.4, 0.12, a, 0, 7); } g.fill();
  },
  // a faceted rock peak: lit north-west face, dark south-east face, a bright crest line between them
  crag(g, p) {
    const { x, y } = p, s = p.s, a = p.a;
    const pt = (ang, rr) => [x + Math.cos(ang) * rr, y + Math.sin(ang) * rr * 0.85];
    const rim = []; for (let i = 0; i < 6; i++) rim.push(pt(a + i * 1.047 + (J(p, i) - 0.5) * 0.4, s * (0.62 + 0.3 * J(p, 8 + i))));
    const ax = x - 0.06 * s, ay = y - 0.16 * s; // apex, nudged north
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); rim.forEach(([px, py], i) => (i ? g.lineTo(px + 0.14, py + 0.22) : g.moveTo(px + 0.14, py + 0.22))); g.closePath(); g.fill();
    for (let i = 0; i < 6; i++) {
      const [x0, y0] = rim[i], [x1, y1] = rim[(i + 1) % 6], mx = (x0 + x1) / 2 - x, my = (y0 + y1) / 2 - y, facing = -(mx * 0.6 + my * 0.8) / Math.hypot(mx, my); // + toward the light
      const t = 0.5 + 0.5 * facing, c = (a0, b0) => Math.round(a0 + (b0 - a0) * t);
      g.fillStyle = `rgb(${c(46, 142)},${c(36, 124)},${c(30, 108)})`;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(x0, y0); g.lineTo(x1, y1); g.closePath(); g.fill();
      g.strokeStyle = `rgba(20,14,10,${0.55 - 0.2 * t})`; g.lineWidth = 0.035; g.stroke();
      if (facing > 0.35) { g.strokeStyle = 'rgba(255,240,215,0.28)'; g.lineWidth = 0.03; g.beginPath(); g.moveTo(ax, ay); g.lineTo(x0, y0); g.stroke(); }
    }
  },
  // ---- decor ----
  rib(g, p) {
    const { x, y } = p, s = p.s, a = p.a, ca = Math.cos(a), sa = Math.sin(a), L = 1.35 * s;
    const P = (u, v) => [x + ca * u - sa * v, y + sa * u + ca * v];
    const [x0, y0] = P(-L, 0), [x1, y1] = P(L, 0), [cx, cy] = P(0, -0.85 * s);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.3 * s; g.beginPath(); g.moveTo(x0 + 0.1, y0 + 0.16); g.quadraticCurveTo(cx + 0.1, cy + 0.16, x1 + 0.1, y1 + 0.16); g.stroke();
    g.strokeStyle = '#8f7a56'; g.lineWidth = 0.27 * s; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
    g.strokeStyle = '#d8c79c'; g.lineWidth = 0.17 * s; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy - 0.04, x1, y1); g.stroke();
    g.strokeStyle = 'rgba(255,250,225,0.55)'; g.lineWidth = 0.05 * s; g.beginPath(); g.moveTo(x0, y0 - 0.03); g.quadraticCurveTo(cx, cy - 0.1, x1, y1 - 0.03); g.stroke();
    // knobbed end where it met the spine
    g.fillStyle = '#e4d6ae'; g.strokeStyle = '#6e5b3a'; g.lineWidth = 0.04; g.beginPath(); g.arc(x0, y0, 0.19 * s, 0, 7); g.fill(); g.stroke();
  },
  bones(g, p) {
    const { x, y } = p, s = p.s;
    const bone = (bx, by, ang, len, w) => {
      const c = Math.cos(ang), sn = Math.sin(ang), hx = c * len / 2, hy = sn * len / 2;
      g.lineCap = 'round'; g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = w; g.beginPath(); g.moveTo(bx - hx + 0.06, by - hy + 0.1); g.lineTo(bx + hx + 0.06, by + hy + 0.1); g.stroke();
      g.strokeStyle = '#9d8a62'; g.lineWidth = w; g.beginPath(); g.moveTo(bx - hx, by - hy); g.lineTo(bx + hx, by + hy); g.stroke();
      g.strokeStyle = '#ddcfa6'; g.lineWidth = w * 0.55; g.beginPath(); g.moveTo(bx - hx, by - hy - w * 0.1); g.lineTo(bx + hx, by + hy - w * 0.1); g.stroke();
      for (const sg of [-1, 1]) { g.fillStyle = '#e6d8b0'; g.strokeStyle = '#6e5b3a'; g.lineWidth = 0.03; g.beginPath(); g.arc(bx + hx * sg, by + hy * sg, w * 0.8, 0, 7); g.fill(); g.stroke(); }
    };
    bone(x, y, p.a, 1.1 * s, 0.1 * s); bone(x + 0.6 * s, y + 0.35 * s, p.a + 1.1 + J(p, 3) * 0.6, 0.8 * s, 0.085 * s);
    if (J(p, 5) > 0.4) bone(x - 0.5 * s, y + 0.5 * s, p.a - 0.8, 0.7 * s, 0.08 * s);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(x - 0.45 * s + 0.05, y - 0.4 * s + 0.08, 0.16 * s, 0.13 * s, 0, 0, 7); g.fill();
    g.fillStyle = '#d6c79c'; g.strokeStyle = '#6e5b3a'; g.lineWidth = 0.035; g.beginPath(); g.ellipse(x - 0.45 * s, y - 0.4 * s, 0.16 * s, 0.13 * s, 0, 0, 7); g.fill(); g.stroke(); // a vertebra
    g.fillStyle = '#3a2d1c'; g.beginPath(); g.arc(x - 0.45 * s, y - 0.4 * s, 0.05 * s, 0, 7); g.fill();
  },
  husk(g, p) {
    const { x, y } = p, s = p.s * 1.25, a = p.a, ca = Math.cos(a), sa = Math.sin(a);
    const P = (u, v) => [x + (ca * u - sa * v) * s, y + (sa * u + ca * v) * s];
    shadowEll(g, x, y, 0.3 * s, 0.22 * s, a, 0.28);
    g.strokeStyle = '#8f6b34'; g.lineWidth = 0.035; g.lineCap = 'round'; // curled legs
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const u = -0.1 + i * 0.14; g.beginPath(); const [x0, y0] = P(u, sd * 0.13), [cx, cy] = P(u + 0.05, sd * 0.4), [x1, y1] = P(u - 0.08, sd * 0.36); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); }
    g.fillStyle = lit(g, x, y, 0.02, 0.32 * s, '#f0cf88', '#c0903f', '#7b5524'); g.beginPath(); for (let i = 0; i <= 16; i++) { const t = (i / 16) * 6.283, [px, py] = P(Math.cos(t) * 0.3, Math.sin(t) * 0.16 * (1 + 0.25 * Math.cos(t))); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.fill();
    g.strokeStyle = '#5e4018'; g.lineWidth = 0.03; g.stroke();
    g.strokeStyle = '#3d2a10'; g.lineWidth = 0.035; g.beginPath(); { const [x0, y0] = P(-0.25, 0), [x1, y1] = P(0.2, 0); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } // the split
    g.fillStyle = '#c9983f'; g.beginPath(); { const [px, py] = P(0.3, 0); g.arc(px, py, 0.075 * s, 0, 7); } g.fill(); g.stroke(); // head cap
    g.fillStyle = 'rgba(255,245,210,0.55)'; g.beginPath(); { const [px, py] = P(-0.05, -0.06); g.ellipse(px, py, 0.1 * s, 0.03 * s, a, 0, 7); } g.fill();
  },
  burrow(g, p) {
    const { x, y } = p, s = p.s * 0.75;
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(x + 0.07, y + 0.1, 0.6 * s, 0.5 * s, 0, 0, 7); g.fill();
    // collar of spoil
    for (let i = 0; i < 12; i++) { const an = (i / 12) * 6.283 + J(p, i) * 0.4, d = 0.38 * s + 0.1 * J(p, 20 + i), r = (0.1 + 0.07 * J(p, 40 + i)) * s; const px = x + Math.cos(an) * d, py = y + Math.sin(an) * d * 0.9; g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(px + 0.03, py + 0.05, r, 0, 7); g.fill(); g.fillStyle = an > 3.3 && an < 5.5 ? '#a58660' : '#876a48'; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); }
    g.fillStyle = '#120a06'; g.beginPath(); g.ellipse(x, y, 0.3 * s, 0.25 * s, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(70,45,28,0.8)'; g.beginPath(); g.ellipse(x + 0.04 * s, y + 0.06 * s, 0.22 * s, 0.14 * s, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(30,18,10,0.5)'; g.lineWidth = 0.03; g.lineCap = 'round'; // scuffs leading away
    const out = J(p, 70) * 6.283; for (let i = 0; i < 3; i++) { const an = out + (i - 1) * 0.35; g.beginPath(); g.moveTo(x + Math.cos(an) * 0.6 * s, y + Math.sin(an) * 0.6 * s); g.lineTo(x + Math.cos(an) * 1.05 * s, y + Math.sin(an) * 1.05 * s); g.stroke(); }
  },
  pit(g, p) {
    const { x, y } = p, R = 0.85 * p.s;
    g.fillStyle = 'rgba(255,235,200,0.14)'; g.beginPath(); g.arc(x, y, R * 1.12, 0, 7); g.fill();
    const gr = g.createRadialGradient(x + R * 0.15, y + R * 0.2, 0.02, x, y, R); gr.addColorStop(0, 'rgba(10,6,3,0.92)'); gr.addColorStop(0.28, 'rgba(40,26,15,0.7)'); gr.addColorStop(0.75, 'rgba(70,50,32,0.38)'); gr.addColorStop(1, 'rgba(70,50,32,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
    // slump streaks down the funnel and the lit rim to the north
    g.strokeStyle = 'rgba(25,15,8,0.35)'; g.lineWidth = 0.03; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const an = (i / 9) * 6.283 + J(p, i) * 0.5; g.beginPath(); g.moveTo(x + Math.cos(an) * R * 0.9, y + Math.sin(an) * R * 0.9); g.lineTo(x + Math.cos(an) * R * 0.35, y + Math.sin(an) * R * 0.35); g.stroke(); }
    g.strokeStyle = 'rgba(255,238,205,0.4)'; g.lineWidth = 0.05; g.beginPath(); g.arc(x, y, R * 0.97, 3.5, 5.6); g.stroke();
    g.fillStyle = '#0c0704'; g.beginPath(); g.arc(x, y, R * 0.07, 0, 7); g.fill();
  },
  eggs(g, p) {
    const { x, y } = p, s = p.s;
    g.fillStyle = 'rgba(40,20,20,0.25)'; g.beginPath(); g.ellipse(x + 0.04, y + 0.07, 0.5 * s, 0.4 * s, 0, 0, 7); g.fill(); // wet sheen under the clutch
    for (let i = 0; i < 6; i++) { const ex = x + (J(p, i) - 0.5) * 0.7 * s, ey = y + (J(p, 10 + i) - 0.5) * 0.55 * s, r = (0.1 + 0.03 * J(p, 20 + i)) * s; g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(ex + 0.04, ey + 0.05, r, r * 0.85, 0, 0, 7); g.fill(); g.fillStyle = '#c9b89a'; g.beginPath(); g.ellipse(ex, ey, r, r * 0.85, 0.3, 0, 7); g.fill(); g.fillStyle = 'rgba(255,250,235,0.55)'; g.beginPath(); g.arc(ex - r * 0.3, ey - r * 0.3, r * 0.3, 0, 7); g.fill(); }
  },
  rubble(g, p) {
    const { x, y } = p, s = p.s;
    for (let i = 0; i < 4; i++) { const rx = x + (J(p, i) - 0.5) * 0.7 * s, ry = y + (J(p, 8 + i) - 0.5) * 0.5 * s, r = (0.07 + 0.1 * J(p, 16 + i)) * s; g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(rx + 0.04, ry + 0.06, r, r * 0.8, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(120,100,84,0.9)'; g.beginPath(); g.ellipse(rx, ry, r, r * 0.8, J(p, 24 + i) * 3, 0, 7); g.fill(); g.fillStyle = 'rgba(255,240,215,0.3)'; g.beginPath(); g.arc(rx - r * 0.3, ry - r * 0.3, r * 0.35, 0, 7); g.fill(); }
  },
  slick(g, p) {
    const { x, y } = p, s = p.s;
    g.fillStyle = 'rgba(28,38,22,0.5)'; g.beginPath();
    for (let i = 0; i <= 14; i++) { const an = (i / 14) * 6.283, rr = (0.5 + 0.18 * J(p, i % 7)) * s; const px = x + Math.cos(an) * rr, py = y + Math.sin(an) * rr * 0.7; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(190,230,160,0.35)'; g.beginPath(); g.ellipse(x - 0.15 * s, y - 0.12 * s, 0.17 * s, 0.07 * s, -0.4, 0, 7); g.fill();
  },
  trail(g, p) {
    const pts = p.pts; if (!pts || pts.length < 2) return;
    const path = (dx, dy) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy))); g.stroke(); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(120,95,66,0.38)'; g.lineWidth = 0.22; path(-0.5, 0); path(0.5, 0); // spoil ridges either side, soft
    g.strokeStyle = 'rgba(255,235,200,0.12)'; g.lineWidth = 0.07; path(-0.52, -0.06); path(0.48, -0.06);
    g.strokeStyle = 'rgba(25,15,8,0.2)'; g.lineWidth = 0.8; path(0, 0); // the furrow: wide and shallow
    g.strokeStyle = 'rgba(15,9,5,0.22)'; g.lineWidth = 0.42; path(0, 0);
    g.strokeStyle = 'rgba(25,15,8,0.35)'; g.lineWidth = 0.035; // claw scrapes crossing it
    for (let i = 2; i < pts.length - 1; i += 2) { const [x, y] = pts[i], [x2, y2] = pts[i + 1], an = Math.atan2(y2 - y, x2 - x) + 1.57, d = 0.4 + 0.15 * J(p, i); g.beginPath(); g.moveTo(x - Math.cos(an) * d, y - Math.sin(an) * d); g.lineTo(x + Math.cos(an) * d + (x2 - x) * 0.4, y + Math.sin(an) * d + (y2 - y) * 0.4); g.stroke(); }
  },
};

// draw the props that touch a chunk: decor first (underneath), then the solid ones
export function drawProps(g, map, cx, cy) {
  const list = indexOf(map).get(cx + ',' + cy);
  if (!list) return;
  for (const pass of [0, 1, 2]) for (const p of list) if ((p.k === 'crag' ? 2 : p.solid ? 1 : 0) === pass) { const f = ART[p.k]; if (f) f(g, p); }
}
export const PROP_KINDS = Object.keys(ART);
export const drawProp = (g, p) => ART[p.k]?.(g, p);
