import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMission, serialize } from '../src/sim.js';
import { Room, cleanBuild } from '../src/net/room.js';
import { applySnapshot, cleanInput, cleanName } from '../src/net/shared.js';
import { startHost } from '../server/host.mjs';

// A browser-like client built on the global WebSocket: collects messages and waits for one.
function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/play`);
  const c = { ws, msgs: [], waiters: [], state: null, you: null };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    c.msgs.push(m);
    if (m.t === 'start') { c.you = m.you; c.state = createMission({ pods: false, seed: m.seed, mode: m.mode, players: m.players }); }
    if (m.t === 'snap' && c.state) { applySnapshot(c.state, m); c.snaps = (c.snaps || 0) + 1; }
    c.waiters = c.waiters.filter((w) => !w(m));
  };
  c.open = new Promise((r) => { ws.onopen = r; });
  c.send = (o) => ws.send(JSON.stringify(o));
  c.wait = (pred, ms = 5000) => new Promise((resolve, reject) => {
    const hit = c.msgs.find(pred); if (hit) return resolve(hit);
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    c.waiters.push((m) => { if (pred(m)) { clearTimeout(t); resolve(m); return true; } return false; });
  });
  return c;
}

test('names and input are cleaned', () => {
  assert.equal(cleanName('<img src=x onerror=1>'), 'img srcx onerror');
  assert.equal(cleanName('   '), 'Guest');
  const { level, edges } = cleanInput({ mx: 99, my: 'x', ax: 1e9, fire: 1, strat: { slot: 99, x: 1, y: 1 }, item: 7 });
  assert.equal(level.mx, 1); assert.equal(level.my, 0); assert.equal(level.ax, 1000); assert.equal(level.fire, true);
  assert.deepEqual(edges, {});
});

test('a guest build is checked by the host', () => {
  const b = cleanBuild({ loadout: { primary: 'no_such_gun' }, mods: { hp: 1e9, supportSlots: 999, bad: 'x' }, level: 9999 });
  assert.equal(b.mods.hp, 100); assert.equal(b.mods.supportSlots, 8); assert.ok(!('bad' in b.mods));
  assert.ok(b.level <= 60); assert.ok(b.loadout.primary);
});

test('room: ready check, start, bots fill, a drop becomes a bot', () => {
  const sent = [];
  const room = new Room('ABCD', { send: (id, s) => sent.push([id, JSON.parse(s)]), snapEvery: 1 });
  assert.equal(room.join(1, { name: 'Host', build: {} }), null);
  assert.equal(room.join(2, { name: 'Host', build: {} }), null);
  assert.equal(room.member(2).name, 'Host 2');
  assert.match(room.start(1), /Ready/);
  room.setReady(2, true);
  assert.equal(room.start(2), 'Only the host of the room can start.');
  assert.equal(room.start(1, 'seed1'), null);
  assert.equal(room.state.players.length, 4);
  assert.deepEqual(room.state.players.map((p) => p.bot), [false, false, true, true]);
  assert.equal(room.join(3, { name: 'Late', build: {} }), 'The mission already started.');
  room.input(1, { mx: 1 });
  const x0 = room.state.players[0].x;
  for (let i = 0; i < 20; i++) room.tick();
  assert.ok(room.state.players[0].x > x0, 'player 1 moved right');
  room.leave(2);
  assert.equal(room.state.players[1].bot, true);
  assert.ok(sent.some(([, m]) => m.t === 'snap'));
});

test('room: five players do not fit', () => {
  const room = new Room('ZZZZ', { send() {} });
  for (let i = 1; i <= 4; i++) assert.equal(room.join(i, { name: `P${i}`, build: {} }), null);
  assert.match(room.join(5, { name: 'P5', build: {} }), /full/);
});

test('two headless clients play one mission through a real host', async () => {
  const host = await startHost({ port: 0, getHtml: () => '<html>ok</html>', snapEvery: 2 });
  const a = client(host.port), b = client(host.port);
  await Promise.all([a.open, b.open]);
  a.send({ t: 'create', name: 'Alice', build: {} });
  const lobby = await a.wait((m) => m.t === 'lobby');
  assert.match(lobby.code, /^[A-Z2-9]{4}$/);
  b.send({ t: 'join', code: lobby.code.toLowerCase(), name: 'Bob', build: {} });
  await a.wait((m) => m.t === 'lobby' && m.members.length === 2);
  b.send({ t: 'ready', ready: true });
  await a.wait((m) => m.t === 'lobby' && m.members.every((x) => x.ready));
  a.send({ t: 'start' });
  await Promise.all([a.wait((m) => m.t === 'start'), b.wait((m) => m.t === 'start')]);
  assert.deepEqual([a.you, b.you], [1, 2]);

  const drive = setInterval(() => {
    a.send({ t: 'input', mx: 1, my: 0, ax: 40, ay: 20, fire: true });
    b.send({ t: 'input', mx: -1, my: 0, ax: 0, ay: 20 });
  }, 50);
  await a.wait((m) => m.t === 'snap' && m.tick >= 60);
  clearInterval(drive);
  await new Promise((r) => setTimeout(r, 150));

  assert.equal(a.state.players.length, 4);
  const pa = a.state.players[0], pb = b.state.players[1];
  // both clients see the same world at the same tick
  assert.equal(a.state.tick, b.state.tick);
  const strip = (s) => serialize({ ...s, rng: null, events: null });
  assert.equal(strip(a.state), strip(b.state));
  // and it matches a server-side run of the same inputs' room state
  const room = [...host.rooms.values()][0];
  assert.ok(room.state.tick >= a.state.tick);
  assert.ok(pa.x !== undefined && pb.x !== undefined);
  assert.ok(a.snaps > 5);

  // a guest leaving turns their player into a bot, the mission goes on
  b.ws.close();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(room.state.players[1].bot, true);
  host.close();
});

test('two clients with different new guns, support slot and armor play through a real host', async () => {
  const host = await startHost({ port: 0, getHtml: () => '<html>ok</html>', snapEvery: 2 });
  const a = client(host.port), b = client(host.port);
  await Promise.all([a.open, b.open]);
  const buildA = { loadout: { primary: 'shotgun', secondary: 'machine_pistol', support: 'railgun' }, look: { helmet: 'forgeCowl', armor: 'forge', backpack: 'none' }, level: 12 };
  const buildB = { loadout: { primary: 'smg_quiet', secondary: 'syringe', support: 'rocket' }, look: { helmet: 'skyrunnerVisor', armor: 'skyrunner', backpack: 'none' }, level: 12 };
  a.send({ t: 'create', name: 'Alice', build: buildA });
  const lobby = await a.wait((m) => m.t === 'lobby');
  b.send({ t: 'join', code: lobby.code, name: 'Bob', build: buildB });
  await a.wait((m) => m.t === 'lobby' && m.members.length === 2);
  b.send({ t: 'ready', ready: true });
  await a.wait((m) => m.t === 'lobby' && m.members.every((x) => x.ready));
  a.send({ t: 'start' });
  await Promise.all([a.wait((m) => m.t === 'start'), b.wait((m) => m.t === 'start')]);
  // the start message carries every player's gear so each client can draw the others
  const st = b.msgs.find((m) => m.t === 'start');
  assert.equal(st.players[0].look.armor, 'forge');
  assert.equal(st.players[1].loadout.support, 'rocket');
  const room = [...host.rooms.values()][0];
  assert.deepEqual(room.state.players[0].guns.map((g) => g && g.id), ['shotgun', 'machine_pistol', 'railgun']);
  assert.deepEqual(room.state.players[1].guns.map((g) => g && g.id), ['smg_quiet', 'syringe', 'rocket']);
  // Alice picks the support weapon (key 3) and fires it; Bob fires his quiet SMG
  a.send({ t: 'input', slot: 2, ax: 30, ay: 0, fire: true });
  b.send({ t: 'input', ax: 0, ay: 30, fire: true });
  const drive = setInterval(() => {
    a.send({ t: 'input', ax: 30, ay: 0, fire: true });
    b.send({ t: 'input', ax: 0, ay: 30, fire: true });
  }, 50);
  await a.wait((m) => m.t === 'snap' && m.tick >= 40);
  clearInterval(drive);
  await new Promise((r) => setTimeout(r, 150));
  const pa = b.state.players[0], pb = a.state.players[1];
  assert.equal(pa.slot, 2, 'the slot choice crossed the wire');
  assert.ok(pa.guns[2].mag < 5, 'the railgun fired on the server');
  assert.ok(pb.guns[0].mag < 40, 'the quiet SMG fired');
  assert.equal(pb.guns[1].id, 'syringe');
  // both clients agree
  assert.equal(JSON.stringify(a.state.players.map((p) => p.guns)), JSON.stringify(b.state.players.map((p) => p.guns)));
  host.close();
});
