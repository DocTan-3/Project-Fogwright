#!/usr/bin/env node
// Builds the one-file Windows host exe: Node's single-executable feature with the game page embedded.
//   node tools/build-exe.mjs                 build for the machine you are on (run this on Windows for a Windows exe)
//   node tools/build-exe.mjs --target win    build the Windows exe from Linux/macOS (downloads the matching node.exe)
// Output: dist/exe/SquadDefenseHost.exe (or SquadDefenseHost without .exe on Linux/macOS).
import { execFileSync } from 'node:child_process';
import { readFileSync, copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync, createWriteStream } from 'node:fs';
import https from 'node:https';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'exe');
const win = process.argv.includes('--target') ? process.argv[process.argv.indexOf('--target') + 1] === 'win' : process.platform === 'win32';
const exeName = win ? 'SquadDefenseHost.exe' : 'SquadDefenseHost';
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', cwd: root });

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

run(process.execPath, [join(root, 'tools', 'build-single.mjs')]);
await build({
  entryPoints: [join(root, 'server', 'exe-main.mjs')], bundle: true, platform: 'node', format: 'cjs', target: 'node22',
  outfile: join(out, 'host.cjs'), external: ['bufferutil', 'utf-8-validate'], legalComments: 'none',
});
writeFileSync(join(out, 'sea-config.json'), JSON.stringify({
  main: join(out, 'host.cjs'), output: join(out, 'host.blob'), disableExperimentalSEAWarning: true,
  assets: { 'game.html': join(root, 'dist', 'squad-defense.html') },
}));
run(process.execPath, ['--experimental-sea-config', join(out, 'sea-config.json')]);

// the node binary the exe is made from: ours, or the Windows one of the same version
const base = join(out, win && process.platform !== 'win32' ? 'node-win.exe' : 'node-base');
if (win && process.platform !== 'win32') {
  const url = `https://nodejs.org/dist/${process.version}/win-x64/node.exe`;
  console.log(`downloading ${url}`);
  await new Promise((res, rej) => https.get(url, (r) => { if (r.statusCode !== 200) return rej(new Error(`HTTP ${r.statusCode}`)); const f = createWriteStream(base); r.pipe(f); f.on('finish', () => f.close(res)); }).on('error', rej));
} else copyFileSync(process.execPath, base);

// node.exe ships with a Microsoft signature that no longer matches once the game is added, so drop it
// (an unsigned exe just shows the normal "unknown publisher" prompt; a broken signature can be refused).
function stripSignature(file) {
  const b = readFileSync(file);
  const pe = b.readUInt32LE(0x3c);
  if (b.toString('latin1', pe, pe + 4) !== 'PE\0\0') return;
  const dir = pe + 24 + (b.readUInt16LE(pe + 24) === 0x20b ? 112 : 96) + 4 * 8; // security directory entry
  const off = b.readUInt32LE(dir), size = b.readUInt32LE(dir + 4);
  if (!off || !size) return;
  b.writeUInt32LE(0, dir); b.writeUInt32LE(0, dir + 4);
  writeFileSync(file, off + size >= b.length ? b.subarray(0, off) : b);
}
if (win) stripSignature(base);

const exe = join(out, exeName);
copyFileSync(base, exe);
const args = [join(root, 'node_modules', 'postject', 'dist', 'cli.js'), exe, 'NODE_SEA_BLOB', join(out, 'host.blob'), '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'];
if (process.platform === 'darwin') args.push('--macho-segment-name', 'NODE_SEA');
run(process.execPath, args);
rmSync(base);
console.log(`built ${exe}`);
