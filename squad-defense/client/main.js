// Browser client: the ship menu (profile, loadout, mission, passive tree, R&D), keyboard/mouse
// input, fixed-tick loop, HUD. The client only builds an input object for the human each tick;
// the simulation does the rest. Progress (level, tree, resources, gear) is a plain-JSON profile
// in localStorage, turned into a loadout plus modifiers at deploy (src/progression.js buildFor).

import {
  ITEMS, OBJECTIVE_NAMES, OPS, PERSONALITIES, STRATAGEMS, TICK_RATE, TIERS, WEAPONS,
} from '../src/config.js';
import { createMission, step } from '../src/sim.js';
import { makeInputs } from '../src/bots.js';
import { buildSquad } from '../src/mission.js';
import {
  ARMORS, BRANCHES, PRIMARIES, SECONDARIES, CYBER_PARTS, CYBER_SLOTS, DIVISIONS, HELMETS, MAX_LEVEL, PAGE_LEVELS, RESOURCES, RESOURCE_IDS, RESPEC_COST,
  SUPPORT_SLOT_LEVELS, TREE_BY_ID, allocate, applyMission, available, buildFor, canAllocate, canRefund, canResearch, findGear, fixProfile,
  gearCost, gearKind, gearName, modText, nodeText, openCyberSlots, pageOpen, pointsFor, rankFor, recommendedTier, refund, research,
  statsFor, xpToNext,
} from '../src/progression.js';
import { ARMOR_LOOKS, HELMET_LOOKS } from '../art/soldier.js';
import { createRenderer } from './render.js';
import { createTreeView } from './tree.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = createRenderer(canvas, $('mini'));

// ---- Profile and choices ----------------------------------------------------------
const PROFILE_KEY = 'squad-defense-profile';
const CHOICE_KEY = 'squad-defense-loadout';
let profile = fixProfile(load(PROFILE_KEY));
const choice = {
  primary: 'assault_rifle', secondary: 'sidearm', items: ['frag'], stratagems: [],
  mode: 'op', size: 4, tier: null,
  ...(load(CHOICE_KEY) || {}),
};
function load(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function save() {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); localStorage.setItem(CHOICE_KEY, JSON.stringify(choice)); } catch { /* storage may be blocked */ }
}

function randomSeed() { return Math.random().toString(36).slice(2, 8); }
$('seed').value = randomSeed();
$('reroll').onclick = () => { $('seed').value = randomSeed(); };

const AP_NAMES = ['no', 'light', 'medium', 'heavy', 'anti-tank'];
function weaponText(id) {
  const w = WEAPONS[id];
  const ammo = w.infinite ? 'infinite ammo' : `${w.mag} mag`;
  const bits = [`${AP_NAMES[w.ap]} AP`, `${w.dmg}${w.pellets > 1 ? `×${w.pellets}` : ''} dmg`, `${(TICK_RATE / w.rate).toFixed(1)}/s`, `range ${w.range}`, ammo];
  if (w.splash) bits.push('explosive');
  if (w.pierce) bits.push(`pierces ${w.pierce}`);
  return bits.join(' · ');
}
const ITEM_TEXT = { frag: 'Thrown at the cursor. Friendly fire applies.', medkit: 'Heals you and squadmates close by.', ammo: 'Refills ammo for you and squadmates close by.' };
const STRAT_TEXT = {
  resupply: 'Pod heals, refills ammo and one charge of each item.',
  repair: 'Patches the base (or deployables near the beacon in operations).',
  gun_sentry: 'Medium-AP sentry for 60 s. Good against the swarm.',
  rocket_sentry: 'Anti-tank sentry for 60 s. Saves its rockets for big bugs.',
  flame_sentry: 'Short-range heavy-AP flamer sentry for 45 s. Holds a chokepoint.',
  minefield: 'Five mines around the beacon. Hurt squadmates too.',
  at_mines: 'Three anti-tank mines. Only big bugs set them off.',
  barricades: 'A row of three barricades across your throw. Bugs path around or smash through.',
  tar_pit: 'Tar that slows bugs for 45 s.',
  rocket_drop: 'Drops two single-shot anti-tank rocket tubes. Anyone can grab one; you get your secondary back after firing.',
  railgun_drop: 'Drops an anti-tank Railgun next to you; it replaces your secondary.',
  napalm: 'Big anti-tank blast after a short delay. Mind your squad.',
  sentry_drop: 'Drops a heavy sentry for 40 s.',
};
const ROLE_COLOR = Object.fromEntries(BRANCHES.map((b) => [b.role, b.color]));
const dot = (c) => `<span class="dot" style="background:${c}"></span>`;
const short = (ids, table) => (ids.length ? ids.map((id) => table[id]?.name ?? id).join(', ') : 'none');
function lockText(gid) {
  const f = findGear(gid);
  if (!f) return 'locked';
  return `R&D: ${f.div.name}, page ${f.page + 1}`;
}

