// The night director, after Squad Defense's spawn director (ops.js): it plans each night's hordes
// at dusk from the seeded RNG, scales them with the night number and with "heat" (gunfire draws
// them), sends a lone wanderer into camp now and then by day, and lets the Fog bring more of the
// dead to any squad still out scavenging after dark.

import { HOUR, DIRECTOR, GOAL_NIGHTS } from './config.js';
import { rand, randInt, randRange, randPick } from './rng.js';
import { hourOf, dayOf, isNight, log } from './core.js';
import { spawnZombie } from './zombies.js';

export function setupDirector(state) {
  state.dir = { planned: 0, waves: [], nextWander: Math.round(HOUR * randRange(state.rng, 4, 7)), heat: 0, siteNext: {} };
}

// tick of the next time the clock reads `hour` (today or tomorrow)
function tickAtHour(state, hour) {
  const now = hourOf(state);
  let dh = hour - now;
  if (dh < 0) dh += 24;
  return state.tick + Math.round(dh * HOUR);
}

export function nightNumber(state) {
  // nights are numbered by the day they start on
  const h = hourOf(state);
  return h < 12 ? dayOf(state) - 1 : dayOf(state);
}

export function updateDirector(state) {
  const d = state.dir;
  const h = hourOf(state);
  const n = nightNumber(state);
  // plan tonight at dusk
  if (h >= 18 && d.planned < n) {
    d.planned = n;
    const waves = DIRECTOR.waves(n);
    let at = tickAtHour(state, DIRECTOR.firstWaveHour + rand(state.rng) * 0.6);
    const camp = state.maps.camp;
    for (let i = 0; i < waves; i++) {
      const size = DIRECTOR.size(n) + randInt(state.rng, 2) + Math.floor(d.heat);
      const side = randPick(state.rng, ['left', 'right', 'bottom', 'top']);
      d.waves.push({ at, size, side, last: i === waves - 1 });
      at += Math.round(HOUR * randRange(state.rng, ...DIRECTOR.waveGapHours));
    }
    d.heat = 0;
    if (n === GOAL_NIGHTS) d.waves.push({ at: tickAtHour(state, 2.5), size: Math.round(DIRECTOR.size(n) * 1.3), side: 'bottom', horde: true });
    log(state, n === GOAL_NIGHTS ? 'The Fog is rolling in. Something big is moving out there tonight.' : 'The Fog is rolling in. Get everyone close to the fire.', 'warn', 'camp');
  }
  // send the waves
  for (let i = d.waves.length - 1; i >= 0; i--) {
    const w = d.waves[i];
    if (state.tick < w.at) continue;
    d.waves.splice(i, 1);
    const camp = state.maps.camp;
    let pts = camp.spawns.filter((s) => s.side === w.side);
    if (!pts.length) pts = camp.spawns;
    for (let k = 0; k < w.size; k++) {
      const p = randPick(state.rng, pts);
      spawnZombie(state, 'camp', p.x + rand(state.rng) * 0.6 - 0.3, p.y + rand(state.rng) * 0.6 - 0.3, { state: 'hunt', speed: 0.9 + rand(state.rng) * 0.3 });
    }
    state.events.push({ type: 'wave', size: w.size, side: w.side });
    log(state, w.horde ? `A horde of ${w.size} is coming out of the Fog from the ${dirName(w.side)}!` : `${w.size} of the dead are coming from the ${dirName(w.side)}.`, 'bad', 'camp');
  }
  // a wanderer by day
  if (!isNight(state) && state.tick >= d.nextWander) {
    d.nextWander = state.tick + Math.round(HOUR * randRange(state.rng, ...DIRECTOR.dayWanderEveryHours));
    const p = randPick(state.rng, state.maps.camp.spawns);
    spawnZombie(state, 'camp', p.x, p.y, { state: 'wander' });
  }
  // the Fog brings more of the dead to squads still out after dark
  if (isNight(state)) {
    for (const [id, map] of Object.entries(state.maps)) {
      if (id === 'camp') continue;
      if (!state.colonists.some((c) => !c.dead && c.map === id)) continue;
      if (!d.siteNext[id] || d.siteNext[id] < state.tick - HOUR * 3) d.siteNext[id] = state.tick + Math.round(HOUR * 0.5);
      if (state.tick >= d.siteNext[id]) {
        d.siteNext[id] = state.tick + Math.round(HOUR * randRange(state.rng, ...DIRECTOR.siteNightEveryHours));
        const k = 1 + randInt(state.rng, 2 + Math.floor(n / 2));
        for (let i = 0; i < k; i++) { const p = randPick(state.rng, map.spawns); spawnZombie(state, id, p.x, p.y, { state: 'hunt' }); }
      }
    }
  }
}

function dirName(side) { return { left: 'west', right: 'east', top: 'north', bottom: 'south' }[side]; }

export function addHeat(state, v) { state.dir.heat = Math.min(6, state.dir.heat + v); }
