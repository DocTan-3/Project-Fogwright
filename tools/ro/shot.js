// Usage: node tools/ro/shot.js <url path with query> <out.png> [w h] [js to run before shot]
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), PORT = 8792;
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'application/javascript', '.mjs': 'application/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); }); }).listen(PORT);
(async () => {
  const [url, out, w = 1600, h = 900, js = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext({ viewport: { width: +w, height: +h } })).newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 300)); });
  await pg.goto(`http://localhost:${PORT}/${url}`); try { await pg.waitForFunction(() => window.ro && window.ro.ready, null, { timeout: 120000 }); } catch (e) { console.log('NOT READY\n' + errs.join('\n')); await b.close(); srv.close(); process.exit(1); }
  if (js) { await pg.evaluate(js); }
  const data = await pg.evaluate(() => window.ro.renderer.domElement.toDataURL('image/png'));
  fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64')); console.log('saved', out);
  console.log(errs.length ? 'LOG:\n' + [...new Set(errs)].slice(0, 12).join('\n') : 'no errors'); await b.close(); srv.close();
})();
