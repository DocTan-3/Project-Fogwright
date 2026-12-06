// Entry point of the Windows exe (also runnable with plain node after tools/build-exe.mjs).
// The game page is embedded in the exe as an asset, so the exe is the only file the host needs.
import { createInterface } from 'node:readline';
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync, rmSync } from 'node:fs';
import https from 'node:https';
import { dirname, join } from 'node:path';
import { getAsset } from 'node:sea';
import { banner, openBrowser, startTunnel, NO_TUNNEL_HELP } from './launch.mjs';
import { lanAddresses, startHost } from './host.mjs';

const CLOUDFLARED_URL = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';

const ask = (q) => new Promise((res) => { const rl = createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, (a) => { rl.close(); res(a.trim()); }); });

function download(url, dest, hops = 0) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'user-agent': 'squad-defense-host' } }, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && hops < 5) { r.resume(); return download(r.headers.location, dest, hops + 1).then(resolve, reject); }
      if (r.statusCode !== 200) { r.resume(); return reject(new Error(`download failed (${r.statusCode})`)); }
      mkdirSync(dirname(dest), { recursive: true });
      const part = dest + '.part';
      const f = createWriteStream(part);
      r.pipe(f); f.on('error', reject); r.on('error', reject);
      f.on('finish', () => f.close(() => {
        try { if (statSync(part).size < 10e6) throw new Error('the file is too small, so the download was cut off'); renameSync(part, dest); resolve(); } catch (e) { reject(e); }
      }));
    }).on('error', reject);
  });
}

async function main() {
  // Always port 8080: the browser keeps saves per address, so the address must not change between sessions.
  let host;
  try { host = await startHost({ port: 8080, getHtml: () => getAsset('game.html', 'utf8'), log: (s) => console.log(`[host] ${s}`) }); } catch (e) {
    if (e.code === 'EADDRINUSE') throw new Error('Port 8080 is already in use. Is Squad Defense Host already open in another window?');
    throw e;
  }
  const lan = lanAddresses().map((a) => `http://${a}:${host.port}`);
  console.log(banner({ port: host.port, lan, tunnelUrl: null, tunnelWanted: false }));
  openBrowser(`http://localhost:${host.port}/#host`);

  const a = await ask('  Want friends to join over the internet (not just your Wi-Fi)? Type Y and press Enter, or just leave this window open: ');
  if (/^y/i.test(a)) {
    const dir = join(process.env.LOCALAPPDATA || process.env.HOME || '.', 'SquadDefense');
    const bin = join(dir, 'cloudflared.exe');
    if (!existsSync(bin)) {
      console.log('  Downloading the free Cloudflare tunnel tool once (about 40 MB)...');
      try { await download(CLOUDFLARED_URL, bin); } catch (e) { rmSync(bin + '.part', { force: true }); console.log(`  Could not download it: ${e.message}${e.code ? ` (${e.code})` : ''}. (Saving to ${bin})`); }
    }
    if (existsSync(bin)) {
      console.log('  Starting the tunnel...');
      const url = await startTunnel(host.port, bin);
      console.log(url ? `\n  Friends over internet:  ${url}\n  Send them that link. They press Join and type your room code.\n` : `  The tunnel did not start: ${startTunnel.lastError}\n${NO_TUNNEL_HELP}`);
    } else {
      console.log(`  The tunnel tool is not available at ${bin} (download failed, or antivirus removed it).\n${NO_TUNNEL_HELP}`);
    }
  }
}

main().catch(async (e) => {
  console.error(`\n  Could not start: ${e.message}`);
  await ask('  Press Enter to close. ');
  process.exit(1);
});
