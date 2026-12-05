#!/usr/bin/env node
// Headless balance runner: plays many seeded all-bot missions with random loadouts and reports
// win rates and contribution by class, weapon, device, item and stratagem, then flags options
// that look dominant, weak or unused. Also checks how difficulty holds up as headcount grows.
//
//   node tools/balance.mjs [--missions 300] [--sizes 4,8,12] [--size-missions 40] [--out report.md]

import { writeFileSync } from 'node:fs';
import { CLASSES, DEVICES, ITEMS, STRATAGEMS, TICK_RATE, WEAPONS } from '../src/config.js';
import { buildSquad, runMission } from '../src/mission.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => (a.startsWith('--') ? [...acc, [a.slice(2), arr[i + 1]]] : acc), []));
const MISSIONS = Number(args.missions ?? 300);
const SIZES = String(args.sizes ?? '4,8,12').split(',').map(Number);
const SIZE_MISSIONS = Number(args['size-missions'] ?? 40);
const PREFIX = args.prefix ?? 'bal';

const pct = (x) => `${(100 * x).toFixed(0)}%`;
const t0 = Date.now();

function play(seed, size) {
  const s = runMission({ seed, players: buildSquad(seed, size) });
  const total = s.players.reduce((a, p) => a + p.stats.damage + p.stats.deviceDamage, 0) || 1;
  return { s, total };
}

// ---- Main sample: 4-player squads (one of each class), random loadouts ------------
const rows = [];
let wins = 0;
const reasons = {};
for (let i = 0; i < MISSIONS; i++) {
  const { s, total } = play(`${PREFIX}${i}`, 4);
  if (s.result === 'win') wins++;
  const r = s.endReason.replace(/^\d+ extracted$/, 'extracted');
  reasons[r] = (reasons[r] || 0) + 1;
  for (const p of s.players) {
    rows.push({
      win: s.result === 'win', wave: s.waveIndex, cls: p.cls, lo: p.loadout, stats: p.stats,
      share: (p.stats.damage + p.stats.deviceDamage) / total, extracted: p.extracted,
    });
  }
}
const base = wins / MISSIONS;

function group(keyFn) {
  const g = new Map();
  for (const r of rows) for (const k of [].concat(keyFn(r))) {
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(r);
  }
  return g;
}

function summarize(list) {
  const n = list.length;
  const avg = (f) => list.reduce((a, r) => a + f(r), 0) / n;
  return {
    n,
    win: avg((r) => (r.win ? 1 : 0)),
    share: avg((r) => r.share),
    kills: avg((r) => r.stats.kills),
    deaths: avg((r) => r.stats.deaths),
    team: avg((r) => r.stats.teamDamage),
  };
}

const flags = [];
function table(title, g, nameFn, opts = {}) {
  const lines = [`### ${title}`, '', '| Option | Samples | Win rate | Damage share | Kills | Deaths | Team damage |', '| --- | --- | --- | --- | --- | --- | --- |'];
  const entries = [...g.entries()].map(([k, list]) => [k, summarize(list)]).sort((a, b) => b[1].win - a[1].win);
  for (const [k, m] of entries) {
    lines.push(`| ${nameFn(k)} | ${m.n} | ${pct(m.win)} | ${pct(m.share)} | ${m.kills.toFixed(0)} | ${m.deaths.toFixed(2)} | ${m.team.toFixed(0)} |`);
    if (m.n >= 30 && opts.winFlag !== false) {
      const d = m.win - base;
      if (d > 0.12) flags.push(`**${nameFn(k)}** (${title}) wins ${pct(m.win)} vs ${pct(base)} overall: possibly dominant.`);
      if (d < -0.12) flags.push(`**${nameFn(k)}** (${title}) wins ${pct(m.win)} vs ${pct(base)} overall: possibly weak.`);
    }
    if (m.n >= 30 && m.team > 150) flags.push(`**${nameFn(k)}** (${title}) deals ${m.team.toFixed(0)} friendly-fire damage per mission.`);
  }
  // within-group win-rate gap (e.g. the two main weapons of one class)
  if (opts.gap && entries.length > 1 && entries.every(([, m]) => m.n >= 30)) {
    const [hiK, hiM] = entries[0], [loK, loM] = entries[entries.length - 1];
    if (hiM.win - loM.win > 0.12) flags.push(`${title}: **${nameFn(hiK)}** wins ${pct(hiM.win)} vs **${nameFn(loK)}** ${pct(loM.win)}.`);
  }
  // within-group damage share spread (e.g. weapons of one class)
  if (opts.shareSpread && entries.length > 1) {
    const shares = entries.map(([, m]) => m.share);
    const hi = Math.max(...shares), lo = Math.min(...shares);
    if (hi > lo * 1.6) {
      const top = entries.find(([, m]) => m.share === hi)[0], bot = entries.find(([, m]) => m.share === lo)[0];
      flags.push(`${title}: **${nameFn(top)}** does ${pct(hi)} of squad damage vs **${nameFn(bot)}** ${pct(lo)}.`);
    }
  }
  return lines.join('\n');
}

