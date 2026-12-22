// node tools/shots.mjs shots.json outdir : renders model-viewer stills (art self-check)
import { build } from 'esbuild'; import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire('/')('playwright')); }
const here = dirname(fileURLToPath(import.meta.url)), [, , list, out = '/tmp/shots'] = process.argv; mkdirSync(out, { recursive: true });
const b = await build({ entryPoints: [join(here, 'viewer.js')], bundle: true, write: false, format: 'iife' });
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
pg.on('console', (m) => { if (m.type() !== 'log') console.log('page:', m.text().slice(0, 900)); }); pg.on('pageerror', (e) => console.log('ERR', e.stack));
await pg.setContent('<body></body>'); await pg.addScriptTag({ content: b.outputFiles[0].text }); await pg.waitForFunction('window.ready');
for (const s of JSON.parse(readFileSync(list, 'utf8'))) { const t = Date.now(), r = await pg.evaluate((o) => { const i = window.shot(o); return { i, d: document.querySelector('canvas').toDataURL('image/png') }; }, s); writeFileSync(join(out, `${s.name}.png`), Buffer.from(r.d.split(',')[1], 'base64')); console.log(s.name, JSON.stringify(r.i), Date.now() - t, 'ms'); }
await br.close();
