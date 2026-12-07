// The passive tree as a drawn map: pan with a finger or the mouse, pinch or scroll to zoom,
// tap a node to read it, then Take or Refund. SVG, rebuilt on every change; the view (ui.tx, ui.ty,
// ui.k) and the selected node live in `ui` so they survive the rebuild.

import { BRANCHES, TREE, TREE_BY_ID, allocate, canAllocate, canRefund, nodeText, pointsFor, refund, respecCost } from '../src/progression.js';

const UNIT = 64; // screen px per tree unit at zoom 1
const BRANCH_COLOR = Object.fromEntries(BRANCHES.map((b) => [b.id, b.color]));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R = { start: 17, small: 9, notable: 15, keystone: 20 };
const ngon = (x, y, r, n, rot = 0) => Array.from({ length: n }, (_, i) => `${(x + r * Math.cos(rot + (i * 2 * Math.PI) / n)).toFixed(1)},${(y + r * Math.sin(rot + (i * 2 * Math.PI) / n)).toFixed(1)}`).join(' ');
const OUTER = 19.6;
// Faint emblem per branch, drawn big behind its nodes
const EMBLEM = {
  lifeline: (c) => `<path d="M-14 -40 h28 v26 h26 v28 h-26 v26 h-28 v-26 h-26 v-28 h26 z" fill="${c}" fill-opacity=".10" stroke="${c}" stroke-opacity=".45" stroke-width="3"/>`,
  breacher: (c) => `<path d="M-40 18 L0 -22 L40 18 M-40 46 L0 6 L40 46" fill="none" stroke="${c}" stroke-opacity=".5" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  bulwark: (c) => `<path d="M0 -44 L38 -28 V6 C38 28 18 42 0 50 C-18 42 -38 28 -38 6 V-28 Z" fill="${c}" fill-opacity=".10" stroke="${c}" stroke-opacity=".45" stroke-width="3"/><path d="M0 -26 V32 M-22 -4 H22" stroke="${c}" stroke-opacity=".35" stroke-width="3"/>`,
  strike: (c) => `<circle r="34" fill="none" stroke="${c}" stroke-opacity=".45" stroke-width="3"/><circle r="16" fill="none" stroke="${c}" stroke-opacity=".45" stroke-width="3"/><path d="M-50 0 H-18 M18 0 H50 M0 -50 V-18 M0 18 V50" stroke="${c}" stroke-opacity=".5" stroke-width="4"/>`,
  logistics: (c) => `<rect x="-40" y="-8" width="38" height="38" rx="3" fill="${c}" fill-opacity=".10" stroke="${c}" stroke-opacity=".45" stroke-width="3"/><rect x="2" y="-8" width="38" height="38" rx="3" fill="${c}" fill-opacity=".10" stroke="${c}" stroke-opacity=".45" stroke-width="3"/><rect x="-19" y="-48" width="38" height="38" rx="3" fill="${c}" fill-opacity=".10" stroke="${c}" stroke-opacity=".45" stroke-width="3"/>`,
};

function backdrop() {
  const parts = [];
  BRANCHES.forEach((b, bi) => {
    const ang = -Math.PI / 2 + bi * ((Math.PI * 2) / BRANCHES.length), half = Math.PI / BRANCHES.length;
    const pt = (r, a) => `${(r * Math.cos(a) * UNIT).toFixed(1)},${(r * Math.sin(a) * UNIT).toFixed(1)}`;
    parts.push(`<path d="M0,0 L${pt(OUTER, ang - half)} A${OUTER * UNIT},${OUTER * UNIT} 0 0 1 ${pt(OUTER, ang + half)} Z" fill="${b.color}" fill-opacity=".05" stroke="${b.color}" stroke-opacity=".18" stroke-width="2"/>`);
    const ex = 9.5 * Math.cos(ang) * UNIT, ey = 9.5 * Math.sin(ang) * UNIT;
    parts.push(`<g transform="translate(${ex.toFixed(1)} ${ey.toFixed(1)}) scale(2.2)">${EMBLEM[b.id](b.color)}</g>`);
    parts.push(`<text x="${(OUTER * 0.985 * Math.cos(ang) * UNIT).toFixed(1)}" y="${(OUTER * 0.985 * Math.sin(ang) * UNIT).toFixed(1)}" text-anchor="middle" class="blabel" fill="${b.color}">${esc(b.name.toUpperCase())}</text>`);
  });
  for (const [r, label] of [[5, 'TIER I'], [10, 'TIER II'], [15, 'TIER III'], [OUTER, '']]) {
    parts.push(`<circle r="${r * UNIT}" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="2" stroke-dasharray="14 12"/>`);
    if (label) parts.push(`<text x="0" y="${-r * UNIT + 16}" text-anchor="middle" class="tlabel">${label}</text>`);
  }
  return parts.join('');
}
const BACKDROP = backdrop();

function nodeShape(n, cls, col, sel) {
  const x = n.x * UNIT, y = n.y * UNIT, r = R[n.kind];
  const at = `data-id="${n.id}" class="tn ${cls}${sel ? ' sel' : ''}" style="--c:${col}"`;
  if (n.kind === 'small') return `<circle ${at} cx="${x}" cy="${y}" r="${r}"/>`;
  if (n.kind === 'notable') return `<polygon ${at} points="${ngon(x, y, r, 6, Math.PI / 6)}"/><circle cx="${x}" cy="${y}" r="4" class="pip ${cls}" style="--c:${col}"/><text x="${x}" y="${y + r + 20}" text-anchor="middle" class="nl">${esc(n.name)}</text>`;
  if (n.kind === 'keystone') return `<polygon ${at} points="${ngon(x, y, r, 8, Math.PI / 8)}"/><polygon points="${ngon(x, y, r * 0.55, 4, Math.PI / 4)}" class="pip ${cls}" style="--c:${col}"/><text x="${x}" y="${y + r + 22}" text-anchor="middle" class="nl k">${esc(n.name)}</text>`;
  return `<circle ${at} cx="${x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y}" r="${r * 0.45}" class="pip ${cls}" style="--c:#fff"/><text x="${x}" y="${y + r + 22}" text-anchor="middle" class="nl">CADET</text>`;
}

export function renderTreeMap(el, profile, ui, onChange) {
  const taken = new Set(profile.tree);
  const left = pointsFor(profile.level) - (profile.tree.length - 1);
  if (ui.k == null) { ui.k = 0.4; ui.tx = 0; ui.ty = 0; }
  if (ui.sel && !TREE_BY_ID[ui.sel]) ui.sel = null;

  const edgesOff = [], edgesOn = [];
  for (const n of TREE) for (const l of n.links) if (n.id < l) {
    const m = TREE_BY_ID[l], on = taken.has(n.id) && taken.has(l);
    const col = n.branch ? BRANCH_COLOR[n.branch] : m.branch ? BRANCH_COLOR[m.branch] : '#f2b84b';
    (on ? edgesOn : edgesOff).push(`<line x1="${n.x * UNIT}" y1="${n.y * UNIT}" x2="${m.x * UNIT}" y2="${m.y * UNIT}" ${on ? `stroke="${col}"` : ''}/>`);
  }
  const groups = { far: [], avail: [], taken: [] };
  for (const n of TREE) {
    const col = n.branch ? BRANCH_COLOR[n.branch] : '#e8d8a8';
    const state = taken.has(n.id) ? 'taken' : canAllocate(profile, n.id) ? 'avail' : 'far';
    groups[state].push(nodeShape(n, state, col, ui.sel === n.id));
  }
  el.innerHTML = `<div class="pts"><b>${left}</b> skill point${left === 1 ? '' : 's'} to spend <span class="dim">· ${document.body.classList.contains("touch") ? "drag to pan, pinch to zoom, tap a node" : "drag to pan, scroll to zoom, click a node"}</span></div>
    <div class="treelay"><div class="treewrap"><svg class="treesvg" id="treeSvg">
      <defs><filter id="tglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <radialGradient id="tcore"><stop offset="0" stop-color="#f2b84b" stop-opacity=".35"/><stop offset="1" stop-color="#f2b84b" stop-opacity="0"/></radialGradient></defs>
      <g id="treeG"><circle r="${3.2 * UNIT}" fill="url(#tcore)"/>${BACKDROP}<g class="edges">${edgesOff.join('')}</g><g class="edges on" filter="url(#tglow)">${edgesOn.join('')}</g>
      ${groups.far.join('')}${groups.avail.join('')}<g filter="url(#tglow)">${groups.taken.join('')}</g></g></svg></div>
    <div class="nodeinfo" id="nodeInfo"></div></div>`;

  const svg = el.querySelector('#treeSvg'), g = el.querySelector('#treeG');
  const apply = () => { g.setAttribute('transform', `translate(${ui.tx} ${ui.ty}) scale(${ui.k})`); svg.classList.toggle('z', ui.k >= 0.55); };
  // The map can be built while its tab is hidden (zero size): centre and fit it once it has a size.
  if (!ui.placed) {
    const ro = new ResizeObserver(() => { const r = svg.getBoundingClientRect(); if (r.width > 0 && !ui.placed) { ui.placed = true; ui.tx = r.width / 2; ui.ty = r.height / 2; ui.k = Math.min(r.width, r.height) / (2 * OUTER * UNIT) * 0.92; apply(); ro.disconnect(); } });
    ro.observe(svg);
  }
  apply();

  const info = el.querySelector('#nodeInfo');
  const sel = ui.sel && TREE_BY_ID[ui.sel];
  if (!sel) info.innerHTML = '<span class="dim">Click a node to see what it does. Filled nodes are taken; glowing outlines can be taken now. Hexagons are notables, octagons are keystones.</span>';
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
