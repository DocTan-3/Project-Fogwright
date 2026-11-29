const SIM = require('./sim.js'), { battle } = require('./bot.js');
const kits = [ { level: 1 }, { level: 2, deck: [...SIM.STARTER, 'mercy', 'knives'], skills: ['arm'] },
  { level: 3, deck: [...SIM.STARTER, 'mercy', 'knives', 'banner'], skills: ['arm', 'bulwark'] },
  { level: 3, deck: [...SIM.STARTER, 'mercy', 'knives', 'banner', 'militia'], ranks: { archers: 1 }, skills: ['arm', 'bulwark', 'furnace'] } ];
const [i, list, N] = [+process.argv[2], JSON.parse(process.argv[3]), +process.argv[4] || 14], t0 = Date.now(), base = Object.assign({}, SIM.BOSSES[i]);
for (const c of list) { if (Date.now() - t0 > 25000) break; Object.assign(SIM.BOSSES[i], base, c); let w = 0, t = [], p = 0;
  for (let k = 0; k < N; k++) { const s = battle(Object.assign({ boss: i }, kits[i]), k * 7919 + 11); if (s.phase === 'won') w++; t.push(s.t); p += s.picks; }
  t.sort((a, b) => a - b); console.log(i, JSON.stringify(c), 'win', (100 * w / N | 0), 'med', t[N >> 1] | 0, 'picks', (p / N).toFixed(1)); }
