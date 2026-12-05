#!/usr/bin/env node
// Headless bot-vs-bot balance runner.
//   node tools/simulate.mjs [--matches 2000] [--seed 1] [--team-size 1] [--deck-size 8] [--json out.json]
// Every match gets random 8-card decks from the 12-card pool, so each card's win rate is
// "how often a deck containing this card wins". Same seed, same numbers, on any machine.

import { playBotMatch, randomDeck } from '../src/botmatch.js';
import { createRng, nextU32 } from '../src/rng.js';
import { CARDS, CARD_IDS } from '../src/cards.js';
import { writeFileSync } from 'node:fs';

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}
const matches = Number(arg('matches', 2000));
const seed = Number(arg('seed', 1)) >>> 0;
const teamSize = Number(arg('team-size', 1));
const deckSize = Number(arg('deck-size', 8));
const jsonOut = arg('json', null);

const meta = createRng(seed);
const stats = Object.fromEntries(CARD_IDS.map((id) => [id, { decks: 0, wins: 0, draws: 0, played: 0 }]));
let draws = 0, rounds = 0, ticks = 0;
const teamWins = [0, 0];
const t0 = Date.now();

for (let m = 0; m < matches; m++) {
  const matchSeed = nextU32(meta);
  const decks = Array.from({ length: teamSize * 2 }, () => randomDeck(meta, deckSize));
  const s = playBotMatch({ seed: matchSeed, decks, config: { teamSize } });
  rounds += s.round;
  if (s.winner === 'draw') draws++; else teamWins[s.winner]++;
  s.players.forEach((p, i) => {
    for (const id of new Set(decks[i])) {
      const st = stats[id];
      st.decks++;
      if (s.winner === p.team) st.wins++;
      else if (s.winner === 'draw') st.draws++;
    }
    for (const plans of s.history) for (const a of plans[i].actions) stats[a.card].played++;
  });
}
const secs = (Date.now() - t0) / 1000;

const rows = CARD_IDS.map((id) => {
  const st = stats[id];
  // Win rate counts a draw as half a win.
  const wr = st.decks ? (st.wins + st.draws / 2) / st.decks : 0;
  const perDeck = st.decks ? st.played / st.decks : 0;
  const flag = wr > 0.55 ? 'HIGH' : wr < 0.45 ? 'LOW' : perDeck < 0.5 ? 'RARELY PLAYED' : '';
  return { id, name: CARDS[id].name, type: CARDS[id].type, cost: CARDS[id].cost, decks: st.decks, winRate: wr, playsPerMatch: perDeck, flag };
}).sort((a, b) => b.winRate - a.winRate);

console.log(`${matches} matches, seed ${seed}, ${teamSize}v${teamSize}, decks of ${deckSize} from ${CARD_IDS.length} cards`);
console.log(`team 0 wins ${teamWins[0]}, team 1 wins ${teamWins[1]}, draws ${draws}; avg ${(rounds / matches).toFixed(2)} rounds; ${secs.toFixed(1)} s (${(matches / secs).toFixed(0)} matches/s)`);
console.log('');
console.log('card          type    cost  in decks  win rate  plays/match  flag');
for (const r of rows) {
  console.log(`${r.name.padEnd(14)}${r.type.padEnd(8)}${String(r.cost).padStart(4)}  ${String(r.decks).padStart(8)}  ${(r.winRate * 100).toFixed(1).padStart(7)}%  ${r.playsPerMatch.toFixed(2).padStart(11)}  ${r.flag}`);
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ matches, seed, teamSize, deckSize, teamWins, draws, rows }, null, 2));
