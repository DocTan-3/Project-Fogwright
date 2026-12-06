// One multiplayer room: the lobby (members, ready check) and the running mission.
// No sockets in here. The host server hands in a `send(connId, message)` function and calls
// advance(now) from its timer, so everything can be tested by calling methods directly.

import { DEFAULT_MODS, PERSONALITY_IDS, RULES, TICK_RATE } from '../config.js';
import { createMission, step, validateLoadout } from '../sim.js';
import { buildSquad } from '../mission.js';
import { makeInputs } from '../bots.js';
import { makeRng } from '../rng.js';
import { EDGE_FIELDS, LEVEL_FIELDS, cleanInput, cleanName, makeSnapshot, stringifySnapshot } from './shared.js';

export const MAX_HUMANS = 4;
export const SIZES = [4, 8, 12];
const STEP_MS = 1000 / TICK_RATE;
const MOD_LIMIT = 100;

// A guest's build comes from their own browser, so the host checks it: loadout legal for the slots
// they claim, numbers finite and bounded, look limited to short strings. Unknown fields are dropped.
export function cleanBuild(b) {
  const mods = { ...DEFAULT_MODS };
  for (const [k, v] of Object.entries(b?.mods ?? {})) {
    if (/^[a-z_]{1,24}$/i.test(k) && Number.isFinite(v)) mods[k] = Math.max(-MOD_LIMIT, Math.min(MOD_LIMIT, v));
  }
  mods.supportSlots = Math.min(8, Math.max(0, mods.supportSlots | 0));
  mods.itemSlots = Math.min(4, Math.max(0, mods.itemSlots | 0));
  let loadout;
  try { loadout = validateLoadout(b?.loadout, mods); } catch { loadout = validateLoadout(null, DEFAULT_MODS); }
  const look = {};
  for (const [k, v] of Object.entries(b?.look ?? {})) if (/^\w{1,16}$/.test(k) && typeof v === 'string' && v.length <= 32) look[k] = v;
  const level = Math.max(1, Math.min(RULES.maxLevel ?? 60, Number.isFinite(b?.level) ? Math.floor(b.level) : 1));
  return { loadout, mods, look, level };
}

export class Room {
  constructor(code, { send, rand = Math.random, snapEvery = 2 }) {
    this.code = code;
    this.send = send;
    this.rand = rand;
    this.snapEvery = snapEvery;
    this.members = []; // { conn, name, build, ready, seat, connected }
    this.leader = null;
    this.phase = 'lobby'; // lobby | running
    this.settings = { size: 4, mode: 'op', difficulty: 'normal' };
    this.state = null;
    this.seatOf = new Map(); // connId -> player id in the running mission
    this.held = new Map(); // player id -> held input fields
    this.edges = new Map(); // player id -> edge fields waiting for the next tick
    this.events = [];
    this.razed = [];
    this.acc = 0;
    this.lastAt = null;
    this.endedAt = 0;
  }

  get empty() { return !this.members.some((m) => m.connected); }

  member(conn) { return this.members.find((m) => m.conn === conn); }

  broadcast(msg) {
    const s = typeof msg === 'string' ? msg : JSON.stringify(msg);
    for (const m of this.members) if (m.connected) this.send(m.conn, s);
  }

  lobbyMessage() {
    return {
      t: 'lobby', code: this.code, phase: this.phase, leader: this.leader, settings: this.settings,
      members: this.members.filter((m) => m.connected).map((m) => ({ id: m.conn, name: m.name, level: m.build.level, ready: m.ready || m.conn === this.leader })),
      maxHumans: MAX_HUMANS,
    };
  }
  pushLobby() { this.broadcast(this.lobbyMessage()); }

  join(conn, { name, build }) {
    if (this.phase !== 'lobby') return 'The mission already started.';
    if (this.members.filter((m) => m.connected).length >= MAX_HUMANS) return `The room is full (${MAX_HUMANS} players).`;
    const taken = new Set(this.members.map((m) => m.name));
    let nm = cleanName(name), n = 2;
    while (taken.has(nm)) nm = `${cleanName(name).slice(0, 13)} ${n++}`;
    this.members.push({ conn, name: nm, build: cleanBuild(build), ready: false, connected: true });
    if (!this.leader) this.leader = conn;
    this.pushLobby();
    return null;
  }

  setBuild(conn, build) {
    const m = this.member(conn);
    if (m && this.phase === 'lobby') { m.build = cleanBuild(build); this.pushLobby(); }
  }

  setReady(conn, ready) {
    const m = this.member(conn);
    if (m && this.phase === 'lobby') { m.ready = !!ready; this.pushLobby(); }
  }