// A list of options; locked ones show where they come from.
function optionGrid(el, ids, label, desc, isOn, onClick, isLocked = () => null) {
  el.innerHTML = '';
  for (const id of ids) {
    const lock = isLocked(id);
    const d = document.createElement('div');
    d.className = 'opt' + (isOn(id) ? ' on' : '') + (lock ? ' lock' : '');
    d.innerHTML = `<div class="t">${label(id)}${lock ? `<span class="lk">🔒 ${lock}</span>` : ''}</div><div class="d">${desc(id)}</div>`;
    if (!lock) d.onclick = () => { onClick(id); renderMenu(); };
    el.appendChild(d);
  }
}
function toggle(list, id, max) {
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  else { list.push(id); if (list.length > max) list.shift(); }
}

const MODES = {
  op: { name: 'Operation', desc: 'Large map. Clear the objectives while the swarm escalates, then extract.' },
  defense: { name: 'Hold the base', desc: 'Survive the waves around your base, then extract.' },
};

function clampChoice(av, mods) {
  if (!av.primary.includes(choice.primary)) choice.primary = av.primary[0];
  if (!av.secondary.includes(choice.secondary)) choice.secondary = av.secondary[0];
  choice.items = choice.items.filter((x) => av.items.includes(x)).slice(0, mods.itemSlots);
  if (!choice.items.length) choice.items = av.items.slice(0, mods.itemSlots);
  choice.stratagems = choice.stratagems.filter((x) => av.stratagems.includes(x)).slice(0, mods.supportSlots);
  if (!MODES[choice.mode]) choice.mode = 'op';
  if (![4, 8, 12].includes(choice.size)) choice.size = 4;
  if (choice.tier == null || !TIERS[choice.tier]) choice.tier = recommendedTier(profile.level);
}

