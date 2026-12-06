// Browser client: loadout menu, keyboard/mouse input, fixed-tick loop, HUD.
// The client only builds an input object for the human each tick; the simulation does the rest.

import {
  CLASSES, CLASS_IDS, ITEMS, ITEM_IDS, LOADOUT_SLOTS, OBJECTIVE_NAMES, OPS, PERSONALITIES,
  STRATAGEMS, STRATAGEM_IDS, TICK_RATE, WEAPONS,
} from '../src/config.js';
import { createMission, step } from '../src/sim.js';
import { makeInputs } from '../src/bots.js';
import { buildSquad } from '../src/mission.js';
import { createRenderer } from './render.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = createRenderer(canvas, $('mini'));

// ---- Loadout menu ---------------------------------------------------------------
const choice = {
  cls: 'assault',
  primary: null, secondary: null,
  items: ['frag', 'medkit'], stratagems: ['resupply', 'gun_sentry', 'minefield', 'napalm'],
  mode: 'op', size: 4,
};
try { Object.assign(choice, JSON.parse(localStorage.getItem('squad-defense-loadout') || '{}')); } catch { /* ignore */ }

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

function optionGrid(el, ids, label, desc, isOn, onClick) {
  el.innerHTML = '';
  for (const id of ids) {
    const d = document.createElement('div');
    d.className = 'opt' + (isOn(id) ? ' on' : '');
    d.innerHTML = `<div class="t">${label(id)}</div><div class="d">${desc(id)}</div>`;
    d.onclick = () => { onClick(id); renderMenu(); };
    el.appendChild(d);
  }
}

function toggle(list, id, max) {
  const i = list.indexOf(id);
  if (i >= 0) { if (list.length > 1) list.splice(i, 1); }
  else { list.push(id); if (list.length > max) list.shift(); }
}

