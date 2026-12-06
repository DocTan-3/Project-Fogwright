#!/usr/bin/env node
// Headless balance runner: plays many seeded all-bot missions with random loadouts and reports
// win rates and contribution by weapon, armor, item and support call, then flags options that
// look dominant, weak or unused. Also checks how difficulty holds up as headcount grows, and
// (with --sweep) how each difficulty tier holds up at its recommended level.
//
//   node tools/balance.mjs [--mode op|defense] [--missions 300] [--sizes 4,8,12] [--size-missions 40]
//                          [--level 15] [--tier N] [--sweep 1,5,10,20,36,55] [--sweep-missions 40]
//                          [--workers 4] [--out report.md]
//
// Bots play at --level with a preset build for that level (src/progression.js botBuild); the tier
// defaults to the one recommended for that level (level 15 = Hard = the tuned baseline).
//
// Missions run in parallel worker threads; each is still a pure function of its seed.

import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { ITEMS, OBJECTIVE_NAMES, PERSONALITIES, STRATAGEMS, TICK_RATE, TIERS, WEAPONS } from '../src/config.js';
import { ARMORS, recommendedTier } from '../src/progression.js';
import { buildSquad, runMission } from '../src/mission.js';

// ---- worker: play one mission, send back a compact summary ------------------------
function playOne(seed, size, mode, level, tier) {
  const s = runMission({ seed, mode, tier, players: buildSquad(seed, size, null, level) });
  return {
    level, tier,
    result: s.result, endReason: s.endReason, banked: s.banked, waveIndex: s.waveIndex, tick: s.tick, extracted: s.extracted,
    heat: s.op ? s.op.heat : 0,
    objectives: s.op ? s.op.objectives.map((o) => ({ type: o.type, done: o.done })) : [],
    players: s.players.map((p) => ({ armor: p.look?.armor ?? 'cadet', loadout: p.loadout, stats: p.stats, extracted: p.extracted, personality: p.personality, bot: p.bot })),
  };
}
if (!isMainThread) {
  parentPort.on('message', ({ id, seed, size, mode, level, tier }) => parentPort.postMessage({ id, r: playOne(seed, size, mode, level, tier) }));
}

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => (a.startsWith('--') ? [...acc, [a.slice(2), arr[i + 1]]] : acc), []));
const MISSIONS = Number(args.missions ?? 300);
const SIZES = String(args.sizes ?? '4,8,12').split(',').map(Number);
const SIZE_MISSIONS = Number(args['size-missions'] ?? 40);
const MODE = args.mode ?? 'op';
const PREFIX = args.prefix ?? (MODE === 'op' ? 'op' : 'bal');
const WORKERS = Number(args.workers ?? Math.max(1, availableParallelism()));
const LEVEL = Number(args.level ?? 15);
const TIER = args.tier != null ? Number(args.tier) : recommendedTier(LEVEL);
const SWEEP = args.sweep ? String(args.sweep).split(',').map(Number) : [];
const SWEEP_MISSIONS = Number(args['sweep-missions'] ?? 40);

const pct = (x) => `${(100 * x).toFixed(0)}%`;
const t0 = Date.now();

async function playAll(jobs) {
  const results = new Array(jobs.length);
  const pool = Array.from({ length: Math.min(WORKERS, jobs.length) }, () => new Worker(new URL(import.meta.url)));
  let next = 0;
  await Promise.all(pool.map((w) => new Promise((resolve, reject) => {
    const feed = () => {
      if (next >= jobs.length) { w.terminate(); resolve(); return; }
      const id = next++;
      w.postMessage({ id, level: LEVEL, tier: TIER, ...jobs[id], mode: MODE });
    };
    w.on('message', ({ id, r }) => { results[id] = r; feed(); });
    w.on('error', reject);
    feed();
  })));
  return results;
}

if (isMainThread) await main();

