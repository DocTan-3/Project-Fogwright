/* plays whole acts to measure difficulty */
const SIM = require('./sim.js'), ACT = require('./act.js');
const order = { ruadhan_hounds: 1.8, ruadhan_riders: 0.5, ruadhan_tamer: 3.2, ruadhan_call: 4.4, aurelan_knights: 0.8, aurelan_pikes: 1.2, aurelan_banner: 3.9, aurelan_charter: 4.6, heavies: 0, militia: 1, archers: 2, tech_gun_crew: 2.2, wayfolk_skirmishers: 2.5, banner: 3, magic_wild_spirit: 3, knives: 3.5, magic_hedge_witch: 3.6, tech_barricade: 3.8, wayfolk_caravan: 1.5, tech_turret: 3.9, mercy: 4, magic_hedge_charm: 4.2, wayfolk_road_kin: 4.5, rally: 5 };
function battle(setup, seed) {
  const s = SIM.create(seed, setup); let r = seed % 2147483646 + 1; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
  const ch = cards => cards.map((c, i) => ({ i, v: order[c.id] + rnd() * 2 })).sort((a, b) => a.v - b.v).map(o => o.i);
  SIM.start(s, ch(s.hand).slice(0, s.cfg.keep || 3));
  let n = 0, moves = 0, picks = 0;
  while ((s.phase === 'battle' || s.phase === 'pick') && n++ < 12000) {
    if (s.phase === 'pick') { SIM.pick(s, ch(s.offer)[0]); picks++; } else SIM.step(s);
    for (const e of s.events) if (e.fx === 'move') moves++;
    s.events.length = 0;
  }
  s.moves = moves; s.picks = picks; return s;
}
module.exports = { battle };
