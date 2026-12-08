// Online play, browser side: the connection to the host server and the lobby screen.
// The mission itself is drawn by the normal renderer from snapshots (see main.js).

import { cleanCode } from '../src/net/shared.js';

const NAME_KEY = 'squad-defense-guest-name';

export function guestName() {
  try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; }
}
function saveName(n) { try { localStorage.setItem(NAME_KEY, n); } catch { /* storage may be blocked */ } }

// Address of the host's /play socket: this page's own server unless a different address is typed.
export function playUrl(address) {
  const a = (address || '').trim().replace(/\/+$/, '');
  if (a) {
    const m = a.match(/^(https?|wss?):\/\/(.+)$/i);
    const host = m ? m[2] : a;
    const secure = m ? /^(https|wss)$/i.test(m[1]) : (globalThis.location?.protocol === 'https:' && !/^(localhost|127\.|192\.168\.|10\.)/.test(host));
    return `${secure ? 'wss' : 'ws'}://${host}/play`;
  }
  const l = globalThis.location;
  if (l && /^https?:$/.test(l.protocol)) return `${l.protocol === 'https:' ? 'wss' : 'ws'}://${l.host}${l.pathname.replace(/[^/]*$/, '')}play`; // pathname: the relay serves the game under /h/<id>/
  return null;
}

// handlers: { lobby(m), start(m), snap(m), error(text), close() }
export function connect(url, handlers) {
  const ws = new WebSocket(url);
  const api = {
    ws,
    open: new Promise((res, rej) => { ws.onopen = () => res(); ws.onerror = () => rej(new Error('Could not reach the host.')); }),
    send: (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); },
    close: () => { try { ws.close(); } catch { /* closed */ } },
  };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'snap') handlers.snap(m);
    else if (m.t === 'lobby') handlers.lobby(m);
    else if (m.t === 'start') handlers.start(m);
    else if (m.t === 'error') handlers.error(m.text);
    else if (m.t === 'hello') handlers.hello?.(m);
  };
  ws.onclose = () => handlers.close();
  return api;
}

