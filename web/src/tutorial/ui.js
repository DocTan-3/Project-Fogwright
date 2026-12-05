// Tutorial UI: objective line, dialogue box, tip toasts + Codex, equipment screen, timing meter,
// fades and title cards, and floating name labels with quest markers.
import * as THREE from 'three';
import { ITEMS, SLOT_ORDER, SLOT_NAMES } from './items.js';

const el = (tag, id, cls, parent = document.body) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; parent.appendChild(e); return e; };

export function makeUi({ loadout, onEquipChange }) {
  const obj = el('div', 'objective'); obj.style.opacity = 0;
  const dlg = el('div', 'dialogue'); dlg.style.display = 'none';
  const tipBox = el('div', 'tip'); tipBox.style.display = 'none';
  const fadeEl = el('div', 'fade'); const cardEl = el('div', 'card');
  const meter = el('div', 'meter'); meter.style.display = 'none';
  meter.innerHTML = '<div class="mt">Haul together</div><div class="track"><div class="zone"></div><div class="needle"></div></div><div class="mh"></div>';
  const labels = el('div', 'labels');
  const codex = [];
  const codexEl = el('div', 'codexp'); codexEl.style.display = 'none';
  const eq = el('div', 'equip'); eq.style.display = 'none';

  // ---- objective ----
  function objective(text) { obj.textContent = text || ''; obj.style.opacity = text ? 1 : 0; }

  // ---- dialogue: resolves when the player clicks, or presses Space/Enter ----
  // Voices: if assets/voices/index.json lists a line id, assets/voices/<id>.mp3 plays with that line.
  // Line ids are <beat>_<number> (see tut.lines()). Missing files are simply silent.
  let voiceIndex = new Set(), voiceAudio = null;
  fetch(new URL('../../assets/voices/index.json', import.meta.url)).then((r) => r.ok ? r.json() : []).then((a) => { voiceIndex = new Set(a); }).catch(() => {});
  // Lines are subtitles: they move on by themselves (after the voice, if there is one) and never stop
  // you walking. Click the box (or Enter) to skip one; in a cutscene Space and Esc skip too.
  let dlgDone = null, dlgT = 0, cutMode = false;
  function say(who, text, id) {
    dlg.style.display = 'block';
    dlg.innerHTML = `<b>${who}</b><p>${text}</p><i>${cutMode ? 'Esc skips the scene' : 'click to skip'}</i>`;
    if (voiceAudio) voiceAudio.pause();
    voiceAudio = null; dlgT = Math.max(2.4, text.length * 0.058);
    if (id && voiceIndex.has(id)) { voiceAudio = new Audio(new URL(`../../assets/voices/${id}.mp3`, import.meta.url).href); voiceAudio.play().catch(() => {}); const va = voiceAudio; va.onloadedmetadata = () => { if (dlgDone && va === voiceAudio) dlgT = Math.max(dlgT, va.duration + 0.5); }; }
    return new Promise((res) => { dlgDone = () => { dlg.style.display = 'none'; dlgDone = null; if (voiceAudio) { voiceAudio.pause(); voiceAudio = null; } res(); }; });
  }
  dlg.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (dlgDone) dlgDone(); });
  addEventListener('keydown', (e) => { if (dlgDone && (e.key === 'Enter' || (cutMode && e.code === 'Space'))) { e.preventDefault(); e.stopImmediatePropagation(); dlgDone(); } }, true);
  // Cutscene mode: black bars, HUD out of the way.
  function cutscene(on) { cutMode = on; document.body.classList.toggle('cut', on); }
  const talking = () => !!dlgDone;

  // ---- tips: a short toast the first time a system is used; all kept in the Codex (C) ----
  let tipT = 0;
  function tip(title, text, keys = '') {
    codex.push({ title, text, keys });
    tipBox.style.display = 'block'; tipBox.innerHTML = `<b>${title}</b>${keys ? `<kbd>${keys}</kbd>` : ''}<p>${text}</p>`; tipT = 12;
  }
  function tipOff() { tipT = 0; tipBox.style.display = 'none'; }
  function codexRefresh() { codexEl.innerHTML = '<h3>Codex</h3>' + (codex.length ? codex.map((c) => `<div><b>${c.title}</b> ${c.keys ? `<kbd>${c.keys}</kbd>` : ''}<p>${c.text}</p></div>`).join('') : '<p>Nothing yet.</p>'); }
  addEventListener('keydown', (e) => {
    if (e.key === 'c' || e.key === 'C') { if (codexEl.style.display === 'none') { codexRefresh(); codexEl.style.display = 'block'; } else codexEl.style.display = 'none'; }
  });

  // ---- fades and cards ----
  function fade(to, secs = 1) { fadeEl.style.transition = `opacity ${secs}s`; fadeEl.style.opacity = to ? 1 : 0; return new Promise((r) => setTimeout(r, secs * 1000)); }
  function card(title, sub, ms = 3500) {
    cardEl.innerHTML = `<h1>${title}</h1><p>${sub || ''}</p>`; cardEl.style.opacity = 1;
    return new Promise((r) => setTimeout(() => { cardEl.style.opacity = 0; setTimeout(r, 900); }, ms));
  }
  // ---- a pick screen: resolves with the chosen index ----
  function choose(title, sub, opts) {
    const el = document.createElement('div'); el.id = 'pick';
    el.innerHTML = `<h1>${title}</h1><p>${sub}</p><div class="pc">${opts.map((o, i) => `<button data-i="${i}"><b>${o.name}</b><span>${o.line}</span><em>${o.node}</em></button>`).join('')}</div>`;
    document.body.appendChild(el);
    return new Promise((res) => { el.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); el.remove(); res(+b.dataset.i); }); });
  }
  function endCard(title, lines) { cardEl.innerHTML = `<h1>${title}</h1>${lines.map((l) => `<p>${l}</p>`).join('')}`; cardEl.style.transition = 'opacity 1.5s'; cardEl.style.opacity = 1; cardEl.classList.add('end'); }

  // ---- timing meter (net haul): press D, Space or click when the needle is in the pale zone ----
  const needle = meter.querySelector('.needle'), zone = meter.querySelector('.zone'), mh = meter.querySelector('.mh');
  let mRun = null;
  function timing(rounds = 3, title = 'Haul together') {
    meter.style.display = 'block'; meter.querySelector('.mt').textContent = title;
    return new Promise((res) => {
      let hits = 0, tries = 0, t = 0, zc = 0.55, w = 0.2, speed = 0.9;
      mh.textContent = `Press D, Space or click when the needle is in the pale band (${hits}/${rounds})`;
      mRun = {
        update(dt) { t += dt * speed; const x = Math.abs(((t % 2) + 2) % 2 - 1); needle.style.left = `${x * 100}%`; mRun.x = x; },
        press() {
          tries++;
          if (Math.abs(mRun.x - zc) < w / 2) { hits++; meter.classList.remove('miss'); mh.textContent = hits >= rounds ? 'Done.' : `Good. (${hits}/${rounds})`; zc = 0.25 + Math.random() * 0.5; speed += 0.15; }
          else { meter.classList.add('miss'); mh.textContent = 'The net slips. Wait for the band.'; }
          zone.style.left = `${(zc - w / 2) * 100}%`; zone.style.width = `${w * 100}%`;
          if (hits >= rounds) { mRun = null; setTimeout(() => { meter.style.display = 'none'; res(tries); }, 700); }
        },
      };
      mRun.x = 0; zone.style.left = `${(zc - w / 2) * 100}%`; zone.style.width = `${w * 100}%`;
    });
  }
  addEventListener('keydown', (e) => { if (mRun && (e.key.toLowerCase() === 'd' || e.code === 'Space')) { e.preventDefault(); e.stopImmediatePropagation(); mRun.press(); } }, true);
  meter.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (mRun) mRun.press(); });
  addEventListener('pointerdown', (e) => { if (mRun && e.button === 0 && e.target.tagName === 'CANVAS') mRun.press(); }, true);

  // ---- equipment screen (I) ----
  let equipCtx = null;
  function eqRender() {
    const worn = loadout.worn;
    const slots = SLOT_ORDER.map((s) => {
      const id = worn[s], it = id && ITEMS[id];
      return `<div class="eslot ${it ? 'full' : ''}" data-slot="${s}"><em>${SLOT_NAMES[s]}</em><b>${it ? it.icon + ' ' + it.name : '(empty)'}</b></div>`;
    }).join('');
    const bag = [...loadout.bag].filter((id) => !Object.values(worn).includes(id)).map((id) => `<div class="eitem" data-id="${id}" title="${ITEMS[id].desc}"><b>${ITEMS[id].icon}</b>${ITEMS[id].name}<small>${SLOT_NAMES[ITEMS[id].slot]}</small></div>`).join('');
    eq.innerHTML = `<h3>Equipment</h3><div class="eslots">${slots}</div><h4>Carried</h4><div class="ebag">${bag || '<p>Nothing carried.</p>'}</div><p class="eh">Click an item to equip it, or a worn item to take it off. I or Esc closes.</p>`;
  }
  eq.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const it = e.target.closest('.eitem'), sl = e.target.closest('.eslot');
    if (it) { loadout.equip(it.dataset.id, equipCtx.char(), equipCtx); onEquipChange(it.dataset.id, true); eqRender(); }
    else if (sl && loadout.worn[sl.dataset.slot]) { const id = loadout.worn[sl.dataset.slot]; loadout.unequip(sl.dataset.slot, equipCtx.char(), equipCtx); onEquipChange(id, false); eqRender(); }
  });
  function equipOpen(ctx, open = true) { equipCtx = ctx || equipCtx; if (open) { eqRender(); eq.style.display = 'block'; } else eq.style.display = 'none'; }
  addEventListener('keydown', (e) => {
    if (!equipCtx) return;
    if (e.key === 'i' || e.key === 'I') equipOpen(null, eq.style.display === 'none');
    else if (e.key === 'Escape') equipOpen(null, false);
  });
  loadout.on(() => { if (eq.style.display !== 'none') eqRender(); });

  // ---- floating labels (NPC names, quest markers) ----
  const proj = new THREE.Vector3();
  function label(text, cls = '') { const d = el('div', '', 'lab ' + cls, labels); d.textContent = text; return d; }
  function place(d, pos, camera, dy) {
    proj.copy(pos); proj.y += dy; proj.project(camera);
    const vis = proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1;
    d.style.display = vis ? 'block' : 'none';
    d.style.transform = `translate(${(proj.x * 0.5 + 0.5) * innerWidth}px, ${(-proj.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%)`;
  }
  function update(dt) {
    if (tipT > 0) { tipT -= dt; if (tipT <= 0) tipBox.style.display = 'none'; }
    if (dlgDone) { dlgT -= dt; if (dlgT <= 0 && !(voiceAudio && !voiceAudio.ended && voiceAudio.currentTime > 0)) dlgDone(); }
    if (mRun) mRun.update(dt);
  }
  return { objective, say, talking, cutscene, skipLine: () => dlgDone && dlgDone(), tip, tipOff, fade, card, choose, endCard, timing, equipOpen, label, place, update, codex, get equipShown() { return eq.style.display !== 'none'; } };
}
