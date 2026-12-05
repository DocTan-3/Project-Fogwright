// Renders the top-down sprite test sheets to PNG. Usage: node tools/sprites/render.js [outDir]  (needs playwright)
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), PORT = 8791, OUT = process.argv[2] || path.join(ROOT, 'shots/sprites');
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'application/javascript', '.mjs': 'application/javascript', '.glb': 'model/gltf-binary' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); }); }).listen(PORT);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext({ viewport: { width: 800, height: 600 } })).newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await pg.goto(`http://localhost:${PORT}/web/sprites.html`); await pg.waitForFunction(() => window.sp && window.sp.ready, { timeout: 180000 });
  const only = (process.env.ONLY || 'characters,facings,walk,scale,village,zoom,portraits').split(',');
  const jobs = { characters: 'sheetCharacters', facings: 'sheetFacings', walk: 'sheetWalk', scale: 'scaleRef', village: 'villageScene', zoom: 'villageZoom', portraits: 'sheetPortraits' };
  for (const k of only) { const t = Date.now(); const url = await pg.evaluate((fn) => window.sp.png(window.sp[fn]()), jobs[k]);
    fs.writeFileSync(path.join(OUT, `sprite_${k}.png`), Buffer.from(url.split(',')[1], 'base64')); console.log(k, Date.now() - t, 'ms'); }
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors'); await b.close(); srv.close();
})();
