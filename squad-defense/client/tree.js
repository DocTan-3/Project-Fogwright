// Passive tree view: draws src/progression.js TREE on a canvas with pan (drag), zoom (wheel,
// pinch, buttons) and tap to select a node. Taken nodes glow in their branch color; nodes you
// can take next pulse. Reads the profile, never changes it (main.js does on button presses).

import { BRANCHES, TREE, TREE_BY_ID, canAllocate } from '../src/progression.js';

const COLOR = Object.fromEntries(BRANCHES.map((b) => [b.id, b.color]));
const SIZE = { start: 0.6, small: 0.3, notable: 0.5, keystone: 0.72 };

export function createTreeView(canvas, getProfile, onSelect) {
  const ctx = canvas.getContext('2d');
  const view = { x: 0, y: 0, z: 20 };
  let selected = null;
  let W = 0, H = 0;
  const pointers = new Map();
  let drag = null, pinch = null, moved = 0;

  function fit() {
    const dpr = window.devicePixelRatio || 1;
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return false;
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }
  function home() { view.x = 0; view.y = 0; view.z = Math.min(W, H) / 2 / 19.5 || 10; draw(); }
  const toScreen = (x, y) => [W / 2 + (x - view.x) * view.z, H / 2 + (y - view.y) * view.z];
  const toTree = (sx, sy) => [(sx - W / 2) / view.z + view.x, (sy - H / 2) / view.z + view.y];

  function draw() {
    if (!fit()) return;
    const prof = getProfile();
    const taken = new Set(prof.tree);
    ctx.fillStyle = '#0a0c09'; ctx.fillRect(0, 0, W, H);
    // branch labels
    ctx.textAlign = 'center'; ctx.font = `600 ${Math.max(11, view.z * 0.6)}px system-ui, sans-serif`;
    BRANCHES.forEach((b, i) => {
      const a = -Math.PI / 2 + i * (Math.PI * 2 / BRANCHES.length);
      const [sx, sy] = toScreen(Math.cos(a) * 17.6, Math.sin(a) * 17.6);
      ctx.fillStyle = b.color; ctx.globalAlpha = 0.8; ctx.fillText(b.name.toUpperCase(), sx, sy); ctx.globalAlpha = 1;
    });
    // links
    for (const n of TREE) for (const l of n.links) {
      if (l < n.id) continue;
      const m = TREE_BY_ID[l];
      const both = taken.has(n.id) && taken.has(l);
      const [ax, ay] = toScreen(n.x, n.y), [bx, by] = toScreen(m.x, m.y);
      ctx.strokeStyle = both ? (COLOR[n.branch] || COLOR[m.branch] || '#e4ead8') : '#2c3328';
      ctx.lineWidth = both ? Math.max(2, view.z * 0.12) : Math.max(1, view.z * 0.06);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
    // nodes
    const t = performance.now() / 1000;
    for (const n of TREE) {
      const [sx, sy] = toScreen(n.x, n.y);
      if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) continue;
      const r = Math.max(3, SIZE[n.kind] * view.z);
      const col = COLOR[n.branch] || '#e8c86a';
      const isTaken = taken.has(n.id);
      const can = !isTaken && canAllocate(prof, n.id);
      ctx.beginPath();
      if (n.kind === 'keystone') { ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r, sy); ctx.lineTo(sx, sy + r); ctx.lineTo(sx - r, sy); ctx.closePath(); }
      else ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = isTaken ? col : '#141912';
      ctx.fill();
      ctx.lineWidth = n.kind === 'small' ? 1.5 : 2.5;
      ctx.strokeStyle = isTaken ? '#ffffff' : can ? col : '#3a4434';
      if (can) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
      ctx.stroke(); ctx.globalAlpha = 1;
      if (n.cyberSlot) { ctx.fillStyle = isTaken ? '#0a0c09' : col; ctx.font = `700 ${Math.max(9, r * 0.9)}px system-ui`; ctx.fillText('⚙', sx, sy + r * 0.32); }
      if (selected === n.id) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, r + 5, 0, Math.PI * 2); ctx.stroke(); }
      if ((n.kind === 'notable' || n.kind === 'keystone') && view.z > 22) {
        ctx.fillStyle = isTaken ? '#e4ead8' : '#8d977f'; ctx.font = `${Math.max(10, view.z * 0.36)}px system-ui, sans-serif`;
        ctx.fillText(n.name, sx, sy + r + view.z * 0.45);
      }
    }
  }

  function pick(sx, sy) {
    const [x, y] = toTree(sx, sy);
    let best = null, bd = Infinity;
    for (const n of TREE) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; best = n; } }
    if (best && bd * view.z < Math.max(18, SIZE[best.kind] * view.z + 8)) { selected = best.id; onSelect(best); draw(); }
  }
  function zoomAt(f, sx = W / 2, sy = H / 2) {
    const [x, y] = toTree(sx, sy);
    view.z = Math.max(6, Math.min(80, view.z * f));
    const [nx, ny] = toTree(sx, sy);
    view.x += x - nx; view.y += y - ny;
    draw();
  }
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    moved = 0;
    if (pointers.size === 1) drag = { p: local(e), vx: view.x, vy: view.y };
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: view.z }; drag = null; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, local(e));
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt((pinch.z * d) / pinch.d / view.z, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      moved += 10;
    } else if (drag) {
      const [x, y] = local(e);
      moved += Math.abs(x - drag.p[0]) + Math.abs(y - drag.p[1]);
      view.x = drag.vx - (x - drag.p[0]) / view.z; view.y = drag.vy - (y - drag.p[1]) / view.z;
      draw();
    }
  });
  const up = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) { if (moved < 8) pick(p[0], p[1]); drag = null; }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = local(e); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, x, y); }, { passive: false });

  let anim = 0;
  function loop() { draw(); anim = requestAnimationFrame(loop); }
  return {
    draw, home,
    zoomIn: () => zoomAt(1.25), zoomOut: () => zoomAt(1 / 1.25),
    start() { if (!anim) { fit(); if (!view.ready) { home(); view.ready = true; } loop(); } },
    stop() { cancelAnimationFrame(anim); anim = 0; },
    get selected() { return selected; },
  };
}
