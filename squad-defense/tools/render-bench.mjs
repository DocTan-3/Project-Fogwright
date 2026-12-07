import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('/usr/lib/node_modules/');
let pw; try { pw = require('playwright'); } catch { pw = createRequire(process.cwd() + '/')('playwright'); }
const root = process.argv[2];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); const f = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'index.html') : p; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const counts = (process.argv[3] || '0,100,300,600,1000').split(',').map(Number);
const throttles = (process.argv[4] || '1,4').split(',').map(Number);
const vp = process.argv[5] === 'phone' ? { width: 1280, height: 800 } : { width: 1280, height: 800 };
const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
for (const th of throttles) {
  for (const N of counts) {
    const page = await browser.newPage({ viewport: vp });
    const cdp = await page.context().newCDPSession(page);
    await page.goto(`http://localhost:${port}/index.html${process.env.Q||""}#lab`);
    await page.waitForFunction(() => globalThis.SD_DEBUG, null, { timeout: 20000 });
    await page.waitForTimeout(800);
    await cdp.send('Performance.enable');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: th });
    await page.evaluate((N) => {
      const { state, human, spawnEnemy } = globalThis.SD_DEBUG();
      // keep the player alive and the bugs on screen
      const a = Math.atan2(human.fy, human.fx);
      for (let i = 0; i < N; i++) { const ang = a + (Math.random() - 0.5) * 1.2, d = 3 + Math.random() * 11; spawnEnemy(state, i % 6 ? 'skitter' : 'warrior', { x: human.x + Math.cos(ang) * d, y: human.y + Math.sin(ang) * d }, 1); }
      globalThis.__n = 0; const f = () => { globalThis.__n++; requestAnimationFrame(f); }; requestAnimationFrame(f);
    }, N);
    await page.waitForTimeout(1000);
    if (process.env.PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
    const m0 = await cdp.send('Performance.getMetrics'); const n0 = await page.evaluate(() => globalThis.__n);
    const t0 = Date.now(); await page.waitForTimeout(5000);
    const m1 = await cdp.send('Performance.getMetrics'); const n1 = await page.evaluate(() => globalThis.__n);
    if (process.env.PROF) { const { profile } = await cdp.send('Profiler.stop'); const dt = profile.timeDeltas; const self = {}; const byId = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((id, i) => { const cf = byId.get(id).callFrame; const k = `${cf.functionName || '(anon)'} ${cf.url.split('/').slice(-2).join('/')}:${cf.lineNumber}`; self[k] = (self[k] || 0) + dt[i]; }); const tot = Object.values(self).reduce((a, b) => a + b, 0); console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => `${(v / tot * 100).toFixed(1)}% ${k}`).join('\n')); }
    const g = (m, k) => m.metrics.find((x) => x.name === k).value;
    const secs = (Date.now() - t0) / 1000, frames = n1 - n0;
    const busy = (g(m1, 'TaskDuration') - g(m0, 'TaskDuration')) / secs;
    const info = await page.evaluate(() => { const { state } = globalThis.SD_DEBUG(); return { alive: state.enemies.filter((e) => !e.dead).length }; });
    console.log(`throttle ${th}x  spawned ${N}  alive ${info.alive}  fps ${(frames / secs).toFixed(1)}  main-thread busy ${(busy * 100).toFixed(0)}%  ms/frame ${(busy * 1000 / Math.max(1, frames / secs)).toFixed(1)}`);
    await page.close();
  }
}
await browser.close(); srv.close();
