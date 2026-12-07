// Ship hub views: the ship picture on the home tab, the R&D divisions, the skill tree list and the
// deck list. Plain DOM and SVG strings; main.js owns the profile and re-renders through onChange.

import {
  BRANCHES, DIVISIONS, PAGE_LEVELS, RESOURCES, TREE, allocate, canAllocate, canRefund, canResearch, gearCost, gearKind, gearName,
  nodeText, pageOpen, pageCost, pageUnlocked, canOpenPage, openPage, pointsFor, refund, research, owns, respecCost, upgradeModule,
} from '../src/progression.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- Decks: ship modules bought with data cores ---------------------------------------
export function renderDecks(el, status, profile, onChange) {
  el.innerHTML = '';
  for (const d of status.decks) {
    const card = document.createElement('div');
    card.className = 'opt deck';
    const next = d.nextPerk
      ? `Next, Mk ${d.tier + 1}: ${esc(d.nextPerk)}<br><span class="dim">${d.cost} data cores · level ${d.level}${d.blocked ? ` · ${esc(d.blocked)}` : ''}</span>`
      : 'Fully upgraded.';
    card.innerHTML = `<div class="t">${esc(d.name)} <span class="mk">${esc(d.mk)}</span></div><div class="d">${esc(d.blurb)}<br>Now: ${esc(d.perk)}<br>${next}</div>`;
    if (d.nextPerk) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'small'; b.textContent = `Upgrade to Mk ${d.tier + 1}`; b.disabled = !d.canUpgrade;
      b.onclick = () => { if (upgradeModule(profile, d.id)) onChange(); };
      card.appendChild(b);
    }
    el.appendChild(card);
  }
}

// ---- R&D divisions --------------------------------------------------------------------

// Resource icons (inline SVG, 20x20 box): scrap = cog, bio-samples = vial, alloy = ingots, data cores = chip.
const RES_SVG = {
  scrap: '<path d="M10 2.5l1.6 1.7 2.3-.5.9 2.2 2.2.9-.5 2.3 1.7 1.6-1.7 1.6.5 2.3-2.2.9-.9 2.2-2.3-.5L10 17.5l-1.6-1.7-2.3.5-.9-2.2-2.2-.9.5-2.3L1.8 9.3l1.7-1.6-.5-2.3 2.2-.9.9-2.2 2.3.5z" fill="#c9a24a" stroke="#4a3a14" stroke-width="1" stroke-linejoin="round"/><circle cx="10" cy="10" r="3" fill="#1b2127" stroke="#4a3a14"/>',
  bio: '<path d="M7.5 2.5h5v1.6h-1v3.2l3.4 6.5a2.2 2.2 0 0 1-2 3.2H7.1a2.2 2.2 0 0 1-2-3.2l3.4-6.5V4.1h-1z" fill="#223326" stroke="#6bbf4a" stroke-width="1.1" stroke-linejoin="round"/><path d="M6.2 13h7.6l.9 1.7a1.2 1.2 0 0 1-1.1 1.8H6.4a1.2 1.2 0 0 1-1.1-1.8z" fill="#8cff57"/><circle cx="9" cy="14.2" r=".7" fill="#e8ffd0"/><circle cx="11.4" cy="15.1" r=".5" fill="#e8ffd0"/>',
  alloy: '<path d="M2.5 14l2-4.5h6l2 4.5z" fill="#8fa3b5" stroke="#3b4a58" stroke-linejoin="round"/><path d="M7.5 9.5l2-4.5h6l2 4.5z" fill="#b4c4d4" stroke="#3b4a58" stroke-linejoin="round"/><path d="M9.5 14.5l2-4.5h6l2 4.5z" fill="#a0b2c2" stroke="#3b4a58" stroke-linejoin="round" transform="translate(-1.5 .5)"/><path d="M8.6 6.4h5" stroke="#eef4fa" stroke-width=".9"/>',
  data: '<path d="M10 2l6.5 3.75v7.5L10 17l-6.5-3.75v-7.5z" fill="#14303c" stroke="#62d6ff" stroke-width="1.1" stroke-linejoin="round"/><rect x="7" y="7" width="6" height="6" rx="1" fill="#62d6ff"/><path d="M10 2v3M10 17v-3M3.5 5.75l2.6 1.5M16.5 5.75l-2.6 1.5M3.5 13.25l2.6-1.5M16.5 13.25l-2.6-1.5" stroke="#62d6ff" stroke-width=".9"/>',
};
export const resIcon = (r, px = 16) => `<svg class="resico" width="${px}" height="${px}" viewBox="0 0 20 20" aria-hidden="true" style="vertical-align:-3px;margin-right:4px">${RES_SVG[r] ?? ''}</svg>`;

