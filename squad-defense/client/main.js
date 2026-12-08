// Browser client: the ship hub (menu), keyboard/mouse input, fixed-tick loop, HUD.
// The client only builds an input object for the human each tick; the simulation does the rest.
// Menu state lives in the profile (progression.js); the sim only ever sees buildFor's output.

import { CROWN_TITLES, testProfile } from '../src/progression.js';
import {
  difficultyLevel, DIFFICULTY_NAMES, ATTACHMENTS, PERKS, BACKPACKS, ITEMS, OBJECTIVE_NAMES, OPS, PERSONALITIES, RULES, STRATAGEMS, TICK_RATE, WEAPONS, ENEMIES, ENEMY_IDS, weaponFor, PRIMARIES, SECONDARIES,
} from '../src/config.js';
import { addDevice, createMission, damagePlayer, explode, spawnEnemy, step } from '../src/sim.js';
import { isRock } from '../src/map.js';
import { makeInputs } from '../src/bots.js';
import { buildSquad, missionSummary } from '../src/mission.js';
import {
  ARMORS, CYBER_PARTS, HELMETS, RESOURCES, RESOURCE_IDS, applyMission, available, buildFor, modText, newProfile, openCyberSlots,
  pointsFor, rankFor, statsFor, canResearch, research, findGear, gearName, owns, gearCost, pageOpen, pageCost, PAGE_LEVELS, xpToNext, CYBER_SLOTS, MAX_LEVEL,
} from '../src/progression.js';
import { XP } from '../src/progression.js';
import { shipStatus } from '../src/ship.js';
import { createRenderer } from './render.js';
import { createSfx } from './audio.js';
import { loadChoice, loadProfile, saveChoice, saveProfile, testMode } from './profile.js';
import { renderDecks, renderRnd, renderSkills, resIcon } from './ship.js';
import { createHub } from './hub.js';
import { GAME_WEAPON_ART, drawSoldier } from '../art/soldier.js';
import { drawGear } from './gearart.js';
import { gunSpritesReady } from '../art/gun-sprites.js';
import { renderTreeMap } from './tree.js';
import { applySnapshot } from '../src/net/shared.js';
import { createLobby } from './net.js';
import { createTouch } from './touch.js';
import { createDeploy } from './deploy.js';
import { rewardMult } from '../src/galaxy.js';
import { autoStart, createGovernor, saveQuality, savedQuality } from './quality.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = createRenderer(canvas, $('mini'));

// ---- Profile and loadout choices ---------------------------------------------------
let profile = loadProfile();
let rndSel = null; // R&D item shown in the detail panel
let rndDiv = null; // R&D division being browsed (null = the division list)
let status = shipStatus(profile);
const sfx = createSfx();
// helmet light ring for a list of call ids: one role colour each, dark segments for empty slots
function ringFor(ids) {
  const slots = Math.min(5, Math.max(ids.length, buildFor(profile, choice).mods.supportSlots || 0));
  const out = ids.map((id) => STRATAGEMS[id].role || null);
  while (out.length < slots) out.push(null);
  return out.slice(0, 5);
}
const choice = loadChoice({ primary: null, secondary: null, support: null, backpack: 'none', items: ['frag'], stratagems: [], mode: 'op', size: 4 });
const skillUi = { branch: null, view: 'map' };
const treeUi = {};

function randomSeed() { return Math.random().toString(36).slice(2, 8); }

// ---- Gore setting (off / low / high), kept in the browser ------------------------------
const GORE_KEY = 'squaddefense.gore';
function setGore(level) {
  renderer.gore.setLevel(level);
  try { localStorage.setItem(GORE_KEY, level); } catch { /* private mode */ }
  document.querySelectorAll('.goreSeg button').forEach((b) => b.classList.toggle('on', b.dataset.level === level));
}
document.querySelectorAll('.goreSeg').forEach((el) => {
  el.innerHTML = ['off', 'low', 'high'].map((l) => `<button type="button" class="ghost" data-level="${l}">${l[0].toUpperCase()}${l.slice(1)}</button>`).join(' ');
  el.querySelectorAll('button').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); setGore(b.dataset.level); }; });
});
{ let saved = null; try { saved = localStorage.getItem(GORE_KEY); } catch { /* ignore */ } setGore(['off', 'low', 'high'].includes(saved) ? saved : 'high'); }

// ---- Graphics quality (auto / low / medium / high), kept in the browser ------------------
let qualityPick = savedQuality(); // what the player chose
const governor = createGovernor((q) => { setQualityLevel(q); showBanner('Graphics lowered', `Auto switched to ${q} to keep the game smooth`, 2.5); });
function setQualityLevel(q) { renderer.setQuality(q); paintQuality(); }
function paintQuality() {
  document.querySelectorAll('.qualSeg button').forEach((b) => {
    b.classList.toggle('on', b.dataset.q === qualityPick);
    if (b.dataset.q === 'auto') b.textContent = qualityPick === 'auto' ? `Auto (${renderer.getQuality()})` : 'Auto';
  });
}
function pickQuality(q) {
  qualityPick = q; saveQuality(q); governor.reset();
  renderer.setQuality(q === 'auto' ? autoStart() : q); paintQuality();
}
document.querySelectorAll('.qualSeg').forEach((el) => {
  el.innerHTML = ['auto', 'low', 'medium', 'high'].map((l) => `<button type="button" class="ghost" data-q="${l}">${l[0].toUpperCase()}${l.slice(1)}</button>`).join(' ');
  el.querySelectorAll('button').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); pickQuality(b.dataset.q); }; });
});
pickQuality(qualityPick);

const AP_NAMES = ['no', 'light', 'medium', 'heavy', 'anti-tank'];

function weaponText(id) {
  const w = WEAPONS[id];
  const ammo = w.infinite ? 'infinite ammo' : `${w.mag} mag`;
  const bits = [`${AP_NAMES[w.ap]} AP`, `${w.dmg}${w.pellets > 1 ? `×${w.pellets}` : ''} dmg`, `${(TICK_RATE / w.rate).toFixed(1)}/s`, `range ${w.range}`, ammo];
  bits.push(`noise ${w.noise}`);
  if (w.hands === 1) bits.push('one-handed');
  for (const t of w.tags ?? []) bits.push(t);
  if (w.splash && !(w.tags ?? []).includes('explosive')) bits.push('explosive');
  return bits.join(' · ');
}

// icon: [kind, pictureId(id)] draws a picture of the gear beside its stats
function optionGrid(el, ids, label, desc, isOn, onClick, icon = null) {
  el.innerHTML = '';
  if (!ids.length) { el.innerHTML = '<p class="hint">Nothing here yet. Research gear at the R&D Lab.</p>'; return; }
  for (const id of ids) {
    const d = document.createElement('div');
    d.className = 'opt' + (isOn(id) ? ' on' : '') + (icon ? ' has-ico' : '');
    d.innerHTML = `${icon ? '<canvas class="ico" width="168" height="112"></canvas>' : ''}<div class="txt"><div class="t">${label(id)}</div><div class="d">${desc(id)}</div></div>`;
    if (icon) drawGear(d.querySelector('canvas').getContext('2d'), icon[0], icon[1](id), 168, 112);
    d.onclick = () => { onClick(id); renderMenu(); };
    el.appendChild(d);
  }
}

function toggle(list, id, max) {
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  else { list.push(id); if (list.length > max) list.shift(); }
}

