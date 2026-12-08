// Launch helpers shared by the npm script and the Windows exe: the printed banner, opening the
// host's browser, and an optional free internet tunnel (Cloudflare quick tunnel, if installed).
import { spawn } from 'node:child_process';

export function banner({ port, lan, tunnelUrl, tunnelWanted, relay }) {
  const L = [
    '',
    '  SQUAD DEFENSE host',
    '  ------------------------------------------------------------',
    `  You (this PC):          http://localhost:${port}`,
    ...(lan.length ? lan.map((u) => `  Friends on your Wi-Fi:  ${u}`) : ['  Friends on your Wi-Fi:  (no network found)']),
    relay ? '  Friends over internet:  link is printed above once connected' : tunnelUrl ? `  Friends over internet:  ${tunnelUrl}` : tunnelWanted ? '  Internet tunnel:        could not start (see above)' : '  Internet tunnel:        not started (run with --tunnel, needs cloudflared)',
    '  ------------------------------------------------------------',
    relay ? '  Press Host a game. The room screen shows the link to send your friends.' : '  Open your address, press Host a game, and send friends the address plus the 4-letter room code.',
    '  Keep this window open while you play. Close it to stop the game.',
    '',
  ];
  return L.join('\n');
}

export function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* no browser available */ }
}

// cloudflared prints the public address on stderr. Resolves the https address, or null (the reason is then
// in startTunnel.lastError and printed by the caller).
export function startTunnel(port, bin = 'cloudflared') {
  startTunnel.lastError = '';
  return new Promise((resolve) => {
    let done = false, buf = '', p;
    const finish = (v, why) => { if (!done) { done = true; if (!v) startTunnel.lastError = why || 'unknown reason'; resolve(v); } };
    const tail = () => buf.trim().split(/\r?\n/).slice(-4).join(' | ').slice(0, 400);
    try { p = spawn(bin, ['tunnel', '--url', `http://localhost:${port}`, '--no-autoupdate'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); } catch (e) { return finish(null, `could not run the tunnel tool: ${e.message}`); }
    p.on('error', (e) => finish(null, `could not run the tunnel tool (${e.code || e.message}). Windows Defender or an antivirus may have blocked or deleted ${bin}`));
    p.on('exit', (code, sig) => finish(null, `the tunnel tool stopped straight away (exit ${code ?? sig}). Its last output: ${tail() || '(nothing)'}`));
    const onData = (d) => {
      buf += d.toString();
      const m = buf.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m) finish(m[0]);
    };
    p.stderr.on('data', onData); p.stdout.on('data', onData);
    process.on('exit', () => { try { p.kill(); } catch { /* gone */ } });
    setTimeout(() => { finish(null, `no tunnel address after 60 seconds. Its last output: ${tail() || '(nothing)'}`); }, 60000);
  });
}

export const NO_TUNNEL_HELP = [
  '  Friends can still join another way. Pick one:',
  '   A) Tailscale (free, easiest): you and your friend both install it from tailscale.com, sign in,',
  '      and you share this PC with them. Friend opens http://<your Tailscale address>:8080',
  '      (the address starts with 100. and is shown in the Tailscale app).',
  '   B) Port forwarding: in your router settings forward port 8080 to this PC, then friends open',
  '      http://<your public IP>:8080 (search "what is my IP" to find it).',
  '   C) Same Wi-Fi: friends open one of the "Friends on your Wi-Fi" addresses above.',
  '  More detail in HOW-TO-HOST.txt.',
].join('\n');