function costText(cost) {
  return Object.entries(cost).map(([r, v]) => `<span class="cost">${v}\u00a0${resIcon(r, 14)}${RESOURCES[r].name.toLowerCase()}</span>`).join(' + ');
}

// Division emblems (24x24, flat amber on steel).
const EMBLEM = {
  medical: '<path d="M12 2.5l8 3v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6z" fill="none" stroke="#e8a92b" stroke-width="1.6" stroke-linejoin="round"/><path d="M10.2 7.5h3.6v3h3v3.6h-3v3h-3.6v-3h-3V10.5h3z" fill="#e8a92b"/>',
  engineers: '<circle cx="12" cy="12" r="4" fill="none" stroke="#e8a92b" stroke-width="1.6"/><path d="M12 2.5v3.2M12 18.3v3.2M2.5 12h3.2M18.3 12h3.2M5.3 5.3l2.3 2.3M16.4 16.4l2.3 2.3M18.7 5.3l-2.3 2.3M7.6 16.4l-2.3 2.3" stroke="#e8a92b" stroke-width="2.2" stroke-linecap="square"/>',
  shock: '<path d="M4 7l8 5 8-5M4 12.5l8 5 8-5M4 18l8 5 8-5" transform="translate(0 -4)" fill="none" stroke="#e8a92b" stroke-width="2.2" stroke-linejoin="miter"/>',
  marksman: '<circle cx="12" cy="12" r="7.5" fill="none" stroke="#e8a92b" stroke-width="1.6"/><path d="M12 1.5v7M12 15.5v7M1.5 12h7M15.5 12h7" stroke="#e8a92b" stroke-width="1.6"/><circle cx="12" cy="12" r="1.4" fill="#e8a92b"/>',
  explosives: '<path d="M12 2l2.2 5.3 5.6-1.3-2.7 5 4.4 3.8-5.7.2.1 5.8-3.9-4.2L8 21.9l.2-5.8-5.7-.5 4.5-3.6-2.5-5.1 5.5 1.5z" fill="none" stroke="#e8a92b" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.6" fill="#e8a92b"/>',
  air: '<path d="M2.5 14.5c4-.5 6.8-2.8 9.5-8 2.7 5.200 5.5 7.500 9.5 8-3.500.300-6.200 1.500-9.500 5.500-3.300-4-6-5.200-9.500-5.500z" fill="none" stroke="#e8a92b" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6.500v13" stroke="#e8a92b" stroke-width="1.6"/>',
  armored: '<rect x="3" y="9" width="18" height="8" rx="3" fill="none" stroke="#e8a92b" stroke-width="1.6"/><path d="M8 9V6h8v3M6 13h12" stroke="#e8a92b" stroke-width="1.6"/>',
};
const emblem = (id, px = 44) => `<svg class="emb" width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true">${EMBLEM[id] ?? ''}</svg>`;
const divStats = (profile, div) => {
  const all = div.pages.flat(), got = all.filter((g) => owns(profile, g)).length;
  const pagesOpen = div.pages.filter((_, i) => pageOpen(profile, div, i)).length;
  return { got, total: all.length, pagesOpen, pages: div.pages.filter((p) => p.length).length };
};