  setSettings(conn, s) {
    if (conn !== this.leader || this.phase !== 'lobby') return;
    if (SIZES.includes(s?.size)) this.settings.size = s.size;
    if (['easy', 'normal', 'hard'].includes(s?.difficulty)) this.settings.difficulty = s.difficulty;
    this.pushLobby();
  }

  leave(conn) {
    const m = this.member(conn);
    if (!m) return;
    m.connected = false;
    if (this.phase === 'lobby') this.members = this.members.filter((x) => x !== m);
    else {
      // A player who drops mid-mission is replaced by a bot with the same name and gear.
      const p = this.state?.players.find((q) => q.id === this.seatOf.get(conn));
      if (p) { p.bot = true; p.personality ||= PERSONALITY_IDS[Math.floor(this.rand() * PERSONALITY_IDS.length)]; }
    }
    if (this.leader === conn) this.leader = this.members.find((x) => x.connected)?.conn ?? null;
    if (this.phase === 'lobby') this.pushLobby();
  }

  // Everyone but the leader has to press ready; the leader pressing start counts as theirs.
  canStart() { return this.members.filter((m) => m.connected).every((m) => m.ready || m.conn === this.leader); }

  start(conn, seed = null) {
    if (conn !== this.leader || this.phase !== 'lobby') return 'Only the host of the room can start.';
    if (!this.canStart()) return 'Waiting for everyone to press Ready.';
    const humans = this.members.filter((m) => m.connected);
    this.members = humans;
    seed = String(seed ?? Math.floor(this.rand() * 36 ** 6).toString(36));
    const size = Math.max(this.settings.size, humans.length);
    const lvl = Math.round(humans.reduce((a, m) => a + m.build.level, 0) / humans.length);
    const players = humans.map((m) => ({ loadout: m.build.loadout, mods: m.build.mods, look: m.build.look, level: m.build.level, bot: false, name: m.name }));
    const bots = buildSquad(seed, size, null, lvl).slice(humans.length);
    const specs = [...players, ...bots];
    this.state = createMission({ seed, mode: this.settings.mode, difficulty: this.settings.difficulty, players: specs });
    this.seatOf = new Map(humans.map((m, i) => [m.conn, i + 1]));
    this.held.clear(); this.edges.clear();
    this.events = []; this.razed = [];
    this.phase = 'running';
    this.acc = 0; this.lastAt = null;
    for (const m of humans) {
      this.send(m.conn, JSON.stringify({ t: 'start', seed, mode: this.settings.mode, difficulty: this.settings.difficulty, players: specs, you: this.seatOf.get(m.conn), tickRate: TICK_RATE, snapEvery: this.snapEvery }));
    }
    return null;
  }

  input(conn, msg) {
    const id = this.seatOf.get(conn);
    if (this.phase !== 'running' || !id) return;
    const { level, edges } = cleanInput(msg);
    this.held.set(id, level);
    this.edges.set(id, { ...(this.edges.get(id) || {}), ...edges });
  }

  // One simulation tick; sends a snapshot every snapEvery ticks and when the mission ends.
  tick() {
    if (this.phase !== 'running') return;
    const s = this.state;
    const humanInputs = {};
    for (const [id, level] of this.held) {
      const p = s.players.find((q) => q.id === id);
      if (p && !p.bot) humanInputs[id] = { ...level, ...(this.edges.get(id) || {}) };
    }
    this.edges.clear();
    step(s, makeInputs(s, humanInputs));
    for (const e of s.events) {
      this.events.push(e);
      if (e.type === 'wall_down') this.razed.push(Math.floor(e.y) * s.map.w + Math.floor(e.x));
    }
    if (s.tick % this.snapEvery === 0 || s.result) {
      s.events = this.events;
      this.broadcast(stringifySnapshot({ ...makeSnapshot(s, { razed: this.razed }), t: 'snap' }));
      this.events = [];
    }
    if (s.result) { this.phase = 'lobby'; this.endedAt = s.tick; for (const m of this.members) m.ready = false; this.pushLobby(); }
  }

  // Drift-free catch-up from a real clock. Capped, so a stalled host does not fast-forward the mission.
  advance(now) {
    if (this.phase !== 'running') { this.lastAt = null; return; }
    if (this.lastAt == null) this.lastAt = now;
    this.acc += Math.min(250, now - this.lastAt);
    this.lastAt = now;
    while (this.acc >= STEP_MS && this.phase === 'running') { this.tick(); this.acc -= STEP_MS; }
  }
}
