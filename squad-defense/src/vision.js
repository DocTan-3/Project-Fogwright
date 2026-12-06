// Squad vision as a pure function of the mission state. Each living player sees a small circle all
// around plus the view cone of their active weapon, pointing where they aim. Sentries see their own
// range. Rock, cliffs and walls block sight. With shared vision (VISION.shared) a squad sees
// everything any of its members sees. A server can use visibleEnemyIds() to send each squad only
// the bugs it can see.

import { DEVICES, VISION, WEAPONS } from './config.js';
import { isRock } from './map.js';

export function viewCone(p) {
  const [baseRange, cosHalf] = WEAPONS[p.guns[p.slot].id].view;
  const range = baseRange * (1 + (p.mods?.view ?? 0));
  return { range, cosHalf };
}

// true when no solid tile lies between a and b (sampled every half tile)
export function clearLine(map, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.5);
  for (let i = 1; i < n; i++) {
    if (isRock(map, Math.floor(ax + (dx * i) / n), Math.floor(ay + (dy * i) / n))) return false;
  }
  return true;
}

export function playerSees(state, p, x, y) {
  if (!p.alive) return false;
  const dx = x - p.x, dy = y - p.y;
  const d2 = dx * dx + dy * dy;
  if (d2 > VISION.around * VISION.around) {
    const { range, cosHalf } = viewCone(p);
    if (d2 > range * range) return false;
    const d = Math.sqrt(d2);
    if ((dx * p.fx + dy * p.fy) / d < cosHalf) return false;
  }
  return clearLine(state.map, p.x, p.y, x, y);
}

export function squadSees(state, squad, x, y) {
  for (const p of state.players) {
    if ((VISION.shared ? p.squad === squad : false) && playerSees(state, p, x, y)) return true;
  }
  for (const d of state.devices) {
    const def = DEVICES[d.type];
    if (!def.range || d.dead) continue;
    const owner = state.players[d.owner - 1];
    if (owner && owner.squad !== squad) continue;
    if ((x - d.x) ** 2 + (y - d.y) ** 2 <= d.range * d.range && clearLine(state.map, d.x, d.y, x, y)) return true;
  }
  return false;
}

// Ids of the bugs (and nests) a squad can see this tick. Cached per tick in a derived field.
export function visibleEnemyIds(state, squad = 1) {
  const c = state._vis;
  if (c && c.tick === state.tick && c.squad === squad) return c.ids;
  const ids = new Set();
  for (const e of state.enemies) if (!e.dead && squadSees(state, squad, e.x, e.y)) ids.add(e.id);
  state._vis = { tick: state.tick, squad, ids };
  return ids;
}
