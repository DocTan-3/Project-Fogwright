/* a lurker reaches the Summoner while the army is far away: does anyone come back? */
for (const file of ['./sim.js']) {
  const SIM = require(file); let lost = 0, killed = 0, times = [];
  for (let k = 0; k < 30; k++) {
    const s = SIM.create(k + 1, { boss: 1 }); SIM.start(s, [0, 1, 2]);
    s.boss.spawnT = 1e9; s.nextPick = 1e9; s.regiments.forEach(r => r.waves = 0);
    s.units.forEach((u, i) => { u.x = 500 + (i % 5) * 10; });
    const T = s.units[0]; const lurk = Object.assign({}, T, { id: 999, kind: 'lurker', team: 'foe', x: 120, y: 6, hp: 51, max: 51, dmg: 4.8, reach: 12, edge: 6, regiment: undefined, card: undefined });
    s.units.push(lurk);
    let t = 0; while (s.phase === 'battle' && t < 40 && s.units.some(u => u.id === 999)) { SIM.step(s); s.events.length = 0; t += SIM.STEP; }
    if (!s.units.some(u => u.id === 999)) { killed++; times.push(t); } lost += 100 - s.summoner.hp;
  }
  times.sort((a, b) => a - b);
  console.log(file, 'lurker killed within 40s', killed + '/30', 'median s', times.length ? times[times.length >> 1].toFixed(1) : '-', 'avg summoner damage', (lost / 30).toFixed(0));
}
