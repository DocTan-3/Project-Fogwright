/* Plays whole careers with the computer player: run after run, with levels, Grace and blessings carrying over,
   until the story so far is cleared. Reports runs needed for Act 1 and for everything, and where runs end.
   node first.js [players] [max runs] */
const SIM = require('./sim.js'), ACT = require('./act.js'), { battle } = require('./bot.js');
const players = +process.argv[2] || 40, cap = +process.argv[3] || 150, needed = [], needed2 = [], whole = [], deaths = {}, stageWins = {};
const pref = o => o.kind === 'rest' ? 3 : o.kind === 'plus' ? 2.5 : o.kind === 'kw' ? 2 : o.kind === 'str' ? 1.8 : 1.5;
for (let p = 0; p < players; p++) {
  const meta = ACT.newMeta(); let runs = 0, cleared = false, act1 = 0, act2 = 0;
  while (!cleared && runs < cap) {
    runs++;
    const run = ACT.newRun(meta, p * 7919 + runs * 31); let n = 0;
    while (n++ < 400) {
      if (run.stage === 'story') { ACT.turnPage(run); continue; }
      if (run.stage === 'event') { ACT.choose(meta, run, (p + run.battle) % 2); continue; }
      if (run.stage === 'reward') {
        const best = run.offers.map((o, i) => ({ i, v: (o.kind === 'rest' && run.hp > run.maxHp * .5 ? 0 : pref(o)) + Math.random() })).sort((a, b) => b.v - a.v)[0];
        ACT.takeReward(meta, run, best.i); continue;
      }
      if (run.stage === 'skill') { ACT.takeSkill(run, 0); continue; }
      if (run.stage === 'done') { ACT.endRun(meta, run); cleared = true; break; }
      if (run.stage === 'lost') { const k = ACT.stageId(run); deaths[k] = (deaths[k] || 0) + 1; break; }
      if (run.stage !== 'map') { console.log('stuck', run.stage); break; }
      const id = ACT.stageId(run), s = battle(ACT.setup(meta, run), p * 1009 + n * 17 + runs);
      ACT.finish(meta, run, s);
      if (s.phase === 'won') stageWins[id] = (stageWins[id] || 0) + 1;
      if (run.act === 1 && ACT.isBossStage(run) && run.battle === 3 && s.phase === 'won' && !act1) act1 = runs;
      if (ACT.actOf(run).id === 'fords' && ACT.isBossStage(run) && run.battle === 3 && s.phase === 'won' && !act2) act2 = runs;
    }
    /* spend Grace: cheapest blessing first */
    for (let again = true; again;) { again = false; for (const b of ACT.BLESSINGS.slice().sort((x, y) => x.cost[0] - y.cost[0])) if (ACT.bless(meta, b.id)) again = true; }
  }
  needed.push(act1 || 999); needed2.push(act2 || 999); whole.push(cleared ? runs : 999);
}
const sum = (name, l) => { l.sort((a, b) => a - b); console.log(name + ': median', l[l.length >> 1], 'quartiles', l[l.length >> 2], l[(l.length * 3) >> 2], 'min', l[0], 'max', l[l.length - 1], '(999 = not within', cap, 'runs)'); };
sum('runs to clear Act 1', needed); sum('runs to clear Act 2', needed2); sum('runs to clear the story so far', whole);
console.log('where runs end:', Object.entries(deaths).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
