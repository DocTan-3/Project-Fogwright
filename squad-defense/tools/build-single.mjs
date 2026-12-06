#!/usr/bin/env node
// Bundles the browser game into one self-contained HTML file (no server, no module loading):
//   node tools/build-single.mjs [out.html]
// Each module is wrapped in its own function scope; only its exported names are shared, so
// private helper names in different modules cannot clash. Source modules are unchanged.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'dist', 'squad-defense.html');
const ORDER = [
  'src/rng.js', 'src/config.js', 'src/armor.js', 'src/map.js', 'src/pathing.js', 'src/opmap.js', 'src/waves.js', 'src/vision.js',
  'src/sim.js', 'src/ops.js', 'src/bots.js', 'src/mission.js', 'client/terrain.js', 'client/render.js', 'client/main.js',
];

const exported = new Set();
const parts = ORDER.map((f, i) => {
  const names = [];
  const src = readFileSync(join(root, f), 'utf8')
    .replace(/^import\s*\{[\s\S]*?\}\s*from\s*'[^']+';\s*$/gm, '')
    .replace(/^export\s+(const|function|let|class)\s+([A-Za-z_$][\w$]*)/gm, (_, kw, name) => { names.push(name); return `${kw} ${name}`; });
  if (/^\s*(import|export)\b/m.test(src)) throw new Error(`unhandled import/export in ${f}`);
  for (const n of names) { if (exported.has(n)) throw new Error(`export name clash: ${n} (${f})`); exported.add(n); }
  const head = names.length ? `const { ${names.join(', ')} } = ` : '';
  return `// ---- ${f}\n${head}(() => {\n${src}\n${names.length ? `return { ${names.join(', ')} };` : ''}\n})();`;
});
const script = `(() => {\n'use strict';\n${parts.join('\n')}\n})();`.replace(/<\/script/gi, '<\\/script');

let html = readFileSync(join(root, 'index.html'), 'utf8');
const tag = '<script type="module" src="client/main.js"></script>';
if (!html.includes(tag)) throw new Error('script tag not found in index.html');
html = html.replace(tag, () => `<script>\n${script}\n</script>`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(1)} KB)`);
