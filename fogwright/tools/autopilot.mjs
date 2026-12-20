// A stand-in player for headless runs and tests. The game is played only through decisions, so the
// autopilot just answers each one: 'ai' picks the option a sensible player would (each option's ai
// score), 'skip' always skips, 'random' picks anything.
import { aiChoice } from '../src/decisions.js';
import { rand } from '../src/rng.js';

export function autopilot(state, { mode = 'ai' } = {}) {
  return (s) => {
    const pd = s.dec && s.dec.pending;
    if (!pd) return [];
    let i;
    if (mode === 'skip') i = -1;
    else if (mode === 'random') i = Math.floor(rand(s.rng) * (pd.options.length + (pd.skip ? 1 : 0))) - (pd.skip ? 1 : 0);
    else i = aiChoice(s);
    return [{ type: 'decide', i }];
  };
}
