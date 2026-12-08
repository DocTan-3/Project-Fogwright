#!/usr/bin/env node
// npm run host: build the single-file game page if it is missing, start the server, print the addresses.
//   node server/run.mjs [--port 8080] [--open] [--tunnel]
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { banner, openBrowser, startTunnel } from './launch.mjs';
import { lanAddresses, startHost } from './host.mjs';
import { startRelay } from './relay-client.mjs';
import { relayAddress, hostKey } from './relay-config.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const page = join(root, 'dist', 'squad-defense.html');
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const port = Number(args[args.indexOf('--port') + 1]) || 8080;

if (!existsSync(page) || flag('rebuild')) execFileSync(process.execPath, [join(root, 'tools', 'build-single.mjs')], { stdio: 'inherit' });
let relayLink = null;
const host = await startHost({ port, getHtml: () => readFileSync(page, 'utf8'), log: (s) => console.log(`[host] ${s}`), info: () => ({ link: relayLink }) });
if (relayAddress() && !flag('no-relay')) startRelay({ relay: relayAddress(), key: hostKey(), localPort: host.port, log: (s) => console.log(`[relay] ${s}`), onState: (st, l) => { relayLink = l; console.log(l ? `  Friends over internet:  ${l}` : `  Internet link: ${st}`); } });
const lan = lanAddresses().map((a) => `http://${a}:${host.port}`);
let tunnelUrl = null;
if (flag('tunnel')) tunnelUrl = await startTunnel(host.port);
console.log(banner({ port: host.port, lan, tunnelUrl, tunnelWanted: flag('tunnel'), relay: !!relayAddress() && !flag('no-relay') }));
if (flag('open')) openBrowser(`http://localhost:${host.port}/#host`);
