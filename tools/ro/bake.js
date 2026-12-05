// Bakes the sprite atlases to web/assets/ro/*.png. Usage: node tools/ro/bake.js [keys,comma,separated]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), PORT = 8793, OUT = path.join(ROOT, 'web/assets/ro');
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'application/javascript', '.glb': 'model/gltf-binary' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); }); }).listen(PORT);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext({ viewport: { width: 400, height: 300 } })).newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await pg.goto(`http://localhost:${PORT}/web/ro-bake.html`); await pg.waitForFunction(() => window.bake && window.bake.ready, { timeout: 180000 });
  const keys = process.argv[2] ? process.argv[2].split(',') : await pg.evaluate(() => Object.keys(window.bake.LOADOUTS));
  for (const k of keys) { const t = Date.now(); const url = await pg.evaluate((k) => window.bake.png(window.bake.bakeAtlas(k)), k);
    fs.writeFileSync(path.join(OUT, `${k}.png`), Buffer.from(url.split(',')[1], 'base64')); console.log(k, Date.now() - t, 'ms'); }
  const meta = await pg.evaluate(() => ({ cellW: window.bake.CELL_W, cellH: window.bake.CELL_H, cols: window.bake.COLS, rows: window.bake.ROWS, frames: window.bake.FRAMES, ppm: window.bake.PPM, pitchDeg: 42, feet: [0.5, 120 / 144] }));
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors'); await b.close(); srv.close();
})();