function renderMenu() {
  const av = available(profile);
  const mods = statsFor(profile);
  clampChoice(av, mods);
  const lockW = (w) => (av.primary.includes(w) || av.secondary.includes(w) ? null : lockText(`w:${w}`));
  optionGrid($('primary'), PRIMARIES, (id) => WEAPONS[id].name, weaponText, (id) => id === choice.primary, (id) => { choice.primary = id; }, lockW);
  optionGrid($('secondary'), SECONDARIES, (id) => WEAPONS[id].name, weaponText, (id) => id === choice.secondary, (id) => { choice.secondary = id; }, lockW);
  // support calls
  const nextSlot = SUPPORT_SLOT_LEVELS.find((l) => l > profile.level);
  $('supportHint').textContent = mods.supportSlots
    ? `Pick up to ${mods.supportSlots}. Called in with 1 to ${mods.supportSlots} at the cursor; the helmet light shows their colors.${nextSlot ? ` Next slot at level ${nextSlot}.` : ''}`
    : 'A level 1 cadet brings no support calls. Your first slot opens at level 2, and R&D unlocks the calls.';
  optionGrid($('strats'), Object.keys(STRATAGEMS), (id) => `${dot(ROLE_COLOR[STRATAGEMS[id].role])}${STRATAGEMS[id].name}`,
    (id) => `${STRAT_TEXT[id]} ${STRATAGEMS[id].kind === 'charge' ? `${STRATAGEMS[id].charges + (mods.charges ?? 0)} charges.` : `Cooldown ${STRATAGEMS[id].cooldown / TICK_RATE} s.`}`,
    (id) => choice.stratagems.includes(id), (id) => { if (mods.supportSlots) toggle(choice.stratagems, id, mods.supportSlots); },
    (id) => (av.stratagems.includes(id) ? (mods.supportSlots ? null : 'no slot yet') : lockText(`s:${id}`)));
  $('itemsHint').textContent = `Pick up to ${mods.itemSlots}. Used with Z and X.`;
  optionGrid($('items'), Object.keys(ITEMS), (id) => ITEMS[id].name, (id) => `${ITEM_TEXT[id]} ${ITEMS[id].charges + (mods.itemCharges ?? 0) + (id === 'frag' ? mods.frag ?? 0 : 0)} uses.`,
    (id) => choice.items.includes(id), (id) => toggle(choice.items, id, mods.itemSlots), (id) => (av.items.includes(id) ? null : lockText(`i:${id}`)));
  // gear
  optionGrid($('armors'), Object.keys(ARMORS), (id) => ARMORS[id].name, (id) => modText(ARMORS[id].mods) || 'No perks.', (id) => profile.gear.armor === id,
    (id) => { profile.gear.armor = id; profile.gear.look.armor = ARMORS[id].look; }, (id) => (av.armor.includes(id) ? null : lockText(`a:${id}`)));
  optionGrid($('helmets'), Object.keys(HELMETS), (id) => HELMETS[id].name, (id) => modText(HELMETS[id].mods) || 'No perks.', (id) => profile.gear.helmet === id,
    (id) => { profile.gear.helmet = id; profile.gear.look.helmet = HELMETS[id].look; }, (id) => (av.helmet.includes(id) ? null : lockText(`h:${id}`)));
  const slots = openCyberSlots(profile);
  optionGrid($('cyber'), Object.keys(CYBER_PARTS), (id) => `${CYBER_PARTS[id].name} <span class="lk">${CYBER_SLOTS[CYBER_PARTS[id].slot].name}</span>`,
    (id) => CYBER_PARTS[id].text ?? modText(CYBER_PARTS[id].mods), (id) => profile.gear.cyber[CYBER_PARTS[id].slot] === id,
    (id) => { const sl = CYBER_PARTS[id].slot; profile.gear.cyber[sl] = profile.gear.cyber[sl] === id ? undefined : id; },
    (id) => (!av.cyber.includes(id) ? lockText(`c:${id}`) : !slots.includes(CYBER_PARTS[id].slot) ? 'slot not open on the tree' : null));
  fillSelect($('lookArmor'), Object.keys(ARMOR_LOOKS).filter((k) => k === 'cadet' || av.armor.includes(k)), (k) => ARMOR_LOOKS[k].name, profile.gear.look.armor, (v) => { profile.gear.look.armor = v; save(); });
  fillSelect($('lookHelmet'), Object.keys(HELMET_LOOKS).filter((k) => k === 'cadet' || av.helmet.includes(k)), (k) => HELMET_LOOKS[k].name, profile.gear.look.helmet, (v) => { profile.gear.look.helmet = v; save(); });
  // mission
  optionGrid($('modes'), Object.keys(MODES), (id) => MODES[id].name, (id) => MODES[id].desc, (id) => id === choice.mode, (id) => { choice.mode = id; });
  const rec = recommendedTier(profile.level);
  $('tierHint').textContent = `Recommended for level ${profile.level}: ${TIERS[rec].name}. Higher tiers bring more and tougher bugs.`;
  optionGrid($('tiers'), TIERS.map((_, i) => i), (i) => `${i + 1}. ${TIERS[i].name}${i === rec ? ' <span class="lk">recommended</span>' : ''}`,
    (i) => `For level ${TIERS[i].level} and up.${TIERS[i].boss ? '' : ' No Broodmothers.'}`, (i) => i === choice.tier, (i) => { choice.tier = i; });
  for (const b of $('sizes').querySelectorAll('button')) b.classList.toggle('on', Number(b.dataset.size) === choice.size);
  $('cntSupport').textContent = `${choice.stratagems.length}/${mods.supportSlots}`;
  $('cntItems').textContent = `${choice.items.length}/${mods.itemSlots}`;
  // home
  const pts = pointsFor(profile.level) - (profile.tree.length - 1);
  $('rankName').textContent = `${rankFor(profile.level)} · level ${profile.level}`;
  $('pointsHint').textContent = pts > 0 ? `${pts} tree point${pts > 1 ? 's' : ''} to spend ›` : 'Ship ›';
  const need = xpToNext(profile.level);
  $('xpFill').style.width = profile.level >= MAX_LEVEL ? '100%' : `${(100 * profile.xp) / need}%`;
  $('xpText').textContent = profile.level >= MAX_LEVEL ? 'Max level' : `${profile.xp} / ${need} XP to level ${profile.level + 1}`;
  $('bankRow').innerHTML = RESOURCE_IDS.map((r) => `<span>${dot(RESOURCES[r].color)} ${RESOURCES[r].name} <b>${profile.bank[r]}</b></span>`).join('');
  $('cntPoints').textContent = pts > 0 ? `${pts} to spend` : '';
  $('sumMission').textContent = `${MODES[choice.mode].name} · ${TIERS[choice.tier].name}`;
  $('sumMissionSub').textContent = `Squad of ${choice.size} (bots fill empty slots) · ${MODES[choice.mode].desc}`;
  $('sumLoadout').innerHTML = [
    ['Weapons', `${WEAPONS[choice.primary].name} + ${WEAPONS[choice.secondary].name}`],
    ['Support', choice.stratagems.length ? choice.stratagems.map((id) => `${dot(ROLE_COLOR[STRATAGEMS[id].role])}${STRATAGEMS[id].name}`).join(', ') : mods.supportSlots ? 'none picked' : 'no slots yet (level 2)'],
    ['Items', short(choice.items, ITEMS)],
    ['Gear', `${ARMORS[profile.gear.armor].name}, ${HELMETS[profile.gear.helmet].name}`],
  ].map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`).join('');
  renderRnd();
  renderNodeCard();
  save();
}

function fillSelect(el, keys, label, value, onChange) {
  el.innerHTML = keys.map((k) => `<option value="${k}"${k === value ? ' selected' : ''}>${label(k)}</option>`).join('');
  el.onchange = () => onChange(el.value);
}

// ---- Ship: passive tree and R&D -------------------------------------------------------
let selectedNode = null;
const treeView = createTreeView($('tree'), () => profile, (n) => { selectedNode = n.id; renderNodeCard(); });
$('treeIn').onclick = () => treeView.zoomIn();
$('treeOut').onclick = () => treeView.zoomOut();
$('treeHome').onclick = () => treeView.home();

function renderNodeCard() {
  const card = $('nodeCard');
  const n = selectedNode && TREE_BY_ID[selectedNode];
  if (!n) { card.innerHTML = '<div class="msub">Tap a node to see what it does. Drag to pan, pinch or scroll to zoom. You start in the center; each level gives one point.</div>'; return; }
  const branch = BRANCHES.find((b) => b.id === n.branch);
  const taken = profile.tree.includes(n.id);
  const kind = n.kind === 'keystone' ? 'Keystone' : n.kind === 'notable' ? 'Notable' : n.kind === 'start' ? 'Start' : 'Node';
  let action = '';
  if (!taken && canAllocate(profile, n.id)) action = '<button type="button" id="nodeTake">Take this node</button>';
  else if (taken && n.id !== 'start') action = canRefund(profile, n.id) ? `<button class="ghost" type="button" id="nodeRefund">Refund (${RESPEC_COST} scrap)</button>` : `<span class="cost">Refund costs ${RESPEC_COST} scrap and must not cut off other nodes.</span>`;
  else if (!taken) action = `<span class="cost">${pointsFor(profile.level) - (profile.tree.length - 1) > 0 ? 'Take a node next to it first.' : 'No points left. Level up to earn more.'}</span>`;
  card.innerHTML = `<div class="kicker"><span>${kind}${branch ? ` · ${dot(branch.color)} ${branch.name}` : ''}</span><span>${taken ? 'taken' : ''}</span></div><div class="mtitle" style="font-size:18px">${n.name}</div><div class="msub">${nodeText(n) || 'Where every cadet starts.'}</div><div class="row2" style="margin-top:10px">${action}</div>`;
  if ($('nodeTake')) $('nodeTake').onclick = () => { allocate(profile, n.id); renderMenu(); };
  if ($('nodeRefund')) $('nodeRefund').onclick = () => { refund(profile, n.id); renderMenu(); };
}

function costText(c) { return Object.entries(c).map(([r, v]) => `${v} ${RESOURCES[r].name.toLowerCase()}`).join(' + '); }
function renderRnd() {
  const html = DIVISIONS.map((div) => {
    const pages = div.pages.map((page, pi) => {
      if (!page.length) return '';
      const open = pageOpen(profile, div, pi);
      const rows = page.map((g) => {
        const owned = profile.owned.includes(g);
        const can = canResearch(profile, g);
        const right = owned ? '<span class="own">✓ owned</span>' : open ? `<button type="button" data-research="${g}"${can ? '' : ' disabled style="opacity:.45"'}>Research</button>` : '';
        return `<div class="gear"><div><div>${gearName(g)}</div><div class="gk">${gearKind(g)}${owned ? '' : ` · ${costText(gearCost(div, pi))}`}</div></div>${right}</div>`;
      }).join('');
      const why = open ? '' : profile.level < PAGE_LEVELS[pi] ? ` · opens at level ${PAGE_LEVELS[pi]}` : ' · own half of the page before';
      return `<div class="page"><div class="ph">Page ${pi + 1}${why}</div>${rows}</div>`;
    }).join('');
    return `<div class="div"><h3>${div.name}</h3><div class="theme">${div.theme}${div.locked ? '' : ` · main resource: ${RESOURCES[div.res].name.toLowerCase()}`}</div>${div.locked ? '<p class="hint">Vehicles and mechs come after the ship hub milestone.</p>' : pages}</div>`;
  }).join('');
  $('rnd').innerHTML = `<div class="bank" style="margin-bottom:12px">${RESOURCE_IDS.map((r) => `<span>${dot(RESOURCES[r].color)} ${RESOURCES[r].name} <b>${profile.bank[r]}</b></span>`).join('')}</div>${html}`;
  for (const b of $('rnd').querySelectorAll('[data-research]')) b.onclick = () => { if (research(profile, b.dataset.research)) renderMenu(); };
}

// ---- Tabs ----------------------------------------------------------------------------
function showTab(name) {
  for (const sec of document.querySelectorAll('#menu .tab')) sec.classList.toggle('hidden', sec.id !== `tab-${name}`);
  for (const b of $('tabbar').querySelectorAll('button')) b.classList.toggle('on', b.dataset.tab === name);
  document.querySelector('#menu .mbody').scrollTop = 0;
  if (name === 'ship' && !document.querySelector('#tab-ship .sub-page[data-sub="tree"]').classList.contains('hidden')) treeView.start(); else treeView.stop();
}
function showSub(seg, name) {
  const tab = $(seg).closest('.tab');
  for (const pg of tab.querySelectorAll('.sub-page')) pg.classList.toggle('hidden', pg.dataset.sub !== name);
  for (const b of $(seg).querySelectorAll('button')) b.classList.toggle('on', b.dataset.sub === name);
  if (seg === 'shipSeg') { if (name === 'tree') treeView.start(); else treeView.stop(); }
}
for (const b of $('tabbar').querySelectorAll('button')) b.onclick = () => showTab(b.dataset.tab);
for (const seg of ['loadoutSeg', 'shipSeg']) for (const b of $(seg).querySelectorAll('button')) b.onclick = () => showSub(seg, b.dataset.sub);
for (const b of $('sizes').querySelectorAll('button')) b.onclick = () => { choice.size = Number(b.dataset.size); renderMenu(); };
for (const el of document.querySelectorAll('#menu [data-go]')) el.onclick = () => showTab(el.dataset.go);
// prototype testing helpers (Mission > Advanced)
$('devLevel').onclick = () => { profile.level = Math.min(MAX_LEVEL, profile.level + 5); profile.xp = 0; choice.tier = null; renderMenu(); };
$('devRes').onclick = () => { for (const r of RESOURCE_IDS) profile.bank[r] += 500; renderMenu(); };
$('devReset').onclick = () => { profile = fixProfile(null); choice.tier = null; choice.stratagems = []; renderMenu(); };
renderMenu();

// ---- Mission --------------------------------------------------------------------
let state = null;
let human = null;
let prev = new Map();
let acc = 0, last = 0, paused = false, running = false;
let banner = { text: '', sub: '', until: 0 };
let lastSeed = '', lastSize = 4, lastMode = 'op', lastTier = 0;
let breachShownUntil = 0;
let rewarded = false;

function deploy(seed, size, mode, tier) {
  lastSeed = seed; lastSize = size; lastMode = mode; lastTier = tier;
  const build = buildFor(profile, choice);
  const players = buildSquad(seed, size, { ...build, name: 'You' });
  state = createMission({ seed, mode, tier, players });
  rewarded = false;
  renderer.reset();
  $('obj').classList.toggle('hidden', mode !== 'op');
  $('mini').classList.toggle('hidden', mode !== 'op');
  human = state.players[0];
  prev = new Map();
  acc = 0; last = performance.now(); paused = false; running = true;
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('pause').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (mode === 'op') showBanner('Boots on the ground', 'Finish every objective (top left), grab loot on the way, then reach the landing zone. Only loot you carry out counts.', 7);
  else showBanner('Dig in', human.strats.length ? `Call in support (1-${human.strats.length}) before the wave. Bugs come from the pulsing hives. Enter starts the wave early.` : 'Find cover near the base. Bugs come from the pulsing hives. Enter starts the wave early.', 6);
  requestAnimationFrame(frame);
}

$('deploy').onclick = () => deploy($('seed').value.trim() || randomSeed(), choice.size, choice.mode, choice.tier);
$('again').onclick = () => deploy(lastSeed, lastSize, lastMode, lastTier);
$('newMission').onclick = () => { $('over').classList.add('hidden'); $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); $('seed').value = randomSeed(); renderMenu(); showTab('home'); };
$('resume').onclick = () => setPaused(false);
$('quit').onclick = () => { running = false; $('pause').classList.add('hidden'); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden'); showTab('home'); };

function setPaused(v) {
  paused = v;
  $('pause').classList.toggle('hidden', !v);
  last = performance.now();
}

function showBanner(text, sub = '', seconds = 3) { banner = { text, sub, until: performance.now() + seconds * 1000 }; }

// ---- Input -----------------------------------------------------------------------
const keys = new Set();
const mouse = { sx: 0, sy: 0, down: false };
let pending = {}; // edge-triggered actions waiting for the next tick

addEventListener('keydown', (e) => {
  if (!running) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { setPaused(!paused); return; }
  if (e.repeat) { keys.add(e.code); return; }
  keys.add(e.code);
  const [wx, wy] = renderer.toWorld(mouse.sx, mouse.sy);
  if (k === 'r') pending.reload = true;
  else if (k === 'q') pending.swap = true;
  else if (k === 'enter') pending.ready = true;
  else if (k >= '1' && k <= '5') pending.strat = { slot: Number(k) - 1, x: wx, y: wy };
  else if (k === 'z' || k === 'x') pending.item = k === 'z' ? 0 : 1;
  if (['Tab', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.down = false; });
canvas.addEventListener('mousemove', (e) => { mouse.sx = e.clientX; mouse.sy = e.clientY; });
canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouse.down = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function humanInput() {
  const [ax, ay] = renderer.toWorld(mouse.sx, mouse.sy);
  const inp = {
    mx: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
    my: (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0),
    run: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    ax, ay, fire: mouse.down,
    ...pending,
  };
  pending = {};
  return inp;
}

// ---- Loop ------------------------------------------------------------------------
const STEP_MS = 1000 / TICK_RATE;

function snapshot() {
  prev = new Map();
  for (const e of state.enemies) prev.set(e.id, [e.x, e.y]);
  for (const s of state.shots) prev.set(s.id, [s.x, s.y]);
  for (const p of state.players) prev.set(`p${p.id}`, [p.x, p.y]);
}

function frame(now) {
  if (!running) return;
  if (!paused) {
    acc += Math.min(250, now - last);
    last = now;
    while (acc >= STEP_MS && !state.result) {
      snapshot();
      const inputs = makeInputs(state, { [human.id]: humanInput() });
      step(state, inputs);
      renderer.addEvents(state);
      announce(state);
      acc -= STEP_MS;
    }
  } else last = now;
  const [mxw, myw] = renderer.toWorld(mouse.sx, mouse.sy);
  const view = {
    humanId: human.id,
    mouse: { x: mxw, y: myw },
    showExtract: state.op ? true : state.waveIndex >= state.waves.length,
  };
  renderer.draw(state, prev, state.result ? 1 : Math.min(1, acc / STEP_MS), view);
  drawHud();
  if (state.result) { gameOver(); return; }
  requestAnimationFrame(frame);
}

function announce(s) {
  for (const e of s.events) {
    if (e.type === 'wave') {
      const w = s.waves[e.wave - 1];
      showBanner(`Wave ${e.wave} of ${s.waves.length}`, w.boss ? 'A Broodmother is coming.' : `${w.theme} wave`, 3);
    } else if (e.type === 'cleared' && e.wave < s.waves.length) showBanner(`Wave ${e.wave} cleared`, '+1 reinforcement', 3);
    else if (e.type === 'extract_open') showBanner('Extraction open', 'Get to the green landing zone. Someone has to stand in it to call the dropship.', 6);
    else if (e.type === 'extract_called') showBanner('Dropship inbound', `Hold the zone for ${Math.round((e.at - s.tick) / TICK_RATE)} seconds. Only those inside get out.`, 4);
    else if (e.type === 'objective_done') showBanner('Objective complete', `${OBJECTIVE_NAMES[e.kind]}. +1 reinforcement, and a scrap cache was left there. The swarm noticed.`, 4);
    else if (e.type === 'upload_start') showBanner('Upload started', 'Keep the terminal alive. If it falls, the upload restarts.', 4);
    else if (e.type === 'terminal_down') showBanner('Terminal destroyed', 'It reboots damaged. The upload starts over.', 4);
    else if (e.type === 'sample_taken' && e.id === human.id) showBanner('You have the sample', 'It slows you and you cannot run. Get it to the landing zone.', 4);
    else if (e.type === 'sample_dropped') showBanner('Sample dropped', 'Pick it back up.', 3);
    else if (e.type === 'breach_warn') { if (!breachShownUntil || performance.now() > breachShownUntil) { breachShownUntil = performance.now() + 8000; showBanner('Bug breach!', 'The ground is opening near you.', 2); } }
    else if (e.type === 'heat' && e.heat >= 4 && e.heat % 2 === 0) showBanner(`Threat level ${e.heat}`, e.heat >= 6 ? 'Broodmothers are on the move.' : 'Breaches come faster now.', 3);
    else if (e.type === 'pickup' && e.id === human.id) showBanner(`${WEAPONS[e.weapon].name} picked up`, 'It replaces your secondary (Q to swap).', 3);
    else if (e.type === 'player_down' && e.id === human.id) showBanner('You are down', s.reinforcements > 0 ? 'Reinforcing in a few seconds...' : 'No reinforcements left.', 3);
  }
}

function fmtTime(ticks) {
  const t = Math.max(0, Math.ceil(ticks / TICK_RATE));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function drawHud() {
  const s = state;
  let phase;
  if (s.phase === 'prep') phase = `Build phase <b>${fmtTime(s.phaseEndsAt - s.tick)}</b>`;
  else if (s.phase === 'intermission') phase = `Next wave in <b>${fmtTime(s.phaseEndsAt - s.tick)}</b>`;
  else if (s.phase === 'wave') phase = `Wave <b>${s.waveIndex}/${s.waves.length}</b> · ${s.enemies.length} bugs`;
  else if (s.phase === 'op') phase = `Time left <b>${fmtTime(OPS.timeLimit - s.tick)}</b>`;
  else phase = s.extract.calledAt ? `Dropship in <b>${fmtTime(s.extract.arriveAt - s.tick)}</b>` : '<b>Reach the landing zone</b>';
  const baseOrHeat = s.base ? `<span>Base <b>${Math.max(0, Math.round((100 * s.base.hp) / s.base.maxHp))}%</b></span>` : `<span>Threat <b>${s.op.heat}</b>/${OPS.heatMax}</span>`;
  $('top').innerHTML = `${phase}${baseOrHeat}<span>Reinforcements <b>${s.reinforcements}</b></span><span>Loot ${RESOURCE_IDS.filter((r) => r === 'scrap' || s.players.some((p) => p.loot[r])).map((r) => `${dot(RESOURCES[r].color)}<b>${human.loot[r]}</b>`).join(' ')} · squad <b>${s.players.reduce((a, p) => a + p.loot.scrap, 0)}</b> scrap</span>`;
  if (s.op) drawObjectives(s);

  $('squad').innerHTML = s.players.map((p) => {
    const st = p.alive ? `${Math.round(p.hp)}/${p.maxHp}` : 'down';
    const who = p.id === human.id ? `<b>You</b> · L${p.level ?? '?'}` : `${p.name} · L${p.level ?? '?'}${p.personality ? ` <span style="color:var(--dim)">(${PERSONALITIES[p.personality].name})</span>` : ''}`;
    const lights = p.strats.map((st) => ROLE_COLOR[STRATAGEMS[st.id].role]).map((c) => `<span class="dot" style="background:${c};width:7px;height:7px"></span>`).join('');
    return `<div class="row"><span>${lights || dot('#555')} ${who}</span><span>${p.carrying ? '◆ ' : ''}${st}</span></div>`;
  }).join('');

  const g = human.guns[human.slot];
  const w = WEAPONS[g.id];
  const reload = g.reloadLeft > 0 ? `<div class="meter"><div style="width:${100 - (100 * g.reloadLeft) / w.reload}%;background:#ffe58a"></div></div>` : '';
  const slots = [];
  slots.push(`<div class="slot"><span class="k">Q</span>${w.name} <span class="n">AP ${w.ap}</span><br><span class="n">${g.mag}/${w.mag} · ${w.infinite ? '∞' : g.reserve}</span>${reload}</div>`);
  slots.push(`<div class="slot"><span class="k">⇧</span>Stamina<div class="meter"><div style="width:${(100 * human.stamina) / (100 * (1 + (human.mods.stamina ?? 0)))}%;background:${human.exhausted ? '#ff6b5a' : '#7fd0ff'}"></div></div></div>`);
  human.items.forEach((it, i) => slots.push(`<div class="slot ${it.charges ? '' : 'off'}"><span class="k">${i ? 'X' : 'Z'}</span>${ITEMS[it.id].name}<br><span class="n">${it.charges} left</span></div>`));
  human.strats.forEach((st, i) => {
    const def = STRATAGEMS[st.id];
    const cd = st.readyAt - s.tick;
    let status = cd > 0 ? fmtTime(cd) : 'ready';
    if (st.charges !== null) status = `${st.charges} left${cd > 0 && st.charges ? ` · ${fmtTime(cd)}` : ''}`;
    slots.push(`<div class="slot ${cd > 0 || st.charges === 0 ? 'off' : ''}"><span class="k">${i + 1}</span>${def.name}<br><span class="n">${status}</span></div>`);
  });
  $('bottom').innerHTML = slots.join('');

  const show = performance.now() < banner.until;
  $('banner').innerHTML = show ? `${banner.text}<small>${banner.sub}</small>` : '';
}

function drawObjectives(s) {
  const rows = s.op.objectives.map((o) => {
    let detail = '';
    if (o.type === 'nests') detail = `${o.progress}/${o.need} nests`;
    else if (o.type === 'uplink' || o.type === 'terminal') detail = `${Math.floor((100 * o.progress) / o.need)}%${o.type === 'terminal' && o.status === 'idle' && !o.done ? ' · go to it' : ''}`;
    else if (o.type === 'sample') detail = o.done ? '' : o.carrier ? 'carried' : 'on the ground';
    const bar = !o.done && o.need > 1 ? `<div class="meter"><div style="width:${(100 * o.progress) / o.need}%"></div></div>` : '';
    return `<div class="${o.done ? 'done' : ''}">${o.done ? '✓' : '○'} ${OBJECTIVE_NAMES[o.type]} <span style="color:var(--dim)">${detail}</span>${bar}</div>`;
  });
  const all = s.op.objectives.every((o) => o.done);
  const ex = s.extract.calledAt ? `Dropship in ${fmtTime(s.extract.arriveAt - s.tick)}: stay in the zone` : all ? 'Go to the landing zone (green on the map)' : 'Landing zone locked until all objectives are done';
  rows.push(`<div style="margin-top:4px;color:${all ? 'var(--accent)' : 'var(--dim)'}">${all ? '○' : '·'} ${ex}</div>`);
  $('obj').innerHTML = `<div style="color:var(--dim);text-transform:uppercase;font-size:11px;letter-spacing:1px">Objectives</div>${rows.join('')}`;
}

function gameOver() {
  running = false;
  const s = state;
  $('overTitle').textContent = s.result === 'win' ? 'Extracted' : 'Mission failed';
  $('overSub').textContent = `${s.endReason}. ${TIERS[s.tier]?.name ?? ''} · seed ${s.seed}, ${s.players.length} players, ${fmtTime(s.tick)} played${s.base ? `, base at ${Math.round((100 * s.base.hp) / s.base.maxHp)}%` : `, ${s.op.objectives.filter((o) => o.done).length}/${s.op.objectives.length} objectives`}.`;
  if (!rewarded) {
    rewarded = true;
    const before = profile.level;
    const r = applyMission(profile, {
      result: s.result, extracted: human.extracted,
      objectivesDone: s.op ? s.op.objectives.filter((o) => o.done).length : 0,
      threat: s.op ? s.op.heat : 0, waves: s.base ? Math.max(0, s.waveIndex - (s.result === 'win' ? 0 : 1)) : 0,
      loot: human.loot,
    });
    choice.tier = choice.tier === recommendedTier(before) ? null : choice.tier;
    save();
    const loot = Object.entries(r.banked).map(([k, v]) => `${dot(RESOURCES[k].color)} ${v} ${RESOURCES[k].name.toLowerCase()}`).join(' · ');
    const lost = RESOURCE_IDS.filter((k) => human.loot[k] && !human.extracted).map((k) => `${human.loot[k]} ${RESOURCES[k].name.toLowerCase()}`).join(', ');
    $('overRewards').innerHTML = `<div class="big">+${r.xp} XP${r.levelsGained ? ` · Level ${profile.level}! (${rankFor(profile.level)})` : ''}</div>`
      + `<div class="msub">${loot ? `Banked: ${loot}` : 'Nothing banked.'}${lost ? ` Lost with you: ${lost} (loot only counts if you extract).` : ''}</div>`
      + (r.levelsGained ? `<div class="msub">${r.levelsGained} new tree point${r.levelsGained > 1 ? 's' : ''} to spend on the ship.${r.newSlots ? ' A new support call slot is open!' : ''}</div>` : '');
  }
  const rows = s.players.map((p) => `<tr><td>${p.id === human.id ? 'You' : `${p.name}${p.personality ? ` (${PERSONALITIES[p.personality].name})` : ''}`} · L${p.level ?? '?'}</td><td>${WEAPONS[p.loadout.primary].name}</td><td>${p.stats.kills}</td><td>${Math.round(p.stats.damage + p.stats.deviceDamage)}</td><td>${Math.round(p.stats.teamDamage)}</td><td>${p.stats.deaths}</td><td>${p.extracted ? 'yes' : ''}</td></tr>`);
  $('overStats').innerHTML = `<tr><th>Player</th><th>Main weapon</th><th>Kills</th><th>Damage</th><th>Team damage</th><th>Deaths</th><th>Extracted</th></tr>${rows.join('')}`;
  $('over').classList.remove('hidden');
  $('hud').classList.add('hidden');
}
