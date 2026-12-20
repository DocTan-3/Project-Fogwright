#!/usr/bin/env node
// Headless runs: plays the colony on autopilot (a starter build order, then hands off) for N games
// and reports how many survive the 5 nights. Usage: node tools/run-nights.mjs [games] [--scavenge] [--verbose]
import { createGame, step } from '../src/sim.js';
import { HOUR, GOAL_NIGHTS } from '../src/config.js';
import { autopilot } from './autopilot.mjs';

const args = process.argv.slice(2);
const games = Number(args.find((a) => /^\d+$/.test(a)) ?? 10);
const scav = args.includes('--scavenge');
const verbose = args.includes('--verbose');
let won = 0; const rows = [];
for (let g = 0; g < games; g++) {
  const s = createGame({ seed: `run${g}` });
  const ap = autopilot(s, { scavenge: scav });
  const t0 = Date.now();
  while (!s.over && s.nightsSurvived < GOAL_NIGHTS) {
    step(s, ap(s));
    if (verbose) for (const e of s.events) if (e.type === 'log') console.log(`  [d${Math.floor((7 * HOUR + s.tick) / (24 * HOUR)) + 1} ${(((7 + s.tick / HOUR) % 24)).toFixed(1)}h] ${e.text}`);
  }
  const alive = s.colonists.filter((c) => !c.dead).length;
  if (!s.over) won++;
  rows.push(`game ${g}: ${s.over ? 'LOST' : 'survived'} nights=${s.nightsSurvived} alive=${alive} kills=${s.stats.kills} stock=${JSON.stringify(s.stock)} built=${s.maps.camp.structs.filter((x) => x.built).length} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(rows[rows.length - 1]);
}
console.log(`${won}/${games} survived ${GOAL_NIGHTS} nights`);
