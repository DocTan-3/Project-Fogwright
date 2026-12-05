// Contact sheet of clip frames for one loadout: node tools/ro/clips.js key out.png dir clipA,clipB,...
const { chromium } = require('playwright'); const path = require('path'); const http = require('http'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), PORT = 8794;
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader('Content-Type', { '.html': 'text/html', '.js': 'application/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream'); r.end(d); }); }).listen(PORT);
(async () => {
  const [key, out, dir, clips] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext()).newPage(); pg.on('pageerror', e => console.log('ERR', e.message));
  await pg.goto(`http://localhost:${PORT}/web/ro-bake.html`); await pg.waitForFunction(() => window.bake && window.bake.ready, null, { timeout: 120000 });
  const url = await pg.evaluate(([key, dir, clips]) => { const B = window.bake, e = B.getChar(key), cl = clips.split(','); const W = B.CELL_W, H = B.CELL_H, N = 6;
    const c = document.createElement('canvas'); c.width = W * N; c.height = H * cl.length; const x = c.getContext('2d'); x.fillStyle = '#6a6a52'; x.fillRect(0, 0, c.width, c.height);
    cl.forEach((n, r) => { for (let i = 0; i < N; i++) x.drawImage(B.render(e, { ry: Number(dir) * Math.PI / 4, clip: n, t: i / N }), i * W, r * H); x.fillStyle = '#fff'; x.font = '12px sans-serif'; x.fillText(n, 4, r * H + 14); });
    return c.toDataURL('image/png'); }, [key, dir, clips]);
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); await b.close(); srv.close();
})();
