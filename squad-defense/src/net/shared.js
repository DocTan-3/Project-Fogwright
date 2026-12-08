// Pieces shared by the host server and the browser client: protocol version, input sanitizing,
// and how a mission state is cut into a snapshot (server) and put back together (client).
// The map, the wave list and the rng are static: the client builds them itself from the same
// seed and players, so a snapshot only carries what changes.

import { WALL, FLOOR } from '../map.js';

export const PROTOCOL = 1;
export const SNAP_STATIC = new Set(['map', 'waves', 'rng']);
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

// Names end up in HUD markup, so only plain characters get through.
export function cleanName(s, fallback = 'Guest') {
  const t = String(s ?? '').replace(/[^\w .'\-]/g, '').trim().slice(0, 16);
  return t || fallback;
}

export function makeCode(rand = Math.random) {
  let c = '';
  for (let i = 0; i < 4; i++) c += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return c;
}
export function cleanCode(s) { return String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); }

// Level fields persist between ticks; edge fields fire once, so the server holds them until a tick uses them.
export const EDGE_FIELDS = ['swap', 'reload', 'item', 'interact', 'ready', 'boost', 'pack', 'slot', 'strat', 'device'];
export const LEVEL_FIELDS = ['mx', 'my', 'run', 'ax', 'ay', 'fire'];
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);

// Whatever a guest sends is cut down to the fields the simulation reads, with bounded numbers.
export function cleanInput(m) {
  const level = {
    mx: num(m.mx, -1, 1), my: num(m.my, -1, 1), run: !!m.run, fire: !!m.fire,
    ax: num(m.ax, -1000, 1000), ay: num(m.ay, -1000, 1000),
  };
  const edges = {};
  if (m.swap) edges.swap = true;
  if (m.reload) edges.reload = true;
  if (m.interact) edges.interact = true;
  if (m.ready) edges.ready = true;
  if (m.skip) edges.skip = true; // skip your own drop-pod landing
  if (m.boost) edges.boost = true; // Wing Pack
  if (m.pack) edges.pack = true; // Heron drone
  if (Number.isInteger(m.slot) && m.slot >= 0 && m.slot < 3) edges.slot = m.slot; // 1 primary, 2 secondary, 3 support weapon
  if (Number.isInteger(m.item) && m.item >= 0 && m.item < 4) edges.item = m.item;
  for (const k of ['strat', 'device']) {
    const o = m[k];
    if (o && Number.isInteger(o.slot) && o.slot >= 0 && o.slot < 8) edges[k] = { slot: o.slot, x: num(o.x, -1000, 1000), y: num(o.y, -1000, 1000) };
  }
  return { level, edges };
}

// ---- Snapshots -------------------------------------------------------------------------

export function makeSnapshot(state, extra = {}) {
  const o = {};
  for (const k of Object.keys(state)) if (k[0] !== '_' && !SNAP_STATIC.has(k)) o[k] = state[k];
  return { ...o, ...extra };
}

export function stringifySnapshot(snap) {
  return JSON.stringify(snap, (k, v) => (k[0] === '_' ? undefined : v));
}

// Patch a locally built mission state (same seed, same players) to match a snapshot.
export function applySnapshot(state, snap) {
  for (const k of Object.keys(state)) if (k[0] !== '_' && !SNAP_STATIC.has(k) && !(k in snap)) delete state[k];
  for (const k of Object.keys(snap)) {
    if (k === 'razed') continue;
    state[k] = snap[k];
  }
  if (snap.razed) for (const i of snap.razed) if (state.map.tiles[i] === WALL) state.map.tiles[i] = FLOOR;
  state._dirty = true;
  return state;
}
