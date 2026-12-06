// Wave plan from a seed and the headcount: each wave gets a theme, a budget that grows with the
// wave number and the number of players, one or more active spawn points, and a spawn schedule.

import { makeRng, rand, randInt, randPick, randWeighted } from './rng.js';
import { ELITE, ENEMIES, ENEMY_IDS, RULES, WAVE_THEMES, headcountScale, sec, waveBudget } from './config.js';

export function generateWaves(seed, players, spawnCount, opts = {}) {
  const r = makeRng(`waves:${seed}`);
  const count = opts.waves ?? RULES.waves;
  const scale = headcountScale(players);
  const difficulty = opts.difficulty ?? 1;
  // unlock waves wobble by one wave per seed
  const unlock = {};
  for (const id of ENEMY_IDS) unlock[id] = Math.max(1, ENEMIES[id].firstWave + (ENEMIES[id].firstWave > 1 ? randInt(r, 3) - 1 : 0));
  const themes = Object.keys(WAVE_THEMES);
  const waves = [];
  for (let wave = 1; wave <= count; wave++) {
    const theme = wave <= 2 ? 'mixed' : randPick(r, themes);
    const budget = Math.round(waveBudget(wave) * scale.budget * difficulty);
    const weights = ENEMY_IDS.filter((id) => unlock[id] <= wave).map((id) => [id, WAVE_THEMES[theme][id]]);
    const groups = [];
    let left = budget;
    while (left > 0) {
      const affordable = weights.filter(([id]) => ENEMIES[id].cost <= left);
      if (!affordable.length) break;
      const type = randWeighted(r, affordable);
      left -= ENEMIES[type].cost;
      groups.push(type);
    }
    // active spawn points this wave: 1 early, up to all later
    const active = Math.min(spawnCount, 1 + Math.floor((wave - 1) / 3) + (rand(r) < 0.3 ? 1 : 0));
    const spawnOrder = [];
    const pool = [...Array(spawnCount).keys()];
    for (let i = 0; i < active; i++) spawnOrder.push(pool.splice(randInt(r, pool.length), 1)[0]);
    // schedule: enemies come in bursts spread over the wave
    const duration = sec(18 + wave * 2);
    const bursts = 3 + randInt(r, 3) + Math.floor(wave / 2);
    const eliteChance = ELITE.chancePerWave * (wave - 1) * (opts.elite ?? 1);
    const spawns = groups.map((type, i) => {
      const burst = i % bursts;
      const at = Math.floor((burst / bursts) * duration) + randInt(r, sec(2));
      const elite = ENEMIES[type].role !== 'swarm' && rand(r) < eliteChance;
      return { type, at, spawn: spawnOrder[randInt(r, spawnOrder.length)], elite };
    });
    // bosses: always on the last wave; a mid-mission boss on some seeds
    const bossWave = opts.boss !== false && (wave === count || (wave === Math.ceil(count / 2) + 1 && rand(r) < 0.5));
    if (bossWave) {
      const bosses = 1 + Math.floor(Math.max(0, players - 4) / 8); // 1 at 4-11 players, 2 at 12-19, 3 at 20
      for (let b = 0; b < bosses; b++) spawns.push({ type: 'broodmother', at: Math.floor(duration * 0.4) + b * sec(3), spawn: spawnOrder[b % spawnOrder.length], elite: false });
    }
    spawns.sort((a, b) => a.at - b.at || a.type.localeCompare(b.type));
    waves.push({ wave, theme, budget, boss: bossWave, spawns, activeSpawns: spawnOrder, hpMult: scale.enemyHp * (1 + 0.04 * (wave - 1)) });
  }
  return waves;
}
