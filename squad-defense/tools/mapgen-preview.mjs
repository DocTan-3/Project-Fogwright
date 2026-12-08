// node tools/mapgen-preview.mjs out.png "seed=p1&w=192&h=144&mode=overview" [width height]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire('/usr/lib/node_modules/');
let pw; try { pw = require('playwright'); } catch { pw = createRequire(process.cwd() + '/')('playwright'); }
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(0);
const [out, query, vw = 1280, vh = 720] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--no-sandbox'] });
const page = await b.newPage({ viewport: { width: +vw, height: +vh }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('PAGEERR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.error('CONSOLE', m.text()); });
await page.goto(`http://localhost:${srv.address().port}/tools/mapgen-preview.html?${query}`);
await page.waitForFunction(() => window.__done, null, { timeout: 120000 });
console.log(JSON.stringify(await page.evaluate(() => ({ ...window.__done, zones: undefined }))));
await page.locator('canvas').screenshot({ path: out });
await b.close(); srv.close();
