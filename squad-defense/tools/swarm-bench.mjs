// Headless sim benchmark: N skitters rush the base. Prints ms per tick (budget 50 ms at 20 Hz).
import { createMission, step, spawnEnemy } from '../src/sim.js';
import { buildSquad } from '../src/mission.js';
const counts = (process.argv[2] || '100,300,600,1000,2000').split(',').map(Number);
const diff = Number(process.argv[3] || 3);
const mode = process.argv[4] || 'rush'; // rush | ring (bugs ringed round the squad, worst case for targeting)
for (const N of counts) {
  const st = createMission({ seed: 'bench', difficulty: diff, players: buildSquad('bench', 4) });
  st.phaseEndsAt = 1e9; st.enemies = []; st.reinforcements = 1e6;
  if (st.base) st.base.hp = 1e9;
  for (const p of st.players) { p.hp = 1e9; p.maxHp = 1e9; }
  const sp = st.map.spawns;
  if (mode === 'ring') {
    const c = st.players[0];
    for (let i = 0; i < N; i++) { const a = (i / N) * 6.283, r = 4 + (i % 7); spawnEnemy(st, i % 5 ? 'skitter' : 'warrior', { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }, 1); }
  } else for (let i = 0; i < N; i++) spawnEnemy(st, 'skitter', sp[i % sp.length], 1);
  const times = [];
  for (let t = 0; t < 400; t++) { const a = performance.now(); step(st, {}); times.push(performance.now() - a); }
  const seg = (a, b) => { const s = times.slice(a, b).sort((x, y) => x - y); return { avg: s.reduce((p, c) => p + c, 0) / s.length, p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1] }; };
  const early = seg(0, 200), late = seg(200, 400);
  console.log(`N=${N} map=${st.map.w}x${st.map.h} alive=${st.enemies.length} walking avg ${early.avg.toFixed(2)} p95 ${early.p95.toFixed(2)} max ${early.max.toFixed(1)} | later avg ${late.avg.toFixed(2)} p95 ${late.p95.toFixed(2)} max ${late.max.toFixed(1)} ms`);
}
