// Integer-only helpers. The simulation never uses floating point maths for game state:
// positions are in milli-tiles (1 tile = 1000), and all division is truncated.

export const TILE = 1000;

/** Floor of the square root of a non-negative safe integer, using integers only. */
export function isqrt(n) {
  if (n < 0) throw new Error('isqrt of negative');
  if (n < 2) return n;
  // Newton's method on integers.
  let x = n;
  let y = idiv(x + 1, 2);
  while (y < x) {
    x = y;
    y = idiv(x + idiv(n, x), 2);
  }
  return x;
}

/** Truncating integer division. */
export function idiv(a, b) {
  return Math.trunc(a / b);
}

/** a * pct / 100, truncated. */
export function pct(a, p) {
  return idiv(a * p, 100);
}

export function dist2(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  return dx * dx + dy * dy;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
