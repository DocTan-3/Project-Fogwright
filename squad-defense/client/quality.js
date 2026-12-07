// Graphics quality: Auto, Low, Medium, High. Auto starts from the device and steps down (never up) if frames run long.
//   dprCap    highest device-pixel ratio the game canvas renders at (the canvas is stretched to fill the screen)
//   fog       fog canvas resolution as a fraction of the game canvas
//   sprites   bugs are stamped from cached sprites ('swarm' = only while many bugs are on screen)
//   miniEvery radar/minimap redraws every N frames while it is closed
//   fxCap     most short-lived effects kept at once
export const LEVELS = {
  high: { dprCap: 2, fog: 1, sprites: 'swarm', miniEvery: 1, fxCap: 400 },
  medium: { dprCap: 1.25, fog: 0.5, sprites: 'always', miniEvery: 2, fxCap: 200 },
  low: { dprCap: 1, fog: 0.5, sprites: 'always', miniEvery: 3, fxCap: 100 },
};
const ORDER = ['low', 'medium', 'high'];
const KEY = 'sd.quality';

export function savedQuality() {
  const u = /[?&]q=(low|medium|high)/.exec(globalThis.location?.search || ''); if (u) return u[1];
  try { const v = globalThis.localStorage?.getItem(KEY); if (v === 'low' || v === 'medium' || v === 'high') return v; } catch { /* private mode */ }
  return 'auto';
}
export function saveQuality(v) { try { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* ignore */ } }

// what Auto starts at: phones and tablets (touch, big pixel ratio) begin on Medium, weak CPUs on Low
export function autoStart(env = globalThis) {
  const coarse = !!env.matchMedia?.('(pointer: coarse)').matches;
  const cores = env.navigator?.hardwareConcurrency || 8, mem = env.navigator?.deviceMemory || 8;
  if (coarse && (cores <= 6 || mem <= 4)) return 'low';
  if (coarse || (env.devicePixelRatio || 1) > 2) return 'medium';
  return 'high';
}
export const stepDown = (q) => ORDER[Math.max(0, ORDER.indexOf(q) - 1)];

// Watches frame gaps in Auto mode; after a warm-up, a slow average drops one level (then waits before judging again).
export function createGovernor(onDrop) {
  let ema = 16.7, last = 0, since = 0, warm = 0;
  return {
    frame(nowMs, level, auto) {
      if (last) {
        const dt = Math.min(100, nowMs - last);
        ema += (dt - ema) * 0.04;
        warm += dt;
        if (auto && warm > 5000 && ema > 24 && level !== 'low') { const q = stepDown(level); warm = -4000; ema = 16.7; onDrop(q); }
      }
      last = nowMs; since++;
    },
    reset() { last = 0; warm = 0; ema = 16.7; },
    get ms() { return ema; },
  };
}
