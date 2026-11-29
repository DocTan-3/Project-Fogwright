const SIM = require('./sim.js'), ACT = require('./act.js'), { battle } = require('./bot.js');
const t0 = Date.now(), r = {};
for (let a = 0; Date.now() - t0 < 25000; a++) {
  const meta = ACT.newMeta(); let run = ACT.newRun(meta, a * 31 + 1), n = 0;
  while (run.stage !== 'done' && n++ < 25) {
    const i = run.battle, key = i + ' claimed#' + Math.min(meta.claimed, 3), s = battle(ACT.setup(meta, run), a * 1009 + n * 17);
    r[key] = r[key] || [0, 0, ACT.level(meta.xp)]; r[key][1]++; ACT.finish(meta, run, s);
    if (run.stage === 'lost') run = ACT.nextClaimed(meta, a * 77 + n);
    else { r[key][0]++; ACT.afterReward(run); if (run.stage === 'event') ACT.choose(meta, run, (a + i) % 2); }
  }
}
for (const k of Object.keys(r).sort()) console.log(k, 'win', (100 * r[k][0] / r[k][1] | 0), 'n', r[k][1], 'level', r[k][2]);
