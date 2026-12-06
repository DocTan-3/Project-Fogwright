// Ship hub views: the ship picture on the home tab, the R&D divisions, the skill tree list and the
// deck list. Plain DOM and SVG strings; main.js owns the profile and re-renders through onChange.

import {
  BRANCHES, DIVISIONS, PAGE_LEVELS, RESOURCES, TREE, allocate, canAllocate, canRefund, canResearch, gearCost, gearKind, gearName,
  nodeText, pageOpen, pointsFor, refund, research, owns, respecCost, upgradeModule,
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
function costText(cost) {
  return Object.entries(cost).map(([r, v]) => `${v} ${RESOURCES[r].name.toLowerCase()}`).join(' + ');
}

export function renderRnd(el, profile, onChange, sel = null, onPick = null) {
  el.innerHTML = '';
  for (const div of DIVISIONS) {
    const card = document.createElement('div');
    card.className = 'div';
    card.innerHTML = `<div class="dh"><b>${esc(div.name)}</b><span class="dim">${esc(div.theme)}</span></div>`;
    if (div.locked) { card.insertAdjacentHTML('beforeend', '<p class="hint">Opens after the ship hub milestone.</p>'); el.appendChild(card); continue; }
    div.pages.forEach((items, pg) => {
      if (!items.length) return;
      const open = pageOpen(profile, div, pg);
      const need = Math.ceil((div.pages[pg - 1]?.length ?? 0) / 2);
      const why = profile.level < PAGE_LEVELS[pg] ? `reach level ${PAGE_LEVELS[pg]}` : `own ${need} item${need === 1 ? '' : 's'} on page ${pg}`;
      const page = document.createElement('div');
      page.className = 'page' + (open ? '' : ' shut');
      page.innerHTML = `<div class="ph">${pg === 3 ? 'Crowning unlock' : `Page ${pg + 1}`} <span class="dim">${open ? costText(gearCost(div, pg, profile)) + ' each' : `locked: ${why}`}</span></div>`;
      for (const gid of items) {
        const row = document.createElement('div');
        row.className = 'gear' + (gid === sel ? ' sel' : '');
        row.onclick = (e) => { if (onPick && !e.target.closest('button')) onPick(gid); };
        const have = owns(profile, gid);
        const ok = canResearch(profile, gid);
        row.innerHTML = `<span>${esc(gearName(gid))} <small class="dim">${esc(gearKind(gid))}</small></span>`;
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = have ? 'Owned' : 'Research';
        b.className = 'ghost small';
        b.disabled = have || !ok;
        b.onclick = () => { if (onPick) onPick(gid); if (research(profile, gid)) onChange(); };
        row.appendChild(b);
        page.appendChild(row);
      }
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
