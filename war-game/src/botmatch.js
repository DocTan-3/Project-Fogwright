// Plays a whole match between bots. Used by the headless runner and the tests.

import { createMatch, playRound, getPlayerView } from './sim.js';
import { botPlan } from './bot.js';
import { createRng, deriveSeed, shuffleInPlace } from './rng.js';
import { CARD_IDS } from './cards.js';

export function playBotMatch({ seed, decks, config }) {
  const state = createMatch({ seed, decks, config });
  const botRngs = state.players.map((p) => createRng(deriveSeed(seed, p.index)));
  while (state.winner === null) {
    const plans = state.players.map((p) => botPlan(getPlayerView(state, p.index), botRngs[p.index]));
    playRound(state, plans);
  }
  return state;
}

/** A random deck of `size` distinct cards from the pool, chosen by a seeded RNG. */
export function randomDeck(rng, size = 8, pool = CARD_IDS) {
  return shuffleInPlace(rng, [...pool]).slice(0, size);
}
