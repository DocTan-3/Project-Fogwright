// A simple stand-in player for headless runs and tests: rings the fire with walls and a door,
// builds beds and a workbench, queues a club, and (optionally) sends Alpha scavenging each morning.
import { HOUR } from '../src/config.js';
import { hourOf } from '../src/core.js';

export function autopilot(state, { scavenge = false } = {}) {
  let placed = false, sentDay = 0;
  return (s) => {
    const cmds = [];
    const camp = s.maps.camp;
    if (!placed && s.tick > 10) {
      placed = true;
      const fire = camp.structs.find((x) => x.kind === 'campfire');
      const cx = fire.tx + 1, cy = fire.ty + 1, R = 5;
      const walls = [];
      for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== R) continue;
        walls.push([x, y]);
      }
      cmds.push({ type: 'build', kind: 'bed', tiles: [[cx - 3, cy + 3], [cx - 1, cy + 3], [cx + 1, cy + 3]] });
      cmds.push({ type: 'build', kind: 'door', tiles: [[cx, cy - R], [cx, cy + R]] });
      cmds.push({ type: 'build', kind: 'wall', tiles: walls.filter(([x, y]) => x !== cx) });
      cmds.push({ type: 'build', kind: 'workbench', tiles: [[cx + 3, cy - 3]] });
      cmds.push({ type: 'build', kind: 'torch', tiles: [[cx + 3, cy + 3]] });
      cmds.push({ type: 'build', kind: 'salvage', tiles: [[cx - 3, cy - 3]] });
    }
    const wb = camp.structs.find((x) => x.kind === 'workbench' && x.built);
    if (wb && !wb.bills.length && !wb.queued) { wb.queued = true; cmds.push({ type: 'bill', sid: wb.id, recipe: 'club' }, { type: 'bill', sid: wb.id, recipe: 'scrapvest' }); }
    const day = Math.floor((7 * HOUR + s.tick) / (24 * HOUR)) + 1;
    if (scavenge && day > sentDay && hourOf(s) >= 7.5 && hourOf(s) < 9) {
      sentDay = day;
      const order = ['house', 'gas', 'farm', 'pharmacy', 'police'];
      const dest = order[(day - 1) % order.length];
      const ids = s.colonists.filter((c) => !c.dead && c.squad === 1 && c.map === 'camp' && !c.patient).map((c) => c.id);
      if (ids.length) cmds.push({ type: 'send', ids, dest });
    }
    for (const c of s.colonists) if (!c.dead && c.infected && ['larm', 'rarm', 'lleg', 'rleg'].includes(c.infected.part) && !c.patient && c.map === 'camp') cmds.push({ type: 'amputate', id: c.id });
    return cmds;
  };
}
