import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocketServer } from 'ws';
import { startHost } from '../server/host.mjs';
import { startRelay } from '../server/relay-client.mjs';

// A tiny stand-in for the Cloudflare relay: speaks the same messages, so the host side can be tested offline.
test('relay client: registers, serves the page in chunks, passes a friend socket through', async () => {
  const html = '<html>' + 'abc'.repeat(200000) + '</html>';
  const host = await startHost({ port: 0, bind: '127.0.0.1', getHtml: () => html });
  const fake = new WebSocketServer({ port: 0, path: '/host' });
  await new Promise((r) => fake.on('listening', r));
  const got = { res: [], msgs: [] };
  const done = new Promise((resolve) => {
    fake.on('connection', (ws, req) => {
      assert.match(req.url, /key=/);
      ws.send(JSON.stringify({ t: 'registered', id: 'abc123', path: '/h/abc123/' }));
      ws.send(JSON.stringify({ t: 'http', r: 'r1', path: '/' }));
      ws.send(JSON.stringify({ t: 'open', c: 'g1' }));
      ws.send(JSON.stringify({ t: 'msg', c: 'g1', d: JSON.stringify({ t: 'create', name: 'Friend', build: {} }) }));
      ws.on('message', (raw) => {
        const s = raw.toString(); if (s === 'ping') return;
        const m = JSON.parse(s);
        if (m.t === 'res') got.res.push(m);
        if (m.t === 'msg') { got.msgs.push(JSON.parse(m.d).t); if (got.msgs.includes('lobby')) resolve(); }
      });
    });
  });
  let state = null;
  const r = startRelay({ relay: `http://127.0.0.1:${fake.address().port}`, key: 'k'.repeat(24), localPort: host.port, onState: (s, l) => { if (l) state = l; } });
  await done;
  await new Promise((x) => setTimeout(x, 100));
  assert.equal(state, `http://127.0.0.1:${fake.address().port}/h/abc123/`);
  assert.ok(got.res.length >= 1 && got.res[0].n === got.res.length);
  assert.equal(got.res[0].enc, 'gzip');
  assert.ok(got.msgs.includes('hello') && got.msgs.includes('lobby'));
  r.stop(); host.close(); fake.close();
});

test('/info answers only the host PC itself', async () => {
  const host = await startHost({ port: 0, bind: '127.0.0.1', getHtml: () => 'x', info: () => ({ link: 'L' }) });
  const ok = await fetch(`http://127.0.0.1:${host.port}/info`);
  assert.deepEqual(await ok.json(), { link: 'L' });
  const proxied = await fetch(`http://127.0.0.1:${host.port}/info`, { headers: { 'x-forwarded-for': '1.2.3.4' } });
  assert.equal(proxied.status, 403);
  host.close();
});
