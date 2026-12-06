// The passive tree as a drawn map: pan with a finger or the mouse, pinch or scroll to zoom,
// tap a node to read it, then Take or Refund. SVG, rebuilt on every change; the view (ui.tx, ui.ty,
// ui.k) and the selected node live in `ui` so they survive the rebuild.

import { BRANCHES, TREE, TREE_BY_ID, allocate, canAllocate, canRefund, nodeText, pointsFor, refund, respecCost } from '../src/progression.js';

const UNIT = 34; // screen px per tree unit at zoom 1
const BRANCH_COLOR = Object.fromEntries(BRANCHES.map((b) => [b.id, b.color]));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R = { start: 9, small: 6, notable: 9.5, keystone: 12 };

export function renderTreeMap(el, profile, ui, onChange) {
  const taken = new Set(profile.tree);
  const left = pointsFor(profile.level) - (profile.tree.length - 1);
  if (ui.k == null) { ui.k = 0.45; ui.tx = 0; ui.ty = 0; }
  if (ui.sel && !TREE_BY_ID[ui.sel]) ui.sel = null;

  const edges = [];
  for (const n of TREE) for (const l of n.links) if (n.id < l) {
    const m = TREE_BY_ID[l];
    const on = taken.has(n.id) && taken.has(l);
    edges.push(`<line x1="${n.x * UNIT}" y1="${n.y * UNIT}" x2="${m.x * UNIT}" y2="${m.y * UNIT}" class="edge${on ? ' on' : ''}"/>`);
  }
  const dots = TREE.map((n) => {
    const col = n.branch ? BRANCH_COLOR[n.branch] : '#cfd6c4';
    const state = taken.has(n.id) ? 'taken' : canAllocate(profile, n.id) ? 'avail' : 'far';
    return `<circle data-id="${n.id}" cx="${n.x * UNIT}" cy="${n.y * UNIT}" r="${R[n.kind]}" class="tn ${state}${ui.sel === n.id ? ' sel' : ''}" style="--c:${col}"/>`;
  }).join('');
  el.innerHTML = `<div class="pts"><b>${left}</b> skill point${left === 1 ? '' : 's'} to spend <span class="dim">· drag to pan, pinch to zoom, tap a node</span></div>
    <div class="treelay"><div class="treewrap"><svg class="treesvg" id="treeSvg"><g id="treeG">${edges.join('')}${dots}</g></svg></div>
    <div class="nodeinfo" id="nodeInfo"></div></div>`;

  const svg = el.querySelector('#treeSvg'), g = el.querySelector('#treeG');
  const apply = () => { g.setAttribute('transform', `translate(${ui.tx} ${ui.ty}) scale(${ui.k})`); };
    // The map can be built while its tab is hidden (zero size): centre it once it has a size.
  if (!ui.placed) {
    const ro = new ResizeObserver(() => { const r = svg.getBoundingClientRect(); if (r.width > 0 && !ui.placed) { ui.placed = true; ui.tx = r.width / 2; ui.ty = r.height / 2; apply(); ro.disconnect(); } });
    ro.observe(svg);
  }
  apply();

  const info = el.querySelector('#nodeInfo');
  const sel = ui.sel && TREE_BY_ID[ui.sel];
  if (!sel) info.innerHTML = '<span class="dim">Tap a node to see what it does. Taken nodes are filled; nodes you can take now glow.</span>';
  else {
    const has = taken.has(sel.id);
    info.innerHTML = `<div><b>${esc(sel.name)}</b> <small class="dim">${sel.kind}${sel.branch ? ` · ${esc(BRANCHES.find((b) => b.id === sel.branch).name)}` : ''}</small><div class="d">${esc(sel.id === 'start' ? 'Every cadet starts here.' : nodeText(sel))}</div></div>`;
    if (sel.id !== 'start') {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'small';
      if (has) { b.textContent = `Refund (${respecCost(profile)} scrap)`; b.classList.add('ghost'); b.disabled = !canRefund(profile, sel.id); b.onclick = () => { if (refund(profile, sel.id)) onChange(); }; }
      else { b.textContent = 'Take'; b.disabled = !canAllocate(profile, sel.id); b.onclick = () => { if (allocate(profile, sel.id)) onChange(); }; }
      info.appendChild(b);
    }
  }

  // ---- pan and zoom (pointer events cover mouse, touch and pen) ----
  const ptrs = new Map();
  let start = null, moved = 0, downId = null, pinch = null;
  const zoomAt = (px, py, factor) => {
    const k = Math.max(0.25, Math.min(2.5, ui.k * factor));
    const f = k / ui.k;
    ui.tx = px - (px - ui.tx) * f; ui.ty = py - (py - ui.ty) * f; ui.k = k; apply();
  };
  const local = (e) => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  svg.addEventListener('pointerdown', (e) => {
    svg.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, local(e));
    if (ptrs.size === 1) { start = local(e); moved = 0; downId = e.target.dataset?.id ?? null; }
    else { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const [x, y] = local(e), [px, py] = ptrs.get(e.pointerId);
    ptrs.set(e.pointerId, [x, y]);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch);
      pinch = d;
    } else {
      moved += Math.abs(x - px) + Math.abs(y - py);
      ui.tx += x - px; ui.ty += y - py; apply();
    }
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 0 && moved < 8) { ui.sel = downId; onChange(); }
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch = null; });
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = local(e); zoomAt(x, y, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
}
