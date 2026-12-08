// Entry point of the Windows exe (also runnable with plain node after tools/build-exe.mjs).
// The game page is embedded in the exe as an asset, so the exe is the only file the host needs.
import { createInterface } from 'node:readline';
import { getAsset } from 'node:sea';
import { banner, openBrowser, NO_TUNNEL_HELP } from './launch.mjs';
import { startRelay } from './relay-client.mjs';
import { relayAddress, hostKey } from './relay-config.mjs';
import { lanAddresses, startHost } from './host.mjs';


const ask = (q) => new Promise((res) => { const rl = createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, (a) => { rl.close(); res(a.trim()); }); });

async function main() {
  // Always port 8080: the browser keeps saves per address, so the address must not change between sessions.
  let host, infoFn = () => ({});
  try { host = await startHost({ port: 8080, info: () => infoFn(), getHtml: () => getAsset('game.html', 'utf8'), log: (s) => console.log(`[host] ${s}`) }); } catch (e) {
    if (e.code === 'EADDRINUSE') throw new Error('Port 8080 is already in use. Is Squad Defense Host already open in another window?');
    throw e;
  }
  const lan = lanAddresses().map((a) => `http://${a}:${host.port}`);
  let friendLink = null;
  const relay = relayAddress();
  if (relay) {
    const r = startRelay({ relay, key: hostKey(), localPort: host.port, log: (t) => console.log(`[relay] ${t}`),
      onState: (st, l) => { friendLink = l; console.log(l ? `\n  Friends over internet:  ${l}\n  (stays the same every time. The link also shows in your room screen with a Copy button.)\n` : `  Internet link: ${st}`); } });
    infoFn = () => ({ link: r.link() });
  }
  console.log(banner({ port: host.port, lan, tunnelUrl: null, tunnelWanted: false, relay: !!relay }));
  if (!relay) console.log(NO_TUNNEL_HELP);
  openBrowser(`http://localhost:${host.port}/#host`);
}

main().catch(async (e) => {
  console.error(`\n  Could not start: ${e.message}`);
  await ask('  Press Enter to close. ');
  process.exit(1);
});