// The lobby card: name, host or join with a code, the room with ready marks, and Start for the host.
// hooks: { getBuild(), onStart(m), onSnap(m), onClose(), onBack() }
export function createLobby(el, hooks) {
  let net = null, lobby = null, myId = null, err = '', busy = false, friendLink = '';
  // On the host's own PC the exe knows the internet link; anywhere else this simply fails and nothing shows.
  fetch('/info').then((r) => (r.ok ? r.json() : {})).then((i) => { if (i.link) { friendLink = i.link; if (lobby) view(); } }).catch(() => {});
  const q = (s) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const defaultAddress = () => (playUrl('') ? '' : 'localhost:8080');

  function view() {
    if (!lobby) {
      el.innerHTML = `<div class="card lobbycard">
        <h1>Play online</h1>
        <p class="sub">The host PC runs the game. One person presses Host a game and sends the others the page address and the 4-letter code.</p>
        <div class="row2"><label>Your name <input id="lbName" maxlength="16" size="14" value="${esc(guestName())}" placeholder="Guest"></label></div>
        ${playUrl('') ? '' : `<div class="row2" style="margin-top:8px"><label>Host address <input id="lbAddr" size="26" placeholder="192.168.1.20:8080 or the tunnel link" value="${esc(defaultAddress())}"></label></div>`}
        <div class="row2" style="margin-top:14px"><button id="lbHost" type="button" ${busy ? 'disabled' : ''}>Host a game</button>
          <span class="dim">or</span><input id="lbCode" maxlength="4" size="5" placeholder="CODE" style="text-transform:uppercase;letter-spacing:4px;font-weight:800;text-align:center">
          <button id="lbJoin" type="button" class="ghost" ${busy ? 'disabled' : ''}>Join</button></div>
        <p class="lberr">${esc(err)}</p>
        <div class="row2" style="margin-top:18px"><button id="lbBack" type="button" class="ghost">Back to the ship</button></div></div>`;
      q('#lbHost').onclick = () => go({ t: 'create' });
      q('#lbJoin').onclick = () => go({ t: 'join', code: cleanCode(q('#lbCode').value) });
      q('#lbBack').onclick = () => { leave(); hooks.onBack(); };
      return;
    }
    const me = lobby.members.find((m) => m.id === myId);
    const lead = lobby.leader === myId;
    const sizes = [4, 8, 12];
    const all = lobby.members.every((m) => m.ready);
    const link = `${location.origin?.startsWith('http') ? location.origin + location.pathname.replace(/[^/]*$/, '') : ''}#join=${lobby.code}`;
    const flink = lead && friendLink ? `${friendLink}#join=${lobby.code}` : '';
    el.innerHTML = `<div class="card lobbycard">
      <h1>Room <span class="roomcode">${lobby.code}</span></h1>
      ${flink ? `<p class="sub">Send friends this link. It works from anywhere, they just open it${' '}(code <b>${lobby.code}</b>):</p><p><input id="lbFriend" readonly size="44" value="${esc(flink)}"> <button id="lbCopy" type="button" class="ghost">Copy</button></p>`
        : `<p class="sub">Friends open the same page address, press Join and type <b>${lobby.code}</b>${link.startsWith('/') ? '' : ` (or open <span class="dim">${esc(link)}</span>)`}.</p>`}
      <table><tr><th>Player</th><th>Level</th><th></th></tr>
        ${lobby.members.map((m) => `<tr><td>${esc(m.name)}${m.id === lobby.leader ? ' <span class="mk">host</span>' : ''}${m.id === myId ? ' <span class="dim">(you)</span>' : ''}</td><td>L${m.level}</td><td>${m.ready ? '<b style="color:#58f0a0">Ready</b>' : '<span class="dim">not ready</span>'}</td></tr>`).join('')}
        ${Array.from({ length: Math.max(0, lobby.maxHumans - lobby.members.length) }, () => '<tr><td class="dim">open seat</td><td></td><td></td></tr>').join('')}
      </table>
      <p class="hint">Mission: Operation. Squad of <b>${lobby.settings.size}</b>${lobby.members.length < lobby.settings.size ? `, bots fill the other ${lobby.settings.size - lobby.members.length}` : ''}.</p>
      ${lead ? `<div class="seg" id="lbSize" style="position:static">${sizes.map((n) => `<button data-n="${n}" class="${lobby.settings.size === n ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}
      <p class="lberr">${esc(err)}</p>
      <div class="row2" style="margin-top:12px">
        ${lead ? `<button id="lbStart" type="button" ${all ? '' : 'disabled'}>${all ? 'Start mission' : 'Waiting for ready'}</button>`
          : `<button id="lbReady" type="button">${me?.ready ? 'Not ready' : 'Ready'}</button>`}
        <button id="lbLeave" type="button" class="ghost">Leave room</button></div></div>`;
    if (lead) {
      q('#lbStart').onclick = () => { err = ''; net.send({ t: 'build', build: hooks.getBuild() }); net.send({ t: 'start' }); };
      for (const b of el.querySelectorAll('#lbSize button')) b.onclick = () => net.send({ t: 'settings', settings: { size: Number(b.dataset.n) } });
    } else q('#lbReady').onclick = () => { net.send({ t: 'build', build: hooks.getBuild() }); net.send({ t: 'ready', ready: !me?.ready }); };
    q('#lbLeave').onclick = () => { leave(); view(); };
    if (q('#lbCopy')) q('#lbCopy').onclick = () => { const i = q('#lbFriend'); i.select(); try { navigator.clipboard.writeText(i.value); q('#lbCopy').textContent = 'Copied'; } catch { document.execCommand?.('copy'); } };
  }

  async function go(first) {
    const name = (q('#lbName').value || '').trim();
    saveName(name);
    const url = playUrl(q('#lbAddr')?.value);
    if (!url) { err = 'Type the host address first.'; return view(); }
    if (first.t === 'join' && first.code.length !== 4) { err = 'Type the 4-letter room code.'; return view(); }
    busy = true; err = 'Connecting...'; view();
    try {
      net = connect(url, {
        hello: (m) => { myId = m.id; },
        lobby: (m) => { lobby = m; err = ''; hooks.onLobby?.(); view(); },
        start: (m) => hooks.onStart(m, net),
        snap: (m) => hooks.onSnap(m),
        error: (t) => { err = t; if (!lobby) { net?.close(); net = null; busy = false; } view(); },
        close: () => { const was = !!net; net = null; lobby = null; busy = false; if (was) { err = err || 'Disconnected from the host.'; hooks.onClose(); view(); } },
      });
      await net.open;
      net.send({ ...first, name, build: hooks.getBuild() });
    } catch (e) { net = null; busy = false; err = String(e.message || e); view(); }
  }

  function leave() { if (net) { const n = net; net = null; n.send({ t: 'leave' }); n.close(); } lobby = null; busy = false; err = ''; }

  return {
    show(auto) { el.classList.remove('hidden'); view(); if (auto?.code) { q('#lbCode').value = auto.code; } },
    hide() { el.classList.add('hidden'); },
    leave,
    get net() { return net; },
    // back to the room view after a mission (the room returns to its lobby when the mission ends)
    showRoom() { el.classList.remove('hidden'); view(); },
    inRoom: () => !!lobby,
  };
}
