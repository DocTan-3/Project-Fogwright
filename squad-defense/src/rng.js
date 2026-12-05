// Seeded random numbers kept as plain data inside the mission state ({ s: uint32 }),
// so a state can be serialized, sent over a network or replayed. Never use Math.random in src/.

export function hashSeed(seed) {
  if (typeof seed === 'number') return seed >>> 0;
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function makeRng(seed) {
  return { s: hashSeed(seed) };
}

// mulberry32
export function rand(r) {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(r, n) {
  return Math.floor(rand(r) * n);
}

export function randRange(r, a, b) {
  return a + rand(r) * (b - a);
}

export function randPick(r, arr) {
  return arr[randInt(r, arr.length)];
}

export function randWeighted(r, entries) {
  // entries: [[value, weight], ...]
  let total = 0;
  for (const [, w] of entries) total += w;
  let x = rand(r) * total;
  for (const [v, w] of entries) {
    x -= w;
    if (x < 0) return v;
  }
  return entries[entries.length - 1][0];
}

export function shuffled(r, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(r, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
