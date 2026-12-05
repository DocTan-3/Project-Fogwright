// Seeded integer RNG (mulberry32, returning uint32 instead of floats).
// The state is a plain object so it can be copied, hashed and sent over the wire.

export function createRng(seed) {
  return { s: seed >>> 0 };
}

export function nextU32(rng) {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

/** Integer in [0, n). */
export function randInt(rng, n) {
  if (n <= 0) return 0;
  return nextU32(rng) % n;
}

export function shuffleInPlace(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

/** Derive an independent seed from a base seed and a salt (for per-player bot streams). */
export function deriveSeed(seed, salt) {
  const r = createRng((seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0);
  return nextU32(r);
}
