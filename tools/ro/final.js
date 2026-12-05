// Renders the set of mock-up screenshots in one browser session. Usage: node tools/ro/final.js outDir [onlyName,...]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), PORT = 8795, OUT = process.argv[2] || '/tmp/ro/final';
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'application/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); }); }).listen(PORT);
const SHOTS = {
  ro_01_square_fight:  'ro.look(1.5,3,25); ro.setTime(0.5); ro.render()',
  ro_02_blast_and_ring: 'ro.look(4.5,3,25); ro.setTime(2.05); ro.render()',
  ro_03_wide_village:  'ro.look(6,10,60); ro.setTime(0.5); ro.render()',
  ro_04_harbour_road:  'ro.look(9,-3,32); ro.setTime(4.3); ro.render()',
  ro_05_closeup:       'ro.look(1.6,3.6,13); ro.setTime(0.52); ro.render()',
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv[3] ? process.argv[3].split(',') : Object.keys(SHOTS);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await pg.goto(`http://localhost:${PORT}/web/ro.html?w=1920&h=1080`); await pg.waitForFunction(() => window.ro && window.ro.ready, null, { timeout: 180000 });
  for (const k of only) { await pg.evaluate(SHOTS[k]); const d = await pg.evaluate(() => window.ro.shot()); fs.writeFileSync(path.join(OUT, k + '.png'), Buffer.from(d.split(',')[1], 'base64')); console.log('saved', k); }
  console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].join('\n') : 'no errors'); await b.close(); srv.close();
})();
