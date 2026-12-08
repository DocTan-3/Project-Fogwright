// The host server: serves the game page and runs the rooms. One Node process, no database.
// The host's own browser joins like any guest; the host PC is the server while the window is open.

import http from 'node:http';
import os from 'node:os';
import { WebSocketServer } from 'ws';
import { Room } from '../src/net/room.js';
import { PROTOCOL, cleanCode, makeCode } from '../src/net/shared.js';

const STEP_MS = 50;
const MAX_ROOMS = 20;

export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }
  return out;
}

// getHtml(): the game page as a string. port 0 picks a free port (tests). Returns { port, close, rooms }.
export function startHost({ port = 8080, getHtml, log = () => {}, snapEvery = 2, bind = '0.0.0.0', info = () => ({}) }) {
  const rooms = new Map();
  const conns = new Map(); // id -> { ws, room, name }
  let nextId = 1;
  let html = null;

  const server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if (url === '/' || url === '/index.html') {
      html ??= getHtml();
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(html);
    } else if (url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, protocol: PROTOCOL, rooms: rooms.size }));
    } else if (url === '/info') { // only the host's own browser may read it (it holds the friend link)
      const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !req.headers['x-forwarded-for'];
      res.writeHead(local ? 200 : 403, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(local ? info() : {}));
    } else { res.writeHead(404); res.end('Not found'); }
  });

  const wss = new WebSocketServer({ server, path: '/play', maxPayload: 16 * 1024 });
  const send = (id, data) => { const c = conns.get(id); if (c && c.ws.readyState === 1) c.ws.send(data); };
  const say = (id, msg) => send(id, JSON.stringify(msg));
  const fail = (id, text) => say(id, { t: 'error', text });

  function freshCode() {
    for (let i = 0; i < 50; i++) { const c = makeCode(); if (!rooms.has(c)) return c; }
    return null;
  }

  wss.on('connection', (ws) => {
    const id = nextId++;
    const c = { ws, room: null, msgs: 0, since: Date.now() };
    conns.set(id, c);
    say(id, { t: 'hello', protocol: PROTOCOL, id });
    ws.on('message', (raw) => {
      // crude flood limit: at most 100 messages a second per connection
      const now = Date.now();
      if (now - c.since > 1000) { c.since = now; c.msgs = 0; }
      if (++c.msgs > 100) return;
      let m;
      try { m = JSON.parse(raw.toString()); } catch { return; }
      if (!m || typeof m.t !== 'string') return;
      if (m.t === 'input') { c.room?.input(id, m); return; }
      if (m.t === 'dev' && process.env.SD_DEV === '1' && c.room?.state) { devFinish(c.room.state); return; } // test builds only
      if (m.t === 'create' || m.t === 'join') {
        if (c.room) return;
        let room;
        if (m.t === 'create') {
          if (rooms.size >= MAX_ROOMS) return fail(id, 'The host has too many rooms open.');
          const code = freshCode();
          if (!code) return fail(id, 'Could not make a room code.');
          room = new Room(code, { send, snapEvery });
          rooms.set(code, room);
          log(`room ${code} created`);
        } else {
          room = rooms.get(cleanCode(m.code));
          if (!room) return fail(id, 'No room with that code.');
        }
        const err = room.join(id, { name: m.name, build: m.build });
        if (err) { if (m.t === 'create') rooms.delete(room.code); return fail(id, err); }
        c.room = room;
        return;
      }
      const room = c.room;
      if (!room) return;
      if (m.t === 'ready') room.setReady(id, m.ready);
      else if (m.t === 'build') room.setBuild(id, m.build);
      else if (m.t === 'settings') room.setSettings(id, m.settings);
      else if (m.t === 'start') { const err = room.start(id); if (err) fail(id, err); else log(`room ${room.code} started`); }
      else if (m.t === 'leave') drop(id);
    });
    ws.on('close', () => drop(id));
    ws.on('error', () => {});
  });

  function drop(id) {
    const c = conns.get(id);
    if (!c) return;
    conns.delete(id);
    const room = c.room;
    if (room) {
      room.leave(id);
      if (room.empty) { rooms.delete(room.code); log(`room ${room.code} closed`); }
    }
    try { c.ws.close(); } catch { /* already closed */ }
  }

  const timer = setInterval(() => { const now = Date.now(); for (const r of rooms.values()) r.advance(now); }, STEP_MS / 2);

  return new Promise((resolve) => {
    server.listen(port, bind, () => resolve({
      port: server.address().port,
      rooms,
      close: () => { clearInterval(timer); for (const c of conns.values()) c.ws.terminate(); wss.close(); server.close(); },
    }));
  });
}

// SD_DEV=1 only (smoke tests): mark every objective done and move everyone to the landing zone.
function devFinish(state) {
  for (const o of state.op?.objectives || []) { o.done = true; o.progress = o.need; o.active = false; }
  for (const p of state.players) { p.x = state.extract.x; p.y = state.extract.y; }
}
