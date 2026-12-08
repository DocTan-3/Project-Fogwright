// Squad Defense relay (Cloudflare Worker + one Durable Object).
// A host PC makes ONE outgoing WebSocket to /host. Friends open /h/<hostid>/ : the page and the game socket are
// passed through that single connection to the host PC. No tool to install, no router settings.
// The same Hub is where the open-sessions list will live (see relay/DIRECTORY.md).

const NOT_ONLINE = 'This host is not online right now. Ask them to start Squad Defense Host.';
const rid = (n = 6) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');

async function hostId(key) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  const A = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alike letters
  return Array.from(d.slice(0, 6), (b) => A[b % A.length]).join('');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/') return new Response(LANDING, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (url.pathname === '/host' || /^\/h\/[a-z0-9]+(\/|$)/.test(url.pathname)) {
      return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
    }
    return new Response('Not found', { status: 404 });
  },
};

const LANDING = '<!doctype html><meta name=viewport content="width=device-width"><title>Squad Defense relay</title><body style="font:16px system-ui;background:#10141a;color:#cfe;padding:30px"><h2>Squad Defense relay</h2><p>Open the link your host sent you (it looks like <code>/h/abc123/</code>).</p>';

export class Hub {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.page = new Map(); // host id -> decoded game page (saves the host's upload for every friend)
    this.pending = new Map(); // http request id -> { chunks, n, got, status, type, enc, resolve, timer }
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  hostSocket(id) { return this.state.getWebSockets('host:' + id)[0] || null; }

  async fetch(req) {
    const url = new URL(req.url);
    const up = req.headers.get('upgrade') === 'websocket';
    if (url.pathname === '/host') {
      if (!up) return new Response('Expected websocket', { status: 426 });
      const key = url.searchParams.get('key') || '';
      if (key.length < 16 || key.length > 80) return new Response('Bad key', { status: 400 });
      const id = await hostId(key);
      this.page.delete(id);
      for (const old of this.state.getWebSockets('host:' + id)) { try { old.close(1000, 'replaced'); } catch { /* gone */ } }
      const [client, server] = Object.values(new WebSocketPair());
      this.state.acceptWebSocket(server, ['host:' + id]);
      server.serializeAttachment({ role: 'host', id });
      server.send(JSON.stringify({ t: 'registered', id, path: `/h/${id}/` }));
      return new Response(null, { status: 101, webSocket: client });
    }
    const m = url.pathname.match(/^\/h\/([a-z0-9]+)(\/.*)?$/);
    if (!m) return new Response('Not found', { status: 404 });
    const id = m[1];
    let rest = m[2];
    if (rest === undefined) return Response.redirect(`${url.origin}/h/${id}/${url.search}`, 302);
    const host = this.hostSocket(id);
    if (up) {
      if (rest !== '/play') return new Response('Not found', { status: 404 });
      if (!host) return new Response(NOT_ONLINE, { status: 404 });
      const c = rid();
      const [client, server] = Object.values(new WebSocketPair());
      this.state.acceptWebSocket(server, ['guest:' + id, 'c:' + c]);
      server.serializeAttachment({ role: 'guest', id, c });
      host.send(JSON.stringify({ t: 'open', c }));
      return new Response(null, { status: 101, webSocket: client });
    }
    if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 });
    if (rest === '/index.html') rest = '/';
    if (rest !== '/' && rest !== '/health') return new Response('Not found', { status: 404 });
    if (!host) return new Response(NOT_ONLINE, { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (rest === '/' && this.page.has(id)) { const c = this.page.get(id); return new Response(c.body, { headers: { 'content-type': c.type, 'cache-control': 'no-store' } }); }
    const r = rid(8);
    const got = await new Promise((resolve) => {
      const timer = setTimeout(() => { this.pending.delete(r); resolve(null); }, 20000);
      this.pending.set(r, { chunks: [], got: 0, resolve, timer });
      host.send(JSON.stringify({ t: 'http', r, path: rest }));
    });
    if (!got) return new Response('The host did not answer in time.', { status: 504 });
    let body = got.body;
    if (got.enc === 'gzip') body = await new Response(body.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    if (rest === '/' && got.status === 200) this.page.set(id, { body, type: got.type }); // until this host reconnects
    return new Response(body, { status: got.status, headers: { 'content-type': got.type, 'cache-control': 'no-store' } });
  }

  async webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment() || {};
    if (a.role === 'guest') {
      if (typeof msg !== 'string' || msg.length > 20000) return;
      const host = this.hostSocket(a.id);
      if (host) host.send(JSON.stringify({ t: 'msg', c: a.c, d: msg }));
      else { try { ws.close(1011, 'host offline'); } catch { /* gone */ } }
      return;
    }
    if (a.role !== 'host' || typeof msg !== 'string') return;
    let m; try { m = JSON.parse(msg); } catch { return; }
    if (m.t === 'msg' || m.t === 'close') {
      const g = this.state.getWebSockets('c:' + m.c)[0];
      if (!g || (g.deserializeAttachment() || {}).id !== a.id) return; // a host can only reach its own guests
      if (m.t === 'msg') g.send(m.d); else { try { g.close(1000, 'host closed'); } catch { /* gone */ } }
    } else if (m.t === 'res') {
      const p = this.pending.get(m.r);
      if (!p) return;
      if (m.i === 0) { p.status = m.status; p.type = m.type; p.enc = m.enc; p.n = m.n; }
      p.chunks[m.i] = Uint8Array.from(atob(m.b), (ch) => ch.charCodeAt(0));
      p.got++;
      if (p.got === p.n) {
        clearTimeout(p.timer); this.pending.delete(m.r);
        p.resolve({ status: p.status, type: p.type, enc: p.enc, body: new Blob(p.chunks) });
      }
    }
  }

  async webSocketClose(ws) { this.gone(ws); }
  async webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const a = ws.deserializeAttachment() || {};
    if (a.role === 'guest') {
      const host = this.hostSocket(a.id);
      if (host) { try { host.send(JSON.stringify({ t: 'close', c: a.c })); } catch { /* gone */ } }
    } else if (a.role === 'host') {
      if (this.hostSocket(a.id) && this.hostSocket(a.id) !== ws) return; // replaced by a newer connection
      for (const g of this.state.getWebSockets('guest:' + a.id)) { try { g.close(1001, 'host left'); } catch { /* gone */ } }
    }
  }
}
