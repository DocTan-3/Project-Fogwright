// The player's ship: the main menu is the ship, and its decks grow as the profile does.
// Pure functions over the plain-JSON profile (see progression.js). Nothing here is spent or stored:
// every deck's tier is read off what the player has already earned, so the ship upgrades itself
// as ranks, research and training come in. (Guess, to confirm with Doc: later, ship modules could
// cost data cores and become their own upgrade list, like the Helldivers Super Destroyer.)

import { DIVISIONS, supportSlotsFor } from './progression.js';

export const SHIP_NAME = 'SES Vanguard'; // placeholder name

const MK = ['', 'I', 'II', 'III', 'IV', 'V'];
export const DECK_MAX = 5;

// Tier = how many of these thresholds the value has reached (tier 0 = not yet online).
function tierOf(value, thresholds) { return thresholds.filter((t) => value >= t).length; }
function nextAt(value, thresholds) { return thresholds.find((t) => value < t) ?? null; }

export const DECKS = [
  { id: 'bridge', name: 'Bridge', go: 'mission', from: 'level', thresholds: [1, 10, 20, 35, 50], unit: 'level',
    blurb: 'Command deck. Picks the mission and the squad. Grows with your rank.' },
  { id: 'armory', name: 'Armory', go: 'loadout', from: 'gear', thresholds: [1, 4, 9, 16, 25], unit: 'gear pieces',
    blurb: 'Weapons, armor and backup items. Grows with the gear you have researched.' },
  { id: 'rnd', name: 'R&D Bay', go: 'ship:rnd', from: 'divisions', thresholds: [1, 2, 3, 5, 6], unit: 'divisions started',
    blurb: 'Research labs. Grows as you start more R&D divisions.' },
  { id: 'neural', name: 'Neural Core', go: 'ship:skills', from: 'trained', thresholds: [1, 6, 16, 32, 50], unit: 'skill points spent',
    blurb: 'Training and implants. Grows with the skill points you have spent.' },
  { id: 'drop', name: 'Drop Bay', go: 'loadout:support', from: 'slots', thresholds: [1, 2, 3, 4, 5], unit: 'support slots',
    blurb: 'Support calls to bring down. A slot opens at levels 2, 5, 10, 15 and 20.' },
];

function counts(profile) {
  const gear = (profile.owned || []).length + 1; // basic issue counts as one
  const divisions = DIVISIONS.filter((d) => d.pages.some((pg) => pg.some((g) => (profile.owned || []).includes(g)))).length;
  return {
    level: profile.level,
    gear,
    divisions,
    trained: Math.max(0, (profile.tree || []).length - 1),
    slots: supportSlotsFor(profile.level),
  };
}

export function shipStatus(profile) {
  const c = counts(profile);
  const decks = DECKS.map((d) => {
    const value = c[d.from];
    const tier = Math.min(DECK_MAX, tierOf(value, d.thresholds));
    return { ...d, value, tier, mk: MK[tier] ? `Mk ${MK[tier]}` : 'Offline', next: nextAt(value, d.thresholds) };
  });
  const total = decks.reduce((a, d) => a + d.tier, 0);
  return { name: SHIP_NAME, decks, total, max: DECK_MAX * DECKS.length };
}
