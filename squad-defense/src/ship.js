// The player's ship: the main menu is the ship, and its decks are upgraded with data cores
// (Doc, 2026-12-06). Tiers and perks live in progression.js because they feed statsFor; this file
// is the read-only view the menu draws: name, tier, perk now and next, cost and what blocks it.

import { MODULE_COST, MODULE_LEVELS, MODULE_PERKS, SHIP_DECK_IDS, canUpgradeModule, shipTier } from './progression.js';

export const DEFAULT_SHIP_NAME = 'SES Vanguard';
const MK = ['', 'I', 'II', 'III', 'IV', 'V'];
export const DECK_MAX = 5;

export const DECKS = [
  { id: 'bridge', name: 'Bridge', go: 'mission', blurb: 'Command deck. Picks the mission and the squad.' },
  { id: 'armory', name: 'Armory', go: 'loadout', blurb: 'Weapons, armor and backup items.' },
  { id: 'rnd', name: 'R&D Bay', go: 'ship:rnd', blurb: 'Research labs for new gear.' },
  { id: 'neural', name: 'Neural Core', go: 'ship:skills', blurb: 'Training and implants.' },
  { id: 'drop', name: 'Drop Bay', go: 'loadout:support', blurb: 'Support calls to bring down.' },
  { id: 'armament', name: 'Gun Deck', go: 'loadout:support', blurb: 'Hull turrets and ship guns. Powers ship-based support calls.' },
  { id: 'barracks', name: 'Barracks', go: 'loadout:support', blurb: 'Garrison troopers. Each Mk adds a trooper to Garrison Drop.' },
];

export function shipStatus(profile) {
  const decks = DECKS.map((d) => {
    const tier = shipTier(profile, d.id);
    const full = tier >= DECK_MAX;
    let blocked = null;
    if (!full && profile.level < MODULE_LEVELS[tier]) blocked = `reach level ${MODULE_LEVELS[tier]}`;
    else if (!full && (profile.bank.data ?? 0) < MODULE_COST[tier]) blocked = `needs ${MODULE_COST[tier]} data cores`;
    return {
      ...d, tier, mk: tier ? `Mk ${MK[tier]}` : 'Offline',
      perk: tier ? MODULE_PERKS[d.id].text(tier) : 'No perk yet.',
      nextPerk: full ? null : MODULE_PERKS[d.id].text(tier + 1),
      cost: full ? null : MODULE_COST[tier], level: full ? null : MODULE_LEVELS[tier],
      canUpgrade: canUpgradeModule(profile, d.id), blocked,
    };
  });
  const total = decks.reduce((a, d) => a + d.tier, 0);
  return { name: profile.shipName || DEFAULT_SHIP_NAME, decks, total, max: DECK_MAX * SHIP_DECK_IDS.length };
}