// openDiv = null shows the division list (one big card each); a division id shows that division's pages.
export function renderRnd(el, profile, onChange, sel = null, onPick = null, openDiv = null, onOpen = null, drawTile = null) {
  el.innerHTML = '';
  if (!openDiv) {
    const grid = document.createElement('div'); grid.className = 'divgrid';
    for (const div of DIVISIONS) {
      const st = divStats(profile, div);
      const c = document.createElement('button'); c.type = 'button';
      c.className = 'divcard' + (div.locked ? ' locked' : '');
      c.innerHTML = `${emblem(div.id)}<div class="dct"><div class="dcn">${esc(div.name)}</div><div class="dcs">${esc(div.locked ? 'Opens after the ship hub milestone.' : div.theme)}</div>
        ${div.locked ? '<div class="dcp">Locked</div>' : `<div class="bar"><i style="width:${st.total ? Math.round(100 * st.got / st.total) : 0}%"></i></div><div class="dcp">${st.got} / ${st.total} items · ${st.pagesOpen} / ${st.pages} pages open${st.got === st.total ? ' · complete' : ''}</div>`}</div>`;
      if (!div.locked) c.onclick = () => onOpen?.(div.id);
      grid.appendChild(c);
    }
    el.appendChild(grid);
    return;
  }
  const back = document.createElement('button'); back.type = 'button'; back.className = 'ghost small'; back.textContent = '‹ All divisions'; back.onclick = () => onOpen?.(null);
  el.appendChild(back);
  for (const div of DIVISIONS.filter((d) => d.id === openDiv)) {
    const card = document.createElement('div');
    card.className = 'div';
    card.innerHTML = `<div class="dh"><b>${emblem(div.id, 22)} ${esc(div.name)}</b><span class="dim">${esc(div.theme)}</span></div>`;
    if (div.locked) { card.insertAdjacentHTML('beforeend', '<p class="hint">Opens after the ship hub milestone.</p>'); el.appendChild(card); continue; }
    div.pages.forEach((items, pg) => {
      if (!items.length) return;
      const open = pageOpen(profile, div, pg);
      const why = profile.level < PAGE_LEVELS[pg] ? `reach level ${PAGE_LEVELS[pg]}` : `needs ${costText(pageCost(div, pg))} to open`;
      const page = document.createElement('div');
      page.className = 'page' + (open ? '' : ' shut');
      page.innerHTML = `<div class="ph">${pg === 3 ? 'Crowning unlock' : `Page ${pg + 1}`} <span class="dim">${open ? 'open · each item has its own price' : `locked: ${why}`}</span></div>`;
      if (!open && profile.level >= PAGE_LEVELS[pg]) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'big small'; b.innerHTML = `Open this page: ${costText(pageCost(div, pg))}`; b.disabled = !canOpenPage(profile, div, pg);
        b.onclick = () => { if (openPage(profile, div, pg)) onChange?.(); };
        page.appendChild(b);
      }
      const tiles = document.createElement('div'); tiles.className = 'tiles';
      for (const gid of items) {
        const have = owns(profile, gid);
        const t = document.createElement('button'); t.type = 'button';
        t.className = 'tile' + (gid === sel ? ' sel' : '') + (have ? ' own' : !open ? ' shut' : '');
        t.innerHTML = `<canvas width="168" height="112"></canvas><div class="tn">${esc(gearName(gid))}</div><div class="tk">${esc(gearKind(gid))}</div><div class="tb">${have ? 'Owned' : open ? (canResearch(profile, gid) ? 'Available' : 'Need resources') : 'Locked'}</div>`;
        if (drawTile) drawTile(t.querySelector('canvas').getContext('2d'), gid, 168, 112);
        t.onclick = () => onPick?.(gid);
        tiles.appendChild(t);
      }
      page.appendChild(tiles);
      card.appendChild(page);
    });
    el.appendChild(card);
  }
}

// ---- Skill tree (list view; a drawn tree can replace it) --------------------------------
export function renderSkills(el, profile, ui, onChange) {
  const left = pointsFor(profile.level) - (profile.tree.length - 1);
  const pills = [...BRANCHES.map((b) => ({ id: b.id, name: b.name, color: b.color })), { id: 'keystones', name: 'Keystones', color: '#cfd6c4' }];
  if (!pills.some((p) => p.id === ui.branch)) ui.branch = pills[0].id;
  const nodes = TREE.filter((n) => n.id !== 'start' && (ui.branch === 'keystones' ? n.branch === null : n.branch === ui.branch))
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  el.innerHTML = `<div class="pts"><b>${left}</b> skill point${left === 1 ? '' : 's'} to spend <span class="dim">· one per level after 1 · refund costs ${respecCost(profile)} scrap</span></div>
    <nav class="pills">${pills.map((p) => `<button type="button" data-b="${p.id}" class="${p.id === ui.branch ? 'on' : ''}" style="--c:${p.color}">${esc(p.name)}</button>`).join('')}</nav><div class="list" id="nodeList"></div>`;
  for (const b of el.querySelectorAll('.pills button')) b.onclick = () => { ui.branch = b.dataset.b; renderSkills(el, profile, ui, onChange); };
  const list = el.querySelector('#nodeList');
  for (const n of nodes) {
    const taken = profile.tree.includes(n.id);
    const can = canAllocate(profile, n.id);
    const row = document.createElement('div');
    row.className = `opt node ${n.kind}${taken ? ' on' : can ? '' : ' off'}`;
    row.innerHTML = `<div class="t">${esc(n.name)} <small class="dim">${n.kind}</small></div><div class="d">${esc(nodeText(n))}</div>`;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ghost small';
    if (taken) { b.textContent = 'Refund'; b.disabled = !canRefund(profile, n.id); b.onclick = () => { if (refund(profile, n.id)) onChange(); }; }
    else { b.textContent = 'Take'; b.disabled = !can; b.onclick = () => { if (allocate(profile, n.id)) onChange(); }; }
    row.appendChild(b);
    list.appendChild(row);
  }
}