const ITEM_TEXT = {
  frag: 'Thrown at the cursor. Friendly fire applies.', medkit: 'Heals you and squadmates close by.', ammo: 'Refills ammo for you and squadmates close by.',
  stun: 'Thrown. 6 tile blast, bugs frozen 3 s. Armor 3 and up shrug it off.', foam: 'Thrown. Hardens into a 3 tile wall for 8 s.',
  mend: 'Thrown. A 3 tile cloud heals 8 health a second for 6 s.', cluster: 'Thrown. Splits into five bomblets over a 4 tile patch.',
  haze: 'Thrown. A 5 tile cloud dazes bugs for 10 s (armor 3 and up resist).', decoy: 'Thrown. Makes noise that draws bugs for 8 s.',
};
const PACK_TEXT = {
  lookout: 'Standing still 1 s: view cone +7 tiles, spread -20%.', tool_rig: 'Support cooldowns -15%, deployables +10% health, move -3%.',
  triage: 'Healing done +15%, one extra charge on med kits and Mend Canisters, revives 25% faster.', reload_rig: 'Gives a Pike its spare rockets. Arrives with a Pike Drop.',
  wing: 'Space: boost 6 tiles in 0.6 s, 8 s recharge. Can fire, cannot reload.', heron: 'Key 4 launches or recalls a small drone that heals squadmates and revives a downed one it hovers by.',
};
const stratText = (id) => STRAT_TEXT[id] ?? (STRATAGEMS[id]?.pack ? `Calls in a ${BACKPACKS[STRATAGEMS[id].pack].name}; walk over it to wear it (it replaces your pack). ${PACK_TEXT[STRATAGEMS[id].pack] ?? ''}` : '');
const STRAT_TEXT = {
  garrison_drop: 'Throw a beacon: the TC-1 troop carrier lands on the nearest flat pad and puts out cannon-fodder troopers (2 rifles, an SMG and a medic; the Barracks adds more). They follow you, shoot bugs badly, draw fire, and leave after two minutes. The medic heals you and them, weakly. Loud.',
  pike_drop: 'Drops an EX110 Pike and the Reload Rig it needs, side by side. The Pike is yours for 10 s. Pick both up to use it.',
  resupply: 'Pod heals, refills ammo and one charge of each item.',
  repair: 'Patches the base (or devices near the beacon in operations).',
  gun_sentry: 'Picket Gun: 600 RPM gun emplacement for 60 s. 3 uses.',
  rocket_sentry: 'Anvil Turret: a shell every 1.5 s, 80 damage, armor-piercing, for 60 s. 2 uses.',
  flame_sentry: 'Burner Turret: short-range flame cone for 50 s. 2 uses.',
  minefield: 'Mine Spread: 12 mines around the beacon for 60 s. Hurt squadmates too.',
  at_mines: 'Plate-Cracker Mines: six mines, 260 damage each. Only big bugs set them off.',
  barricades: 'A row of three barricades across your throw. Bugs path around or smash through.',
  tar_pit: 'Tar that slows bugs for 45 s.',
  rocket_drop: 'Drops two single-shot Stub rocket tubes. Anyone can grab one into the support slot; it is dropped once fired.',
  railgun_drop: 'Drops an RG150 Longbolt railgun next to you; it goes in your support slot.',
  napalm: 'Burn Run: the ship\'s GS-1 jet strafes a 20 tile line. Hurts squadmates.',
  ironfall: 'Ironfall: one heavy bomb, 400 damage at the centre falling to 120 at the edge. Very loud. Hurts squadmates.',
  hailfall: 'Hailfall: 24 bomblets over a 9 tile circle in 3 s. Good against light bugs.',
  guard_orbit: 'Guard Orbit (Gun Deck Mk I, everyone): the ship circles and fires its cannon for 15 s. No friendly fire.',
  rolling_salvo: 'Rolling Salvo (Gun Deck Mk II): 12 shells walked down a 24 tile line.',
  skybolt: 'Skybolt (Gun Deck Mk III): lightning that chains between up to 12 bugs and stuns them.',
  sunsweep: 'Sunsweep (Gun Deck Mk IV): a beam sweeps a 20 tile line over 8 s.',
  sundering_volley: 'Sundering Volley (Gun Deck Mk V): five huge shells in a tight spread.',
  care_crate: 'Care Crate: stays 60 s; each player can take 3 times: +30 health and a med kit charge.',
  sentry_drop: 'Drops a heavy sentry for 40 s.',
};
const MODES = {
  op: { name: 'Operation', desc: 'Large map. Clear the objectives while the swarm escalates, then extract.' },
  defense: { name: 'Hold the base', desc: 'Survive the waves around your base, then extract.' },
};
const short = (ids, table) => (ids.length ? ids.map((id) => table[id]?.name ?? id).join(', ') : 'none');
const fmtRes = (r) => RESOURCE_IDS.filter((k) => r[k]).map((k) => `${r[k]}\u00a0${resIcon(k, 14)}${RESOURCES[k].name.toLowerCase()}`).join(', ');

// Keep the saved choice inside what the profile owns and the slots allow.
function fitChoice() {
  const b = buildFor(profile, choice);
  Object.assign(choice, b.loadout);
  return b;
}

function renderHeader() {
  const rank = rankFor(profile.level);
  $('shipName').textContent = shipStatus(profile).name;
  $('rankLine').textContent = `${rank} · level ${profile.level}`;
  const need = xpToNext(profile.level);
  const maxed = profile.level >= MAX_LEVEL;
  $('xpFill').style.width = `${maxed ? 100 : Math.round((100 * profile.xp) / need)}%`;
  $('xpText').textContent = maxed ? 'Max level' : `${profile.xp}/${need} XP`;
  $('bank').innerHTML = RESOURCE_IDS.filter((r) => !RESOURCES[r].pack || profile.bank[r]).map((r) => `<span style="color:${RESOURCES[r].color}" title="${RESOURCES[r].name}">${resIcon(r, 18)}${RESOURCES[r].name}<b>${profile.bank[r]}</b></span>`).join('');
}

function renderMenu() {
  const b = fitChoice();
  const av = available(profile);
  const mods = b.mods;
  renderHeader();

  optionGrid($('primary'), av.primary, (id) => WEAPONS[id].name, weaponText, (id) => id === choice.primary, (id) => { choice.primary = id; }, ['weapon', (id) => id]);
  optionGrid($('secondary'), av.secondary, (id) => WEAPONS[id].name, weaponText, (id) => id === choice.secondary, (id) => { choice.secondary = id; }, ['weapon', (id) => id]);
  optionGrid($('titles'), av.title, (id) => id, () => 'Division title.', (id) => profile.gear.title === id, (id) => { profile.gear.title = profile.gear.title === id ? '' : id; saveProfile(profile); });
  optionGrid($('perks'), av.perk, (id) => PERKS[id].name, (id) => PERKS[id].text, (id) => choice.perk === id, (id) => { choice.perk = choice.perk === id ? null : id; });
  optionGrid($('teamPerks'), av.teamPerk, (id) => PERKS[id].name, (id) => PERKS[id].text, (id) => choice.teamPerk === id, (id) => { choice.teamPerk = choice.teamPerk === id ? null : id; });
  choice.attach ||= {};
  for (const [slot, el] of [['primary', 'attPrimary'], ['secondary', 'attSecondary']]) {
    const type = WEAPONS[choice[slot]].type, fits = av.attachment.filter((a) => ATTACHMENTS[a].types.includes(type));
    optionGrid($(el), fits, (id) => `${ATTACHMENTS[id].code} ${ATTACHMENTS[id].name}`, (id) => `${ATTACHMENTS[id].slot}: ${ATTACHMENTS[id].text}`,
      (id) => (choice.attach[slot] || []).includes(id),
      (id) => { const cur = (choice.attach[slot] ||= []); const i = cur.indexOf(id); if (i >= 0) cur.splice(i, 1); else { for (let k = cur.length - 1; k >= 0; k--) if (ATTACHMENTS[cur[k]].slot === ATTACHMENTS[id].slot) cur.splice(k, 1); cur.push(id); } });
  }
  optionGrid($('items'), av.items, (id) => ITEMS[id].name, (id) => `${ITEM_TEXT[id]} ${ITEMS[id].charges} uses.`, (id) => choice.items.includes(id), (id) => toggle(choice.items, id, mods.itemSlots), ['item', (id) => id]);
  $('itemsHint').textContent = `Pick up to ${mods.itemSlots}. Used with G, X and C.`;
  $('supportHint').textContent = mods.supportSlots
    ? `Pick up to ${mods.supportSlots}. Support weapons and backpacks are calls too, and each takes a slot. Called in with Q at the cursor. More slots open at levels 2, 5, 10, 15 and 20.`
    : 'No support slots yet. The first opens at level 2, then 5, 10, 15 and 20.';
  optionGrid($('strats'), av.stratagems, (id) => STRATAGEMS[id].name,
    (id) => `${stratText(id)} ${STRATAGEMS[id].kind === 'charge' ? `${STRATAGEMS[id].charges} charges.` : `Cooldown ${STRATAGEMS[id].cooldown / TICK_RATE} s.`}`,
    (id) => choice.stratagems.includes(id), (id) => toggle(choice.stratagems, id, mods.supportSlots), ['strat', (id) => id]);
  const equip = (slot, id) => { profile.gear[slot] = id; profile.gear.look[slot] = id; saveProfile(profile); };
  optionGrid($('armors'), av.armor, (id) => ARMORS[id].name, (id) => modText(ARMORS[id].mods) || 'No perks.', (id) => profile.gear.armor === id, (id) => equip('armor', id), ['armor', (id) => id]);
  optionGrid($('helmets'), av.helmet, (id) => HELMETS[id].name, (id) => modText(HELMETS[id].mods) || 'No perks.', (id) => profile.gear.helmet === id, (id) => equip('helmet', id), ['helmet', (id) => id]);
  const open = openCyberSlots(profile);
  const parts = av.cyber.filter((c) => open.includes(CYBER_PARTS[c].slot));
  optionGrid($('cybers'), parts, (id) => `${CYBER_PARTS[id].name} <small class="dim">${CYBER_PARTS[id].slot}</small>`, (id) => CYBER_PARTS[id].text ?? modText(CYBER_PARTS[id].mods),
    (id) => profile.gear.cyber[CYBER_PARTS[id].slot] === id,
    (id) => { const sl = CYBER_PARTS[id].slot; if (profile.gear.cyber[sl] === id) delete profile.gear.cyber[sl]; else profile.gear.cyber[sl] = id; saveProfile(profile); }, ['cyber', (id) => CYBER_PARTS[id].slot]);
  if (!parts.length) $('cybers').innerHTML = `<p class="hint">${open.length ? 'Research an implant for your open slot in the Ship tab.' : `Open a slot at the far end of a skill branch (${Object.values(CYBER_SLOTS).map((s) => s.name).join(', ')}).`}</p>`;

  renderMenuMore();
  drawPreview();
  status = shipStatus(profile);
  const left = pointsFor(profile.level) - (profile.tree.length - 1);
  $('cntPoints').textContent = left > 0 ? `(${left})` : '';
  renderRnd($('rndList'), profile, changed, rndSel, pickRnd, rndDiv, openDiv, drawTile);
  renderRndDetail();
  if (skillUi.view === 'map') renderTreeMap($('skillList'), profile, treeUi, changed);
  else renderSkills($('skillList'), profile, skillUi, changed);
  for (const b of document.querySelectorAll('#skillView button')) b.classList.toggle('on', b.dataset.view === skillUi.view);
  renderDecks($('deckList'), status, profile, changed);
  if (document.activeElement !== $('shipNameInput')) $('shipNameInput').value = profile.shipName;
  saveChoice(choice);
}
// The soldier as equipped: weapon in hand, armor, helmet and the support-role light
function drawPreview() {
  const cv = $('preview'), c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  const g = c.createRadialGradient(130, 150, 20, 130, 150, 200); g.addColorStop(0, '#2b333b'); g.addColorStop(1, '#14181c'); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
  c.strokeStyle = 'rgba(255,255,255,0.06)'; for (let i = 0; i < cv.width; i += 26) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, cv.height); c.stroke(); }
  drawSoldier(c, 112, 150, 200, { cls: 'cadet', helmet: profile.gear.look.helmet, armor: profile.gear.look.armor, backpack: 'none', weapon: GAME_WEAPON_ART[choice.primary] ?? 'rifle', pose: 'idle', facing: -0.5, t: 0.5, loadout: ringFor(choice.stratagems) });
  $('previewText').innerHTML = `<b>${WEAPONS[choice.primary].name}</b> · ${WEAPONS[choice.secondary].name}<br><span class="dim">${ARMORS[profile.gear.armor].name} · ${HELMETS[profile.gear.helmet].name}</span>`;
}
function changed() { saveProfile(profile); renderMenu(); }

