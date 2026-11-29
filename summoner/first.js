/* plays whole runs (prologue, Act 1, Act 3) with the computer player to measure difficulty by battle and attempt */
const SIM = require('./sim.js'), ACT = require('./act.js'), { battle } = require('./bot.js');
const t0 = Date.now(), r = {}, limit = +process.argv[2] || 25000;
for (let a = 0; Date.now() - t0 < limit; a++) {
  const meta = ACT.newMeta(), run = ACT.newRun(meta, a * 31 + 1); let n = 0, tries = 0, at = '';
  while (run.stage !== 'done' && n++ < 200) {
    if (run.stage === 'story') { ACT.turnPage(run); continue; }
    if (run.stage === 'reward') { ACT.afterReward(run); continue; }
    if (run.stage === 'event') { ACT.choose(meta, run, (a + run.battle) % 2); continue; }
    if (run.stage === 'lost') { ACT.restartAct(meta, run); continue; }
    const id = ACT.actOf(run).battles[run.battle].id, here = run.act + '.' + run.battle;
    tries = here === at ? tries + 1 : 1; at = here;
    const key = `${run.act}.${run.battle} ${id.padEnd(9)} try#${Math.min(tries, 3)}`;
    const s = battle(ACT.setup(meta, run), a * 1009 + n * 17);
    r[key] = r[key] || [0, 0, ACT.level(meta.xp)]; r[key][1]++; ACT.finish(meta, run, s);
    if (run.stage !== 'lost') r[key][0]++;
  }
}
for (const k of Object.keys(r).sort()) console.log(k, 'win', (100 * r[k][0] / r[k][1] | 0) + '%', 'n', r[k][1], 'level', r[k][2]);
