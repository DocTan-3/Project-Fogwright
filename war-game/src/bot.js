// A simple scripted bot. It only reads a player view (never the full state), so it cannot cheat,
// and it takes its own seeded RNG so its choices are reproducible.

import { CARDS } from './cards.js';
import { randInt } from './rng.js';
import { TILE, idiv, clamp } from './fixed.js';

// Rough value per supply, used to choose what to buy first.
const PRIORITY = {
  golem: 9, catapult: 8, gunners: 7, raiders: 7, outriders: 6, militia: 5,
  firestorm: 6, plating: 6, whetstone: 6, charge: 4, hold: 3, mines: 4,
};

function power(units) {
  let p = 0;
  for (const u of units) p += idiv(u.hp * u.atk, Math.max(1, u.cooldown));
  return p;
}

/** Build a plan for `view.playerIndex`. */
export function botPlan(view, rng) {
  const me = view.playerIndex;
  const forward = view.team === 0 ? 1 : -1;
  const zone = view.deployZone;
  const tzone = view.trapZone;
  const mine = view.units.filter((u) => u.owner === me && u.alive);
  const foes = view.units.filter((u) => u.team !== view.team && u.alive);
  // Bias placement towards the enemy's centre of mass in our sector, if we know it.
  let focusX = idiv(zone.x0 + zone.x1, 2) + (randInt(rng, 9) - 4) * TILE;
  if (foes.length) {
    let sx = 0;
    for (const f of foes) sx += f.x;
    focusX = clamp(idiv(sx, foes.length), zone.x0 + 2 * TILE, zone.x1 - 2 * TILE);
  }
  const edgeY = view.team === 0 ? zone.y0 : zone.y1;
  const rowY = (tilesFromEdge) => edgeY + forward * tilesFromEdge * TILE;

  // Order hand by priority with a little noise, then buy what we can afford.
  const hand = view.me.hand.map((id) => ({ id, score: PRIORITY[id] * 10 + randInt(rng, 15) }));
  hand.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  let supply = view.me.supply;
  const actions = [];
  const myPower = power(mine), foePower = power(foes);
  let ordered = false;

  for (const { id } of hand) {
    const card = CARDS[id];
    if (card.cost > supply) continue;
    let act = null;
    if (card.type === 'unit') {
      const st = card.unit;
      const depth = st.ranged ? 1 + randInt(rng, 2) : 5 + randInt(rng, 3);
      let x = focusX + (randInt(rng, 7) - 3) * TILE;
      if (st.huntsRanged) x = randInt(rng, 2) ? zone.x0 + 2 * TILE : zone.x1 - 2 * TILE;
      act = { card: id, x: clamp(x, zone.x0 + TILE, zone.x1 - TILE), y: rowY(depth) };
    } else if (card.type === 'buff') {
      // Strongest squad we already have on the field.
      const squads = new Map();
      for (const u of mine) squads.set(u.squad, (squads.get(u.squad) || 0) + u.hp * u.atk);
      let best = null, bestV = -1;
      for (const [sq, v] of squads) if (v > bestV) { best = sq; bestV = v; }
      if (best !== null) act = { card: id, squad: best };
    } else if (card.type === 'order' && !ordered) {
      if (id === 'charge' && myPower >= foePower) act = { card: id };
      if (id === 'hold' && foePower > idiv(myPower * 13, 10)) act = { card: id };
      if (act) ordered = true;
    } else if (card.type === 'trap') {
      const y = view.team === 0 ? tzone.y1 - 3 * TILE : tzone.y0 + 3 * TILE;
      act = { card: id, x: clamp(focusX + (randInt(rng, 5) - 2) * TILE, tzone.x0 + TILE, tzone.x1 - TILE), y };
    } else if (card.type === 'magic') {
      if (foes.length >= 3) {
        // Aim where the enemy army was placed (they reset to their placements each round),
        // a little forward, since they will have moved for two seconds.
        let sx = 0, sy = 0;
        for (const f of foes) { sx += f.x; sy += f.y; }
        const y = idiv(sy, foes.length) - forward * 2 * TILE;
        act = { card: id, x: idiv(sx, foes.length), y: clamp(y, 0, view.field.h) };
      }
    }
    if (act) { actions.push(act); supply -= card.cost; }
  }
  return { actions };
}