function renderMenuMore() {
  if (!MODES[choice.mode]) choice.mode = 'op';
  if (![4, 8, 12].includes(choice.size)) choice.size = 4;
  optionGrid($('modes'), Object.keys(MODES), (id) => MODES[id].name, (id) => MODES[id].desc, (id) => id === choice.mode, (id) => { choice.mode = id; });
  for (const b of $('sizes').querySelectorAll('button')) b.classList.toggle('on', Number(b.dataset.size) === choice.size);
  choice.difficulty = difficultyLevel(choice.difficulty);
  for (const b of $('diffs').querySelectorAll('button')) { b.classList.toggle('on', Number(b.dataset.d) === choice.difficulty); b.textContent = `${b.dataset.d} ${DIFFICULTY_NAMES[b.dataset.d]}`; }
  const slots = statsFor(profile);
  $('cntSupport').textContent = `${choice.stratagems.length}/${slots.supportSlots}`;
  $('cntItems').textContent = `${choice.items.length}/${slots.itemSlots}`;
  $('sumMission').textContent = MODES[choice.mode].name;
  $('sumMissionSub').textContent = `Squad of ${choice.size} (bots fill empty slots) · ${MODES[choice.mode].desc}`;
  $('sumLoadout').innerHTML = [
    ['Weapons', `${WEAPONS[choice.primary].name} + ${WEAPONS[choice.secondary].name}`],
    ['Support', short(choice.stratagems, STRATAGEMS)],
    ['Items', short(choice.items, ITEMS)],
    ['Gear', `${ARMORS[profile.gear.armor].name}, ${HELMETS[profile.gear.helmet].name}`],
  ].map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`).join('');
}

// Navigation: "tab" or "tab:sub". Stations and cards carry data-go; everything opens in the panel over the ship.
const TITLES = { home: 'Drop pods', loadout: 'Loadout', mission: 'Mission planning', ship: 'Ship', help: 'Controls' };
const SUB_TITLES = { 'ship:skills': 'Neural Core', 'ship:rnd': 'R&D Lab', 'ship:decks': 'Engineering', 'loadout:weapons': 'Armory', 'loadout:support': 'Support console', 'loadout:gear': 'Quarters' };
function go(target) {
  if (target === 'map') { closePanel(); deployUI.open(); hub.pause(true); return; }
  const [name, sub] = target === 'deploy' ? ['home'] : target.split(':');
  $('panelTitle').textContent = SUB_TITLES[target] ?? TITLES[name] ?? name;
  for (const sec of document.querySelectorAll('#panel .tab')) sec.classList.toggle('hidden', sec.id !== `tab-${name}`);
  if (sub && name === 'loadout') showSub('#tab-loadout', '#loadoutSeg', sub);
  if (sub && name === 'ship') showSub('#tab-ship', '#shipSeg', sub);
  $('panel').classList.remove('hidden');
  document.querySelector('#panel .mbody').scrollTop = 0;
  hub.pause(true);
}
function closePanel() { $('panel').classList.add('hidden'); hub.pause(false); }
function showSub(page, seg, name) {
  for (const pg of document.querySelectorAll(`${page} .sub-page`)) pg.classList.toggle('hidden', pg.dataset.sub !== name);
  for (const b of document.querySelectorAll(`${seg} button`)) b.classList.toggle('on', b.dataset.sub === name);
}
for (const b of $('loadoutSeg').querySelectorAll('button')) b.onclick = () => showSub('#tab-loadout', '#loadoutSeg', b.dataset.sub);
for (const b of $('shipSeg').querySelectorAll('button')) b.onclick = () => showSub('#tab-ship', '#shipSeg', b.dataset.sub);
for (const b of $('diffs').querySelectorAll('button')) b.onclick = () => { choice.difficulty = Number(b.dataset.d); renderMenu(); };
for (const b of $('sizes').querySelectorAll('button')) b.onclick = () => { choice.size = Number(b.dataset.size); renderMenu(); };
$('panelClose').onclick = closePanel;
$('panel').addEventListener('pointerdown', (e) => { if (e.target === $('panel')) closePanel(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !running && !$('panel').classList.contains('hidden')) closePanel(); });
// One delegated handler: cards are re-rendered, so they cannot hold their own listeners.
$('panel').addEventListener('click', (e) => { const t = e.target.closest('[data-go]'); if (t) go(t.dataset.go); });

// ---- The walkable ship ---------------------------------------------------------------
const hub = createHub($('hub'), {
  onWalk: (walking, running) => sfx.hubSteps(walking, running),
  getStatus: () => status,
  getLook: () => ({
    helmet: profile.gear.look.helmet, armor: profile.gear.look.armor, weapon: GAME_WEAPON_ART[choice.primary] ?? 'rifle',
    loadout: ringFor(choice.stratagems),
  }),
  onOpen: (target) => go(target),
  onNear: (s) => {
    const b = $('interact');
    b.classList.toggle('hidden', !s);
    if (s) { b.textContent = `E · ${s.name}: ${s.hint}`; b.onclick = () => go(s.go); }
  },
});
let currentRun = null;
const deployUI = createDeploy($('deployMap'), {
  getProfile: () => profile,
  getDifficulty: () => choice.difficulty,
  onClose: () => { hub.pause(false); },
  onLaunch: (run, o) => { currentRun = run; choice.mode = o.mode; choice.difficulty = o.difficulty; deploy(o.seed, choice.size, o.mode, false, { biomeOnly: o.biomeOnly, keepRun: true }); },
});
globalThis.SD_DEPLOY = deployUI; // browser tests
$('resetProfile').onclick = () => {
  if (!confirm('Reset your profile? Level, skills, research and resources go back to a new cadet.')) return;
  profile = newProfile(); saveProfile(profile); choice.primary = choice.secondary = null; choice.items = ['frag']; choice.stratagems = []; renderMenu();
};
$('shipNameInput').oninput = () => { profile.shipName = $('shipNameInput').value.slice(0, 24); saveProfile(profile); $('shipName').textContent = profile.shipName || 'SES Vanguard'; };
for (const b of document.querySelectorAll('#skillView button')) b.onclick = () => { skillUi.view = b.dataset.view; renderMenu(); };
renderMenu();
gunSpritesReady.then(() => renderMenu());
hub.start();

// ---- Mission --------------------------------------------------------------------
let state = null;
let human = null;
let prev = new Map();
let acc = 0, last = 0, paused = false, running = false;
let banner = { text: '', sub: '', until: 0 };
let lastSeed = '', lastSize = 4, lastMode = 'op', lastExtra = {};
let breachShownUntil = 0;
// online play: the host server runs the mission; this page sends inputs and draws snapshots
let missionBanner = () => {}; // shown once your own pod lets you out
let online = null; // { net, you, snapMs, snapAt, inputAcc }

function deploy(seed, size, mode, sb = false, extra = {}) {
  lastExtra = extra; if (!extra.keepRun) currentRun = null;
  lastOnline = false; sandbox = sb; $('sbx').classList.toggle('hidden', !sb);
  const build = fitChoice();
  saveChoice(choice);
  lastSeed = seed; lastSize = size; lastMode = mode;
  const players = buildSquad(seed, size, { ...build, name: 'You' });
  state = createMission({ seed, mode, difficulty: choice.difficulty, players, biomeOnly: extra.biomeOnly });
  renderer.reset(); hintsSeen.clear(); $('hint').classList.add('faded');
  $('obj').classList.toggle('hidden', mode !== 'op' && !(state.sides && (state.sides.outposts.length || state.sides.turrets.length)));
  $('mini').classList.remove('hidden');
  human = state.players[0];
  globalThis.SD_GAME = () => ({ state, human, sfx }); // read-only peek for browser tests
  prev = new Map();
  acc = 0; last = performance.now(); paused = false; running = true;
  hub.stop(); closePanel();
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('pause').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (sb || lab) { for (const p of state.players) delete p.pod; } // sandbox and lab start on foot
  missionBanner = () => (mode === 'op' ? showBanner('Boots on the ground', 'Finish the objectives, then reach the landing zone. Only scrap you carry out counts.', 4)
    : showBanner('Dig in', 'Call in mines, barricades and sentries (number keys) before the wave. Bugs come from the pulsing hives. Enter starts the wave early.', 6));
  if (!human.pod) missionBanner();
  requestAnimationFrame(frame);
}

$('deploy').onclick = () => deploy(randomSeed(), choice.size, choice.mode);
$('again').onclick = () => { if (lastOnline) { $('over').classList.add('hidden'); lobby.showRoom(); } else deploy(lastSeed, lastSize, lastMode, false, { ...lastExtra, keepRun: true }); };

// ---- Online play -----------------------------------------------------------------
let lastOnline = false;
const lobby = createLobby($('lobby'), {
  getBuild: () => fitChoice(),
  onBack: () => { lobby.hide(); $('menu').classList.remove('hidden'); hub.start(); },
  onStart: (m, net) => startOnline(m, net),
  onSnap: (m) => onSnap(m),
  onClose: () => { if (online) connectionLost(); },
});
$('online').onclick = () => { closePanel(); hub.stop(); $('menu').classList.add('hidden'); lobby.show(); };
// a shared link ends in #join=CODE: open the lobby with the code filled in
{ const m = /#join=([A-Za-z0-9]{4})/.exec(location.hash); if (m) { $('menu').classList.add('hidden'); hub.stop(); lobby.show({ code: m[1].toUpperCase() }); } }

function startOnline(m, net) {
  lastOnline = true;
  saveChoice(choice);
  state = createMission({ seed: m.seed, mode: m.mode, difficulty: m.difficulty, players: m.players });
  renderer.reset(); hintsSeen.clear(); $('hint').classList.add('faded');
  $('obj').classList.toggle('hidden', m.mode !== 'op' && !(state.sides && (state.sides.outposts.length || state.sides.turrets.length)));
  $('mini').classList.remove('hidden');
  human = state.players.find((p) => p.id === m.you);
  globalThis.SD_GAME = () => ({ state, human, sfx }); // read-only peek for browser tests
  prev = new Map();
  const snapMs = (1000 / m.tickRate) * m.snapEvery;
  online = { net, you: m.you, snapMs, snapAt: performance.now(), inputAcc: 0 };
  acc = 0; last = performance.now(); paused = false; running = true;
  hub.stop(); closePanel(); lobby.hide();
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('pause').classList.add('hidden');
  $('hud').classList.remove('hidden');
  missionBanner = () => showBanner('Boots on the ground', 'Finish every objective (under the map), then reach the landing zone. Your squad is in the same mission.', 7);
  if (!human.pod) missionBanner();
  requestAnimationFrame(frame);
}

function onSnap(m) {
  if (!online || !state) return;
  snapshot();
  applySnapshot(state, m);
  human = state.players.find((p) => p.id === online.you) || human;
  renderer.addEvents(state);
  announce(state);
  online.snapAt = performance.now();
}

function connectionLost() {
  if (!running) { online = null; return; }
  running = false; online = null;
  $('overTitle').textContent = 'Connection lost'; $('overTitle').classList.add('fail');
  $('overGain').innerHTML = 'The host closed the game or the network dropped. Nothing from this mission was saved.';
  $('overSub').textContent = '';
  $('overStats').innerHTML = ''; $('overObjs').innerHTML = '';
  $('again').classList.add('hidden');
  $('over').classList.remove('hidden'); $('hud').classList.add('hidden');
}

$('newMission').onclick = () => { if (lastOnline) { lobby.leave(); lastOnline = false; } $('over').classList.add('hidden'); $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); renderMenu(); hub.start(); };
$('resume').onclick = () => setPaused(false);
$('quit').onclick = () => { if (online) { lobby.leave(); online = null; } running = false; $('pause').classList.add('hidden'); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden'); renderMenu(); hub.start(); };

$('volMaster').value = Math.round(sfx.volume * 100); $('volGuns').value = Math.round(sfx.gunVolume * 100);
$('volVoice').value = Math.round(sfx.voiceVolume * 100);
$('volVoice').oninput = (e) => sfx.setVoiceVolume(e.target.value / 100);
$('voiceFreq').value = sfx.voiceFreq; $('voiceFreq').onchange = (e) => sfx.setVoiceFreq(e.target.value);
$('volAmb').value = Math.round(sfx.ambienceVolume * 100);
$('volAmb').oninput = (e) => sfx.setAmbienceVolume(e.target.value / 100);
$('volMaster').oninput = (e) => sfx.setVolume(e.target.value / 100);
$('volGuns').oninput = (e) => sfx.setGunVolume(e.target.value / 100);
function setPaused(v) {
  paused = v;
  $('pause').classList.toggle('hidden', !v);
  last = performance.now();
}

const hintsSeen = new Set(); let hintTimer = 0;
function hint(id, text, seconds = 4) {
  if (hintsSeen.has(id)) return;
  hintsSeen.add(id);
  const el = $('hint'); el.textContent = text; el.classList.remove('faded');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => el.classList.add('faded'), seconds * 1000);
}
function contextHints() {
  const g = human.guns[human.slot], w = WEAPONS[g.id];
  if (!w.infinite && g.mag === 0 && !g.reloadLeft) hint('reload', touch.enabled ? 'Tap Reload' : 'Press R to reload');
  if (human.strats.length) hint('calls', touch.enabled ? 'Support call ready: hold Calls, drag to one, lift, tap the ground' : 'Support call ready: hold Q, release, click to place');
}
function showBanner(text, sub = '', seconds = 3) { banner = { text, sub, until: performance.now() + seconds * 1000 }; }

// ---- Input -----------------------------------------------------------------------
const keys = new Set();
const mouse = { sx: 0, sy: 0, down: false };
let pending = {}; // edge-triggered actions waiting for the next tick

// Controls: 1 primary, 2 secondary, 3 support weapon, 4 backpack, G grenade, X other backup item,
// E interact, Q opens the support-call ring (hold Q, point at a call, let go, then click to place it).
const ring = { open: false, sel: -1, ax: 0, ay: 0 };
let armed = null; // support call slot waiting for a click
const cancelArmed = () => { armed = null; banner = { text: '', sub: '', until: 0 }; };
// Reinforce: a fixed white wedge in the ring, shown only while a teammate is dead and a pod can still be afforded
const REINFORCE = 'reinforce';
const needsBeacon = (q) => !q.alive && !q.extracted && (q.gibbed || state.tick >= q.downAt + RULES.downTime) && !state.beacons.some((bc) => bc.target === q.id);
const canReinforce = () => state.reinforcements > 0 && human.alive && state.players.some(needsBeacon);
const ringItems = () => [...human.strats.map((st, i) => ({ st, i })), ...(canReinforce() ? [{ st: null, i: REINFORCE }] : [])];
const stratOk = (st) => st.readyAt - state.tick <= 0 && st.charges !== 0;
// the ring sits on the soldier but is pushed inward so no wedge falls off the screen edge
function ringCenter() {
  const [x, y] = renderer.toScreen(human.x, human.y);
  const m = 115;
  return [Math.max(m, Math.min(innerWidth - m, x)), Math.max(m + 40, Math.min(innerHeight - m - 50, y))];
}
function ringSel() {
  const n = ringItems().length;
  const [cx, cy] = ringCenter();
  const dx = mouse.sx - cx, dy = mouse.sy - cy;
  if (!n || dx * dx + dy * dy < 34 * 34) return -1;
  const a = (Math.atan2(dy, dx) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
  return Math.floor(((a + Math.PI / n) % (Math.PI * 2)) / ((Math.PI * 2) / n));
}

addEventListener('keydown', (e) => {
  if (!running) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (armed !== null) { cancelArmed(); return; } if (ring.open) { ring.open = false; return; } setPaused(!paused); return; }
  if (e.repeat) { keys.add(e.code); return; }
  keys.add(e.code);
  if (k === 'r') pending.reload = true;
  else if (k === 'm') renderer.toggleMap();
  else if (k === '1') { if (human.slot !== 0) pending.slot = 0; }
  else if (k === '2') { if (human.slot !== 1) pending.slot = 1; }
  else if (k === '3') {
    if (human.guns[2]) { if (human.slot !== 2) pending.slot = 2; } else showBanner('No support weapon', touch.enabled ? 'Call one in with Calls' : 'Call one in with Q', 1.5);
  } else if (k === '4') { if (human.backpack === 'heron') { pending.pack = true; showBanner('Heron drone', human.drone ? 'Recalled' : 'Launched', 1.2); } else showBanner('No pack action', 'Wing Pack boosts with Space', 1.5); }
  else if (e.code === 'Space') { e.preventDefault(); pending.boost = true; }
  else if (k === 'g') { const i = human.items.findIndex((it) => it.id === 'frag'); if (i >= 0) pending.item = i; }
  else if (k === 'x' || (k === 'c' && !lab)) { const idx = human.items.map((it, i) => (it.id !== 'frag' ? i : -1)).filter((i) => i >= 0); const i = idx[k === 'x' ? 0 : 1]; if (i !== undefined) pending.item = i; }
  else if (k === 'e') pending.interact = true;
  else if (k === 'q') {
    if (armed !== null) { cancelArmed(); }
    else if (ringItems().length) { ring.open = true; ring.sel = -1; [ring.ax, ring.ay] = renderer.toWorld(mouse.sx, mouse.sy); }
  } else if (k === 'enter') pending.ready = true;
  else if (lab) labKey(k);
  else if (sandbox) sbKey(k);
  if (['Tab', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.key.toLowerCase() === 'q' && ring.open) {
    ring.open = false;
    const it = ringItems()[ring.sel];
    if (it && it.i === REINFORCE) { armed = REINFORCE; showBanner('Reinforcement beacon', 'Click to throw it · the pod hits everything in a 2 tile circle', 600); }
    else if (it && stratOk(it.st)) { const st = it.st; armed = it.i; showBanner(STRATAGEMS[st.id].name, touch.enabled ? 'Tap the ground to call it in' : 'Click to call it in · Esc or Q cancels', 600); }
  }
});
addEventListener('blur', () => { keys.clear(); mouse.down = false; ring.open = false; });
canvas.addEventListener('mousemove', (e) => { mouse.sx = e.clientX; mouse.sy = e.clientY; if (ring.open) ring.sel = ringSel(); });
canvas.addEventListener('mousedown', (e) => {
  if (ring.open) return;
  if (armed !== null) {
    if (e.button === 0) { const [wx, wy] = renderer.toWorld(mouse.sx, mouse.sy); pending.strat = { slot: armed === REINFORCE ? 7 : armed, x: wx, y: wy }; }
    cancelArmed(); return;
  }
  if (e.button === 0) mouse.down = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

document.querySelectorAll('.touchSeg button').forEach((b) => { b.className = 'ghost small'; b.onclick = () => { if (b.dataset.t === 'auto') localStorage.removeItem('sd.touch'); else localStorage.setItem('sd.touch', b.dataset.t); location.reload(); }; });
const touch = createTouch({ canvas, hud: $('hud'), playerScreen: () => renderer.toScreen(human.x, human.y), ringCenter, isArmed: () => armed !== null });

function humanInput() {
  const [ax, ay] = ring.open ? [ring.ax, ring.ay] : renderer.toWorld(mouse.sx, mouse.sy);
  const inp = {
    mx: touch.mx || (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
    my: touch.my || (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0),
    run: touch.run || keys.has('ShiftLeft') || keys.has('ShiftRight'),
    ax, ay, fire: mouse.down && !ring.open,
    ...pending,
  };
  if (human.pod && state.tick < human.pod.readyAt && (mouse.down || keys.has('Space') || keys.has('Enter') || pending.interact)) inp.skip = true; // skip your own landing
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
  for (const t of state.troopers || []) prev.set(t.id, [t.x, t.y]);
}

const PROF = /[?&]prof=1/.test(location.search);
const plap = (n, t0) => { const P = (globalThis.SD_PROF ||= {}); P[n] = (P[n] || 0) + (performance.now() - t0); };
function frame(now) {
  if (!running) return;
  if (!paused) governor.frame(now, renderer.getQuality(), qualityPick === 'auto'); else governor.reset();
  const tf0 = PROF ? performance.now() : 0;
  if (online) {
    // inputs go up at the tick rate; the world comes down in snapshots (onSnap), drawn interpolated
    online.inputAcc += Math.min(250, now - last);
    last = now;
    while (online.inputAcc >= STEP_MS) { online.net?.send({ t: 'input', ...humanInput() }); online.inputAcc -= STEP_MS; }
    acc = Math.min(online.snapMs, now - online.snapAt);
  } else if (!paused) {
    acc += Math.min(250, now - last);
    last = now;
    while (acc >= STEP_MS && !state.result) {
      if (lab) labTick();
      if (sandbox) sbTick();
      snapshot();
      const inputs = makeInputs(state, { [human.id]: humanInput() });
      step(state, inputs);
      renderer.addEvents(state);
      announce(state);
      if (sandbox) sbClean();
      acc -= STEP_MS;
    }
  } else last = now;
  if (PROF) plap('SIM', tf0);
  const [mxw, myw] = renderer.toWorld(mouse.sx, mouse.sy);
  const view = {
    humanId: human.id,
    speakerId: sfx.speaker,
    paused,
    mouse: { x: mxw, y: myw },
    showExtract: state.op ? true : state.waveIndex >= state.waves.length,
  };
  renderer.draw(state, prev, state.result ? 1 : Math.min(1, online ? acc / online.snapMs : acc / STEP_MS), view);
  const th0 = PROF ? performance.now() : 0;
  drawHud();
  contextHints();
  if (PROF) plap('HUD', th0);
  if (state.result) { gameOver(); return; }
  requestAnimationFrame(frame);
}

function announce(s) {
  sfx.ambient(s, human);
  for (const e of s.events) {
    sfx.onEvent(e, s.players, human);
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
    else if (e.type === 'side_done') showBanner(e.what === 'outpost' ? 'Outpost taken' : 'Turret repaired', e.what === 'outpost' ? 'An outpost turret dropped in. +1 reinforcement and a scrap cache.' : 'It will shoot bugs near the base now.', 3);
    else if (e.type === 'repair_start' && e.id === human.id) showBanner('Repairing', 'Stay beside the turret for a few seconds.', 2);
    else if (e.type === 'alert') hint('alert', 'Bugs heard that. Shots carry far; a whole pack wakes together.', 5);
    else if (e.type === 'objective_found') hint('found', 'Objective found. It is marked on the map (M).', 4);
    else if (e.type === 'man' && e.id === human.id) showBanner('Manning the Picket Gun', 'Aim and fire. E to step away.', 2.5);
    else if (e.type === 'pickup' && e.id === human.id) { if (e.pack) showBanner(`${BACKPACKS[e.pack].name} on`, PACK_TEXT[e.pack] ?? '', 4); else showBanner(`${WEAPONS[e.weapon].name} picked up`, 'Support slot: press 3.', 3); }
    else if (e.type === 'player_down' && e.id === human.id) showBanner('You are down', 'A teammate has 15 seconds to revive you.', 3);
    else if (e.type === 'player_gib' && e.id === human.id) showBanner('Killed outright', 'Only a reinforcement beacon can bring you back.', 3);
    else if (e.type === 'player_down' && e.id !== human.id && human.alive) showBanner('Squadmate down', 'Stand next to them and press E (3 s) to revive.', 3);
    else if (e.type === 'player_gib' && e.id !== human.id && human.alive) showBanner('Squadmate killed outright', 'Hold Q, pick Reinforce, throw a beacon.', 3);
    else if (e.type === 'pod_impact') showBanner('Drop pod landed', '', 1);
    else if (e.type === 'pod_fall' && e.id === human.id) showBanner('Dropping in', 'Space or click skips the landing', 2.4);
    else if (e.type === 'pod_out' && e.id === human.id) missionBanner();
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
  else if (s.phase === 'op') phase = `Time left <b>${fmtTime((s.timeLimit ?? OPS.timeLimit) - s.tick)}</b>`;
  else phase = s.extract.calledAt ? `Dropship in <b>${fmtTime(s.extract.arriveAt - s.tick)}</b>` : '<b>Reach the landing zone</b>';
  const baseOrHeat = s.base ? `<span>Base <b>${Math.max(0, Math.round((100 * s.base.hp) / s.base.maxHp))}%</b></span>` : `<span>Threat <b>${s.op.heat}</b>/${OPS.heatMax}</span>`;
  $('top').innerHTML = `<span>${phase}</span>${baseOrHeat}<span>Reinforcements <b>${s.reinforcements}</b></span><span>Carrying <b>${fmtRes(human.loot) || 'nothing'}</b></span>`;
  if (s.op) drawObjectives(s); else drawSideObjectives(s);

  $('squad').innerHTML = s.players.map((p) => {
    const st = p.alive ? `${Math.round(p.hp)}/${p.maxHp}` : 'down';
    const ttl = Object.values(CROWN_TITLES).includes(p.look?.title) ? ` <span style="color:#ffb340">${p.look.title}</span>` : '';
    const who = p.id === human.id ? `<b>You</b>${ttl}` : `${p.name}${p.level ? ` · L${p.level}` : ''}${ttl}${p.personality ? ` <span style="color:var(--dim)">(${PERSONALITIES[p.personality].name})</span>` : ''}`;
    const talk = p.id === sfx.speaker; // this teammate's voice line is playing
    return `<div class="row${talk ? ' talk' : ''}"><span><span class="dot" style="background:${p.id === human.id ? '#58f0a0' : '#9fb0a0'}"></span> ${who}${talk ? '<span class="tx"><i></i><i></i><i></i></span>' : ''}</span><span>${p.carrying ? '◆ ' : ''}${st}</span></div>`;
  }).join('');

  // HUD pictures: each gear drawing is rendered once to a data URL (the HUD markup is rebuilt every frame)
const picCache = new Map();
function pic(kind, id, w, h, cls = 'pic') {
  const key = `${kind}:${id}:${w}x${h}`;
  let u = picCache.get(key);
  if (!u) { const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; const c = cv.getContext('2d'); c.scale(2, 2); try { drawGear(c, kind, id, w, h); } catch { /* no art for this one */ } u = cv.toDataURL(); picCache.set(key, u); }
  return `<img class="${cls}" src="${u}" width="${w}" height="${h}" alt="">`;
}
// bottom HUD: vitals (left), loadout chips (centre), active weapon with the big ammo count (right)
  const hpK = Math.max(0, human.hp) / human.maxHp, segs = 10;
  const vitals = `<div class="vit cut ${hpK < 0.3 ? 'low' : ''}"><div class="lab">Vitals</div><div class="hp"><b>${Math.max(0, Math.ceil(human.hp))}</b><i>/ ${human.maxHp}</i></div>`
    + `<div class="bar">${Array.from({ length: segs }, (_, i) => `<u><s style="width:${Math.max(0, Math.min(1, hpK * segs - i)) * 100}%"></s></u>`).join('')}</div>`
    + `<div class="sta"><div style="width:${human.stamina}%;background:${human.exhausted ? '#ff6b5a' : '#7fd0ff'}"></div></div></div>`;
  // compact loadout row in key order: 1 2 3 weapons, 4 backpack, G / X / C items, Q calls
  const cell = (key, title, sub, cls = '', img = '') => `<div class="cell cut ${cls}" data-key="${key}" title="${title}"><span class="k">${key}</span>${img || '<i class="pic"></i>'}<span class="n">${sub}</span></div>`;
  const mid = [];
  [0, 1, 2].forEach((i) => {
    const g = human.guns[i];
    if (!g) { mid.push(cell('3', 'No support weapon', 'none', 'off')); return; }
    const w = WEAPONS[g.id];
    mid.push(cell(i + 1, w.name, `${g.mag}/${w.infinite ? '∞' : g.reserve}`, i === human.slot ? 'on' : '', pic('weapon', g.id, 62, 20)));
  });
  mid.push(human.backpack && human.backpack !== 'none'
    ? cell('4', `${BACKPACKS[human.backpack].name}: ${human.backpack === 'wing' ? 'Space to boost' : human.backpack === 'heron' ? 'press 4 for the drone' : 'worn'}`, human.backpack === 'wing' ? 'Space' : human.backpack === 'heron' ? 'drone' : 'worn', '', pic('backpack', human.backpack, 36, 24))
    : cell('4', 'No backpack', 'none', 'off'));
  let extraKey = 0;
  human.items.forEach((it) => { const k = it.id === 'frag' ? 'G' : 'XC'[extraKey++] || 'X'; mid.push(cell(k, ITEMS[it.id].name, `×${it.charges}`, it.charges ? '' : 'off', pic('item', it.id, 30, 24))); });
  const ready = human.strats.filter(stratOk).length;
  if (human.strats.length) mid.push(cell('Q', 'Support calls (hold Q)', `${ready}/${human.strats.length}`, ready ? '' : 'off', '<i class="pic q">≡</i>'));
  const gi = human.slot, ag = human.guns[gi], aw = WEAPONS[ag.id];
  const rl = ag.reloadLeft > 0 ? `<div class="rl"><div style="width:${100 - (100 * ag.reloadLeft) / (aw.roundReload ?? aw.reload)}%"></div></div>` : '<div class="rl"></div>';
  const weapon = `<div class="wpn cut"><div class="lab">${gi === 0 ? 'Primary' : gi === 1 ? 'Secondary' : 'Support'} · ${gi + 1}</div><div class="nm">${aw.name}<small>AP ${aw.ap}</small></div>${pic('weapon', ag.id, 200, 54, 'gun')}`
    + `<div class="ammo ${ag.mag === 0 ? 'empty' : ''}">${ag.mag}<span>/ ${aw.infinite ? '∞' : ag.reserve}</span></div>${rl}</div>`;
  $('bottom').innerHTML = `<div class="zone">${vitals}</div><div class="zone">${mid.join('')}</div><div class="zone">${weapon}</div>`;
  if (touch.enabled) touch.update({ ready: !!s.base && (s.phase === 'prep' || s.phase === 'intermission'), boost: human.backpack === 'wing', strats: human.strats.length > 0, armed: armed !== null });

  // support-call ring: one wedge per call around you, chosen by pointing the mouse
  const r = $('ring');
  if (ring.open) {
    const [cx, cy] = ringCenter(), items = ringItems(), n = items.length;
    r.classList.remove('hidden');
    r.style.left = `${cx}px`; r.style.top = `${cy}px`;
    r.innerHTML = '<i class="ringbg"></i>' + items.map(({ st, i: id }, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2, pos = `left:${Math.cos(a) * 92}px;top:${Math.sin(a) * 92}px`;
      if (id === REINFORCE) return `<div class="rs rf ${i === ring.sel ? 'sel' : ''}" style="${pos}">Reinforce<br><span class="n">${s.reinforcements} left · throw a beacon</span></div>`;
      const def = STRATAGEMS[st.id], cd = st.readyAt - s.tick;
      let status = cd > 0 ? fmtTime(cd) : 'ready';
      if (st.charges !== null) status = `${st.charges} left${cd > 0 && st.charges ? ` · ${fmtTime(cd)}` : ''}`;
      return `<div class="rs ${i === ring.sel ? 'sel' : ''} ${stratOk(st) ? '' : 'off'}" style="${pos}">${def.name}<br><span class="n">${status}</span></div>`;
    }).join('');
  } else { r.classList.add('hidden'); }

  const show = performance.now() < banner.until;
  $('banner').innerHTML = show ? `${banner.text}<small>${banner.sub}</small>` : '';
}

function drawSideObjectives(s) {
  const sd = s.sides;
  if (!sd || (!sd.outposts.length && !sd.turrets.length)) { $('obj').classList.add('hidden'); return; }
  $('obj').classList.remove('hidden');
  const op = sd.outposts.filter((o) => o.done).length;
  const tu = sd.turrets.filter((id) => { const d = s.devices.find((q) => q.id === id); return d && !d.dead && !d.dormant; }).length;
  const row = (done, n, label) => `<div class="${n === done ? 'done' : ''}">${n === done ? '■' : '□'} ${label} <span style="color:var(--dim)">${done}/${n}</span></div>`;
  $('obj').innerHTML = `<div style="color:var(--dim);text-transform:uppercase;font-size:11px;letter-spacing:1px">Optional</div>${sd.outposts.length ? row(op, sd.outposts.length, 'Take outposts') : ''}${sd.turrets.length ? row(tu, sd.turrets.length, 'Repair old turrets') : ''}`;
}

function drawObjectives(s) {
  const rows = s.op.objectives.map((o) => {
    let detail = '';
    if (o.type === 'nests') detail = `${o.progress}/${o.need} nests`;
    else if (o.type === 'uplink' || o.type === 'terminal') detail = `${Math.floor((100 * o.progress) / o.need)}%${o.type === 'terminal' && o.status === 'idle' && !o.done ? ' · go to it' : ''}`;
    else if (o.type === 'sample') detail = o.done ? '' : o.carrier ? 'carried' : 'on the ground';
    const bar = !o.done && o.need > 1 ? `<div class="meter"><div style="width:${(100 * o.progress) / o.need}%"></div></div>` : '';
    return `<div class="${o.done ? 'done' : ''}">${o.done ? '■' : '□'} ${OBJECTIVE_NAMES[o.type]} <span style="color:var(--dim)">${detail}</span>${bar}</div>`;
  });
  const all = s.op.objectives.every((o) => o.done);
  const ex = s.extract.calledAt ? `Dropship in ${fmtTime(s.extract.arriveAt - s.tick)}: stay in the zone` : all ? 'Go to the landing zone (green on the map)' : 'Landing zone locked until all objectives are done';
  rows.push(`<div style="margin-top:4px;color:${all ? 'var(--accent)' : 'var(--dim)'}">${all ? '○' : '·'} ${ex}</div>`);
  $('obj').innerHTML = `<div style="color:var(--dim);text-transform:uppercase;font-size:11px;letter-spacing:1px">Objectives</div>${rows.join('')}`;
}

function gameOver() {
  running = false;
  $('again').classList.toggle('hidden', !lastOnline);
  $('again').textContent = 'Back to the room';
  online = null; // the room itself stays open for another mission
  const s = state;
  $('overTitle').textContent = s.result === 'win' ? 'Extracted' : 'Mission failed'; $('overTitle').classList.toggle('fail', s.result !== 'win');
  const sum = missionSummary(s, human);
  const was = rankFor(profile.level);
  let fin = null, rmult = 1;
  if (currentRun && !lastOnline) { fin = deployUI.finish(currentRun, s.result === 'win'); rmult = rewardMult(currentRun.difficulty, currentRun.last, fin.chainDone); }
  const res = applyMission(profile, sum, rmult);
  saveProfile(profile);
  const lost = !sum.extracted ? fmtRes(sum.loot) : '';
  const lines = [`+${res.xp} XP${res.levelsGained ? ` · <span class="up">Level ${profile.level}!</span> ${res.levelsGained} new skill point${res.levelsGained === 1 ? '' : 's'}` : ''}`];
  if (rankFor(profile.level) !== was) lines.push(`<span class="up">Promoted to ${rankFor(profile.level)}</span>`);
  if (res.newSlots) lines.push(`<span class="up">New support slot opened</span>`);
  if (fin && rmult > 1) lines.push(`Rewards x${rmult.toFixed(2)} (${DIFFICULTY_NAMES[currentRun.difficulty]}${fin.chainDone ? ', chain cleared' : ''})`);
  if (fin && s.result === 'win') {
    const pl = currentRun.planet;
    lines.push(fin.chainDone ? `<span class="up">${pl.kind === 'campaign' ? `Order complete: ${pl.orderName}.` : `${pl.name} cleared.`}${fin.galaxyOpened ? ` ${fin.galaxyOpened.name} is open.` : ''}</span>` : `Chain: mission ${currentRun.index + 1} of ${pl.chain.length} cleared. Next drop is ready at the Mission Table.`);
  } else if (fin) lines.push('The chain does not advance on a loss. Launch again from the Mission Table.');
  const got = fmtRes(res.banked);
  lines.push(got ? `Banked on the ship: ${got}` : 'Nothing banked.');
  if (lost) lines.push(`Lost with you: ${lost} (loot only counts if you extract)`);
  if (s.op) {
    const od = s.op.objectives.filter((o) => o.done).length;
    const parts = [`Mission ${XP.mission}`];
    if (od) parts.push(`${od} objective${od === 1 ? '' : 's'} ${XP.objective * od}`);
    if (s.op.heat > 1) parts.push(`threat ${XP.perThreat * s.op.heat}`);
    if (sum.extracted) parts.push(`extraction ${XP.extracted}`);
    lines.push(`<span style="color:var(--dim)">XP: ${parts.join(' · ')}</span>`);
  }
  $('overGain').innerHTML = lines.join('<br>');
  const objRows = s.op ? s.op.objectives.map((o) => `${o.done ? '■' : '□'} ${OBJECTIVE_NAMES[o.type]}`).join('<br>') : '';
  const kills = s.players.reduce((a, p) => a + p.stats.kills, 0), downs = s.players.reduce((a, p) => a + p.stats.deaths, 0);
  const sq = `Squad: ${kills} bugs killed · ${downs} down${downs === 1 ? '' : 's'} · ${s.reinforcements} reinforcements left · ${s.extracted}/${s.players.length} extracted`;
  $('overObjs').innerHTML = `${objRows}${objRows ? '<br>' : ''}<span style="color:var(--dim)">${sq}</span>`;
  $('overSub').textContent = `${s.endReason}. ${s.op ? `${DIFFICULTY_NAMES[s.level]} (${s.level}), ` : ''}${s.players.length} players, ${fmtTime(s.tick)} played${s.base ? `, base at ${Math.round((100 * s.base.hp) / s.base.maxHp)}%` : `, ${s.op.objectives.filter((o) => o.done).length}/${s.op.objectives.length} objectives`}.`;
  const rows = s.players.map((p) => `<tr><td><span class="dot" style="background:${p.id === human.id ? '#58f0a0' : '#9fb0a0'}"></span> ${p.id === human.id ? 'You' : `${p.name}${p.personality ? ` (${PERSONALITIES[p.personality].name})` : ''}`}${p.level ? ` · L${p.level}` : ''}</td><td>${WEAPONS[p.loadout.primary].name}</td><td>${p.stats.kills}</td><td>${Math.round(p.stats.damage + p.stats.deviceDamage)}</td><td>${Math.round(p.stats.teamDamage)}</td><td>${p.stats.deaths}</td><td>${p.extracted ? 'yes' : ''}</td></tr>`);
  $('overStats').innerHTML = `<tr><th>Player</th><th>Main weapon</th><th>Kills</th><th>Damage</th><th>Team damage</th><th>Deaths</th><th>Extracted</th></tr>${rows.join('')}`;
  $('over').classList.remove('hidden');
  $('hud').classList.add('hidden');
}

// ---- Gore lab (open the page with #lab): a sandbox for looking at splatter, corpses and gibs ----
// One immortal soldier with every weapon: N next weapon, B spawn a pack of bugs ahead, V a big bug,
// G cycle gore level, C clear the ground. Not part of the normal game.
let lab = false;
let labWeapon = 0;
const LAB_WEAPONS = Object.keys(WEAPONS).filter((id) => !WEAPONS[id].disposable);
function labGive() {
  const id = LAB_WEAPONS[labWeapon];
  human.guns[0] = { id, mag: WEAPONS[id].mag, reserve: 9999, cd: 0, reloadLeft: 0 };
  human.slot = 0;
  showBanner(WEAPONS[id].name, 'N next weapon · B bug pack · V big bug · Z grenade · G gore level · F fog · C clear ground', 3);
}
function labTick() {
  human.alive = true; human.hp = human.maxHp;
  for (const e of state.enemies) e.dmg = 0; // the lab is for looking: bugs cannot hurt
  const g = human.guns[0]; if (g.mag < 2) g.mag = WEAPONS[g.id].mag;
  for (const it of human.items || []) if (it.charges !== undefined && it.charges < 2) it.charges = 3;
}
function labSpawn(types) {
  const a = Math.atan2(human.fy, human.fx);
  for (const t of types) {
    for (let tries = 0; tries < 12; tries++) {
      const ang = a + (Math.random() - 0.5) * 0.9, d = 6 + Math.random() * 3;
      const x = human.x + Math.cos(ang) * d, y = human.y + Math.sin(ang) * d;
      if (!isRock(state.map, Math.floor(x), Math.floor(y))) { spawnEnemy(state, t, { x, y }, 1); break; }
    }
  }
}
function labKey(k) {
  if (k === 'n') { labWeapon = (labWeapon + 1) % LAB_WEAPONS.length; labGive(); }
  else if (k === 'b') labSpawn(['skitter', 'skitter', 'skitter', 'skitter', 'skitter', 'warrior', 'warrior', 'spitter']);
  else if (k === 'v') labSpawn(['ravager']);
  else if (k === 'g') { const order = ['off', 'low', 'high']; setGore(order[(order.indexOf(renderer.gore.getLevel()) + 1) % 3]); showBanner(`Gore: ${renderer.gore.getLevel()}`, '', 1.5); }
  else if (k === 'c') renderer.gore.clear();
  else if (k === 'f') globalThis.SD_NOFOG = !globalThis.SD_NOFOG;
}

// ---- R&D item detail: what you are getting, before you research it ----
function pickRnd(gid) { rndSel = gid; renderRnd($('rndList'), profile, changed, rndSel, pickRnd, rndDiv, openDiv, drawTile); renderRndDetail(); if (!matchMedia('(min-width: 900px)').matches) $('rndDetail').scrollIntoView?.({ block: 'start', behavior: 'smooth' }); }
function openDiv(id) { rndDiv = id; rndSel = null; renderRnd($('rndList'), profile, changed, rndSel, pickRnd, rndDiv, openDiv, drawTile); renderRndDetail(); $('rndDetail').parentElement.scrollIntoView?.({ block: 'start' }); }
const PAGE_TIER = ['Page 1', 'Page 2', 'Page 3', 'Crowning unlock'];
function gearInfo(gid) {
  const [k, id] = gid.split(':');
  const pct = (v) => `${Math.round(v * 100)}%`;
  if (k === 'w') {
    const w = WEAPONS[id];
    const rows = [['Damage', `${w.dmg}${w.pellets > 1 ? ` × ${w.pellets} pellets` : ''}`], ['Fire rate', w.type === 'shield' ? '—' : `${Math.round(60 * TICK_RATE / w.rate)} RPM`], ['Reload', w.infinite ? '—' : `${(w.reload / TICK_RATE).toFixed(1)} s`], ['Magazine', w.infinite ? 'infinite' : `${w.mag}`], ['Reserve ammo', w.infinite ? '—' : `${w.reserve}`], ['Armor pen', w.ap > 0 ? `Level ${['', 'I', 'II', 'III', 'IV'][w.ap]} - ${AP_NAMES[w.ap]}` : 'none'], ['Range', `${w.range} tiles`], ['Noise', `${w.noise} tiles`], ['Grip', w.hands === 1 ? 'one-handed' : 'two-handed']];
    return { art: ['weapon', id], type: `${w.type} · ${PRIMARIES.includes(id) ? 'primary' : SECONDARIES.includes(id) ? 'secondary' : 'support weapon'}`, text: w.type === 'shield' ? 'Held in front: blocks bugs and fire from the front, 400 damage then a 10 s recharge. Slows you 10%.' : '', rows, tags: w.tags ?? [] };
  }
  if (k === 'i') { const it = ITEMS[id]; return { art: ['item', id], type: 'throwable / item', text: ITEM_TEXT[id] ?? '', rows: [['Uses per mission', `${it.charges}`]], tags: [] }; }
  if (k === 'b') return { art: ['backpack', id], type: 'backpack', text: PACK_TEXT[id] ?? '', rows: [], tags: [] };
  if (k === 's') { const st = STRATAGEMS[id]; return { art: ['strat', id], type: `support call · ${st.role ?? st.kind}`, text: stratText(id), rows: [['Cooldown', `${Math.round(st.cooldown / TICK_RATE)} s`], ['Arrives after', `${(st.delay / TICK_RATE).toFixed(1)} s`], ['Uses', st.charges ? `${st.charges} per mission` : 'unlimited']], tags: [] }; }
  if (k === 'a') { const a = ARMORS[id]; return { art: ['armor', id], type: `${a.weight ?? 'medium'} armor (look only)`, text: '', rows: [['Health', a.mods.hp ? `${a.mods.hp > 0 ? '+' : ''}${a.mods.hp}` : '±0'], ['Speed', a.mods.move ? `${a.mods.move > 0 ? '+' : ''}${pct(a.mods.move)}` : '±0'], ['Footsteps', `${a.steps ?? 8} tiles`]], tags: [] }; }
  if (k === 'h') return { art: ['helmet', id], type: `${HELMETS[id].weight ?? 'medium'} helmet (look only)`, text: '', rows: [], tags: [] };
  if (k === 'c') return { art: ['cyber', CYBER_PARTS[id].slot], type: `cybernetic · ${CYBER_PARTS[id].slot} slot`, text: CYBER_PARTS[id].text ?? modText(CYBER_PARTS[id].mods), rows: [], tags: [] };
  if (k === 'p') return { art: null, type: `${PERKS[id].kind} perk`, text: PERKS[id].text + (PERKS[id].kind === 'team' ? ' Does not stack: once per squad.' : ''), rows: [], tags: [] };
  if (k === 'x') { const a = ATTACHMENTS[id]; return { art: null, type: `attachment · ${a.slot} · fits ${a.types.join(', ')}`, text: a.text, rows: [['Code', a.code]], tags: [] }; }
  return { art: null, type: '', text: '', rows: [], tags: [] };
}
// A picture for every R&D tile: the drawn gear where there is art, a flat glyph for perks and attachments.
function drawTile(c, gid, w, h) {
  const info = gearInfo(gid);
  if (info.art) { drawGear(c, info.art[0], info.art[1], w, h); return; }
  c.clearRect(0, 0, w, h); c.save(); c.translate(w / 2, h / 2); c.strokeStyle = '#e8a92b'; c.fillStyle = '#e8a92b'; c.lineWidth = 3; c.lineJoin = 'round';
  if (gid.startsWith('x:')) { c.beginPath(); c.arc(0, 0, 24, 0, 7); c.moveTo(-36, 0); c.lineTo(-12, 0); c.moveTo(12, 0); c.lineTo(36, 0); c.moveTo(0, -36); c.lineTo(0, -12); c.moveTo(0, 12); c.lineTo(0, 36); c.stroke(); c.beginPath(); c.arc(0, 0, 3.5, 0, 7); c.fill(); }
  else { const team = PERKS[gid.slice(2)]?.kind === 'team'; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 14 : 30, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); if (team) c.fill(); else c.stroke(); }
  c.restore();
}
function renderRndDetail() {
  const el = $('rndDetail');
  el.classList.toggle('hidden', !rndDiv); el.parentElement.classList.toggle('rndopen', !!rndDiv);
  if (!rndSel) { el.innerHTML = '<p class="hint">Tap any item below to see exactly what you get.</p>'; return; }
  const gid = rndSel, f = findGear(gid), info = gearInfo(gid), have = owns(profile, gid);
  const cost = gearCost(f.div, f.page, profile, gid);
  const costStr = Object.entries(cost).map(([r, v]) => `${v}\u00a0${resIcon(r, 16)}${RESOURCES[r].name.toLowerCase()}`).join(' + ');
  const afford = Object.entries(cost).every(([r, v]) => (profile.bank[r] ?? 0) >= v);
  const open = pageOpen(profile, f.div, f.page);
  const pcost = Object.entries(pageCost(f.div, f.page)).map(([r, v]) => `${v}\u00a0${RESOURCES[r].name.toLowerCase()}`).join(' + ');
  const req = [];
  if (profile.level < PAGE_LEVELS[f.page]) req.push(`reach level ${PAGE_LEVELS[f.page]}`);
  else if (!open) req.push(`open page ${f.page + 1} first (${pcost})`);
  const status = have ? '<span class="ok">Owned</span>' : req.length ? `<span class="bad">Locked: ${req.join(', ')}</span>` : afford ? '<span class="ok">Ready to research</span>' : '<span class="bad">Not enough resources or data packs</span>';
  el.innerHTML = `<div class="dcard"><canvas width="224" height="150"></canvas><div class="dtxt"><div class="dt">${gearName(gid)}</div><div class="dtype">${info.type}</div><div class="dd">${info.text}</div></div></div>
    ${info.rows.length ? `<div class="drows">${info.rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>` : ''}
    ${info.tags.length ? `<div class="dtags">${info.tags.map((t) => `<i>${t}</i>`).join('')}</div>` : ''}
    <div class="dmeta"><div><span>Division</span><b>${f.div.name}</b></div><div><span>Page</span><b>${PAGE_TIER[f.page]} (opens at level ${PAGE_LEVELS[f.page]})${f.page === 3 ? ' · top of the division' : ''}</b></div><div><span>Cost</span><b>${have ? 'paid' : costStr}</b></div><div><span>Status</span><b>${status}</b></div></div><button type="button" id="rndBuy" class="big" style="margin-top:10px;width:100%">${have ? 'Owned' : 'Research'}</button>`;
  const buy = el.querySelector('#rndBuy'); buy.disabled = have || !canResearch(profile, gid); buy.onclick = () => { if (research(profile, gid)) changed(); };
  const cv = el.querySelector('canvas');
  if (info.art) drawGear(cv.getContext('2d'), info.art[0], info.art[1], 224, 150); else cv.style.display = 'none';
}

// ---- Test mode: everything unlocked, nothing saved ----
// Reach it from the Home tab ("Test mode") or by opening the page with #test. The real save is never read after this or written:
// saveProfile / saveChoice do nothing while testMode.on. The Sandbox mission uses the loadout picked in the Loadout tab.
let sandbox = false, godMode = false;
function enterTestMode() {
  if (testMode.on) return;
  testMode.on = true;
  profile = testProfile();
  choice.primary = choice.secondary = null; choice.support = null; choice.backpack = 'none'; choice.items = ['frag']; choice.stratagems = []; choice.perk = ''; choice.teamPerk = '';
  const b = document.createElement('div'); b.id = 'testBadge'; b.textContent = 'TEST MODE · nothing is saved · reload the page to leave';
  b.style.cssText = 'position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:99;background:#e2a62b;color:#111;font:700 12px sans-serif;padding:3px 14px;border-radius:0 0 6px 6px;pointer-events:none';
  document.body.appendChild(b);
  $('testMode').classList.add('hidden'); $('sandbox').classList.remove('hidden');
  renderMenu();
}
const sbx = $('sbx');
for (const id of ENEMY_IDS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = ENEMIES[id].name; b.onclick = () => sbSpawn([id]); sbx.appendChild(b); }
for (const [label, fn] of [['Pack (B)', () => sbSpawn(['skitter', 'skitter', 'skitter', 'skitter', 'skitter', 'warrior', 'warrior', 'spitter'])], ['Boss (V)', () => sbSpawn(['broodmother'])], ['Refill (H)', () => sbRefill()], ['God mode (J)', () => { godMode = !godMode; showBanner('God mode', godMode ? 'On' : 'Off', 1.2); }], ['Clear bugs (K)', () => { for (const e of state.enemies) e.dead = true; }]]) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; b.className = 'sbact'; sbx.appendChild(b);
}
$('testMode').onclick = enterTestMode;
$('sandbox').onclick = () => deploy('sandbox', 1, 'op', true);
function sbSpawn(types) {
  const before = state.enemies.length;
  labSpawn(types);
  for (const e of state.enemies.slice(before)) e.sbx = true;
}
function sbRefill() {
  human.alive = true; human.hp = human.maxHp; human.stamina = 1e9;
  for (const g of human.guns) if (g) { const w = weaponFor(g.id, g.att); g.mag = w.mag; g.reserve = w.reserve; g.reloadLeft = 0; }
  for (const it of human.items || []) it.charges = it.max;
  for (const st of human.strats || []) { st.readyAt = 0; if (st.charges !== null) st.charges = Math.max(st.charges, 3); }
  showBanner('Refilled', 'Health, ammo, items and calls', 1.2);
}
function sbKey(k) {
  if (k === 'h') sbRefill();
  else if (k === 'j') { godMode = !godMode; showBanner('God mode', godMode ? 'On' : 'Off', 1.2); }
  else if (k === 'b') sbSpawn(['skitter', 'skitter', 'skitter', 'skitter', 'skitter', 'warrior', 'warrior', 'spitter']);
  else if (k === 'v') sbSpawn(['broodmother']);
  else if (k === 'k') for (const e of state.enemies) e.dead = true;
  else if (k === 't') sbx.classList.toggle('hidden');
}
// the sandbox has no waves, patrols or objectives: only bugs from the menu exist, and the mission never ends
function sbClean() { state.enemies = state.enemies.filter((e) => e.sbx); state.result = null; state.endReason = null; }
function sbTick() { sbClean(); if (godMode) { human.alive = true; human.hp = human.maxHp; } }
if (location.hash.startsWith('#test')) enterTestMode();
if (location.hash === '#lab' || globalThis.SD_LAB) {
  deploy('lab', 1, 'op');
  globalThis.SD_DEBUG = () => ({ state, human, spawnEnemy, labSpawn, sfx, addDevice, explode, renderer });
  lab = true; labWeapon = 0; labGive();
  $('obj').classList.add('hidden');
}
// screenshot/debug hook: open with #test,debug to reach the live state from a script
if (location.hash.includes('debug')) window.__sd = { get state() { return state; }, get human() { return human; }, step, spawnEnemy, damagePlayer };