function renderMenu() {
  const c = CLASSES[choice.cls];
  if (!c.primary.includes(choice.primary)) choice.primary = c.primary[0];
  if (!c.secondary.includes(choice.secondary)) choice.secondary = c.secondary[0];
  optionGrid($('classes'), CLASS_IDS, (id) => `<span class="dot" style="background:${CLASSES[id].color}"></span>${CLASSES[id].name}`,
    (id) => `${CLASSES[id].blurb}<br>${CLASSES[id].perkText}`, (id) => id === choice.cls, (id) => { choice.cls = id; });
  optionGrid($('primary'), c.primary, (id) => WEAPONS[id].name, weaponText, (id) => id === choice.primary, (id) => { choice.primary = id; });
  optionGrid($('secondary'), c.secondary, (id) => WEAPONS[id].name, weaponText, (id) => id === choice.secondary, (id) => { choice.secondary = id; });
  const itemText = { frag: 'Thrown at the cursor. Friendly fire applies.', medkit: 'Heals you and squadmates close by.', ammo: 'Refills ammo for you and squadmates close by.' };
  optionGrid($('items'), ITEM_IDS, (id) => ITEMS[id].name, (id) => `${itemText[id]} ${ITEMS[id].charges} uses.`, (id) => choice.items.includes(id), (id) => toggle(choice.items, id, LOADOUT_SLOTS.items));
  const stratText = {
    resupply: 'Pod heals, refills ammo and one charge of each item.',
    repair: 'Patches the base (or devices near the beacon in operations).',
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
  optionGrid($('strats'), STRATAGEM_IDS, (id) => STRATAGEMS[id].name,
    (id) => `${stratText[id]} ${STRATAGEMS[id].kind === 'charge' ? `${STRATAGEMS[id].charges} charges.` : `Cooldown ${STRATAGEMS[id].cooldown / TICK_RATE} s.`}`,
    (id) => choice.stratagems.includes(id), (id) => toggle(choice.stratagems, id, LOADOUT_SLOTS.stratagems));
  renderMenuMore();
}

const MODES = {
  op: { name: 'Operation', desc: 'Large map. Clear the objectives while the swarm escalates, then extract.' },
  defense: { name: 'Hold the base', desc: 'Survive the waves around your base, then extract.' },
};
const short = (ids, table) => ids.map((id) => table[id]?.name ?? id).join(', ');

function renderMenuMore() {
  if (!MODES[choice.mode]) choice.mode = 'op';
  if (![4, 8, 12].includes(choice.size)) choice.size = 4;
  optionGrid($('modes'), Object.keys(MODES), (id) => MODES[id].name, (id) => MODES[id].desc, (id) => id === choice.mode, (id) => { choice.mode = id; });
  for (const b of $('sizes').querySelectorAll('button')) b.classList.toggle('on', Number(b.dataset.size) === choice.size);
  $('cntSupport').textContent = `${choice.stratagems.length}/${LOADOUT_SLOTS.stratagems}`;
  $('cntItems').textContent = `${choice.items.length}/${LOADOUT_SLOTS.items}`;
  $('sumMission').textContent = MODES[choice.mode].name;
  $('sumMissionSub').textContent = `Squad of ${choice.size} (bots fill empty slots) · ${MODES[choice.mode].desc}`;
  const c = CLASSES[choice.cls];
  $('sumLoadout').innerHTML = [
    ['Class', `<span class="dot" style="background:${c.color}"></span>${c.name}`],
    ['Weapons', `${WEAPONS[choice.primary].name} + ${WEAPONS[choice.secondary].name}`],
    ['Support', short(choice.stratagems, STRATAGEMS)],
    ['Items', short(choice.items, ITEMS)],
  ].map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`).join('');
  try { localStorage.setItem('squad-defense-loadout', JSON.stringify(choice)); } catch { /* storage may be blocked */ }
}

function showTab(name) {
  for (const sec of document.querySelectorAll('#menu .tab')) sec.classList.toggle('hidden', sec.id !== `tab-${name}`);
  for (const b of $('tabbar').querySelectorAll('button')) b.classList.toggle('on', b.dataset.tab === name);
  document.querySelector('#menu .mbody').scrollTop = 0;
}
function showSub(name) {
  for (const pg of document.querySelectorAll('#tab-loadout .sub-page')) pg.classList.toggle('hidden', pg.dataset.sub !== name);
  for (const b of $('loadoutSeg').querySelectorAll('button')) b.classList.toggle('on', b.dataset.sub === name);
}
for (const b of $('tabbar').querySelectorAll('button')) b.onclick = () => showTab(b.dataset.tab);
for (const b of $('loadoutSeg').querySelectorAll('button')) b.onclick = () => showSub(b.dataset.sub);
for (const b of $('sizes').querySelectorAll('button')) b.onclick = () => { choice.size = Number(b.dataset.size); renderMenu(); };
for (const el of document.querySelectorAll('#menu [data-go]')) el.onclick = () => showTab(el.dataset.go);
renderMenu();

// ---- Mission --------------------------------------------------------------------
let state = null;
let human = null;
let prev = new Map();
let acc = 0, last = 0, paused = false, running = false;
let banner = { text: '', sub: '', until: 0 };
let lastSeed = '', lastSize = 4, lastMode = 'op';
let breachShownUntil = 0;

function fullList(list, ids, n) {
  const out = list.filter((x) => ids.includes(x));
  for (const id of ids) if (out.length < n && !out.includes(id)) out.push(id);
  return out.slice(0, n);
}

function deploy(seed, size, mode) {
  choice.items = fullList(choice.items, ITEM_IDS, LOADOUT_SLOTS.items);
  choice.stratagems = fullList(choice.stratagems, STRATAGEM_IDS, LOADOUT_SLOTS.stratagems);
  try { localStorage.setItem('squad-defense-loadout', JSON.stringify(choice)); } catch { /* storage may be blocked */ }
  lastSeed = seed; lastSize = size; lastMode = mode;
  const players = buildSquad(seed, size, {
    cls: choice.cls,
    loadout: { primary: choice.primary, secondary: choice.secondary, items: choice.items.slice(), stratagems: choice.stratagems.slice() },
  });
  state = createMission({ seed, mode, players });
  renderer.reset();
  $('obj').classList.toggle('hidden', mode !== 'op');
  $('mini').classList.toggle('hidden', mode !== 'op');
  human = state.players[0];
  prev = new Map();
  acc = 0; last = performance.now(); paused = false; running = true;
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('pause').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (mode === 'op') showBanner('Boots on the ground', 'Finish every objective (top left), grab scrap on the way, then reach the landing zone. Only scrap you carry out counts.', 7);
  else showBanner('Dig in', 'Call in mines, barricades and sentries (1-4) before the wave. Bugs come from the pulsing hives. Enter starts the wave early.', 6);
  requestAnimationFrame(frame);
}

$('deploy').onclick = () => deploy($('seed').value.trim() || randomSeed(), choice.size, choice.mode);
$('again').onclick = () => deploy(lastSeed, lastSize, lastMode);
$('newMission').onclick = () => { $('over').classList.add('hidden'); $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); $('seed').value = randomSeed(); showTab('home'); };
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
  else if (k === 'm') renderer.toggleMap();
  else if (k === 'q') pending.swap = true;
  else if (k === 'enter') pending.ready = true;
  else if (k >= '1' && k <= '4') pending.strat = { slot: Number(k) - 1, x: wx, y: wy };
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
  $('top').innerHTML = `${phase}${baseOrHeat}<span>Reinforcements <b>${s.reinforcements}</b></span><span>Scrap carried <b>${human.scrap}</b> · squad <b>${s.players.reduce((a, p) => a + p.scrap, 0)}</b></span>`;
  if (s.op) drawObjectives(s);

  $('squad').innerHTML = s.players.map((p) => {
    const st = p.alive ? `${Math.round(p.hp)}/${p.maxHp}` : 'down';
    const who = p.id === human.id ? `<b>You</b> · ${CLASSES[p.cls].name}` : `${p.name} · ${CLASSES[p.cls].name}${p.personality ? ` <span style="color:var(--dim)">(${PERSONALITIES[p.personality].name})</span>` : ''}`;
    return `<div class="row"><span><span class="dot" style="background:${CLASSES[p.cls].color}"></span> ${who}</span><span>${p.carrying ? '◆ ' : ''}${st}</span></div>`;
  }).join('');

  const g = human.guns[human.slot];
  const w = WEAPONS[g.id];
  const reload = g.reloadLeft > 0 ? `<div class="meter"><div style="width:${100 - (100 * g.reloadLeft) / w.reload}%;background:#ffe58a"></div></div>` : '';
  const slots = [];
  slots.push(`<div class="slot"><span class="k">Q</span>${w.name} <span class="n">AP ${w.ap}</span><br><span class="n">${g.mag}/${w.mag} · ${w.infinite ? '∞' : g.reserve}</span>${reload}</div>`);
  slots.push(`<div class="slot"><span class="k">⇧</span>Stamina<div class="meter"><div style="width:${human.stamina}%;background:${human.exhausted ? '#ff6b5a' : '#7fd0ff'}"></div></div></div>`);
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
  const banked = s.scrapBanked;
  $('overSub').textContent = `${s.endReason}. Seed ${s.seed}, ${s.players.length} players, ${fmtTime(s.tick)} played${s.base ? `, base at ${Math.round((100 * s.base.hp) / s.base.maxHp)}%` : `, ${s.op.objectives.filter((o) => o.done).length}/${s.op.objectives.length} objectives`}. Scrap banked: ${banked}${s.result === 'win' ? '' : ' (scrap only counts if you extract)'}. Spending it on unlocks and ship upgrades comes in a later milestone.`;
  const rows = s.players.map((p) => `<tr><td><span class="dot" style="background:${CLASSES[p.cls].color}"></span> ${p.id === human.id ? 'You' : `${p.name}${p.personality ? ` (${PERSONALITIES[p.personality].name})` : ''}`} · ${CLASSES[p.cls].name}</td><td>${WEAPONS[p.loadout.primary].name}</td><td>${p.stats.kills}</td><td>${Math.round(p.stats.damage + p.stats.deviceDamage)}</td><td>${Math.round(p.stats.teamDamage)}</td><td>${p.stats.deaths}</td><td>${p.extracted ? 'yes' : ''}</td></tr>`);
  $('overStats').innerHTML = `<tr><th>Player</th><th>Main weapon</th><th>Kills</th><th>Damage</th><th>Team damage</th><th>Deaths</th><th>Extracted</th></tr>${rows.join('')}`;
  $('over').classList.remove('hidden');
  $('hud').classList.add('hidden');
}
