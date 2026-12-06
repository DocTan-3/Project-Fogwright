// Launch helpers shared by the npm script and the Windows exe: the printed banner, opening the
// host's browser, and an optional free internet tunnel (Cloudflare quick tunnel, if installed).
import { spawn } from 'node:child_process';

export function banner({ port, lan, tunnelUrl, tunnelWanted }) {
  const L = [
    '',
    '  SQUAD DEFENSE host',
    '  ------------------------------------------------------------',
    `  You (this PC):          http://localhost:${port}`,
    ...(lan.length ? lan.map((u) => `  Friends on your Wi-Fi:  ${u}`) : ['  Friends on your Wi-Fi:  (no network found)']),
    tunnelUrl ? `  Friends over internet:  ${tunnelUrl}` : tunnelWanted ? '  Internet tunnel:        could not start (see above)' : '  Internet tunnel:        not started (run with --tunnel, needs cloudflared)',
    '  ------------------------------------------------------------',
    '  Open your address, press Host a game, and send friends the address plus the 4-letter room code.',
    '  Keep this window open while you play. Close it to stop the game.',
    '',
  ];
  return L.join('\n');
}

export function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* no browser available */ }
}

// cloudflared prints the public address on stderr. Resolves null when it is missing or times out.
export function startTunnel(port, bin = 'cloudflared') {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    let p;
    try { p = spawn(bin, ['tunnel', '--url', `http://localhost:${port}`, '--no-autoupdate'], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch { return finish(null); }
    p.on('error', () => { console.log('  cloudflared is not installed (https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/). Skipping the internet tunnel.'); finish(null); });
    p.on('exit', () => finish(null));
    let buf = '';
    p.stderr.on('data', (d) => {
      buf += d.toString();
      const m = buf.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m) finish(m[0]);
    });
    process.on('exit', () => { try { p.kill(); } catch { /* gone */ } });
    setTimeout(() => finish(null), 20000);
  });
}
