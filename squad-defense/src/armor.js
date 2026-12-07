// Armor and facing, as pure functions of a bug and where a hit comes from. Used by the simulation
// to scale damage and by bots to decide whether to swap weapons or flank. No trig: facing is a unit
// vector (fx, fy) and sides come from a dot product.

import { ARMOR, ENEMIES } from './config.js';

export const FRONT = 0, SIDE = 1, REAR = 2;

// which plate a hit from (sx, sy) lands on
export function hitSide(e, sx, sy) {
  const dx = sx - e.x, dy = sy - e.y;
  const l = Math.sqrt(dx * dx + dy * dy);
  if (l < 0.05 || e.fx === undefined) return SIDE;
  const c = (dx * e.fx + dy * e.fy) / l;
  return c >= ARMOR.frontCos ? FRONT : c <= ARMOR.rearCos ? REAR : SIDE;
}

export function armorOf(e, side) {
  const a = ENEMIES[e.type].armor ? ENEMIES[e.type].armor[side] : 0;
  return Math.max(0, a + (e.elite && side === FRONT ? ARMOR.eliteFront : 0) - (e.lost ? e.lost[side] : 0)); // e.lost: plates broken off by hits (wearPlate in sim.js)
}


// damage multiplier for penetration ap against armor a
export function penMult(ap, a) {
  return ap > a ? 1 : ap === a ? ARMOR.equalMult : 0;
}

// full multiplier for a hit with penetration ap coming from (sx, sy); blasts use the side plate
export function hitMult(e, ap, sx, sy, blast = false) {
  const side = blast ? SIDE : hitSide(e, sx, sy);
  const m = penMult(ap, armorOf(e, side));
  return side === REAR ? m * ARMOR.rearBonus : m;
}