const out = [];
out.push(`# Balance report`, '');
out.push(`${MISSIONS} all-bot missions, 4-player squads (one of each class), random loadouts, seeds \`${PREFIX}0\`..\`${PREFIX}${MISSIONS - 1}\`. Overall win rate **${pct(base)}**.`, '');
out.push(`End reasons: ${Object.entries(reasons).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '');
out.push('<<FLAGS>>');
out.push('Win rate is the mission win rate when that option is in the squad (bots play it, so it measures bot-played strength). Damage share is that player\'s part of the squad\'s total damage, devices included.', '');

out.push(table('Classes', group((r) => r.cls), (k) => CLASSES[k].name, { winFlag: false, shareSpread: true }), '');
for (const cls of Object.keys(CLASSES)) {
  const sub = new Map([...group((r) => (r.cls === cls ? [`${r.lo.primary}`] : [])).entries()]);
  out.push(table(`${CLASSES[cls].name} main weapon`, sub, (k) => WEAPONS[k].name, { shareSpread: true, gap: true }), '');
  const sec = new Map([...group((r) => (r.cls === cls ? [`${r.lo.secondary}`] : [])).entries()]);
  out.push(table(`${CLASSES[cls].name} secondary`, sec, (k) => WEAPONS[k].name, { shareSpread: true, gap: true }), '');
}
out.push(table('Devices', group((r) => r.lo.devices), (k) => DEVICES[k].name, { gap: true }), '');
out.push(table('Backup items', group((r) => r.lo.items), (k) => ITEMS[k].name), '');
out.push(table('Stratagems', group((r) => r.lo.stratagems), (k) => STRATAGEMS[k].name, { gap: true }), '');

// usage checks
const used = { items: 0, strats: 0, devices: 0 };
for (const r of rows) { used.items += r.stats.itemsUsed; used.strats += r.stats.stratsUsed; used.devices += r.stats.devicesPlaced; }
out.push(`Per player per mission: ${(used.devices / rows.length).toFixed(1)} devices placed, ${(used.items / rows.length).toFixed(1)} items used, ${(used.strats / rows.length).toFixed(1)} stratagems called.`, '');

// ---- Headcount scaling ---------------------------------------------------------------
out.push('## Headcount scaling', '', '| Squad size | Missions | Win rate | Avg waves reached | Avg length | Avg extracted | ms per mission |', '| --- | --- | --- | --- | --- | --- | --- |');
const sizeWins = {};
for (const size of SIZES) {
  let w = 0, waves = 0, len = 0, ext = 0;
  const st = Date.now();
  for (let i = 0; i < SIZE_MISSIONS; i++) {
    const { s } = play(`${PREFIX}-n${size}-${i}`, size);
    if (s.result === 'win') w++;
    waves += s.waveIndex; len += s.tick; ext += s.extracted;
  }
  sizeWins[size] = w / SIZE_MISSIONS;
  out.push(`| ${size} | ${SIZE_MISSIONS} | ${pct(w / SIZE_MISSIONS)} | ${(waves / SIZE_MISSIONS).toFixed(1)} | ${(len / SIZE_MISSIONS / TICK_RATE / 60).toFixed(1)} min | ${(ext / SIZE_MISSIONS).toFixed(1)} | ${((Date.now() - st) / SIZE_MISSIONS).toFixed(0)} |`);
}
out.push('');
const sw = Object.values(sizeWins);
if (Math.max(...sw) - Math.min(...sw) > 0.2) flags.push(`Difficulty does not hold across squad sizes: ${SIZES.map((n) => `${n} players ${pct(sizeWins[n])}`).join(', ')}.`);
const timeouts = reasons.timeout || 0;
if (timeouts) flags.push(`${timeouts} mission(s) hit the 30-minute timeout: bugs got stuck or a stalemate formed.`);
if (base > 0.85) flags.push(`Overall win rate ${pct(base)} is high: missions may be too easy for bots.`);
if (base < 0.35) flags.push(`Overall win rate ${pct(base)} is low: missions may be too hard for bots.`);

out.splice(out.indexOf('<<FLAGS>>'), 1, '## Flags', '', ...(flags.length ? flags.map((f) => `- ${f}`) : ['- Nothing flagged.']), '', '## Loadout tables', '');
out.push(`_Run time ${((Date.now() - t0) / 1000).toFixed(0)} s._`);
const md = out.join('\n');
if (args.out) writeFileSync(args.out, md);
console.log(md);
