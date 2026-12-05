// Renders review sheets (cast, facings, walk, layered gear). Usage: node tools/ro/sheets.js outDir
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), PORT = 8799, OUT = process.argv[2] || '/tmp/ro/final';
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader('Content-Type', { '.html': 'text/html', '.js': 'application/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream'); r.end(d); }); }).listen(PORT);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext({ viewport: { width: 400, height: 300 } })).newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await pg.goto(`http://localhost:${PORT}/web/ro-bake.html`); await pg.waitForFunction(() => window.bake && window.bake.sheetLayers, null, { timeout: 180000 });
  const jobs = { ro_sheet_cast: 'sheetCast', ro_sheet_facings: 'sheetFacings', ro_sheet_walk: 'sheetWalk', ro_sheet_layers: 'sheetLayers' };
  const only = process.argv[3] ? process.argv[3].split(',') : Object.keys(jobs);
  for (const k of only) { const d = await pg.evaluate((fn) => window.bake.png(window.bake[fn]()), jobs[k]); fs.writeFileSync(path.join(OUT, k + '.png'), Buffer.from(d.split(',')[1], 'base64')); console.log('saved', k); }
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors'); await b.close(); srv.close();
})();