async function main() {
const mainRuns = await playAll(Array.from({ length: MISSIONS }, (_, i) => ({ seed: `${PREFIX}${i}`, size: 4 })));
const sizeRuns = await playAll(SIZES.flatMap((size) => Array.from({ length: SIZE_MISSIONS }, (_, i) => ({ seed: `${PREFIX}-n${size}-${i}`, size }))));
const sweepRuns = await playAll(SWEEP.flatMap((level) => Array.from({ length: SWEEP_MISSIONS }, (_, i) => ({ seed: `${PREFIX}-l${level}-${i}`, size: 4, level, tier: recommendedTier(level) }))));

// ---- Main sample: 4-player squads (one of each class), random loadouts ------------
const rows = [];
let wins = 0;
const reasons = {};
const objStats = {};
let heatSum = 0, lenSum = 0;
for (const s of mainRuns) {
  const total = s.players.reduce((a, p) => a + p.stats.damage + p.stats.deviceDamage, 0) || 1;
  heatSum += s.heat; lenSum += s.tick;
  for (const o of s.objectives) { objStats[o.type] ??= { n: 0, done: 0 }; objStats[o.type].n++; if (o.done) objStats[o.type].done++; }
  if (s.result === 'win') wins++;
  const r = s.endReason.replace(/^\d+ extracted$/, 'extracted');
  reasons[r] = (reasons[r] || 0) + 1;
  for (const p of s.players) {
    rows.push({
      win: s.result === 'win', wave: s.waveIndex, armor: p.armor, lo: p.loadout, stats: p.stats,
      share: (p.stats.damage + p.stats.deviceDamage) / total, extracted: p.extracted, personality: p.personality,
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
out.push(`Mode: **${MODE === 'op' ? 'Operation (procedural map, objectives, extraction)' : 'Hold the base (waves, then extraction)'}**.`, '');
out.push(`${MISSIONS} all-bot missions, 4-player squads at level ${LEVEL} (tier ${TIER + 1}, ${TIERS[TIER].name}), preset bot builds and random loadouts from their gear, seeds \`${PREFIX}0\`..\`${PREFIX}${MISSIONS - 1}\`. Overall win rate **${pct(base)}**.`, '');
out.push(`End reasons: ${Object.entries(reasons).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '');
out.push(`Average mission length ${(lenSum / MISSIONS / TICK_RATE / 60).toFixed(1)} min.${MODE === 'op' ? ` Average final threat level ${(heatSum / MISSIONS).toFixed(1)}.` : ''}`, '');
if (MODE === 'op') {
  out.push('| Objective | Times rolled | Completed |', '| --- | --- | --- |');
  for (const [k, v] of Object.entries(objStats)) out.push(`| ${OBJECTIVE_NAMES[k]} | ${v.n} | ${pct(v.done / v.n)} |`);
  out.push('');
}
out.push('<<FLAGS>>');
out.push('Win rate is the mission win rate when that option is in the squad (bots play it, so it measures bot-played strength). Damage share is that player\'s part of the squad\'s total damage, devices included.', '');

out.push(table('Main weapon', group((r) => r.lo.primary), (k) => WEAPONS[k].name, { shareSpread: true, gap: true }), '');
out.push(table('Secondary', group((r) => r.lo.secondary), (k) => WEAPONS[k].name, { shareSpread: true, gap: true }), '');
out.push(table('Armor', group((r) => r.armor), (k) => ARMORS[k]?.name ?? k, { gap: true }), '');
out.push(table('Bot personalities', group((r) => r.personality || []), (k) => PERSONALITIES[k].name, { winFlag: false }), '');
out.push(table('Backup items', group((r) => r.lo.items), (k) => ITEMS[k].name), '');
out.push(table('Support calls', group((r) => r.lo.stratagems), (k) => STRATAGEMS[k].name, { gap: true }), '');

// usage checks
const used = { items: 0, strats: 0 };
for (const r of rows) { used.items += r.stats.itemsUsed; used.strats += r.stats.stratsUsed; }
out.push(`Per player per mission: ${(used.items / rows.length).toFixed(1)} backup items used, ${(used.strats / rows.length).toFixed(1)} support calls.`, '');
const avgRes = (res, onlyWins) => { const list = mainRuns.filter((s) => !onlyWins || s.result === 'win'); return (list.reduce((a, s) => a + s.banked[res], 0) / Math.max(1, list.length)).toFixed(0); };
out.push(`Loot banked per mission, all missions (wins only): scrap ${avgRes('scrap')} (${avgRes('scrap', true)}), bio-samples ${avgRes('bio')} (${avgRes('bio', true)}), alloy ${avgRes('alloy')} (${avgRes('alloy', true)}), data cores ${avgRes('data')} (${avgRes('data', true)}).`, '');

// ---- Headcount scaling ---------------------------------------------------------------
out.push('## Headcount scaling', '', `| Squad size | Missions | Win rate | ${MODE === 'op' ? 'Avg objectives done' : 'Avg waves reached'} | Avg length | Avg extracted |`, '| --- | --- | --- | --- | --- | --- |');
const sizeWins = {};
for (const size of SIZES) {
  let w = 0, waves = 0, len = 0, ext = 0;
  const runs = sizeRuns.filter((_, i) => SIZES[Math.floor(i / SIZE_MISSIONS)] === size);
  for (const s of runs) {
    if (s.result === 'win') w++;
    waves += MODE === 'op' ? s.objectives.filter((o) => o.done).length : s.waveIndex; len += s.tick; ext += s.extracted;
  }
  sizeWins[size] = w / SIZE_MISSIONS;
  out.push(`| ${size} | ${SIZE_MISSIONS} | ${pct(w / SIZE_MISSIONS)} | ${(waves / SIZE_MISSIONS).toFixed(1)} | ${(len / SIZE_MISSIONS / TICK_RATE / 60).toFixed(1)} min | ${(ext / SIZE_MISSIONS).toFixed(1)} |`);
}
out.push('');
if (SWEEP.length) {
  out.push('## Tiers at their recommended level', '', '| Level | Tier | Missions | Win rate | Avg length |', '| --- | --- | --- | --- | --- |');
  for (const level of SWEEP) {
    const runs = sweepRuns.filter((s) => s.level === level);
    const w = runs.filter((s) => s.result === 'win').length / runs.length;
    out.push(`| ${level} | ${runs[0].tier + 1} ${TIERS[runs[0].tier].name} | ${runs.length} | ${pct(w)} | ${(runs.reduce((a, s) => a + s.tick, 0) / runs.length / TICK_RATE / 60).toFixed(1)} min |`);
    if (w > 0.5 || w < 0.1) flags.push(`Tier ${runs[0].tier + 1} at level ${level}: bots win ${pct(w)}.`);
  }
  out.push('');
}
const sw = Object.values(sizeWins);
if (Math.max(...sw) - Math.min(...sw) > 0.2) flags.push(`Difficulty does not hold across squad sizes: ${SIZES.map((n) => `${n} players ${pct(sizeWins[n])}`).join(', ')}.`);
const timeouts = (reasons.timeout || 0) + (MODE === 'op' ? reasons['out of time'] || 0 : 0);
if (timeouts) flags.push(`${timeouts} mission(s) ran out of time: bugs got stuck, a stalemate formed, or the squad could not finish.`);
// target is "impossible odds": bots should lose most missions, but not nearly all of them
const [lo, hi] = MODE === 'op' ? [0.12, 0.45] : [0.25, 0.6];
if (base > hi) flags.push(`Overall win rate ${pct(base)} is above the ${pct(hi)} target ceiling: missions may be too easy.`);
if (base < lo) flags.push(`Overall win rate ${pct(base)} is below the ${pct(lo)} target floor: missions may be too hard.`);

out.splice(out.indexOf('<<FLAGS>>'), 1, '## Flags', '', ...(flags.length ? flags.map((f) => `- ${f}`) : ['- Nothing flagged.']), '', '## Loadout tables', '');
out.push(`_Run time ${((Date.now() - t0) / 1000).toFixed(0)} s._`);
const md = out.join('\n');
if (args.out) writeFileSync(args.out, md);
console.log(md);
}
