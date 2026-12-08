// Host side of the relay: keeps ONE outgoing connection to the Cloudflare relay and passes friends' game
// sockets and page requests through to this PC's own server. Reconnects by itself.
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { WebSocket } from 'ws';

const CHUNK = 192 * 1024;

// relay: 'https://name.workers.dev'. key: secret kept on this PC (same key = same link every time).
// Returns { stop(), link() } and calls onState(text, link) as the connection changes.
export function startRelay({ relay, key, localPort, log = () => {}, onState = () => {} }) {
  const base = relay.replace(/\/+$/, '');
  const wsUrl = base.replace(/^http/i, 'ws') + '/host?key=' + encodeURIComponent(key);
  let ws = null, stopped = false, link = null, tries = 0, ping = null, retry = null;
  const guests = new Map(); // c -> local websocket
  let lastErr = '';

  const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

  function localGet(path) {
    return new Promise((resolve) => {
      http.get({ host: '127.0.0.1', port: localPort, path, headers: { 'accept-encoding': 'identity' } }, (r) => {
        const bufs = []; r.on('data', (d) => bufs.push(d)); r.on('end', () => resolve({ status: r.statusCode, type: r.headers['content-type'] || 'text/plain', body: Buffer.concat(bufs) }));
      }).on('error', () => resolve({ status: 502, type: 'text/plain', body: Buffer.from('Host server not answering') }));
    });
  }
  let cachedPage = null;
  async function answerHttp(r, path) {
    let res;
    if (path === '/' && cachedPage) res = cachedPage;
    else {
      res = await localGet(path);
      if (res.status === 200 && res.body.length > 4096) { res = { ...res, body: gzipSync(res.body, { level: 9 }), enc: 'gzip' }; if (path === '/') cachedPage = res; }
    }
    const n = Math.max(1, Math.ceil(res.body.length / CHUNK));
    for (let i = 0; i < n; i++) send({ t: 'res', r, i, n, status: res.status, type: res.type, enc: res.enc, b: res.body.subarray(i * CHUNK, (i + 1) * CHUNK).toString('base64') });
  }

  function openGuest(c) {
    const pre = [];
    const lw = new WebSocket(`ws://127.0.0.1:${localPort}/play`);
    guests.set(c, { lw, pre });
    lw.on('open', () => { for (const d of pre) lw.send(d); pre.length = 0; });
    lw.on('message', (d) => send({ t: 'msg', c, d: d.toString() }));
    lw.on('close', () => { if (guests.delete(c)) send({ t: 'close', c }); });
    lw.on('error', () => {});
  }

  function connect() {
    if (stopped) return;
    onState('connecting', null);
    ws = new WebSocket(wsUrl, { handshakeTimeout: 15000 });
    ws.on('open', () => { tries = 0; ping = setInterval(() => { try { ws.send('ping'); } catch { /* closing */ } }, 20000); });
    ws.on('unexpected-response', (_q, res) => { lastErr = `the relay answered ${res.statusCode}`; });
    ws.on('error', (e) => { lastErr = e.code || e.message || 'connection error'; });
    ws.on('message', (raw) => {
      const s = raw.toString();
      if (s === 'pong') return;
      let m; try { m = JSON.parse(s); } catch { return; }
      if (m.t === 'registered') { link = base + m.path; log(`relay link ${link}`); onState('online', link); }
      else if (m.t === 'open') openGuest(m.c);
      else if (m.t === 'msg') { const g = guests.get(m.c); if (g) { if (g.lw.readyState === 1) g.lw.send(m.d); else g.pre.push(m.d); } }
      else if (m.t === 'close') { const g = guests.get(m.c); if (g) { guests.delete(m.c); try { g.lw.close(); } catch { /* gone */ } } }
      else if (m.t === 'http') answerHttp(m.r, m.path).catch(() => {});
    });
    ws.on('close', () => {
      clearInterval(ping);
      for (const g of guests.values()) { try { g.lw.close(); } catch { /* gone */ } }
      guests.clear();
      if (stopped) return;
      link = null;
      onState(`offline (${lastErr || 'closed'}), retrying`, null);
      retry = setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(tries++, 5)));
    });
  }
  connect();
  return { stop() { stopped = true; clearTimeout(retry); clearInterval(ping); try { ws.close(); } catch { /* gone */ } for (const g of guests.values()) try { g.lw.close(); } catch { /* gone */ } }, link: () => link };
}
